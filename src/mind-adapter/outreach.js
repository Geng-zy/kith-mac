// 主动联系管理员、熟人冷场轻量分享、分享排队和“上次找你还没回”的状态。
import { join } from 'node:path'
import { estimateTokens } from '../core/tokens.js'
import { inRange, minuteOfDay, parseRange } from '../core/clock.js'
import { classifyDeliveryReceipt, clearAtomicPendingMarker, readAtomicPendingMarker, writeAtomicPendingMarker } from './delivery-receipt.js'

const SOCIAL_COOLDOWN_MS = 360 * 60_000
const SOCIAL_JOURNAL_WINDOW_MS = 24 * 3600_000
const SOCIAL_JOURNAL_KINDS = new Set(['bili', 'meal', 'art', 'song', 'dream'])
const SOCIAL_PRIVATE_TEXT_RE = /(?:私聊|秘密|保密|别告诉|别往外说|别说出去|悄悄话|隐私|我们(?:之间|的关系))/u

/** @param {unknown} x @param {number} n */
const clipText = (x, n) => [...String(x || '').toWellFormed()].slice(0, n).join('')

/**
 * 将生活日志格式化为自然具体的分享由头（支持 bili / art / song / dream / meal / thought）。
 * @param {import('../../types/kith-mind.d.ts').MindInnerJournalEntry} entry
 * @param {'owner' | 'social'} [audience]
 */
export function formatJournalShareReason(entry, audience = 'owner') {
  const snippet = clipText(String(entry.text || '').replace(/\s+/g, ' ').trim(), 140)
  if (!snippet) return ''
  const meta = entry.meta && typeof entry.meta === 'object' ? entry.meta : null
  const metaTitle = typeof meta?.title === 'string' ? clipText(meta.title.trim(), 60) : ''
  const metaUrl = typeof meta?.url === 'string' ? clipText(meta.url.trim(), 140) : ''
  const who = audience === 'owner' ? '管理员' : '大家'
  if (entry.kind === 'bili') {
    const titlePart = metaTitle && !snippet.includes(metaTitle) ? `《${metaTitle}》` : ''
    const urlPart = metaUrl && !snippet.includes(metaUrl) ? ` ${metaUrl}` : ''
    return `刚在 B 站刷到一个有意思的视频${titlePart}，想顺口分享一下：${snippet}${urlPart}`
  }
  if (entry.kind === 'art') {
    return `刚自己画完了一张画，想跟${who}分享一下：${snippet}`
  }
  if (entry.kind === 'song') {
    return `刚自己翻唱完一首歌，想跟${who}聊聊：${snippet}`
  }
  if (entry.kind === 'dream') {
    return `想起刚做过的一个梦，想顺口聊聊：${snippet}`
  }
  if (entry.kind === 'thought') {
    return `刚才自己待着突然想到一件事，想找${who}说说：${snippet}`
  }
  if (entry.kind === 'meal') {
    return `刚吃过饭，想顺口聊一句：${snippet}`
  }
  return `最近有点新鲜事想分享：${snippet}`
}

/**
 * @typedef {{ at: number, reason: string, kind: string }} OutreachPending
 * @typedef {{ pending: OutreachPending | null, day: string, count: number, log: OutreachPending[], consecutiveMisses?: number, lastMissAt?: number, lastMissDay?: string }} OutreachState
 * @typedef {{ day: string, count: number, lastAt: number, lastChatId: string, unknownAt?: number, unknownDay?: string, log: Array<{ at: number, chatId: string, kind: string, entryId: string, reason: string }> }} SocialOutreachState
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   opts: {
 *     dir?: string,
 *     memoryDb?: boolean,
 *     getConfig?: () => { enabled?: boolean, dryRun?: boolean, ownerName?: string } | null | undefined,
 *     reachOut?: (o: { chatId: string, userId: string, note: string }) => Promise<boolean | { tokens?: number, delivered?: boolean, status?: string, silent?: boolean } | void>,
 *     reachSocial?: (o: { chatId: string, kind: 'private' | 'group', userId: string, groupId: string, nickname: string, note: string }) => Promise<boolean | { tokens?: number, delivered?: boolean, status?: string, silent?: boolean } | void>,
 *   },
 *   ownerOf: () => string,
 *   ownerChat: () => string,
 *   parseChat: (chatId: string) => { id: string, kind: string, platform?: string } | null,
 *   now: () => number,
 *   debug: () => boolean,
 *   isClosed: () => boolean,
 *   pickSocialTarget?: (opt?: { excludeChatId?: string }) => import('./social-preferences.js').SocialShareTarget | null,
 * }} deps
 */
