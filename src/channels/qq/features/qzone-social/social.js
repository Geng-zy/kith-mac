// QQ 空间互动：回复自己说说下的新评论；逛好友动态，偶尔点个赞、评一句。
// 评论在专用的后台会话里按她的人格写；试运行时只记日志不发。

import { dataDir, readJson, writeJson } from '../../../../core/store.js'
import { fetchGuarded, readResponseBytes } from '../../../../core/net.js'
import { mimeOf } from '../../../../core/image-info.js'
import { isSilence, stripMarkdown, cleanOutboundText } from '../../../../security/outbound-clean.js'
import { extractQzoneImageUrls } from '../../qzone-parse.js'
import { createQzoneOneBot } from '../../qzone-web.js'

/**
 * @typedef {{ comment_id?: string | number, uin?: string | number, name?: string, time?: number, content?: unknown, replies?: QzoneCommentRaw[] }} QzoneCommentRaw
 * @typedef {QzoneCommentRaw & { id: string }} QzoneCommentNode
 * @typedef {{ appid?: number, uin?: number | string, key?: string, time?: number, html?: string, nickname?: string, images?: string[], pic?: unknown, pics?: unknown, is_private?: boolean, ugc_right?: number }} QzoneFeedItem
 * @typedef {{ day: string, count: number, lastRun: number, lastReplyCheck?: number, replied: Record<string, string[]>, seen: string[], history: Record<string, unknown>[] }} QzoneSocialState
 * @typedef {{
 *   enabled: boolean,
 *   dryRun: boolean,
 *   debug: boolean,
 *   botQQ: string,
 *   ownerQQ: string,
 *   ownerName?: string,
 *   diary?: { qzoneWebCompat?: boolean },
 *   qzoneSocial: {
 *     enabled?: boolean,
 *     replyOwn?: boolean,
 *     commentFriends?: boolean,
 *     like?: boolean,
 *     friendChance: number,
 *     ownerChance: number,
 *     maxPerDay: number,
 *   },
 * }} QzoneSocialConfig
 */

/** @param {unknown} err */
const errMsg = (err) => (err instanceof Error ? err.message : String(err))

/** 外部网关有时会把 QZone 正常的空列表响应（"code":0 且 "msglist":null）误判为响应结构异常。 @param {unknown} err */
function isEmptyQzoneListError(err) {
  const msg = errMsg(err)
  return /"code"\s*:\s*0\b/i.test(msg) && /"msglist"\s*:\s*null\b/i.test(msg)
}

/** 识别 QQ 空间登录态过期（code=-3000）。 @param {unknown} err */
function isQzoneAuthExpiredError(err) {
  const msg = errMsg(err)
  return /(?:sub)?code\s*[=:]\s*-3000\b/i.test(msg) || /登录态已过期/.test(msg)
}

const QZONE_AUTH_EXPIRED_MSG = 'QQ 空间登录态已过期（code=-3000），请检查 QQ 登录状态或稍后重试'

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 模型写的评论：去掉 Markdown、只要第一段、限长；不想评返回 ''。
 * @param {unknown} text
 * @param {number} [max]
 * @param {{ warn?: (message: string) => void }} [options]
 * @returns {string}
 */
export function cleanComment(text, max = 60, options) {
  const t = stripMarkdown(cleanOutboundText(text, options)).replace(/\|\|\|/g, ' ').replace(/<[^>]+>/g, '').trim()
  if (!t || isSilence(t)) return ''
  const first = t.split(/\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 2).join(' ')
  return first.length > max ? first.slice(0, max) : first
}

/**
 * 一串评论（一级评论 + 下面的回复）里，还没回的别人的新消息。
 * 只算她在这一串里最后一次开口之后的；她自己的评论下面别人接着回她，也算。
 * @param {QzoneCommentRaw} comment
 * @param {string} selfId
 * @param {Set<string>} [handled]
 * @returns {{thread: QzoneCommentNode[], pending: QzoneCommentNode[]}}  thread 按时间排好；pending 里每项带 id
 */
