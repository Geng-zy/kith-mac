// @ts-check
// 用户扩展清单解析、路径安全边界（防穿越/软链逃逸/APFS 大小写绕过）与确定性 SHA-256 信任哈希。

import { createHash } from 'node:crypto'
import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'

export const EXT_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/
const ACTION_ID_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/
const SETTING_KEY_RE = /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,59}$/
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

/** @type {ReadonlySet<import('../../types/kith-extensions.d.ts').ExtensionPermission>} */
export const VALID_PERMISSIONS = new Set([
  'tools', 'commands', 'hooks', 'timers', 'media', 'llm', 'mind', 'routes', 'ui',
])
/** @type {ReadonlySet<import('../../types/kith-extensions.d.ts').ExtensionSettingType>} */
const VALID_SETTING_TYPES = new Set(['string', 'number', 'boolean', 'select'])
export const SKIP_HASH_DIRS = new Set(['.data', '.git', 'node_modules'])

/** @typedef {import('../../types/kith-extensions.d.ts').ExtensionManifest} ExtensionManifest */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtensionSettingSchema} ExtensionSettingSchema */
/** @typedef {import('../../types/kith-extensions.d.ts').ExtensionActionSchema} ExtensionActionSchema */

/** @param {string} [override] */
export function resolveExtensionsDir(override) {
  const raw = String(override || process.env.KITH_EXTENSIONS_DIR || '').trim()
  return resolve(raw || join(homedir(), 'Kith', 'extensions'))
}

/** @param {unknown} id @returns {id is string} */
export const isValidExtId = (id) => typeof id === 'string' && EXT_ID_RE.test(id) && !FORBIDDEN_KEYS.has(id)

/** @param {string} p */
const safeLstat = (p) => { try { return lstatSync(p) } catch { return null } }
/** @param {string} p */
const safeRealpath = (p) => { try { return realpathSync.native(p) } catch { return null } }

/** 严格大小写敏感的目录包含校验（配合 realpathSync.native 与同级软链扫描，兼顾 macOS APFS 与 Linux ext4）。 @param {string} target @param {string} root @param {boolean} [strict] */
export function isPathInside(target, root, strict = false) {
  const a = resolve(target)
  const b = resolve(root)
  if (a === b) return !strict
  return a.startsWith(b.endsWith(sep) ? b : b + sep)
}

/** 检查 targetPath 相对 rootDir 是否存在越界软链（含 APFS / Linux ext4 大小写变体防御）。 @param {string} rootDir @param {string} targetPath @param {boolean} [strictInside] */
export function assertNoSymlinkEscape(rootDir, targetPath, strictInside = true) {
  const absRoot = resolve(rootDir)
  const realRoot = safeRealpath(absRoot) || absRoot
  const absTarget = resolve(targetPath)
  if (!isPathInside(absTarget, absRoot, strictInside)) throw new Error(`路径越界：${targetPath} 不在允许目录内`)
  const rel = relative(absRoot, absTarget)
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`路径越界：${targetPath}`)
  let cur = absRoot
  for (const seg of rel.split(sep).filter(Boolean)) {
    const next = join(cur, seg)
    const st = safeLstat(next)
    if (st?.isSymbolicLink()) {
      const rp = safeRealpath(next)
      if (!rp || !isPathInside(rp, realRoot, false)) throw new Error(`拒绝访问越界符号链接：${seg}`)
    } else if (!st) {
      const lower = seg.toLowerCase()
      let entries = /** @type {import('node:fs').Dirent[]} */ ([])
      try { entries = readdirSync(cur, { withFileTypes: true }) } catch {}
      for (const ent of entries) {
        if (ent.name.toLowerCase() === lower && ent.isSymbolicLink()) {
          const rp = safeRealpath(join(cur, ent.name))
          if (!rp || !isPathInside(rp, realRoot, false)) throw new Error(`拒绝访问越界符号链接：${ent.name}`)
        }
      }
    }
    cur = next
  }
  const realTarget = safeRealpath(absTarget)
  if (realTarget && !isPathInside(realTarget, realRoot, strictInside)) {
    throw new Error(`解析后的真实路径越出目录边界：${targetPath}`)
  }
  return absTarget
}

