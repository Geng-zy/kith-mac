// 零 npm 依赖音频格式嗅探与托管 FFmpeg 转码适配（WAV / Ogg Opus / MP3 / AMR 互转与优雅降级）。

import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { errMsg } from './adapter-helpers.js'
import { probeFfmpegStatus } from '../../core/tools-managed.js'

const execFileAsync = promisify(execFile)
const SAFE_FORMATS = new Set(['wav', 'mp3', 'ogg', 'amr'])

/**
 * 按魔数嗅探音频容器格式（不轻信文件后缀）。
 * @param {Buffer | Uint8Array} input
 * @returns {'wav' | 'ogg-opus' | 'ogg' | 'mp3' | 'amr' | 'silk' | 'flac' | 'm4a' | 'unknown'}
 */
export function sniffAudioFormat(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input || [])
  if (buf.length < 4) return 'unknown'
  const ascii4 = buf.subarray(0, 4).toString('ascii')
  if (ascii4 === 'RIFF' && buf.length >= 12 && buf.subarray(8, 12).toString('ascii') === 'WAVE') return 'wav'
  if (ascii4 === 'OggS') {
    if (buf.subarray(0, Math.min(buf.length, 64)).includes(Buffer.from('OpusHead', 'ascii'))) return 'ogg-opus'
    return 'ogg'
  }
  if (ascii4 === 'fLaC') return 'flac'
  if (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return 'm4a'
  if (buf.subarray(0, 5).toString('ascii') === '#!AMR') return 'amr'
  if (buf.subarray(0, 9).toString('ascii') === '#!SILK_V3' || (buf[0] === 0x02 && buf.subarray(1, 10).toString('ascii') === '#!SILK_V3')) {
    return 'silk'
  }
  if (buf.subarray(0, 3).toString('ascii') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return 'mp3'
  return 'unknown'
}

/**
 * 校验目标音频格式是否同源可直通，或需要 FFmpeg 转码 / 降级。
 * @param {string} sourceFormat
 * @param {'wav' | 'mp3' | 'ogg' | 'amr'} targetFormat
 */
export function resolveAudioPlan(sourceFormat, targetFormat) {
  const src = String(sourceFormat || 'unknown')
  const tgt = SAFE_FORMATS.has(targetFormat) ? targetFormat : 'wav'
  if (src === 'silk') return { action: 'degrade', reason: 'unsupported-silk', target: tgt }
  if (src === tgt || (tgt === 'ogg' && src === 'ogg-opus')) return { action: 'passthrough', reason: 'same-format', target: tgt }
  return { action: 'transcode', reason: '', target: tgt }
}

/**
 * 使用托管 FFmpeg 执行受控参数转码（零 shell 拼接）；缺少 FFmpeg 或遇到 SILK 时优雅降级而非抛崩。
 * @param {{
 *   inputBuffer?: Buffer,
 *   inputPath?: string,
 *   targetFormat?: 'wav' | 'mp3' | 'ogg' | 'amr',
 *   sampleRate?: number,
 *   channels?: number,
 *   bitrate?: string,
 *   ffmpegPath?: string,
 *   configuredFfmpegPath?: string,
 *   probeFfmpeg?: () => { found?: boolean, path?: string },
 *   timeoutMs?: number,
 *   execFileImpl?: (file: string, args: string[], opts: Record<string, unknown>) => Promise<{ stdout?: unknown, stderr?: unknown }>,
 *   baseTempDir?: string,
 * }} opts
 * @returns {Promise<{
 *   ok: boolean,
 *   degraded: boolean,
 *   sourceFormat: string,
 *   targetFormat: string,
 *   buffer?: Buffer,
 *   mime?: string,
 *   fallbackReason?: string,
 *   message: string,
 * }>}
 */
export async function transcodeAudio({
  inputBuffer,
  inputPath = '',
  targetFormat = 'wav',
  sampleRate = 16000,
  channels = 1,
  bitrate = '24k',
  ffmpegPath = '',
  configuredFfmpegPath = '',
  probeFfmpeg,
  timeoutMs = 20_000,
  execFileImpl = execFileAsync,
  baseTempDir = tmpdir(),
}) {
  const safeTarget = SAFE_FORMATS.has(targetFormat) ? targetFormat : 'wav'
  const rawBuf = Buffer.isBuffer(inputBuffer)
    ? inputBuffer
    : (inputPath && existsSync(inputPath) ? readFileSync(inputPath) : Buffer.alloc(0))
  if (!rawBuf.length) {
    return { ok: false, degraded: true, sourceFormat: 'unknown', targetFormat: safeTarget, fallbackReason: 'empty-input', message: '音频数据为空，降级为文字或文件提示' }
  }

  const sourceFormat = sniffAudioFormat(rawBuf)
  const plan = resolveAudioPlan(sourceFormat, safeTarget)
  if (plan.action === 'passthrough') {
    const mime = safeTarget === 'mp3' ? 'audio/mpeg' : safeTarget === 'ogg' ? 'audio/ogg' : safeTarget === 'amr' ? 'audio/amr' : 'audio/wav'
    return { ok: true, degraded: false, sourceFormat, targetFormat: safeTarget, buffer: rawBuf, mime, message: '原音频格式已兼容，无需转码' }
  }
  if (plan.action === 'degrade') {
    return {
      ok: false,
      degraded: true,
      sourceFormat,
      targetFormat: safeTarget,
      fallbackReason: plan.reason,
      message: '当前零依赖模式不支持直接编解码 SILK 语音，已自动降级为文件/文本提示',
    }
  }

  const bin = String(ffmpegPath || '').trim() || (probeFfmpeg ? probeFfmpeg().path : probeFfmpegStatus({ configuredPath: configuredFfmpegPath }).path)
  if (!bin) {
    return {
      ok: false,
      degraded: true,
      sourceFormat,
      targetFormat: safeTarget,
      fallbackReason: 'missing-ffmpeg',
      message: '未检测到可用 FFmpeg，语音已降级为文件或文本提示（可在「系统 → 安全与本地运行 → FFmpeg」一键托管安装 FFmpeg）',
    }
  }

  const safeRate = Math.max(8000, Math.min(48_000, Math.floor(Number(sampleRate) || 16_000)))
  const safeCh = Math.max(1, Math.min(2, Math.floor(Number(channels) || 1)))
  const safeBitrate = /^\d{1,4}k$/i.test(String(bitrate || '')) ? String(bitrate) : '24k'

  const sandboxDir = join(baseTempDir, `kith-audio-${randomUUID().slice(0, 8)}`)
  mkdirSync(sandboxDir, { recursive: true })
  const srcFile = join(sandboxDir, `in.${sourceFormat === 'ogg-opus' ? 'ogg' : sourceFormat === 'unknown' ? 'bin' : sourceFormat}`)
  const outFile = join(sandboxDir, `out.${safeTarget}`)

  try {
    writeFileSync(srcFile, rawBuf)
    /** @type {string[]} */
    const args = ['-y', '-v', 'error', '-i', srcFile, '-ac', String(safeCh), '-ar', String(safeRate)]
    if (safeTarget === 'ogg') {
      args.push('-c:a', 'libopus', '-b:a', safeBitrate, outFile)
    } else if (safeTarget === 'mp3') {
      args.push('-c:a', 'libmp3lame', '-b:a', safeBitrate, outFile)
    } else if (safeTarget === 'amr') {
      args.push('-ar', '8000', '-ac', '1', '-c:a', 'amr_nb', '-b:a', '12.2k', outFile)
    } else {
      args.push('-c:a', 'pcm_s16le', outFile)
    }
    await execFileImpl(bin, args, { timeout: timeoutMs })
    if (!existsSync(outFile)) {
      return { ok: false, degraded: true, sourceFormat, targetFormat: safeTarget, fallbackReason: 'missing-output', message: 'FFmpeg 未生成转码输出文件，已降级处理' }
    }
    const outBuf = readFileSync(outFile)
    const mime = safeTarget === 'mp3' ? 'audio/mpeg' : safeTarget === 'ogg' ? 'audio/ogg' : safeTarget === 'amr' ? 'audio/amr' : 'audio/wav'
    return { ok: true, degraded: false, sourceFormat, targetFormat: safeTarget, buffer: outBuf, mime, message: '音频转码完成' }
  } catch (error) {
    return {
      ok: false,
      degraded: true,
      sourceFormat,
      targetFormat: safeTarget,
      fallbackReason: 'transcode-failed',
      message: `FFmpeg 转码失败（${errMsg(error)}），已优雅降级`,
    }
  } finally {
    try { rmSync(sandboxDir, { recursive: true, force: true }) } catch {}
  }
}
