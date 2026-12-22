// @ts-check
// 扩展运行时隔离分发器（工具/命令/规则/上下文/事件/钩子/子路由）与旧模块目录只读提示。

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { dataDir } from '../core/store.js'
import { assertNoSymlinkEscape, assertSafeRelPath, hashExtensionDir, isValidExtId, mergeSettingValues, parseManifest } from './manifest.js'
import { HOOK_TIMEOUT_MS, normalizeExtTool, withTimeout } from './context.js'

/** @typedef {Record<string, unknown>} DynRec */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtRecord} ExtRecord */

/**
 * 只读检测历史 `~/.dsh/plugins-data/kith/modules/` 是否仍有残留文件（绝不自动删除或修改）。
 * @param {string} [overrideDir]
 */
export function readLegacyModulesNotice(overrideDir) {
  const dir = overrideDir ? resolve(overrideDir) : dataDir('modules')
  if (!existsSync(dir)) return { exists: false, dir, count: 0, names: /** @type {string[]} */ ([]) }
  try {
    const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort()
    return { exists: names.length > 0, dir, count: names.length, names: names.slice(0, 30) }
  } catch {
    return { exists: false, dir, count: 0, names: /** @type {string[]} */ ([]) }
  }
}

/**
 * 生成可直接运行的扩展脚手架文件内容。
 * @param {string} id
 * @param {string} name
 * @param {string} description
 */
export function scaffoldExtensionFiles(id, name, description) {
  const manifest = {
    id,
    name: name || id,
    version: '0.1.0',
    description: description || '自定义 Kith 扩展',
    entry: 'index.mjs',
    permissions: ['tools', 'commands'],
    settings: [{ key: 'greeting', label: '招呼语', type: 'string', default: '你好呀', description: '示例配置项' }],
    actions: [{ id: 'ping', label: '测试动作', description: '验证扩展是否正常运行' }],
  }
  const indexCode = [
    `// Kith 用户扩展：${manifest.name}`,
    'export function setup(ctx) {',
    '  ctx.tool({',
    "    name: 'echo',",
    "    description: '返回带有扩展招呼语的示例文本',",
    "    properties: { text: { type: 'string', description: '要回显的文本' } },",
    "    required: ['text'],",
    "    execute: async ({ text }) => ({ ok: true, message: `${ctx.config().greeting || '你好'}：${String(text || '')}` }),",
    '  })',
    "  ctx.action('ping', () => ({ ok: true, message: `${ctx.id} 运行正常` }))",
    '}',
    '',
  ].join('\n')
  return { manifest: JSON.stringify(manifest, null, 2) + '\n', indexCode }
}

/**
 * 安全读取已信任且声明 `ui` 权限的扩展 HTML 文件（供沙箱 iframe 渲染）。
 * @param {string} rootDir
 * @param {import('../../types/kith-core.d.ts').ExtensionsConfig} cfg
 * @param {string} id
 */
