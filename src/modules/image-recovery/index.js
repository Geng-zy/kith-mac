import { randomUUID } from 'node:crypto'
import { parseChat } from '../../core/ids.js'
import { isInputRejection } from '../../core/input-rejection.js'

export { isInputRejection }

/**
 * @typedef {import('../../../types/kith-features.d.ts').DshSessionHandle} SessionHandle
 * @typedef {{ type?: string, seq: number, data?: { turn?: unknown, reason?: { kind?: string, error?: { code?: string, message?: string }, failure?: { code?: string, message?: string } }, source?: { kind?: string }, stream?: Array<{ chunk?: { type?: string }, type?: string }> } }} RecoveryEvent
 */

// 上游或网关因图片/输入拒收后安全脱敏，防止整条会话死锁；不自动重试、不删除原聊天记录或附件。
/** @param {RecoveryEvent | null | undefined} event */
export function isImageRejection(event) {
  const reason = event?.data?.reason
  if (event?.type !== 'turn/end' || reason?.kind !== 'error') return false
  const error = reason.error || reason.failure
  if (error?.code !== 'PI_AI_ERROR') return false
  const message = error.message || ''
  // 只认明确的输入图片拒收，不吞掉通用内容审查。
  return /\bthe content of image_url\.url field is unsafe\b/i.test(message) ||
    (/\binput new_sensitive\b/i.test(message) &&
      /\bimage is sensitive\b/i.test(message) && /\(1026\)/.test(message))
}

/** @param {RecoveryEvent[]} events */
export function lastImageRejection(events) {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]
    if (e.type === 'turn/start') return null
    if (e.type === 'turn/end') return isImageRejection(e) ? e : null
  }
  return null
}

/** @param {SessionHandle} session @param {RecoveryEvent[]} events @param {number} cutoff */
export function imageTargets(session, events, cutoff) {
  const current = new Set(session.surface?.nodes || [])
  const targets = []
  for (const event of events) {
    if (event.seq > cutoff || !current.has(event.seq) || !event.type || !['user/message', 'tool/result'].includes(event.type)) continue
    const message = session.surface?.deriveEventMessage(event)
    const imageIndexes = []
    let imageIndex = 0
    for (const block of message?.content || []) {
      if (block.type !== 'image') continue
      if (block.offloaded !== true) imageIndexes.push(imageIndex)
      imageIndex++
    }
    if (imageIndexes.length) targets.push({ seq: event.seq, imageIndexes })
  }
  return targets
}

// 通用整轮输入拒收由 core/input-rejection.js 统一判定。

/** @param {SessionHandle} session @param {RecoveryEvent[]} events @param {RecoveryEvent} failure */
export function rejectedInputPlan(session, events, failure) {
  if (!isInputRejection(failure)) return null
  const start = events.findLast((e) => e.seq < failure.seq && e.type === 'turn/start' && e.data?.turn === failure.data?.turn)
  if (!start) return null
  const turn = events.filter((e) => e.seq > start.seq && e.seq <= failure.seq)
  if (turn.some((e) => Boolean(e.type && ['assistant/message', 'tool/result'].includes(e.type)))) return null
  if (turn.some((e) => e.type === 'assistant/attempt' && (e.data?.stream || []).some((item) => {
    const c = item.chunk || item
    return Boolean(c.type && ['text-delta', 'reasoning-delta', 'tool-call-start', 'tool-call-delta', 'block-start', 'block-end'].includes(c.type))
  }))) return null
  const current = new Set(session.surface?.nodes || [])
  const inputs = turn.filter((e) => e.type === 'user/message' && current.has(e.seq))
  if (!inputs.some((e) => Boolean(e.data?.source?.kind && ['kith', 'user'].includes(e.data.source.kind)))) return null
  const wanted = new Set(inputs.map((e) => e.seq))
  /** @type {number[][]} */
  const ranges = []
  /** @type {number[] | null} */
  let range = null
  for (const seq of session.surface?.nodes || []) {
    if (!wanted.has(seq)) { range = null; continue }
    if (!range) { range = []; ranges.push(range) }
    range.push(seq)
  }
  return { inputs, ranges }
}

