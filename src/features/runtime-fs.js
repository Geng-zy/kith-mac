// @ts-check
// 运行环境盘点与治理的底层文件系统原语：
// - 非阻塞限流目录体积统计（lstat 不跟随软链，防循环软链与跨目录逃逸）；
// - macOS APFS 大小写不敏感安全的路径边界校验（realpathSync.native + 拒绝系统根/主目录/个人文件夹）；
// - 受控清理/卸载（删除前二次校验防 TOCTOU 软链替换）与底座/venv 健康探针。

import { lstatSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { lstat, readdir, rm } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve as resolvePath, sep } from 'node:path'

const SYSTEM_ROOTS = Object.freeze(['/', '/Users', '/System', '/Library', '/Applications', '/usr', '/bin', '/sbin', '/etc', '/var', '/private', '/Volumes'])
const USER_PROTECTED_SUBDIRS = Object.freeze(['Desktop', 'Documents', 'Downloads', 'Library', 'Pictures', 'Movies', 'Music', 'Public'])

/** @param {string} p */
export const safeLstat = (p) => lstatSync(p, { throwIfNoEntry: false })
/** @param {string} p */
export const safeStat = (p) => statSync(p, { throwIfNoEntry: false })
/** 使用 realpathSync.native 获取规范真实路径（在 macOS APFS 下返回磁盘真实大小写）。 @param {string} p */
export const safeRealpath = (p) => { try { return realpathSync.native(p) } catch { return '' } }

/** 规范化路径用于边界比较（全平台大小写不敏感，确保 Linux CI 与 macOS APFS 具有一致的禁区拦截能力）。 @param {string} p */
function normPath(p) {
  return (resolvePath(p).replace(/\/+$/, '') || '/').toLowerCase()
}

/** @param {string} a @param {string} b */
export const samePath = (a, b) => Boolean(a && b) && normPath(a) === normPath(b)

/** 判断 a 是否与 b 相同或严格位于 b 目录之下（全平台大小写不敏感安全）。 @param {string} a @param {string} b */
export function isSameOrInside(a, b) {
  const na = normPath(a)
  const nb = normPath(b)
  return na === nb || na.startsWith(nb === '/' ? '/' : nb + '/')
}

/** 统计单个可执行文件体积（允许跟随该单文件自身的符号链接，如 Homebrew 入口；绝不用于目录）。 @param {string} filePath */
export function measureSingleFileBytes(filePath) {
  if (!filePath) return 0
  const st = safeStat(filePath)
  return st?.isFile() ? st.size : 0
}

/**
 * 非阻塞限流路径体积统计（仅 lstat、不跟随软链、硬链去重、并发上限默认 8）。
 * @param {string} targetPath
 * @param {{ concurrency?: number }} [opts]
 * @returns {Promise<number>}
 */
export async function measurePathBytes(targetPath, { concurrency = 8 } = {}) {
  if (!targetPath) return 0
  let rootStat
  try { rootStat = await lstat(targetPath) } catch { return 0 }
  if (rootStat.isSymbolicLink()) return 0
  if (rootStat.isFile()) return rootStat.size
  if (!rootStat.isDirectory()) return 0

  const limit = Math.max(1, Math.min(32, concurrency))
  const queue = [targetPath]
  const seenHardlinks = new Set()
  let total = 0, active = 0, idx = 0

  return new Promise((resolve) => {
    const finish = () => { if (active === 0 && idx >= queue.length) resolve(total) }
    const pump = () => {
      while (active < limit && idx < queue.length) {
        const dir = queue[idx++]
        active++
        readdir(dir, { withFileTypes: true })
          .then(async (entries) => {
            for (const ent of entries) {
              if (ent.isSymbolicLink()) continue
              const full = join(dir, ent.name)
              if (ent.isDirectory()) { queue.push(full); continue }
              try {
                const st = await lstat(full)
                if (st.isSymbolicLink()) continue
                if (st.isDirectory()) { queue.push(full); continue }
                if (st.isFile()) {
                  if (st.nlink > 1) {
                    const key = `${st.dev}:${st.ino}`
                    if (seenHardlinks.has(key)) continue
                    seenHardlinks.add(key)
                  }
                  total += st.size
                }
              } catch {}
            }
          })
          .catch(() => {})
          .finally(() => { active--; if (idx < queue.length) pump(); else finish() })
      }
      finish()
    }
    pump()
  })
}

