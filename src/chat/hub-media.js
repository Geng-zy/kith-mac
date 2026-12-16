// @ts-check
// 媒体感知与输入预备管线：引用解析、语音转写、图片缩放/准入、正在输入状态、历史补全与视觉路由。

import { parseChat } from '../channels/index.js'
import { segmentBytes } from '../core/net.js'
import { redact } from '../core/redact.js'
import { askModel, defaultModel, modelVision, visionModelOf } from '../core/llm.js'
import { DEFAULT_MAX_VIDEO_BYTES, DEFAULT_VIDEO_TIMEOUT_MS, extractVideoKeyframesFromUrl } from '../core/video-frames.js'
import { toMono16k } from '../voice/wav.js'
import { asrConfigured, transcribeAudio } from '../voice/asr.js'
import { createQuoteResolver } from './quote.js'
import { createReferenceTools } from './reference.js'
import { createTranscriber } from './transcribe.js'
import { createImageTools } from './images.js'
import { createImageAdmission } from './image-admission.js'
import { createTypingIndicator } from './typing-indicator.js'
import { createHistorySeeding } from './history-seed.js'
import { createVisionRouting } from './vision-routing.js'
import { IMAGE_SOURCE_PREFIX, withoutImageBlocks } from './hub-pure.js'
import { flatHistory } from './hub-pure.js'

/**
 * @typedef {Record<string, unknown>} DynamicRecord
 */

/**
 * 装配媒体感知与会话前置辅助工具。
 * @param {object} deps
 * @param {ReturnType<typeof import('./hub-runtime.js').createHubRuntime>} deps.runtime
 * @param {() => import('../../types/kith-chat.d.ts').HubConfig} deps.getConfig
 * @param {() => Record<string, unknown> | null | undefined} deps.getMind
 * @param {(cfg: DynamicRecord, uid: string, chatId?: string) => boolean} deps.isOwner
 * @param {{ active: (k: string) => boolean, call: (k: string, payload: Record<string, unknown>) => Promise<unknown> } | null | undefined} deps.localApi
 * @param {import('../core/llm.js').DshLlmCtx} deps.dsh
 * @param {import('../../types/kith-core.d.ts').Logger} deps.log
 * @param {(chatId: string) => { protectedText?: (text: string) => boolean }} deps.cleaningFor
 * @param {(chat: { chatId: string, kind?: string, userId?: string, groupId?: string }) => { provider: string, model: string, reasoningEffort?: string } | null} deps.getTargetModel
 * @param {number} deps.MAX_IMAGE_BYTES
 * @param {number} deps.MAX_MESSAGE_IMAGES
 * @param {number} deps.MODEL_IMAGE_BYTES
 */
