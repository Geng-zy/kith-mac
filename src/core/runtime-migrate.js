// @ts-check
// 共享 Python 与 uv 运行时底座零软链彻底搬迁与受管 venv 原地自愈：
// 将 ~/Kith/mind/{python,bin/uv} 彻底搬迁至 ~/Kith/runtime/{python,bin/uv}，
// 原地重写受管 venv 与 runtime/python/bin 软链及 pyvenv.cfg，不在旧路径留任何软链残留。

import {
  chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync,
  readdirSync, readFileSync, readlinkSync, realpathSync, renameSync,
  rmdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve as resolvePath } from 'node:path'
import { RUNTIME_VENV_SPECS, legacyRuntimeRoot, sharedRuntimeRoot, songVenvDirsForRoot } from './runtime-manifest.js'

/** @typedef {import('../../types/kith-core.d.ts').RuntimeMigrateOptions} RuntimeMigrateOptions */
/** @typedef {import('../../types/kith-core.d.ts').RuntimeMigrateResult} RuntimeMigrateResult */

let tmpSeq = 0
let inFlight = false
/** @type {Map<string, { result: RuntimeMigrateResult, seenVenvs: Set<string> }>} */
const migratedByPair = new Map()

/** @param {unknown} err */
const errMsg = (err) => (err instanceof Error ? err.message : String(err))
/** @param {unknown} err */
const isExdev = (err) => Boolean(err && typeof err === 'object' && 'code' in err && err.code === 'EXDEV')
/** @param {string} p */
const safeLstat = (p) => lstatSync(p, { throwIfNoEntry: false })
/** @param {string} p */
const safeRealpath = (p) => { try { return realpathSync(p) } catch { return '' } }
/** @param {string} p */
const stagePath = (p) => join(dirname(p), `.${basename(p)}.migrate.${process.pid}.${++tmpSeq}`)
/** @param {Partial<RuntimeMigrateResult>} [extra] @returns {RuntimeMigrateResult} */
const makeResult = (extra = {}) => ({ skipped: false, migratedPython: false, migratedUv: false, cleanedLegacyBin: false, rewrittenVenvs: [], brokenVenvs: [], errors: [], ...extra })

/** 判断是否应因用户/测试自定义 KITH_PYTHON_ROOT 跳过自动迁移。 @param {RuntimeMigrateOptions} opts @param {string} defaultRuntime */
function isCustomPythonRoot(opts, defaultRuntime) {
  const envPyRoot = process.env.KITH_PYTHON_ROOT
  return Boolean(!opts.runtimeRoot && envPyRoot && resolvePath(envPyRoot) !== resolvePath(defaultRuntime))
}

/** 严格路径边界前缀替换：仅匹配完整相等或后接 `/`，避免误伤相似前缀（如 mind/python2）。
 * @param {string} value @param {readonly string[]} fromPrefixes @param {string} toPrefix */
function replacePathPrefixes(value, fromPrefixes, toPrefix) {
  const to = toPrefix.replace(/\/+$/, '')
  for (const raw of fromPrefixes) {
    const from = raw.replace(/\/+$/, '')
    if (!from || from === to) continue
    if (value === from) return to
    if (value.startsWith(from + '/')) return to + value.slice(from.length)
  }
  return value
}

/** 原子替换符号链接（同目录临时软链 + rename 覆盖）。 @param {string} linkPath @param {string} newTarget */
function replaceSymlinkAtomic(linkPath, newTarget) {
  const tmp = stagePath(linkPath)
  try { symlinkSync(newTarget, tmp); renameSync(tmp, linkPath) } catch (err) { rmSync(tmp, { force: true }); throw err }
}

/** 原子写回文件。 @param {string} filePath @param {string} content */
function writeFileAtomic(filePath, content) {
  const tmp = stagePath(filePath)
  try { writeFileSync(tmp, content, 'utf8'); renameSync(tmp, filePath) } catch (err) { rmSync(tmp, { force: true }); throw err }
}