export function pendingInThread(comment, selfId, handled = new Set()) {
  const cid = String(comment.comment_id ?? `${comment.uin}-${comment.time}`)
  const thread = [{ ...comment, id: cid }, ...(comment.replies || []).map((r) => ({ ...r, id: `${cid}/${r.comment_id ?? `${r.uin}-${r.time}`}` }))]
    .sort((a, b) => Number(a.time || 0) - Number(b.time || 0))
  let lastMine = -1
  thread.forEach((x, i) => { if (String(x.uin) === String(selfId)) lastMine = i })
  const pending = thread.slice(lastMine + 1).filter((x) => String(x.uin) !== String(selfId) && !handled.has(x.id))
  return { thread, pending }
}

/**
 * 把说说下面的评论（含回复）整理成几行，给她当上下文。
 * @param {QzoneCommentRaw[] | null | undefined} comments get_qzone_msg_detail 的 comments
 * @param {{ selfId?: string, ownerQQ?: string, ownerName?: string, exclude?: string | number, max?: number }} [o] selfId / ownerQQ / ownerName；exclude = 要跳过的一级评论 id；max = 最多几行
 * @returns {string[]}
 */
export function summarizeComments(comments, { selfId, ownerQQ, ownerName = '管理员', exclude = '', max = 8 } = {}) {
  /** @param {QzoneCommentRaw} u */
  const who = (u) => (String(u.uin) === String(selfId) ? '你' : `${u.name || u.uin}${String(u.uin) === String(ownerQQ) ? `（你的${ownerName}）` : ''}`)
  const lines = []
  for (const c of comments || []) {
    if (String(c.comment_id ?? '') === String(exclude)) continue
    lines.push(`${who(c)}：${String(c.content).slice(0, 80)}`)
    for (const r of c.replies || []) lines.push(`  └ ${who(r)}：${String(r.content).slice(0, 80)}`)
  }
  return lines.length > max ? [...lines.slice(0, max), `……还有 ${lines.length - max} 条`] : lines
}

/** 好友动态里值得看的：别人发的说说（appid 311），不是广告、不是她自己的，24 小时内。
 * @param {QzoneFeedItem[] | null | undefined} feeds
 * @param {string} selfId
 * @param {number} [now]
 * @returns {QzoneFeedItem[]}
 */
export function pickFeeds(feeds, selfId, now = Date.now()) {
  return (feeds || []).filter((f) => f && f.appid === 311 && Number(f.uin) > 0 && String(f.uin) !== String(selfId) && f.key && now / 1000 - Number(f.time || 0) < 86400)
}

/**
 * @param {{
 *   getConfig: () => QzoneSocialConfig,
 *   onebot: NonNullable<NonNullable<Parameters<typeof createQzoneOneBot>[0]>['onebot']>,
 *   hub: {
 *     selfId?: string,
 *     logChat?: (chatId: string, who: string, text: string, uid?: unknown) => void,
 *     containsProtectedText?: (target: string, text: string) => boolean,
 *     checkOutgoingPrivacy?: (target: string, text: string) => Promise<boolean>,
 *     understandImages?: (args: { images: Array<{ data: string, mediaType: string, url?: string }>, context?: string, window?: string, chatId?: string, who?: string, userId?: string, mediaKind?: string, recordVisual?: boolean }) => Promise<{ ok: boolean, summary: string, tags: string[], saved?: boolean }>,
 *     runSystemTurn: (id: string, label: string, prompt: string, opts?: Record<string, unknown>) => Promise<string>,
 *   },
 *   fetchImageBytes?: (url: string) => Promise<{ data: string, mediaType: string, url: string } | null>,
 *   log: { debug: (...a: unknown[]) => void, info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void },
 *   mind?: { experience?: (e: Record<string, unknown>) => unknown } | null,
 * }} deps
 */
