// 联动：让 DSH 里别的插件、别的会话，还有电脑上别的程序也能用她。
//
// 1. 别的 DSH 插件：ctx.get('kith') 拿到服务对象（同一个进程里直接调，不用密钥）
// 2. DSH 里别的会话（比如平时写代码的会话）：面板里打开后，注册几个全局工具（kith_*），
//    那边的 AI 能让她发 QQ、查她的记忆、调用模块。她自己的 QQ 会话里会屏蔽这些工具。
// 3. 别的程序：开放 HTTP 接口 /kith/api/open/*，要带密钥（请求头 Authorization: Bearer 密钥）
//
// 能发给谁：白名单里的人和群（或者只能发给管理员，看设置）。总开关、试运行照常管着。

import { randomBytes, timingSafeEqual } from 'node:crypto'
import { defineTool } from './tools.js'
import { describeDelivery } from './delivery-text.js'
import { checkAllowed } from './access.js'
import { parseChat } from './ids.js'

const RING = 300

/**
 * @typedef {Record<string, unknown>} BridgeRec
 * @typedef {{ seq: number, at: number, type: string } & BridgeRec} BridgeEvent
 * @typedef {{
 *   ctx: { get?: (k: string) => { register?: (t: unknown) => () => void } | undefined, provide?: (k: string, s: unknown) => void },
 *   getConfig: () => { ownerQQ?: string, debug?: boolean, dryRun?: boolean, enabled?: boolean, platforms?: Record<string, BridgeRec>, bridge: { dshTools?: boolean, http?: boolean, token?: string, allowTargets?: string } } & BridgeRec,
 *   setConfig: (c: unknown) => void,
 *   hub: { deliver: (target: string, text: string) => Promise<unknown>, runSystemTurn: (id: string, title: string, prompt: string) => Promise<unknown> },
 *   mods: {
 *     status: () => Array<{ id: string, name: unknown, running: unknown }>,
 *     use: (id: string) => BridgeRec | null,
 *     listen: (event: string, fn: (...args: unknown[]) => unknown) => () => void,
 *     dshTools: () => Array<BridgeRec & { parameters?: unknown, output?: unknown }>,
 *   },
 *   log: import('../../types/kith-core.d.ts').Logger,
 *   version: string,
 *   apiVersion: number,
 *   overview: () => Promise<{ onebot: { state: string, login: unknown }, config: { enabled: boolean, dryRun: boolean }, mood?: { label?: string } }>,
 * }} BridgeDeps
 * @param {BridgeDeps} deps
 */
