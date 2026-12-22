// @ts-check
// 平台连接管理器装配、入站事件串行分发与宿主模型列表缓存（从 src/host.js 拆出）。

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createChannelManager } from '../channels/manager.js'
import { createPlatformChannels, getPlatformMeta } from '../channels/registry.js'
import { scopeQrForModule } from '../core/qr.js'
import { modelReasoning, modelVision } from '../core/llm.js'
import { createDisconnectAlerts } from './disconnect-alert.js'

/** @typedef {Record<string, unknown>} DynamicRecord */
/** @typedef {ReturnType<typeof import('../chat/hub.js').createHub>} HostHub */
/** @typedef {import('./builtin-features.js').BuiltinFeatures} HostMods */

/**
 * 创建并接线多平台渠道管理器、兼容 onebot 表面与模型能力缓存。
 * @param {object} deps
 * @param {import('../core/llm.js').DshLlmCtx & DynamicRecord} deps.ctx
 * @param {() => import('../../types/kith-core.d.ts').ConfigObject & DynamicRecord} deps.getConfig
 * @param {import('../../types/kith-core.d.ts').LoggerFactory} deps.logger
 * @param {import('../../types/kith-core.d.ts').Logger} deps.log
 * @param {() => HostHub | null} deps.getHub
 * @param {() => HostMods | null} deps.getMods
 * @param {() => { emit: (ev: string, ...args: unknown[]) => void } | null} [deps.getExtensions]
 * @param {() => { handleReply: (chatId: string, userId: string, text: string) => boolean } | null} deps.getDangerGuard
 * @param {() => { handleReply: (chatId: string, userId: string, text: string) => boolean } | null} deps.getApprovalRelay
 * @param {unknown} [deps.qr]
 * @param {(...parts: string[]) => string} [deps.dataDir]
 * @param {() => string} [deps.getFfmpegPath]
 */
