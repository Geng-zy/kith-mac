// @ts-check
// 插件更新检查与一键更新：支持 GitHub Release + 镜像回退、tar.gz 安全校验解包，并严格保护 link（软链接）与 git 安装态。

import { createHash } from 'node:crypto'
import {
  existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync,
} from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { fetchWithMirrorFallback, mirrorCandidates } from './github-mirror.js'
import { safeRelativePath } from './zip.js'

/**
 * 仅按 x.y.z 比较版本号（忽略预发布后缀，如 1.2.0-beta.1 与 1.2.0 视为同级）。
 * @param {unknown} a
 * @param {unknown} b
 */
export function compareVersions(a, b) {
  const x = String(a).split('-')[0].split('.').map(Number)
  const y = String(b).split('-')[0].split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0) ? 1 : -1
  return 0
}

const MAX_RELEASE_BYTES = 50 * 1024 * 1024
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

/**
 * 校验 GitHub owner/repo 标识，显式拒绝 `.` / `..` 路径穿越段。
 * @param {string} repo
 */
function isValidRepo(repo) {
  if (!REPO_RE.test(repo)) return false
  const parts = repo.split('/')
  return parts.length === 2 && parts.every((seg) => seg !== '.' && seg !== '..')
}

/**
 * 识别当前插件根目录安装形态，避免误覆盖软链接开发目录或 Git 工作区。
 * @param {string} root
 * @returns {'link' | 'git' | 'package'}
 */
export function detectInstallKind(root) {
  if (!root) return 'package'
  try {
    const st = lstatSync(root)
    if (st.isSymbolicLink()) return 'link'
  } catch {
    return 'package'
  }
  if (existsSync(join(root, '.git'))) return 'git'
  return 'package'
}

/** @param {string} ver */
function cleanTagVersion(ver) {
  return String(ver || '').trim().replace(/^v/i, '')
}

/**
 * 校验并解析 tar.gz（USTAR）内容到相对路径 Map，拒绝链接条目与目录穿越。
 * @param {Buffer} tgzBuf
 * @returns {Map<string, Buffer>}
 */
export function readTgzStrict(tgzBuf) {
  if (!Buffer.isBuffer(tgzBuf) || tgzBuf.length < 18 || tgzBuf[0] !== 0x1f || tgzBuf[1] !== 0x8b) {
    throw new Error('更新包不是有效的 .tgz / .tar.gz 文件')
  }
  const tar = gunzipSync(tgzBuf, { maxOutputLength: MAX_RELEASE_BYTES * 3 })
  /** @type {Map<string, Buffer>} */
  const rawFiles = new Map()
  let offset = 0
  let nextLongPath = ''
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every((b) => b === 0)) break
    const namePart = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '')
    const prefixPart = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '')
    const typeFlag = String.fromCharCode(header[156] || 48)
    const sizeOct = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim()
    const size = sizeOct ? Number.parseInt(sizeOct, 8) : 0
    if (!Number.isFinite(size) || size < 0) throw new Error('更新包头部尺寸异常')
    offset += 512
    const data = tar.subarray(offset, offset + size)
    if (data.length !== size) throw new Error('更新包内容截断')
    offset += Math.ceil(size / 512) * 512

    if (typeFlag === 'L') {
      nextLongPath = data.toString('utf8').replace(/\0+$/, '')
      continue
    }
    const fullName = nextLongPath || (prefixPart ? `${prefixPart}/${namePart}` : namePart)
    nextLongPath = ''
    if (typeFlag === 'g' || typeFlag === 'x' || typeFlag === '5') continue
    if (typeFlag !== '0' && typeFlag !== '\0') {
      throw new Error(`更新包包含不受支持的特殊条目类型（${typeFlag}）`)
    }
    rawFiles.set(fullName, Buffer.from(data))
  }

  // 若顶层统一包裹在单目录（例如 npm pack 的 package/ 或 github archive 的 repo-vX/）内，则剥离第一层前缀。
  const keys = [...rawFiles.keys()]
  const firstSegs = new Set(keys.map((k) => k.split('/')[0]).filter(Boolean))
  const stripPrefix = firstSegs.size === 1 && keys.every((k) => k.includes('/'))
    ? `${[...firstSegs][0]}/`
    : ''
  /** @type {Map<string, Buffer>} */
  const files = new Map()
  for (const [rawName, buf] of rawFiles) {
    const rel = stripPrefix && rawName.startsWith(stripPrefix) ? rawName.slice(stripPrefix.length) : rawName
    if (!rel) continue
    if (!safeRelativePath(rel)) throw new Error(`更新包存在非法路径：${rawName}`)
    files.set(rel, buf)
  }
  return files
}