/** @param {import('../../../types/kith-features.d.ts').FeatureApi} api @param {SessionHandle} session @param {RecoveryEvent[]} events @param {RecoveryEvent} failure */
export async function withdrawRejectedInput(api, session, events, failure) {
  const plan = rejectedInputPlan(session, events, failure)
  if (!plan) return 0
  // 规划与原子替换之间不再 await，防止新入站消息滑入被替换区间。
  session.append(plan.ranges.map((seqs) => ['user/message', {
    id: randomUUID(),
    role: 'user',
    source: { kind: 'kith-input-recovery' },
    content: [{ type: 'text', text: '（之前一轮输入被服务端拒绝，已退出后续上下文；该轮没有回复。）' }],
  }, { surfaceOp: { op: 'replace', startSeq: seqs[0], endSeq: seqs.at(-1) }, sourceEventSeqs: seqs }]))
  api.core.hub.discardRejectedInputs?.(session.id, plan.inputs)
  await api.dsh.sessions.flush(session)
  api.log.info('被拒的本轮输入已退出后续上下文；原始记录保留，本轮不重试。')
  return plan.inputs.length
}

/**
 * @param {import('../../../types/kith-features.d.ts').FeatureApi} api
 * @param {NonNullable<import('../../../types/kith-features.d.ts').DshHost['sessionQuery']>} query
 */
function inputRecovery(api, query) {
  let stopped = false
  let withdrawn = 0
  /** @type {Map<string, Promise<void>>} */
  const pending = new Map()
  const checked = new WeakSet()
  /** @param {SessionHandle} session */
  const owned = (session) => Boolean(parseChat(api.core.hub.chatOfSession?.(session.id) || ''))

  /** @param {SessionHandle} session @param {RecoveryEvent} [failure] */
  function schedule(session, failure) {
    if (stopped || !owned(session)) return Promise.resolve()
    if (!failure && checked.has(session)) return pending.get(session.id) || Promise.resolve()
    checked.add(session)
    const previous = pending.get(session.id) || Promise.resolve()
    const run = previous.then(async () => {
      if (stopped || !owned(session)) return
      const lease = await query.observeSession(session.id, { projectionMode: 'none' })
      try {
        if (stopped || !owned(session) || api.dsh.sessions.get(session.id) !== session) return
        const events = /** @type {RecoveryEvent[]} */ (lease.events)
        const failures = failure ? [failure] : []
        if (!failure) {
          for (let i = events.length - 1; i >= 0; i--) {
            const e = events[i]
            if (e.type !== 'turn/end') continue
            if (!isInputRejection(e)) break
            failures.unshift(e)
          }
        }
        for (const e of failures) withdrawn += await withdrawRejectedInput(api, session, events, e)
      } finally { lease[Symbol.dispose]?.() }
    }).catch(() => { if (!stopped) api.log.warn('被拒输入未能退出上下文；请检查会话，未自动重试。') })
    pending.set(session.id, run)
    run.finally(() => { if (pending.get(session.id) === run) pending.delete(session.id) })
    return run
  }

  const offRequest = api.dsh.on('agent/request-error', async (/** @type {{ agent?: { session?: SessionHandle }, turn?: unknown, failure?: { code?: string, message?: string } }} */ info, /** @type {() => Promise<{ kind?: string } | null | undefined>} */ next) => {
    const action = await next()
    const session = info.agent?.session
    if (session && action?.kind !== 'retry') {
      /** @type {RecoveryEvent} */
      const failure = { type: 'turn/end', seq: session.seq ?? 0, data: { turn: info.turn, reason: { kind: 'error', error: info.failure } } }
      if (isInputRejection(failure)) await schedule(session, failure)
    }
    return action
  }, { global: true })
  const offEvent = api.dsh.on('session/event', (/** @type {SessionHandle} */ session, /** @type {RecoveryEvent} */ event) => {
    if (isInputRejection(event)) schedule(session, event)
  })
  const offPrepare = api.dsh.on('agent/pre-step', async (/** @type {{ agent?: { session?: SessionHandle } }} */ info, /** @type {() => Promise<unknown>} */ next) => {
    if (info.agent?.session) await schedule(info.agent.session)
    return next()
  }, { global: true })

  api.onDispose(() => { stopped = true; offRequest(); offEvent(); offPrepare() })
  for (const entry of Object.values(api.core.hub.sessions())) {
    const session = api.dsh.sessions.get(entry.sessionId)
    if (session) schedule(session)
  }
  return { status: () => ({ withdrawn, pending: pending.size }), recover: schedule }
}

