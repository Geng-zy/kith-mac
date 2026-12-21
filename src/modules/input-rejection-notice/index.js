import { parseChat } from '../../core/ids.js'
import { isInputRejection } from '../../core/input-rejection.js'

export { isInputRejection }

export default {
  id: 'input-rejection-notice',
  name: '连续输入拒绝提醒',
  version: '1.0.0',
  description: '聊天连续被网关拒绝时提醒管理员，不删除历史或自动重试',
  /** @param {import('../../../types/kith-features.d.ts').FeatureApi} api */
  setup(api) {
    /** @type {WeakMap<import('../../../types/kith-features.d.ts').DshSessionHandle, { count: number, alerted: boolean, event?: Record<string, unknown>, seq?: unknown }>} */
    const states = new WeakMap()
    let stopped = false
    let notified = 0
    const off = api.dsh.on('session/event', (/** @type {import('../../../types/kith-features.d.ts').DshSessionHandle} */ session, /** @type {Record<string, unknown>} */ event) => {
      if (stopped || event?.type !== 'turn/end') return
      const chatId = api.core.hub.chatOfSession?.(session.id) || ''
      const parsed = parseChat(chatId)
      if (!parsed) return
      const old = states.get(session)
      if (old?.event === event || (old && event.seq != null && old.seq === event.seq)) return
      if (!isInputRejection(event)) { states.delete(session); return }
      const state = old || { count: 0, alerted: false }
      state.count++
      state.event = event
      state.seq = event.seq
      states.set(session, state)
      if (state.count < 2 || state.alerted) return
      state.alerted = true
      api.log.warn(`${chatId} 连续遭遇输入内容拒绝；旧历史可能影响后续请求，需要检查或重开对话。`)
      // 离开 session/event 同步发布边界后再发提醒。
      Promise.resolve().then(async () => {
        if (stopped || states.get(session) !== state || api.core.hub.chatOfSession?.(session.id) !== chatId) return
        const cfg = api.config()
        const owner = String(cfg.platforms?.[parsed.platform]?.ownerQQ || cfg.ownerQQ || '').trim()
        if (!cfg.enabled || !owner) return
        const ownerTarget = parsed.platform === 'qq' ? `private:${owner}` : `${parsed.platform}:private:${owner}`
        const label = parsed.kind === 'group' ? '群 ' : '私聊 '
        await api.sendText(ownerTarget, `${label}${parsed.id} 连续两轮被网关拒绝（SensitiveContentDetected），后续消息也可能受旧历史影响。可在 Kith 中重开这个聊天，旧对话仍可查看；如果新对话也被拒，需要检查当前输入或网关规则。没有自动重试或删除消息。`)
        notified++
      }).catch(() => { if (!stopped) api.log.warn('连续输入拒绝提醒未送达，请在日志中检查故障聊天。') })
    })
    api.onDispose(() => { stopped = true; off() })
    return { status: () => ({ notified }) }
  },
}