export function createHostChannels({
  ctx,
  getConfig,
  logger,
  log,
  getHub,
  getMods,
  getExtensions,
  getDangerGuard,
  getApprovalRelay,
  qr,
  dataDir,
  getFfmpegPath,
}) {
  /** @type {Map<string, (req: DynamicRecord) => Promise<{ status: number, contentType?: string, body: unknown }>>} */
  const webhookHandlers = new Map()
  const channels = createChannelManager({ log: logger.child('platforms'), getMeta: getPlatformMeta })
  const disconnectAlerts = createDisconnectAlerts({
    getConfig,
    channels,
    log: logger.child('断线告警'),
  })
  for (const channel of createPlatformChannels({
    getConfig,
    log: logger,
    canReplayDelivery: (item) => getHub()?.canReplayDelivery?.(/** @type {Parameters<HostHub['canReplayDelivery']>[0]} */ (item)) === true,
    dataDir: (platform, ...parts) => {
      if (typeof dataDir !== 'function') return join(...parts)
      const root = dataDir('platforms', String(platform || ''))
      mkdirSync(root, { recursive: true })
      return join(root, ...parts)
    },
    qrFor: (platform) => (qr ? scopeQrForModule(/** @type {Parameters<typeof scopeQrForModule>[0]} */ (qr), String(platform || '')) : undefined),
    getFfmpegPath: typeof getFfmpegPath === 'function' ? getFfmpegPath : () => '',
    registerWebhook: (platform, handler) => {
      const key = String(platform || '').trim()
      if (!key || typeof handler !== 'function') return () => {}
      webhookHandlers.set(key, /** @type {(req: DynamicRecord) => Promise<{ status: number, contentType?: string, body: unknown }>} */ (handler))
      return () => { if (webhookHandlers.get(key) === handler) webhookHandlers.delete(key) }
    },
  })) {
    channels.add(channel)
  }

  const qq = /** @type {{ call: (a: string, p?: unknown, o?: unknown) => Promise<Record<string, unknown> | null | undefined>, state: () => string, ready: () => boolean, status: () => Promise<Record<string, unknown>>, start: () => void, stop: () => void, restart: () => void, resetInbox: () => void, resetAccount: () => void, outbox: unknown, setOutboxBarrier?: (fn: (chatId: string) => Promise<unknown>) => void }} */ (/** @type {unknown} */ (channels.get('qq')))
  /** @type {Map<string, Promise<void>>} */
  const inboundChains = new Map()
  const onebot = {
    /** @param {string} a @param {unknown} [p] @param {unknown} [o] */
    call: (a, p, o) => qq.call(a, p, o),
    get state() { return qq.state() },
    start: () => qq.start(),
    stop: () => qq.stop(),
    restart: () => qq.restart(),
  }

  channels.on((e) => {
    const mods = getMods()
    const exts = getExtensions?.()
    if (e.type === 'state') {
      mods?.emit('platform/state', { platform: e.platform, state: e.state })
      exts?.emit('platform/state', { platform: e.platform, state: e.state })
      if (e.platform === 'qq') {
        mods?.emit('onebot/state', e.state)
        exts?.emit('onebot/state', e.state)
        disconnectAlerts.handleStateEvent(/** @type {{ platform?: unknown, state?: unknown, problem?: unknown, detail?: unknown }} */ (/** @type {unknown} */ (e)))
      }
      return
    }
    if (e.type === 'raw') {
      mods?.emit('platform/raw', { platform: e.platform, event: e.event })
      exts?.emit('platform/raw', { platform: e.platform, event: e.event })
      if (e.platform === 'qq') { mods?.emit('onebot', e.event); exts?.emit('onebot', e.event) }
      return
    }
    const hub = getHub()
    if (!hub) return
    if (e.type === 'message') {
      const msg = /** @type {Parameters<HostHub['onMessage']>[0] | null | undefined} */ (/** @type {unknown} */ (e.msg))
      if (!msg) return
      const dangerGuard = getDangerGuard()
      if (dangerGuard && msg.kind === 'private' && !msg.recovered) {
        const normalizedText = typeof msg.text === 'string' ? msg.text : ''
        const raw = /** @type {{ message?: Array<{ type?: string, data?: { text?: unknown } }> } | undefined} */ (msg.raw)
        const onebotText = Array.isArray(raw?.message)
          ? raw.message.filter((seg) => seg && seg.type === 'text').map((seg) => String(seg.data?.text || '')).join('')
          : ''
        const text = normalizedText || onebotText
        if (text && dangerGuard.handleReply(msg.chatId, msg.userId, text)) return
        if (text && getApprovalRelay()?.handleReply(msg.chatId, msg.userId, text)) return
      }
      const key = msg.chatId
      const previous = inboundChains.get(key) || Promise.resolve()
      const run = previous.then(() => hub.onMessage(msg)).catch((err) => {
        const error = err instanceof Error ? err : new Error(String(err))
        log.error(
          `处理消息出错（${msg?.chatId || '?'}）：`,
          error.message,
          String(error.stack || '').split('\n').slice(1, 4).map((l) => l.trim()).join(' | '),
        )
      })
      const tail = run.finally(() => { if (inboundChains.get(key) === tail) inboundChains.delete(key) })
      tail.catch(() => {})
      inboundChains.set(key, tail)
    } else if (e.type === 'poke') {
      hub.onPoke(/** @type {Parameters<HostHub['onPoke']>[0]} */ (e.poke)).catch((err) => log.error('处理戳一戳出错：', err instanceof Error ? err.message : String(err)))
    } else if (e.type === 'notice') {
      hub.onNotice(/** @type {Parameters<HostHub['onNotice']>[0]} */ (e.notice)).catch((err) => log.debug('处理通知出错：', err instanceof Error ? err.message : String(err)))
    } else if (e.type === 'typing') {
      hub.onTyping?.(/** @type {Parameters<NonNullable<HostHub['onTyping']>>[0]} */ (e.typing))
    } else if (e.type === 'delivered') {
      hub.onDelivered(/** @type {Parameters<HostHub['onDelivered']>[0]} */ (/** @type {unknown} */ (e)))
    }
  })

  /** @type {{ provider: string, model: string, name: string, reasoning: unknown, vision: unknown }[] | null} */
  let modelCache = null

  async function listModels() {
    const getFn = /** @type {((name: string) => unknown) | undefined} */ (ctx.get)
    const llm = /** @type {{ listProviders: () => unknown[], listModels: (p: string) => Promise<{ id?: string, model?: string, name?: string }[]> }} */ (ctx.llm || getFn?.call(ctx, 'llm'))
    /** @type {{ provider: string, model: string, name: string, reasoning: unknown, vision: unknown }[]} */
    const out = []
    for (const p of llm.listProviders() || []) {
      const providerObj = typeof p === 'string' ? null : /** @type {{ provider?: string, id?: string, name?: string }} */ (p)
      const provider = typeof p === 'string' ? p : String(providerObj?.provider || providerObj?.id || providerObj?.name || '')
      try {
        for (const m of (await llm.listModels(provider)) || []) {
          const model = String(m.id || m.model || '')
          out.push({
            provider,
            model,
            name: m.name || model,
            reasoning: await modelReasoning(ctx, provider, model),
            vision: await modelVision(ctx, provider, model),
          })
        }
      } catch {}
    }
    if (out.length) modelCache = out
    return out
  }
  setTimeout(() => { listModels().catch(() => {}) }, 3000).unref?.()

  return {
    channels,
    qq,
    onebot,
    outbox: qq.outbox,
    disconnectAlerts,
    listModels,
    availableModels: () => modelCache,
    getWebhookHandler: (/** @type {string} */ platform) => webhookHandlers.get(String(platform || '').trim()) || null,
  }
}

/**
 * 为聊天中枢创建表情库与语音模块代理：模块未开启时安全返回空或明确提示。
 * @param {(id: string) => Record<string, (...a: unknown[]) => unknown> | null} use
 */
