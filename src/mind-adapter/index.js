import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createEmbedder } from './local-embedding.js'
// 心智核心和 Kith 之间的对接层。
// 这里把渠道消息变成感知记录，把发出去的消息段变成她说过的话，
// 会话用量 → 要不要换新会话，人格卡 → 心智里的版本，每天一份快照；
// 记忆：每轮回复前想起相关的事、聊天停下来记成经历、夜里睡觉整理、她自己用的记忆工具。

import { join } from 'node:path'
import { homedir } from 'node:os'
import { createMind } from '../mind/index.js'
import { paramOf } from '../mind/index.js'
import { createEmbedClient, createRerankClient } from '../mind/index.js'
import { parseJson } from '../mind/index.js'
import { keywords } from '../core/keywords.js'
import { dayKey, dayStartEpoch, parsePeriod, shortTime } from '../core/clock.js'
import { createLocalModel } from './local-runner.js'
import { defineTool, str, int } from '../tools/tools.js'
import {
  LEGACY_PLATFORM, normChat as windowOf, normPerson as personOf,
  parseChat, parsePerson, privateChatOf, refOfChat,
} from '../channels/ids.js'

export { personIn, deliveryChat } from './identity.js'

import { shortId } from '../mind/index.js'
import { isSilence } from '../chat/reply.js'
import { checkAllowed, isOwner } from '../chat/access.js'
import { isFoodTopic } from '../chat/reply-style.js'
import { migrateLegacy, LEGACY_TAG } from './migrate.js'
import { deliveryChat, personIn } from './identity.js'
import { createEffort, withAskTimeout } from './calls.js'
import { acceptsFood, naturalFoodOffer } from './feeding.js'
import { inspectionTools } from './inspection.js'
import { createPermission } from './permission.js'
import { createOutreach } from './outreach.js'
import { createMindModuleApi } from './module-api.js'
import { createMindTools } from './tools.js'
import { createInner } from './inner.js'
import { createEncoding } from './encoding.js'
import { createReminders } from './reminders.js'
import { createReminderTools } from './reminder-tools.js'
import { createCrossIdentity } from './cross-identity.js'
import { createBody } from './body.js'
import { createLifecycle } from './lifecycle.js'
import { createFeel } from './feel.js'
import { createPrivacy } from './privacy.js'
import { createSelf } from './self.js'
import { createTurnPolicy } from './turn-policy.js'
import { createEmbedding } from './embedding.js'
import { createPerception } from './perception.js'
import { createPeople } from './people.js'
import { createTurnFlow } from './turn-flow.js'
import { createRestore } from './restore.js'
import { createTurnContext } from './turn-context.js'
import { createSnapshot } from './snapshot.js'
import { createContextAssembly } from './context.js'
import { registerOffers } from './offers.js'
import { createSocial } from './social.js'
import { createSocialPreferences } from './social-preferences.js'
import { looksLikeRule, localModelPaths, EFFORT, segmentsText } from './context-text.js'

export { looksLikeRule, LOCAL_DEFAULT, localModelPaths, EFFORT, segmentsText } from './context-text.js'
export { windowOf, personOf }