/** 按规范化路径去重汇总占用字节数：跳过已被父路径覆盖的子路径。 @param {Array<{ path: string, bytes: number }>} items */
export function sumUniquePathBytes(items) {
  const normalized = items
    .filter((it) => it && it.path && it.bytes > 0)
    .map((it) => ({ path: resolvePath(it.path).replace(/\/+$/, '') || '/', bytes: it.bytes }))
    .sort((a, b) => a.path.length - b.path.length)

  /** @type {Array<{ path: string, bytes: number }>} */
  const kept = []
  for (const item of normalized) {
    if (kept.some((k) => isSameOrInside(item.path, k.path))) continue
    kept.push(item)
  }
  return kept.reduce((sum, it) => sum + it.bytes, 0)
}

/** 判断某路径是否可作为安全的托管允许根目录（排除系统根、用户主目录及其祖先、macOS 标准个人文件夹）。
 * @param {string} rootPath @param {string} [homeDir] */
export function isSafeAllowedRoot(rootPath, homeDir) {
  if (!rootPath || rootPath.includes('\0') || !isAbsolute(rootPath)) return false
  const r = resolvePath(rootPath)
  if (SYSTEM_ROOTS.some((s) => samePath(r, s))) return false
  if (homeDir) {
    if (isSameOrInside(homeDir, r)) return false // 排除 homeDir 本身及其任意祖先（如 /Users）
    if (USER_PROTECTED_SUBDIRS.some((sub) => isSameOrInside(r, join(homeDir, sub)))) return false
  }
  return true
}

/**
 * 沿给定目录起点与相对路径段逐级检测符号链接（含大小写不敏感同级扫描）。
 * 在区分大小写的 Linux ext4 上，当某级路径按字面 lstat 不存在但其父目录存在时，
 * 扫描父目录同级项做大小写不敏感匹配：命中同名符号链接立即 fail-closed，
 * 命中真实目录则继续沿该真实目录向下追踪后续路径段，确保与 macOS APFS 行为完全一致。
 * @param {readonly string[]} startDirs
 * @param {readonly string[]} segments
 * @returns {{ hasSymlink: boolean, frontier: string[] }}
 */
function walkSymlinkSegments(startDirs, segments) {
  let frontier = [...new Set(startDirs.filter(Boolean))]
  for (const part of segments) {
    if (!frontier.length) break
    /** @type {string[]} */
    const next = []
    const lowerPart = part.toLowerCase()
    for (const dir of frontier) {
      const exact = join(dir, part)
      const exactSt = safeLstat(exact)
      if (exactSt) {
        if (exactSt.isSymbolicLink()) return { hasSymlink: true, frontier: [] }
        if (exactSt.isDirectory()) next.push(exact)
        continue
      }
      try {
        for (const ent of readdirSync(dir, { withFileTypes: true })) {
          if (ent.name.toLowerCase() !== lowerPart) continue
          const full = join(dir, ent.name)
          if (ent.isSymbolicLink()) return { hasSymlink: true, frontier: [] }
          if (ent.isDirectory()) { next.push(full); continue }
          const st = safeLstat(full)
          if (st?.isSymbolicLink()) return { hasSymlink: true, frontier: [] }
          if (st?.isDirectory()) next.push(full)
        }
      } catch {}
    }
    frontier = [...new Set(next)]
  }
  return { hasSymlink: false, frontier }
}

