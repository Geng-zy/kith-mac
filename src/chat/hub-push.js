// @ts-check
// 会话入队与轮次调度：提示词钩子、视觉裁剪、心智前置、历史补全、图片准入、steer/followup 与错误恢复。

import { isContentRejectionError } from '../core/input-rejection.js'

/**
 * @typedef {Record<string, unknown>} DynamicRecord
 * @typedef {import('./hub-runtime.js').TurnStateEntry} TurnStateEntry
 */

/**
 * 构造 `pushToSession`：将标准化消息块送入指定聊天的 DSH 会话（支持 steer 插话与 confirmDelivery 回执）。
 * @param {object} deps
 * @param {string} deps.SOURCE_KIND
 * @param {number} deps.BUSY_MAX_MS
 * @param {() => void} deps.assertActive
 * @param {(chat: { chatId: string, kind: string, noTools?: boolean }) => Promise<{ agent: { steer?: (msg: unknown) => Promise<void>, followup: (msg: unknown) => Promise<void>, session: unknown } | null, sessionId: string }>} deps.agentFor
 * @param {(chatId: string) => Promise<void>} deps.waitForHandoff
 * @param {(id: unknown) => string} deps.sessionKey
 * @param {Map<string, TurnStateEntry>} deps.turnState
 * @param {(chatId: string) => { chatId: string, system: Map<string, string>, context: string, memory: string[], userText: string }} deps.sourcesFor
 * @param {() => DynamicRecord} deps.getConfig
 * @param {DynamicRecord | undefined} deps.hooks
 * @param {() => DynamicRecord | null | undefined} deps.getMind
 * @param {(cfg: DynamicRecord, uid: unknown, chatId: string) => boolean} deps.isOwner
 * @param {{ info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void, debug: (...a: unknown[]) => void }} deps.log
 * @param {(chat: DynamicRecord, content: unknown[], who: string) => Promise<unknown[]>} deps.dropUnseenImages
 * @param {(chatId: string, uid: unknown) => string} deps.senderLabel
 * @param {Map<string, number>} deps.running
 * @param {(chat: { kind?: string, userId?: string, groupId?: string }) => { provider?: string, model?: string, reasoningEffort?: string } | null} deps.targetModel
 * @param {typeof import('../core/llm.js').pickReasoningEffort} deps.pickReasoningEffort
 * @param {import('../core/llm.js').DshLlmCtx} deps.dsh
 * @param {(agent: unknown, target: DynamicRecord) => void} deps.applyModel
 * @param {(args: { content: unknown[], chatId: string, noticesFor: Map<string, string[]>, saidElsewhere: Map<string, unknown[]>, mustReply: unknown }) => Array<{ type?: string, text?: unknown } & Record<string, unknown>>} deps.applyContextNotes
 * @param {Map<string, string[]>} deps.noticesFor
 * @param {Map<string, unknown[]>} deps.saidElsewhere
 * @param {(content: Array<{ type?: string, text?: unknown } & Record<string, unknown>>) => Array<{ type?: string, text?: unknown } & Record<string, unknown>>} deps.cleanContent
 * @param {Map<string, Promise<unknown>>} deps.sendChain
 * @param {Map<string, { token: number, st: TurnStateEntry }>} deps.turnEpochs
 * @param {(key: string, sessionId: string) => void} deps.applyTurnToolGate
 * @param {(sessionId: string, chat: DynamicRecord, content: unknown[], userText: string) => Promise<unknown[]>} deps.seedHistoryOnce
 * @param {(content: unknown[]) => Promise<{ type: string, text?: string }[]>} deps.admit
 * @param {(text: string, opts: { toEndOfText: boolean }) => { start: number, end: number }[]} deps.memoryPromptRanges
 * @param {(key: string, chat: { kind: string, chatId: string }) => void} deps.startTyping
 * @param {Map<string, unknown>} deps.outputSources
 * @param {() => string} deps.randomUUID
 * @param {<T>(sources: object, fn: () => Promise<T>) => Promise<T>} deps.withPromptCapture
 * @param {(chatId: string, st: TurnStateEntry) => number} deps.markRunning
 * @param {(sessionId: string) => boolean} deps.ownerPrivateChat
 * @param {Map<string, { provider: string, model: string }>} deps.sessionTarget
 * @param {(chatId: string, key: string, st: TurnStateEntry, token: number) => boolean} deps.recoverReply
 * @param {(chatId: string, token?: number) => void} deps.release
 * @param {(err: unknown) => boolean} deps.isSessionBackoff
 * @param {(cfg: DynamicRecord, chat: DynamicRecord & { kind: string, userId?: string, groupId?: string }) => { reasoningEffort?: string } | null} deps.resolveChatModel
 * @param {(sessionId: string, events: Array<{ data?: { id?: unknown, source?: { contextEntryIds?: unknown[] } } }>) => void} [deps.discardRejectedInputs]
 */
