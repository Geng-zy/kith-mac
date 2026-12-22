// @ts-check
// 宿主安全防护（危险命令 / 审批转述）、事件监听、看门狗启动与确定性卸载收尾（从 src/host.js 拆出）。

import { parseChat, sameChat } from '../channels/index.js'
import { createApprovalRelay } from '../security/approval.js'
import { createDangerGuard, safeOwnedSession } from '../security/danger.js'
import { createNoticeRelay, normalizeWorkspace } from '../features/notice.js'
import { createNoticeComposer } from './notice-compose.js'
import { createNoticeHandlers } from './notice-handlers.js'
import { createHerVoice } from '../features/her-voice.js'
import { askModel } from '../core/llm.js'
import { flushUsage } from '../core/usage.js'
import { currentPersonaText } from '../persona/personas.js'

/** @typedef {Record<string, unknown>} DynamicRecord */

/**
 * 装配危险命令/审批护栏、会话事件订阅、看门狗及卸载清理副作用。
 * @param {object} deps
 * @param {DynamicRecord} deps.ctx
 * @param {import('../../types/kith-core.d.ts').LoggerFactory} deps.logger
 * @param {import('../../types/kith-core.d.ts').Logger} deps.log
 * @param {() => DynamicRecord} deps.getConfig
 * @param {ReturnType<typeof import('../chat/hub.js').createHub>} deps.hub
 * @param {ReturnType<typeof import('../channels/manager.js').createChannelManager>} deps.channels
 * @param {{ dispose: () => void }} deps.tasks
 * @param {{ dispose?: () => void }} [deps.qr]
 * @param {import('./builtin-features.js').BuiltinFeatures} deps.mods
 * @param {{ boot: () => Promise<unknown>, dispose: () => void } | null} [deps.extensions]
 * @param {{ refresh: () => void, dispose: () => void }} deps.bridge
 * @param {ReturnType<typeof import('./mind.js').createMind>} deps.mind
 * @param {() => string} deps.ownerCall
 * @param {(chatId: string, text: string, note?: string, opts?: DynamicRecord) => Promise<unknown>} deps.backgroundText
 * @param {() => { dispose: () => void }} deps.getBackupScheduler
 * @param {{ dispose: () => void }} [deps.disconnectAlerts]
 */
