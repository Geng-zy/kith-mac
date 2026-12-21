// @ts-check
// 原生内置能力 API 构造与 core 边界隔离（三审 #177：原型链斩断、QR 隔离、只读配置快照）。

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir } from '../core/store.js'
import { scopeQrForModule } from '../core/qr.js'

/** @typedef {Record<string, unknown>} DynRec */

/** @param {unknown} v @returns {v is DynRec} */
const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v))

/**
 * 安全的递归对象合并（过滤原型污染键，避免引用别名）。
 * @param {unknown} base
 * @param {unknown} over
 * @returns {DynRec | unknown}
 */
export function deepMerge(base, over) {
  if (!isObj(over)) return over === undefined ? base : over
  const out = { ...(isObj(base) ? base : {}) }
  for (const [k, v] of Object.entries(over)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue
    out[k] = isObj(v) ? deepMerge(isObj(out[k]) ? out[k] : {}, v) : v
  }
  return out
}

/**
 * 给单个内置能力封装隔离的 core 视图：hub 为白名单副本、绑定能力专属子会话委派、隐藏控制面字段并斩断原型链（#177）。
 * @param {DynRec & { hub?: DynRec & { subagentFor?: (id: string) => (...a: unknown[]) => unknown }, qr?: unknown, getConfig?: () => unknown }} core
 * @param {string} id
 */
export function scopeCoreForFeature(core, id) {
  if (!core || !core.hub || typeof core.hub !== 'object') return {}
  const hub = core.hub
  /** @type {DynRec} */
  const scopedHub = {}
  for (const name of Object.getOwnPropertyNames(hub)) {
    if (name === 'runSubagentTurn' || name === 'subagentFor') continue
    const d = Object.getOwnPropertyDescriptor(hub, name)
    if (!d) continue
    if (typeof d.get === 'function') {
      Object.defineProperty(scopedHub, name, { enumerable: true, configurable: true, get: () => hub[name] })
    } else if (typeof d.value === 'function') {
      const fn = /** @type {(...args: unknown[]) => unknown} */ (d.value)
      Object.defineProperty(scopedHub, name, { enumerable: true, configurable: true, value: (/** @type {unknown[]} */ ...args) => fn.apply(hub, args) })
    } else {
      Object.defineProperty(scopedHub, name, { enumerable: true, configurable: true, get: () => hub[name], set: (v) => { hub[name] = v } })
    }
  }
  if (typeof hub.subagentFor === 'function') {
    const subagentFor = hub.subagentFor
    Object.defineProperty(scopedHub, 'runSubagentTurn', {
      enumerable: true,
      configurable: true,
      value: (/** @type {string} */ name, /** @type {string} */ title, /** @type {string} */ prompt, /** @type {DynRec} */ opts = {}) => subagentFor(id)(name, title, prompt, opts),
    })
  }
  const scopedQr = scopeQrForModule(/** @type {Parameters<typeof scopeQrForModule>[0]} */ (core.qr), id)
  const getConfigSafe = () => structuredClone(core.getConfig?.())
  const hidden = new Set(['modules', 'features', 'mindFor', 'setConfig'])
  return new Proxy(core, {
    get(target, key, recv) {
      if (key === 'hub') return scopedHub
      if (key === 'qr') return scopedQr
      if (typeof key === 'string' && hidden.has(key)) return undefined
      if (key === 'getConfig') return getConfigSafe
      return Reflect.get(target, key, recv)
    },
    getOwnPropertyDescriptor(target, key) {
      if (key === 'hub') return { value: scopedHub, enumerable: true, configurable: true, writable: false }
      if (key === 'qr') return scopedQr ? { value: scopedQr, enumerable: true, configurable: true, writable: false } : undefined
      if (key === 'getConfig') return { value: getConfigSafe, enumerable: true, configurable: true, writable: false }
      if (typeof key === 'string' && hidden.has(key)) return undefined
      return Reflect.getOwnPropertyDescriptor(target, key)
    },
    ownKeys(target) {
      return Reflect.ownKeys(target).filter((key) => typeof key !== 'string' || !hidden.has(key))
    },
    has(target, key) {
      return key === 'hub'
        || (key === 'qr' && Boolean(scopedQr))
        || ((typeof key !== 'string' || !hidden.has(key)) && Reflect.has(target, key))
    },
    getPrototypeOf() { return null },
  })
}

