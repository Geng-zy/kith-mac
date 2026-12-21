// @ts-check
// 消息中枢运行时状态、队列与确定性释放（dispose）控制器。

import { AsyncLocalStorage } from 'node:async_hooks'
import { dataDir, readJson } from '../core/store.js'
import { createChannels, normChat, parseChat } from '../channels/index.js'
import { createQqChannel } from '../channels/qq/index.js'
import { createRecentMedia } from './recent-media.js'
import { createStickerStash } from './sticker-stash.js'
import { createRecallCache } from './recall-cache.js'

/**
 * @typedef {Record<string, unknown>} DynamicRecord
 * @typedef {import('./run-system-turn.js').SystemTurnRecord} SystemTurnRecord
 * @typedef {{ chat: { chatId: string, kind: string }, model?: unknown, persona: string, text: string, sources?: unknown, assertAuthorized?: () => void, mustReply?: boolean }} TurnRetryRequest
 * @typedef {{ lastTurn: number, text: string, senders: Set<string>, pendingSenders?: Set<string>, lastText?: string, prevText?: string, prevInputMessageId?: string, lastInputMessageId?: string, lastContextEntryIds?: unknown[], activeChatId?: string, turnChats?: Map<number, string>, emptyFollowupTried?: boolean, quoteId?: string, pendingQuoteId?: string, speakers?: string[], wantVoice?: boolean, usedTools?: boolean, autoReply?: unknown, retry?: TurnRetryRequest | null, activeTurn?: number | null, rewriting?: boolean, recovering?: boolean, runToken?: number, deliveryReceipt?: ((delivered: boolean, detail?: { status?: string }) => void) | null, deliveryTokens?: number, finishedTurns?: Set<number>, directOwner?: boolean, lastTool?: { name: string, turn?: number } | null, thinking?: { turn?: number, text: string } | null, interimTurn?: number | null, interimText?: string, interimStep?: number, system?: { resolve: (text: string) => void, reject: (error: Error) => void, timedOutAt?: number, started?: boolean, tokens?: number } | null }} TurnStateEntry
 */

const ENGAGE_MS = 3 * 60_000

/**
 * 固定容量 LRU Map：长跑 24/7 时自动淘汰最久未写入键，防止无限膨胀。
 * @template K, V
 * @extends {Map<K, V>}
 */
class BoundedMap extends Map {
  /** @param {number} maxEntries */
  constructor(maxEntries) {
    super()
    this.maxEntries = maxEntries
  }

  /** @param {K} key @param {V} value @returns {this} */
  set(key, value) {
    if (this.has(key)) this.delete(key)
    super.set(key, value)
    while (this.size > this.maxEntries) {
      const oldest = this.keys().next().value
      if (oldest === undefined) break
      this.delete(oldest)
    }
    return this
  }
}

/**
 * 固定容量 FIFO Set。
 * @template T
 * @extends {Set<T>}
 */
class BoundedSet extends Set {
  /** @param {number} maxEntries */
  constructor(maxEntries) {
    super()
    this.maxEntries = maxEntries
  }

  /** @param {T} value @returns {this} */
  add(value) {
    if (this.has(value)) this.delete(value)
    super.add(value)
    while (this.size > this.maxEntries) {
      const oldest = this.values().next().value
      if (oldest === undefined) break
      this.delete(oldest)
    }
    return this
  }
}

/** @param {unknown} gid */
export const topicKey = (gid) => {
  const c = parseChat(gid)
  return c?.kind === 'group' ? normChat(gid) : `qq:group:${String(gid)}`
}

/** @param {unknown} chatId */
export const chatInfo = (chatId) => parseChat(chatId) || { kind: '', id: '', platform: '' }

/** @param {unknown} chatId */
export const groupKey = (chatId) => {
  const c = parseChat(chatId)
  return c?.kind === 'group' ? normChat(chatId) : String(chatId || '')
}

/** @param {unknown} id */
export const sessionKey = (id) => {
  const s = String(id ?? '')
  return s.startsWith('session-') ? s.slice(8) : s
}

