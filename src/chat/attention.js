/**
 * @typedef {{ chat: { chatId: string, kind: string }, texts: string[], privateMessages?: Array<{ text: string, mid?: string }>, images: Array<Record<string, unknown>>, observations: Array<{ speaker: string, text: string, replyId?: unknown }>, senders: Set<string>, wantVoice: boolean, timer: ReturnType<typeof setTimeout> | null, fireAt?: number, typingExtendedMs?: number, firstAt: number, mode: string, count: number, waiting?: boolean, stickerPick?: number, mustReply?: boolean, nonOwnerCall?: boolean, query?: string, speakers?: string[], contextEntryIds?: string[], autoReply?: unknown, retryContent?: Array<Record<string, unknown>>, retryQuery?: string, retryObservations?: Array<{ speaker: string, text: string, replyId?: unknown }>, retrySpeakers?: string[], retryContextEntryIds?: string[], retryRefs?: Record<string, unknown> }} PendingBatch
 * @typedef {{ allowed: number, blocked: number, lastAt: number, days?: Record<string, { allowed: number, blocked: number }> }} SecretaryRow
 * @param {{
 *   MAX_MESSAGE_IMAGES: number,
 *   RANK: Record<string, number>,
 *   askModel: typeof import('../core/llm.js').askModel,
 *   attentionBlocked: (chatId: string, p: PendingBatch) => boolean,
 *   attentionPriority: (chatId: string, p: PendingBatch) => number,
 *   attentionQueue: Map<string, { at: number, priority: number }>,
 *   attentionRetryTimers: Map<string, ReturnType<typeof setTimeout>>,
 *   bump: (k: 'errors' | 'received' | 'sent' | 'stickers' | 'voice') => void,
 *   busy: Map<string, number>,
 *   defaultModel: (dsh: import('../core/llm.js').DshLlmCtx, cfg: import('../core/llm.js').LlmCfg) => { provider: string, model: string } | null,
 *   dsh: import('../core/llm.js').DshLlmCtx,
 *   flushing: Set<string>,
 *   getConfig: () => { merge: { enabled?: boolean, groupWaitSec: number, waitSec: number, groupMaxSec: number, maxSec: number }, chat?: { secretary?: { enabled?: boolean, provider?: string, model?: string, maxRecent?: number, groups?: Record<string, Record<string, unknown>> } } } & import('../core/llm.js').LlmCfg,
 *   getMind: () => { mustReplyOwner?: (chatId: string, uid: string) => boolean, endTurn?: (chatId: string) => void } | null | undefined,
 *   groupBuf: Map<string, Array<{ nick?: string, uid?: string, text?: string, fed?: boolean }>>,
 *   groupEngagedRun: Map<string, number>,
 *   groupInterjects: Map<string, number[]>,
 *   groupKey: (chatId: string) => string,
 *   groupMusts: Map<string, number[]>,
 *   groupPrompt: (chat: { chatId: string, kind: string }, mode: string, images: Array<Record<string, unknown>>, refOffset?: number, opts?: { mustReply?: boolean }) => Promise<{ text: string, query: string, observations: Array<{ speaker: string, text: string, replyId?: unknown }>, speakers: string[], contextEntryIds?: string[], autoReply?: unknown, images: Array<Record<string, unknown>> }>,
 *   groupRefs: Map<string, Record<string, unknown>>,
 *   isBusy: (chatId: string) => boolean,
 *   interruptDelivery?: (chatId: string) => boolean,
 *   isDisposed: () => boolean,
 *   isOwner: (cfg: Record<string, unknown>, uid: string, chatId: string) => boolean,
 *   isSessionBackoff: (err: unknown) => boolean,
 *   lastSpeaker: Map<string, string>,
 *   log: { info: (...a: unknown[]) => void, debug: (...a: unknown[]) => void, error: (...a: unknown[]) => void },
 *   pending: Map<string, PendingBatch>,
 *   pushToSession: (chat: { chatId: string, kind: string }, content: Array<Record<string, unknown>>, sender: string | undefined, opts: Record<string, unknown>) => Promise<unknown>,
 *   release: (chatId: string, token?: number) => void,
 *   running: Map<string, number>,
 *   secretaryLogs: Map<string, Array<{ at: number, allowed: boolean, reason: string }>>,
 *   secretaryStats: Record<string, SecretaryRow>,
 *   secretaryStatsFile: string,
 *   stickerStash: { hint: (n: number) => string },
 *   targetModel: (chat: { chatId: string, kind?: string, userId?: string, groupId?: string }) => { provider: string, model: string } | null | undefined,
 *   turnEpochs: Map<string, { token: number, st?: { rewriting?: boolean } }>,
 *   writeJson: (file: string, data: unknown) => void,
 *   typingExtendMs?: number,
 *   typingMaxExtendMs?: number,
 * }} deps
 */