/**
 * 强路径安全护栏（macOS APFS 大小写不敏感安全）：
 * 1. 绝对路径无 NUL、禁止系统根/主目录/macOS 标准个人文件夹；
 * 2. 禁止与任何 forbiddenRoot（含 realpath.native）相等、包含或被包含；
 * 3. 必须严格位于任一通过安全校验的 allowedRoot 之下；
 * 4. 逐级 lstat 检查禁止符号链接及 realpath 逃逸。
 * @param {string} targetPath
 * @param {{ allowedRoots: readonly string[], forbiddenRoots: readonly string[], label: string, homeDir?: string }} opts
 * @returns {{ ok: true, resolved: string } | { ok: false, message: string }}
 */
export function assertSafeManagedPath(targetPath, { allowedRoots, forbiddenRoots, label, homeDir }) {
  if (!targetPath || targetPath.includes('\0') || !isAbsolute(targetPath)) {
    return { ok: false, message: `${label}路径不合法，拒绝操作` }
  }
  const resolved = resolvePath(targetPath)
  if (SYSTEM_ROOTS.some((s) => samePath(resolved, s)) || (homeDir && isSameOrInside(homeDir, resolved))) {
    return { ok: false, message: `${label}指向系统或用户根目录，出于安全原因拒绝操作` }
  }
  const extraProtected = homeDir ? USER_PROTECTED_SUBDIRS.map((sub) => join(homeDir, sub)) : []
  const normForbidden = [...forbiddenRoots, ...extraProtected].filter(Boolean).map((p) => resolvePath(p))
  const realForbidden = normForbidden.map((p) => safeRealpath(p)).filter(Boolean)

  for (const f of normForbidden) {
    if (isSameOrInside(resolved, f) || isSameOrInside(f, resolved)) {
      return { ok: false, message: `${label}命中受保护数据目录边界，出于安全原因拒绝操作` }
    }
  }

  const matchedRoot = allowedRoots
    .filter((r) => isSafeAllowedRoot(r, homeDir))
    .map((r) => resolvePath(r))
    .find((r) => !samePath(resolved, r) && isSameOrInside(resolved, r))
  if (!matchedRoot) {
    return { ok: false, message: `${label}不在允许的托管目录范围内，拒绝操作` }
  }

  /** @type {string[]} */
  const rootCandidates = [matchedRoot]

  // 逐级检查从 homeDir（含 realpath 别名）到 matchedRoot 的祖先段，按大小写不敏感前缀切片与同级扫描防 APFS / ext4 大小写绕过
  if (homeDir) {
    const bases = [...new Set([resolvePath(homeDir), safeRealpath(homeDir)].filter(Boolean))]
    for (const base of bases) {
      if (!isSameOrInside(matchedRoot, base)) continue
      const baseClean = base.replace(/\/+$/, '') || '/'
      if (!matchedRoot.toLowerCase().startsWith(baseClean.toLowerCase())) {
        return { ok: false, message: `${label}的祖先路径与用户目录不匹配，出于安全原因拒绝操作` }
      }
      const suffix = matchedRoot.slice(baseClean.length).replace(/^\/+/, '')
      const ancWalk = walkSymlinkSegments(
        [baseClean, matchedRoot.slice(0, baseClean.length)],
        suffix.split(sep).filter(Boolean),
      )
      if (ancWalk.hasSymlink) {
        return { ok: false, message: `${label}的祖先托管目录包含符号链接，出于安全原因拒绝操作` }
      }
      rootCandidates.push(...ancWalk.frontier)
    }
  }

  const rel = relative(matchedRoot, resolved)
  if (rel.startsWith('..') || isAbsolute(rel)) {
    return { ok: false, message: `${label}路径与托管根目录不匹配，拒绝操作` }
  }
  const parts = rel.split(sep).filter(Boolean)
  const rootStat = safeLstat(matchedRoot)
  if (rootStat?.isSymbolicLink()) {
    return { ok: false, message: `${label}的托管根目录为符号链接，出于安全原因拒绝操作` }
  }
  if (!rootStat) {
    /** @type {string[]} */
    const missing = []
    let probe = matchedRoot
    while (probe && !safeLstat(probe)) {
      const parent = resolvePath(probe, '..')
      if (parent === probe) break
      missing.unshift(basename(probe))
      probe = parent
    }
    if (missing.length && safeLstat(probe)?.isDirectory()) {
      const rootWalk = walkSymlinkSegments([probe], missing)
      if (rootWalk.hasSymlink) {
        return { ok: false, message: `${label}的托管根目录为符号链接，出于安全原因拒绝操作` }
      }
      rootCandidates.push(...rootWalk.frontier)
    }
  }
  if (walkSymlinkSegments(rootCandidates, parts).hasSymlink) {
    return { ok: false, message: `${label}路径包含符号链接，出于安全原因拒绝操作` }
  }

  const targetStat = safeLstat(resolved)
  if (targetStat) {
    if (!targetStat.isDirectory()) return { ok: false, message: `${label}不是常规目录，拒绝操作` }
    const realTarget = safeRealpath(resolved)
    const realRoot = safeRealpath(matchedRoot)
    const realHome = homeDir ? safeRealpath(homeDir) : ''
    const effHome = realHome || homeDir
    if (!realTarget || !realRoot || !isSafeAllowedRoot(realRoot, effHome) || samePath(realTarget, realRoot) || !isSameOrInside(realTarget, realRoot)) {
      return { ok: false, message: `${label}真实路径逃逸托管根目录，出于安全原因拒绝操作` }
    }
    if (SYSTEM_ROOTS.some((s) => samePath(realTarget, s)) || (effHome && isSameOrInside(effHome, realTarget))) {
      return { ok: false, message: `${label}真实路径指向系统或用户根目录，出于安全原因拒绝操作` }
    }
    const realExtraProtected = realHome ? USER_PROTECTED_SUBDIRS.map((sub) => join(realHome, sub)) : []
    for (const rf of [...normForbidden, ...realForbidden, ...realExtraProtected]) {
      if (isSameOrInside(realTarget, rf) || isSameOrInside(rf, realTarget)) {
        return { ok: false, message: `${label}真实路径命中受保护目录，出于安全原因拒绝操作` }
      }
    }
  }
  return { ok: true, resolved }
}

