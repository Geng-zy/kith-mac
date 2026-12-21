// @ts-check
// 翻唱处理管线底层原语：找歌下载、人声分离、RVC 换声、混音、裁剪与语音条变声。
// 从 song/session.js 拆出：不持有排队队列状态，仅封装纯 IO / ffmpeg / pipeline 步骤供 session 编排。

import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { fetchImage } from '../core/net.js'
import { searchSongs, songUrl } from './netease.js'
import { findLocalSong, MUSIC_DIR } from './local_music.js'
import { ENHANCE_DEFAULTS, runPipeline } from './pipeline.js'
import { run } from './run.js'
import { listVoices, applioPython, findRubberband } from './voice-library.js'
import { separatorCommand, ensureReadable, SEPARATOR_FILES } from './separator-env.js'
import { mixArgs, rankCandidates, clipWindow, VOCAL_MIN_DB } from './song-utils.js'

/**
 * @typedef {{
 *   root: string, bin: string, ffmpeg: string, python: string,
 *   separatorExe: string, applio: string, models: string, separatorModels: string,
 *   rmvpe: string, contentvec: string,
 * }} SongPaths
 * @typedef {{ id: string, pth: string, index?: string, profile?: string }} VoiceModel
 * @typedef {{
 *   songId?: string | number, query: string, file?: string, skip?: string[],
 *   title?: string, songKey?: string, acapella?: boolean, duet?: boolean,
 *   signal?: AbortSignal,
 * }} SongJobLike
 */

/**
 * 构建翻唱媒体处理原语集合。
 * @param {{
 *   cfg: () => Record<string, unknown>,
 *   log: { info: (...args: unknown[]) => void, warn: (...args: unknown[]) => void },
 *   P: () => SongPaths,
 *   work: () => string,
 *   noVocals: () => string[],
 * }} deps
 */