/** 原子复制单个常规文件（stage + chmod + rename）。 @param {string} src @param {string} dest @param {number} [mode] */
function copyFileAtomic(src, dest, mode) {
  mkdirSync(dirname(dest), { recursive: true })
  const stage = stagePath(dest)
  try { copyFileSync(src, stage); if (mode !== undefined) chmodSync(stage, mode); renameSync(stage, dest) } catch (e) { rmSync(stage, { force: true }); throw e }
  if (!existsSync(dest)) throw new Error(`原子复制后目标不存在：${dest}`)
}

/** 安全搬移：优先 renameSync，遇 EXDEV 回退复制（目录/符号链接/常规文件分别保真）+ 校验存在后删旧。
 * @param {string} src @param {string} dest @param {{ isDir: boolean, mode?: number, renameFn: typeof renameSync }} opts */
function moveEntry(src, dest, { isDir, mode, renameFn }) {
  mkdirSync(dirname(dest), { recursive: true })
  try {
    renameFn(src, dest)
    if (!isDir && mode !== undefined && !safeLstat(dest)?.isSymbolicLink()) chmodSync(dest, mode)
    return
  } catch (err) { if (!isExdev(err)) throw err }

  if (safeLstat(src)?.isSymbolicLink()) {
    replaceSymlinkAtomic(dest, readlinkSync(src))
    if (!safeLstat(dest)) throw new Error(`EXDEV 复制软链后目标不存在：${dest}`)
    unlinkSync(src); return
  }
  if (isDir) {
    cpSync(src, dest, { recursive: true, verbatimSymlinks: true, force: false, errorOnExist: false })
    if (!safeLstat(dest)) throw new Error(`EXDEV 复制后目标不存在：${dest}`)
    rmSync(src, { recursive: true, force: true }); return
  }
  copyFileAtomic(src, dest, mode)
  rmSync(src, { force: true })
}

/** 将 srcDir 中 dstDir 缺失的子项递归合并迁入 dstDir；全子树无错后删除 srcDir，返回 `{ clean, moved }`。
 * @param {string} srcDir @param {string} dstDir @param {typeof renameSync} renameFn @param {string[]} errors */
function mergeMissingChildren(srcDir, dstDir, renameFn, errors) {
  let clean = true, moved = false
  for (const ent of readdirSync(srcDir, { withFileTypes: true })) {
    const s = join(srcDir, ent.name), d = join(dstDir, ent.name)
    try {
      const dStat = safeLstat(d)
      if (!dStat) { moveEntry(s, d, { isDir: ent.isDirectory(), renameFn }); moved = true }
      else if (ent.isDirectory()) {
        if (!dStat.isDirectory()) { clean = false; errors.push(`合并 ${s} → ${d} 冲突：目标已存在且非目录`) }
        else { const sub = mergeMissingChildren(s, d, renameFn, errors); if (!sub.clean) clean = false; if (sub.moved) moved = true }
      } else if (dStat.isDirectory()) {
        clean = false; errors.push(`合并 ${s} → ${d} 冲突：源非目录而目标为目录`)
      }
    } catch (err) { clean = false; errors.push(`合并 ${s} → ${d} 失败：${errMsg(err)}`) }
  }
  if (clean) rmSync(srcDir, { recursive: true, force: true })
  return { clean, moved }
}

/** 扫描 binDir 中绝对软链，将匹配旧前缀的目标原子重写到 targetPy。
 * @param {string} binDir @param {readonly string[]} fromPrefixes @param {string} targetPy */
function rewriteBinSymlinks(binDir, fromPrefixes, targetPy) {
  if (!safeLstat(binDir)?.isDirectory()) return false
  let changed = false
  for (const name of readdirSync(binDir)) {
    const full = join(binDir, name)
    if (!safeLstat(full)?.isSymbolicLink()) continue
    const cur = readlinkSync(full)
    const next = replacePathPrefixes(cur, fromPrefixes, targetPy)
    if (next !== cur) { replaceSymlinkAtomic(full, next); changed = true }
  }
  return changed
}

