// 主动联系管理员、分享排队和“上次找你还没回”的状态。
import { join } from 'node:path'
import { estimateTokens } from '../core/tokens.js'
import { inRange, minuteOfDay, parseRange } from '../core/clock.js'
import { classifyDeliveryReceipt, clearAtomicPendingMarker, readAtomicPendingMarker, writeAtomicPendingMarker } from './delivery-receipt.js'

/**
 * @typedef {{ at: number, reason: string, kind: string }} OutreachPending
 * @typedef {{ pending: OutreachPending | null, day: string, count: number, log: OutreachPending[], consecutiveMisses?: number, lastMissAt?: number, lastMissDay?: string }} OutreachState
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   opts: {
 *     dir?: string,
 *     memoryDb?: boolean,
 *     getConfig?: () => { enabled?: boolean, dryRun?: boolean } | null | undefined,
 *     reachOut?: (o: { chatId: string, userId: string, note: string }) => Promise<boolean | { tokens?: number, delivered?: boolean, status?: string, silent?: boolean } | void>,
 *   },
 *   ownerOf: () => string,
 *   ownerChat: () => string,
 *   parseChat: (chatId: string) => { id: string, kind: string, platform?: string } | null,
 *   now: () => number,
 *   debug: () => boolean,
 *   isClosed: () => boolean,
 * }} deps
 */
export function createOutreach({ mind, opts, ownerOf, ownerChat, parseChat, now, debug, isClosed }) {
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

  return { SHARE_TTL, sharesOf, pendingShares, outreachState, canReachOwner, reachOwner, checkOutreach, resetMisses, noteContact, lastContact }
}
