// 回复前准备：本轮记忆工作区、群成员映射、准备竞态和结束清理。
/**
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   windowOf: (chatId: unknown) => string,
 *   parseChat: (chatId: string) => unknown,
 *   personIn: (chatId: string, userId: string) => string,
 *   noteChatActivity: (o: { chatId: string, direct: boolean, owner: boolean }) => void,
 *   syncOwner: () => void,
 *   speakersOf: Map<string, string[]>,
 *   debug: () => boolean,
 *   isClosed: () => boolean,
 *   isOwnerChat: (chatId: string) => boolean,
 *   chatEffort: (text: string, appraisal: import('../mind/conversation.js').AppraisalResult | null, owner?: boolean) => string,
 *   takeHandoverContext?: (args: { chatId: string, personId: string }) => string,
 * }} deps
 */
export function createTurnContext({ mind, windowOf, parseChat, personIn, noteChatActivity, syncOwner, speakersOf, debug, isClosed, isOwnerChat, chatEffort, takeHandoverContext }) {
  /** @type {Map<string, { text: string, recalled: string[], plan: import('../mind/conversation.js').SpeechPlan, handover?: string }>} */
  const working = new Map() // chatId → { text, at }
  /** @type {Map<string, object>} */
  const preparing = new Map()

  /**
   * @param {{ chatId?: string }} chat
   * @param {string} text
   * @param {string[]} [speakers]
   * @param {{ timeoutMs?: number, direct?: boolean, observations?: Array<{ speaker: string, text: string }> }} [opts]
   */
  async function beforeTurn(chat, text, speakers = [], { timeoutMs = 3000, direct = true, observations } = {}) {
    syncOwner()
    const chatId = windowOf(chat?.chatId)
    if (!parseChat(chatId)) return null
    const senders = [...new Set(speakers.map((speaker) => personIn(chatId, speaker)).filter(Boolean))]
    if (senders.length) noteChatActivity({ chatId, direct, owner: senders.some((id) => mind.isOwner(id)) })
    speakersOf.set(chatId, senders)
    const ticket = {}
    const wasDebug = debug()
    preparing.set(chatId, ticket)
    working.delete(chatId)
    const isCurrent = () => !isClosed() && debug() === wasDebug && preparing.get(chatId) === ticket
    try {
      const turn = await mind.conversation.prepare({
        window: chatId, text, people: senders, readOnly: wasDebug, direct, timeoutMs, isCurrent, compactRecall: true, detailTop: 2,
        observations: observations?.map(({ speaker, text: lineText }) => ({ speaker: personIn(chatId, speaker), text: lineText })),
      })
      if (!turn || !isCurrent()) return null
      const parsed = /** @type {{ kind?: string } | null} */ (parseChat(chatId))
      const handover = parsed?.kind === 'private' && senders[0] && !wasDebug && takeHandoverContext
        ? takeHandoverContext({ chatId, personId: senders[0] })
        : ''
      working.set(chatId, { text: turn.memory.text, recalled: turn.memory.recalled, plan: turn.plan, ...(handover ? { handover } : {}) })
      return { ...turn.plan, thinking: chatEffort(text, turn.appraisal, isOwnerChat(chatId)) }
    } finally {
      if (preparing.get(chatId) === ticket) preparing.delete(chatId)
    }
  }

  /** @param {unknown} chatId */
  function endTurn(chatId) {
    const window = windowOf(chatId)
    working.delete(window)
    speakersOf.delete(window)
    preparing.delete(window)
  }

  function invalidateMemory() {
    working.clear()
    preparing.clear()
  }

  /** @param {string} chatId */
  const workingOf = (chatId) => working.get(chatId)
  function clearWorking() { working.clear(); preparing.clear() }

  return { beforeTurn, endTurn, invalidateMemory, workingOf, clearWorking }
}