export default {
  id: 'image-recovery',
  name: '图片上下文恢复',
  version: '1.1.0',
  description: '图片被拒时保留文字；整轮输入被拒时保留原记录，让新消息继续对话',
  /** @param {import('../../../types/kith-features.d.ts').FeatureApi} api */
  setup(api) {
    const rawQuery = api.dsh.get?.('sessionQuery') ?? api.dsh.sessionQuery
    const query = /** @type {NonNullable<import('../../../types/kith-features.d.ts').DshHost['sessionQuery']> | null | undefined} */ (rawQuery)
    if (!query || typeof query.observeSession !== 'function') {
      api.log.warn('当前 DSH 缺少会话观察接口，图片上下文恢复未启用。')
      return {}
    }
    const sessionQuery = query
    const inputs = inputRecovery(api, sessionQuery)
    let stopped = false
    let recovered = 0
    let omitted = 0
    /** @type {Map<string, { event?: RecoveryEvent }>} */
    const pending = new Map()
    /** @param {SessionHandle} session */
    const owned = (session) => Boolean(parseChat(api.core.hub.chatOfSession?.(session.id) || ''))

    /** @param {SessionHandle} session @param {{ event?: RecoveryEvent }} job */
    async function recover(session, job) {
      const lease = await sessionQuery.observeSession(session.id, { projectionMode: 'none' })
      try {
        if (stopped || !owned(session) || api.dsh.sessions.get(session.id) !== session) return
        const events = /** @type {RecoveryEvent[]} */ (lease.events)
        const failure = job.event || lastImageRejection(events)
        if (!failure || !isImageRejection(failure)) return
        const targets = imageTargets(session, events, failure.seq)
        if (!targets.length) return
        session.append('image/offload', { targets })
        const count = targets.reduce((n, t) => n + t.imageIndexes.length, 0)
        recovered++
        omitted += count
        api.log.info(`图片输入被拒绝，已让 ${count} 张历史图片退出后续请求；文字与原图保留，本轮不重试。`)
        await api.dsh.sessions.flush(session)
      } finally { lease[Symbol.dispose]?.() }
    }

    /** @param {SessionHandle} session @param {RecoveryEvent} [event] */
    function schedule(session, event) {
      if (stopped || !owned(session)) return
      const existing = pending.get(session.id)
      if (existing) { if (event) existing.event = event; return }
      /** @type {{ event?: RecoveryEvent }} */
      const job = { event }
      pending.set(session.id, job)
      const run = async () => {
        let seen
        do {
          seen = job.event
          await recover(session, job)
        } while (!stopped && job.event !== seen)
      }
      run().catch(() => {
        if (!stopped) api.log.warn('历史图片恢复未完成；保留原会话，未重发请求。')
      }).finally(() => pending.delete(session.id))
    }

    const off = api.dsh.on('session/event', (/** @type {SessionHandle} */ session, /** @type {RecoveryEvent} */ event) => {
      if (isImageRejection(event)) schedule(session, event)
    })
    const offCreated = api.dsh.on('session/created', (/** @type {SessionHandle} */ session) => schedule(session))
    api.onDispose(() => { stopped = true; off(); offCreated() })
    for (const entry of Object.values(api.core.hub.sessions())) {
      const session = api.dsh.sessions.get(entry.sessionId)
      if (session) schedule(session)
    }
    return { status: () => ({ recovered, omitted, pending: pending.size, withdrawn: inputs.status().withdrawn }), recoverInput: inputs.recover }
  },
}