export function createQzoneSocial({ getConfig, onebot: rawOnebot, hub, log, mind, fetchImageBytes }) {
  const onebot = createQzoneOneBot({ onebot: rawOnebot, getConfig, log })
  const MAX_QZONE_IMAGE_BYTES = 8 * 1024 * 1024

  /** 安全下载公网动态配图（经 fetchGuarded 做严格 SSRF 防护 + 体积上限）。 @param {string} url */
  async function defaultFetchImageBytes(url) {
    try {
      const res = await fetchGuarded(url, { timeoutMs: 12_000 })
      if (!res.ok) {
        await res.body?.cancel?.().catch(() => {})
        return null
      }
      const buf = await readResponseBytes(res, MAX_QZONE_IMAGE_BYTES, '空间配图超过 8MB')
      if (!buf.length) return null
      const mediaType = mimeOf(buf)
      if (!mediaType.startsWith('image/')) return null
      return { data: buf.toString('base64'), mediaType, url }
    } catch (err) {
      const msg = errMsg(err)
      if (/内网|回环|本机|只允许\s*http|SSRF/i.test(msg)) log.warn('拦截不安全的空间动态配图链接：', msg)
      else log.debug('空间动态配图下载跳过：', msg)
      return null
    }
  }
  const loadQzoneImage = fetchImageBytes || defaultFetchImageBytes
  // 空间里看到的东西记进流水（chatId = qzone），每次整理记忆时从里面提炼关于好友的事
  /** @param {string} who @param {unknown} uin @param {string} text */
  const remember = (who, uin, text) => { try { hub.logChat?.('qzone', who, text, uin) } catch {} }
  const file = () => dataDir('qzone-social.json')
  /** @returns {QzoneSocialState} */
  const load = () => /** @type {QzoneSocialState} */ (readJson(file(), () => ({ day: '', count: 0, lastRun: 0, replied: {}, seen: [], history: [] })))
  /** @param {QzoneSocialState} s */
  const save = (s) => writeJson(file(), s)
  let busy = false
  let previewTask = false // 任务启动时是否试运行；中途切正式模式不能把已开始的预览发出去

  const self = () => String(hub.selfId || getConfig().botQQ)
  const owner = () => getConfig().ownerName || '管理员'
  // QQ 空间：明确公开（is_private=false 或 ugc_right=1）才算公开；其余和未知一律按私密。
  /** @param {{ is_private?: boolean, ugc_right?: number } | null | undefined} x */
  const hasVisibility = (x) => Boolean(x && (x.is_private === true || x.is_private === false || Number.isFinite(Number(x.ugc_right))))
  /** @param {{ is_private?: boolean, ugc_right?: number } | null | undefined} x */
  const privatePost = (x) => {
    if (!x) return true
    if (x.is_private === true) return true
    if (x.is_private === false) return false
    const right = Number(x.ugc_right)
    if (Number.isFinite(right)) return right !== 1
    return true
  }

  /** @param {string} prompt */
  async function write(prompt) {
    const out = await hub.runSystemTurn('qzone-social', 'QQ · 空间互动', `【空间互动，不是聊天，这一轮不会发到聊天里】\n${prompt}\n\n只输出评论正文本身，一两句、口语、不超过 40 个字，别加引号和前缀；不想评就只回 [沉默]。`, { timeoutMs: 120000 })
    return cleanComment(out, 60, { warn: (message) => log.warn(`空间评论：${message}`) })
  }

  /** @param {QzoneSocialState} s @param {Record<string, unknown>} item @param {boolean} [counts] */
  function record(s, item, counts = true) {
    s.history.unshift({ at: Date.now(), ...item })
    s.history = s.history.slice(0, 30)
    if (counts) s.count++ // 只有评论算进每天的上限，点赞不算
    try { save(s) } catch (error) { log.warn('空间状态保存失败：', errMsg(error)) }
  }

  /** @param {string} tid @param {string} content @param {string | number} [targetUin] */
  async function sendComment(tid, content, targetUin) {
    const cfg = getConfig()
    if (!cfg.enabled || !cfg.qzoneSocial.enabled || cfg.debug) return false
    // 草稿生成期间关闭分项开关也要在最终发送前复查。
    if (targetUin && !cfg.qzoneSocial.commentFriends) return false
    if (!targetUin && !cfg.qzoneSocial.replyOwn) return false
    if (previewTask || cfg.dryRun) {
      log.info(`试运行：本来要在空间评论（${targetUin || '自己'} / ${tid}）：${content}`)
      return false // 试运行不算已交付，不能标记 handled 或消耗当天额度
    }
    if (hub.containsProtectedText?.('system:qzone-social', content) || await hub.checkOutgoingPrivacy?.('system:qzone-social', content)) return false
    const latest = getConfig()
    if (!latest.enabled || !latest.qzoneSocial.enabled || latest.debug || latest.dryRun) return false
    if (targetUin && !latest.qzoneSocial.commentFriends) return false
    if (!targetUin && !latest.qzoneSocial.replyOwn) return false
    await onebot.call('comment_qzone', { tid, content, ...(targetUin ? { target_uin: Number(targetUin) } : {}) }, { timeoutMs: 30000 })
    log.info(`空间评论（${targetUin || '自己的说说'}）：${content}`)
    return true
  }

  /** 回复自己说说下别人的新评论。
   * @param {QzoneSocialState} s
   * @param {number} budget
   * @param {(() => Promise<void> | void) | undefined} [checkpoint]
   */
  async function replyOwn(s, budget, checkpoint) {
    let done = 0
    /** @typedef {{ msglist?: Array<{ tid: string, comment_num?: number, time: number, content?: string, images?: unknown[], is_private?: boolean, ugc_right?: number }> }} QzoneMsgListRes */
    /** @type {QzoneMsgListRes | null} */
    let list = null
    try {
      list = /** @type {QzoneMsgListRes | null} */ (await onebot.call('get_qzone_msg_list', { num: 5 }, { timeoutMs: 20000 }))
    } catch (error) {
      if (isEmptyQzoneListError(error)) {
        log.debug('QQ 空间说说列表为空（外部网关将 code=0 且 msglist=null 误报为结构异常，已按空列表跳过）：', errMsg(error))
        return 0
      }
      if (isQzoneAuthExpiredError(error)) throw new Error(QZONE_AUTH_EXPIRED_MSG)
      throw error
    }
    for (const m of list?.msglist || []) {
      if (done >= budget) break
      if (!(Number(m.comment_num) > 0) || Date.now() / 1000 - m.time > 3 * 86400) continue
      const d = /** @type {{ comments?: QzoneCommentRaw[] } | null} */ (await onebot.call('get_qzone_msg_detail', { tid: m.tid, num: 30 }, { timeoutMs: 20000 }))
      const handled = new Set(s.replied[m.tid] || [])
      for (const c of d?.comments || []) {
        if (done >= budget) break
        const t = pendingInThread(c, self(), handled)
        if (!t.pending.length) continue
        const last = t.pending[t.pending.length - 1]
        /** @param {QzoneCommentRaw} u */
        const name = (u) => (String(u.uin) === self() ? '你' : String(u.name || '') + (String(u.uin) === String(getConfig().ownerQQ) ? `（你的${owner()}）` : ''))
        const thread = t.thread.map((x) => `${name(x)}：${String(x.content).slice(0, 150)}`).join('\n')
        // 同一条说说下别人在聊的，也让她知道（不重复说、能接上大家的话）
        const others = summarizeComments(d?.comments, { selfId: self(), ownerQQ: getConfig().ownerQQ, ownerName: owner(), exclude: c.comment_id, max: 6 })
        const text = await write(`你在 QQ 空间发过一条说说：「${String(m.content).slice(0, 200)}」${m.images?.length ? `（配了 ${m.images.length} 张图）` : ''}\n` +
          (others.length ? `这条说说下面大家的评论：\n${others.join('\n')}\n\n` : '') +
          `你要回的是这一串：\n${thread}\n\n${last.name} 刚刚说了新的话，结合说说内容和上面的评论，用你的口气接着回 TA 一句。`)
        await checkpoint?.()
        const latest = getConfig()
        if (!latest.enabled || !latest.qzoneSocial.enabled || !latest.qzoneSocial.replyOwn || (checkpoint && latest.dryRun)) break
        // 模型做出决定后才处理这一串。发送失败时不要把 handled 写死，下一轮还要重试。
        if (!text) {
          if (getConfig().dryRun) continue
          for (const x of t.pending) {
            handled.add(x.id)
            remember(String(x.name || ''), x.uin, `在你的说说「${String(m.content).slice(0, 30)}」下面说：${String(x.content).slice(0, 200)}`)
          }
          s.replied[m.tid] = [...handled].slice(-200)
          continue
        }
        if (!(await sendComment(m.tid, `回复 ${last.name}：${text}`))) continue
        for (const x of t.pending) {
          handled.add(x.id)
          remember(String(x.name || ''), x.uin, `在你的说说「${String(m.content).slice(0, 30)}」下面说：${String(x.content).slice(0, 200)}`)
        }
        s.replied[m.tid] = [...handled].slice(-200)
        record(s, { kind: 'reply', who: last.name, post: String(m.content).slice(0, 30), text })
        if (!getConfig().dryRun) { try { mind?.experience?.({ text: `在空间回复了${last.name}的评论：${text}`, about: String(last.uin), secret: privatePost(m), tags: ['空间'], importance: 0.35 }) } catch (error) { log.warn('空间回复写入心智失败：', errMsg(error)) } }
        done++
      }
    }
    // 只留最近的说说的记录
    const keep = new Set((list?.msglist || []).map((m) => m.tid))
    for (const tid of Object.keys(s.replied)) if (!keep.has(tid)) delete s.replied[tid]
    return done
  }

  /** 逛好友动态：每条说说只判断一次，按概率点赞、评论。
   * @param {QzoneSocialState} s
   * @param {number} budget
   */
  async function browseFriends(s, budget) {
    const c = getConfig().qzoneSocial
    let done = 0
    const res = /** @type {{ feeds?: QzoneFeedItem[] } | null} */ (await onebot.call('get_qzone_feeds', { count: 15 }, { timeoutMs: 20000 }))
    const seen = new Set(s.seen)
    for (const f of pickFeeds(res?.feeds, self())) {
      if (!f.key) continue
      if (done >= budget) break
      if (seen.has(f.key)) continue
      const brief = String(f.html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
      remember(String(f.nickname || ''), f.uin, '发了说说：' + brief.slice(0, 300))
      const isOwner = String(f.uin) === String(getConfig().ownerQQ)
      const chance = isOwner ? Math.max(c.friendChance, c.ownerChance) : c.friendChance
      if (Math.random() >= chance) continue
      let content = ''
      let images = 0
      /** @type {string[]} */
      let existing = []
      /** @type {{ is_private?: boolean, ugc_right?: number, images?: string[], pic?: unknown, pics?: unknown } | null} */
      let detail = null
      try {
        const d = /** @type {{ content?: string, comments?: QzoneCommentRaw[], images?: string[], pic?: unknown, pics?: unknown, is_private?: boolean, ugc_right?: number } | null} */ (await onebot.call('get_qzone_msg_detail', { tid: f.key, target_uin: Number(f.uin), num: 10 }, { timeoutMs: 20000 }))
        detail = d
        content = String(d?.content || '')
        existing = summarizeComments(d?.comments, { selfId: self(), ownerQQ: getConfig().ownerQQ, ownerName: owner(), max: 8 })
      } catch {
        content = String(f.html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
      }
      const imageUrls = [...new Set([
        ...extractQzoneImageUrls(detail, 2),
        ...extractQzoneImageUrls(f, 2),
      ])].slice(0, 2)
      images = imageUrls.length
      let imageNote = images ? '（配了图）' : ''
      if (imageUrls.length && typeof hub.understandImages === 'function') {
        const downloaded = []
        for (const imgUrl of imageUrls) {
          const got = await loadQzoneImage(imgUrl)
          if (got) downloaded.push(got)
        }
        if (downloaded.length) {
          const curCfg = getConfig()
          const vision = await hub.understandImages({
            images: downloaded,
            context: `${isOwner ? owner() : f.nickname}发的 QQ 空间说说：${content.slice(0, 200)}`,
            chatId: `private:${f.uin}`,
            userId: String(f.uin),
            mediaKind: 'qzone_image',
            recordVisual: !previewTask && !curCfg.dryRun && !curCfg.debug,
          }).catch(() => ({ ok: false, summary: '', tags: [] }))
          if (vision?.ok && vision.summary) imageNote = `（配图画面：${vision.summary}）`
        }
      }
      const latest = getConfig()
      if (latest.enabled && latest.qzoneSocial.enabled && latest.qzoneSocial.like && !latest.dryRun) {
        try {
          await onebot.call('like_qzone', { tid: f.key, target_uin: Number(f.uin), abstime: Number(f.time) || 0 }, { timeoutMs: 20000 })
          record(s, { kind: 'like', who: f.nickname, post: content.slice(0, 30), text: '' }, false)
        } catch (error) { log.debug('点赞失败：', errMsg(error)) }
      }
      const text = await write(`你在刷 QQ 空间，看到${isOwner ? `你的${owner()}` : `好友 ${f.nickname}`}发的说说：「${content.slice(0, 300) || '（只有图片）'}」${imageNote}\n` +
        (existing.length ? `下面已经有这些评论：\n${existing.join('\n')}\n\n` : '') +
        `想评论的话，结合说说内容${existing.length ? '和下面大家在聊的（别重复别人说过的话，可以接大家的梗）' : ''}，用你的口气评一句（像朋友之间随手评论那样）。`)
      if (!text) { if (!getConfig().dryRun) seen.add(f.key); continue }
      const sentComment = await sendComment(f.key, text, f.uin)
      if (!sentComment) continue // 开关被关/隐私阻止都留到下次，不标记已看
      seen.add(f.key)
      s.seen = [...seen].slice(-300)
      record(s, { kind: 'comment', who: f.nickname, post: content.slice(0, 30), text })
      if (!getConfig().dryRun) { try { mind?.experience?.({ text: `在空间评论了${isOwner ? owner() : f.nickname}的说说「${content.slice(0, 24)}」：${text}`, about: String(f.uin), secret: privatePost(hasVisibility(detail) ? detail : f), tags: ['空间'] }) } catch (error) { log.warn('空间评论写入心智失败：', errMsg(error)) } }
      done++
    }
    s.seen = [...seen].slice(-300)
    return done
  }

  /** @param {{ force?: boolean, scope?: 'all' | 'replies' | 'friends', checkpoint?: () => Promise<void> | void }} [opts] */
  async function run({ force = false, scope = 'all', checkpoint } = {}) {
    const cfg = getConfig()
    const c = cfg.qzoneSocial
    if (busy) return { ok: false, message: '正在逛空间' }
    if (!force) {
      const allowed = canRun(scope)
      if (allowed !== true) return { ok: false, message: allowed }
    }
    busy = true
    previewTask = cfg.dryRun
    const s = load()
    if (s.day !== dayKey()) Object.assign(s, { day: dayKey(), count: 0 })
    const repliesEnabled = scope !== 'friends' && c.replyOwn
    if (scope !== 'replies') s.lastRun = Date.now()
    if (repliesEnabled) s.lastReplyCheck = Date.now()
    try {
      const left = Math.max(0, c.maxPerDay - s.count)
      if (!left) return { ok: true, message: '今天互动够多了', replies: 0, comments: 0 }
      const replies = repliesEnabled ? await replyOwn(s, Math.min(3, left), checkpoint) : 0
      const comments = scope !== 'replies' && c.commentFriends ? await browseFriends(s, Math.min(2, Math.max(0, c.maxPerDay - s.count))) : 0
      return { ok: true, message: `回了 ${replies} 条评论，评了 ${comments} 条好友说说`, replies, comments }
    } catch (error) {
      const msg = isQzoneAuthExpiredError(error) ? QZONE_AUTH_EXPIRED_MSG : errMsg(error)
      log.warn('逛空间出错：', msg)
      return { ok: false, message: msg }
    } finally {
      try { save(s) } catch (error) { log.warn('空间状态保存失败：', errMsg(error)) }
      busy = false
      previewTask = false
    }
  }

  /** @param {'all' | 'replies' | 'friends'} [scope] @returns {true | string} */
  function canRun(scope = 'all') {
    const cfg = getConfig()
    const c = cfg.qzoneSocial
    if (!cfg.enabled || !c.enabled) return '逛空间没打开'
    if (cfg.dryRun || cfg.debug) return '当前模式暂停自动空间互动'
    if (busy) return '正在逛空间'
    if (scope === 'replies' && !c.replyOwn) return '回复自己的空间评论已关闭'
    if (scope === 'friends' && !c.commentFriends) return '好友空间互动已关闭'
    if (!c.replyOwn && !c.commentFriends) return '空间评论和好友互动都已关闭'
    const current = load()
    if (c.maxPerDay <= (current.day === dayKey() ? current.count : 0)) return '今天的空间互动次数已用完'
    if (scope === 'replies' && Date.now() - (current.lastReplyCheck || 0) < 5 * 60_000) return '刚查过新评论'
    return true
  }

  return { run, canRun, state: () => {
    const s = load()
    return { count: s.day === dayKey() ? s.count : 0, lastRun: s.lastRun, lastReplyCheck: s.lastReplyCheck || 0, history: s.history.slice(0, 15) }
  } }
}