export function createMediaProxies(use) {
  /** @type {Parameters<typeof import('../chat/hub.js').createHub>[0]['stickers']} */
  const stickers = {
    match: (/** @type {unknown} */ q) => /** @type {import('../chat/send-sticker.js').StickerSendItem | null} */ (use('stickers')?.match?.(q) ?? null),
    segmentFor: (/** @type {import('../chat/send-sticker.js').StickerSendItem} */ it) => /** @type {{ type: string, data: Record<string, unknown> } | null} */ (use('stickers')?.segmentFor?.(it) ?? null),
    markUsed: (/** @type {string} */ md5) => { use('stickers')?.markUsed?.(md5) },
    pickForReply: (/** @type {string} */ t, /** @type {Record<string, unknown> | undefined} */ opts) => /** @type {{ id: string, md5: string, text?: string } | null} */ (use('stickers')?.pickForReply?.(t, opts) ?? null),
    collect: async (/** @type {unknown} */ s, /** @type {string} */ chatId) => /** @type {{ ok: boolean, reason?: string }} */ (
      use('stickers')?.collect ? await use('stickers')?.collect(s, chatId) : { ok: false, reason: '表情包模块关着' }
    ),
    library: () => /** @type {{ items: Array<Record<string, unknown>> }} */ (use('stickers')?.library?.() ?? { items: [] }),
  }
  const tts = {
    /** @param {string} text @returns {Promise<{ engine: string, file: string }>} */
    speak: async (text) => {
      const v = use('voice')
      if (!v?.speak) throw new Error('语音模块关着')
      return /** @type {{ engine: string, file: string }} */ (await v.speak(text))
    },
  }
  return { stickers, tts }
}

/**
 * 构造消息中枢扩展钩子表（内置能力永远优先于用户扩展，单扩展故障隔离 fail-open）。
 * @param {object} deps
 * @param {() => HostMods | null} deps.getMods
 * @param {() => { claimMessage: (msg: unknown) => Promise<boolean>, hasFilter?: (kind: 'reply' | 'items') => boolean, filterReply: (text: string, info: unknown) => Promise<string>, filterItems: (items: unknown[], info: unknown) => Promise<unknown[]>, emit: (ev: string, ...args: unknown[]) => void } | null} [deps.getExtensions]
 * @param {() => { deniedTools: () => string[] } | null} deps.getBridge
 * @returns {import('../chat/hub.js').HubHooks}
 */
export function createHubHooks({ getMods, getExtensions, getBridge }) {
  return {
    message: async (/** @type {Parameters<NonNullable<import('../chat/hub.js').HubHooks['message']>>[0]} */ msg) => {
      if (await getMods()?.claim('message', msg)) return true
      return Boolean(await getExtensions?.()?.claimMessage(msg))
    },
    reply: (/** @type {string} */ text, /** @type {Record<string, unknown>} */ info) => {
      const base = /** @type {Promise<string | null | undefined>} */ (Promise.resolve(getMods()?.filter('reply', text, info)))
      const exts = getExtensions?.()
      if (!exts?.hasFilter?.('reply')) return base
      return base.then((r) => (r === null ? null : exts.filterReply(typeof r === 'string' ? r : text, info)))
    },
    secrets: () => [],
    deniedTools: () => getBridge()?.deniedTools() || [],
    groupDecide: (/** @type {Record<string, unknown>} */ decision, /** @type {Record<string, unknown>} */ info) => /** @type {Promise<Record<string, unknown> | null | undefined>} */ (Promise.resolve(getMods()?.filter('group/decide', decision, info))),
    prompt: (/** @type {unknown} */ content, /** @type {unknown} */ info) => getMods()?.filter('prompt', content, info),
    items: (/** @type {import('../chat/reply.js').ReplyItem[]} */ items, /** @type {{ chatId: string, text: string, userText: string }} */ info) => {
      const base = /** @type {Promise<import('../chat/reply.js').ReplyItem[] | null | undefined>} */ (Promise.resolve(getMods()?.filter('reply/items', items, info)))
      const exts = getExtensions?.()
      if (!exts?.hasFilter?.('items')) return base
      return base.then((r) => (r === null ? null : /** @type {Promise<import('../chat/reply.js').ReplyItem[]>} */ (exts.filterItems(Array.isArray(r) ? r : items, info))))
    },
    send: (/** @type {import('../chat/send-segments.js').OutboundSegment[]} */ message, /** @type {{ chatId: string, note: string, force: boolean }} */ info) => /** @type {Promise<import('../chat/send-segments.js').OutboundSegment[] | null | undefined>} */ (Promise.resolve(getMods()?.filter('send', message, info))),
    model: (/** @type {import('../chat/model-target.js').TargetSel | null} */ sel, /** @type {unknown} */ chat) => /** @type {{ provider: string, model: string, reasoningEffort?: string } | null | undefined} */ (getMods()?.filterSync('model', sel, chat)),
    poke: async (/** @type {Parameters<NonNullable<import('../chat/hub.js').HubHooks['poke']>>[0]} */ ev) => Boolean(await getMods()?.claim('poke', ev)),
    journal: (/** @type {Parameters<NonNullable<import('../chat/hub.js').HubHooks['journal']>>[0]} */ row) => {
      getMods()?.emit('chat/log', row)
      getExtensions?.()?.emit('chat/log', row)
    },
  }
}