/**
 * @param {object} opts
 * @param {unknown} opts.onebot
 * @param {unknown} opts.outbox
 * @param {() => import('../../types/kith-chat.d.ts').HubConfig} opts.getConfig
 * @param {{ info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void, debug: (...a: unknown[]) => void }} opts.log
 */
function channelsFromOnebot({ onebot, outbox, getConfig, log }) {
  const chans = createChannels()
  const qqFactory = /** @type {(opts: Record<string, unknown>) => Partial<import('../channels/index.js').Channel>} */ (/** @type {unknown} */ (createQqChannel))
  chans.add(qqFactory({
    getConfig,
    log,
    client: onebot || { call: async () => { throw new Error('没有 QQ 网关') }, start() {}, stop() {}, restart() {}, state: 'stopped' },
    outbox: outbox || false,
    flushEveryMs: 0,
  }))
  return chans
}

/**
 * 创建消息中枢运行时：管理并发队列、会话映射、统计与确定性清理生命周期。
 * @param {object} options
 * @param {DynamicRecord} options.dsh
 * @param {() => import('../../types/kith-chat.d.ts').HubConfig} options.getConfig
 * @param {{ info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void, debug: (...a: unknown[]) => void }} options.log
 * @param {DynamicRecord | undefined} options.channels
 * @param {unknown} options.onebot
 * @param {unknown} options.outbox
 * @param {() => unknown} options.getMind
 * @param {(chatId: string, role: string, text: string) => void} [options.onNoteSaidLog]
 */
