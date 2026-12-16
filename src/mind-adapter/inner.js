// 内心活动：走神、想事、自己去做一件事、后台模型预算。
import { AsyncLocalStorage } from 'node:async_hooks'
import { estimateTokens } from '../core/tokens.js'

/** @param {unknown} error */
const errMsg = (error) => (error instanceof Error ? error.message : String(error))

/**
 * @typedef {{ checkpoint: () => Promise<void>, signal: AbortSignal, budgetBlocked: number }} ActionContext
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   opts: { getConfig?: () => { enabled?: boolean } | undefined, foregroundBusy?: () => boolean, random?: () => number },
 *   now: () => number,
 *   log: import('../../types/kith-mind.d.ts').MindLog,
 *   isClosed: () => boolean,
 *   debug: () => boolean,
 *   local: { status: () => { configured?: boolean } },
 *   checkOutreach: () => unknown,
 * }} deps
 */
export function createInner({ mind, opts, now, log, isClosed, debug, local, checkOutreach: checkOutreachFn }) {
  let lastChatAt = 0 // 任何她能感知到的活动：做动作时先让一让
  let lastRelevantAt = 0 // 真正和她发生关系的对话：才推迟走神
  let activityVersion = 0
  /** @type {AsyncLocalStorage<ActionContext>} */
  const actionContext = new AsyncLocalStorage()
  /** @type {{ id: string, label: string, at: number, controller: AbortController } | null} */
  let doing = null
  let innerRunning = false

  /** @param {{ direct?: boolean, owner?: boolean }} [info] */
  function noteChatActivity(info = {}) {
    const at = now()
    lastChatAt = at
    // 群聊旁听默认 direct:false，不把她的意识流完全停掉；私聊、被叫到、管理员说话才算相关。
    if (info.direct !== false || info.owner === true) lastRelevantAt = at
    activityVersion++
  }

  function canThink() {
    return !isClosed() && !doing && opts.getConfig?.()?.enabled !== false && !debug() && !opts.foregroundBusy?.() && mind.setting('attention.inner') !== false
      && now() - lastRelevantAt >= (Number(mind.setting('attention.afterChatMinutes')) || 0) * 60000
      && !mind.body.state({ persist: false }).asleep
  }

  async function innerTick() {
    if (innerRunning || !canThink()) return null
    innerRunning = true
    try { return await thinkWhenIdle() } finally { innerRunning = false }
  }

  async function thinkWhenIdle() {
    const version = activityVersion
    const canCommit = () => activityVersion === version && canThink()
    const b = mind.body.state()
    const at = now()
    checkOutreachFn()
    const st = /** @type {{ nextAt: number, lastAt: number }} */ (mind._store.get('inner.clock', { nextAt: 0, lastAt: 0 }))
    if (at < st.nextAt) return null
    mind.inner.idleTick(st.lastAt ? Math.min(60, (at - st.lastAt) / 60000) : 0.5)
    const f = mind.feeling()
    const base = Number(mind.setting('attention.thoughtGapMinutes')) || 3
    let gap = base * (f.mood.a > 0.4 ? 0.6 : 1) * (b.energy < 0.3 ? 2 : 1) * (0.5 + (opts.random || Math.random)())
    if (!local.status().configured) gap *= 4
    mind._store.set('inner.clock', { nextAt: at + gap * 60000, lastAt: at })
    const share = Number(mind.setting('attention.wanderShare')) * (b.energy < 0.2 ? 0.3 : 1)
    let thought = null
    if ((opts.random || Math.random)() < share) {
      try { thought = await mind.inner.step({ canCommit }) } catch (error) { log.debug('想事出错：', errMsg(error)) }
    }
    if (!canCommit()) return null
    const pick = mind.motivation.choose({ body: mind.body.state(), mood: mind.feeling().mood, boredom: mind.inner.boredom() }, { soft: true })
    if (pick) runAction(pick.id).catch(() => {})
    return { thought, did: pick?.id || '' }
  }

  /**
   * @param {string} id
   * @param {string} label
   * @param {{ ok?: boolean, record?: boolean, summary?: string } | null | undefined} result
   */
  function recordAction(id, label, result) {
    if (!result?.ok || result.record !== true || !result.summary) return
    try {
      const at = now()
      const summary = String(result.summary).slice(0, 200)
      mind.memory.insert({
        id: `action:${id}:${Math.floor(at / 60000)}`,
        at, window: '', gist: `自己${label}${summary ? `：${summary}` : ''}`,
        kind: 'event', speaker: 'self', importance: 0.35, attention: 1,
        extra: { actionId: id, action: true },
      })
    } catch (error) { log.debug('行动结果没记进记忆：', errMsg(error)) }
  }

  /**
   * @param {string} id
   * @param {{ label?: string, run: (ctx: ActionContext) => Promise<{ ok?: boolean, summary?: string }> }} [scheduled]
   */
  async function runAction(id, scheduled) {
    if (isClosed() || doing) return { ok: false, summary: '她正在做别的事' }
    const label = scheduled?.label || mind.motivation.state().actions.find((/** @type {{ id: string, label: string }} */ a) => a.id === id)?.label || id
    const controller = new AbortController()
    doing = { id, label, at: now(), controller }
    const enabled = () => opts.getConfig?.()?.enabled !== false
    const checkpoint = async () => {
      while (!isClosed() && !controller.signal.aborted && enabled() && !debug() && (opts.foregroundBusy?.() || now() - lastChatAt < 15_000 || mind.body.state({ persist: false }).asleep)) {
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      if (isClosed() || debug() || !enabled()) throw new Error('这件事已停止')
      controller.signal.throwIfAborted()
    }
    log.info(`她自己去${label}`)
    try {
      await checkpoint()
      const context = { checkpoint, signal: controller.signal, budgetBlocked: 0 }
      const r = await actionContext.run(context, () => scheduled ? scheduled.run(context) : mind.motivation.act(id, context))
      if (r?.ok && !scheduled) {
        mind.inner.relieve(0.5)
        recordAction(id, label, r)
      }
      return r
    } catch (error) {
      return { ok: false, summary: errMsg(error) }
    } finally {
      doing = null
    }
  }

  /** @param {string} prompt */
  async function reserveActionModel(prompt) {
    const action = actionContext.getStore()
    if (!action) return null
    await action.checkpoint()
    const estimate = estimateTokens(prompt) + 1600
    const finish = mind.budget.reserve('action', estimate)
    if (!finish) {
      action.budgetBlocked = estimate
      throw Object.assign(new Error('今天的后台模型预算已用完'), { code: 'BUDGET' })
    }
    return (/** @type {boolean} */ started, /** @type {number | undefined} */ used) => { if (!isClosed()) finish(started ? used || estimate : undefined) }
  }

  function actionBudget(tokens = 1600) {
    const cap = Number(mind.setting('models.backgroundTokensDaily'))
    const estimate = Number.isFinite(tokens) ? Math.max(1600, tokens) : 1600
    return mind.budget.allow('action', estimate) ? true : cap === 0 ? '后台模型预算设为 0' : '今天的后台模型预算不足'
  }

  function clearRuntime() {
    lastChatAt = 0
    lastRelevantAt = 0
    activityVersion++
  }

  return { noteChatActivity, canThink, innerTick, runAction, reserveActionModel, actionBudget, doing: () => doing, abort: () => doing?.controller?.abort(), clearRuntime }
}
