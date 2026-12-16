// @ts-check
// 短视频关键帧提取（底层公共模块）：严格 SSRF 校验 + 体积上限下载到临时目录，
// 用 FFmpeg 抽取 2–3 张关键帧并在 finally 彻底清理临时目录，失败时优雅降级不抛异常。

import { spawn } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findFfmpeg } from './img.js'
import { fetchGuarded, readResponseBytes } from './net.js'

export const DEFAULT_MAX_VIDEO_BYTES = 25 * 1024 * 1024
export const DEFAULT_VIDEO_TIMEOUT_MS = 15_000
export const DEFAULT_VIDEO_DOWNLOAD_TIMEOUT_MS = 20_000
export const DEFAULT_KEYFRAME_COUNT = 3
export const DEFAULT_FRAME_MAX_SIDE = 768
const MAX_EXEC_CAPTURE_BYTES = 256 * 1024

/**
 * @typedef {{ data: string, mediaType: 'image/jpeg', timestampSec?: number }} VideoKeyframe
 * @typedef {{ code: number, stdout: Buffer, stderr: string, timedOut?: boolean }} ExecResult
 * @typedef {(bin: string, args: string[], timeoutMs: number) => Promise<ExecResult>} RunBinFn
 * @typedef {{ debug?: (...a: unknown[]) => void, warn?: (...a: unknown[]) => void }} VideoLog
 */

/**
 * 执行子进程并收集 stdout/stderr（带超时与强制终止，不走 shell）。
 * @param {string} bin
 * @param {string[]} args
 * @param {number} [timeoutMs]
 * @returns {Promise<ExecResult>}
 */
export function runFfmpegCommand(bin, args, timeoutMs = DEFAULT_VIDEO_TIMEOUT_MS) {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    /** @type {Buffer[]} */
    const outChunks = []
    let outBytes = 0
    /** @type {Buffer[]} */
    const errChunks = []
    let errBytes = 0
    let settled = false
    let timedOut = false
    let killTimer = /** @type {ReturnType<typeof setTimeout> | null} */ (null)
    const done = (/** @type {number} */ code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (killTimer) clearTimeout(killTimer)
      resolve({
        code,
        stdout: Buffer.concat(outChunks),
        stderr: Buffer.concat(errChunks).toString('utf8'),
        timedOut,
      })
    }
    const timer = setTimeout(() => {
      timedOut = true
      try { child.kill('SIGTERM') } catch {}
      killTimer = setTimeout(() => { try { child.kill('SIGKILL') } catch {} }, 1500)
      killTimer.unref?.()
    }, Math.max(1000, timeoutMs))
    timer.unref?.()
    child.stdout?.on('data', (c) => {
      if (outBytes >= MAX_EXEC_CAPTURE_BYTES) return
      const buf = Buffer.isBuffer(c) ? c : Buffer.from(c)
      const slice = buf.length + outBytes > MAX_EXEC_CAPTURE_BYTES ? buf.subarray(0, MAX_EXEC_CAPTURE_BYTES - outBytes) : buf
      outChunks.push(slice)
      outBytes += slice.length
    })
    child.stderr?.on('data', (c) => {
      if (errBytes >= MAX_EXEC_CAPTURE_BYTES) return
      const buf = Buffer.isBuffer(c) ? c : Buffer.from(c)
      const slice = buf.length + errBytes > MAX_EXEC_CAPTURE_BYTES ? buf.subarray(0, MAX_EXEC_CAPTURE_BYTES - errBytes) : buf
      errChunks.push(slice)
      errBytes += slice.length
    })
    child.on('error', (err) => {
      errChunks.push(Buffer.from(err instanceof Error ? err.message : String(err)))
      done(-1)
    })
    child.on('close', (code) => done(code ?? -1))
  })
}

/**
 * 从 FFmpeg stderr 中解析视频时长（秒）。
 * @param {string} stderr
 * @returns {number}
 */
export function parseFfmpegDuration(stderr) {
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(String(stderr || ''))
  if (!m) return 0
  const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  return Number.isFinite(sec) && sec > 0 ? sec : 0
}

/**
 * 计算均匀分布的 2–3 个抽帧时间点（避开纯黑首尾帧）。
 * @param {number} durationSec
 * @param {number} [count]
 * @returns {number[]}
 */