export function createSongOps({ cfg, log, P, work, noVocals }) {
  /** Python 进程环境变量：把非 bin 目录的 ffmpeg 也拼进 PATH，matplotlib 缓存收敛到安装目录。 */
  const pyEnv = () => {
    const p = P()
    const dirs = [p.bin, ...(dirname(p.ffmpeg) !== p.bin ? [dirname(p.ffmpeg)] : [])]
    return { PATH: [...dirs, process.env.PATH].filter(Boolean).join(delimiter), PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', MPLCONFIGDIR: join(p.root, 'cache', 'matplotlib') }
  }

  /** @param {string} file @param {AbortSignal} [signal] */
  async function ffprobeDuration(file, signal) {
    // ffmpeg -i 只探测输入时会输出信息并返回 1。
    try {
      const out = await run(P().ffmpeg, ['-hide_banner', '-i', file], { signal, acceptedExitCodes: [0, 1] })
      const m = out.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
      return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0
    } catch { signal?.throwIfAborted(); return 0 }
  }

  /** 人声轨的平均音量（dB）；纯音乐分出来的人声几乎是静音。 @param {string} file @param {AbortSignal} [signal] */
  async function meanVolume(file, signal) {
    try {
      const out = await run(P().ffmpeg, ['-hide_banner', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { signal })
      const m = out.match(/mean_volume:\s*(-?[\d.]+|-inf)/)
      return m ? (m[1] === '-inf' ? -200 : Number(m[1])) : 0
    } catch { signal?.throwIfAborted(); return 0 }
  }

  /** @param {SongJobLike} job @param {string} dir */
  async function download(job, dir) {
    const c = cfg()
    if (job.songId && noVocals().includes(String(job.songId))) throw new Error('这首没有人声（像是纯音乐或伴奏版），换一首吧')
    // 先在本地音乐文件夹里找原唱：找到就用本地文件（音质好、不用会员），找不到再去网易云
    if (!job.songId && c.localMusic !== false) {
      const hit = findLocalSong(job.query, { dir: String(c.localMusicDir || MUSIC_DIR), skip: job.skip || [] })
      if (hit) {
        job.title = hit.artists ? `${hit.title} - ${hit.artists}` : hit.title
        job.songKey = 'local:' + hit.path
        log.info(`翻唱：「${job.query}」用本地原唱 ${hit.path}${hit.artistHit ? '' : '（歌手没对上，按歌名用）'}`)
        return hit.path
      }
    }
    /** @type {{ id: string | number, name: string, artists: string, url?: string } | null} */
    let pick = job.songId ? { id: job.songId, name: job.query, artists: '' } : null
    if (!pick) {
      const found = await searchSongs(job.query, { cookie: String(c.neteaseCookie || ''), limit: 10, signal: job.signal })
      if (!found.length) throw new Error(`网易云上没搜到「${job.query}」`)
      // 试过、确认没人声的跳过；看着像纯音乐的排到最后
      const known = noVocals()
      const list = rankCandidates(found, job.query).filter((s) => !(job.skip || []).includes(String(s.id)) && !known.includes(String(s.id)))
      if (!list.length) throw new Error(`搜到的「${job.query}」都是没有人声的版本`)
      // 按顺序找第一首拿得到完整音频的
      for (const s of list) {
        const u = await songUrl(s.id, { cookie: String(c.neteaseCookie || ''), signal: job.signal })
        if (u.url && !u.trial) { pick = { ...s, url: u.url }; break }
      }
      if (!pick) throw new Error(`「${job.query}」要会员或者有版权限制，下载不了${c.neteaseCookie ? '' : '（在面板里填网易云 Cookie 后可以下会员歌）'}`)
    } else {
      const u = await songUrl(pick.id, { cookie: String(c.neteaseCookie || ''), signal: job.signal })
      if (!u.url || u.trial) throw new Error('这首歌下载不了（要会员或者有版权限制）')
      pick.url = u.url
    }
    job.title = pick.artists ? `${pick.name} - ${pick.artists}` : pick.name
    job.songKey = String(pick.id)
    const timeout = AbortSignal.timeout(120_000)
    const buf = await fetchImage(String(pick.url), { maxBytes: 60 * 1024 * 1024, allowLocal: false, timeoutMs: 120000, signal: job.signal ? AbortSignal.any([job.signal, timeout]) : timeout })
    const file = join(dir, 'song.mp3')
    writeFileSync(file, buf)
    return file
  }

  /** @param {string} input @param {string} dir @param {AbortSignal} [signal] */
  async function separate(input, dir, signal) {
    const p = P()
    mkdirSync(p.separatorModels, { recursive: true })
    const model = String(cfg().separatorModel || '')
    const sepFiles = /** @type {Record<string, unknown[][]>} */ (/** @type {unknown} */ (SEPARATOR_FILES))
    const expected = sepFiles[model] || [[model]]
    await ensureReadable(expected.map(([n]) => join(p.separatorModels, String(n))))
    const args = [input, '--model_filename', model, '--model_file_dir', p.separatorModels, '--output_dir', dir, '--output_format', 'WAV']
    const [cmd, argv] = separatorCommand(p, args)
    await run(cmd, argv, { log, env: pyEnv(), timeoutMs: 20 * 60_000, signal })
    const files = readdirSync(dir)
    const vocals = files.find((f) => /\(vocals\)/i.test(f))
    const inst = files.find((f) => /\(instrumental\)/i.test(f) || /\(other\)/i.test(f))
    if (!vocals || !inst) throw new Error('人声分离没产出文件')
    return { vocals: join(dir, vocals), inst: join(dir, inst) }
  }

  /** 换声参数：特征检索比例、音量包络、清辅音保护和增强流程开关（面板「翻唱」页可调）。 */
  function convertSettings() {
    const c = cfg()
    return { indexRate: Number(c.indexRate ?? 0), volumeEnvelope: Number(c.volumeEnvelope ?? 0), protect: Number(c.protect ?? 0), enhance: { ...ENHANCE_DEFAULTS, ...(typeof c.enhance === 'object' && c.enhance ? c.enhance : null) } }
  }

  /**
   * 人声 → 她的声音（走内置增强流程 pipeline.js）。
   * speech：语音条（说话），只换声，不去混响、不拆、不定调、不校正音色。
   * @param {string} vocals
   * @param {string} dir
   * @param {VoiceModel | undefined} voice
   * @param {number} pitch
   * @param {boolean} [duet]
   * @param {{ speech?: boolean, signal?: AbortSignal }} [opts]
   */
  async function convert(vocals, dir, voice, pitch, duet = false, { speech = false, signal } = {}) {
    const p = P()
    const out = join(dir, 'vocals_rvc.wav')
    if (!voice) throw new Error('还没有可用的音色模型')
    const settings = convertSettings()
    if (speech) settings.enhance = { ...settings.enhance, enabled: false }
    const env = {
      python: applioPython(p), applio: p.applio, separator: (/** @type {string[]} */ args) => separatorCommand(p, args), separatorModels: p.separatorModels,
      ffmpeg: p.ffmpeg, rubberband: findRubberband(p), model: voice.pth, index: voice.index || '', profile: voice.profile || '',
    }
    const r = await runPipeline({
      input: vocals, output: out, pitch, duet, env, settings, log,
      run: (/** @type {string} */ cmd, /** @type {string[]} */ args, /** @type {{ cwd?: string, env?: Record<string, string> }} */ o = {}) => run(cmd, args, { cwd: o.cwd || p.applio, log, env: { ...pyEnv(), ...(typeof o.env === 'object' && o.env ? o.env : null) }, timeoutMs: 20 * 60_000, signal }),
    })
    const tag = r.shift ? (r.shift > 0 ? '+' : '') + r.shift : ''
    log.info(`换声完成（${speech ? '语音条，' : ''}${voice.id}，变调 ${pitch}${tag}${r.octave ? '，人声另挪 ' + r.octave : ''}）${r.notes.length ? ' ' + r.notes.join('；') : ''}`)
    return r.file
  }

  /**
   * 语音条变声（给「语音」模块用）：把一段 TTS 音频用翻唱里导入的 RVC 音色模型换成她的声音。
   * 内置 RVC 模式会先用 ffmpeg 把 TTS 输出（常见是 mp3）转成 44.1k 单声道 wav 再换声。
   * @param {string} input 输入音频文件
   * @param {{ voice?: string, pitch?: number, outDir?: string }} [opts]
   * @returns {Promise<string>} 变声后的 wav 文件
   */
  async function convertSpeech(input, { voice = '', pitch = 0, outDir = '' } = {}) {
    if (!existsSync(input)) throw new Error('要变声的音频不存在')
    const p = P()
    const voices = listVoices(p.models)
    if (!voices.length) throw new Error('翻唱里还没有导入音色模型：面板「翻唱」页导入 .pth / zip')
    const v = (voice ? voices.find((x) => x.id === voice) : voices.find((x) => x.id === cfg().voice)) || voices[0]
    const root = outDir || join(work(), 'speech-rvc')
    mkdirSync(root, { recursive: true })
    const expired = Date.now() - 86400_000
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^speech-[\w-]{6}$/.test(entry.name)) continue
      const path = join(root, entry.name)
      try { if (statSync(path).mtimeMs < expired) rmSync(path, { recursive: true, force: true }) } catch {}
    }
    const dir = mkdtempSync(join(root, 'speech-'))
    let source = input
    if (!existsSync(p.python) || !existsSync(join(p.applio, 'core.py')) || !existsSync(p.rmvpe) || !existsSync(p.contentvec)) {
      throw new Error('翻唱环境还没装好：面板「翻唱」页点「一键安装」，装好后再给语音条变声')
    }
    if (existsSync(p.ffmpeg)) {
      const wav = join(dir, 'speech-in.wav')
      await run(p.ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', input, '-ar', '44100', '-ac', '1', wav], { log })
      if (existsSync(wav)) source = wav
    }
    const n = Math.max(-24, Math.min(24, Math.round(Number(pitch) || 0)))
    return convert(source, dir, v, n, false, { speech: true })
  }

  /** @param {string} vocals @param {string | null} inst @param {string} dir @param {AbortSignal} [signal] */
  async function mix(vocals, inst, dir, signal) {
    const c = cfg()
    const full = join(dir, 'cover.mp3')
    const vol = Math.max(0.2, Math.min(2, Number(c.vocalVolume) || 1))
    const iv = Math.max(0.1, Math.min(2, Number(c.instVolume) || 0.8))
    await run(P().ffmpeg, mixArgs({ vocals, inst: inst ?? undefined, vol, iv, out: full }), { log, signal })
    return full
  }

  /** 先截出要发的那一段再处理：分离和换声都只算这一段，快一倍多。返回 {file, cut, length}。 @param {string} song @param {string} dir @param {AbortSignal} [signal] */
  async function cutFirst(song, dir, signal) {
    const c = cfg()
    const dur = await ffprobeDuration(song, signal)
    const w = clipWindow(dur, Number(c.maxVoiceSec) || 120, String(c.clipStart || 'auto'))
    if (!dur || (w.start === 0 && w.length >= dur)) return { file: song, cut: false, length: dur }
    const out = join(dir, 'part.wav')
    await run(P().ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-ss', String(w.start), '-t', String(w.length), '-i', song, '-ar', '44100', out], { log, signal })
    return { file: out, cut: true, length: w.length }
  }

  /** 截过的段落首尾加淡入淡出，听起来不突兀。 @param {string} mixed @param {string} dir @param {number} length @param {AbortSignal} [signal] */
  async function fade(mixed, dir, length, signal) {
    const out = join(dir, 'voice.mp3')
    await run(P().ffmpeg, ['-y', '-hide_banner', '-loglevel', 'error', '-i', mixed,
      '-af', `afade=t=in:d=1.5,afade=t=out:st=${Math.max(0, length - 3)}:d=3`, '-b:a', '320k', out], { log, signal })
    return out
  }

  /** @param {SongJobLike} job @param {string} song @param {VoiceModel | undefined} voice @param {number} pitch */
  function buildCacheKey(job, song, voice, pitch) {
    const c = cfg()
    const profileAt = voice?.profile ? (() => { try { return statSync(voice.profile).mtimeMs } catch { return 0 } })() : 0
    /** @param {string} f */
    const stamp = (f) => { try { const st = statSync(f); return `${st.mtimeMs}:${st.size}` } catch { return '' } }
    const sourceStamp = stamp(song)
    const weightStamp = [voice?.pth, voice?.index].filter(Boolean).map((f) => stamp(String(f))).join('|')
    const knobs = JSON.stringify([convertSettings(), c.separatorModel, c.vocalVolume, c.instVolume, profileAt])
    return createHash('md5').update([
      'v4', job.songKey || song, sourceStamp, weightStamp,
      voice?.id || '',
      pitch, c.maxVoiceSec, c.clipStart, knobs,
      ...(job.acapella ? ['acapella'] : []), ...(job.duet ? ['duet'] : []),
    ].join('|')).digest('hex').slice(0, 16)
  }

  return { pyEnv, meanVolume, download, separate, convert, convertSpeech, mix, cutFirst, fade, buildCacheKey, VOCAL_MIN_DB }
}