export function readTrustedUiHtml(rootDir, cfg, id) {
  const cleanId = String(id || '').trim()
  if (!isValidExtId(cleanId)) return { ok: false, message: '扩展 ID 非法' }
  if (cfg.safeMode) return { ok: false, message: '扩展安全模式已开启，已暂停界面加载' }
  const trust = Object.hasOwn(cfg.trusted, cleanId) ? cfg.trusted[cleanId] : null
  const dir = join(rootDir, cleanId)
  if (!trust || !trust.enabled || !existsSync(dir)) return { ok: false, message: `扩展「${cleanId}」未启用、尚未信任或不存在` }
  try {
    assertNoSymlinkEscape(rootDir, dir, true)
    const manifest = parseManifest(dir, cleanId)
    if (!manifest.permissions.includes('ui') || !manifest.ui) return { ok: false, message: `扩展「${cleanId}」未声明 ui 权限或界面文件` }
    if (hashExtensionDir(dir) !== trust.hash) return { ok: false, message: `扩展「${cleanId}」代码已变动，请先重新信任` }
    const { abs } = assertSafeRelPath(dir, manifest.ui, 'ui', { mustExist: true, extAllow: ['.html'] })
    return { ok: true, id: cleanId, html: readFileSync(abs, 'utf8') }
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * 创建全部运行时隔离分发函数（所有扩展回调均带超时与异常隔离，fail-open 绝不拖垮主对话）。
 * @param {{
 *   records: Map<string, ExtRecord>,
 *   routes: Map<string, { id: string, handler: (req: unknown, res: unknown) => Promise<unknown> }>,
 *   getConfig: () => import('../../types/kith-core.d.ts').ConfigObject,
 *   isDisposed: () => boolean,
 *   recordError: (rec: ExtRecord, label: string, err: unknown) => void,
 * }} deps
 */
export function createExtensionDispatchers({ records, routes, getConfig, isDisposed, recordError }) {
  return {
    /** @param {unknown} where @param {Set<string>} [builtinNames] */
    buildTools: (where, builtinNames = new Set()) => {
      /** @type {Array<{ name: string } & DynRec>} */
      const out = []
      const seen = new Set(builtinNames)
      for (const rec of records.values()) {
        for (const entry of rec.store?.tools || []) {
          try {
            const raw = typeof entry === 'function' ? entry(where) : entry
            for (const item of /** @type {unknown[]} */ ([]).concat(raw || [])) {
              const t = typeof entry === 'function'
                ? normalizeExtTool(rec.id, item, () => !isDisposed() && !rec.stopped && Boolean(rec.store), (l, e) => recordError(rec, l, e), (n) => seen.has(n))
                : /** @type {({ name: string } & DynRec) | null} */ (item)
              if (!t?.name || seen.has(t.name)) continue
              seen.add(t.name)
              out.push(t)
            }
          } catch (err) {
            recordError(rec, '生成工具', err)
          }
        }
      }
      return out
    },
    dshTools: () => [...records.values()].flatMap((r) => r.store?.dshTools || []),
    commands: () => [...records.values()].flatMap((r) => r.store?.commands || []),
    /** @param {string} kind */
    rules: (kind) => {
      /** @type {string[]} */
      const out = []
      const allSettings = getConfig()?.extensions?.settings || {}
      for (const rec of records.values()) {
        const extSaved = Object.hasOwn(allSettings, rec.id) ? allSettings[rec.id] : undefined
        const extSettings = mergeSettingValues(rec.manifest, extSaved)
        for (const fn of rec.store?.rules || []) {
          try {
            const r = typeof fn === 'function' ? fn(kind, structuredClone(extSettings)) : fn
            for (const line of /** @type {unknown[]} */ ([]).concat(r || [])) if (line) out.push(String(line))
          } catch (err) {
            recordError(rec, '规则注入', err)
          }
        }
      }
      return out
    },
    /** @param {unknown} args */
    contextFor: (args) => {
      /** @type {string[]} */
      const parts = []
      for (const rec of records.values()) {
        for (const fn of rec.store?.contexts || []) {
          try { const t = fn(args); if (t) parts.push(String(t)) } catch (err) { recordError(rec, '上下文注入', err) }
        }
      }
      return parts.join('\n\n')
    },
    /** @param {string} event @param {...unknown} args */
    emit: (event, ...args) => {
      if (isDisposed()) return
      for (const rec of records.values()) {
        for (const fn of rec.store?.listeners.get(event) || []) {
          withTimeout(Promise.resolve().then(() => fn(...args)), HOOK_TIMEOUT_MS, `事件 ${event}`)
            .catch((err) => recordError(rec, `事件 ${event}`, err))
        }
      }
    },
    /** @param {unknown} msg */
    claimMessage: async (msg) => {
      if (isDisposed()) return false
      for (const rec of records.values()) {
        for (const fn of rec.store?.claimers || []) {
          try { if (await withTimeout(fn(msg), HOOK_TIMEOUT_MS, 'claimMessage')) return true }
          catch (err) { recordError(rec, 'claimMessage', err) }
        }
      }
      return false
    },
    /** @param {string} text @param {unknown} info */
    filterReply: async (text, info) => {
      let cur = text
      if (isDisposed()) return cur
      for (const rec of records.values()) {
        for (const fn of rec.store?.filters.reply || []) {
          try {
            const next = await withTimeout(fn(cur, info), HOOK_TIMEOUT_MS, 'filter(reply)')
            if (typeof next === 'string') cur = next
          } catch (err) { recordError(rec, 'filter(reply)', err) }
        }
      }
      return cur
    },
    /** @param {unknown[]} items @param {unknown} info */
    filterItems: async (items, info) => {
      let cur = items
      if (isDisposed()) return cur
      for (const rec of records.values()) {
        for (const fn of rec.store?.filters.items || []) {
          try {
            const next = await withTimeout(fn(cur, info), HOOK_TIMEOUT_MS, 'filter(items)')
            if (Array.isArray(next)) cur = next
          } catch (err) { recordError(rec, 'filter(items)', err) }
        }
      }
      return cur
    },
    /** @param {'reply' | 'items'} kind */
    hasFilter: (kind) => {
      for (const rec of records.values()) if (rec.store?.filters[kind].length) return true
      return false
    },
    /** @param {string} fullPath */
    hasRoute: (fullPath) => routes.has(fullPath),
    /** @param {string} fullPath @param {unknown} req @param {unknown} res */
    handleRoute: async (fullPath, req, res) => {
      const entry = routes.get(fullPath)
      return entry ? entry.handler(req, res) : { ok: false, message: '扩展接口不存在或对应扩展未运行', extensionOff: true, moduleOff: true }
    },
  }
}
