// 新会话第一次说话时「补看最近几条历史」（默认开，由 chat.seedHistory 控制）：
// 先把心智核心记得的旧对话接上（carryOver），再按需拉渠道历史、按人过滤后塞进上下文最前面。
// 从 chat/hub.js 拆出（2026-11-30 R3 第八刀）。

/**
 * @typedef {{ type?: string, text?: string } & Record<string, unknown>} SeedContentBlock
 * @param {{
 *   sessionKey: (id: unknown) => string,
 *   getConfig: () => { enabled?: boolean, dryRun?: boolean, chat?: { seedHistory?: boolean, seedHistoryCount?: number } },
 *   cleaningFor: (chatId: string) => { protectedText?: (text: string) => boolean },
 *   mind?: { carryOver?: (chatId: string, opts: { current: string, query: string, allowLine: (r: { text: string }) => boolean }) => string, canSeedHistory?: (chatId: string, id: string) => boolean } | null,
 *   log: { info: (...a: unknown[]) => void, debug?: (...a: unknown[]) => void },
 *   targetOf: (chatId: string) => { kind: string } | null | undefined,
 *   channelOf: (chatId: string) => { caps?: { history?: boolean }, history?: (chatId: string, count: number, opts?: Record<string, unknown>) => Promise<unknown[]> } | null | undefined,
 *   flatHistory: (list: unknown[], allow: (id: string) => boolean) => string[],
 * }} deps
 */
export function createHistorySeeding({ sessionKey, getConfig, cleaningFor, mind, log, targetOf, channelOf, flatHistory }) {
  // 新会话第一次收到消息时，补看最近几条历史（默认开，由 chat.seedHistory 控制）
  /** @type {Set<string>} */
  const historySeeded = new Set()
  /** @type {Map<string, Promise<unknown[]>>} */
  const historyReads = new Map()
  /** @type {Set<string>} */
  const historyRetry = new Set()

  /** 把 OneBot 的历史消息拍平成「谁：内容」。 */
  /** 只在这个会话第一次说话时，把最近的历史补给她的上下文。
   * @param {string} sessionId
   * @param {{ chatId: string }} chat
   * @param {SeedContentBlock[]} content
   * @param {string} query
   */
  async function seedHistoryOnce(sessionId, chat, content, query) {
    const key = sessionKey(sessionId)
    if (historySeeded.has(key)) return content
    let withRecent = content
    try {
      const cfg = getConfig()
      if (!cfg.enabled || cfg.dryRun) return content
      // 心智核心记得这个聊天之前说过什么：直接接上（换新会话、重启后都一样）
      const protectedText = cleaningFor(chat.chatId).protectedText
      const current = content.filter((c) => c?.type === 'text').map((c) => String(c.text || '')).join('\n')
      const carried = mind?.carryOver?.(chat.chatId, { current, query, allowLine: (r) => !protectedText?.(r.text) })
      if (carried) withRecent = [{ type: 'text', text: carried }, ...content]
      if (carried && (!historyRetry.has(key) || !cfg.chat?.seedHistory)) {
        historySeeded.add(key)
        historyRetry.delete(key)
        log.info(`${chat.chatId}：新会话，接上之前的聊天`)
        return withRecent
      }
      if (!cfg.chat?.seedHistory) {
        historySeeded.add(key)
        return content
      }
      const count = Math.min(50, Math.max(1, Number(cfg.chat?.seedHistoryCount) || 20))
      const tgt = targetOf(chat.chatId)
      if (!tgt) {
        historySeeded.add(key)
        return withRecent
      }
      const channel = channelOf(chat.chatId)
      if (!channel?.history || !channel.caps?.history) {
        if (channel) historySeeded.add(key)
        return withRecent
      }
      let reading = historyReads.get(key)
      if (!reading) {
        const histFn = channel.history
        reading = Promise.resolve().then(() => histFn(chat.chatId, count, { retries: 0 }))
          .catch((error) => { historyRetry.add(key); throw error })
          .finally(() => historyReads.delete(key))
        historyReads.set(key, reading)
      }
      const list = await reading
      if (historySeeded.has(key) || !getConfig().enabled || getConfig().dryRun || !getConfig().chat?.seedHistory) return content
      const lines = flatHistory(list, (id) => mind?.canSeedHistory?.(chat.chatId, id) ?? true)
        .filter((line) => !protectedText?.(line)).slice(-count)
      historySeeded.add(key)
      historyRetry.delete(key)
      if (!lines.length) return withRecent
      log.info(`${chat.chatId}：新会话，补看最近 ${lines.length} 条历史`)
      const block = `【你刚上线，先补看最近 ${lines.length} 条${tgt.kind === 'group' ? '群' : '私聊'}记录】\n${lines.join('\n')}\n【补看结束，接着回下面这条】`
      return [{ type: 'text', text: block }, ...content]
    } catch (error) {
      log.debug?.('补历史失败（不影响正常回复）：', error instanceof Error ? error.message : String(error))
      return withRecent
    }
  }

  /** 卸载时把三个表清空（原来是 hub 的 dispose 里逐个 clear）。 */
  function reset() {
    for (const map of [historySeeded, historyReads, historyRetry]) { try { map?.clear?.() } catch {} }
  }

  return { seedHistoryOnce, historySeeded, historyRetry, reset }
}