/**
 * 检查新版本与可用下载候选地址。
 * @param {object} opts
 * @param {string} opts.root
 * @param {string} opts.currentVersion
 * @param {string} [opts.repo]
 * @param {unknown} [opts.mirror]
 * @param {typeof fetch} [opts.fetchImpl]
 */
export async function checkPluginUpdate({
  root,
  currentVersion,
  repo = 'Geng-zy/kith-mac',
  mirror,
  fetchImpl = fetch,
}) {
  if (!isValidRepo(repo)) throw new Error('仓库格式无效')
  const installKind = detectInstallKind(root)
  const cliUpgradeCmd = `dsh plugin --profile desktop add https://github.com/${repo}/releases/latest/download/dsh-kith-latest.tgz`
  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`
  let r
  try {
    r = await fetchImpl(apiUrl, {
      headers: { accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    const msg = error instanceof Error && error.name === 'TimeoutError'
      ? '检查更新超时，请稍后重试或切换镜像'
      : '无法连接 GitHub 检查更新，请检查网络或代理设置'
    return {
      ok: false,
      installKind,
      currentVersion: cleanTagVersion(currentVersion),
      hasUpdate: false,
      cliUpgradeCmd,
      message: msg,
    }
  }
  if (!r.ok) {
    const msg = r.status === 403 || r.status === 429
      ? 'GitHub API 请求过于频繁（已限流），请稍后再试'
      : `检查更新失败（HTTP ${r.status}）`
    return {
      ok: false,
      installKind,
      currentVersion: cleanTagVersion(currentVersion),
      hasUpdate: false,
      cliUpgradeCmd,
      message: msg,
    }
  }
  const rel = /** @type {{ tag_name?: string, html_url?: string, body?: string, published_at?: string, assets?: Array<{ name?: string, browser_download_url?: string, digest?: string }> }} */ (await r.json())
  const latestVersion = cleanTagVersion(rel.tag_name || '')
  if (!latestVersion) throw new Error('未找到最新发行版版本号')
  const hasUpdate = compareVersions(latestVersion, cleanTagVersion(currentVersion)) > 0
  const assets = Array.isArray(rel.assets) ? rel.assets : []
  const tgzAsset = assets.find((a) => String(a.name || '') === `dsh-kith-${latestVersion}.tgz`)
    || assets.find((a) => String(a.name || '') === 'dsh-kith-latest.tgz')
    || assets.find((a) => /\.(?:tgz|tar\.gz)$/i.test(String(a.name || '')))
  const assetUrl = String(tgzAsset?.browser_download_url || '').trim()
    || `https://github.com/${repo}/archive/refs/tags/${encodeURIComponent(String(rel.tag_name || `v${latestVersion}`))}.tar.gz`
  const shaMatch = typeof tgzAsset?.digest === 'string'
    ? /^sha256:([a-f0-9]{64})$/i.exec(tgzAsset.digest)
    : /sha256[:\s]+([a-f0-9]{64})/i.exec(String(rel.body || ''))
  const downloadCandidates = await mirrorCandidates(assetUrl, mirror)
  const rawBody = String(rel.body || '').trim()
  const releaseNotes = rawBody.length > 4000 ? `${rawBody.slice(0, 4000)}\n...` : rawBody
  const versionedCliUpgradeCmd = `dsh plugin --profile desktop add https://github.com/${repo}/releases/download/v${latestVersion}/dsh-kith-${latestVersion}.tgz`
  return {
    ok: true,
    installKind,
    currentVersion: cleanTagVersion(currentVersion),
    latestVersion,
    hasUpdate,
    notes: releaseNotes,
    releaseNotes,
    publishedAt: String(rel.published_at || ''),
    releaseUrl: String(rel.html_url || `https://github.com/${repo}/releases`),
    cliUpgradeCmd: versionedCliUpgradeCmd,
    assetUrl,
    expectedSha256: shaMatch ? shaMatch[1].toLowerCase() : '',
    downloadCandidates,
  }
}