/** 校验目标目录结构是否像 Python venv（含 pyvenv.cfg、bin/python 或空目录）。 @param {string} dirPath */
export function looksLikeVenvDir(dirPath) {
  if (!safeLstat(dirPath)?.isDirectory()) return true
  if (safeLstat(join(dirPath, 'pyvenv.cfg'))?.isFile()) return true
  if (safeLstat(join(dirPath, 'bin', 'python')) || safeLstat(join(dirPath, 'bin', 'python3'))) return true
  try { return readdirSync(dirPath).length === 0 } catch { return false }
}

/** 清空缓存目录内容（删除前二次安全检查防 TOCTOU）。 @param {string} dirPath @param {() => { ok: boolean, message?: string }} [recheck] @returns {Promise<{ ok: true, freedBytes: number } | { ok: false, message: string, freedBytes: 0 }>} */
export async function clearManagedDirContents(dirPath, recheck) {
  if (!safeLstat(dirPath)?.isDirectory()) return { ok: true, freedBytes: 0 }
  const freedBytes = await measurePathBytes(dirPath)
  const gate = recheck?.()
  if (gate && !gate.ok) return { ok: false, message: gate.message || '安全复核未通过，已中止清理', freedBytes: 0 }
  if (!safeLstat(dirPath)?.isDirectory()) return { ok: true, freedBytes: 0 }
  const entries = await readdir(dirPath)
  for (const name of entries) await rm(join(dirPath, name), { recursive: true, force: true })
  return { ok: true, freedBytes }
}