/**
 * @typedef {{
 *   id: string, def: import('../../types/kith-features.d.ts').BuiltinFeatureDef, exports: DynRec | null,
 *   tools: unknown[], toolNamesCache?: string[], rules: unknown[], contexts: Array<(args: unknown) => unknown>,
 *   offs: Array<() => unknown>, errors: Array<{ at: number, label: string, message: string }>,
 *   startedAt: number, stopped: boolean,
 * }} FeatureRec
 * @typedef {{
 *   live: Map<string, FeatureRec>,
 *   routes: Map<string, { id: string, handler: (...a: unknown[]) => unknown, access: string | null }>,
 *   listeners: Map<string, Array<{ id: string, fn: (...a: unknown[]) => unknown }>>,
 *   errors: Map<string, string>,
 * }} FeatureState
 * @param {{
 *   state: FeatureState, isDisposed: () => boolean, logger: import('../../types/kith-core.d.ts').LoggerFactory,
 *   getConfig: () => DynRec & { debug?: boolean, ownerQQ?: string }, setConfig: (c: DynRec) => void,
 *   core: DynRec & {
 *     mindFor?: (id: string, source: string) => (DynRec & { offer: (a: unknown) => () => void }) | null,
 *     hub: { sendBackground?: (chatId: string, segs: unknown[], note?: string) => Promise<unknown>, sendText: (chatId: string, text: string, replyTo?: unknown) => Promise<unknown>, subagentFor?: (id: string) => (...a: unknown[]) => unknown } & DynRec,
 *     qr?: unknown, ask: (opts: DynRec) => Promise<unknown>,
 *     channels?: { of?: (ref: string) => unknown, get?: (platform: string) => unknown, can?: (ref: string, cap: string) => boolean, require?: (ref: string, cap: string, reason?: string) => unknown },
 *     getConfig?: () => unknown,
 *   },
 *   ctx: unknown, emit: (event: string, ...args: unknown[]) => void, cleanup: (fn: () => unknown) => void,
 * }} deps
 */
