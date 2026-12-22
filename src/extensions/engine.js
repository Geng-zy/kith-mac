// @ts-check
// 权限化用户扩展引擎：按需扫描（零轮询）、SHA-256 TOFU 信任校验、全局安全模式与管理生命周期。

import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  assertNoSymlinkEscape, assertSafeRelPath, hashExtensionDir, isValidExtId, mergeSettingValues,
  parseManifest, resolveExtensionsDir, safeCopyExtensionDir, validateSettingValues,
} from './manifest.js'
import { createExtensionContext, TOOL_TIMEOUT_MS, withTimeout } from './context.js'
import { createExtensionDispatchers, readLegacyModulesNotice, readTrustedUiHtml, scaffoldExtensionFiles } from './dispatch.js'

const LOAD_TIMEOUT_MS = 10_000

/** @typedef {Record<string, unknown>} DynRec */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtensionManifest} ExtensionManifest */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtensionStatus} ExtensionStatus */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtRuntimeStore} ExtRuntimeStore */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtRecord} ExtRecord */

/** @param {unknown} err */
const errMsg = (err) => (err instanceof Error ? err.message : String(err))

/** @param {import('../../types/kith-extensions.d.ts').ExtensionsEngineDeps} deps */
export function createExtensionsEngine({ extensionsDir, legacyModulesDir, getConfig, setConfig, logger, host }) {
  const rootDir = resolveExtensionsDir(extensionsDir)
  const log = logger.child('extensions')
  /** @type {Map<string, ExtRecord>} */
  const records = new Map()
  /** @type {Map<string, { id: string, handler: (req: unknown, res: unknown) => Promise<unknown> }>} */
  const routes = new Map()
  let generation = 0
  let loadSeq = 0
  let booted = false
  let disposed = false

  const extConfig = () => {
    const raw = getConfig()?.extensions
    return {
      safeMode: Boolean(raw?.safeMode),
      trusted: raw?.trusted && typeof raw.trusted === 'object' ? raw.trusted : {},
      settings: raw?.settings && typeof raw.settings === 'object' ? raw.settings : {},
    }
  }
  /** @param {(next: import('../../types/kith-core.d.ts').ExtensionsConfig) => void} mutate */
  const updateExtConfig = (mutate) => {
    const cur = structuredClone(getConfig()); const ec = extConfig()
    const next = { safeMode: ec.safeMode, trusted: structuredClone(ec.trusted), settings: structuredClone(ec.settings) }
    mutate(next); setConfig({ ...cur, extensions: next })
  }
  /** @param {ExtRecord} rec */
  const stopRec = (rec) => {
    rec.stopped = true; const store = rec.store; rec.store = null
    if (!store) return
    for (let i = store.offs.length - 1; i >= 0; i--) {
      try { store.offs[i]() } catch (err) { log.warn(`扩展「${rec.id}」清理钩子出错：`, errMsg(err)) }
    }
    store.offs.length = 0
    for (const [path, r] of routes) if (r.id === rec.id) routes.delete(path)
    generation += 1; if (store.dshTools.length > 0) host.onToolsChanged?.()
  }
  const activeCommandNames = () => {
    /** @type {Set<string>} */
    const set = new Set()
    for (const rec of records.values()) for (const c of rec.store?.commands || []) { set.add(c.name); for (const a of c.aliases) set.add(a) }
    return set
  }
  /** @param {ExtRecord} rec @param {string} label @param {unknown} err */
  const recordError = (rec, label, err) => { rec.lastError = `${label}：${errMsg(err)}`.slice(0, 400); log.warn(`扩展「${rec.id}」${rec.lastError}`) }

  /** @param {string} id @param {boolean} allowLoad */
  async function syncOne(id, allowLoad) {
    const dir = join(rootDir, id)
    const prev = records.get(id)
    if (prev && allowLoad) stopRec(prev)
    if (!existsSync(dir)) { if (prev) { stopRec(prev); records.delete(id) } return null }
    const cfg = extConfig()
    const trust = Object.hasOwn(cfg.trusted, id) ? cfg.trusted[id] : null
    /** @type {ExtensionManifest | null} */
    let manifest = null
    let hash = ''
    try {
      assertNoSymlinkEscape(rootDir, dir, true)
      manifest = parseManifest(dir, id)
      hash = hashExtensionDir(dir)
    } catch (err) {
      if (prev) stopRec(prev)
      const rec = /** @type {ExtRecord} */ ({ id, dir, manifest: null, hash: '', status: 'error', lastError: errMsg(err), startedAt: 0, stopped: true, store: null })
      records.set(id, rec); return rec
    }
    if (!allowLoad && prev && (prev.store || prev.status === 'error') && prev.hash === hash && !cfg.safeMode && trust?.enabled && trust.hash === hash) {
      prev.manifest = manifest; return prev
    }
    if (prev) stopRec(prev)
    /** @type {ExtensionStatus} */
    const status = cfg.safeMode ? 'safe-mode' : !trust ? 'untrusted' : trust.hash !== hash ? 'changed' : !trust.enabled ? 'disabled' : (allowLoad ? 'enabled' : 'disabled')
    /** @type {ExtRecord} */
    const rec = { id, dir, manifest, hash, status, lastError: '', startedAt: 0, stopped: true, store: null }
    records.set(id, rec)
    if (allowLoad && !disposed && status === 'enabled') await loadRec(rec)
    return rec
  }

  /** @param {ExtRecord} rec */
  async function loadRec(rec) {
    if (!rec.manifest || disposed) return
    const entryAbs = assertSafeRelPath(rec.dir, rec.manifest.entry, 'entry', { mustExist: true }).abs
    /** @type {ExtRuntimeStore} */
    const store = {
      id: rec.id, dir: rec.dir, manifest: rec.manifest, tools: [], dshTools: [], commands: [],
      listeners: new Map(), claimers: [], filters: { reply: [], items: [] }, rules: [], contexts: [], actions: new Map(), offs: [],
    }
    rec.store = store; rec.stopped = false; rec.startedAt = Date.now(); rec.lastError = ''
    const isCurrent = () => !disposed && !rec.stopped && records.get(rec.id) === rec && rec.store === store
    const extCtx = createExtensionContext({
      id: rec.id, dir: rec.dir, manifest: rec.manifest, store, routes, activeCommandNames,
      getConfigValues: () => { const s = extConfig().settings; return mergeSettingValues(rec.manifest, Object.hasOwn(s, rec.id) ? s[rec.id] : undefined) },
      isDebug: () => Boolean(getConfig()?.debug), isActive: isCurrent,
      log: logger.child(`ext:${rec.id}`), host, recordError: (l, e) => recordError(rec, l, e), bumpGeneration: () => { generation += 1 },
    })
    try {
      const mod = /** @type {DynRec} */ (await withTimeout(import(`${pathToFileURL(entryAbs).href}?v=${rec.hash.slice(0, 12)}-${++loadSeq}`), LOAD_TIMEOUT_MS, `加载扩展「${rec.id}」`))
      if (!isCurrent()) return
      const def = mod.default && typeof mod.default === 'object' ? /** @type {DynRec} */ (mod.default) : null
      const setupFn = typeof mod.setup === 'function' ? mod.setup : typeof mod.default === 'function' ? mod.default : typeof def?.setup === 'function' ? def.setup : null
      if (!setupFn) throw new Error('入口文件必须导出 setup(ctx) 或默认函数')
      await withTimeout(/** @type {(c: unknown) => unknown} */ (setupFn)(extCtx), LOAD_TIMEOUT_MS, `初始化扩展「${rec.id}」`)
      if (!isCurrent()) return
      rec.status = 'enabled'; generation += 1
      if (store.dshTools.length) host.onToolsChanged?.()
    } catch (err) {
      if (!isCurrent()) return
      stopRec(rec); rec.status = 'error'; rec.lastError = errMsg(err)
      log.warn(`扩展「${rec.id}」加载失败：`, rec.lastError)
    }
  }

  /** @param {boolean} allowLoad */
  async function scanAll(allowLoad) {
    /** @type {Set<string>} */
    const seen = new Set()
    if (existsSync(rootDir)) {
      let entries = /** @type {import('node:fs').Dirent[]} */ ([])
      try { entries = readdirSync(rootDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) }
      catch (err) { log.warn('扫描扩展目录失败：', errMsg(err)) }
      for (const ent of entries) {
        if (ent.name.startsWith('.') || !isValidExtId(ent.name) || (!ent.isDirectory() && !ent.isSymbolicLink())) continue
        seen.add(ent.name); await syncOne(ent.name, allowLoad)
      }
    }
    for (const id of records.keys()) if (!seen.has(id)) { stopRec(/** @type {ExtRecord} */ (records.get(id))); records.delete(id) }
  }

  /** @param {ExtRecord} rec @returns {import('../../types/kith-extensions.d.ts').ExtensionListItem} */
  const toListItem = (rec) => {
    const cfg = extConfig()
    const trust = Object.hasOwn(cfg.trusted, rec.id) ? cfg.trusted[rec.id] : null
    const saved = Object.hasOwn(cfg.settings, rec.id) ? cfg.settings[rec.id] : undefined
    return {
      id: rec.id, dir: rec.dir, status: rec.status, manifest: rec.manifest,
      hash: rec.hash, trustedHash: trust?.hash || '', enabled: Boolean(trust?.enabled && rec.status === 'enabled'),
      lastError: rec.lastError, startedAt: rec.startedAt, settings: mergeSettingValues(rec.manifest, saved),
      hasUi: Boolean(rec.manifest?.ui && rec.manifest.permissions.includes('ui')),
    }
  }

  const dispatchers = createExtensionDispatchers({ records, routes, getConfig, isDisposed: () => disposed, recordError })

  return {
    rootDir,
    generation: () => generation,
    boot: async () => { if (!disposed && !booted) { booted = true; await scanAll(true) } },
    dispose: () => { if (disposed) return; disposed = true; for (const rec of records.values()) stopRec(rec); records.clear(); routes.clear(); generation += 1 },
    list: async () => {
      await scanAll(false)
      return { ok: true, dir: rootDir, safeMode: extConfig().safeMode, list: [...records.values()].map(toListItem), legacyModulesNotice: readLegacyModulesNotice(legacyModulesDir) }
    },
    create: async ({ id, name, description } = /** @type {{ id?: string, name?: string, description?: string }} */ ({})) => {
      const cleanId = String(id || '').trim()
      if (!isValidExtId(cleanId)) return { ok: false, message: '扩展 ID 须匹配 ^[a-z0-9][a-z0-9-]{1,39}$' }
      try {
        mkdirSync(rootDir, { recursive: true })
        const target = assertNoSymlinkEscape(rootDir, join(rootDir, cleanId), true)
        if (existsSync(target)) return { ok: false, message: `扩展「${cleanId}」已存在` }
        const files = scaffoldExtensionFiles(cleanId, String(name || '').trim(), String(description || '').trim())
        mkdirSync(target, { recursive: true })
        writeFileSync(join(target, 'manifest.json'), files.manifest, 'utf8')
        writeFileSync(join(target, 'index.mjs'), files.indexCode, 'utf8')
        const rec = await syncOne(cleanId, false)
        return { ok: true, message: `已创建扩展脚手架「${cleanId}」（待信任启用）`, item: rec ? toListItem(rec) : null }
      } catch (err) { return { ok: false, message: errMsg(err) } }
    },
    importFromPath: async ({ sourcePath } = /** @type {{ sourcePath?: string }} */ ({})) => {
      const rawSrc = String(sourcePath || '').trim()
      if (!rawSrc) return { ok: false, message: '请提供要导入的扩展目录路径' }
      const srcDir = resolve(rawSrc)
      let st
      try { st = lstatSync(srcDir) } catch { return { ok: false, message: `源目录不存在：${rawSrc}` } }
      if (!st.isDirectory()) return { ok: false, message: '源路径必须是包含 manifest.json 的目录' }
      try {
        const manifest = parseManifest(srcDir)
        mkdirSync(rootDir, { recursive: true })
        const target = assertNoSymlinkEscape(rootDir, join(rootDir, manifest.id), true)
        if (existsSync(target)) return { ok: false, message: `扩展「${manifest.id}」已存在，拒绝覆盖` }
        safeCopyExtensionDir(srcDir, target)
        const rec = await syncOne(manifest.id, false)
        return { ok: true, message: `已导入扩展「${manifest.id}」（默认未信任，请审核权限后信任启用）`, item: rec ? toListItem(rec) : null }
      } catch (err) { return { ok: false, message: errMsg(err) } }
    },
    trust: async ({ id, enable = true } = /** @type {{ id?: string, enable?: boolean }} */ ({})) => {
      const cleanId = String(id || '').trim()
      if (!isValidExtId(cleanId)) return { ok: false, message: '扩展 ID 非法' }
      const dir = join(rootDir, cleanId)
      if (!existsSync(dir)) return { ok: false, message: `扩展「${cleanId}」不存在` }
      try {
        assertNoSymlinkEscape(rootDir, dir, true)
        parseManifest(dir, cleanId)
        const hash = hashExtensionDir(dir)
        updateExtConfig((ec) => { ec.trusted[cleanId] = { hash, enabled: Boolean(enable) } })
        const rec = await syncOne(cleanId, true)
        return { ok: true, message: `已信任扩展「${cleanId}」`, item: rec ? toListItem(rec) : null }
      } catch (err) { return { ok: false, message: errMsg(err) } }
    },
    toggle: async ({ id, enabled } = /** @type {{ id?: string, enabled?: boolean }} */ ({})) => {
      const cleanId = String(id || '').trim()
      if (!isValidExtId(cleanId)) return { ok: false, message: '扩展 ID 非法' }
      const trusted = extConfig().trusted
      const trust = Object.hasOwn(trusted, cleanId) ? trusted[cleanId] : null
      if (!trust) return { ok: false, message: `扩展「${cleanId}」尚未信任，请先信任后再启用` }
      const dir = join(rootDir, cleanId)
      if (!existsSync(dir)) return { ok: false, message: `扩展「${cleanId}」目录不存在` }
      if (enabled) {
        try {
          assertNoSymlinkEscape(rootDir, dir, true)
          if (hashExtensionDir(dir) !== trust.hash) { await syncOne(cleanId, true); return { ok: false, message: `扩展「${cleanId}」代码已变动，请重新审核并信任后再启用` } }
        } catch (err) { return { ok: false, message: errMsg(err) } }
      }
      updateExtConfig((ec) => { if (Object.hasOwn(ec.trusted, cleanId)) ec.trusted[cleanId].enabled = Boolean(enabled) })
      const rec = await syncOne(cleanId, true)
      return { ok: true, message: enabled ? `已启用扩展「${cleanId}」` : `已停用扩展「${cleanId}」`, item: rec ? toListItem(rec) : null }
    },
    reload: async ({ id } = /** @type {{ id?: string }} */ ({})) => {
      if (id != null && String(id).trim() !== '') {
        const cleanId = String(id).trim()
        if (!isValidExtId(cleanId)) return { ok: false, message: '扩展 ID 非法' }
        const rec = await syncOne(cleanId, true)
        return { ok: true, message: `已重载扩展「${cleanId}」`, item: rec ? toListItem(rec) : null }
      }
      await scanAll(true)
      return { ok: true, message: '已重载全部扩展', list: [...records.values()].map(toListItem) }
    },
    saveConfig: async ({ id, values } = /** @type {{ id?: string, values?: unknown }} */ ({})) => {
      const cleanId = String(id || '').trim()
      if (!isValidExtId(cleanId)) return { ok: false, message: '扩展 ID 非法' }
      const rec = records.get(cleanId) || await syncOne(cleanId, false)
      if (!rec?.manifest) return { ok: false, message: `扩展「${cleanId}」清单不可用` }
      try {
        const clean = validateSettingValues(rec.manifest, values)
        updateExtConfig((ec) => { ec.settings[cleanId] = clean })
        return { ok: true, message: `已保存扩展「${cleanId}」配置`, settings: mergeSettingValues(rec.manifest, clean) }
      } catch (err) { return { ok: false, message: errMsg(err) } }
    },
    runAction: async ({ id, action, payload } = /** @type {{ id?: string, action?: string, payload?: DynRec }} */ ({})) => {
      const cleanId = String(id || '').trim()
      const rec = records.get(cleanId)
      if (!rec?.store || rec.status !== 'enabled') return { ok: false, message: `扩展「${cleanId}」未运行` }
      const fn = rec.store.actions.get(String(action || '').trim())
      if (!fn) return { ok: false, message: `扩展「${cleanId}」未注册动作：${action}` }
      try {
        const result = await withTimeout(fn(payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}), TOOL_TIMEOUT_MS, `扩展「${cleanId}」动作 ${action}`)
        return { ok: true, result }
      } catch (err) { recordError(rec, `动作 ${action}`, err); return { ok: false, message: errMsg(err) } }
    },
    remove: async ({ id, confirm } = /** @type {{ id?: string, confirm?: boolean }} */ ({})) => {
      if (confirm !== true) return { ok: false, message: '删除扩展需要显式确认（confirm: true）' }
      const cleanId = String(id || '').trim()
      if (!isValidExtId(cleanId)) return { ok: false, message: '扩展 ID 非法' }
      try {
        const target = assertNoSymlinkEscape(rootDir, join(rootDir, cleanId), true)
        const prev = records.get(cleanId)
        if (prev) { stopRec(prev); records.delete(cleanId) }
        if (existsSync(target)) rmSync(target, { recursive: true, force: true })
        updateExtConfig((ec) => { delete ec.trusted[cleanId]; delete ec.settings[cleanId] })
        return { ok: true, message: `已删除扩展「${cleanId}」` }
      } catch (err) { return { ok: false, message: errMsg(err) } }
    },
    setSafeMode: async (/** @type {boolean} */ enabled) => {
      const next = Boolean(enabled)
      updateExtConfig((ec) => { ec.safeMode = next })
      if (next) { for (const rec of records.values()) { stopRec(rec); if (rec.status !== 'error') rec.status = 'safe-mode' } }
      else await scanAll(true)
      return { ok: true, safeMode: next, message: next ? '已开启扩展安全模式，全部用户扩展已暂停' : '已关闭扩展安全模式并恢复已信任扩展', list: [...records.values()].map(toListItem) }
    },
    readUiHtml: (/** @type {string} */ id) => readTrustedUiHtml(rootDir, extConfig(), id),
    ...dispatchers,
  }
}
