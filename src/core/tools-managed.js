// Apple Silicon macOS 专用 FFmpeg 外置工具管理（探测链、SHA256 校验下载与原子安装）。
// 探测优先级：config.local.ffmpegPath → ~/Kith/bin/ffmpeg → PATH → /opt/homebrew/bin/ffmpeg → /usr/local/bin/ffmpeg。
// 安全要求：仅支持 darwin/arm64；下载经公网重定向 SSRF 护栏与严格 SHA256 校验；零 shell 注入、原子替换 0o755。

import { createHash, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { chmod, mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { assertPublicUrl, fetchGuarded, readResponseBytes, withTimeoutSignal } from './net.js'

const execFileAsync = promisify(execFile)

export const MANAGED_FFMPEG_DIR_NAME = 'bin'
export const DEFAULT_APPLE_SILICON_FFMPEG_URL = 'https://ffmpeg.martin-riedl.de/redirect/latest/macos/arm64/snapshot/ffmpeg.zip'
export const DEFAULT_APPLE_SILICON_FFMPEG_SHA256_URL = 'https://ffmpeg.martin-riedl.de/redirect/latest/macos/arm64/snapshot/ffmpeg.zip.sha256'
const MAX_FFMPEG_ARCHIVE_BYTES = 200 * 1024 * 1024

/** @param {unknown} error */
const errMsg = (error) => (error instanceof Error ? error.message : String(error))

/** @param {URL} u */
function isLoopbackHttpUrl(u) {
  if (u.protocol !== 'http:') return false
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase()
  return host === '127.0.0.1' || host === '::1' || host === 'localhost'
}

/**
 * 校验托管二进制下载 URL：默认仅允许 https 且经过公网 SSRF 护栏；
 * 仅在本地测试显式传入 `allowLoopbackHttp: true` 时放行回环 HTTP 地址。
 * @param {string} url
 * @param {boolean} allowLoopbackHttp
 */
async function assertManagedUrl(url, allowLoopbackHttp) {
  const parsed = new URL(url)
  if (allowLoopbackHttp && isLoopbackHttpUrl(parsed)) return
  if (parsed.protocol !== 'https:') throw new Error('只允许 https 下载地址')
  await assertPublicUrl(url)
}

/**
 * 安全解析最终下载 URL（手动跟随最多 5 跳重定向；每跳校验协议与 SSRF 护栏）。
 * 优先发 HEAD；若重定向端点不支持 HEAD（404 / 405 / 501），自动降级为手动重定向 GET 并立即取消响应体。
 * @param {string} url
 * @param {{
 *   timeoutMs?: number,
 *   signal?: AbortSignal,
 *   fetchImpl?: typeof fetch,
 *   allowLoopbackHttp?: boolean,
 * }} [opts]
 * @returns {Promise<string>}
 */
export async function resolveFinalDownloadUrl(url, {
  timeoutMs = 20_000,
  signal: outerSignal,
  fetchImpl = fetch,
  allowLoopbackHttp = false,
} = {}) {
  const signal = withTimeoutSignal(timeoutMs, outerSignal)
  let current = String(url)
  for (let hop = 0; hop <= 5; hop++) {
    signal.throwIfAborted()
    await assertManagedUrl(current, allowLoopbackHttp)
    let res = await fetchImpl(current, { method: 'HEAD', signal, redirect: 'manual' })
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      await res.body?.cancel().catch(() => {})
      res = await fetchImpl(current, { method: 'GET', signal, redirect: 'manual' })
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location')
      await res.body?.cancel().catch(() => {})
      if (loc) {
        current = new URL(loc, current).href
        continue
      }
    }
    await res.body?.cancel().catch(() => {})
    return current
  }
  throw new Error('重定向次数太多')
}

/**
 * 仅用于 `allowLoopbackHttp: true` 测试模式的手动重定向请求，逐跳执行相同协议与回环/公网护栏。
 * @param {string} url
 * @param {{ timeoutMs?: number, signal?: AbortSignal, fetchImpl?: typeof fetch, allowLoopbackHttp?: boolean }} [opts]
 */
async function fetchManagedLoopback(url, { timeoutMs = 20_000, signal: outerSignal, fetchImpl = fetch, allowLoopbackHttp = false } = {}) {
  const signal = withTimeoutSignal(timeoutMs, outerSignal)
  let current = String(url)
  for (let hop = 0; hop <= 5; hop++) {
    signal.throwIfAborted()
    await assertManagedUrl(current, allowLoopbackHttp)
    const res = await fetchImpl(current, { signal, redirect: 'manual' })
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location')
      if (loc) {
        await res.body?.cancel().catch(() => {})
        current = new URL(loc, current).href
        continue
      }
    }
    return res
  }
  throw new Error('重定向次数太多')
}

/** @param {string} [home] */
export function defaultManagedFfmpegPath(home = homedir()) {
  return join(home, 'Kith', MANAGED_FFMPEG_DIR_NAME, 'ffmpeg')
}

