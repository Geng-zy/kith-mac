// @ts-check
// 权限化用户扩展上下文（ExtensionContext）：权限门控、命名空间强制前缀、原子 KV 存储与超时/故障隔离。

import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineTool } from '../core/tools.js'

export const HOOK_TIMEOUT_MS = 5000
export const TOOL_TIMEOUT_MS = 15_000
export const MIN_TIMER_MS = 5000
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const TOOL_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,60}$/i
const CMD_NAME_RE = /^[A-Za-z0-9一-龥_-]{1,32}$/
const SUBPATH_RE = /^[a-zA-Z0-9/_-]{0,120}$/

/** @typedef {Record<string, unknown>} DynRec */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtensionPermission} ExtensionPermission */

/** @template T @param {Promise<T> | T} work @param {number} ms @param {string} label @returns {Promise<T>} */
export async function withTimeout(work, ms, label) {
  /** @type {ReturnType<typeof setTimeout> | null} */
  let timer = null
  try {
    return await Promise.race([
      Promise.resolve(work),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} 超时（>${ms}ms）`)), ms)
        timer.unref?.()
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/** @param {string} dataDir @returns {import('../../types/kith-extensions.d.ts').ExtensionStorage} */
export function createAtomicStorage(dataDir) {
  const file = join(dataDir, 'storage.json')
  const load = () => {
    if (!existsSync(file)) return /** @type {DynRec} */ ({})
    try {
      const p = JSON.parse(readFileSync(file, 'utf8'))
      return p && typeof p === 'object' && !Array.isArray(p) ? Object.fromEntries(Object.entries(/** @type {DynRec} */ (p)).filter(([k]) => !FORBIDDEN_KEYS.has(k))) : /** @type {DynRec} */ ({})
    } catch { return /** @type {DynRec} */ ({}) }
  }
  /** @param {DynRec} obj */
  const save = (obj) => {
    mkdirSync(dataDir, { recursive: true })
    const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
    writeFileSync(tmp, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, file)
  }
  return Object.freeze({
    get: (/** @type {string} */ key, /** @type {unknown} */ fallback = undefined) => {
      const k = String(key ?? ''); const d = k && !FORBIDDEN_KEYS.has(k) ? load() : null
      return d && Object.hasOwn(d, k) ? structuredClone(d[k]) : fallback
    },
    set: (/** @type {string} */ key, /** @type {unknown} */ value) => {
      const k = String(key ?? '')
      if (!k || FORBIDDEN_KEYS.has(k)) throw new Error(`非法存储键：${k}`)
      const d = load(); d[k] = JSON.parse(JSON.stringify(value ?? null)); save(d)
    },
    delete: (/** @type {string} */ key) => {
      const k = String(key ?? '')
      if (!k || FORBIDDEN_KEYS.has(k)) return
      const d = load(); if (Object.hasOwn(d, k)) { delete d[k]; save(d) }
    },
    all: () => structuredClone(load()),
  })
}

/** 规范化扩展工具定义并强制注入 `ext_<id>_` 命名空间前缀，阻止覆盖内置工具。 @param {string} extId @param {unknown} rawDef @param {() => boolean} isActive @param {(label: string, err: unknown) => void} recordError @param {(name: string) => boolean} [isBuiltinTool] */
export function normalizeExtTool(extId, rawDef, isActive, recordError, isBuiltinTool) {
  if (!rawDef || typeof rawDef !== 'object' || Array.isArray(rawDef)) return null
  const def = /** @type {DynRec} */ (rawDef)
  const rawName = String(def.name || '').trim()
  if (!rawName || !TOOL_NAME_RE.test(rawName)) throw new Error(`工具名非法：${rawName}`)
  const prefix = `ext_${extId}_`
  const finalName = rawName.startsWith(prefix) ? rawName : `${prefix}${rawName}`
  if (isBuiltinTool?.(finalName)) throw new Error(`扩展工具名不得覆盖内置工具：${finalName}`)
  const execFn = typeof def.execute === 'function' ? /** @type {(a: DynRec, e: unknown) => Promise<unknown> | unknown} */ (def.execute) : null
  if (!execFn) throw new Error(`工具 ${finalName} 缺少 execute 函数`)
  /** @param {DynRec} args @param {unknown} exec */
  const safeExecute = async (args, exec) => {
    if (!isActive()) return { ok: false, message: `扩展「${extId}」已停止` }
    try {
      return await withTimeout(execFn(args, exec), TOOL_TIMEOUT_MS, `扩展「${extId}」工具 ${finalName}`)
    } catch (err) {
      recordError(`工具 ${finalName}`, err)
      return { ok: false, message: err instanceof Error ? err.message : String(err) }
    }
  }
  if (def.parameters && def.output) return { ...def, name: finalName, execute: safeExecute }
  return defineTool({
    name: finalName,
    description: String(def.description || `扩展 ${extId} 工具`),
    properties: /** @type {DynRec | undefined} */ (def.properties),
    required: /** @type {string[] | undefined} */ (def.required),
    render: /** @type {Parameters<typeof defineTool>[0]['render']} */ (def.render),
    slow: typeof def.slow === 'string' ? def.slow : undefined,
    execute: safeExecute,
  })
}

/** 规范化扩展子路由路径并强制限定在 `/kith/api/ext/<id>/...`。 @param {string} extId @param {string} subpath */
export function normalizeExtRoutePath(extId, subpath) {
  const raw = String(subpath ?? '').trim()
  if (raw.includes('..') || raw.includes('\\') || raw.includes('?') || raw.includes('#') || raw.includes('\0')) {
    throw new Error(`扩展路由路径非法：${raw}`)
  }
  const clean = raw.replace(/^\/+|\/+$/g, '')
  if (clean && !SUBPATH_RE.test(clean)) throw new Error(`扩展路由路径包含非法字符：${raw}`)
  return clean ? `/kith/api/ext/${extId}/${clean}` : `/kith/api/ext/${extId}`
}

/** @typedef {import('../../types/kith-extensions.d.ts').ExtRuntimeStore} ExtRuntimeStore */

/**
 * 构造全能力权限化 ExtensionContext。
 * @param {{
 *   id: string, dir: string, manifest: import('../../types/kith-extensions.d.ts').ExtensionManifest,
 *   store: ExtRuntimeStore, routes: Map<string, { id: string, handler: (req: unknown, res: unknown) => Promise<unknown> }>,
 *   activeCommandNames: () => Set<string>, getConfigValues: () => DynRec, isDebug: () => boolean, isActive: () => boolean,
 *   log: import('../../types/kith-core.d.ts').Logger, host: import('../../types/kith-extensions.d.ts').ExtensionHostBridge,
 *   recordError: (label: string, err: unknown) => void, bumpGeneration: () => void,
 * }} deps
 * @returns {import('../../types/kith-extensions.d.ts').ExtensionContext}
 */
export function createExtensionContext({
  id, dir, manifest, store, routes, activeCommandNames, getConfigValues, isDebug, isActive, log, host, recordError, bumpGeneration,
}) {
  const permSet = new Set(manifest.permissions)
  const extDataDir = join(dir, '.data')
  const storage = createAtomicStorage(extDataDir)
  const noop = () => {}
  /** @template T @param {T[]} arr @param {T} item */
  const rmItem = (arr, item) => { const i = arr.indexOf(item); if (i >= 0) arr.splice(i, 1) }

  /** @param {ExtensionPermission} perm @param {string} apiName */
  const requirePerm = (perm, apiName) => {
    if (!permSet.has(perm)) throw new Error(`扩展「${id}」未在 manifest.json 中声明「${perm}」权限，禁止调用 ${apiName}`)
  }
  /** @param {string} apiName */
  const requireActive = (apiName) => { if (!isActive()) throw new Error(`扩展「${id}」已停止，不能调用 ${apiName}`) }
  /** @param {() => unknown} fn */
  const track = (fn) => { if (isActive()) { store.offs.push(fn); return () => rmItem(store.offs, fn) } try { fn() } catch {} return noop }
  /** @param {'sendText' | 'sendImage' | 'sendVoice' | 'sendFile' | 'sendSegments'} key */
  const mediaCall = (key) => async (/** @type {unknown[]} */ ...args) => {
    requirePerm('media', `ctx.${key}`); requireActive(`ctx.${key}`)
    const fn = /** @type {((...a: unknown[]) => Promise<unknown>) | undefined} */ (host[key])
    if (!fn) throw new Error(`当前宿主不支持 ${key}`)
    return fn(...args)
  }

  /** @type {import('../../types/kith-extensions.d.ts').ExtensionMindApi | null | undefined} */
  let cachedMind
  const getMindApi = () => {
    requirePerm('mind', 'ctx.mind')
    if (cachedMind !== undefined) return cachedMind
    const raw = host.mindFor?.(id) || null
    if (!raw) { cachedMind = null; return null }
    cachedMind = Object.freeze({
      experience: (/** @type {DynRec} */ o) => { requireActive('ctx.mind.experience'); return raw.experience(o) },
      offer: (/** @type {DynRec} */ a) => { requireActive('ctx.mind.offer'); const off = raw.offer(a); track(off); return off },
      recall: (/** @type {string} */ q, /** @type {DynRec | undefined} */ o) => { requireActive('ctx.mind.recall'); return raw.recall(q, o) },
      recent: (/** @type {number | DynRec | undefined} */ opts) => { requireActive('ctx.mind.recent'); return raw.recent(typeof opts === 'number' ? { limit: opts } : opts) },
      now: () => { requireActive('ctx.mind.now'); return raw.now() },
    })
    return cachedMind
  }

  const ctxObj = {
    id, dir, dataDir: extDataDir, storage, log,
    config: () => structuredClone(getConfigValues()),
    onDispose: (/** @type {() => unknown} */ fn) => (typeof fn === 'function' ? track(fn) : noop),
    tool: (/** @type {DynRec | ((where: unknown) => unknown)} */ def) => {
      requirePerm('tools', 'ctx.tool')
      if (!isActive()) return noop
      const entry = typeof def === 'function' ? def : normalizeExtTool(id, def, isActive, recordError, host.isBuiltinTool)
      if (!entry) return noop
      store.tools.push(entry); bumpGeneration()
      return () => { rmItem(store.tools, entry); bumpGeneration() }
    },
    dshTool: (/** @type {DynRec} */ def) => {
      requirePerm('tools', 'ctx.dshTool')
      if (!isActive()) return noop
      const tool = normalizeExtTool(id, def, isActive, recordError, host.isBuiltinTool)
      if (!tool) return noop
      const item = /** @type {DynRec & { name: string, module: string }} */ ({ ...tool, module: `ext:${id}` })
      store.dshTools.push(item); host.onToolsChanged?.()
      return () => { rmItem(store.dshTools, item); host.onToolsChanged?.() }
    },
    command: (/** @type {string} */ name, /** @type {(arg: string, msg: unknown) => Promise<unknown> | unknown} */ handler, /** @type {{ desc?: string, aliases?: string[], sensitive?: boolean }} */ opts = {}) => {
      requirePerm('commands', 'ctx.command')
      if (!isActive() || typeof handler !== 'function') return noop
      const cleanName = String(name || '').trim().replace(/^[/／]+/, '').toLowerCase()
      if (!CMD_NAME_RE.test(cleanName)) throw new Error(`命令名非法：${name}`)
      const aliases = (Array.isArray(opts.aliases) ? opts.aliases : []).map((a) => String(a || '').trim().replace(/^[/／]+/, '').toLowerCase()).filter((a) => CMD_NAME_RE.test(a))
      const existing = activeCommandNames()
      const conflict = [cleanName, ...aliases].find((n) => host.isReservedCommand?.(n) || existing.has(n))
      if (conflict) {
        const msg = `扩展「${id}」注册命令 /${conflict} 与已有命令冲突，已拦截`
        log.warn(msg); recordError(`命令 /${conflict}`, new Error(msg)); return noop
      }
      const item = {
        name: cleanName, aliases, desc: String(opts.desc || '').slice(0, 120), module: `ext:${id}`, ...(opts.sensitive ? { sensitive: true } : {}),
        run: async (/** @type {string} */ arg, /** @type {unknown} */ msg) => {
          if (!isActive()) return ''
          try { return await withTimeout(handler(arg, msg), HOOK_TIMEOUT_MS, `扩展「${id}」命令 /${cleanName}`) }
          catch (err) { recordError(`命令 /${cleanName}`, err); return `扩展命令 /${cleanName} 执行失败：${err instanceof Error ? err.message : String(err)}` }
        },
      }
      store.commands.push(item)
      return () => rmItem(store.commands, item)
    },
    on: (/** @type {string} */ event, /** @type {(...args: unknown[]) => unknown} */ fn) => {
      requirePerm('hooks', 'ctx.on')
      const ev = String(event || '').trim()
      if (!isActive() || typeof fn !== 'function' || !ev) return noop
      store.listeners.set(ev, [...(store.listeners.get(ev) || []), fn])
      return () => { const next = (store.listeners.get(ev) || []).filter((x) => x !== fn); if (next.length) store.listeners.set(ev, next); else store.listeners.delete(ev) }
    },
    claimMessage: (/** @type {(msg: unknown) => Promise<boolean> | boolean} */ fn) => {
      requirePerm('hooks', 'ctx.claimMessage')
      if (!isActive() || typeof fn !== 'function') return noop
      store.claimers.push(fn); return () => rmItem(store.claimers, fn)
    },
    filter: (/** @type {'reply' | 'items'} */ kind, /** @type {(v: unknown, info: unknown) => unknown} */ fn) => {
      requirePerm('hooks', 'ctx.filter')
      if (kind !== 'reply' && kind !== 'items') throw new Error(`ctx.filter 仅支持 'reply' 或 'items'，收到：${String(kind)}`)
      if (!isActive() || typeof fn !== 'function') return noop
      store.filters[kind].push(fn); return () => rmItem(store.filters[kind], fn)
    },
    every: (/** @type {number} */ ms, /** @type {() => Promise<unknown> | unknown} */ fn, label = '定时任务') => {
      requirePerm('timers', 'ctx.every')
      if (!isActive() || typeof fn !== 'function') return noop
      const n = Number(ms)
      const delay = Math.min(2_147_483_647, Math.max(MIN_TIMER_MS, Number.isFinite(n) && n > 0 ? Math.round(n) : 60_000))
      const timer = setInterval(() => {
        if (!isActive() || isDebug()) return
        withTimeout(Promise.resolve().then(() => fn()), TOOL_TIMEOUT_MS, `扩展「${id}」${label}`).catch((err) => recordError(label, err))
      }, delay)
      timer.unref?.()
      const clear = () => clearInterval(timer)
      track(clear)
      return () => { clear(); rmItem(store.offs, clear) }
    },
    sendText: mediaCall('sendText'), sendImage: mediaCall('sendImage'), sendVoice: mediaCall('sendVoice'),
    sendFile: mediaCall('sendFile'), sendSegments: mediaCall('sendSegments'),
    context: (/** @type {(args: unknown) => unknown} */ fn) => {
      requirePerm('llm', 'ctx.context')
      if (!isActive() || typeof fn !== 'function') return noop
      store.contexts.push(fn)
      return () => rmItem(store.contexts, fn)
    },
    rule: (/** @type {unknown} */ fn) => {
      requirePerm('llm', 'ctx.rule')
      if (!isActive()) return noop
      store.rules.push(fn)
      return () => rmItem(store.rules, fn)
    },
    ask: async (/** @type {string | DynRec} */ opts) => {
      requirePerm('llm', 'ctx.ask'); requireActive('ctx.ask')
      if (!host.ask) throw new Error('当前宿主不支持 ask')
      return host.ask(typeof opts === 'string' ? { text: opts, module: `ext:${id}` } : { ...opts, module: `ext:${id}` })
    },
    route: (/** @type {string} */ subpath, /** @type {(req: unknown, res: unknown) => Promise<unknown> | unknown} */ handler) => {
      requirePerm('routes', 'ctx.route')
      if (!isActive() || typeof handler !== 'function') return noop
      const fullPath = normalizeExtRoutePath(id, subpath)
      if (routes.has(fullPath)) throw new Error(`扩展路由已存在：${fullPath}`)
      const entry = {
        id,
        handler: async (/** @type {unknown} */ req, /** @type {unknown} */ res) => {
          if (!isActive()) return { ok: false, message: `扩展「${id}」未运行` }
          try { return await withTimeout(handler(req, res), TOOL_TIMEOUT_MS, `扩展「${id}」路由 ${fullPath}`) }
          catch (err) { recordError(`路由 ${subpath}`, err); return { ok: false, message: err instanceof Error ? err.message : String(err) } }
        },
      }
      routes.set(fullPath, entry)
      const clear = () => { if (routes.get(fullPath) === entry) routes.delete(fullPath) }
      track(clear)
      return () => { clear(); rmItem(store.offs, clear) }
    },
    action: (/** @type {string} */ actionId, /** @type {(payload?: DynRec) => Promise<unknown> | unknown} */ handler) => {
      if (!isActive() || typeof handler !== 'function') return noop
      const aid = String(actionId || '').trim()
      if (!aid) throw new Error('ctx.action 缺少 actionId')
      store.actions.set(aid, handler)
      return () => { if (store.actions.get(aid) === handler) store.actions.delete(aid) }
    },
  }

  Object.defineProperty(ctxObj, 'mind', { enumerable: true, get: getMindApi })
  return /** @type {import('../../types/kith-extensions.d.ts').ExtensionContext} */ (Object.freeze(ctxObj))
}