export function pickKeyframeTimestamps(durationSec, count = DEFAULT_KEYFRAME_COUNT) {
  const target = Math.max(1, Math.min(3, Math.floor(Number(count) || DEFAULT_KEYFRAME_COUNT)))
  if (!Number.isFinite(durationSec) || durationSec <= 0) return []
  if (durationSec < 1.2) return [Math.max(0, Number((durationSec * 0.25).toFixed(2)))]
  const effective = durationSec < 2.5 ? Math.min(2, target) : target
  const ratios = effective === 1 ? [0.3] : effective === 2 ? [0.22, 0.72] : [0.15, 0.5, 0.85]
  const maxTs = Math.max(0.1, durationSec - 0.15)
  return [...new Set(ratios.map((r) => Number(Math.min(maxTs, Math.max(0, durationSec * r)).toFixed(2))))]
}

/**
 * 从本地视频文件抽取 2–3 张 JPEG 关键帧（编码为 base64）。
 * @param {string} filePath
 * @param {{
 *   ffmpeg?: string,
 *   configuredFfmpeg?: string,
 *   count?: number,
 *   maxSide?: number,
 *   timeoutMs?: number,
 *   workDir?: string,
 *   runBin?: RunBinFn,
 * }} [opts]
 * @returns {Promise<{ ok: boolean, frames: VideoKeyframe[], durationSec?: number, reason?: string }>}
 */
export async function extractVideoKeyframesFromFile(filePath, opts = {}) {
  const ffmpeg = opts.ffmpeg || findFfmpeg(opts.configuredFfmpeg || '')
  if (!ffmpeg) return { ok: false, frames: [], reason: 'no-ffmpeg' }
  const runBin = opts.runBin || runFfmpegCommand
  const count = Math.max(1, Math.min(3, Math.floor(Number(opts.count) || DEFAULT_KEYFRAME_COUNT)))
  const maxSide = Math.max(128, Math.min(1280, Math.floor(Number(opts.maxSide) || DEFAULT_FRAME_MAX_SIDE)))
  const timeoutMs = Math.max(2000, Math.floor(Number(opts.timeoutMs) || DEFAULT_VIDEO_TIMEOUT_MS))
  const scaleFilter = `scale='if(gt(iw,ih),min(${maxSide},iw),-2)':'if(gt(iw,ih),-2,min(${maxSide},ih))'`

  const ownTemp = !opts.workDir
  const workDir = opts.workDir || mkdtempSync(join(tmpdir(), 'kith-vframe-'))
  try {
    const probe = await runBin(ffmpeg, ['-hide_banner', '-i', filePath], Math.min(5000, timeoutMs))
    if (probe.timedOut) return { ok: false, frames: [], reason: 'timeout' }
    const durationSec = parseFfmpegDuration(probe.stderr)
    const timestamps = pickKeyframeTimestamps(durationSec, count)

    /** @type {VideoKeyframe[]} */
    const frames = []
    const deadline = Date.now() + timeoutMs
    if (timestamps.length) {
      for (let i = 0; i < timestamps.length; i++) {
        const left = deadline - Date.now()
        if (left <= 500) break
        const outFile = join(workDir, `kf-${i + 1}.jpg`)
        const res = await runBin(ffmpeg, [
          '-hide_banner', '-loglevel', 'error', '-y',
          '-ss', String(timestamps[i]),
          '-i', filePath,
          '-frames:v', '1',
          '-vf', scaleFilter,
          '-q:v', '4',
          outFile,
        ], left)
        if (res.timedOut) return { ok: frames.length > 0, frames, durationSec, reason: frames.length ? undefined : 'timeout' }
        if (res.code !== 0) continue
        try {
          const buf = readFileSync(outFile)
          if (buf.length > 0) frames.push({ data: buf.toString('base64'), mediaType: 'image/jpeg', timestampSec: timestamps[i] })
        } catch {}
      }
    }

    // 若未能探测时长或按时间点抽帧为空，兜底顺序抓取最多 count 帧
    if (!frames.length) {
      const left = deadline - Date.now()
      if (left <= 500) return { ok: false, frames: [], durationSec, reason: 'timeout' }
      const pattern = join(workDir, 'fb-%02d.jpg')
      const res = await runBin(ffmpeg, [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', filePath,
        '-vf', `fps=1,${scaleFilter}`,
        '-frames:v', String(count),
        '-q:v', '4',
        pattern,
      ], left)
      if (res.timedOut) return { ok: false, frames: [], durationSec, reason: 'timeout' }
      if (res.code === 0) {
        const files = readdirSync(workDir).filter((f) => f.startsWith('fb-') && f.endsWith('.jpg')).sort()
        for (const f of files.slice(0, count)) {
          try {
            const buf = readFileSync(join(workDir, f))
            if (buf.length > 0) frames.push({ data: buf.toString('base64'), mediaType: 'image/jpeg' })
          } catch {}
        }
      }
    }

    if (!frames.length) return { ok: false, frames: [], durationSec, reason: 'extract-empty' }
    return { ok: true, frames, durationSec }
  } finally {
    if (ownTemp) {
      try { rmSync(workDir, { recursive: true, force: true }) } catch {}
    }
  }
}