/**
 * @typedef {{
 *   enabled?: boolean,
 *   dryRun?: boolean,
 *   debug?: boolean,
 *   freedom?: boolean,
 *   ownerQQ?: string,
 *   ownerName?: string,
 *   mind?: { embedBackend?: string, [key: string]: unknown },
 *   chat?: { compaction?: { triggerRatio?: unknown, keepRatio?: unknown }, [key: string]: unknown },
 *   [key: string]: unknown,
 * }} AdapterConfig
 * @param {{
 *   dir: string,                 // 心智数据目录
 *   getConfig: () => AdapterConfig | undefined,
 *   ownerRef?: () => string,     // 配置的管理员账号，允许带渠道。省略时从旧配置取 QQ 账号
 *   log?: import('../../types/kith-mind.d.ts').MindLog,
 *   now?: () => number,
 *   trashDir?: string,           // 旧快照移去哪（默认 ~/.Trash，不直接删）
 *   persona?: () => ({ name?: string, body: string } | null),   // 当前面板里的人格卡
 *   legacyDir?: string,          // Kith 旧数据目录：第一次启动从这里迁移；恢复备份后从这里找恢复前的库
 *   ask?: (o: { system: string, text: string, maxTokens: number, reasoningEffort?: string, scene: string, model?: { provider: string, model: string } }) => Promise<string | { text: string, tokens?: number }>,   // 调模型
 *   embedKey?: () => string,     // 向量接口密钥
 *   fetch?: typeof fetch,
 *   random?: () => number,
 *   onWakeReplay?: (list: Array<{ chatId: string, event?: unknown, owner: boolean, at: number }>) => Promise<unknown>,  // 醒来后把睡着时的消息重新交给聊天中枢
 *   reachOut?: (o: { chatId: string, userId: string, note: string }) => Promise<boolean | { tokens?: number, delivered?: boolean } | void>,   // 让她在某个私聊里主动说话（交给聊天中枢，由她自己组织语言）
 *   reachSocial?: (o: { chatId: string, kind: 'private' | 'group', userId: string, groupId: string, nickname: string, note: string }) => Promise<boolean | { tokens?: number, delivered?: boolean } | void>, // 让她在熟人私聊或熟人群冷场时主动破冰分享
 *   deliverReminder?: (o: { chatId: string, text: string, isCurrent: () => boolean }) => Promise<boolean>, // 确认发出才返回 true
 *   heavyBusy?: () => boolean,   // 本机正在跑吃内存的活（比如翻唱）：本地小模型先让路
 *   foregroundBusy?: () => boolean,
 *   localModel?: {
 *     chat: (messages: Array<{ role: string, content: string }>, o?: { maxTokens?: number, temperature?: number, timeoutMs?: number }) => Promise<string | null>,
 *     status: () => { configured?: boolean, [key: string]: unknown },
 *     idleCheck: () => void,
 *     stop: () => void,
 *     [key: string]: unknown,
 *   },            // 测试用：替换本地小模型
 *   localEmbedding?: ReturnType<typeof createEmbedder>,
 *   groupName?: (groupId: string, platform?: string) => string,   // 群名（拿不到就用群号）
 *   notifyOwner?: (text: string) => Promise<void>,   // 给管理员发一条系统通知（她改了自己之后）
 *   onSelfChange?: (c: { what: string, after: string, by: string }) => void,   // 她改了人格卡 / 名字：面板里的人格卡文件跟着改
 *   memoryDb?: boolean,
 * }} opts
 */
