// @ts-check
// 原生内置能力宿主：静态直接装配 9 个通用能力与 7 个 QQ 平台特性，零磁盘扫描、零动态 import、零轮询。
// 保留干净的 hooks/extension 接缝（claim/filter/filterSync/commands/dshTools/addTool/addDshTool），供 M5-C1 扩展引擎直接挂载。

import { BUILTINS } from '../modules/index.js'
import { QQ_FEATURES } from '../channels/qq/features/index.js'
import { createFeatureApi } from './builtin-feature-api.js'

/** 扩展接口版本号（对外冻结契约，overview / bridge 依赖）。 */
export const API_VERSION = 1

/**
 * @typedef {Record<string, unknown>} DynRec
 * @typedef {import('../../types/kith-features.d.ts').BuiltinFeatureDef} BuiltinFeatureDef
 * @typedef {import('../../types/kith-features.d.ts').FeatureStatusItem} FeatureStatusItem
 * @typedef {import('./builtin-feature-api.js').FeatureRec} FeatureRec
 * @typedef {ReturnType<typeof createBuiltinFeatures>} BuiltinFeatures
 * @param {{
 *   ctx: DynRec,
 *   core: Parameters<typeof createFeatureApi>[0]['core'] & { bridge?: { refresh?: () => void } },
 *   getConfig: () => DynRec & { debug?: boolean, ownerQQ?: string, platforms?: Record<string, DynRec> },
 *   setConfig: (cfg: DynRec) => void,
 *   logger: import('../../types/kith-core.d.ts').LoggerFactory,
 *   version?: string,
 *   features?: BuiltinFeatureDef[],
 * }} o
 */