export function createOutreach({ mind, opts, ownerOf, ownerChat, parseChat, now, debug, isClosed, pickSocialTarget }) {
  const SHARE_TTL = 2 * 86400000
  /** @returns {Array<{ at: number, shown: number, text: string, url?: string, hint?: string, by?: string }>} */
  const sharesOf = () => { const v = mind._store.get('shares', /** @type {Array<{ at: number, shown: number, text: string, url?: string, hint?: string }>} */ ([])); return Array.isArray(v) ? v : [] }

  /** 和管理员私聊时想起来的「之前想给他看的」：每条最多想起四次，两天后就算了。 */
  function pendingShares() {
    const list = sharesOf().filter((x) => now() - x.at < SHARE_TTL && x.shown < 4)
    if (!list.length) return ''
    mind._store.set('shares', list.map((x) => ({ ...x, shown: x.shown + 1 })))
    return '（你之前刷到、想给他看的：' + list.slice(0, 4).map((x) => x.text + (x.url ? ' ' + x.url : '') + (x.hint ? `（${x.hint}）` : '')).join('；') + '。聊到合适的时候可以提，不提也行。）'
  }

  /** @returns {OutreachState} */
  function outreachState() {
    const raw = mind._store.get('outreach', /** @type {OutreachState | null} */ (null))
    return {
      pending: raw?.pending ?? null,
      day: String(raw?.day || ''),
      count: Number(raw?.count) || 0,
      log: Array.isArray(raw?.log) ? raw.log : [],
      consecutiveMisses: Math.max(0, Number(raw?.consecutiveMisses) || 0),
      lastMissAt: Math.max(0, Number(raw?.lastMissAt) || 0),
      lastMissDay: String(raw?.lastMissDay || ''),
    }
  }

  /** 管理员回复后重置连续未回退避计数（忽略早于最近一次未回的补录旧消息）。 @param {number} [at] */
  function resetMisses(at = 0) {
    const o = outreachState()
    if (!o.consecutiveMisses && !o.lastMissAt && !o.lastMissDay) return false
    if (at && o.lastMissAt && at < o.lastMissAt) return false
    o.consecutiveMisses = 0
    o.lastMissAt = 0
    o.lastMissDay = ''
    mind._store.set('outreach', o)
    return true
  }

  let lastOwnerAt = 0
  let reachingOwner = false
  /** @param {unknown} at */
  function noteContact(at) { lastOwnerAt = Math.max(lastOwnerAt, Number(at) || 0) }
  const lastContact = () => lastOwnerAt

  /** 能不能找：勿扰时段、每天上限、上次找你还没回就不追着发。 @returns {true | string} */
  function canReachOwner() {
    if (!ownerOf() || typeof opts.reachOut !== 'function') return '没有管理员'
    if (mind.setting('motivation.speakUp') === false) return '主动联系已关闭'
    if (opts.getConfig?.()?.enabled === false || opts.getConfig?.()?.dryRun || debug()) return '当前模式暂停主动联系'
    if (reachingOwner) return '正在准备上一条主动消息'
    const o = outreachState()
    if (o.pending) return '上次找你还没回'
    if (markerFile && readAtomicPendingMarker(markerFile)?.status === 'unknown') return '上次主动联系投递结果未知'
    const tz = mind.identity().timezone
    const quiet = parseRange(String(mind.setting('motivation.quietHours') || ''))
    if (quiet && inRange(minuteOfDay(now(), tz), quiet)) return '勿扰时段'
    const cap = Number(mind.setting('motivation.dailyOutreachCap')) || 0
    if (cap && o.day === mind.today() && o.count >= cap) return '今天找够了'
    const misses = Math.max(0, Number(o.consecutiveMisses) || 0)
    if (misses >= 2 && o.lastMissDay === mind.today()) return '连续未回复，今天先不再打扰'
    if (misses >= 1 && o.lastMissAt) {
      const cooldownMs = Math.min(24 * 3600000, 4 * 3600000 * Math.pow(2, misses - 1))
      if (now() - o.lastMissAt < cooldownMs) return '上次找你还没回，先缓一缓再联系'
    }
    if (now() - lastOwnerAt < 30 * 60000) return '刚和你聊过'
    return true
  }
  const markerFile = !opts.memoryDb && opts.dir ? join(opts.dir, 'outreach-pending.json') : ''

  /** 让她主动找你：给她一句由头，话由她自己说（不想说可以不说）。
   * @param {unknown} reason
   * @param {{ kind?: string }} [arg]
   */
  async function reachOwner(reason, { kind = 'miss' } = {}) {
    const chatId = ownerChat()
    if (!chatId || typeof opts.reachOut !== 'function') return { ok: false, summary: '没有可用的管理员私聊' }
    if (reachingOwner) return { ok: false, summary: '正在准备上一条主动消息' }
    if (opts.getConfig?.()?.enabled === false || opts.getConfig?.()?.dryRun || debug()) return { ok: false, summary: '当前模式暂停主动联系' }
    const ok = canReachOwner()
    if (ok !== true && kind !== 'permission') return { ok: false, summary: ok }
    const why = String(reason || '想你了').slice(0, 200)
    const note = kind === 'permission'
      ? `【心里的打算，不是管理员说的话】${why}`
      : `【心里的打算，不是管理员说的话】你想主动找管理员说话。由头：${why}。用你自己的口气，一两句就好；只用真实发生过的事，不要编；觉得他在忙或者其实不想说，就只回 [沉默]。`
    const estimate = estimateTokens(note) + 1600
    const budget = kind === 'permission' ? null : mind.budget.reserve('action', estimate)
    if (kind !== 'permission' && !budget) return { ok: false, summary: '今天的后台模型预算不足', deferred: true }
    const startedAt = now()
    reachingOwner = true
    writeAtomicPendingMarker(markerFile, { chatId, kind, reason: why, at: startedAt, status: 'pending' })
    try {
      const target = parseChat(chatId)
      const receipt = await opts.reachOut({ chatId, userId: target?.id || '', note })
      if (isClosed()) return { ok: false, summary: '主动联系已停止' }
      const classified = classifyDeliveryReceipt(receipt)
      if (classified.tokens || classified.status === 'delivered' || classified.status === 'silent') budget?.(classified.tokens || estimate)
      if (classified.status === 'unknown') {
        writeAtomicPendingMarker(markerFile, { chatId, kind, reason: why, at: startedAt, status: 'unknown' })
        return { ok: false, status: 'unknown', summary: '主动消息投递结果未确认' }
      }
      clearAtomicPendingMarker(markerFile)
      if (classified.status === 'silent') return { ok: false, status: 'silent', summary: '她决定这次先不说（沉默）' }
      if (classified.status !== 'delivered') return { ok: false, status: 'not-sent', summary: '没有确认发出主动消息' }
      const o = outreachState()
      const at = now()
      if (o.day === mind.today()) o.count++
      else { o.day = mind.today(); o.count = 1 }
      if (lastOwnerAt < startedAt) o.pending = { at, reason: why, kind }
      o.log = [{ at, reason: why, kind }, ...o.log].slice(0, 75)
      mind._store.set('outreach', o)
      return { ok: true, status: 'delivered', summary: why, outcome: 0.5 }
    } catch (error) {
      clearAtomicPendingMarker(markerFile)
      const code = error && typeof error === 'object' && 'code' in error ? error.code : ''
      return { ok: false, status: 'not-sent', summary: code === 'BUDGET' ? '今天的后台模型预算不足' : '主动消息未发出', deferred: code === 'BUDGET' }
    } finally {
      if (!isClosed()) budget?.()
      reachingOwner = false
    }
  }

  /** 你回了：开心，下次更愿意找你；一直没回：有点失落，不再追着发。 */
  function checkOutreach(contactAt = 0, live = false) {
    const o = outreachState()
    if (!o.pending) return
    const wait = (Number(mind.setting('motivation.outreachWaitHours')) || 4) * 3600000
    const ownerTarget = mind.identity().ownerId || mind.canon(ownerOf())
    if (contactAt > 0 && contactAt >= (live ? Math.floor(o.pending.at / 1000) * 1000 : o.pending.at)) {
      if (o.pending.kind !== 'permission') {
        mind.motivation.feedback('reach_owner', 0.9)
        mind.emotion.feel([{ name: '快乐', intensity: 0.4, target: ownerTarget, why: '找他，他回了', importance: 0.4 }], { source: 'outreach' })
        o.consecutiveMisses = 0
        o.lastMissAt = 0
        o.lastMissDay = ''
      }
      o.pending = null
    } else if (now() - o.pending.at > wait) {
      if (o.pending.kind !== 'permission') {
        mind.motivation.feedback('reach_owner', 0.2)
        mind.emotion.feel([{ name: '失落', intensity: 0.4, target: ownerTarget, why: '找他，他没回', importance: 0.4 }], { source: 'outreach' })
        o.consecutiveMisses = Math.max(0, Number(o.consecutiveMisses) || 0) + 1
        o.lastMissAt = now()
        o.lastMissDay = mind.today()
      }
      o.pending = null
    } else return
    mind._store.set('outreach', o)
  }

  let reachingSocial = false

  /** @returns {SocialOutreachState} */
  function socialOutreachState() {
    const raw = mind._store.get('outreach.social', /** @type {SocialOutreachState | null} */ (null))
    return {
      day: String(raw?.day || ''),
      count: Math.max(0, Number(raw?.count) || 0),
      lastAt: Math.max(0, Number(raw?.lastAt) || 0),
      lastChatId: String(raw?.lastChatId || ''),
      unknownAt: Math.max(0, Number(raw?.unknownAt) || 0),
      unknownDay: String(raw?.unknownDay || ''),
      log: Array.isArray(raw?.log) ? raw.log : [],
    }
  }

  /**
   * 严格校验一条生活日志是否允许对外社交分享（零泄露 ownerOnly / private / 他人私聊 / 管理员与他人的称呼）。
   * 同时核验正文及渲染时会拼出的 meta.title / meta.url，不区分大小写。
   * @param {import('../../types/kith-mind.d.ts').MindInnerJournalEntry | null | undefined} entry
   */
  function isPublicSocialJournal(entry) {
    if (!entry || entry.visibility !== 'shareable' || entry.sharedAt != null) return false
    if (!SOCIAL_JOURNAL_KINDS.has(entry.kind)) return false
    const meta = entry.meta && typeof entry.meta === 'object' ? entry.meta : null
    if (meta?.ownerOnly || meta?.crossPersonPrivate || meta?.privateOnly) return false
    const text = String(entry.text || '').trim()
    if (!text) return false
    const renderedParts = [
      text,
      typeof meta?.title === 'string' ? meta.title.trim() : '',
      typeof meta?.url === 'string' ? meta.url.trim() : '',
    ].filter(Boolean)
    const combined = renderedParts.join(' ')
    if (SOCIAL_PRIVATE_TEXT_RE.test(combined) || combined.includes('管理员')) return false
    const combinedLow = combined.toLowerCase()
    /** @type {string[]} */
    const forbidden = []
    const ownerCall = String(mind.self?.ownerCall?.() || '').trim()
    const ownerName = String(opts.getConfig?.()?.ownerName || '').trim()
    for (const term of [ownerCall, ownerName]) {
      if (term && term !== '管理员' && [...term].length >= 2) forbidden.push(term.toLowerCase())
    }
    try {
      for (const p of mind.listPeople?.() || []) {
        for (const alias of [p.name, ...(Array.isArray(p.aliases) ? p.aliases : [])]) {
          const clean = String(alias || '').trim()
          if ([...clean].length >= 2) forbidden.push(clean.toLowerCase())
        }
      }
    } catch {}
    if (forbidden.some((f) => combinedLow.includes(f))) return false
    return true
  }

  /** 挑选一条 24 小时内未分享的纯公开个人生活日志。 */
  function pickPublicSocialJournal() {
    if (!mind.journal) return null
    const list = mind.journal.unshared({ since: now() - SOCIAL_JOURNAL_WINDOW_MS, limit: 20 })
    return list.find((entry) => isPublicSocialJournal(entry)) || null
  }

  /** 统一校验并解析一次熟人分享的门槛、日志与对象，避免重复查询。 */
  function resolveSocialGate() {
    if (mind.setting('motivation.proactiveSocial') !== true) return { ok: false, reason: '熟人主动破冰未开启' }
    if (typeof opts.reachSocial !== 'function') return { ok: false, reason: '没有可用的社交分享入口' }
    if (opts.getConfig?.()?.enabled === false || opts.getConfig?.()?.dryRun || debug()) return { ok: false, reason: '当前模式暂停主动分享' }
    if (reachingSocial) return { ok: false, reason: '正在准备上一条社交分享' }
    if (mind.body.state({ persist: false }).asleep) return { ok: false, reason: '睡着了' }
    const tz = mind.identity().timezone
    const quiet = parseRange(String(mind.setting('motivation.quietHours') || ''))
    if (quiet && inRange(minuteOfDay(now(), tz), quiet)) return { ok: false, reason: '勿扰时段' }
    const s = socialOutreachState()
    if (s.day === mind.today() && s.count >= 1) return { ok: false, reason: '今天已经向熟人分享过一次了' }
    if (s.unknownDay === mind.today()) return { ok: false, reason: '上次社交分享投递结果未知，今天先不再重试' }
    if (s.lastAt && now() - s.lastAt < SOCIAL_COOLDOWN_MS) return { ok: false, reason: '刚和熟人分享过，先缓一缓' }
    const entry = pickPublicSocialJournal()
    if (!entry) return { ok: false, reason: '没有可对外分享的公开生活日志' }
    const target = pickSocialTarget?.({ excludeChatId: s.lastChatId }) || null
    if (!target) return { ok: false, reason: '暂时没有合适破冰的熟人或熟人群' }
    return { ok: true, entry, target }
  }

  /** 能不能在熟人/熟人群做轻量破冰分享：受开关、勿扰时段、每日 1 次上限、360 分钟冷却与安全日志约束。 @returns {true | string} */
  function canReachSocial() {
    const gate = resolveSocialGate()
    return gate.ok ? true : String(gate.reason || '暂不可分享')
  }

  /**
   * 在 `motivation.proactiveSocial === true` 时向一位熟人好友或熟人群分享一条纯公开个人生活日志。
   * 绝不分享 ownerOnly / private 日志；发送确认后调用 `mind.journal.markShared(entry.id)`。
   */
  async function reachSocial() {
    const gate = resolveSocialGate()
    if (!gate.ok || !gate.entry || !gate.target || typeof opts.reachSocial !== 'function') {
      return { ok: false, summary: gate.reason || '暂不可分享' }
    }
    const { entry, target } = gate
    const why = clipText(formatJournalShareReason(entry, 'social'), 200)
    if (!why) return { ok: false, summary: '没有可对外分享的公开生活日志' }
    const note = target.kind === 'group'
      ? `【心里的打算，不是群友说的话】群里安静了一阵，你想顺手丢一件自己最近的公开小事破冰。由头：${why}。用你平时在群里的自然口气，一两句就好；只聊你自己的这点公开日常，绝不提管理员或任何人的私聊内容；觉得不合适就只回 [沉默]。`
      : `【心里的打算，不是对方说的话】你想顺手跟熟悉的朋友分享一件自己的公开日常小事。由头：${why}。用你平时跟 ta 聊天的自然口气，一两句就好；只聊你自己的这点公开日常，绝不提管理员或其他人的私事；觉得打扰或者不想说就只回 [沉默]。`
    const estimate = estimateTokens(note) + 1600
    const budget = mind.budget.reserve('action', estimate)
    if (!budget) return { ok: false, summary: '今天的后台模型预算不足', deferred: true }
    reachingSocial = true
    try {
      const receipt = await opts.reachSocial({
        chatId: target.chatId,
        kind: target.kind,
        userId: target.userId,
        groupId: target.groupId,
        nickname: target.name,
        note,
      })
      if (isClosed()) return { ok: false, summary: '社交分享已停止' }
      const classified = classifyDeliveryReceipt(receipt)
      if (classified.tokens || classified.status === 'delivered' || classified.status === 'silent') budget(classified.tokens || estimate)
      if (classified.status === 'unknown') {
        const cur = socialOutreachState()
        cur.unknownAt = now()
        cur.unknownDay = mind.today()
        mind._store.set('outreach.social', cur)
        return { ok: false, status: 'unknown', summary: '社交分享投递结果未确认' }
      }
      if (classified.status === 'silent') return { ok: false, status: 'silent', summary: '她决定这次先不说（沉默）' }
      if (classified.status !== 'delivered') return { ok: false, status: classified.status, summary: '没有确认发出社交分享消息' }
      const cur = socialOutreachState()
      const at = now()
      if (cur.day === mind.today()) cur.count++
      else { cur.day = mind.today(); cur.count = 1 }
      cur.lastAt = at
      cur.lastChatId = target.chatId
      cur.unknownAt = 0
      cur.unknownDay = ''
      cur.log = [{ at, chatId: target.chatId, kind: target.kind, entryId: entry.id, reason: why }, ...cur.log].slice(0, 30)
      mind._store.set('outreach.social', cur)
      mind.journal?.markShared?.(entry.id, at)
      return { ok: true, status: 'delivered', summary: why, chatId: target.chatId, kind: target.kind, entryId: entry.id, outcome: 0.55 }
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : ''
      return { ok: false, status: 'not-sent', summary: code === 'BUDGET' ? '今天的后台模型预算不足' : '社交分享未发出', deferred: code === 'BUDGET' }
    } finally {
      if (!isClosed()) budget()
      reachingSocial = false
    }
  }

  function clearRuntime() {
    lastOwnerAt = 0
    clearAtomicPendingMarker(markerFile)
  }

  return { SHARE_TTL, sharesOf, pendingShares, outreachState, canReachOwner, reachOwner, checkOutreach, resetMisses, noteContact, lastContact, socialOutreachState, canReachSocial, reachSocial, clearRuntime }
}
