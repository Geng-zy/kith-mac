/**
 * @typedef {import('./hub-runtime.js').TurnStateEntry} TurnMachineState
 * @param {{
 *   BUSY_MAX_MS: number,
 *   CHAT_STYLE_INSTRUCTION: string,
 *   MARKER_INSTRUCTION: string,
 *   SOURCE_KIND: string,
 *   archiveQuietly: (sid: string) => void,
 *   askModel: typeof import('../core/llm.js').askModel,
 *   audienceRevision: (chatId: string) => string,
 *   busy: Map<string, number>,
 *   checkAllowed: (cfg: Record<string, unknown>, chat: { chatId: string }) => { allowed: boolean },
 *   cleaningFor?: (chatId: string) => { protectedText?: (text: string) => boolean },
 *   createSession: (chat: { chatId: string, kind: string }, level: string, assertCurrent: () => void) => Promise<string>,
 *   debugWaiters: Map<string, (text: string) => void>,
 *   deliver: (chatId: string, text: string, opts?: Record<string, unknown>) => Promise<unknown>,
 *   dsh: import('../core/llm.js').DshLlmCtx,
 *   encodeForHandoff: (chatId: string) => void,
 *   getConfig: () => import('../../types/kith-chat.d.ts').HubConfig,
 *   getMind: () => { contextFor?: (opts: { chat: { chatId: string }, userText: string }) => unknown, carryOver?: (chatId: string, opts?: { current?: string, query?: string, limit?: number, maxChars?: number, allowLine?: (r: { text: string }) => boolean }) => string } | null | undefined,
 *   guardReply: (text: unknown) => string,
 *   isMuted?: (chatId: string) => boolean,
 *   isSilence: (text: unknown) => boolean,
 *   levelFor: (cfg: Record<string, unknown>, chat: { chatId: string }) => string,
 *   log: { debug: (...a: unknown[]) => void, warn: (...a: unknown[]) => void },
 *   map: () => { chats: Record<string, { sessionId?: string, mode?: string, privacyRevision?: Record<string, string> }> },
 *   mounted: Map<string, { agent: { cancel?: (o: { kind: string }) => Promise<unknown>, whenIdle?: () => Promise<unknown>, followup?: (req: Record<string, unknown>) => Promise<unknown> } }>,
 *   randomUUID: () => string,
 *   release: (chatId: string, token?: number) => void,
 *   running: Map<string, number>,
 *   runningTimers: Map<string, ReturnType<typeof setTimeout>>,
 *   sessionKey: (id: unknown) => string,
 *   sessionToChat: Map<string, string>,
 *   sourcesFor: (chatId: string) => import('../security/leak-guard.js').PromptCaptureStore,
 *   stopTyping: (key: string) => void,
 *   turnEpochs: Map<string, { token: number, st?: TurnMachineState, interrupted?: boolean }>,
 *   turnMaxMs: () => number,
 *   turnSeq: number,
 *   withPromptCapture: typeof import('../security/leak-guard.js').withPromptCapture,
 *   isDisposed: () => boolean,
 * }} deps
 */