/**
 * 探测可用 ffmpeg 及来源优先级：
 * `config.local.ffmpegPath` → `~/Kith/bin/ffmpeg` → `PATH` → `/opt/homebrew/bin/ffmpeg` → `/usr/local/bin/ffmpeg`。
 * @param {{
 *   configuredPath?: string,
 *   managedPath?: string,
 *   pathEnv?: string,
 *   exists?: (p: string) => boolean,
 *   platform?: string,
 *   arch?: string,
 * }} [opts]
 */
export function probeFfmpegStatus({
  configuredPath = '',
  managedPath = defaultManagedFfmpegPath(),
  pathEnv = process.env.PATH || '',
  exists = existsSync,
  platform = process.platform,
  arch = process.arch,
} = {}) {
  const supported = platform === 'darwin' && arch === 'arm64'
  /** @type {Array<{ path: string, source: 'config' | 'managed' | 'path' | 'homebrew' | 'usr-local' }>} */
  const cands = []
  const own = String(configuredPath || '').trim()
  if (own) cands.push({ path: own, source: 'config' })
  if (managedPath) cands.push({ path: managedPath, source: 'managed' })
  for (const d of String(pathEnv).split(':')) {
    const dir = d.trim()
    if (dir) cands.push({ path: join(dir, 'ffmpeg'), source: 'path' })
  }
  cands.push({ path: '/opt/homebrew/bin/ffmpeg', source: 'homebrew' })
  cands.push({ path: '/usr/local/bin/ffmpeg', source: 'usr-local' })

  for (const c of cands) {
    try {
      const hit = exists === existsSync
        ? Boolean(statSync(c.path, { throwIfNoEntry: false })?.isFile())
        : exists(c.path)
      if (hit) {
        return { found: true, path: c.path, source: c.source, managedPath, supported, platform, arch }
      }
    } catch {}
  }
  return { found: false, path: '', source: /** @type {'missing'} */ ('missing'), managedPath, supported, platform, arch }
}

/**
 * 在 Apple Silicon macOS 上下载并 SHA256 校验后原子安装到托管目录（默认 ~/Kith/bin/ffmpeg）。
 * @param {{
 *   targetDir?: string,
 *   downloadUrl?: string,
 *   checksumUrl?: string,
 *   sha256Url?: string,
 *   expectedSha256?: string,
 *   platform?: string,
 *   arch?: string,
 *   timeoutMs?: number,
 *   fetchGuardedImpl?: typeof fetchGuarded,
 *   fetchImpl?: typeof fetch,
 *   resolveUrlImpl?: typeof resolveFinalDownloadUrl,
 *   allowLoopbackHttp?: boolean,
 *   verifyBinary?: (path: string) => { ok: boolean, version?: string, message?: string },
 * }} [opts]
 */