export function createBuiltinFeatures({
  ctx, core, getConfig, setConfig, logger,
  features = /** @type {BuiltinFeatureDef[]} */ ([...BUILTINS, ...QQ_FEATURES]),
}) {
  const log = logger.child('features')
  const defs = new Map(features.map((d) => [d.id, d]))
  /** @type {import('./builtin-feature-api.js').FeatureState} */
  const state = { live: new Map(), routes: new Map(), listeners: new Map(), errors: new Map() }
  /** @type {unknown[]} */
  const extraTools = []
  /** @type {Array<DynRec & { module: string }>} */
  const extraDshTools = []
  let generation = 0
  let booted = false
  let disposed = false

  /** @param {() => unknown} fn */
  function cleanup(fn) {
    const failed = (/** @type {unknown} */ error) => log.warn('内置能力清理失败：', error instanceof Error ? error.message : String(error))
    try { Promise.resolve(fn()).catch(failed) } catch (error) { failed(error) }
  }

  /** @param {string} event @param {...unknown} args */
  function emit(event, ...args) {
    if (disposed) return
    for (const { fn } of state.listeners.get(event) || []) {
      try {
        const r = fn(...args)
        if (r && typeof r === 'object' && 'catch' in r && typeof r.catch === 'function') r.catch(() => {})
      } catch {}
    }
  }
  /** @param {string} event @param {...unknown} args */
  async function claim(event, ...args) {
    if (disposed) return false
    for (const { fn } of state.listeners.get(event) || []) { try { if (await fn(...args)) return true } catch {} }
    return false
  }
  /** @template T @param {string} event @param {T} value @param {...unknown} args @returns {Promise<T | null>} */
  async function filter(event, value, ...args) {
    /** @type {unknown} */
    let v = value
    if (disposed) return /** @type {T} */ (v)
    for (const { fn } of state.listeners.get(event) || []) {
      try { const r = await fn(v, ...args); if (r === null) return null; if (r !== undefined) v = r } catch {}
    }
    return /** @type {T} */ (v)
  }
  /** @template T @param {string} event @param {T} value @param {...unknown} args @returns {T | null} */
  function filterSync(event, value, ...args) {
    /** @type {unknown} */
    let v = value
    if (disposed) return /** @type {T} */ (v)
    for (const { fn } of state.listeners.get(event) || []) {
      try {
        const r = fn(v, ...args)
        if (r && typeof r === 'object' && 'then' in r && typeof r.then === 'function') continue
        if (r === null) return null
        if (r !== undefined) v = r
      } catch {}
    }
    return /** @type {T} */ (v)
  }

  const { makeApi, remove, note, exportsOf } = createFeatureApi({
    state, isDisposed: () => disposed, logger, getConfig, setConfig, core, ctx, emit, cleanup,
  })

  /** @param {BuiltinFeatureDef} def */
  function platformAllowed(def) {
    const wanted = Array.isArray(def?.platforms) ? def.platforms.filter(Boolean) : []
    if (!wanted.length || !core?.channels?.get) return true
    const cfg = getConfig()
    const platforms = cfg?.platforms && typeof cfg.platforms === 'object' ? cfg.platforms : {}
    return wanted.some((p) => Boolean(core.channels?.get?.(String(p))) && platforms[String(p)]?.enabled !== false)
  }

  /** @param {FeatureRec} rec */
  function stopRec(rec) {
    rec.stopped = true
    for (let i = rec.offs.length - 1; i >= 0; i--) cleanup(rec.offs[i])
    rec.offs.length = 0
    for (const [ev, list] of state.listeners) {
      const next = list.filter((x) => x.id !== rec.id)
      if (next.length) state.listeners.set(ev, next)
      else state.listeners.delete(ev)
    }
    for (const [path, route] of state.routes) {
      if (route.id === rec.id) state.routes.delete(path)
    }
    state.live.delete(rec.id)
  }

  /** @param {BuiltinFeatureDef} def */
  function startOne(def) {
    if (disposed || !def?.id || typeof def.setup !== 'function' || !platformAllowed(def)) return
    /** @type {FeatureRec} */
    const rec = {
      id: def.id, def, exports: null, tools: [], rules: [], contexts: [],
      offs: [], errors: [], startedAt: Date.now(), stopped: false,
    }
    state.live.set(def.id, rec)
    state.errors.delete(def.id)
    try {
      const api = makeApi(def.id, rec)
      const exported = def.setup(/** @type {import('../../types/kith-features.d.ts').FeatureApi} */ (/** @type {unknown} */ (api)))
      rec.exports = exported && typeof exported === 'object' ? /** @type {DynRec} */ (exported) : null
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      stopRec(rec)
      state.errors.set(def.id, msg)
      log.warn(`内置能力「${def.id}」启动失败：`, msg)
    }
  }

  /** 启动所有原生内置能力（幂等，无磁盘扫描与定时轮询）。 */
  function boot() {
    if (disposed || booted) return Promise.resolve()
    booted = true
    for (const def of features) startOne(def)
    generation += 1
    core.bridge?.refresh?.()
    return Promise.resolve()
  }

  /** 彻底停止全部内置能力并释放定时器、路由、事件监听与心智注册。 */
  function dispose() {
    if (disposed) return
    disposed = true
    const records = [...state.live.values()]
    for (let i = records.length - 1; i >= 0; i--) stopRec(records[i])
    state.live.clear()
    state.routes.clear()
    state.listeners.clear()
    state.errors.clear()
    extraTools.length = 0
    extraDshTools.length = 0
    generation += 1
  }

  /** @param {unknown} where */
  function buildTools(where) {
    /** @type {Array<{ name: string } & DynRec>} */
    const out = []
    const names = new Set()
    /** @param {string} ownerId @param {unknown} b */
    const collect = (ownerId, b) => {
      let r
      try { r = typeof b === 'function' ? b(where) : b } catch (error) { note(ownerId, '生成工具', error); return }
      for (const t of /** @type {Array<{ name?: string } | null | undefined>} */ ([]).concat(r || [])) {
        if (!t?.name) continue
        if (names.has(t.name)) { log.debug(`工具 ${t.name} 重名，跳过「${ownerId}」的注册`); continue }
        names.add(t.name)
        out.push(/** @type {{ name: string } & DynRec} */ (t))
      }
    }
    for (const rec of state.live.values()) for (const b of rec.tools) collect(rec.id, b)
    for (const b of extraTools) collect('@ext', b)
    return out
  }

  /** @param {string} kind */
  function rules(kind) {
    /** @type {string[]} */
    const out = []
    for (const rec of state.live.values()) {
      for (const fn of rec.rules) {
        try {
          const t = typeof fn === 'function' ? fn(kind, getConfig()) : fn
          for (const line of /** @type {unknown[]} */ ([]).concat(t || [])) if (line) out.push(String(line))
        } catch {}
      }
    }
    return out
  }
  /** @param {unknown} args */
  function contextFor(args) {
    /** @type {string[]} */
    const parts = []
    for (const rec of state.live.values()) for (const fn of rec.contexts) { try { const t = fn(args); if (t) parts.push(String(t)) } catch {} }
    return parts.join('\n\n')
  }
  /** @param {string} path @param {unknown} req @param {unknown} res */
  async function handle(path, req, res) {
    const r = state.routes.get(path)
    if (!r || !state.live.has(r.id)) return { ok: false, message: '这个接口对应的内置能力当前未启用或不存在', featureOff: true, moduleOff: true }
    return r.handler(req, res)
  }

  /** @param {FeatureRec} rec */
  function toolNamesOf(rec) {
    if (Array.isArray(rec.toolNamesCache)) return rec.toolNamesCache
    /** @type {string[]} */
    const names = []
    for (const b of rec.tools) {
      try {
        const r = typeof b === 'function' ? b({ chat: { chatId: 'private:0', kind: 'private', userId: '0' }, level: 'full', sessionId: '' }) : b
        for (const t of /** @type {Array<{ name?: string } | null | undefined>} */ ([]).concat(r || [])) if (t?.name) names.push(t.name)
      } catch {}
    }
    rec.toolNamesCache = names
    return names
  }

  /** 返回精简内置能力状态列表（不含任何 fork/user/outdated/community 历史字段）。 @returns {FeatureStatusItem[]} */
  function status() {
    return [...defs.values()].map((def) => {
      const rec = state.live.get(def.id)
      const routes = [...state.routes.entries()].filter(([, r]) => r.id === def.id).map(([p]) => p)
      return {
        id: def.id, name: String(def.name || def.id), description: String(def.description || ''),
        version: String(def.version || ''), running: rec ? 'builtin' : null, enabled: Boolean(rec),
        tab: String(def.tab || ''),
        platform: String(def.platform || (Array.isArray(def.platforms) && def.platforms.length ? def.platforms[0] : '')),
        platformFeature: Boolean(def.platformFeature || (Array.isArray(def.platforms) && def.platforms.length > 0)),
        tools: rec ? toolNamesOf(rec) : [], routes, error: state.errors.get(def.id) || '',
        errors: rec ? [...rec.errors] : [], startedAt: rec ? rec.startedAt : 0,
      }
    })
  }

  /** @param {string} event @param {(...a: unknown[]) => unknown} fn */
  function listen(event, fn) {
    if (disposed) return () => {}
    const item = { id: '@core', fn }
    state.listeners.set(event, [...(state.listeners.get(event) || []), item])
    return () => {
      const next = (state.listeners.get(event) || []).filter((x) => x !== item)
      if (next.length) state.listeners.set(event, next)
      else state.listeners.delete(event)
    }
  }

  /** 动态挂入扩展工具构造器（供后续扩展引擎及测试探针使用）。 @param {unknown} builder */
  function addTool(builder) {
    if (disposed) return () => {}
    extraTools.push(builder)
    generation += 1
    return () => { remove(extraTools, builder); generation += 1 }
  }

  /** 动态挂入宿主全局工具（供后续扩展引擎及桥接单测使用）。 @param {DynRec} tool @param {string} [ownerId] */
  function addDshTool(tool, ownerId = '@ext') {
    if (disposed) return () => {}
    const item = { ...tool, module: ownerId }
    extraDshTools.push(item)
    core.bridge?.refresh?.()
    return () => { remove(extraDshTools, item); core.bridge?.refresh?.() }
  }

  return {
    boot, dispose, status, use: exportsOf,
    has: (/** @type {string} */ id) => state.live.has(id),
    running: (/** @type {string} */ id) => (state.live.has(id) ? 'builtin' : null),
    generation: () => generation,
    capabilitiesOf: (/** @type {string} */ _id) => /** @type {string[]} */ ([]),
    emit, claim, filter, filterSync, listen, buildTools, contextFor, rules,
    commands: () => /** @type {Array<DynRec & { name: string, run: (...a: unknown[]) => unknown }>} */ ([]),
    dshTools: () => [...extraDshTools],
    addTool, addDshTool,
    builtinOff: () => new Set([...defs.keys()].filter((id) => !state.live.has(id))),
    handle,
    hasRoute: (/** @type {string} */ path) => state.routes.has(path),
    routeAccess: (/** @type {string} */ path) => state.routes.get(path)?.access || null,
  }
}