export function createSafetyAndLifecycle({
  ctx,
  logger,
  log,
  getConfig,
  hub,
  channels,
  tasks,
  qr,
  mods,
  extensions,
  bridge,
  mind,
  ownerCall,
  backgroundText,
  getBackupScheduler,
  disconnectAlerts,
}) {
  const isOwnedSession = /** @type {((id: string) => boolean) | undefined} */ (hub.isOwnedSession)
  const chatOfSession = /** @type {((id: string) => string) | undefined} */ (hub.chatOfSession)

  const dangerGuard = createDangerGuard({
    getConfig,
    log: logger.child('危险命令'),
    deliver: (/** @type {string} */ chatId, /** @type {string} */ text) => backgroundText(chatId, text, '通知'),
    chatOfSession: (/** @type {string} */ sessionId) => { try { return chatOfSession?.(sessionId) || '' } catch { return '' } },
    isOwnedSession: safeOwnedSession(typeof isOwnedSession === 'function' ? (/** @type {string} */ sessionId) => isOwnedSession(sessionId) : null),
    ownerQQ: () => String(getConfig().ownerQQ || ''),
  })

  const ownerChatId = () => {
    const mindOwnerChat = /** @type {(() => string) | undefined} */ (mind?.ownerChat)
    if (mindOwnerChat) return mindOwnerChat()
    const qqOwner = getConfig().ownerQQ
    return qqOwner ? `private:${qqOwner}` : ''
  }

  /** @param {string} chatId */
  const chatOfId = (chatId) => {
    const target = parseChat(chatId)
    if (!target) return null
    const { platform, kind, id } = target
    if (kind === 'group') return { chatId, platform, kind, groupId: id, userId: '', nickname: '' }
    return { chatId, platform, kind, userId: id, nickname: chatId === ownerChatId() ? ownerCall() : '' }
  }

  const herVoiceFactory = /** @type {(opts: DynamicRecord) => { tell: (o: DynamicRecord) => Promise<unknown> }} */ (createHerVoice)
  const askNotice = /** @type {(dsh: unknown, opts: DynamicRecord) => Promise<string>} */ (askModel)
  const herVoice = herVoiceFactory({
    ownerChatId,
    busy: (/** @type {string} */ chatId) => Boolean(/** @type {((id: string) => boolean) | undefined} */ (hub.turnRunning)?.(chatId)),
    pushNote: (/** @type {string} */ note, /** @type {string} */ chatId) => /** @type {(c: unknown, m: unknown[], s: string, o: DynamicRecord) => unknown} */ (hub.pushToSession)(chatOfId(chatId), [{ type: 'text', text: note }], '', { internal: true }),
    ask: (/** @type {{ system: string, text: string }} */ { system, text }) => askNotice(ctx, { system, text, maxTokens: 400, reasoningEffort: 'low', temperature: 0.8, cfg: getConfig(), module: 'notice' }),
    persona: (/** @type {string} */ chatId) => {
      const owner = sameChat(chatId, ownerChatId())
      const selfPrompt = /** @type {((o: { publicOnly: boolean }) => string) | undefined} */ (mind?.selfPrompt)
      const personaCfg = /** @type {{ current?: unknown } | undefined} */ (getConfig().persona)
      return selfPrompt?.({ publicOnly: !owner }) || (owner ? currentPersonaText(personaCfg?.current) : '你是大肥鱼。')
    },
    context: (/** @type {string} */ chatId) => {
      try {
        const ctxFor = /** @type {((o: { chat: unknown }) => string) | undefined} */ (mind?.contextFor)
        return ctxFor?.({ chat: chatOfId(chatId) }) || ''
      } catch { return '' }
    },
    send: (/** @type {string} */ chatId, /** @type {string} */ text) => backgroundText(chatId, text, '后台消息'),
    log,
  })

  const approvalRelay = createApprovalRelay({
    getConfig,
    deliver: (/** @type {string} */ chatId, /** @type {string} */ text) => backgroundText(chatId, text, '审批通知'),
    speak: (/** @type {DynamicRecord} */ o) => herVoice.tell({ ...o, via: 'direct' }),
    chatOfSession: (/** @type {string} */ id) => chatOfSession?.(id) || '',
    log,
  })

  const effectFn = /** @type {(fn: () => unknown, desc: string) => void} */ (ctx.effect)
  const onFn = /** @type {(ev: string, fn: (...args: unknown[]) => unknown) => (() => void) | undefined} */ (ctx.on)

  effectFn(() => {
    /** @type {(() => void) | undefined} */
    let off
    try { off = onFn.call(ctx, 'approval/request', (request, next) => approvalRelay.onRequest(/** @type {Parameters<typeof approvalRelay.onRequest>[0]} */ (request), /** @type {Parameters<typeof approvalRelay.onRequest>[1]} */ (next))) } catch (err) { log.debug('挂审批应答失败：', err instanceof Error ? err.message : String(err)) }
    return () => { try { if (typeof off === 'function') off() } catch {} }
  }, 'kith: QQ 审批')

  effectFn(() => {
    /** @type {(() => void) | undefined} */
    let off
    try { off = onFn.call(ctx, 'tools/pre-execute', (exec, next) => dangerGuard.preExecute(/** @type {Parameters<typeof dangerGuard.preExecute>[0]} */ (exec), /** @type {Parameters<typeof dangerGuard.preExecute>[1]} */ (next))) } catch (err) { log.debug('挂危险命令确认失败：', err instanceof Error ? err.message : String(err)) }
    return () => { try { if (typeof off === 'function') off() } catch {} }
  }, 'kith: 危险命令确认')

  let unloaded = false
  const booted = mods.boot().then(() => (unloaded ? undefined : extensions?.boot?.().catch((err) => {
    log.warn('扩展引擎启动失败：', err instanceof Error ? err.message : String(err))
  })))

  booted.then(() => {
    if (unloaded) return
    bridge.refresh()
    if (getConfig().debug) {
      const ensureDebug = /** @type {() => Promise<unknown>} */ (hub.ensureDebugSession)
      ensureDebug().catch((err) => log.warn('建调试会话失败：', err instanceof Error ? err.message : String(err)))
    }
  })

  const { workspaceList, workspaceOfSession, noticeCompose } = createNoticeComposer({ ctx, herVoice, hub })
  const noticeRelay = createNoticeRelay({ getConfig, workspaceOf: workspaceOfSession, compose: noticeCompose, log })
  const { notifyApproval, noticeQuestion } = createNoticeHandlers({ getConfig, log, hub, approvalRelay, noticeRelay })

  effectFn(() => {
    const off = onFn.call(ctx, 'session/event', (session, rawEvent) => {
      const event = /** @type {{ type?: string, data?: { id?: unknown } } | undefined} */ (rawEvent)
      try {
        /** @type {(s: unknown, e: unknown) => void} */ (hub.onSessionEvent)(session, event)
      } catch (err) {
        log.warn('会话事件处理出错：', err instanceof Error ? err.message : String(err))
      }
      if (event?.type === 'approval/asked') notifyApproval(/** @type {import('./notice-handlers.js').NoticeSession | null | undefined} */ (session), event)
      if (event?.type === 'approval/decided') { try { noticeRelay.cancel(String(event.data?.id || '')) } catch {} }
      if (event && (event.type === 'tool/call' || event.type === 'tool/result')) noticeQuestion(/** @type {import('./notice-handlers.js').NoticeSession | null | undefined} */ (session), event)
    })
    return () => { try { if (typeof off === 'function') off() } catch {} }
  }, 'kith: 盯会话')

  const listChannels = /** @type {() => { platform: string, watch?: () => void, state?: () => string, start: () => unknown, dispose?: () => void, stop: () => void }[]} */ (channels.list)
  async function watchdog() {
    if (unloaded) return
    for (const ch of listChannels()) {
      try {
        if (typeof ch.watch === 'function') ch.watch()
        else if (typeof ch.state !== 'function' || ch.state() === 'stopped') await Promise.resolve(ch.start())
      } catch (err) {
        log.warn(`平台 ${ch.platform} 看门狗失败：`, err instanceof Error ? err.message : String(err))
      }
    }
  }
  /** @param {() => Promise<unknown>} fn @param {string} label */
  const safe = (fn, label) => () => { Promise.resolve().then(fn).catch((err) => log.warn(`${label}出错：`, err instanceof Error ? err.message : String(err))) }
  const intervalFn = /** @type {(fn: () => void, ms: number) => unknown} */ (ctx.interval)
  effectFn(() => intervalFn.call(ctx, safe(watchdog, '看门狗'), 30_000), 'kith: 看门狗')
  const firstWatch = setTimeout(safe(watchdog, '看门狗'), 3000)
  firstWatch.unref?.()

  effectFn(() => () => {
    unloaded = true
    clearTimeout(firstWatch)
    getBackupScheduler()?.dispose()
    disconnectAlerts?.dispose()
    dangerGuard?.dispose()
    approvalRelay?.dispose()
    noticeRelay.dispose()
    for (const ch of listChannels()) {
      try {
        if (ch.dispose) ch.dispose()
        else ch.stop()
      } catch (err) {
        log.warn(`关闭平台 ${ch.platform} 失败：`, err instanceof Error ? err.message : String(err))
      }
    }
    tasks.dispose()
    try { qr?.dispose?.() } catch {}
    const disposeHub = /** @type {() => void} */ (hub.dispose)
    disposeHub()
    try {
      const closeMind = /** @type {(() => unknown) | undefined} */ (mind?.close)
      if (closeMind) Promise.resolve(closeMind()).catch((err) => log.debug('心智关闭出错：', err instanceof Error ? err.message : String(err)))
    } catch {}
    try { flushUsage() } catch {}
    bridge.dispose()
    extensions?.dispose?.()
    mods.dispose()
  }, 'kith: 收尾')

  return {
    dangerGuard,
    approvalRelay,
    herVoice,
    booted,
    workspaceList,
    normalizeWorkspace,
    isUnloaded: () => unloaded,
    startWatchdog: () => setTimeout(safe(watchdog, '看门狗'), 100),
  }
}