export function createPushToSession(deps) {
  const {
    SOURCE_KIND, BUSY_MAX_MS, assertActive, agentFor, waitForHandoff, sessionKey, turnState,
    sourcesFor, getConfig, hooks, getMind, isOwner, log, dropUnseenImages, senderLabel,
    running, targetModel, pickReasoningEffort, dsh, applyModel, applyContextNotes, noticesFor,
    saidElsewhere, cleanContent, sendChain, turnEpochs, applyTurnToolGate, seedHistoryOnce,
    admit, memoryPromptRanges, startTyping, outputSources, randomUUID, withPromptCapture,
    markRunning, ownerPrivateChat, sessionTarget, recoverReply, release, isSessionBackoff, resolveChatModel,
    discardRejectedInputs,
  } = deps

  /**
   * @param {DynamicRecord & { chatId: string, kind: string, nickname?: string }} chat
   * @param {{ type: string, text?: string }[]} content
   * @param {unknown} senderId
   * @param {DynamicRecord & { assertAuthorized?: () => void, confirmDelivery?: boolean, steer?: boolean, queryText?: string, internal?: boolean, extraSenders?: unknown[], mindDirect?: boolean, observations?: { replyId?: string }[], speakers?: unknown[], mustReply?: boolean, wantVoice?: boolean, autoReply?: unknown, replyId?: unknown, contextEntryIds?: unknown[] }} [opts]
   */
  return async function pushToSession(chat, content, senderId, opts = {}) {
    const mind = getMind()
    assertActive()
    opts.assertAuthorized?.()
    const busyForConfirmedDelivery = () => Boolean(
      opts.confirmDelivery && (running.has(chat.chatId) || sendChain.has(chat.chatId) || turnEpochs.get(chat.chatId)?.st?.deliveryReceipt),
    )
    if (busyForConfirmedDelivery()) return false
    const { agent, sessionId } = await agentFor(chat)
    if (!agent) throw new Error('会话未挂载')
    if (!opts.steer) await waitForHandoff(chat.chatId)
    assertActive()
    opts.assertAuthorized?.()
    const key = sessionKey(sessionId)
    const st = turnState.get(key) || /** @type {TurnStateEntry} */ ({ lastTurn: -1, text: '', senders: new Set() })
    const prevText = st.lastText || st.prevText || ''
    const previousSources = sourcesFor(chat.chatId)
    const sources = opts.steer
      ? previousSources
      : { chatId: chat.chatId, system: new Map(previousSources.system), context: previousSources.context, memory: /** @type {string[]} */ ([]), userText: '' }
    const userText = String(opts.queryText ?? content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'))
    sources.userText += '\n' + userText
    if (typeof hooks?.prompt === 'function') {
      try {
        const cfg = getConfig()
        const chatCfg = /** @type {{ shareRecentWithModules?: boolean } | undefined} */ (cfg.chat)
        const canShareRecent = Boolean(chatCfg?.shareRecentWithModules) && !opts.internal && Boolean(senderId)
          && [senderId, ...(opts.extraSenders || [])].every((id) => isOwner(cfg, id, chat.chatId))
        const recentFn = /** @type {((c: DynamicRecord, t: string) => unknown[]) | undefined} */ (mind?.recentUserMessages)
        const recentMessages = canShareRecent && recentFn ? recentFn(chat, userText) || [] : []
        const promptHook = /** @type {(c: unknown[], ctx: DynamicRecord) => Promise<unknown>} */ (hooks.prompt)
        const next = await promptHook(content, { chat, sessionId, senderId, prevText, ...opts, recentMessages })
        if (next === null) {
          log.info(`${chat.chatId}：扩展模块决定这次不交给她`)
          if (!opts.steer && !opts.confirmDelivery) release(chat.chatId)
          return
        }
        if (Array.isArray(next)) content = /** @type {{ type: string, text?: string }[]} */ (next)
      } catch (err) {
        log.warn('扩展模块改提示词出错：', err instanceof Error ? err.message : String(err))
      }
    }
    content = /** @type {{ type: string, text?: string }[]} */ (
      await dropUnseenImages(chat, content, chat.nickname || (senderId ? senderLabel(chat.chatId, senderId) : '对方'))
    )
    assertActive()
    if (typeof mind?.beforeTurn === 'function' && !opts.steer) {
      try {
        const speakers = opts.speakers?.length ? opts.speakers : [senderId, ...(opts.extraSenders || [])]
        const beforeTurn = /** @type {(c: DynamicRecord, u: string, s: unknown[], o: DynamicRecord) => Promise<{ speak?: boolean, thinking?: string } | null>} */ (mind.beforeTurn)
        const plan = await beforeTurn(chat, userText, speakers, { direct: opts.mindDirect !== false, observations: opts.observations })
        if (plan?.speak === false) return opts.confirmDelivery ? false : release(chat.chatId)
        const configured = getConfig()
        const modCfg = /** @type {{ reasoningEffort?: string } | undefined} */ (configured.model)
        if (plan?.thinking && !running.has(chat.chatId) && !resolveChatModel(configured, chat)?.reasoningEffort && (!modCfg?.reasoningEffort || modCfg.reasoningEffort === 'low')) {
          const model = targetModel(chat)
          if (model?.provider && model?.model && model.reasoningEffort !== plan.thinking) {
            const effort = await pickReasoningEffort(dsh, model.provider, model.model, plan.thinking)
            assertActive()
            if (effort) applyModel(agent, { ...model, reasoningEffort: effort })
          }
        }
      } catch (err) { log.debug('心智准备回复失败：', err instanceof Error ? err.message : String(err)) }
      assertActive()
    }
    content = /** @type {{ type: string, text?: string }[]} */ (
      cleanContent(applyContextNotes({ content, chatId: chat.chatId, noticesFor, saidElsewhere, mustReply: opts.mustReply }))
    )
    if (busyForConfirmedDelivery()) return false
    const queuedNextTurn = !opts.steer && running.has(chat.chatId)
    /** @param {unknown} u */
    const addSender = (u) => {
      st.senders.add(String(u))
      if (queuedNextTurn) {
        if (!st.pendingSenders) st.pendingSenders = new Set()
        st.pendingSenders.add(String(u))
      }
    }
    if (senderId) addSender(senderId)
    for (const s of opts.extraSenders || []) addSender(s)
    turnState.set(key, st)
    if (chat.kind === 'group') applyTurnToolGate(key, sessionId)
    if (st.lastText) {
      st.prevText = st.lastText
      st.prevInputMessageId = st.lastInputMessageId
    }
    st.lastText = String(opts.queryText ?? content.filter((c) => c.type === 'text').map((c) => c.text).join('\n')).slice(-600)
    const quoteId = opts.observations?.findLast(({ replyId }) => replyId)?.replyId || ''
    if (queuedNextTurn) st.pendingQuoteId = quoteId
    else if (!opts.steer || quoteId) st.quoteId = quoteId
    st.speakers = (opts.speakers || (senderId ? [String(senderId), ...(opts.extraSenders || []).map(String)] : [])).map(String)
    if (opts.wantVoice) st.wantVoice = true
    if (!opts.steer) {
      st.autoReply = opts.autoReply || (opts.replyId && String(opts.replyId) !== '0' ? { mid: String(opts.replyId), mention: false } : null)
    }
    content = /** @type {{ type: string, text?: string }[]} */ (await seedHistoryOnce(sessionId, chat, content, userText))
    const admitted = await admit(content)
    for (const block of admitted.filter((c) => c.type === 'text')) {
      for (const r of memoryPromptRanges(block.text || '', { toEndOfText: true })) sources.memory.push((block.text || '').slice(r.start, r.end))
    }
    assertActive()
    opts.assertAuthorized?.()
    if (busyForConfirmedDelivery()) return false
    startTyping(key, chat)
    const speakers = (chat.kind === 'group' && opts.speakers?.length ? opts.speakers : [senderId, ...(opts.extraSenders || [])]).filter(Boolean).map(String)
    const speakerRole = opts.internal ? 'none' : speakers.length && speakers.every((u) => isOwner(getConfig(), u, chat.chatId)) ? 'owner' : 'guest'
    const message = {
      id: randomUUID(),
      role: 'user',
      content: admitted,
      source: {
        kind: SOURCE_KIND,
        speaker: { role: speakerRole, chat: chat.kind },
        contextEntryIds: opts.contextEntryIds || [],
      },
    }
    st.lastInputMessageId = message.id
    st.lastContextEntryIds = Array.isArray(opts.contextEntryIds) ? [...opts.contextEntryIds] : []
    st.activeChatId = chat.chatId
    if (!opts.steer) st.emptyFollowupTried = false
    outputSources.set(chat.chatId, sources)
    /** @type {Promise<{ delivered: boolean, status: string, tokens: number }> | undefined} */
    let receipt
    if (opts.steer && typeof agent.steer === 'function') {
      st.retry = null
      log.info(`${chat.chatId}：她还在忙，这句直接插进当前这一轮（steer）`)
      const steer = agent.steer.bind(agent)
      await withPromptCapture(sources, () => steer(message))
    } else {
      const token = markRunning(chat.chatId, st)
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let receiptTimer
      if (opts.confirmDelivery) {
        receipt = new Promise((resolve) => {
          st.deliveryTokens = 0
          /** @param {boolean} delivered @param {{ status?: string }} [detail] */
          const finish = (delivered, detail) => {
            clearTimeout(receiptTimer)
            const status = detail?.status || (delivered ? 'delivered' : 'unknown')
            resolve({ delivered: status === 'delivered', status, tokens: st.deliveryTokens || 0 })
          }
          st.deliveryReceipt = finish
          receiptTimer = setTimeout(() => finish(false, { status: 'unknown' }), BUSY_MAX_MS)
          receiptTimer.unref?.()
        })
      }
      st.retry = null
      try {
        const mindObj = /** @type {{ personaCard?: () => string, publicPersona?: () => { card: string } } | undefined} */ (mind?.mind)
        const mediaBlocks = admitted.filter((block) => block.type !== 'text')
        const mediaNote = mediaBlocks.length > 0
          ? `\n（本条消息附带了 ${mediaBlocks.length} 个图片/表情/媒体附件，当前降级兜底看不到原图，请基于文字或已知语境自然回应，不要编造画面细节。）`
          : ''
        const fallbackBody = userText.trim() || (mediaBlocks.length > 0 ? `对方发来了 ${mediaBlocks.length} 个图片/表情/媒体附件` : '')
        const retryText = fallbackBody ? (fallbackBody.slice(-1600) + mediaNote) : ''
        if (mindObj && senderId && !opts.internal && opts.mindDirect !== false && retryText) {
          const card = ownerPrivateChat(sessionId) ? mindObj.personaCard?.() : mindObj.publicPersona?.().card
          st.retry = {
            chat,
            text: retryText.slice(-1800),
            persona: String(card || '').slice(0, 4500),
            model: sessionTarget.get(key),
            sources,
            assertAuthorized: opts.assertAuthorized,
            mustReply: opts.mustReply,
          }
        }
      } catch (err) { log.debug('准备回复兜底失败：', err instanceof Error ? err.name : String(err)) }
      try {
        const followup = withPromptCapture(sources, () => agent.followup(message))
        if (receipt) await Promise.race([receipt, followup])
        else await followup
      } catch (err) {
        if (turnEpochs.get(chat.chatId)?.token !== token) return
        const errCode = /** @type {{ code?: string } | undefined} */ (err)?.code
        if (isContentRejectionError(err)) {
          log.warn(`${chat.chatId}：请求触发内容安全拦截，优雅降级并撤回本轮输入`)
          discardRejectedInputs?.(sessionId, [{ data: { id: st.lastInputMessageId, source: { contextEntryIds: st.lastContextEntryIds } } }])
          if (st.retry) st.retry = { ...st.retry, text: '（上一条内容触发了安全限制，请礼貌自然地回应或换个话题，不要重复刚才的词句。）' }
          if (recoverReply(chat.chatId, key, st, token)) return
          release(chat.chatId, token)
          return
        }
        if (errCode !== 'TOOL_ACTIVATION_FAILED' && !isSessionBackoff(err) && recoverReply(chat.chatId, key, st, token)) return
        release(chat.chatId, token)
        const error = err instanceof Error ? err : new Error(String(err))
        throw Object.assign(new Error(error.message, { cause: err }), { code: errCode, kithTurnReleased: true })
      }
    }
    try {
      const sessions = /** @type {{ flush?: (s: unknown) => Promise<void> } | undefined} */ (/** @type {DynamicRecord} */ (dsh).sessions)
      if (sessions && typeof sessions.flush === 'function') await sessions.flush(agent.session)
    } catch {}
    if (receipt) return receipt
  }
}