/** 原地重写 pyvenv.cfg 中指向旧 Python 前缀的键值。
 * @param {string} cfgPath @param {readonly string[]} fromPrefixes @param {string} targetPy */
function rewritePyvenvCfg(cfgPath, fromPrefixes, targetPy) {
  if (!safeLstat(cfgPath)?.isFile()) return false
  const raw = readFileSync(cfgPath, 'utf8')
  let changed = false
  const out = raw.split(/\r?\n/).map((line) => {
    const m = /^(\s*[^=#\s][^=]*?=\s*)(.*?)(\s*)$/.exec(line)
    if (!m) return line
    const nextVal = replacePathPrefixes(m[2], fromPrefixes, targetPy)
    if (nextVal === m[2]) return line
    changed = true
    return `${m[1]}${nextVal}${m[3]}`
  }).join('\n')
  if (changed) writeFileAtomic(cfgPath, out)
  return changed
}

/** 搬迁 legacyPy → targetPy（含旧软链解析与新旧目录合并）。
 * @param {string} legacyPy @param {string} targetPy @param {Set<string>} legacyPrefixSet @param {typeof renameSync} renameFn @param {RuntimeMigrateResult} res */
function migratePythonDir(legacyPy, targetPy, legacyPrefixSet, renameFn, res) {
  const st = safeLstat(legacyPy)
  if (!st) return
  const targetStat = safeLstat(targetPy)
  if (targetStat && !targetStat.isDirectory()) { res.errors.push(`目标 Python 路径 ${targetPy} 已存在且非目录，跳过迁移`); return }
  if (st.isSymbolicLink()) {
    const rawTarget = resolvePath(dirname(legacyPy), readlinkSync(legacyPy))
    const realSrc = safeRealpath(legacyPy), realTarget = safeRealpath(targetPy)
    const inTarget = Boolean(realSrc && (realSrc === targetPy || realSrc.startsWith(targetPy + '/')
      || (realTarget && (realSrc === realTarget || realSrc.startsWith(realTarget + '/')))))
    if (inTarget || !realSrc || !safeLstat(realSrc)?.isDirectory()) { unlinkSync(legacyPy); return }
    legacyPrefixSet.add(rawTarget); legacyPrefixSet.add(realSrc)
    if (!targetStat) { moveEntry(realSrc, targetPy, { isDir: true, renameFn }); unlinkSync(legacyPy); res.migratedPython = true }
    else { const m = mergeMissingChildren(realSrc, targetPy, renameFn, res.errors); if (m.clean) unlinkSync(legacyPy); if (m.moved) res.migratedPython = true }
    return
  }
  if (st.isDirectory()) {
    if (!targetStat) { moveEntry(legacyPy, targetPy, { isDir: true, renameFn }); res.migratedPython = true }
    else if (mergeMissingChildren(legacyPy, targetPy, renameFn, res.errors).moved) res.migratedPython = true
  }
}

/** 搬迁 legacyRoot/bin/uv → runtimeRoot/bin/uv，清理 downloads-uv 与空 bin 目录。
 * @param {string} legacyRoot @param {string} targetUv @param {typeof renameSync} renameFn @param {RuntimeMigrateResult} res */
function migrateUvBin(legacyRoot, targetUv, renameFn, res) {
  const legacyBinDir = join(legacyRoot, 'bin'), legacyUv = join(legacyBinDir, 'uv'), st = safeLstat(legacyUv)
  if (st) {
    if (!safeLstat(targetUv)) {
      if (st.isSymbolicLink()) {
        const realUv = safeRealpath(legacyUv)
        if (realUv && realUv !== targetUv && safeLstat(realUv)?.isFile()) { copyFileAtomic(realUv, targetUv, 0o755); res.migratedUv = true }
        unlinkSync(legacyUv)
      } else if (st.isFile()) { moveEntry(legacyUv, targetUv, { isDir: false, mode: 0o755, renameFn }); res.migratedUv = true }
      else res.errors.push(`旧 uv 路径 ${legacyUv} 不是常规文件，跳过迁移`)
    } else rmSync(legacyUv, { force: true })
  }
  const legacyDlUv = join(legacyRoot, 'downloads-uv')
  if (safeLstat(legacyDlUv)) rmSync(legacyDlUv, { recursive: true, force: true })
  if (safeLstat(legacyBinDir)?.isDirectory() && readdirSync(legacyBinDir).length === 0) {
    rmdirSync(legacyBinDir); res.cleanedLegacyBin = true
  }
}

/** 收集待扫描的去重 venv 路径列表。 @param {RuntimeMigrateOptions} opts @param {string} home */
function collectVenvDirs(opts, home) {
  const raw = opts.venvDirs ? [...opts.venvDirs] : RUNTIME_VENV_SPECS.map((s) => s.defaultPath(home))
  if (!opts.venvDirs && !opts.homeDir) {
    if (process.env.KITH_PYENV) raw.push(process.env.KITH_PYENV)
    if (process.env.KITH_RVC_ROOT) raw.push(...songVenvDirsForRoot(process.env.KITH_RVC_ROOT))
  }
  if (opts.extraVenvDirs?.length) raw.push(...opts.extraVenvDirs)
  return [...new Set(raw.filter(Boolean).map((p) => resolvePath(p)))]
}

/**
 * 彻底搬迁历史共享底座（~/Kith/mind/{python,bin/uv} → ~/Kith/runtime/{python,bin/uv}）并原地重写受管 venv。
 * 全程零旧软链残留、fail-soft，支持路径注入供离线单测隔离验证。
 * @param {RuntimeMigrateOptions} [opts] @returns {RuntimeMigrateResult}
 */
export function migrateLegacyRuntime(opts = {}) {
  const home = opts.homeDir || homedir()
  const defaultRuntime = sharedRuntimeRoot(home)
  if (isCustomPythonRoot(opts, defaultRuntime)) return makeResult({ skipped: true, reason: 'custom_python_root' })
  const legacyRoot = resolvePath(opts.legacyRoot || legacyRuntimeRoot(home))
  const runtimeRoot = resolvePath(opts.runtimeRoot || defaultRuntime)
  if (legacyRoot === runtimeRoot) return makeResult({ skipped: true, reason: 'same_root' })

  const renameFn = opts.renameImpl || renameSync, log = opts.log, res = makeResult()
  const legacyPy = join(legacyRoot, 'python'), targetPy = join(runtimeRoot, 'python')
  const legacyPrefixSet = new Set([legacyPy]), realLegacyRoot = safeRealpath(legacyRoot)
  if (realLegacyRoot && realLegacyRoot !== legacyRoot) legacyPrefixSet.add(join(realLegacyRoot, 'python'))

  try {
    migratePythonDir(legacyPy, targetPy, legacyPrefixSet, renameFn, res)
    rewriteBinSymlinks(join(targetPy, 'bin'), [...legacyPrefixSet], targetPy)
  } catch (err) {
    res.errors.push(`搬迁 python 目录失败：${errMsg(err)}`)
    log?.warn?.(`运行时迁移：搬迁 ${legacyPy} 失败（${errMsg(err)}）`)
  }
  try {
    migrateUvBin(legacyRoot, join(runtimeRoot, 'bin', 'uv'), renameFn, res)
  } catch (err) {
    res.errors.push(`搬迁 uv 失败：${errMsg(err)}`)
    log?.warn?.(`运行时迁移：搬迁 ${join(legacyRoot, 'bin', 'uv')} 失败（${errMsg(err)}）`)
  }

  const legacyPrefixes = [...legacyPrefixSet]
  for (const venvDir of collectVenvDirs(opts, home)) {
    if (!safeLstat(venvDir)?.isDirectory()) continue
    try {
      const cfgChanged = rewritePyvenvCfg(join(venvDir, 'pyvenv.cfg'), legacyPrefixes, targetPy)
      const binChanged = rewriteBinSymlinks(join(venvDir, 'bin'), legacyPrefixes, targetPy)
      if (cfgChanged || binChanged) res.rewrittenVenvs.push(venvDir)
      const pyBin = join(venvDir, 'bin', 'python')
      if (safeLstat(pyBin) && !statSync(pyBin, { throwIfNoEntry: false })?.isFile()) {
        res.brokenVenvs.push(venvDir)
        log?.warn?.(`运行时迁移健康检查：虚拟环境 ${venvDir} 的 bin/python 指向不存在的可执行文件，已保留原环境未删除，请稍后修复或重装`)
      }
    } catch (err) {
      res.errors.push(`重写虚拟环境 ${venvDir} 失败：${errMsg(err)}`)
      log?.warn?.(`运行时迁移：重写虚拟环境 ${venvDir} 失败（${errMsg(err)}）`)
    }
  }
  if (res.migratedPython || res.migratedUv || res.rewrittenVenvs.length) {
    log?.info?.(`运行时底座已迁移至 ${runtimeRoot}（python=${res.migratedPython ? '已迁移' : '就绪'}，uv=${res.migratedUv ? '已迁移' : '就绪'}，已重写 venv=${res.rewrittenVenvs.length}）`)
  }
  return res
}

/** 进程级幂等单次迁移包装：防重入；全新环境无旧/新底座时三次 stat 极速返回，后续新增 extraVenvDirs 自动增量补扫。
 * @param {RuntimeMigrateOptions} [opts] @returns {RuntimeMigrateResult} */
export function ensureRuntimeMigrated(opts = {}) {
  if (inFlight) return makeResult({ skipped: true, reason: 'in_flight' })
  const home = opts.homeDir || homedir()
  const defaultRuntime = sharedRuntimeRoot(home)
  if (isCustomPythonRoot(opts, defaultRuntime)) return makeResult({ skipped: true, reason: 'custom_python_root' })

  const legacyRoot = resolvePath(opts.legacyRoot || legacyRuntimeRoot(home)), runtimeRoot = resolvePath(opts.runtimeRoot || defaultRuntime)
  const key = `${legacyRoot}=>${runtimeRoot}`, extraDirs = (opts.extraVenvDirs || []).filter(Boolean).map((p) => resolvePath(p))
  const cached = migratedByPair.get(key)
  if (cached) {
    const unseen = extraDirs.filter((d) => !cached.seenVenvs.has(d))
    if (!unseen.length) return cached.result
    inFlight = true
    try {
      const inc = migrateLegacyRuntime({ ...opts, legacyRoot, runtimeRoot, venvDirs: unseen, extraVenvDirs: [] })
      for (const d of unseen) cached.seenVenvs.add(d)
      return inc
    } finally { inFlight = false }
  }
  if (!safeLstat(join(legacyRoot, 'python')) && !safeLstat(join(legacyRoot, 'bin', 'uv')) && !safeLstat(join(runtimeRoot, 'python'))) {
    const noop = makeResult(); migratedByPair.set(key, { result: noop, seenVenvs: new Set(extraDirs) }); return noop
  }
  inFlight = true
  try {
    const result = migrateLegacyRuntime(opts)
    migratedByPair.set(key, { result, seenVenvs: new Set(collectVenvDirs(opts, home)) })
    return result
  } finally { inFlight = false }
}

/** 仅供单测清理进程级迁移缓存状态。 */
export function resetRuntimeMigrationState() { migratedByPair.clear(); inFlight = false }
