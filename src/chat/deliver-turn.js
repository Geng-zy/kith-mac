import { compactGroupItems } from './reply.js'
import { splitSpeakable } from './tags.js'

/**
 * @typedef {import('./reply.js').ReplyItem} DeliverItem
 * @typedef {{ chatId: string, delivered: Array<{ kind: string, value?: unknown }>, queued: number, simulated: number, blocked?: boolean, allowPromptEcho?: boolean, checkedText?: Set<string>, feed?: unknown }} DeliverScope
 * @param {{
 *   audienceRevision: (chatId: string) => string,
 *   blockSessionPrivacy: (chatId: string, key?: string) => void,
 *   bubbleDelay: (next?: string | { kind?: string, value?: unknown } | (() => number), rand?: () => number) => number,
 *   capOutboundText: (items: DeliverItem[], get: (item: DeliverItem) => string | undefined, set: (item: DeliverItem, v: string) => DeliverItem) => DeliverItem[],
 *   chatInfo: (chatId: string) => { kind: string, id: string, platform: string },
 *   cleanOutboundSegments: typeof import('../security/outbound-clean.js').cleanOutboundSegments,
 *   cleanOutboundText: typeof import('../security/outbound-clean.js').cleanOutboundText,
 *   cleaningFor: (chatId: string) => import('../security/outbound-clean.js').CleanOutboundOptions,
 *   dataDir: () => string,
 *   failStore: import('node:async_hooks').AsyncLocalStorage<string[]>,
 *   getConfig: () => import('./file-policy.js').FilePolicyConfig & { chat?: { thinkingGuard?: boolean, clicheFilters?: string | string[] }, voice: { enabled?: boolean, autoMaxChars: number, autoChance: number }, stickers: { enabled?: boolean, autoChance: number } },
 *   groupKey: (chatId: string) => string,
 *   groupRefs: Map<string, Record<string, { mid?: string, direct?: boolean, uid?: string, mention?: boolean }>>,
 *   guardReply: (text: unknown) => string,
 *   hooks?: { reply?: (text: string, info: { chatId: string, userText: string }) => Promise<string | null | undefined>, items?: (items: DeliverItem[], info: { chatId: string, text: string, userText: string }) => Promise<DeliverItem[] | null | undefined> } | null,
 *   isDisposed: () => boolean,
 *   localImageBlocked: typeof import('./file-policy.js').localImageBlocked,
 *   log: { info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void, debug: (...a: unknown[]) => void },
 *   mood: () => { voice: number, sticker: number, delay: number },
 *   outputScope: import('node:async_hooks').AsyncLocalStorage<DeliverScope>,
 *   parseReply: (text: unknown, opts?: Parameters<typeof import('./reply.js').parseReply>[1]) => { silent: boolean, items: DeliverItem[] },
 *   pause: (ms: number, signal?: AbortSignal) => Promise<void>,
 *   polishChatProse: (text: string, userText?: string, custom?: string | string[]) => string,
 *   humanizeItems?: (items: DeliverItem[], opts?: { chatId?: string, userText?: string, usedTools?: boolean }) => Promise<DeliverItem[]>,
 *   sendImage: (chatId: string, src: unknown, replyId?: unknown, userId?: unknown, opts?: Record<string, unknown>) => Promise<unknown>,
 *   sendSticker: (chatId: string, query: unknown, replyId?: unknown, userId?: unknown, opts?: Record<string, unknown>) => Promise<unknown>,
 *   sendText: (chatId: string, text: string, replyId?: unknown, missed?: string[], userId?: unknown, opts?: Record<string, unknown>) => Promise<unknown>,
 *   sendVoice: (chatId: string, text: string, replyId?: unknown, userId?: unknown, opts?: Record<string, unknown>) => Promise<unknown>,
 *   silenceTurn: (chatId: string) => void,
 *   stickers: { pickForReply: (text: string, opts?: Record<string, unknown>) => unknown, match: (q: unknown) => unknown },
 *   turnSendLocks: Map<string, Promise<unknown>>,
 *   deliverCancels?: Map<string, () => void>,
 *   workspaceDirOf: (cfg: import('./file-policy.js').FilePolicyConfig) => string,
 *   getMind: () => { checkOutgoingPrivacy?: (chatId: string, text: string, userText?: string) => Promise<boolean>, mind?: { emotion?: { state?: () => { mood?: { label?: string }, active?: Array<{ name?: string, intensity?: number }> } } } } | null | undefined,
 *   recordReply: (chatId: string, delivered: Array<{ kind: string, value?: unknown }>, opts?: { own?: boolean, userText?: string }) => void,
 *   pokeBack: (chatId: string) => Promise<unknown>,
 *   random?: () => number,
 * }} deps
 */