export function createFeatureApi({ state, isDisposed, logger, getConfig, setConfig, core, ctx, emit, cleanup }) {
  const { live, listeners, routes } = state
  const log = logger.child('features')
  const noop = () => {}

  /** @template T @param {T[]} list @param {T} item */
  function remove(list, item) {
    const i = list.indexOf(item)
    if (i >= 0) list.splice(i, 1)
  }

  /** @param {string} id @param {string} label @param {unknown} error */
  function note(id, label, error) {
    const message = String(error instanceof Error ? error.message : error).slice(0, 500)
    const rec = live.get(id)
    if (rec) {
      rec.errors.unshift({ at: Date.now(), label, message })
      rec.errors.length = Math.min(rec.errors.length, 8)
    }
    log.warn(`内置能力「${id}」${label}出错：`, message)
  }

  /** @param {string} id */
  const exportsOf = (id) => live.get(id)?.exports ?? null

  /** 为单个内置能力构造最小 22 成员 FeatureApi。 @param {string} id @param {FeatureRec} rec */
  function makeApi(id, rec) {
    const flog = logger.child(id)
    const active = () => !isDisposed() && !rec.stopped && live.get(id) === rec

    /** @template {(...args: never[]) => unknown} F @param {string} label @param {F} fn @returns {F} */
    const writable = (label, fn) => /** @type {F} */ (/** @type {unknown} */ ((/** @type {unknown[]} */ ...args) => {
      if (!active()) {
        const error = new Error(`内置能力「${id}」已停止，不能调用 ${label}`)
        flog.warn(error.message)
        throw error
      }
      return Reflect.apply(fn, undefined, args)
    }))

    /** @param {string} label @param {(...args: unknown[]) => unknown} fn */
    const guard = (label, fn) => (/** @type {unknown[]} */ ...args) => {
      if (!active()) return undefined
      try {
        const r = fn(...args)
        if (r && typeof r === 'object' && 'then' in r && typeof r.then === 'function') {
          return /** @type {Promise<unknown>} */ (r).catch((/** @type {unknown} */ error) => { note(id, label, error); throw error })
        }
        return r
      } catch (error) {
        note(id, label, error)
        throw error
      }
    }

    /** @param {unknown} off */
    const track = (off) => {
      if (typeof off === 'function') {
        const offFn = /** @type {() => unknown} */ (off)
        if (active()) rec.offs.push(offFn)
        else cleanup(offFn)
      }
      return off
    }

    const scopedCore = scopeCoreForFeature(core, id)
    const mindRaw = typeof core.mindFor === 'function' ? core.mindFor(id, 'builtin') : null
    const mind = mindRaw ? Object.freeze({ ...mindRaw, offer: (/** @type {unknown} */ a) => (active() ? track(mindRaw.offer(a)) : noop) }) : null

    return {
      core: scopedCore,
      config: () => structuredClone(getConfig()),
      setConfig: writable('setConfig', (/** @type {unknown} */ patch) => {
        const cur = structuredClone(getConfig())
        const next = typeof patch === 'function' ? patch(cur) : /** @type {DynRec} */ (deepMerge(cur, patch))
        return setConfig(next)
      }),
      dsh: ctx,
      log: flog,
      dataDir: (/** @type {string[]} */ ...parts) => {
        const d = dataDir('modules-data', id)
        mkdirSync(d, { recursive: true })
        return join(d, ...parts)
      },
      isOwner: (/** @type {unknown} */ userId) => String(userId) === String(getConfig().ownerQQ),
      tool: (/** @type {unknown} */ builder) => {
        if (!active()) return noop
        delete rec.toolNamesCache
        rec.tools.push(builder)
        return () => { delete rec.toolNamesCache; remove(rec.tools, builder) }
      },
      rule: (/** @type {unknown} */ fn) => {
        if (!active()) return noop
        rec.rules.push(fn)
        return () => remove(rec.rules, fn)
      },
      route: (/** @type {string} */ path, /** @type {(...a: unknown[]) => unknown} */ handler, /** @type {{ access?: string | null }} */ options = {}) => {
        if (!active()) return noop
        if (options.access != null && options.access !== 'panel') throw new Error('路由 access 只支持 panel')
        const full = '/kith/api' + (String(path).startsWith('/') ? path : '/' + path)
        const cur = routes.get(full)
        if (cur && cur.id !== id && live.has(cur.id)) throw new Error(`接口 ${full} 已经被「${cur.id}」占了`)
        const route = { id, handler: guard(`接口 ${path}`, handler), access: options.access || null }
        routes.set(full, route)
        return track(() => { if (routes.get(full) === route) routes.delete(full) })
      },
      context: (/** @type {(args: unknown) => unknown} */ fn) => {
        if (!active()) return noop
        rec.contexts.push(fn)
        return () => remove(rec.contexts, fn)
      },
      every: (/** @type {number} */ ms, /** @type {() => unknown} */ fn, label = '定时任务') => {
        if (!active()) return noop
        const t = setInterval(() => {
          if (!active() || getConfig().debug) return
          Promise.resolve().then(() => { if (active()) return fn() }).catch((error) => note(id, label, error))
        }, Math.max(1000, Number(ms) || 60_000))
        t.unref?.()
        return track(() => clearInterval(t))
      },
      on: (/** @type {string} */ event, /** @type {(...a: unknown[]) => unknown} */ fn) => {
        if (!active()) return noop
        const item = { id, fn: guard(`事件 ${event}`, fn) }
        const list = listeners.get(event) || []
        list.push(item)
        listeners.set(event, list)
        const off = () => {
          const next = (listeners.get(event) || []).filter((x) => x !== item)
          if (next.length) listeners.set(event, next)
          else listeners.delete(event)
        }
        track(off)
        return off
      },
      emit: writable('emit', (/** @type {string} */ event, /** @type {unknown[]} */ ...args) => emit(event, ...args)),
      onDispose: (/** @type {() => unknown} */ fn) => track(fn),
      use: (/** @type {string} */ other) => exportsOf(other),
      can: (/** @type {string} */ ref, /** @type {string} */ cap) => Boolean(core.channels?.can?.(String(ref || ''), String(cap || ''))),
      require: (/** @type {string} */ ref, /** @type {string} */ cap, /** @type {string} */ reason = '') => {
        const chApi = core.channels
        if (typeof chApi?.require === 'function') return chApi.require(String(ref || ''), String(cap || ''), reason)
        if (!chApi?.can?.(String(ref || ''), String(cap || ''))) {
          throw Object.assign(new Error(`平台暂不支持能力「${cap}」${reason ? '：' + reason : ''}`), {
            name: 'FeatureUnavailableError', platform: String(ref || '').split(':')[0] || '未知平台', capability: String(cap || ''), reason: String(reason || ''),
          })
        }
        return chApi.of?.(String(ref || '')) || chApi.get?.(String(ref || '')) || null
      },
      ask: writable('ask', (/** @type {string | DynRec} */ opts) => core.ask(typeof opts === 'string' ? { text: opts, module: id } : { ...opts, module: id })),
      sendText: writable('sendText', (/** @type {string} */ chatId, /** @type {unknown} */ text) => core.hub.sendBackground
        ? core.hub.sendBackground(String(chatId), [{ type: 'text', data: { text: String(text ?? '') } }], `[${id}]`)
        : core.hub.sendText(String(chatId), String(text ?? ''))),
      reply: writable('reply', (/** @type {{ chatId: unknown, kind?: string, messageId?: unknown }} */ msg, /** @type {unknown} */ text) => core.hub.sendBackground
        ? core.hub.sendBackground(String(msg.chatId), [{ type: 'text', data: { text: String(text ?? '') } }, ...(msg.kind === 'group' && msg.messageId ? [{ type: 'reply', data: { id: String(msg.messageId) } }] : [])], `[${id}]`)
        : core.hub.sendText(String(msg.chatId), String(text ?? ''), msg.kind === 'group' ? msg.messageId : undefined)),
      mind,
    }
  }

  return { makeApi, remove, note, exportsOf }
}