export function createBridge({ ctx, getConfig, setConfig, hub, mods, log, version, apiVersion, overview }) {
  /** @type {BridgeEvent[]} */
  const events = [] // 最近发生的事（收到的消息、她发出去的话、模块发的事件），别的程序轮询用
  let seq = 0
  let disposed = false
  /** @type {Array<() => void>} */
  let toolOffs = []
  /** @type {string[]} */
  let toolNames = []

  /** @param {string} type @param {BridgeRec} data */
  function record(type, data) {
    events.push({ seq: ++seq, at: Date.now(), type, ...data })
    if (events.length > RING) events.shift()
  }

  // ---------- 能发给谁 ----------
  /** @param {string} target */
  function canSend(target) {
    const cfg = getConfig()
    const chat = parseChat(target)
    if (!chat) return '目标要写成 private:QQ号 或 group:群号'
    const platformCfg = cfg.platforms?.[chat.platform] || {}
    const owner = String(platformCfg.ownerId || platformCfg.ownerQQ || (chat.platform === 'qq' ? cfg.ownerQQ : ''))
    if (cfg.bridge.allowTargets === 'owner') {
      return chat.kind === 'private' && chat.id === owner ? '' : '设置成了只能发给管理员'
    }
    const result = checkAllowed(cfg, {
      chatId: target, kind: chat.kind, userId: chat.id, groupId: chat.id,
    })
    return result.allowed ? '' : result.reason || '不在白名单里，不能发'
  }
  const ownerTarget = () => `private:${getConfig().ownerQQ}`

  // ---------- 大家共用的几个操作 ----------
  const ops = {
    info: async () => {
      const o = await overview()
      return {
        ok: true, version, apiVersion,
        online: o.onebot.state === 'connected', login: o.onebot.login,
        enabled: o.config.enabled, dryRun: o.config.dryRun, mood: o.mood?.label || '',
        modules: mods.status().map((m) => ({ id: m.id, name: m.name, running: m.running })),
      }
    },
    /** 让她把一段话发出去（会拆条、可以带 <voice> <sticker:名字>）。target 不填 = 发给管理员。 @param {{ target?: string, text?: string }} [o] */
    send: async ({ target, text } = {}) => {
      const t = String(target || ownerTarget())
      const why = canSend(t)
      if (why) return { ok: false, message: why }
      if (!String(text || '').trim()) return { ok: false, message: '要说点什么' }
      const result = await hub.deliver(t, String(text))
      const cfg = getConfig()
      if (cfg.debug || cfg.dryRun || !cfg.enabled) return { ok: true, delivered: false, simulated: true, message: cfg.debug ? '调试模式，未发到 QQ' : !cfg.enabled ? '总开关关着，没真发' : '试运行，只进了日志' }
      return describeDelivery(/** @type {Parameters<typeof describeDelivery>[0]} */ (result))
    },
    /** 让她自己想一想再说（走她的人格和记忆）。to 填了就把她的回答发过去。 @param {{ prompt?: string, to?: string }} [o] */
    think: async ({ prompt, to } = {}) => {
      if (!String(prompt || '').trim()) return { ok: false, message: 'prompt 不能空' }
      if (to) { const why = canSend(to); if (why) return { ok: false, message: why } }
      const reply = await hub.runSystemTurn('bridge', '联动', `【系统提醒·来自联动接口】${prompt}\n（只写你要说的话。不想说就输出 [沉默]）`)
      const text = String(reply || '').trim()
      if (to && text && text !== '[沉默]') return { ...await ops.send({ target: to, text }), reply: text }
      return { ok: true, reply: text }
    },
    /** 调某个内置能力导出的函数，可用能力列表通过 info/kith_status 查看。 @param {{ module?: string, method?: string, args?: unknown }} [o] */
    call: async ({ module, method, args } = {}) => {
      const m = mods.use(String(module || ''))
      if (!m) return { ok: false, message: `模块「${module}」没在跑` }
      const fn = m[String(method || '')]
      if (typeof fn !== 'function') return { ok: false, message: `模块「${module}」没有 ${method} 这个函数` }
      const r = await fn.apply(m, Array.isArray(args) ? args : args === undefined ? [] : [args])
      return { ok: true, result: safeJson(r) }
    },
    /** @param {{ after?: number, limit?: number }} [o] */
    events: ({ after = 0, limit = 100 } = {}) => ({ ok: true, seq, list: events.filter((e) => e.seq > Number(after || 0)).slice(0, Math.min(600, Number(limit) || 100)) }),
  }

  // ---------- 1. 给别的 DSH 插件的服务 ----------
  const service = {
    version, apiVersion,
    ...ops,
    /** 拿某个模块导出的东西（同进程，直接是对象本身）。 @param {string} id */
    use: (id) => mods.use(id),
    modules: () => mods.status(),
    /** 听她这边的事件：'message'（收到）、'reply'（她发出去）、模块 emit 的事件……返回取消函数 @param {string} event @param {(...args: unknown[]) => unknown} fn */
    on: (event, fn) => mods.listen(event, fn),
    hub,
  }
  try {
    if (typeof ctx.provide === 'function') ctx.provide('kith', service)
  } catch (error) {
    log.debug('没能登记 kith 服务：', error instanceof Error ? error.message : String(error))
  }

  // ---------- 2. 给 DSH 别的会话的全局工具 ----------
  const str = (/** @type {string} */ description) => ({ type: 'string', description })
  function builtinTools() {
    return [
      defineTool({
        name: 'kith_qq_send',
        description: '让 QQ 上的「大肥鱼」（Kith 插件里的 AI 伙伴）替你发一条 QQ 消息。target 写 private:QQ号 或 group:群号，不填就发给管理员。text 是要发的话，可以用 ||| 分多条、<voice>…</voice> 发语音。',
        properties: { target: str('private:QQ号 / group:群号，可不填（发给管理员）'), text: str('要发的话') },
        required: ['text'],
        execute: async (/** @type {BridgeRec} */ args) => ops.send(/** @type {{ target?: string, text?: string }} */ (args)),
      }),
      defineTool({
        name: 'kith_status',
        description: '看看 QQ 上的「大肥鱼」现在的状态：在不在线、心情、开着哪些模块。',
        execute: async () => ops.info(),
      }),
      defineTool({
        name: 'kith_call',
        description: '调用大肥鱼某个内置能力导出的函数（高级）。可用能力与状态通过 kith_status 查看。',
        properties: { module: str('模块 id'), method: str('函数名'), args: { type: 'array', items: {}, description: '参数列表' } },
        required: ['module', 'method'],
        execute: async (/** @type {BridgeRec} */ args) => ops.call(/** @type {{ module?: string, method?: string, args?: unknown }} */ (args)),
      }),
    ]
  }

  function clearTools() {
    for (const off of toolOffs) { try { off() } catch {} }
    toolOffs = []
    toolNames = []
  }
  function dispose() {
    disposed = true
    clearTools()
    try { offActivity?.() } catch {}
    try { offOpen?.() } catch {}
  }
  function refresh() {
    if (disposed) return
    clearTools()
    if (!getConfig().bridge.dshTools) return
    const tools = ctx.get?.('tools')
    if (!tools || typeof tools.register !== 'function') {
      log.warn('DSH 没有提供全局工具注册，联动工具挂不上')
      return
    }
    for (const t of [...builtinTools(), ...mods.dshTools().map(wrapModuleTool)]) {
      try {
        toolOffs.push(tools.register(t))
        toolNames.push(String(t.name || ''))
      } catch (error) {
        log.warn(`联动工具 ${String(t.name || '')} 挂不上：`, error instanceof Error ? error.message : String(error))
      }
    }
    if (toolNames.length) log.info(`DSH 会话里能用的联动工具：${toolNames.join('、')}`)
  }
  /** 模块用 api.dshTool() 加的工具：允许直接给 defineTool 的参数，也允许给做好的工具。 @param {BridgeRec & { parameters?: unknown, output?: unknown }} t */
  function wrapModuleTool(t) {
    return t.parameters && t.output ? /** @type {{ name?: string } & BridgeRec} */ (t) : defineTool(/** @type {Parameters<typeof defineTool>[0]} */ (t))
  }

  // ---------- 3. 给别的程序的 HTTP 接口 ----------
  function ensureToken() {
    const cfg = getConfig()
    if (cfg.bridge.token) return cfg.bridge.token
    const token = 'ab_' + randomBytes(24).toString('base64url')
    setConfig({ ...cfg, bridge: { ...cfg.bridge, token } })
    return token
  }
  function resetToken() {
    const cfg = getConfig()
    setConfig({ ...cfg, bridge: { ...cfg.bridge, token: '' } })
    return ensureToken()
  }
  /** @param {{ headers?: Record<string, unknown>, url?: string }} req */
  function authorized(req) {
    const cfg = getConfig()
    if (!cfg.bridge.http || !cfg.bridge.token) return false
    const h = req.headers || {}
    const auth = String(h.authorization || h.Authorization || '')
    let given = auth.startsWith('Bearer ') ? auth.slice(7).trim() : String(h['x-kith-token'] || '')
    if (!given) given = URL.parse(req.url || '/', 'http://x')?.searchParams.get('token') || ''
    const a = Buffer.from(given)
    const b = Buffer.from(cfg.bridge.token)
    return a.length === b.length && timingSafeEqual(a, b)
  }

  // 记事件：收到的消息、她发出去的话
  const offActivity = mods.listen('activity', (a) => {
    const ev = a && typeof a === 'object' ? /** @type {BridgeRec} */ (a) : {}
    if (ev.kind === 'in') record('message', { chatId: ev.chatId, userId: ev.userId, nickname: ev.nickname, text: ev.text })
    else if (ev.kind === 'out') record('reply', { chatId: ev.chatId, text: ev.reply })
  })
  const offOpen = mods.listen('open/event', (type, data) => record(String(type), data && typeof data === 'object' ? { data } : { data: String(data) }))

  return {
    ops, service, refresh, dispose, ensureToken, resetToken, authorized,
    deniedTools: () => toolNames.slice(),
    /** @param {string} base */
    examples: (base) => examples(base, getConfig().bridge.token || ''),
  }
}

/** @param {unknown} v */
function safeJson(v) {
  try { return JSON.parse(JSON.stringify(v ?? null)) } catch { return String(v) }
}

/** 面板上给的示例（复制就能用）。 @param {string} base @param {string} token */
function examples(base, token) {
  const t = token || '<密钥>'
  return {
    curl: `curl -X POST ${base}/kith/api/open/send -H "Authorization: Bearer ${t}" -H "content-type: application/json" -d "{\\"text\\":\\"下班啦\\"}"`,
    python: `import requests\nrequests.post("${base}/kith/api/open/send", headers={"Authorization": "Bearer ${t}"}, json={"text": "下班啦"})`,
    // 不写进 inject：写了就变成「没装 Kith 这个插件就不启动」；用的时候再 ctx.get
    plugin: `// 别的 DSH 插件里\nexport function apply(ctx) {\n  // 用的时候再拿（Kith 没装 / 没启动时是 undefined）\n  ctx.get('kith')?.send({ text: '构建完成啦' })\n}`,
  }
}