export function createTurnState({ BUSY_MAX_MS, CHAT_STYLE_INSTRUCTION, MARKER_INSTRUCTION, SOURCE_KIND, archiveQuietly, askModel, audienceRevision, busy, checkAllowed, cleaningFor, createSession, debugWaiters, deliver, dsh, encodeForHandoff, getConfig, getMind, guardReply, isMuted, isSilence, levelFor, log, map, mounted, randomUUID, release, running, runningTimers, sessionKey, sessionToChat, sourcesFor, stopTyping, turnEpochs, turnMaxMs, turnSeq, withPromptCapture, isDisposed }) {
  /** @param {unknown} err */
  const errCode = (err) => (err && typeof err === 'object' && 'code' in err ? String(err.code || '') : '')
  /** @param {unknown} err */
  const errName = (err) => (err instanceof Error ? err.name : String(err))
  /** @param {string} chatId @param {string} key */
  function turnSessionCurrent(chatId, key) {
    if (isDisposed()) return false
    if (chatId.startsWith('system:')) return true
    const entry = map().chats[chatId]
    const mode = getConfig().debug ? 'debug' : 'live'
    const revision = audienceRevision(chatId)
    return Boolean(entry && sessionKey(entry.sessionId) === key && (entry.mode || 'live') === mode && (!revision || entry.privacyRevision?.[mode] === revision))
  }
  /** @param {string} chatId @param {string} key @param {number | undefined} token */
  const turnCurrent = (chatId, key, token) => turnEpochs.get(chatId)?.token === token && turnSessionCurrent(chatId, key)

  /** @param {TurnMachineState} st @param {number | null | undefined} turn */
  function rememberFinished(st, turn) {
    if (turn == null) return
    st.finishedTurns ??= new Set()
    st.finishedTurns.add(turn)
    const oldest = st.finishedTurns.values().next().value
    if (st.finishedTurns.size > 24 && oldest !== undefined) st.finishedTurns.delete(oldest)
  }

  /** 失败后只补写正文，旧轮次的工具和投递不会重放。
   * @param {string} chatId @param {string} key @param {TurnMachineState} st @param {number | undefined} token @param {{ timedOut?: boolean }} [opts]
   */
  function recoverReply(chatId, key, st, token, { timedOut = false } = {}) {
    const request = st.retry
    if (!request || st.recovering || !turnCurrent(chatId, key, token) || turnEpochs.get(chatId)?.interrupted) return false
    st.retry = null
    st.recovering = true
    clearRunning(chatId)
    busy.set(chatId, Date.now())
    let activeKey = key
    const active = () => {
      if (!turnCurrent(chatId, activeKey, token) || turnEpochs.get(chatId)?.interrupted) return false
      const cfg = getConfig()
      if ((!cfg.enabled && !cfg.debug) || !checkAllowed(cfg, request.chat).allowed || isMuted?.(chatId)) return false
      try { request.assertAuthorized?.(); return true } catch { return false }
    }
    const rotate = async () => {
      const old = map().chats[chatId]?.sessionId
      const fresh = await createSession(request.chat, levelFor(getConfig(), request.chat), () => {
        if (!active()) throw new Error('原会话已失效')
      })
      encodeForHandoff(chatId)
      activeKey = sessionKey(fresh)
      sessionToChat.delete(key)
      stopTyping(key)
      if (old) archiveQuietly(old)
    }
    const coreRules = [
      CHAT_STYLE_INSTRUCTION,
      '【核心对话边界】按人设回答对方刚说的话，用自然口语回复：不用 Markdown、不带「回复：」前缀或客服套话、不声称执行了工具或本机操作，也不泄露私聊秘密；只输出要交给对方的正文。',
    ].join('\n')
    /** @param {string} context */
    const generate = async (context) => {
      const signal = AbortSignal.timeout(9000)
      const abort = /** @type {Promise<string>} */ (new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })))
      const system = [request.persona, context, coreRules].filter((s) => String(s || '').trim()).join('\n\n')
      const out = await Promise.race([askModel(dsh, {
        cfg: getConfig(), model: /** @type {import('../core/llm.js').ModelTarget | undefined} */ (request.model), system,
        text: request.text, maxTokens: 400, reasoningEffort: 'low', module: 'chat-recovery', signal, retryEmpty: false,
      }), abort]).catch((error) => {
        log.debug('补写回复失败：', errCode(error) || errName(error))
        return ''
      })
      const text = guardReply(out)
      return text && isSilence(text) ? null : text
    }
    void (async () => {
      if (timedOut) {
        const agent = mounted.get(key)?.agent
        if (typeof agent?.cancel !== 'function' || typeof agent?.whenIdle !== 'function') return
        const signal = AbortSignal.timeout(5000)
        await Promise.race([
          (async () => { await agent.cancel?.({ kind: 'user' }); await agent.whenIdle?.() })(),
          new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true })),
        ])
      }
      if (!active()) return
      const mind = getMind()
      const protectedText = cleaningFor?.(chatId)?.protectedText
      const allowLine = (/** @type {{ text: string }} */ r) => !protectedText?.(r.text)
      const liveContext = String(mind?.contextFor?.({ chat: request.chat, userText: request.text }) || '').slice(0, 1400)
      const recentHandoff = String(mind?.carryOver?.(chatId, { current: request.text, query: request.text, limit: 8, maxChars: 900, allowLine }) || '')
      let text = await generate([liveContext, recentHandoff].filter(Boolean).join('\n\n'))
      if (text === '' && active()) {
        if (activeKey === key) await rotate()
        if (active()) {
          // 轮换后二次重试：去掉冗长状态上下文，但仍保留核心对话规则与精简近期交接原话，避免退化成无规则失忆客服腔
          const compactHandoff = String(mind?.carryOver?.(chatId, { current: request.text, query: request.text, limit: 4, maxChars: 450, allowLine }) || '')
          text = await generate(compactHandoff)
        }
      }
      if (!text || !active()) return
      const waiter = debugWaiters.get(chatId)
      if (waiter) { debugWaiters.delete(chatId); waiter(text) }
      await deliver(chatId, text, { own: true, userText: request.text, isCurrent: active, sources: request.sources })
    })().catch((error) => log.debug('恢复聊天轮次失败：', errCode(error) || errName(error)))
      .finally(() => release(chatId, token))
    return true
  }

  /** 当整轮正文完全为空时，在原会话内最多补问 1 次，避免直接丢失上下文或走无工具兜底。
   * @param {string} chatId @param {string} key @param {TurnMachineState} st
   */
  function requestEmptyFollowup(chatId, key, st) {
    if (st.emptyFollowupTried || st.rewriting) return false
    const agent = mounted.get(key)?.agent
    if (!agent?.followup) return false
    st.emptyFollowupTried = true
    busy.set(chatId, Date.now())
    st.text = ''
    st.lastTurn = -1
    st.interimTurn = null
    st.interimText = ''
    const token = markRunning(chatId, st)
    const followup = agent.followup.bind(agent)
    const request = {
      id: randomUUID(),
      role: 'user',
      content: [{ type: 'text', text: '刚才那一轮没有写出正文回复。请直接写出你要回复给对方的简短正文；确实不需要说话只回 [沉默]。不要再调用工具。' }],
      source: { kind: SOURCE_KIND, speaker: { role: 'none' } },
    }
    Promise.resolve().then(() => {
      if (turnCurrent(chatId, key, token)) return withPromptCapture(sourcesFor(chatId), () => followup(request))
    }).catch((error) => {
      if (!turnCurrent(chatId, key, token)) return
      const msg = error && typeof error === 'object' && 'message' in error ? String(error.message || '') : '会话不可用'
      log.debug('空回合补问未完成：', msg || '会话不可用')
      release(chatId, token)
    })
    return true
  }

  /** @param {string} chatId @param {string} key @param {TurnMachineState} st */
  function requestReplyRewrite(chatId, key, st) {
    st.rewriting = true
    busy.set(chatId, Date.now())
    st.text = ''
    st.lastTurn = -1
    st.interimTurn = null
    st.interimText = ''
    const token = markRunning(chatId, st, { rewrite: true })
    const agent = mounted.get(key)?.agent
    /** @param {unknown} [error] */
    const fail = (error) => {
      if (!turnCurrent(chatId, key, token)) return
      const msg = error && typeof error === 'object' && 'message' in error ? String(error.message || '') : '会话不可用'
      log.debug('重写正文未完成：', msg || '会话不可用')
      release(chatId, token)
    }
    if (!agent?.followup) return fail()
    const followup = agent.followup.bind(agent)
    const request = { id: randomUUID(), role: 'user', content: [{ type: 'text', text: '请把上一轮的最终正文重写一次。保留原意，只输出给对方看的话，不要调用工具。' + MARKER_INSTRUCTION }], source: { kind: SOURCE_KIND, speaker: { role: 'none' } } }
    Promise.resolve().then(() => {
      if (turnCurrent(chatId, key, token)) return withPromptCapture(sourcesFor(chatId), () => followup(request))
    }).catch(fail)
  }

  /** @param {string} chatId @param {TurnMachineState | null | undefined} st @param {{ rewrite?: boolean }} [opts] */
  function markRunning(chatId, st, { rewrite = false } = {}) {
    const token = ++turnSeq
    running.set(chatId, token)
    turnEpochs.set(chatId, { token, st: st || undefined })
    if (st) {
      st.runToken = token
      st.activeTurn = null
      st.rewriting = rewrite
    }
    const old = runningTimers.get(chatId)
    if (old) { clearTimeout(old); runningTimers.delete(chatId) }
    const max = turnMaxMs()
    const limit = rewrite ? Math.min(max || 20000, 20000) : max
    if (!limit) return token
    const timer = setTimeout(() => {
      // 只放开卡住的那一轮：已经换成新一轮就别误伤
      if (running.get(chatId) !== token) return
      if (st) rememberFinished(st, st.activeTurn)
      log.warn(`${chatId}：${rewrite ? '重写回复' : '这一轮'}超时，强制放开`)
      if (!rewrite && st && recoverReply(chatId, sessionKey(map().chats[chatId]?.sessionId), st, token, { timedOut: true })) return
      release(chatId, token)
    }, limit)
    timer.unref?.()
    runningTimers.set(chatId, timer)
    return token
  }
  /** @param {string} chatId */
  function clearRunning(chatId) {
    running.delete(chatId)
    const timer = runningTimers.get(chatId)
    if (timer) { clearTimeout(timer); runningTimers.delete(chatId) }
  }
  /** @param {string} chatId */
  const isBusy = (chatId) => {
    const t = busy.get(chatId)
    return t !== undefined && Date.now() - t < BUSY_MAX_MS
  }

  return { turnSessionCurrent, rememberFinished, recoverReply, requestEmptyFollowup, requestReplyRewrite, markRunning, clearRunning, isBusy, turnCurrent }
}
