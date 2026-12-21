// @ts-check
// 做一首歌的会话队列与生命周期：排队（queue/current）、缓存决策、音色档案任务与失败提示节流。
// 底层找歌/下载/分离/换声/混音原语由 song/session-ops.js 提供。

import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { run } from './run.js'
import { listVoices, applioPython, pruneCache } from './voice-library.js'
import { explainSongError, VOCAL_MIN_DB } from './song-utils.js'
import { createSongOps } from './session-ops.js'
import { dataDir as dataDirOf, readJson, writeJson } from '../core/store.js'

/**
 * @typedef {{
 *   query: string, title?: string, songId?: string | number, file?: string,
 *   pitch?: number, voice?: string, chatId: string, acapella?: boolean, duet?: boolean,
 *   songKey?: string, workDir?: string, skip?: string[],
 *   checkpoint?: () => Promise<void> | void,
 *   progress?: (stage: string) => void,
 *   delivery?: { beginDelivery?: () => void, isCurrent?: () => boolean },
 *   signal?: AbortSignal,
 *   cancelQueued?: () => void,
 *   onResult?: (r: Record<string, unknown>) => void,
 * }} SessionJob
 */

/**
 * 创建翻唱会话队列与执行器。
 * @param {{
 *   getConfig: () => { dryRun?: boolean, debug?: boolean },
 *   log: { info: (...args: unknown[]) => void, warn: (...args: unknown[]) => void },
 *   say?: (payload: { chatId: string, title: string, query: string, why: string, generated: boolean, error: string }) => Promise<unknown> | unknown,
 *   sendText?: (chatId: string, text: string) => Promise<unknown> | unknown,
 *   onSung?: (title: string, chatId: string) => void,
 *   sendVoiceFile: (chatId: string, file: string, note: string, opts?: { isCurrent?: () => boolean, allowQueue?: boolean }) => Promise<{ queued?: boolean, simulated?: boolean } | null | undefined>,
 *   P: () => import('./session-ops.js').SongPaths,
 *   cfg: () => Record<string, unknown>,
 *   status: () => { ready: boolean, message: string },
 * }} deps
 */