/** @param {string} extDir @param {unknown} relPath @param {string} label @param {{ mustExist?: boolean, extAllow?: string[] }} [opts] */
export function assertSafeRelPath(extDir, relPath, label, opts = {}) {
  const raw = String(relPath ?? '').trim()
  if (!raw || raw.includes('\0') || raw.includes('\\') || isAbsolute(raw) || /^[A-Za-z]:/.test(raw)) {
    throw new Error(`manifest.${label} 必须为扩展目录内的相对路径`)
  }
  const parts = raw.split('/').filter(Boolean)
  if (!parts.length || parts.some((p) => p === '.' || p === '..')) {
    throw new Error(`manifest.${label} 不允许包含 .. 或非法路径段`)
  }
  if (parts.some((p) => SKIP_HASH_DIRS.has(p.toLowerCase()))) {
    throw new Error(`manifest.${label} 不允许指向未纳入哈希校验的保留目录`)
  }
  const cleanRel = parts.join('/')
  const abs = assertNoSymlinkEscape(extDir, resolve(extDir, cleanRel), true)
  const st = safeLstat(abs)
  let targetSt = st
  if (st?.isSymbolicLink()) {
    const rp = safeRealpath(abs)
    const realRoot = safeRealpath(extDir) || resolve(extDir)
    if (!rp || !isPathInside(rp, realRoot, true)) throw new Error(`manifest.${label} 符号链接越界`)
    targetSt = safeLstat(rp)
  }
  if (opts.mustExist && (!targetSt || targetSt.isDirectory())) throw new Error(`manifest.${label} 指向的文件不存在：${cleanRel}`)
  if (opts.extAllow?.length && !opts.extAllow.includes(extname(cleanRel).toLowerCase())) {
    throw new Error(`manifest.${label} 文件扩展名仅允许 ${opts.extAllow.join(' / ')}`)
  }
  return { rel: cleanRel, abs }
}

/** @param {unknown} raw @returns {ExtensionSettingSchema[]} */
function parseSettingsSchema(raw) {
  if (raw == null) return []
  if (!Array.isArray(raw)) throw new Error('manifest.settings 必须是数组')
  /** @type {ExtensionSettingSchema[]} */
  const out = []
  const seen = new Set()
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('manifest.settings 项必须是对象')
    const rec = /** @type {Record<string, unknown>} */ (item)
    const key = String(rec.key || '').trim()
    if (!SETTING_KEY_RE.test(key) || FORBIDDEN_KEYS.has(key) || seen.has(key)) throw new Error(`manifest.settings 字段 key 非法或重复：${key}`)
    seen.add(key)
    const type = /** @type {import('../../types/kith-extensions.d.ts').ExtensionSettingType} */ (String(rec.type || ''))
    if (!VALID_SETTING_TYPES.has(type)) throw new Error(`manifest.settings.${key} 类型不受支持：${type}`)
    /** @type {ExtensionSettingSchema} */
    const schema = { key, label: String(rec.label || key).trim().slice(0, 60), type }
    if (rec.description != null) schema.description = String(rec.description).trim().slice(0, 200)
    if (type === 'select') {
      if (!Array.isArray(rec.options) || !rec.options.length) throw new Error(`manifest.settings.${key} 为 select 时必须提供 options`)
      schema.options = rec.options.map((opt) => {
        if (typeof opt === 'string') return { value: opt, label: opt }
        const o = opt && typeof opt === 'object' ? /** @type {Record<string, unknown>} */ (opt) : {}
        const value = String(o.value ?? '').trim()
        if (!value) throw new Error(`manifest.settings.${key} 存在空 option value`)
        return { value, label: String(o.label || value).trim().slice(0, 60) }
      })
    }
    if (rec.default !== undefined) {
      schema.default = type === 'boolean' ? Boolean(rec.default) : type === 'number' ? (Number.isFinite(Number(rec.default)) ? Number(rec.default) : 0) : String(rec.default)
    }
    out.push(schema)
  }
  return out
}