const PENDING_RESTART_FILE = 'pending-restart.json'

/**
 * 写入待重启状态文件（原子替换前写入，避免替换后宿主重载导致前端丢失更新提示）。
 * @param {string | undefined} dataDir
 * @param {{ fromVersion: string, toVersion: string, usedSource: string, updatedAt?: string }} info
 */
export function writePendingRestart(dataDir, info) {
  if (!dataDir) return
  try {
    mkdirSync(dataDir, { recursive: true })
    const target = join(dataDir, PENDING_RESTART_FILE)
    const tmp = join(dataDir, `.${PENDING_RESTART_FILE}.${Date.now()}.tmp`)
    writeFileSync(tmp, JSON.stringify({
      fromVersion: cleanTagVersion(info.fromVersion),
      toVersion: cleanTagVersion(info.toVersion),
      usedSource: String(info.usedSource || '直连 GitHub'),
      updatedAt: info.updatedAt || new Date().toISOString(),
    }))
    renameSync(tmp, target)
  } catch {}
}

/**
 * 读取待重启状态；若当前运行版本已 >= 目标版本，则自动清理状态文件并返回 null。
 * @param {string | undefined} dataDir
 * @param {string} currentVersion
 * @returns {{ fromVersion: string, toVersion: string, usedSource: string, updatedAt: string } | null}
 */
export function readPendingRestart(dataDir, currentVersion) {
  if (!dataDir) return null
  const target = join(dataDir, PENDING_RESTART_FILE)
  if (!existsSync(target)) return null
  try {
    const raw = JSON.parse(readFileSync(target, 'utf8'))
    const toVersion = cleanTagVersion(raw?.toVersion || '')
    const cur = cleanTagVersion(currentVersion)
    if (!toVersion || (cur && compareVersions(cur, toVersion) >= 0)) {
      rmSync(target, { force: true })
      return null
    }
    return {
      fromVersion: cleanTagVersion(raw?.fromVersion || cur),
      toVersion,
      usedSource: String(raw?.usedSource || '直连 GitHub'),
      updatedAt: String(raw?.updatedAt || ''),
    }
  } catch {
    return null
  }
}

/**
 * 下载并安全应用更新包；检测到 `link`（软链接开发模式）或 `git` 工作区时保护不覆盖。
 * @param {object} opts
 * @param {string} opts.root
 * @param {string} opts.currentVersion
 * @param {string} [opts.dataDir]
 * @param {string} [opts.repo]
 * @param {unknown} [opts.mirror]
 * @param {typeof fetch} [opts.fetchImpl]
 */