export function createSession({ getConfig, log, say, sendText, onSung, sendVoiceFile, P, cfg, status }) {
  /** @type {SessionJob[]} */
  const queue = []
  /** @type {{ query: string, title: string, chatId: string, stage: string, startedAt: number } | null} */
  let current = null
  /** @type {Array<{ at: number, title: string, voice?: string, pitch?: number, ok: boolean, message: string }>} */
  let history = []
  /** @type {Map<string, { at: number, why: string }>} */
  const failNoticed = new Map()
  const FAIL_NOTICE_GAP = 10 * 60_000
  const work = () => dataDirOf('songs')
  /** @type {{ id: string, folder: string, running: boolean, ok: boolean | null, message: string, at: number } | null} */
  let profileJob = null
  const noVocalFile = () => join(dataDirOf(), 'song', '.no-vocals.json')
  /** @returns {string[]} */
  const noVocals = () => readJson(noVocalFile(), () => [])
  /** @param {string | undefined} id */
  const markNoVocals = (id) => { if (id && !noVocals().includes(String(id))) writeJson(noVocalFile(), [...noVocals(), String(id)].slice(-500)) }

  const ops = createSongOps({ cfg, log, P, work, noVocals })

  /**
   * 从数据集生成音色档案（models/<音色>.profile.json）：音域给自动定调 / 挪八度用，音色参照给音色校正用。
   * @param {string} id
   * @param {string} folder
   */
  function buildProfile(id, folder) {
    const p = P()
    const v = listVoices(p.models).find((x) => x.id === id)
    if (!v) return { ok: false, message: '没有这个音色' }
    const dir = String(folder || '').trim()
    if (!dir || !isAbsolute(dir) || !existsSync(dir)) return { ok: false, message: '数据集文件夹要填完整路径，并且要存在' }
    if (!existsSync(join(p.applio, 'core.py'))) return { ok: false, message: '要先装好 Applio（生成档案要用它的音高模型）' }
    if (profileJob?.running) return { ok: false, message: '上一个档案还在生成' }
    profileJob = { id, folder: dir, running: true, ok: null, message: '正在生成（几分钟）…', at: Date.now() }
    const out = join(p.models, id + '.profile.json')
    run(applioPython(p), [fileURLToPath(new URL('./pipeline/voice_profile.py', import.meta.url)), dir, out],
      { cwd: p.applio, log, env: { ...ops.pyEnv(), KITH_APPLIO: p.applio }, timeoutMs: 60 * 60_000 })
      .then((tail) => {
        if (profileJob) profileJob = { ...profileJob, running: false, ok: true, message: '音色档案生成好了 ' + (tail.trim().split('\n').pop() || '') }
        log.info(`音色「${id}」的档案生成好了：${out}`)
      })
      .catch((error) => {
        const msg = error instanceof Error ? error.message : String(error)
        if (profileJob) profileJob = { ...profileJob, running: false, ok: false, message: '生成失败：' + msg.slice(0, 300) }
        log.warn('音色档案生成失败：', msg)
      })
    return { ok: true, message: '开始生成音色档案，要几分钟' }
  }

  /** @param {SessionJob} job @returns {Promise<{ file: string, voice?: string, pitch: number, dir: string }>} */
  async function process1(job) {
    const { signal } = job
    signal?.throwIfAborted()
    await job.checkpoint?.()
    const c = cfg()
    const voice = listVoices(P().models).find((v) => v.id === (job.voice || c.voice)) || listVoices(P().models)[0]
    if (!voice) throw new Error('还没有可用的音色模型')
    const pitch = Number.isFinite(Number(job.pitch)) ? Math.max(-24, Math.min(24, Math.round(Number(job.pitch)))) : Number(c.pitch) || 0
    const dir = join(work(), Date.now().toString(36))
    mkdirSync(dir, { recursive: true })
    job.workDir = dir
    /** @param {string} value */
    const stage = (value) => { if (current) current.stage = value; job.progress?.(value) }
    stage('下载歌曲')
    const song = job.file || (await ops.download(job, dir))
    const key = ops.buildCacheKey(job, song, voice, pitch)
    const cached = join(work(), 'cache', key + '.mp3')
    if (existsSync(cached)) {
      log.info(`翻唱：「${job.title}」做过了，直接用缓存`)
      return { file: cached, voice: voice?.id, pitch, dir }
    }
    stage('截取要唱的那一段')
    await job.checkpoint?.()
    const part = await ops.cutFirst(song, dir, signal)
    stage('分离人声和伴奏')
    const { vocals, inst } = await ops.separate(part.file, dir, signal)
    // 纯音乐 / 伴奏版分不出人声：换下一首候选重做，不然发出去只有伴奏
    const vol = await ops.meanVolume(vocals, signal)
    if (vol < VOCAL_MIN_DB) {
      log.info(`翻唱：「${job.title}」几乎没有人声（${vol.toFixed(0)} dB），像是纯音乐`)
      try { rmSync(dir, { recursive: true, force: true }) } catch {}
      if (!job.file) markNoVocals(job.songKey)
      if (job.file || job.songId) throw new Error('这首没有人声（像是纯音乐或伴奏版），换一首吧')
      job.skip = [...(job.skip || []), String(job.songKey || '')]
      if (job.skip.length >= 3) throw new Error(`搜到的几版「${job.query}」都没有人声，换个说法试试（比如带上歌手名）`)
      stage('换一版重下')
      return process1(job)
    }
    stage('换成她的声音')
    await job.checkpoint?.()
    const converted = await ops.convert(vocals, dir, voice, pitch, job.duet, { signal })
    stage('混音')
    const mixed = await ops.mix(converted, job.acapella ? null : inst, dir, signal)
    const out = part.cut ? await ops.fade(mixed, dir, part.length, signal) : mixed
    signal?.throwIfAborted()
    mkdirSync(join(work(), 'cache'), { recursive: true })
    copyFileSync(out, cached)
    pruneCache(join(work(), 'cache'), 40)
    return { file: cached, voice: voice?.id, pitch, dir }
  }

  /** 翻唱失败：让她自己说一句（say 由模块层接模型生成），同一聊天 10 分钟内只提示一次。 @param {SessionJob} job @param {unknown} error @param {string} why @param {boolean} [generated] */
  function noticeFail(job, error, why, generated = false) {
    const title = job.title || job.query
    const now = Date.now()
    const last = failNoticed.get(job.chatId)
    if (last && now - last.at < FAIL_NOTICE_GAP) {
      log.info(`翻唱失败提示刚发过（${Math.round((now - last.at) / 1000)} 秒前），这次不重复：「${title}」`)
      return
    }
    failNoticed.set(job.chatId, { at: now, why })
    // 模型那边彻底挂了也得让人听到一句，不能一声不吭；这句只是兜底，不是原来的模板
    const plain = `「${title}」${generated ? why : '这次没唱成，回头再试试？'}`
    if (!say) {
      Promise.resolve(sendText?.(job.chatId, plain)).catch(() => {})
      return
    }
    const errMsg = error instanceof Error ? error.message : String((/** @type {{ message?: string } | null} */ (error))?.message || '')
    Promise.resolve()
      .then(() => say({ chatId: job.chatId, title, query: job.query, why, generated, error: errMsg }))
      .catch((e) => {
        log.warn('翻唱失败提示没说出来，退回一句短的：', e instanceof Error ? e.message : e)
        Promise.resolve(sendText?.(job.chatId, plain)).catch(() => {})
      })
  }

  async function pump() {
    if (current || !queue.length) return
    const job = queue.shift()
    if (!job) return
    if (job.cancelQueued) job.signal?.removeEventListener('abort', job.cancelQueued)
    current = { query: job.query, title: job.query, chatId: job.chatId, stage: '排队', startedAt: Date.now() }
    log.info(`翻唱开始：「${job.query}」→ ${job.chatId}`)
    let generated = false
    try {
      const r = await process1(job)
      job.signal?.throwIfAborted()
      await job.checkpoint?.()
      current.stage = '发送'
      generated = true
      const simulated = Boolean(job.delivery && getConfig().dryRun && !getConfig().debug)
      if (!simulated) job.delivery?.beginDelivery?.()
      const sent = simulated ? null : await sendVoiceFile(job.chatId, r.file, `[${job.acapella ? '清唱' : '翻唱'}] ${job.title || job.query}`, job.delivery ? { isCurrent: job.delivery.isCurrent, allowQueue: false } : undefined)
      const delivered = Boolean(sent && !sent.queued && !sent.simulated)
      const message = delivered ? `用时 ${Math.round((Date.now() - current.startedAt) / 1000)} 秒` : sent?.queued ? '已做好，正在等待发送' : '已做好，未确认送达'
      history.unshift({ at: Date.now(), title: job.title || job.query, voice: r.voice, pitch: r.pitch, ok: delivered, message })
      log.info(`翻唱完成：「${job.title || job.query}」`)
      if (delivered) onSung?.(job.title || job.query, job.chatId)
      job.onResult?.({ ok: delivered, generated, ...(simulated ? { simulated } : {}), summary: message, outcome: 0.8 })
      if (!job.onResult && !delivered && !sent?.queued && !getConfig().dryRun && !getConfig().debug) noticeFail(job, null, message, generated)
      if (!cfg().keepWork) try { rmSync(r.dir, { recursive: true, force: true }) } catch {}
    } catch (error) {
      if (job.workDir && !cfg().keepWork) try { rmSync(job.workDir, { recursive: true, force: true }) } catch {}
      if (job.signal?.aborted) {
        job.onResult?.({ ok: false, cancelled: true, summary: '翻唱已取消' })
        return
      }
      const msg = error instanceof Error ? error.message : String(error)
      const why = generated ? '已做好，未确认送达' : explainSongError(msg)
      history.unshift({ at: Date.now(), title: job.title || job.query, ok: false, message: why })
      log.warn(`翻唱失败：「${job.query}」：`, msg)
      if (job.onResult) job.onResult({ ok: false, generated, summary: why })
      else noticeFail(job, error, why, generated)
    } finally {
      history = history.slice(0, 20)
      current = null
      pump()
    }
  }

  /** 点一首：马上返回，做好了自己发到聊天里。 @param {Omit<SessionJob, 'query' | 'songKey' | 'workDir' | 'skip' | 'cancelQueued'> & { song?: string }} opts */
  function request({ song, songId, file, pitch, voice, chatId, acapella, duet, checkpoint, progress, delivery, signal, onResult }) {
    const c = cfg()
    if (!c.enabled) return { ok: false, message: '翻唱还没打开（面板「翻唱」标签里开）' }
    const st = status()
    if (!st.ready) return { ok: false, message: '翻唱环境还没装好：' + st.message }
    if (!song && !songId && !file) return { ok: false, message: '要说唱哪首歌' }
    if (signal?.aborted) return { ok: false, message: '翻唱已取消' }
    if (queue.length >= 5) return { ok: false, message: '排队的歌太多了，等会儿再点' }
    /** @type {SessionJob} */
    const job = { query: song || basename(file || ''), songId, file, pitch, voice, chatId, acapella: Boolean(acapella), duet: Boolean(duet), checkpoint, progress, delivery, signal, onResult }
    job.cancelQueued = () => {
      const index = queue.indexOf(job)
      if (index === -1) return
      queue.splice(index, 1)
      onResult?.({ ok: false, cancelled: true, summary: '翻唱已取消' })
    }
    signal?.addEventListener('abort', job.cancelQueued, { once: true })
    queue.push(job)
    const ahead = queue.length - 1 + (current ? 1 : 0)
    pump()
    return { ok: true, message: `开始准备「${song || basename(file || '')}」，大概要两三分钟${ahead ? `（前面还有 ${ahead} 首）` : ''}，做好了会直接发语音` }
  }

  /** @param {Parameters<typeof request>[0]} options */
  function requestAutonomous(options) {
    return new Promise((resolve) => {
      const queued = request({ ...options, onResult: resolve })
      if (!queued.ok) resolve({ ok: false, summary: queued.message })
    })
  }

  const snapshot = () => ({
    current: current ? { ...current } : null,
    queue: queue.map((q) => ({ query: q.query, chatId: q.chatId })),
    history: history.slice(0, 10),
  })

  return { request, requestAutonomous, convertSpeech: ops.convertSpeech, buildProfile, snapshot, profileJob: () => (profileJob ? { ...profileJob } : null) }
}