/** @param {unknown} raw @returns {ExtensionActionSchema[]} */
function parseActionsSchema(raw) {
  if (raw == null) return []
  if (!Array.isArray(raw)) throw new Error('manifest.actions 必须是数组')
  /** @type {ExtensionActionSchema[]} */
  const out = []
  const seen = new Set()
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('manifest.actions 项必须是对象')
    const rec = /** @type {Record<string, unknown>} */ (item)
    const id = String(rec.id || '').trim()
    if (!ACTION_ID_RE.test(id) || seen.has(id)) throw new Error(`manifest.actions id 非法或重复：${id}`)
    seen.add(id)
    out.push({ id, label: String(rec.label || id).trim().slice(0, 60), ...(rec.description != null ? { description: String(rec.description).trim().slice(0, 200) } : {}) })
  }
  return out
}

/** @param {string} extDir @param {string} [expectedId] @returns {ExtensionManifest} */
export function parseManifest(extDir, expectedId) {
  const { abs: manifestPath } = assertSafeRelPath(extDir, 'manifest.json', 'manifest', { mustExist: true })
  /** @type {Record<string, unknown>} */
  let raw
  try {
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('顶层必须是 JSON 对象')
    raw = /** @type {Record<string, unknown>} */ (parsed)
  } catch (err) {
    throw new Error(`manifest.json 解析失败：${err instanceof Error ? err.message : String(err)}`)
  }
  const id = String(raw.id || '').trim()
  if (!isValidExtId(id)) throw new Error(`manifest.id 格式非法（须匹配 ^[a-z0-9][a-z0-9-]{1,39}$）：${id}`)
  if (expectedId && id !== expectedId) throw new Error(`manifest.id（${id}）与目录名（${expectedId}）不一致`)
  const name = String(raw.name || '').trim().slice(0, 80)
  const version = String(raw.version || '').trim().slice(0, 40)
  const description = String(raw.description || '').trim().slice(0, 300)
  if (!name || !version || !description) throw new Error('manifest 缺少必填字段 name / version / description')
  const entry = assertSafeRelPath(extDir, raw.entry ?? 'index.mjs', 'entry', { mustExist: true, extAllow: ['.mjs', '.js'] }).rel
  if (!Array.isArray(raw.permissions)) throw new Error('manifest.permissions 必须是权限数组')
  /** @type {import('../../types/kith-extensions.d.ts').ExtensionPermission[]} */
  const permissions = []
  for (const p of raw.permissions) {
    const perm = /** @type {import('../../types/kith-extensions.d.ts').ExtensionPermission} */ (String(p || '').trim())
    if (!VALID_PERMISSIONS.has(perm)) throw new Error(`manifest.permissions 包含未授权权限名：${String(p)}`)
    if (!permissions.includes(perm)) permissions.push(perm)
  }
  /** @type {string | undefined} */
  let ui
  if (raw.ui != null && String(raw.ui).trim() !== '') {
    if (!permissions.includes('ui')) throw new Error('声明 manifest.ui 必须同时在 permissions 中声明 "ui" 权限')
    ui = assertSafeRelPath(extDir, raw.ui, 'ui', { mustExist: true, extAllow: ['.html'] }).rel
  }
  return {
    id, name, version, description, entry, permissions,
    ...(raw.author != null && String(raw.author).trim() ? { author: String(raw.author).trim().slice(0, 80) } : {}),
    settings: parseSettingsSchema(raw.settings),
    actions: parseActionsSchema(raw.actions),
    ...(ui ? { ui } : {}),
  }
}