export function createAttentionQueue({ MAX_MESSAGE_IMAGES, RANK, askModel, attentionBlocked, attentionPriority, attentionQueue, attentionRetryTimers, bump, busy, defaultModel, dsh, flushing, getConfig, getMind, groupBuf, groupEngagedRun, groupInterjects, groupKey, groupMusts, groupPrompt, groupRefs, isBusy, interruptDelivery, isDisposed, isOwner, isSessionBackoff, lastSpeaker, log, pending, pushToSession, release, running, secretaryLogs, secretaryStats, secretaryStatsFile, stickerStash, targetModel, turnEpochs, writeJson, typingExtendMs = 2500, typingMaxExtendMs = 6000 }) {
  /** @param {unknown} err */
  const errMsg = (err) => (err instanceof Error ? err.message : String(err))
  /** @param {{ chatId: string, kind: string }} chat @param {Array<{ type: string, text?: string } & Record<string, unknown>>} content @param {string | undefined} senderId @param {boolean} wantVoice @param {string} [mode] @param {{ stickerPick?: number, observedText?: string, replyId?: unknown, messageId?: unknown }} [extra] */
  function enqueue(chat, content, senderId, wantVoice, mode = 'must', extra = {}) {
    const m = getConfig().merge
    const p = pending.get(chat.chatId) || { chat, texts: [], privateMessages: [], images: [], observations: [], senders: new Set(), wantVoice: false, timer: null, firstAt: Date.now(), mode, count: 0 }
    p.chat = chat
    p.count++
    if ((RANK[mode] || 3) > (RANK[p.mode] || 3)) p.mode = mode
    const mid = extra.messageId && String(extra.messageId) !== '0' ? String(extra.messageId) : ''
    let midAttached = false
    for (const c of content) {
      if (c.type === 'text' && typeof c.text === 'string') {
        p.texts.push(c.text)
        if (chat.kind === 'private') {
          p.privateMessages ??= []
          p.privateMessages.push({ text: c.text, ...(!midAttached && mid ? { mid } : {}) })
          midAttached = true
        }
      } else if (c.type === 'image' && p.images.length < MAX_MESSAGE_IMAGES) p.images.push(c)
    }
    if (extra.stickerPick) p.stickerPick = (p.stickerPick || 0) + extra.stickerPick
    if (chat.kind === 'private' && senderId && extra.observedText) p.observations.push({ speaker: senderId, text: extra.observedText, replyId: extra.replyId })
    if (senderId) p.senders.add(String(senderId))
    if (mode === 'must' && senderId && getMind()?.mustReplyOwner?.(chat.chatId, senderId)) p.mustReply = true
    if (mode === 'must' && chat.kind === 'group' && senderId && !isOwner(getConfig(), senderId, chat.chatId)) p.nonOwnerCall = true
    p.wantVoice = p.wantVoice || wantVoice
    pending.set(chat.chatId, p)
    // 私聊多气泡投递期（turn/end 已清 running，但仍在发旧气泡）：立刻优雅中止尚未发出的旧气泡，不等合批结束或 35 秒重试
    if (chat.kind === 'private' && isBusy(chat.chatId) && !running.has(chat.chatId)) {
      interruptDelivery?.(chat.chatId)
    }
    if (p.timer) clearTimeout(p.timer)
    if (!m.enabled) return flush(chat.chatId)
    // 群里大家一来一回说得慢，多等一会儿把一段话攒齐
    const group = chat.kind === 'group'
    const wait = (group ? m.groupWaitSec : m.waitSec) * 1000
    const max = (group ? m.groupMaxSec : m.maxSec) * 1000
    const left = Math.max(0, max - (Date.now() - p.firstAt))
    const delay = Math.min(wait, left)
    p.fireAt = Date.now() + delay
    p.timer = setTimeout(() => flush(chat.chatId), delay)
    p.timer.unref?.()
  }

  /**
   * 私聊防抢话：等待合并窗口期间收到对方「正在输入」信号时，适度顺延触发计时，
   * 单次最多顺延 typingExtendMs，单轮累计顺延不超过 typingMaxExtendMs。
   * @param {{ chatId?: string, kind?: string, userId?: string, active?: boolean, platform?: string } | null | undefined} ev
   */
  function onTyping(ev) {
    if (isDisposed() || !ev || ev.active === false) return false
    if (!getConfig().merge?.enabled) return false
    const isPrivate = ev.kind === 'private' || String(ev.chatId || '').startsWith('private:') || String(ev.chatId || '').includes(':private:')
    if (!isPrivate) return false
    const uid = String(ev.userId || '').trim()
    const platform = String(ev.platform || 'qq').trim()
    const candidates = [ev.chatId, uid ? `private:${uid}` : '', uid && platform ? `${platform}:private:${uid}` : ''].filter(Boolean)
    /** @type {string} */
    let chatId = ''
    /** @type {PendingBatch | undefined} */
    let p
    for (const c of candidates) {
      const key = String(c)
      const hit = pending.get(key)
      if (hit) { chatId = key; p = hit; break }
    }
    if (!p || p.chat.kind !== 'private' || !p.timer || p.waiting || flushing.has(chatId)) return false
    if (uid && p.senders.size && !p.senders.has(uid)) return false
    const used = p.typingExtendedMs || 0
    const budget = typingMaxExtendMs - used
    if (budget <= 0) return false
    const now = Date.now()
    const currentFireAt = p.fireAt || now
    const desiredFireAt = now + typingExtendMs
    if (desiredFireAt <= currentFireAt) return false
    const add = Math.min(desiredFireAt - currentFireAt, budget)
    if (add <= 0) return false
    p.typingExtendedMs = used + add
    p.fireAt = currentFireAt + add
    clearTimeout(p.timer)
    p.timer = setTimeout(() => flush(chatId), Math.max(0, p.fireAt - now))
    p.timer.unref?.()
    return true
  }

  /** @param {string} chatId @param {number} [delay] @param {{ reset?: boolean }} [opts] */
  function scheduleAttentionRetry(chatId, delay = 30_000, { reset = false } = {}) {
    if (isDisposed()) return
    const existing = attentionRetryTimers.get(chatId)
    if (existing) {
      if (!reset) return
      clearTimeout(existing)
      attentionRetryTimers.delete(chatId)
    }
    const timer = setTimeout(() => {
      attentionRetryTimers.delete(chatId)
      if (!isDisposed() && pending.get(chatId)?.waiting) flush(chatId).catch(() => {})
    }, delay)
    timer.unref?.()
    attentionRetryTimers.set(chatId, timer)
  }

  /** 可选的群聊秘书闸：用便宜模型先判断这段值不值得叫主模型；关着时零影响。
   * @param {string} chatId @param {boolean} allowed @param {string} [reason]
   */
  function recordSecretary(chatId, allowed, reason = '') {
    const at = Date.now()
    const list = secretaryLogs.get(chatId) || []
    list.push({ at, allowed: Boolean(allowed), reason: String(reason || '').slice(0, 160) })
    secretaryLogs.set(chatId, list.slice(-20))
    try {
      const row = secretaryStats[chatId] || { allowed: 0, blocked: 0, lastAt: 0, days: {} }
      const day = new Date(at).toISOString().slice(0, 10)
      row.days = row.days || {}
      const today = row.days[day] || { allowed: 0, blocked: 0 }
      if (allowed) { row.allowed += 1; today.allowed += 1 } else { row.blocked += 1; today.blocked += 1 }
      row.days[day] = today
      row.days = Object.fromEntries(Object.entries(row.days).sort(([a], [b]) => b.localeCompare(a)).slice(0, 30))
      row.lastAt = at
      secretaryStats[chatId] = row
      writeJson(secretaryStatsFile, secretaryStats)
    } catch (error) { log.debug('秘书统计写入失败：', errMsg(error)) }
  }

  /** @param {PendingBatch} p */
  async function secretaryVeto(p) {
    const base = getConfig().chat?.secretary
    const sec = base?.groups?.[p.chat.chatId] ? { ...base, ...base.groups[p.chat.chatId] } : base
    if (!sec?.enabled || p.chat.kind !== 'group' || p.mode === 'must') return false
    const model = sec.provider && sec.model ? { provider: String(sec.provider), model: String(sec.model) } : (targetModel(p.chat) || defaultModel(dsh, getConfig()))
    if (!model) return false
    const recent = (groupBuf.get(groupKey(p.chat.chatId)) || []).slice(-Math.max(1, Number(sec.maxRecent) || 20))
      .map((x) => `${x.nick || x.uid}: ${x.text || '（图片/表情）'}`)
    const text = [...recent, ...p.texts].filter(Boolean).join('\n').slice(0, 6000)
    try {
      const out = await askModel(dsh, {
        cfg: getConfig(), model,
        system: '你是群聊接话判断器。只根据这段聊天判断她此刻接一句是否自然、有价值。不要回复聊天内容。只输出 JSON：{"should_reply":true} 或 {"should_reply":false}。被明确叫到必须 true；没人叫她、话题接不上、刷屏或重复时 false。',
        text, maxTokens: 80, reasoningEffort: 'low', module: 'chat-secretary', signal: AbortSignal.timeout(8000), retryEmpty: false,
      })
      const raw = String(out || '').trim()
      const start = raw.indexOf('{'); const end = raw.lastIndexOf('}')
      if (start >= 0 && end > start) {
        const blocked = JSON.parse(raw.slice(start, end + 1)).should_reply === false
        recordSecretary(p.chat.chatId, !blocked, blocked ? '秘书判断不接' : '秘书判断可以接')
        return blocked
      }
    } catch (error) {
      log.debug('群聊秘书判断失败，按原逻辑继续：', errMsg(error))
      recordSecretary(p.chat.chatId, true, '判断失败，放行：' + errMsg(error))
    }
    return false
  }

  /** @param {string} chatId */
  async function flush(chatId) {
    if (isDisposed()) return
    const p = pending.get(chatId)
    if (!p) return
    if (flushing.has(chatId)) { p.waiting = true; return }
    flushing.add(chatId)
    try {
    if (p.timer) clearTimeout(p.timer)
    // 「她挑」的提示统一在这里补：私聊、群聊、插话三条路都要带上
    const hint = p.stickerPick ? '\n\n' + stickerStash.hint(p.stickerPick) : ''
    /** 整理私聊消息文本并同步更新引用编号表（支持连发编号、steer 追加与无 mid 时清空旧表）。
     * @param {PendingBatch} batch @param {{ mergeExistingRefs?: boolean }} [opts]
     */
    const formatPrivateBatch = (batch, { mergeExistingRefs = false } = {}) => {
      /** @type {Array<{ text: string, mid?: string }>} */
      const entries = batch.privateMessages || batch.texts.map((text) => ({ text, mid: undefined }))
      const withMid = entries.filter((e) => Boolean(e.mid))
      const gkey = groupKey(chatId)
      const prevRefs = mergeExistingRefs ? { ...groupRefs.get(gkey) } : {}
      /** @type {Record<string, { mid: string, mention: boolean }>} */
      const refs = /** @type {Record<string, { mid: string, mention: boolean }>} */ (prevRefs)
      let refIndex = mergeExistingRefs
        ? Math.max(0, ...Object.keys(refs).map(Number).filter((n) => Number.isFinite(n) && n < 1000))
        : 0
      let joined = batch.texts.join('\n')
      if (withMid.length > 0) {
        if (batch.count > 1) {
          const numbered = entries.map((e) => {
            if (!e.mid) return e.text
            refIndex++
            refs[refIndex] = { mid: e.mid, mention: false }
            refs[e.mid] = { mid: e.mid, mention: false }
            return `[${refIndex}] ${e.text}`
          })
          joined = numbered.join('\n') + '\n（对方连发了多条消息，若要专门针对前面某条回复，可在句首写 <reply:编号>）'
        } else {
          const onlyMid = withMid[0].mid
          if (onlyMid) {
            refIndex++
            refs[refIndex] = { mid: onlyMid, mention: false }
            refs[onlyMid] = { mid: onlyMid, mention: false }
          }
        }
      }
      groupRefs.set(gkey, refs)
      return joined
    }
    // 私聊：她这一轮还在跑（想 / 调工具），新消息直接 steer 进当前这一轮，像在 DSH 界面里插话一样（#7）
    if (isBusy(chatId) && p.chat.kind === 'private' && running.has(chatId) && !turnEpochs.get(chatId)?.st?.rewriting) {
      pending.delete(chatId)
      if (p.count > 1) log.info(`${chatId}：合并了 ${p.count} 条消息一起插给她`)
      const steeredText = formatPrivateBatch(p, { mergeExistingRefs: true })
      const content = [{ type: 'text', text: steeredText + hint }, ...p.images]
      const query = p.observations.map((x) => x.text).join('\n')
      const [first, ...rest] = [...p.senders]
      try {
        flushing.delete(chatId) // 已经进入这一轮，后续消息应走 steer，而不是被互斥挡在外面
        await pushToSession(p.chat, content, first, { wantVoice: p.wantVoice, extraSenders: rest, queryText: query, observations: p.observations, mustReply: p.mustReply, steer: true })
      } catch (error) {
        bump('errors')
        log.error(`插话进 DSH 失败（${chatId}）：`, errMsg(error))
      }
      return
    }
    // 她还在回上一段：私聊若处于多气泡投递窗口，优雅中止剩余旧气泡并让 release 立刻接力 flush；其余先攒着等 release
    if (isBusy(chatId)) {
      p.waiting = true
      if (p.chat.kind === 'private' && !running.has(chatId) && interruptDelivery?.(chatId)) {
        scheduleAttentionRetry(chatId, 5_000, { reset: true })
        return
      }
      scheduleAttentionRetry(chatId, 35_000)
      return
    }
    // 心智核心：单一注意力——她正在别的聊天里回话，这一段先等着，回完再看（管理员的可以插队）
    if (attentionBlocked(chatId, p)) {
      p.waiting = true
      attentionQueue.set(chatId, { at: Date.now(), priority: attentionPriority(chatId, p) })
      // 兜底：那边卡住没 release，过一会儿再看一眼
      scheduleAttentionRetry(chatId)
      return
    }
    attentionQueue.delete(chatId)
    pending.delete(chatId)
    if (await secretaryVeto(p)) {
      // 判断为不接：把这段标成已读，避免下一条消息又把同一段重复交给她。
      for (const x of groupBuf.get(groupKey(chatId)) || []) x.fed = true
      log.debug(`${chatId}：群聊秘书判断这次不接`)
      return
    }
    if (p.count > 1) log.info(`${chatId}：合并了 ${p.count} 条消息一起交给她`)
    /** @type {Array<Record<string, unknown>>} */
    let content
    if (p.chat.kind === 'group') {
      const gkey = groupKey(p.chat.chatId)
      groupEngagedRun.set(gkey, p.mode === 'engaged' ? (groupEngagedRun.get(gkey) || 0) + 1 : 0)
      if (p.mode === 'interject' || p.mode === 'engaged') {
        const arr = (groupInterjects.get(gkey) || []).filter((t) => Date.now() - t < 3600_000)
        arr.push(Date.now())
        groupInterjects.set(gkey, arr)
      }
      // 必回也按小时记账：这段里只要有群友（非管理员）@/叫到她就记一次；管理员触发的不计入（管理员除外）
      if (p.mode === 'must' && p.nonOwnerCall) {
        const arr = (groupMusts.get(gkey) || []).filter((t) => Date.now() - t < 3600_000)
        arr.push(Date.now())
        groupMusts.set(gkey, arr)
      }
      // 上次会话建不起来时留下的那段（已经标成交给她了）：这次接在前面一起给，编号接着往下排
      const refOffset = Math.max(0, ...Object.keys(p.retryRefs || {}).map(Number))
      const gp = await groupPrompt(p.chat, p.mode, p.images, refOffset, { mustReply: Boolean(p.mustReply) })
      if (isDisposed()) return
      if (p.retryRefs) groupRefs.set(gkey, { ...p.retryRefs, ...groupRefs.get(gkey) })
      if (gp.speakers.length) lastSpeaker.set(chatId, [...p.senders].pop() || gp.speakers.at(-1) || '')
      const fresh = [{ type: 'text', text: gp.text + hint }, ...gp.images]
      content = p.retryContent ? [...p.retryContent, ...fresh] : fresh
      p.query = [p.retryQuery, gp.query].filter(Boolean).join('\n')
      p.observations = [...(p.retryObservations || []), ...gp.observations]
      p.speakers = [...new Set([...(p.retrySpeakers || []), ...gp.speakers])]
      p.contextEntryIds = [...new Set([...(p.retryContextEntryIds || []), ...(gp.contextEntryIds || [])])]
      p.autoReply = gp.autoReply
    } else {
      const joined = formatPrivateBatch(p)
      content = [{ type: 'text', text: joined + hint }, ...p.images]
    }
    busy.set(chatId, Date.now())
    flushing.delete(chatId) // 后续消息由 isBusy/steer 处理，不再占用准备阶段的互斥
    try {
      const [first, ...rest] = [...p.senders]
      const query = p.query ?? (p.observations.length ? p.observations.map((x) => x.text).join('\n') : p.texts.map((t) => t.replace(/^【私聊】[^：]*：/, '')).join('\n'))
      await pushToSession(p.chat, content, first, { wantVoice: p.wantVoice, extraSenders: rest, queryText: query, observations: p.observations, speakers: p.speakers, contextEntryIds: p.contextEntryIds, autoReply: p.autoReply, mindDirect: p.chat.kind === 'private' || p.mode === 'must', mustReply: p.mustReply })
    } catch (error) {
      if (isSessionBackoff(error)) {
        // 会话建不起来、在冷却：这段原文和图片都留着，下一条消息来时一起重试（不设定时器）
        busy.delete(chatId)
        getMind()?.endTurn?.(chatId)
        retainSessionMessages(chatId, p, content)
        log.info(`${chatId}：${errMsg(error)}`)
        return
      }
      if (!(error && typeof error === 'object' && 'kithTurnReleased' in error && error.kithTurnReleased)) release(chatId)
      bump('errors')
      log.error(`转进 DSH 失败（${chatId}）：`, errMsg(error))
    }
    } finally { flushing.delete(chatId) }
  }

  /** 会话冷却时把这段留下：群聊的已经标成交给她了，要连内容带编号一起留；期间又来的消息并进来。
   * @param {string} chatId @param {PendingBatch} p @param {Array<Record<string, unknown>>} content
   */
  function retainSessionMessages(chatId, p, content) {
    if (p.chat.kind === 'group') {
      p.retryContent = content
      p.retryQuery = p.query
      p.retryObservations = p.observations
      p.retrySpeakers = p.speakers
      p.retryContextEntryIds = p.contextEntryIds
      p.retryRefs = groupRefs.get(groupKey(p.chat.chatId)) || {}
      p.images = []
    }
    const next = pending.get(chatId)
    if (next) {
      if (next.timer) clearTimeout(next.timer)
      p.texts.push(...next.texts)
      if (p.chat.kind === 'private') {
        p.privateMessages = [...(p.privateMessages || []), ...(next.privateMessages || [])]
        p.observations.push(...next.observations)
      }
      p.images = [...p.images, ...next.images]
      for (const sender of next.senders) p.senders.add(sender)
      p.count += next.count
      p.wantVoice ||= next.wantVoice
      p.stickerPick = (p.stickerPick || 0) + (next.stickerPick || 0)
    }
    p.waiting = false
    p.timer = null
    pending.set(chatId, p)
  }

  /** 她这一轮说完了（或者没说）：放开，把这期间攒下的消息交给她。 */
  return { enqueue, flush, onTyping, scheduleAttentionRetry, recordSecretary }
}