/** 安全删除单个受管 venv 目录（删除前二次安全检查防 TOCTOU）。 @param {string} dirPath @param {() => { ok: boolean, message?: string }} [recheck] @returns {Promise<{ ok: true, freedBytes: number } | { ok: false, message: string, freedBytes: 0 }>} */
export async function removeManagedVenvDir(dirPath, recheck) {
  if (!safeLstat(dirPath)?.isDirectory()) return { ok: true, freedBytes: 0 }
  const freedBytes = await measurePathBytes(dirPath)
  const gate = recheck?.()
  if (gate && !gate.ok) return { ok: false, message: gate.message || '安全复核未通过，已中止卸载', freedBytes: 0 }
  if (!safeLstat(dirPath)?.isDirectory()) return { ok: true, freedBytes: 0 }
  await rm(dirPath, { recursive: true, force: true })
  return { ok: true, freedBytes }
}

/** 探测 Rubber Band CLI 就绪状态（托管目录 → PATH → Homebrew → /usr/local）。 @param {string} songRoot @param {string} pathEnv @param {string} version */
export function probeRubberbandStatus(songRoot, pathEnv, version) {
  /** @type {Array<{ path: string, source: 'managed' | 'path' | 'homebrew' | 'usr-local' }>} */
  const cands = [{ path: join(songRoot, 'bin', 'rubberband'), source: 'managed' }]
  for (const d of String(pathEnv || '').split(':')) {
    const dir = d.trim()
    if (dir) cands.push({ path: join(dir, 'rubberband'), source: 'path' })
  }
  cands.push({ path: '/opt/homebrew/bin/rubberband', source: 'homebrew' })
  cands.push({ path: '/usr/local/bin/rubberband', source: 'usr-local' })
  for (const c of cands) {
    if (safeStat(c.path)?.isFile()) return { ready: true, source: c.source, path: c.path, version }
  }
  return { ready: false, source: 'missing', path: join(songRoot, 'bin', 'rubberband'), version }
}

/** 检查托管 Python 目录中是否真实存在可用的解释器（空目录返回 false）。 @param {string} pyDir */
export function hasManagedPython(pyDir) {
  if (!safeLstat(pyDir)?.isDirectory()) return false
  if (safeStat(join(pyDir, 'bin', 'python3.13'))?.isFile() || safeStat(join(pyDir, 'bin', 'python3'))?.isFile()) return true
  try {
    for (const name of readdirSync(pyDir)) {
      if (!name.startsWith('cpython-')) continue
      const binDir = join(pyDir, name, 'bin')
      if (safeStat(join(binDir, 'python3.13'))?.isFile() || safeStat(join(binDir, 'python3'))?.isFile() || safeStat(join(binDir, 'python'))?.isFile()) return true
    }
  } catch {}
  return false
}

/** 检查单个受管 venv 目录是否存在且健康（含 pyvenv.cfg 与可解析的 bin/python）。 @param {string} venvDir */
export function checkVenvHealth(venvDir) {
  const exists = Boolean(safeLstat(venvDir)?.isDirectory())
  if (!exists) return { exists: false, healthy: false }
  return { exists: true, healthy: Boolean(safeLstat(join(venvDir, 'pyvenv.cfg'))?.isFile()) && Boolean(safeStat(join(venvDir, 'bin', 'python'))?.isFile()) }
}

/** 仅当环境变量覆写路径为绝对路径且父目录通过安全校验时返回该父目录。 @param {string | undefined} raw @param {string} home */
export function safeEnvParent(raw, home) {
  const trimmed = String(raw || '').trim()
  if (!trimmed || !isAbsolute(trimmed)) return ''
  const parent = resolvePath(trimmed, '..')
  return isSafeAllowedRoot(parent, home) ? parent : ''
}