export function createMindAdapter(opts) {
  const log = opts.log || { debug() {}, info() {}, warn() {}, error() {} }
  const now = opts.now || (() => Date.now())
  const ownerOf = () => personOf(opts.ownerRef?.() ?? opts.getConfig()?.ownerQQ)
  const ownerChat = () => deliveryChat(privateChatOf(ownerOf()))
  /** @param {string} chatId */
  const isOwnerChat = (chatId) => parseChat(chatId)?.kind === 'private' && refOfChat(chatId) === ownerOf()
  // 调试模式（面板开关）：她照常想、照常回，但不往心智里写任何东西——试人格不污染她
  const debug = () => opts.getConfig()?.debug === true
  // 心智模型调用必须有超时（实现在 calls.js）
  const askWithTimeout = withAskTimeout(opts.ask)

  const mind = createMind({
    dir: opts.dir, ownerId: ownerOf(), publicName: '大肥鱼', now, log, memoryDb: opts.memoryDb, random: opts.random,
    ownerName: () => String(opts.getConfig()?.ownerName || ''),
    model: askWithTimeout ? (request) => askWithTimeout({ ...request, reasoningEffort: request.reasoningEffort || effortFor(request.scene) }) : undefined,
  })
  const trashDir = opts.trashDir || join(homedir(), '.Trash')
  const mem = mind.memory

  const localEmbedding = opts.localEmbedding || createEmbedder(fileURLToPath(new URL('../../models/', import.meta.url)))
  const embedding = createEmbedding({ mind, opts, localEmbedding, createEmbedClient, createRerankClient, paramOf, createHash, log })
  embedding.connect(mem)
  const { embeddingStatus, resetCooldown: resetEmbedCooldown } = embedding

  // 本地小模型（内心活动用）：路径来自心智设置；留空就用 Kith 的安装位置 ~/Kith/mind（和翻唱的 ~/Kith/rvc 一样）
  const local = opts.localModel || createLocalModel({
    python: () => localModelPaths(mind.setting).python,
    modelDir: () => localModelPaths(mind.setting).model,
    idleMinutes: () => mind.setting('models.localIdleMinutes'),
    log,
  })
  mind.inner.connect({
    local: { chat: (messages, o) => (opts.heavyBusy?.() ? Promise.resolve(null) : local.chat(messages, o)) },
  })

  function syncOwner() {
    const id = ownerOf()
    if (id !== mind.identity().ownerId) mind.setOwner(id)
  }

  /** 这个人设成了「以后不记」：他的话不进感知记录，和他私聊时她说的也不记。
   * @param {unknown} person
   */
  const notRemembered = (person) => Boolean(person) && mind.person(person)?.noMemory === true
  const social = createSocial({ mind, mem, opts, now, windowOf, refOfChat, dayKey, shortTime, LEGACY_TAG, log })
  const { elsewhere, importLegacySocial } = social
  const turnPolicy = createTurnPolicy({ mind, now, debug, isOwnerChat, ownerOf, notRemembered, parseChat, personIn, refOfChat, windowOf, getConfig: opts.getConfig })
  const { canSeedHistory, recentUserMessages, shouldRotate, attention, effects } = turnPolicy


  /** 收到的一条渠道消息（已经过白名单）。
   * @type {ReturnType<typeof createOutreach> | null}
   */
  let outreachRef = null
  const perception = createPerception({
    mind, log, now, debug, syncOwner,
    noteChatActivity: (info) => noteChatActivity(info),
    notRemembered, parseChat, personIn, refOfChat, windowOf, isOwnerChat, segmentsText, acceptsFood,
    getOutreach: () => outreachRef,
    resolveOwnerAbsence: (at) => resolveOwnerAbsence(at),
    checkOutreach: (at, live) => checkOutreach(at, live),
    checkApproval: (msg) => checkApproval(msg),
    latestFoodOffer: (window, giver) => latestFoodOffer(window, giver),
    fedSince: (offer) => fedSince(offer),
    feed: (food, giver, chatId) => feed(food, giver, chatId),
  })
  const { perceive, noteAddressed, said } = perception

  /** @type {Map<string, string[]>} */
  const speakersOf = new Map() // chatId → 这一轮说话的人
  const socialPrefs = createSocialPreferences({
    mind, mem, isOwnerChat, shortId, speakersOf, windowOf, personIn, effects, debug,
    now, getConfig: opts.getConfig, ownerOf, deliveryChat, privateChatOf, parseChat, checkAllowed, isOwner, groupName: opts.groupName,
  })
  const { relationContext, dislikes, ignoreChance, groupInterest, reactWish, interjectCap, wakeWords, pickSocialTarget } = socialPrefs
  const contextAssembly = createContextAssembly({
    mind, mem, windowOf, keywords, dayKey, shortTime, personIn, shortId, speakersOf, isOwnerChat, debug,
    isFoodTopic: (/** @type {unknown} */ text) => isFoodTopic(String(text || '')), elsewhere, getTurnContext: () => turnContext, getInner: () => inner,
    getRelationContext: () => relationContext, getPendingShares: () => pendingShares, getConfig: opts.getConfig, now,
  })
  const { carryOver, contextFor } = contextAssembly


  // ---------- 记忆：每轮回复前想起相关的事 ----------
  /** @type {ReturnType<typeof createTurnContext> | null} */
  let turnContext = null
  /** @param {Parameters<ReturnType<typeof createTurnContext>['beforeTurn']>} args */
  function beforeTurn(...args) { return /** @type {ReturnType<typeof createTurnContext>} */ (turnContext).beforeTurn(...args) }

  const { effortFor, chatEffort } = createEffort({ mind, EFFORT })

  /** @param {string} chatId */
  function endTurn(chatId) { return /** @type {ReturnType<typeof createTurnContext>} */ (turnContext).endTurn(chatId) }
  function invalidateMemory() { return /** @type {ReturnType<typeof createTurnContext>} */ (turnContext).invalidateMemory() }

  const privacy = createPrivacy({ mem, log, isOwnerChat, ownerOf, windowOf, privateChatOf, parseJson })
  const { checkOutgoingPrivacy } = privacy

  // ---------- 记忆：她自己用的工具 ----------
  const mindTools = createMindTools({
    mind, mem, inspectionTools, defineTool, str, int, windowOf, parseChat, personIn, refOfChat,
    speakersOf, isOwnerChat, ownerOf, syncOwner, parsePeriod, now, dayKey, shortTime, shortId,
    debug, looksLikeRule, free: () => free(),
    requestPermission: (key, what, why) => requestPermission(key, what, why),
    changeSelf: (args, by) => changeSelf(args, by),
  })
  /** @param {Parameters<ReturnType<typeof createMindTools>['tools']>[0]} [args] */
  const tools = (args) => mindTools.tools(args)

  // ---------- 给模块用的接口 ----------
  /**
   * 模块只能做两件事：把她做过、看过的事添进她的经历；查她记得的事。
   * 不能替她做决定、不能改人格、不能自己另存一份记忆。
   * @type {ReturnType<typeof createMindModuleApi> | null}
   */
  let moduleApiFactory = null
  /** @param {string} moduleId @param {string} [source] */
  function moduleApi(moduleId, source) { return /** @type {ReturnType<typeof createMindModuleApi>} */ (moduleApiFactory)(moduleId, source) }

  // ---------- 内心活动：想、做、发呆 ----------
  const inner = createInner({
    mind, opts, now, log, isClosed: () => closed, debug, local,
    checkOutreach: () => checkOutreach(),
  })
  const { noteChatActivity, canThink, innerTick, runAction, reserveActionModel, actionBudget } = inner

  const crossIdentity = createCrossIdentity({ mind, mem, now, parsePerson, privateChatOf })

  turnContext = createTurnContext({
    mind, windowOf, parseChat, personIn, noteChatActivity, syncOwner, speakersOf, debug, isClosed: () => closed,
    isOwnerChat, chatEffort, takeHandoverContext: (a) => crossIdentity.takeHandoverContext(a),
  })


  // ---------- 忘掉一个人（面板「关系」页） ----------
  const people = createPeople({ mind, mem, syncOwner, personOf, privateChatOf, clearWorking: () => turnContext?.clearWorking() })
  const { forgetPerson, restorePerson } = people

  // ---------- 想给管理员看的东西 / 主动联系 ----------
  const outreach = createOutreach({
    mind, opts, ownerOf, ownerChat, parseChat, now, debug, isClosed: () => closed, pickSocialTarget,
  })
  const { pendingShares, canReachOwner, reachOwner, checkOutreach, canReachSocial, reachSocial } = outreach
  outreachRef = outreach
  registerOffers({ mind, now, canReachOwner, actionBudget, reachOwner, canReachSocial, reachSocial, handleBodyEvent: (ev) => handleBodyEvent(ev) })

  // ---------- 申请权限 ----------
  const permission = createPermission({
    mind, ownerOf, ownerChat, isOwnerChat, personIn, parseChat, now,
    reachOwner: (reason, arg) => reachOwner(reason, arg), getConfig: () => opts.getConfig(), isClosed: () => closed,
  })
  const { free, granted, requestPermission, checkApproval, decide, revoke } = permission
  moduleApiFactory = createMindModuleApi({
    mind, mem, outreach, local, opts, now, debug, ownerOf, ownerChat, parseChat, windowOf, personOf,
    refOfChat, notRemembered, canThink: () => canThink(), actionBudget: (tokens) => actionBudget(tokens),
    runAction: (id, scheduled) => runAction(id, /** @type {Parameters<typeof runAction>[1]} */ (scheduled)),
    granted: (key) => granted(key), canReachOwner,
    reachOwner: (reason, arg) => reachOwner(reason, arg),
  })

  // ---------- 记忆：聊天停下来就记；夜里睡觉整理 ----------
  /** @param {string} window */
  const canEncodeWindow = (window) => {
    const p = parseChat(window)
    if (!p || p.kind !== 'group') return true
    const g = /** @type {{ memoryExtract?: boolean, overrides?: Record<string, { memoryExtract?: boolean }> } | undefined} */ (opts.getConfig()?.group)
    if (!g) return true
    const over = g.overrides?.[p.id] || g.overrides?.[window]
    if (typeof over?.memoryExtract === 'boolean') return over.memoryExtract
    return g.memoryExtract === undefined ? true : g.memoryExtract === true
  }
  const encoding = createEncoding({ mem, log, opts, windowOf, isClosed: () => closed, debug, canEncodeWindow })
  const { encodeTick, encodeChat } = encoding

  const body = createBody({
    mind, mem, opts, local, log, now, isClosed: () => closed, windowOf, deliveryChat, parseChat,
    checkPromises: () => checkPromises(),
    dailySnapshot: () => dailySnapshot(), missOwner: () => missOwner(),
  })
  const { bodyTick, handleBodyEvent, noteMissed } = body
  /** @type {ReturnType<typeof createTurnFlow> | null} */
  let turnFlow = null
  turnFlow = createTurnFlow({ mind, log, now, debug, syncOwner, noteChatActivity, notRemembered, personIn, personOf, windowOf, handleBodyEvent, noteMissed })


  const reminders = createReminders({
    mind, mem, opts, log, now, isClosed: () => closed, debug, ownerChat, isOwnerChat,
    notRemembered, refOfChat, checkAllowed, shortTime, isSilence, windowOf, deliveryChat,
    parseChat, handleBodyEvent: (ev) => handleBodyEvent(ev),
  })
  const { checkPromises } = reminders
  const reminderToolsKit = createReminderTools({
    mind, mem, opts, now, isClosed: () => closed, debug, ownerOf, isOwnerChat,
    notRemembered, refOfChat, checkAllowed, windowOf, parseChat, shortTime,
  })
  /** @param {Parameters<ReturnType<typeof createReminderTools>['tools']>[0]} [args] */
  const reminderTools = (args) => reminderToolsKit.tools(args)

  /**
   * 这条消息她回不回（按人，不按地方）：
   * - 睡着时：能叫醒她的人（默认只有管理员）在私聊里找她、或在群里 @ / 叫名字 / 引用她，就醒；别人的等她醒了再看；
   * - 醒着但很累很困：不插话；群里明确 @ 或引用她的消息仍交给她判断怎么回。
   * @param {{ chatId: string, kind: string, userId: string, direct: boolean, explicitlyAddressed?: boolean, event?: unknown }} m
   * @returns {{ reply: boolean, woke?: boolean, reason?: string }}
   */
  function gate(m) { return /** @type {ReturnType<typeof createTurnFlow>} */ (turnFlow).gate(m) }
  /** @param {string} chatId @param {string} userId */
  function mustReplyOwner(chatId, userId) { return /** @type {ReturnType<typeof createTurnFlow>} */ (turnFlow).mustReplyOwner(chatId, userId) }
  function wakeUp(byQQ = '') { return /** @type {ReturnType<typeof createTurnFlow>} */ (turnFlow).wakeUp(byQQ) }
  /** @param {string} chatId @param {string[]} [senders] */
  function noteTurn(chatId, senders = []) { return /** @type {ReturnType<typeof createTurnFlow>} */ (turnFlow).noteTurn(chatId, senders) }

  /**
   * 有人喂她（/投喂、面板按钮、或者她自己判断出对方在给她吃的）。都是虚拟的，不涉及付款。
   * 管理员喂的更开心；记成一件经历，记得是谁、给了什么。
   */
  const feelings = createFeel({
    mind, mem, now, debug, syncOwner, windowOf, parseChat, personIn, notRemembered,
    refOfChat, isOwnerChat, shortId, naturalFoodOffer, parsePerson, LEGACY_PLATFORM,
  })
  const { feed, feel, rules, confirmReplyFeed, latestFoodOffer, fedSince } = feelings

  const { replayDeletionsAfterRestore } = createRestore({ opts, mind, mem, log })

  const selfKit = createSelf({
    mind, mem, opts, log, ownerOf, outreach, now,
    askWithModel: /** @type {Parameters<typeof createSelf>[0]['askWithModel']} */ (askWithTimeout || null),
    effortFor,
  })
  const { changeSelf, inferTraits, resolveOwnerAbsence, missOwner, syncPersona } = selfKit

  const { dailySnapshot, backupFiles } = createSnapshot({ opts, mind, log, trashDir })

  let closed = false
  const lifecycle = createLifecycle({
    opts, log, mind, local, localEmbedding, migrateLegacy, replayDeletionsAfterRestore,
    outreach, resolveOwnerAbsence, syncPersona, importLegacySocial, inferTraits, dailySnapshot,
    encodeTick, bodyTick, innerTick, inner, drain: encoding.drain, isClosed: () => closed, setClosed: () => { closed = true },
  })
  const { start, close } = lifecycle

  /** 全新开养：终止在途后台动作、建兜底快照、清空数据库运行态与适配层内存缓存，保留人格卡与设置。
   * @param {{ preservePersona?: boolean, preserveSettings?: boolean }} [arg]
   */
  function resetMemory({ preservePersona = true, preserveSettings = true } = {}) {
    inner.abort()
    const result = mind.resetMemory({ preservePersona, preserveSettings, trashDir })
    turnContext?.clearWorking()
    speakersOf.clear()
    body.clearRuntime()
    outreach.clearRuntime()
    inner.clearRuntime()
    feelings.clearRuntime()
    resetEmbedCooldown()
    return result
  }

  /** 统计本地自然日内已写入的视觉记忆条数（按她自己的时区 00:00 日界线）。 */
  function visualCountToday() {
    try {
      const tz = mind.identity().timezone
      const start = dayStartEpoch(now(), tz, '00:00')
      return mind.visual.countSince(start)
    } catch {
      return 0
    }
  }

  /**
   * 写入一条视觉记忆（严格按 window 隔离，过滤不记人对象和调试模式）。
   * @param {{ chatId?: string, window?: string, userId?: string, who?: string, mediaKind: string, summary: string, tags?: string[], messageId?: string, perceptionId?: number | null, at?: number }} arg
   */
  function recordVisual(arg) {
    if (debug() || !arg) return null
    try {
      const win = windowOf(arg.window || arg.chatId || '')
      if (!win) return null
      const summary = String(arg.summary || '').trim()
      if (!summary) return null
      const parsedWin = parseChat(win)
      const rawActor = arg.who || arg.userId || ''
      const whoRaw = rawActor
        ? mind.canon(parsedWin ? personIn(win, String(rawActor)) : personOf(rawActor))
        : ''
      if (whoRaw && notRemembered(whoRaw)) return null
      if (parsedWin?.kind === 'private' && notRemembered(refOfChat(win))) return null
      const cleanMid = arg.messageId && String(arg.messageId) !== '0' ? String(arg.messageId) : ''
      const perceptionId = arg.perceptionId !== undefined
        ? arg.perceptionId
        : (cleanMid ? mind.perceptionIdFor(win, cleanMid) : null)
      return mind.visual.add({
        perceptionId,
        window: win,
        who: whoRaw || undefined,
        mediaKind: String(arg.mediaKind || 'image').trim() || 'image',
        summary,
        tags: Array.isArray(arg.tags) ? arg.tags : [],
        at: arg.at ?? now(),
      })
    } catch (error) {
      log.debug('写入视觉记忆失败：', error instanceof Error ? error.message : String(error))
      return null
    }
  }

  return { mind, perceive, noteAddressed, recentUserMessages, said, shouldRotate, carryOver, canSeedHistory, encodeChat, contextFor, beforeTurn, endTurn, invalidateMemory, checkOutgoingPrivacy, tools, moduleApi, encodeTick, bodyTick, innerTick, attention, runAction, reserveActionModel, reachOwner, canReachSocial, reachSocial, requestPermission, decide, revoke, granted, checkApproval, local, gate, mustReplyOwner, wakeUp, noteTurn, feed, feel, confirmReplyFeed, rules, effects, embeddingStatus, resetEmbedCooldown, replayDeletionsAfterRestore, syncPersona, dailySnapshot, backupFiles, resetMemory, start, close, visualCountToday, recordVisual,
    /** @param {Parameters<typeof mind.selfPrompt>[0]} [options] */
    selfPrompt: (options) => mind.selfPrompt(options),
    /** @param {string} chatId */
    protectedText: (chatId) => mem.protectedText(privateChatOf(ownerOf()), windowOf(chatId)),
    /** @param {string} chatId */
    sharedText: (chatId) => mem.sharedText(windowOf(chatId)),
    /** @param {string} chatId */
    shareIdsForChat: (chatId) => mem.sharesIn(windowOf(chatId)).map(({ id }) => id),
    /** @param {string[]} ids @param {string} chatId */
    canReadShares: (ids, chatId) => ids.every((id) => mem.visibleIn(mem.row(id), windowOf(chatId))),
    /** @param {string} chatId */
    isPrivateHistoryWindow: (chatId) => { syncOwner(); return mind.isPrivateHistoryWindow(windowOf(chatId)) },
    audienceRevision: () => { syncOwner(); return mem.audienceRevision() },
    /** @param {string} chatId */
    restrictedShareText: (chatId) => mem.restrictedShareText(windowOf(chatId)),
    /** 她现在怎么叫管理员（她自己改过就用她的，没改过用管理员设定的）。 */
    ownerCall: () => mind.self.ownerCall(), ownerChat, checkPromises, reminderTools, crossIdentity, changeSelf, inferTraits, dislikes, ignoreChance, groupInterest, reactWish, forgetPerson, restorePerson, interjectCap, wakeWords, missOwner, importLegacySocial }
}