/**
 * 单一注意力（心智核心的「一次只回一个聊天」）的排序与放行规则。
 *
 * 从 hub.js 搬出来的原因：这几条规则是纯策略（谁的优先级高、谁在排队、回完该放谁），
 * 却和 hub 的 40 多个共享状态混在一起，改动时没人敢动。现在它只依赖 6 个入口，可以直接测。
 *
 * @param {object} d
 * @param {(p: { chat?: { chatId: string, kind: string, userId?: string }, senders?: Set<string> }) => boolean} d.ownerIn 这条待回复里有没有管理员
 * @param {() => { attention?: () => { single?: boolean, ownerCuts?: boolean } | null | undefined } | null | undefined} d.getMind 心智核心（拿 attention 设置）
 * @param {Map<string, { at: number, priority: number }>} d.attentionQueue 等待中的聊天
 * @param {Map<string, number>} d.busy 正在回复的聊天（chatId → runToken）
 * @param {Map<string, { waiting?: boolean }>} d.pending 每个聊天待合并的消息
 * @param {(chatId: string) => void} d.flush 把某个聊天放行
 * @param {(chatId: string) => boolean} d.isBusy 有没有聊天正在回（system:* 不算）
 * @param {() => boolean} d.isDisposed
 */
export function createAttentionRanking({ ownerIn, getMind, attentionQueue, busy, pending, flush, isBusy, isDisposed }) {
  /** 优先级：管理员 > 私聊 > 必须回 > 普通。
   * @param {string} chatId @param {{ chat?: { chatId: string, kind: string, userId?: string }, senders?: Set<string>, mustReply?: boolean }} p
   */
  function priority(chatId, p) {
    if (ownerIn(p)) return 3
    if (p?.chat?.kind === 'private') return 2
    if (p?.mustReply) return 1
    return 0
  }

  /** 单一注意力开着时，别的聊天正在回就先压住；管理员的消息（ownerCuts）不受限。
   * @param {string} chatId @param {{ chat?: { chatId: string, kind: string, userId?: string }, senders?: Set<string> }} p
   */
  function blocked(chatId, p) {
    let a = null
    try { a = getMind()?.attention?.() } catch {}
    if (!a?.single) return false
    if (a.ownerCuts && ownerIn(p)) return false
    return [...busy.keys()].some((k) => k !== chatId && !k.startsWith('system:') && isBusy(k))
  }

  /** 她回完一个聊天：看看谁在等（管理员的先，其次先来的）。 */
  function drain() {
    if (!attentionQueue.size || isDisposed()) return
    if ([...busy.keys()].some((k) => !k.startsWith('system:') && isBusy(k))) return
    const waiting = [...attentionQueue.entries()].filter(([id]) => pending.get(id)?.waiting)
    attentionQueue.clear()
    for (const [id, item] of waiting) attentionQueue.set(id, item)
    if (!waiting.length) return
    waiting.sort((a, b) => b[1].priority - a[1].priority || a[1].at - b[1].at)
    const next = waiting[0][0]
    attentionQueue.delete(next)
    const p = pending.get(next)
    if (p) p.waiting = false
    flush(next)
  }

  return { priority, blocked, drain }
}