/**
 * 通过严格 SSRF 校验下载公网视频到临时目录，抽取 2–3 张关键帧并在 finally 彻底清理临时目录。
 * 绝不抛出未捕获异常，任何失败都返回 `{ ok: false, frames: [], reason, error }` 以便聊天主链路优雅降级。
 * @param {string} url
 * @param {{
 *   maxBytes?: number,
 *   count?: number,
 *   maxSide?: number,
 *   timeoutMs?: number,
 *   downloadTimeoutMs?: number,
 *   configuredFfmpeg?: string,
 *   ffmpeg?: string,
 *   findFfmpegFn?: (configured?: string) => string,
 *   fetchFn?: typeof fetchGuarded,
 *   runBin?: RunBinFn,
 *   log?: VideoLog,
 * }} [opts]
 * @returns {Promise<{ ok: boolean, frames: VideoKeyframe[], durationSec?: number, reason?: string, error?: string }>}
 */
export async function extractVideoKeyframesFromUrl(url, opts = {}) {
  const rawUrl = String(url || '').trim()
  if (!/^https?:\/\//i.test(rawUrl)) {
    return { ok: false, frames: [], reason: 'invalid-url', error: '只允许下载 http(s) 视频链接' }
  }
  const findFn = opts.findFfmpegFn || findFfmpeg
  const ffmpeg = opts.ffmpeg ?? findFn(opts.configuredFfmpeg || '')
  if (!ffmpeg) {
    opts.log?.debug?.('未找到 FFmpeg，跳过短视频抽帧（优雅降级为 [视频]）')
    return { ok: false, frames: [], reason: 'no-ffmpeg' }
  }

  const maxBytes = Math.max(1024, Math.floor(Number(opts.maxBytes) || DEFAULT_MAX_VIDEO_BYTES))
  const downloadTimeoutMs = Math.max(2000, Math.floor(Number(opts.downloadTimeoutMs) || DEFAULT_VIDEO_DOWNLOAD_TIMEOUT_MS))
  const fetchFn = opts.fetchFn || fetchGuarded

  /** @type {string | null} */
  let tmpDir = null
  try {
    const res = await fetchFn(rawUrl, {
      timeoutMs: downloadTimeoutMs,
    })
    if (!res.ok) {
      await res.body?.cancel?.().catch(() => {})
      const msg = `HTTP ${res.status}`
      opts.log?.debug?.(`下载短视频失败（${msg}），降级为 [视频]`)
      return { ok: false, frames: [], reason: 'download-http', error: msg }
    }
    const bytes = await readResponseBytes(res, maxBytes, `视频体积超过上限（${Math.round(maxBytes / 1024 / 1024)} MB）`)
    if (!bytes.length) {
      return { ok: false, frames: [], reason: 'empty-video', error: '视频文件为空' }
    }
    tmpDir = mkdtempSync(join(tmpdir(), 'kith-video-'))
    const videoFile = join(tmpDir, 'input.mp4')
    writeFileSync(videoFile, bytes)
    const extracted = await extractVideoKeyframesFromFile(videoFile, {
      ffmpeg,
      count: opts.count ?? DEFAULT_KEYFRAME_COUNT,
      maxSide: opts.maxSide ?? DEFAULT_FRAME_MAX_SIDE,
      timeoutMs: opts.timeoutMs ?? DEFAULT_VIDEO_TIMEOUT_MS,
      workDir: tmpDir,
      runBin: opts.runBin,
    })
    if (!extracted.ok) {
      opts.log?.debug?.(`短视频抽帧未产出画面（${extracted.reason || 'unknown'}），降级为 [视频]`)
    }
    return extracted
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const reason = /超过上限/.test(msg)
      ? 'too-large'
      : /内网|回环|本机|只允许\s*http|SSRF/i.test(msg)
        ? 'ssrf-blocked'
        : /abort|timeout/i.test(msg)
          ? 'timeout'
          : 'download-failed'
    if (reason === 'ssrf-blocked') opts.log?.warn?.(`拦截不安全的视频链接：${msg}`)
    else opts.log?.debug?.(`短视频抽帧降级为 [视频]（${reason}）：${msg}`)
    return { ok: false, frames: [], reason, error: msg }
  } finally {
    if (tmpDir) {
      try { rmSync(tmpDir, { recursive: true, force: true }) } catch {}
    }
  }
}