export function createHubRuntime({ dsh, getConfig, log, channels: initialChannels, onebot, outbox, getMind }) {
  const channels = initialChannels || channelsFromOnebot({ onebot, outbox, getConfig, log })
  /** @param {string} chatId */
  const channelOf = (chatId) => /** @type {DynamicRecord | undefined} */ (/** @type {(id: string) => unknown} */ (channels.of)(chatId))
  /** @param {string} chatId @param {unknown} error */
  const definiteFailure = (chatId, error) => Boolean(/** @type {{ isDefiniteFailure?: (err: unknown) => boolean } | undefined} */ (channelOf(chatId))?.isDefiniteFailure?.(error))

  const mapFile = () => dataDir('sessions.json')
  /** @type {() => { chats: Record<string, { sessionId?: string }> }} */
  const map = () => readJson(mapFile(), () => ({ chats: {} }))
  /** @param {unknown} m @param {(path: string, data: unknown) => void} writer */
  const saveMap = (m, writer) => writer(mapFile(), m)

  /** @type {Map<string, { agent: unknown, offs: (() => void)[], chatId: string, toolsKey: string }>} */
  const mounted = new Map()
  /** @type {Set<{ agent: unknown, offs: (() => void)[], chatId: string, toolsKey: string }>} */
  const mounts = new Set()
  /** @type {Map<string, () => void>} */
  const toolDisposers = new Map()
  /** @type {Map<string, string>} */
  const sessionToChat = new Map()
  /** @type {Map<string, { provider: string, model: string }>} */
  const sessionTarget = new BoundedMap(1000)
  /** @type {Map<string, TurnStateEntry>} */
  const turnState = new Map()
  /** @type {Map<string, SystemTurnRecord>} */
  const systemTurns = new Map()
  /** @type {Set<string>} */
  const systemStarting = new Set()
  /** @type {Map<string, import('./session-recovery.js').RecoveryFailure>} */
  const systemFailures = new Map()
  /** @type {Map<string, import('./session-recovery.js').RecoveryFailure>} */
  const sessionFailures = new Map()
  /** @type {Map<string, Promise<string>>} */
  const sessionCreating = new Map()
  /** @type {Map<string, import('./group-context.js').CtxGroupRow[]>} */
  const groupBuf = new Map()
  /** @type {Map<string, number[]>} */
  const groupInterjects = new Map()
  /** @type {Map<string, number[]>} */
  const groupSaid = new Map()
  /** @type {Map<string, number[]>} */
  const groupMusts = new Map()
  /** @type {Map<string, Record<string, { mid: string, uid?: string, direct?: boolean, mention?: boolean }>>} */
  const groupRefs = new Map()
  /** @type {Map<string, number>} */
  const groupEngaged = new Map()
  /** @type {Map<string, number>} */
  const groupEngagedRun = new Map()
  /** @type {Map<string, string>} */
  const groupNames = new BoundedMap(500)
  /** @type {Map<string, string>} */
  const privateSources = new Map()
  const recentMediaFactory = /** @type {(opts: Record<string, unknown>) => ReturnType<typeof createRecentMedia>} */ (createRecentMedia)
  const recentMedia = recentMediaFactory({ log })
  /** @type {Map<string, unknown[]>} */
  const recentFiles = new Map()
  const stickerStashFactory = /** @type {(opts: Record<string, unknown>) => ReturnType<typeof createStickerStash>} */ (createStickerStash)
  const stickerStash = stickerStashFactory({ file: () => dataDir('sticker-stash.json'), log })
  const recallCache = createRecallCache()
  /** @type {Set<string>} */
  const slowNoticeSent = new Set()
  /** @type {Map<ReturnType<typeof setTimeout>, string>} */
  const slowTimers = new Map()
  /** @type {Set<() => void>} */
  const pauses = new Set()
  /** @type {Set<{ timer: ReturnType<typeof setTimeout> | undefined, reject: (err: Error) => void, result: Promise<string> | null }>} */
  const replyWaits = new Set()
  /** @type {Map<string, Promise<unknown>>} */
  const sendChain = new Map()
  /** @type {Map<string, import('./attention.js').PendingBatch>} */
  const pending = new Map()
  /** @type {Map<string, ReturnType<typeof setTimeout>>} */
  const attentionRetryTimers = new Map()
  /** @type {Map<string, { task: Promise<unknown>, wait: Promise<unknown> | null }>} */
  const handoffEncodings = new Map()
  /** @type {Map<string, Array<{ at: number, allowed: boolean, reason: string }>>} */
  const secretaryLogs = new Map()
  const secretaryStatsFile = dataDir('secretary-stats.json')
  const secretaryStats = (() => {
    const v = readJson(secretaryStatsFile, {})
    return v && typeof v === 'object' ? /** @type {Record<string, import('./attention.js').SecretaryRow>} */ (v) : {}
  })()
  /** @type {Map<string, number>} */
  const busy = new Map()
  /** @type {Set<string>} */
  const flushing = new Set()
  /** @type {Map<string, number>} */
  const running = new Map()
  /** @type {Map<string, { token: number, st?: TurnStateEntry, interrupted?: boolean }>} */
  const turnEpochs = new Map()
  /** @type {Map<string, ReturnType<typeof setTimeout>>} */
  const runningTimers = new Map()
  /** @type {Map<string, { at: number, priority: number }>} */
  const attentionQueue = new Map()
  /** @type {Map<string, number[]>} */
  const reactStamps = new Map()
  /** @type {Map<string, { at: number, list: unknown[] }>} */
  const groupMembers = new BoundedMap(500)
  /** @type {Map<string, string[]>} */
  const noticesFor = new Map()
  /** @type {Map<string, { at: number, text: string }[]>} */
  const saidElsewhere = new Map()
  /** @type {Map<string, import('./privacy-cleaning.js').PromptSources>} */
  const outputSources = new Map()
  const outputScope = new AsyncLocalStorage()
  /** @type {Map<string, Promise<unknown>>} */
  const turnSendLocks = new Map()
  /** @type {Map<string, () => void>} */
  const deliverCancels = new Map()
  /** @type {Map<string, (text: string) => void>} */
  const debugWaiters = new Map()
  /** @type {Set<string>} */
  const sentIds = new BoundedSet(500)
  const stats = { received: 0, sent: 0, voice: 0, stickers: 0, errors: 0, day: new Date().toDateString() }
  /** @type {Map<string, number>} */
  const lastPrivateAt = new BoundedMap(1000)
  /** @type {Map<string, string>} */
  const lastPoker = new BoundedMap(1000)
  /** @type {Map<string, string>} */
  const lastSpeaker = new BoundedMap(1000)
  /** @type {Map<string, number>} */
  const pokeAt = new BoundedMap(1000)
  /** @type {AsyncLocalStorage<unknown[]>} */
  const captureStore = new AsyncLocalStorage()
  /** @type {AsyncLocalStorage<string[]>} */
  const failStore = new AsyncLocalStorage()

  let disposed = false
  let selfId = ''
  let lastChatAt = 0
  let lastOwnerChatAt = 0
  let lastOwnerChatId = ''
  let lastBotToOwner = { at: 0, text: '' }

  /** @type {{ stopTyping: (key: string) => void, clearRunning: (chatId: string) => void, rememberFinished: (st: TurnStateEntry, turn: number | null | undefined) => void, flush: (chatId: string) => Promise<void>, drainAttention: () => void, closeSubsystems: () => void }} */
  const hooks = {
    stopTyping: () => {},
    clearRunning: () => {},
    rememberFinished: () => {},
    flush: async () => {},
    drainAttention: () => {},
    closeSubsystems: () => {},
  }

  /** @param {Partial<typeof hooks>} nextHooks */
  function bindHooks(nextHooks) {
    Object.assign(hooks, nextHooks)
  }

  const disposedError = () => Object.assign(new Error('Kith 插件已卸载'), { code: 'KITH_DISPOSED' })
  const assertActive = () => { if (disposed) throw disposedError() }

  /**
   * @param {string} chatId
   * @param {() => Promise<unknown>} run
   * @param {string} label
   */
  function chainSend(chatId, run, label) {
    const start = () => { try { return Promise.resolve(run()) } catch (error) { return Promise.reject(error) } }
    const prev = sendChain.get(chatId)
    // 队列空的时候直接同步开工：调用时机和没排队时完全一样，别因为多包一层 then 把时序往后挪
    const next = (prev ? prev.then(start, start) : start()).catch((err) => {
      const error = err instanceof Error ? err : new Error(String(err))
      log.warn(label, error.message)
    })
    sendChain.set(chatId, next)
    const done = () => { if (sendChain.get(chatId) === next) sendChain.delete(chatId) }
    next.then(done, done)
    return next
  }

  /** @param {number} ms @param {AbortSignal} [signal] */
  function pause(ms, signal) {
    if (disposed || signal?.aborted) return Promise.resolve()
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', done)
        pauses.delete(done)
        resolve(undefined)
      }
      const timer = setTimeout(done, ms)
      signal?.addEventListener('abort', done, { once: true })
      pauses.add(done)
    })
  }

  /**
   * 中止指定聊天正在进行的多气泡投递（主要用于私聊投递期收到用户新插话）。
   * 仅中止尚未发出的旧气泡，保留已发记录并由 deliverTurn 的 finally 正常释放锁。
   * @param {string} chatId
   * @returns {boolean} 是否命中正在进行的投递
   */
  function interruptDelivery(chatId) {
    const cancel = deliverCancels.get(chatId)
    const epoch = turnEpochs.get(chatId)
    const inPostTurnDelivery = Boolean(epoch && !running.has(chatId))
    if (!cancel && !inPostTurnDelivery && !sendChain.has(chatId)) return false
    if (epoch) epoch.interrupted = true
    if (cancel) {
      log.debug(`${chatId}：收到新插话，优雅中止尚未发出的旧气泡`)
      try { cancel() } catch {}
    }
    return true
  }

  /** @param {string} [key] */
  function clearSlowNotices(key) {
    for (const [timer, sid] of slowTimers) {
      if (key !== undefined && sid !== key) continue
      clearTimeout(timer)
      slowTimers.delete(timer)
    }
  }

  /**
   * @param {string} groupId
   * @param {string} [platform]
   */
  async function membersOf(groupId, platform = 'qq') {
    const key = `${platform}:${groupId}`
    const hit = groupMembers.get(key)
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.list
    try {
      const chatId = `${platform}:group:${groupId}`
      const chan = /** @type {{ members: (id: string) => Promise<unknown[]> }} */ (channelOf(chatId))
      const list = await chan.members(chatId)
      groupMembers.set(key, { at: Date.now(), list })
      return list
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err))
      log.debug('拉群成员失败，@ 按文字发：', error.message)
      return hit?.list || []
    }
  }

  /**
   * @param {string} gid
   * @param {string} [platform]
   */
  async function groupName(gid, platform = 'qq') {
    const chatId = parseChat(gid)?.kind === 'group' ? normChat(gid) : `${platform}:group:${gid}`
    const key = groupKey(chatId)
    const cached = groupNames.get(key)
    if (cached) return cached
    try {
      // 查群名是锦上添花：失败就退回群号，别在网关抖动时白等重试
      const chan = /** @type {{ group?: (id: string) => Promise<{ name?: string } | null> } | undefined} */ (channelOf(chatId))
      const info = await chan?.group?.(chatId)
      if (info?.name) groupNames.set(key, info.name)
    } catch {}
    return groupNames.get(key) || gid
  }

  /** @param {'received' | 'sent' | 'voice' | 'stickers' | 'errors'} k */
  function bump(k) {
    const d = new Date().toDateString()
    if (stats.day !== d) Object.assign(stats, { received: 0, sent: 0, voice: 0, stickers: 0, errors: 0, day: d })
    stats[k]++
  }

  /**
   * @param {string} chatId
   * @param {number} [token]
   */
  function release(chatId, token) {
    if (token !== undefined && turnEpochs.get(chatId)?.token !== token) return
    const state = turnEpochs.get(chatId)?.st
    if (state) {
      const key = sessionKey(map().chats[chatId]?.sessionId)
      if (turnState.get(key) === state) {
        slowNoticeSent.delete(key)
        clearSlowNotices(key)
        hooks.stopTyping(key)
      }
      hooks.rememberFinished(state, state.activeTurn)
      state.runToken = undefined
      state.activeTurn = null
      state.rewriting = false
      state.recovering = false
      state.retry = null
      state.deliveryReceipt?.(false)
      state.deliveryReceipt = null
      state.deliveryTokens = 0
    }
    turnEpochs.delete(chatId)
    const retryTimer = attentionRetryTimers.get(chatId)
    if (retryTimer) {
      clearTimeout(retryTimer)
      attentionRetryTimers.delete(chatId)
    }
    const waiter = debugWaiters.get(chatId)
    if (waiter) { debugWaiters.delete(chatId); waiter('') }
    busy.delete(chatId)
  const mindObj = /** @type {{ endTurn?: (id: string) => void } | undefined} */ (getMind())
  hooks.clearRunning(chatId)
  mindObj?.endTurn?.(chatId)
    const p = pending.get(chatId)
    if (p && p.waiting) {
      p.waiting = false
      hooks.flush(chatId).catch(() => {})
      return
    }
    hooks.drainAttention()
  }

  /**
   * @template T
   * @param {() => Promise<T>} fn
   */
  async function capture(fn) {
    /** @type {unknown[]} */
    const sent = []
    const result = await captureStore.run(sent, fn)
    return { result, sent }
  }

  /**
   * @param {string} sessionId
   * @param {unknown[]} senders
   */
  function simulateTurn(sessionId, senders) {
    turnState.set(sessionKey(sessionId), { lastTurn: -1, text: '', senders: new Set(senders.map(String)) })
  }

  /**
   * @param {string} name
   * @returns {Record<string, unknown> | null}
   */
  function optionalService(name) {
    try {
      const getFn = /** @type {((n: string) => unknown) | undefined} */ (dsh.get)
      const service = getFn ? getFn.call(dsh, name) : dsh[name]
      return /** @type {Record<string, unknown> | null} */ (service ?? null)
    } catch { return null }
  }

  /** 确定性停机清理：先停外围连接与定时/等待，再卸载会话挂载，最后清尽运行时状态。 */
  function dispose() {
    if (disposed) return
    disposed = true
    for (const p of pending.values()) if (p.timer) clearTimeout(p.timer)
    pending.clear()
    for (const done of Array.from(pauses)) done()
    for (const wait of Array.from(replyWaits)) {
      clearTimeout(wait.timer)
      try { wait.reject(disposedError()) } catch {}
    }
    replyWaits.clear()
    clearSlowNotices()
    slowNoticeSent.clear()
    for (const timer of runningTimers.values()) clearTimeout(timer)
    runningTimers.clear()
    for (const timer of attentionRetryTimers.values()) clearTimeout(timer)
    attentionRetryTimers.clear()
    hooks.closeSubsystems()
    mounted.clear()
    mounts.clear()
    toolDisposers.clear()
    sessionToChat.clear()
    sessionTarget.clear()
    for (const st of turnState.values()) st.deliveryReceipt?.(false)
    turnState.clear()
    outputSources.clear()
    systemTurns.clear()
    systemStarting.clear()
    systemFailures.clear()
    privateSources.clear()
    busy.clear()
    flushing.clear()
    sentIds.clear()
    for (const collection of [
      groupBuf, recentFiles, sendChain, turnSendLocks, deliverCancels, reactStamps, noticesFor,
      saidElsewhere, groupSaid, groupInterjects, groupMusts, groupRefs, groupEngaged,
      groupEngagedRun, groupNames, groupMembers, lastPoker, lastSpeaker, pokeAt, lastPrivateAt,
      attentionQueue, debugWaiters, handoffEncodings, sessionFailures, sessionCreating,
    ]) {
      collection.clear()
    }
    stickerStash.clear()
    recallCache.clear()
    turnEpochs.clear()
    secretaryLogs.clear()
    running.clear()
    recentMedia.dispose()
  }

  return {
    ENGAGE_MS,
    channels,
    channelOf,
    definiteFailure,
    mapFile,
    map,
    saveMap,
    mounted,
    mounts,
    toolDisposers,
    sessionToChat,
    sessionTarget,
    turnState,
    systemTurns,
    systemStarting,
    systemFailures,
    sessionFailures,
    sessionCreating,
    groupBuf,
    groupInterjects,
    groupSaid,
    groupMusts,
    groupRefs,
    groupEngaged,
    groupEngagedRun,
    groupNames,
    privateSources,
    recentMedia,
    recentFiles,
    stickerStash,
    recallCache,
    slowNoticeSent,
    slowTimers,
    pauses,
    replyWaits,
    sendChain,
    pending,
    attentionRetryTimers,
    handoffEncodings,
    secretaryLogs,
    secretaryStatsFile,
    secretaryStats,
    busy,
    flushing,
    running,
    turnEpochs,
    runningTimers,
    attentionQueue,
    reactStamps,
    groupMembers,
    noticesFor,
    saidElsewhere,
    outputSources,
    outputScope,
    turnSendLocks,
    deliverCancels,
    interruptDelivery,
    debugWaiters,
    sentIds,
    stats,
    lastPrivateAt,
    lastPoker,
    lastSpeaker,
    pokeAt,
    captureStore,
    failStore,
    bindHooks,
    isDisposed: () => disposed,
    disposedError,
    assertActive,
    chainSend,
    pause,
    clearSlowNotices,
    membersOf,
    groupName,
    bump,
    release,
    capture,
    simulateTurn,
    optionalService,
    dispose,
    getSelfId: () => selfId,
    setSelfId: (/** @type {string} */ value) => { selfId = value },
    getLastChatAt: () => lastChatAt,
    setLastChatAt: (/** @type {number} */ value) => { lastChatAt = value },
    getLastOwnerChatAt: () => lastOwnerChatAt,
    getLastOwnerChatId: () => lastOwnerChatId,
    setLastOwner: (/** @type {number} */ at, /** @type {string} */ chatId) => { lastOwnerChatAt = at; lastOwnerChatId = chatId },
    getLastBotToOwner: () => lastBotToOwner,
    setLastBotToOwner: (/** @type {{ at: number, text: string }} */ value) => { lastBotToOwner = value },
  }
}