/** 确定性收集扩展源码与资源（跳过 .data/.git/node_modules，拒绝越界软链与软链目录）。 @param {string} extDir */
export function collectExtensionFiles(extDir) {
  const realRoot = safeRealpath(extDir) || resolve(extDir)
  /** @type {Array<{ rel: string, abs: string }>} */
  const files = []
  /** @param {string} dir @param {string} prefix */
  const walk = (dir, prefix) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    for (const ent of entries) {
      const rel = prefix ? `${prefix}/${ent.name}` : ent.name
      const full = join(dir, ent.name)
      if (ent.isDirectory()) {
        if (!(!prefix && SKIP_HASH_DIRS.has(ent.name.toLowerCase()))) walk(full, rel)
      } else if (ent.isSymbolicLink()) {
        const rp = safeRealpath(full)
        if (!rp || !isPathInside(rp, realRoot, true)) throw new Error(`扩展目录存在越界符号链接：${rel}`)
        const targetSt = safeLstat(rp)
        if (!targetSt || targetSt.isDirectory()) throw new Error(`扩展目录不允许符号链接目录：${rel}`)
        files.push({ rel, abs: rp })
      } else if (ent.isFile()) {
        files.push({ rel, abs: full })
      }
      if (files.length > 500) throw new Error('扩展目录文件数量超过上限（500）')
    }
  }
  walk(resolve(extDir), '')
  return files
}

/** 按排序相对路径与字节长度计算确定性 SHA-256 信任哈希（防拼接碰撞与超大目录 OOM）。 @param {string} extDir */
export function hashExtensionDir(extDir) {
  const hash = createHash('sha256')
  let totalBytes = 0
  for (const f of collectExtensionFiles(extDir)) {
    const buf = readFileSync(f.abs)
    totalBytes += buf.length
    if (totalBytes > 16 * 1024 * 1024) throw new Error('扩展源码总大小超过上限（16MB）')
    hash.update(`${f.rel}\0${buf.length}\0`, 'utf8')
    hash.update(buf)
  }
  return hash.digest('hex')
}

/** 安全复制源目录源码至目标目录（防越界与软链逃逸）。 @param {string} sourceDir @param {string} targetDir */
export function safeCopyExtensionDir(sourceDir, targetDir) {
  const files = collectExtensionFiles(sourceDir)
  mkdirSync(targetDir, { recursive: true })
  for (const f of files) {
    const dest = resolve(targetDir, f.rel)
    if (!isPathInside(dest, targetDir, true)) throw new Error(`导入目标路径越界：${f.rel}`)
    mkdirSync(dirname(dest), { recursive: true })
    copyFileSync(f.abs, dest)
  }
}

/** @param {ExtensionManifest} manifest @param {unknown} rawValues */
export function validateSettingValues(manifest, rawValues) {
  const incoming = rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues) ? /** @type {Record<string, unknown>} */ (rawValues) : {}
  /** @type {Record<string, unknown>} */
  const out = {}
  for (const f of manifest.settings) {
    const val = Object.hasOwn(incoming, f.key) ? incoming[f.key] : f.default
    if (val === undefined) continue
    if (f.type === 'boolean') out[f.key] = Boolean(val)
    else if (f.type === 'number') {
      const n = Number(val)
      if (!Number.isFinite(n)) throw new Error(`配置项「${f.label}」必须是数字`)
      out[f.key] = n
    } else if (f.type === 'select') {
      const s = String(val)
      const allowed = (f.options || []).map((o) => o.value)
      if (allowed.length && !allowed.includes(s)) throw new Error(`配置项「${f.label}」不在可选值列表中`)
      out[f.key] = s
    } else out[f.key] = String(val ?? '').slice(0, 4000)
  }
  return out
}

/** @param {ExtensionManifest | null} manifest @param {Record<string, unknown> | undefined} saved */
export function mergeSettingValues(manifest, saved) {
  if (!manifest) return {}
  /** @type {Record<string, unknown>} */
  const merged = {}
  for (const f of manifest.settings) {
    if (f.default !== undefined) merged[f.key] = f.default
    if (saved && typeof saved === 'object' && Object.hasOwn(saved, f.key) && saved[f.key] !== undefined) merged[f.key] = saved[f.key]
  }
  return merged
}