export async function installManagedFfmpeg({
  targetDir = join(homedir(), 'Kith', MANAGED_FFMPEG_DIR_NAME),
  downloadUrl = DEFAULT_APPLE_SILICON_FFMPEG_URL,
  checksumUrl,
  sha256Url,
  expectedSha256 = '',
  platform = process.platform,
  arch = process.arch,
  timeoutMs = 120_000,
  fetchGuardedImpl = fetchGuarded,
  fetchImpl,
  resolveUrlImpl,
  allowLoopbackHttp = false,
  verifyBinary,
} = {}) {
  if (platform !== 'darwin' || arch !== 'arm64') {
    return {
      ok: false,
      path: '',
      message: `托管 ffmpeg 安装仅支持 Apple Silicon macOS（darwin/arm64），当前环境为 ${platform}/${arch}`,
    }
  }

  let wantSha = String(expectedSha256 || '').trim().toLowerCase()
  if (wantSha && !/^[a-f0-9]{64}$/.test(wantSha)) {
    return { ok: false, path: '', message: '提供的 SHA256 校验值格式无效' }
  }

  const passedChecksumUrl = checksumUrl !== undefined ? checksumUrl : sha256Url
  const explicitChecksum = passedChecksumUrl !== undefined
  const isDefaultChecksum = !explicitChecksum || passedChecksumUrl === DEFAULT_APPLE_SILICON_FFMPEG_SHA256_URL
  const customFetchGuarded = fetchGuardedImpl !== fetchGuarded

  /** @param {string} targetUrl @param {number} reqTimeout */
  const fetchManaged = (targetUrl, reqTimeout) => (
    allowLoopbackHttp && !customFetchGuarded
      ? fetchManagedLoopback(targetUrl, { timeoutMs: reqTimeout, fetchImpl, allowLoopbackHttp: true })
      : fetchGuardedImpl(targetUrl, { timeoutMs: reqTimeout, ...(fetchImpl ? { fetchImpl } : {}) })
  )

  const resolveDownloadUrl = async () => {
    if (resolveUrlImpl) {
      return resolveUrlImpl(downloadUrl, { timeoutMs: Math.min(timeoutMs, 20_000), fetchImpl, allowLoopbackHttp })
    }
    if (customFetchGuarded && !fetchImpl && !allowLoopbackHttp) return downloadUrl
    return resolveFinalDownloadUrl(downloadUrl, { timeoutMs: Math.min(timeoutMs, 20_000), fetchImpl, allowLoopbackHttp })
  }

  try {
    let effectiveDownloadUrl = downloadUrl

    if (!wantSha) {
      if (explicitChecksum && !passedChecksumUrl) {
        return { ok: false, path: '', message: '缺少 SHA256 校验摘要来源，拒绝安装未校验的二进制' }
      }

      /** @type {Response} */
      let sumRes
      if (isDefaultChecksum) {
        effectiveDownloadUrl = await resolveDownloadUrl()
        sumRes = await fetchManaged(`${effectiveDownloadUrl}.sha256`, 20_000)
      } else {
        sumRes = await fetchManaged(passedChecksumUrl, 20_000)
        if (sumRes.status === 404 && (downloadUrl.includes('/redirect/') || passedChecksumUrl === `${downloadUrl}.sha256`)) {
          await sumRes.body?.cancel().catch(() => {})
          const resolvedUrl = await resolveDownloadUrl()
          if (resolvedUrl !== downloadUrl) {
            effectiveDownloadUrl = resolvedUrl
            sumRes = await fetchManaged(`${resolvedUrl}.sha256`, 20_000)
          }
        }
      }

      if (!sumRes.ok) {
        await sumRes.body?.cancel().catch(() => {})
        return { ok: false, path: '', message: `获取 SHA256 校验值失败（HTTP ${sumRes.status}）` }
      }
      const sumText = await sumRes.text()
      const m = /\b([a-f0-9]{64})\b/i.exec(sumText)
      if (!m) return { ok: false, path: '', message: 'SHA256 校验文件格式异常，无法核对完整性' }
      wantSha = m[1].toLowerCase()
    }

    const res = await fetchManaged(effectiveDownloadUrl, timeoutMs)
    if (!res.ok) {
      await res.body?.cancel().catch(() => {})
      return { ok: false, path: '', message: `下载 ffmpeg 失败（HTTP ${res.status}）` }
    }
    const raw = await readResponseBytes(res, MAX_FFMPEG_ARCHIVE_BYTES, '下载文件体积超过上限（200 MB）')
    if (!raw.length) return { ok: false, path: '', message: '下载到的 ffmpeg 文件为空' }

    const actualSha = createHash('sha256').update(raw).digest('hex').toLowerCase()
    if (actualSha !== wantSha) {
      return { ok: false, path: '', message: `SHA256 校验未通过（期望 ${wantSha.slice(0, 12)}…，实际 ${actualSha.slice(0, 12)}…），已中止安装` }
    }

    await mkdir(targetDir, { recursive: true })
    const isZip = raw.length >= 4 && raw[0] === 0x50 && raw[1] === 0x4b && raw[2] === 0x03 && raw[3] === 0x04
    const stageZip = isZip ? join(targetDir, `.ffmpeg-${randomUUID().slice(0, 8)}.zip`) : ''
    const stageBin = join(targetDir, `.ffmpeg-${randomUUID().slice(0, 8)}.stage`)
    const dest = join(targetDir, 'ffmpeg')

    try {
      let binaryBuf = raw
      if (isZip) {
        await writeFile(stageZip, raw)
        const { stdout } = await execFileAsync('/usr/bin/unzip', ['-p', stageZip, 'ffmpeg'], {
          encoding: 'buffer',
          maxBuffer: MAX_FFMPEG_ARCHIVE_BYTES,
          timeout: 30_000,
          killSignal: 'SIGKILL',
        })
        binaryBuf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(String(stdout || ''))
        if (!binaryBuf.length) throw new Error('压缩包中未找到 ffmpeg 可执行文件')
      }
      await writeFile(stageBin, binaryBuf)
      await chmod(stageBin, 0o755)

      const checker = verifyBinary || (async (binPath) => {
        try {
          const { stdout } = await execFileAsync(binPath, ['-version'], { encoding: 'utf8', timeout: 8000 })
          const first = String(stdout || '').split(/\r?\n/)[0] || ''
          return first.toLowerCase().includes('ffmpeg')
            ? { ok: true, version: first.slice(0, 80) }
            : { ok: false, message: '可执行文件输出异常' }
        } catch (error) {
          return { ok: false, message: errMsg(error) }
        }
      })

      const check = await Promise.resolve(checker(stageBin))
      if (!check.ok) {
        return { ok: false, path: '', message: `安装前自检未通过：${check.message || '二进制无法执行'}` }
      }

      await rename(stageBin, dest)
      await chmod(dest, 0o755)
      return { ok: true, path: dest, sha256: actualSha, version: check.version || '', message: `ffmpeg 已安装到 ${dest}` }
    } finally {
      if (stageZip) await unlink(stageZip).catch(() => {})
      await unlink(stageBin).catch(() => {})
    }
  } catch (error) {
    return { ok: false, path: '', message: `安装 ffmpeg 失败：${errMsg(error)}` }
  }
}