export function createDeliverTurn({ audienceRevision, blockSessionPrivacy, bubbleDelay, capOutboundText, chatInfo, cleanOutboundSegments, cleanOutboundText, cleaningFor, dataDir, failStore, getConfig, groupKey, groupRefs, guardReply, hooks, humanizeItems, isDisposed, localImageBlocked, log, mood, outputScope, parseReply, pause, polishChatProse, sendImage, sendSticker, sendText, sendVoice, silenceTurn, stickers, turnSendLocks, deliverCancels, workspaceDirOf, getMind, recordReply, pokeBack, random }) {
  const rand = typeof random === 'function' ? random : () => Math.random()
  /** @param {string} chatId @param {string} text @param {{ isCurrent?: () => boolean, userText?: string, own?: boolean, interim?: boolean, usedTools?: boolean, wantVoice?: boolean, autoReply?: { mid?: string, direct?: boolean, uid?: string, mention?: boolean } | null, replyId?: string | number, feed?: unknown, confirmDelivery?: boolean, simulate?: boolean }} [opts] */
  return async function deliverTurn(chatId, text, opts = {}) {
    const mind = getMind()
    const scope = outputScope.getStore()
    if (!scope) return
    const revision = audienceRevision(chatId)
    const current = () => !isDisposed() && audienceRevision(chatId) === revision && (opts.isCurrent?.() ?? true)
    if (!current()) return
    const cfg = getConfig()
    text = cleanOutboundText(text, cleaningFor(chatId))
    if (text.trim() && hooks?.reply) {
      try {
        const next = await hooks.reply(text, { chatId, userText: opts.userText || '' })
        if (next === null) return log.info(`${chatId}：扩展模块拦下了这次回复`)
        if (typeof next === 'string') text = next
      } catch (error) {
        log.warn('扩展模块改写回复出错：', error instanceof Error ? error.message : String(error))
      }
    }
    if (!current()) return
    const guard = opts.own && cfg.chat?.thinkingGuard !== false
    if (guard) text = guardReply(text)
    text = cleanOutboundText(text, { ...cleaningFor(chatId), onPromptDecision: (/** @type {boolean} */ allow) => { const s = outputScope.getStore(); if (s) s.allowPromptEcho = allow } })
    const r = parseReply(text, cleaningFor(chatId))
    if (r.silent) return silenceTurn(chatId)
    let items = r.items
    if (opts.own) {
      if (humanizeItems) {
        items = await humanizeItems(items, { chatId, userText: opts.userText || '', usedTools: Boolean(opts.usedTools) })
        if (!current()) return
      } else {
        items = items.map((item) => {
          if (item.code || !['text', 'voice'].includes(item.kind)) return item
          return { ...item, value: polishChatProse(item.value, opts.userText, cfg.chat?.clicheFilters || []) }
        })
      }
    }
    // 分条发出的中间段（chat.everyStep）：只发她当时说的原话，不做语音转换、不补表情、不按概率改形态，
    // 免得一段闲聊被拆成语音条和表情乱入。标签、markdown 图片照旧解析。
    const interim = Boolean(opts.interim) || items.some((item) => item.code)
    // 对方明确要语音、她却只打了字：整段改成语音发（模型偶尔会忘，这里兜底）
    if (!interim && opts.wantVoice && cfg.voice.enabled && !items.some((i) => i.kind === 'voice')) {
      const spoken = items.filter((i) => i.kind === 'text').map((i) => i.value).join('，')
      const replyTo = items.find((i) => i.kind === 'text' && i.replyTo)?.replyTo
      if (spoken && spoken.length <= 300) items = [{ kind: 'voice', value: spoken, ...(replyTo ? { replyTo } : {}) }, ...items.filter((i) => i.kind !== 'text')]
    }
    // 场景化短语音：不再要求整轮 100% 纯文本；含表情/混合气泡时，若存在适合口语的短文本气泡（非代码、<= autoMaxChars），可单条转语音并保留其余气泡
    /** @param {DeliverItem} item */
    const isSpeakableShort = (item) => (
      item.kind === 'text'
      && !item.code
      && item.value.length <= cfg.voice.autoMaxChars
      && !/https?:\/\/|```/.test(item.value)
      && Boolean(splitSpeakable(item.value).spoken.trim())
    )
    const texts = items.filter((i) => i.kind === 'text')
    if (!interim && cfg.voice.enabled && !items.some((i) => i.kind === 'voice')) {
      const allPureShortText = items.length === texts.length && texts.length > 0 && texts.every((t) => isSpeakableShort(t))
      const allJoined = allPureShortText ? texts.map((t) => t.value).join('，') : ''
      if (allPureShortText && allJoined.length <= cfg.voice.autoMaxChars) {
        const replyTo = items.find((i) => i.kind === 'text' && i.replyTo)?.replyTo
        if (rand() < cfg.voice.autoChance * mood().voice) items = [{ kind: 'voice', value: allJoined, ...(replyTo ? { replyTo } : {}) }]
      } else {
        const candidates = items.map((item, idx) => ({ item, idx })).filter(({ item }) => isSpeakableShort(item))
        if (candidates.length > 0 && rand() < cfg.voice.autoChance * mood().voice) {
          const picked = candidates.find(({ item }) => !item.replyTo) || candidates[0]
          items = items.map((item, idx) => (idx === picked.idx ? { kind: 'voice', value: item.value, ...(item.replyTo ? { replyTo: item.replyTo } : {}) } : item))
        }
      }
    }
    const inGroup = chatInfo(chatId).kind === 'group'
    // 群里别刷屏：一段最多 3 条，优先合并相邻文本气泡并保留末尾的 <sticker> / <poke> 等媒体互动动作
    if (inGroup && items.length > 3) items = compactGroupItems(items, 3)
    // 按概率补一张表情（群里已经有两条以上就不补了；按语义与情绪匹配，无匹配不硬塞）
    if (!interim && cfg.stickers.enabled && !items.some((i) => i.kind === 'sticker') && !(inGroup && items.length >= 2) && rand() < cfg.stickers.autoChance * mood().sticker) {
      let emotionCtx
      try {
        const st = mind?.mind?.emotion?.state?.()
        if (st) {
          const emotions = (st.active || [])
            .filter((e) => (e.intensity ?? 0) >= 0.2 && e.name)
            .map((e) => String(e.name))
          emotionCtx = { mood: st.mood?.label || '', emotions }
        }
      } catch {}
      const spoken = items.filter((i) => i.kind === 'text' || i.kind === 'voice').map((i) => i.value).join(' ')
      const pick = stickers.pickForReply(spoken, emotionCtx)
      if (pick) items.push({ kind: 'sticker', value: /** @type {string} */ (pick) })
    }
    if (hooks?.items) {
      try {
        const next = await hooks.items(items, { chatId, text, userText: opts.userText || '' })
        if (next === null) return log.info(`${chatId}：扩展模块拦下了这次回复`)
        if (Array.isArray(next)) items = next
      } catch (error) {
        log.warn('扩展模块改写回复出错：', error instanceof Error ? error.message : String(error))
      }
    }
    if (guard) items = items.flatMap((item) => {
      if (item.code || !['text', 'voice'].includes(item.kind)) return [item]
      const value = guardReply(item.value)
      return value ? [{ ...item, value }] : []
    })
    // 钩子改写后仍走同一个清洗，保留每条的语音/引用元数据。
    items = cleanOutboundSegments(items.map((item) => ({
      type: ['text', 'voice'].includes(item.kind) ? 'text' : item.kind,
      data: { text: item.value }, item,
    })), { ...cleaningFor(chatId), allowPromptEcho: false, onPromptDecision: (/** @type {boolean} */ allow) => { const s = outputScope.getStore(); if (s) s.allowPromptEcho = allow } })
      .map((seg) => seg.type === 'text' ? { .../** @type {DeliverItem} */ (seg.item), value: String(seg.data.text || '') } : /** @type {DeliverItem} */ (seg.item))
    if (!items.length) return silenceTurn(chatId)
    const visible = items.filter((item) => ['text', 'voice'].includes(item.kind)).map((item) => item.value).join('\n')
    const blocked = visible && await mind?.checkOutgoingPrivacy?.(chatId, visible, opts.userText)
    if (!current()) return
    if (blocked) {
      log.warn(`${chatId}：回复可能转述了私密经历，已拦下`)
      blockSessionPrivacy(chatId)
      return silenceTurn(chatId)
    }
    items = capOutboundText(items, (item) => ['text', 'voice'].includes(item.kind) ? item.value : undefined,
      (item, value) => ({ ...item, value }))
    const sChecked = outputScope.getStore()
    if (sChecked) sChecked.checkedText = new Set(items.filter((item) => ['text', 'voice'].includes(item.kind)).map((item) => item.value))
    // 一段只有一个人明确 @ / 引用她时，保留清晰指向（紧邻最新一条不机械叠加「引用 + @」双锚定）；多人同时叫她不猜。
    // 私聊连发多条或显式透传 replyId 时也支持按编号或 replyId 引用回复（私聊不 @）。
    // 模型明确选了引用编号时尊重它，不再自动引用另一条。
    const refs = groupRefs.get(groupKey(chatId)) || {}
    const autoTarget = opts.autoReply || (opts.replyId && String(opts.replyId) !== '0' ? { mid: String(opts.replyId), mention: false } : null)
    const explicit = items.some((item) => item.replyTo)
    const firstSendable = items.findIndex((item) => item.kind === 'text' || item.kind === 'voice' || item.kind === 'image' || (item.kind === 'sticker' && cfg.stickers.enabled && Boolean(item.value && typeof item.value === 'object' ? item.value : stickers.match(item.value))))
    const feedIndex = opts.feed ? items.findLastIndex(({ kind }) => kind === 'text' || kind === 'voice') : -1
    /** @type {string[]} */
    const missedAt = [] // 写了 @ 却没对上群里人的名字
    /** @type {string[]} */
    const failures = []
    let unconfirmed = items.length
    /** @type {{ promise: Promise<void>, resolve: () => void }} */
    const { promise: turnSendGate, resolve: releaseTurnSend } = Promise.withResolvers()
    let interrupted = false
    const abortCtrl = new AbortController()
    /** @type {{ promise: Promise<void>, resolve: () => void }} */
    const { promise: interruptGate, resolve: resolveInterrupt } = Promise.withResolvers()
    const interrupt = () => {
      if (interrupted) return
      interrupted = true
      abortCtrl.abort()
      resolveInterrupt()
    }
    const stillCurrent = () => !interrupted && current()
    turnSendLocks.set(chatId, turnSendGate)
    if (!opts.simulate) deliverCancels?.set(chatId, interrupt)
    try {
    await failStore.run(failures, async () => {
      for (let i = 0; i < items.length; i++) {
        if (!stillCurrent()) break
        const it = items[i]
        scope.feed = i === feedIndex ? opts.feed : undefined
        const receipts = scope.delivered.length + scope.queued + scope.simulated
        const selected = it.replyTo ? refs[it.replyTo] : (!explicit && i === firstSendable ? autoTarget : null)
        const replyId = selected?.mid
        // 群聊仅一人且目标紧邻最新一条时（mention === false）不再机械叠加「引用 + @」；私聊不 @
        const userId = inGroup && selected && selected.mention !== false && (selected.direct || autoTarget?.uid === selected.uid) ? selected.uid : undefined
        if (it.replyTo && !replyId) log.debug(`${chatId}：引用的编号 ${it.replyTo} 对不上，正常发`)
        const sendOptions = { isCurrent: stillCurrent, allowQueue: !opts.confirmDelivery, signal: abortCtrl.signal }
        if (it.kind === 'text') await sendText(chatId, it.value, replyId, missedAt, userId, { ...sendOptions, literalCode: it.code })
        else if (it.kind === 'voice') {
          if (cfg.voice.enabled) await sendVoice(chatId, it.value, replyId, userId, sendOptions)
          else await sendText(chatId, it.value, replyId, missedAt, userId, sendOptions)
        } else if (it.kind === 'sticker') await sendSticker(chatId, it.value, replyId, userId, sendOptions)
        else if (it.kind === 'poke') {
          if (!opts.simulate && await pokeBack(chatId)) scope.delivered.push({ kind: 'poke' })
        }
        else if (it.kind === 'image') {
          if (localImageBlocked(chatId, it.value, { getConfig, chatInfo, workspaceDirOf, dataDir })) log.warn(`${chatId}：回复里的本机图片不在允许的目录里，没发`)
          else await sendImage(chatId, it.value, replyId, userId, sendOptions)
        }
        if (scope.delivered.length + scope.queued + scope.simulated > receipts) unconfirmed--
        if (i < items.length - 1 && !opts.simulate) {
          if (!stillCurrent()) break
          await Promise.race([pause(bubbleDelay(items[i + 1]) * mood().delay, abortCtrl.signal), interruptGate])
          if (!stillCurrent()) break
        }
      }
    })
    } finally {
      if (deliverCancels?.get(chatId) === interrupt) deliverCancels.delete(chatId)
      releaseTurnSend()
      if (turnSendLocks.get(chatId) === turnSendGate) turnSendLocks.delete(chatId)
    }
    if (isDisposed()) return
    const delivered = scope.delivered.length > 0
    if ((scope.blocked || opts.confirmDelivery) && !delivered) return silenceTurn(chatId)
    if (opts.simulate) return items
    if (delivered) recordReply(chatId, scope.delivered, opts)
    return { missedAt, failed: failures.length, errors: failures, delivered, queued: scope.queued, simulated: scope.simulated, unconfirmed, interrupted }
  }
}