export function createHubMedia({
  runtime,
  getConfig,
  getMind,
  isOwner,
  localApi,
  dsh,
  log,
  cleaningFor,
  getTargetModel,
  MAX_IMAGE_BYTES,
  MAX_MESSAGE_IMAGES,
  MODEL_IMAGE_BYTES,
}) {
  /** @param {unknown} seg @param {unknown} chan @param {{ maxBytes: number, allowLocal: boolean }} opts */
  const readSegmentBytes = (seg, chan, opts) => segmentBytes(
    /** @type {Parameters<typeof segmentBytes>[0]} */ (seg),
    /** @type {Parameters<typeof segmentBytes>[1]} */ (chan),
    opts,
  )
  const { animatedNote, fitForModel, imagesOf } = createImageTools({
    getConfig,
    channelOf: runtime.channelOf,
    segmentBytes: readSegmentBytes,
    log,
    maxImageBytes: MAX_IMAGE_BYTES,
    maxMessageImages: MAX_MESSAGE_IMAGES,
    modelImageBytes: MODEL_IMAGE_BYTES,
  })
  const quotedInfo = createQuoteResolver({
    channelOf: runtime.channelOf,
    getConfig,
    selfId: runtime.getSelfId(),
    log,
  })
  const { senderLabel, quoteImages, referenceImage, repliedToBot } = createReferenceTools({
    isDisposed: runtime.isDisposed,
    disposedError: runtime.disposedError,
    getConfig,
    isOwner,
    quotedInfo,
    quoteCache: quotedInfo.cache,
    imagesOf,
    recentMedia: runtime.recentMedia,
    segmentBytes: readSegmentBytes,
    channelOf: runtime.channelOf,
    maxImageBytes: MAX_IMAGE_BYTES,
    sentIds: runtime.sentIds,
    parseChat,
  })
  const { transcribe, localTranscribe } = createTranscriber({
    getConfig,
    channelOf: runtime.channelOf,
    localApi,
    log,
    dsh,
    toMono16k,
    asrConfigured,
    transcribeAudio,
  })
  const admit = createImageAdmission({
    optionalService: runtime.optionalService,
    withoutImageBlocks,
    log,
    redact,
  })
  const typingIndicator = createTypingIndicator({
    getConfig,
    channelOf: runtime.channelOf,
    isDisposed: runtime.isDisposed,
  })
  const historySeeding = createHistorySeeding({
    sessionKey: (/** @type {unknown} */ id) => (String(id ?? '').startsWith('session-') ? String(id ?? '').slice(8) : String(id ?? '')),
    getConfig,
    cleaningFor,
    mind: getMind(),
    log,
    targetOf: parseChat,
    channelOf: runtime.channelOf,
    flatHistory,
  })
  const { canSeeFor, canUnderstandFor, dropUnseenImages } = createVisionRouting({
    dsh,
    getConfig,
    targetModel: getTargetModel,
    defaultModel,
    modelVision,
    visionModelOf,
    askModel,
    withoutImageBlocks,
    IMAGE_SOURCE_PREFIX,
    log,
  })

  /**
   * 对入站短视频做安全下载与 FFmpeg 2–3 关键帧抽帧（单条消息最多处理 1 个视频，失败优雅降级为空数组）。
   * @param {import('../../types/kith-chat.d.ts').InboundMessage} msg
   * @returns {Promise<{ frames: Array<{ data: string, mediaType: string, timestampSec?: number }>, reason?: string }>}
   */
  async function videoFramesOf(msg) {
    const first = Array.isArray(msg?.videos) ? msg.videos[0] : null
    if (!first) return { frames: [] }
    let url = String(first.url || '').trim()
    if (!/^https?:\/\//i.test(url) && /^https?:\/\//i.test(String(first.file || '').trim())) {
      url = String(first.file || '').trim()
    }
    if (!/^https?:\/\//i.test(url) && first.file) {
      const ch = /** @type {{ call?: (a: string, p: Record<string, unknown>, o?: Record<string, unknown>) => Promise<Record<string, unknown>> } | null | undefined} */ (runtime.channelOf(msg.chatId))
      if (typeof ch?.call === 'function') {
        try {
          const info = await ch.call('get_file', { file: String(first.file) }, { timeoutMs: 8000 })
          const resolved = String(info?.url || '').trim()
          if (/^https?:\/\//i.test(resolved)) url = resolved
        } catch (err) {
          log.debug('解析短视频下载链接失败（降级为 [视频]）：', err instanceof Error ? err.message : String(err))
        }
      }
    }
    if (!/^https?:\/\//i.test(url)) return { frames: [], reason: 'no-url' }
    const cfg = getConfig()
    const extracted = await extractVideoKeyframesFromUrl(url, {
      configuredFfmpeg: String(cfg?.local?.ffmpegPath || ''),
      maxBytes: DEFAULT_MAX_VIDEO_BYTES,
      timeoutMs: DEFAULT_VIDEO_TIMEOUT_MS,
      count: 3,
      log,
    })
    if (!extracted.ok || !extracted.frames.length) return { frames: [], reason: extracted.reason }
    /** @type {Array<{ data: string, mediaType: string, timestampSec?: number }>} */
    const fitted = []
    for (const f of extracted.frames.slice(0, 3)) {
      try {
        const buf = Buffer.from(f.data, 'base64')
        const ready = await fitForModel(buf)
        if (!ready?.length) continue
        fitted.push({
          data: ready.toString('base64'),
          mediaType: f.mediaType,
          ...(f.timestampSec !== undefined ? { timestampSec: f.timestampSec } : {}),
        })
      } catch (err) {
        log.debug('短视频关键帧缩放失败：', err instanceof Error ? err.message : String(err))
      }
    }
    return { frames: fitted, ...(fitted.length ? {} : { reason: 'fit-failed' }) }
  }

  return {
    quotedInfo,
    senderLabel,
    quoteImages,
    referenceImage,
    repliedToBot,
    transcribe,
    localTranscribe,
    animatedNote,
    fitForModel,
    imagesOf,
    videoFramesOf,
    admit,
    typingIndicator,
    historySeeding,
    canSeeFor,
    canUnderstandFor,
    dropUnseenImages,
  }
}