export async function applyPluginUpdate({
  root,
  currentVersion,
  dataDir,
  repo = 'Geng-zy/kith-mac',
  mirror,
  fetchImpl = fetch,
}) {
  const installKind = detectInstallKind(root)
  const cliUpgradeCmd = `dsh plugin --profile desktop add https://github.com/${repo}/releases/latest/download/dsh-kith-latest.tgz`
  if (installKind === 'link') {
    return {
      ok: false,
      preservedLink: true,
      installKind,
      cliUpgradeCmd,
      message: '当前是软链接（link）开发安装模式，已保留原链接不覆盖；请在源码目录执行 git pull 更新，或使用下方 CLI 命令覆盖安装。',
    }
  }
  if (installKind === 'git') {
    return {
      ok: false,
      installKind,
      cliUpgradeCmd,
      message: '检测到当前目录包含 .git 仓库，为保护本地改动已跳过覆盖更新，请使用 git pull，或使用下方 CLI 命令安装。',
    }
  }
  const info = await checkPluginUpdate({ root, currentVersion, repo, mirror, fetchImpl })
  if (!info.ok || !info.assetUrl) {
    return { ok: false, updated: false, installKind, cliUpgradeCmd, message: info.message || '未找到可用更新包地址' }
  }
  if (!info.hasUpdate) {
    return { ok: true, updated: false, installKind, currentVersion: info.currentVersion, latestVersion: info.latestVersion, message: `当前已是最新版本 v${info.currentVersion}` }
  }
  const { response, url, viaMirror, usedSource } = await fetchWithMirrorFallback(info.assetUrl, { mirror, timeoutMs: 120_000 }, fetchImpl)
  const buf = Buffer.from(await response.arrayBuffer())
  if (buf.length > MAX_RELEASE_BYTES) throw new Error('更新包体积超出限制')
  if (info.expectedSha256) {
    const actual = createHash('sha256').update(buf).digest('hex')
    if (actual !== info.expectedSha256) throw new Error('更新包 SHA-256 校验失败，已中止安装')
  }
  const files = readTgzStrict(buf)
  const rawPkg = files.get('package.json')?.toString('utf8') || ''
  if (!rawPkg) throw new Error('更新包缺少 package.json')
  const pkg = /** @type {{ name?: string, version?: string }} */ (JSON.parse(rawPkg))
  if (compareVersions(pkg.version || info.latestVersion, info.currentVersion) <= 0) {
    throw new Error('更新包版本号不高于当前版本')
  }

  const parent = dirname(resolve(root))
  const stamp = Date.now()
  const stage = join(parent, `.kith-update-stage-${stamp}`)
  const backup = join(parent, `.kith-update-old-${stamp}`)
  try {
    mkdirSync(stage, { recursive: true })
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
    if (code === 'EACCES' || code === 'EROFS' || code === 'EPERM') {
      return {
        ok: false,
        updated: false,
        installKind,
        cliUpgradeCmd,
        message: '插件目录只读或无写入权限，无法原地替换；请复制下方 CLI 命令在终端升级。',
      }
    }
    throw error
  }
  try {
    const stageRoot = resolve(stage) + sep
    for (const [relPath, fileData] of files) {
      const dest = resolve(stage, relPath)
      if (!dest.startsWith(stageRoot)) throw new Error(`非法目标路径：${relPath}`)
      mkdirSync(dirname(dest), { recursive: true })
      writeFileSync(dest, fileData)
    }
    const updatedVersion = String(pkg.version || info.latestVersion)
    writePendingRestart(dataDir, {
      fromVersion: info.currentVersion,
      toVersion: updatedVersion,
      usedSource: usedSource || (viaMirror ? '镜像' : '直连 GitHub'),
    })
    const existingOld = existsSync(root)
    if (existingOld) renameSync(root, backup)
    try {
      renameSync(stage, root)
    } catch (error) {
      if (existingOld && existsSync(backup) && !existsSync(root)) renameSync(backup, root)
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
      if (code === 'EACCES' || code === 'EROFS' || code === 'EPERM') {
        return {
          ok: false,
          updated: false,
          installKind,
          cliUpgradeCmd,
          message: '插件目录只读或无写入权限，无法原地替换；请复制下方 CLI 命令在终端升级。',
        }
      }
      throw error
    }
    if (existingOld) rmSync(backup, { recursive: true, force: true })
    return {
      ok: true,
      updated: true,
      needsRestart: true,
      installKind,
      viaMirror,
      usedSource: usedSource || (viaMirror ? '镜像' : '直连 GitHub'),
      downloadUrl: url,
      version: updatedVersion,
      updatedVersion,
      message: `已通过 ${usedSource || (viaMirror ? '镜像' : '直连 GitHub')} 更新至 v${updatedVersion}，请彻底退出（⌘ + Q）并重新打开 DeepSeek Harness 以生效。`,
    }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}
