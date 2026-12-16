// @ts-check
// 后台视觉记忆沉淀：把聊天收到的照片、短视频关键帧、QQ 空间好友动态配图异步提炼为简洁中文摘要
// 与 2–4 个短标签写入 mind.visual，受每日上限、去重、表情包过滤与并发节流保护，绝不阻塞聊天主链路。

import { createHash } from 'node:crypto'
import { askModel, canUnderstandImages } from '../core/llm.js'

const DEDUP_TTL_MS = 30 * 60_000
const DEDUP_MAX_ENTRIES = 300
const MIN_PHOTO_BYTES = 2048
const MAX_CONCURRENT = 2
const MAX_BATCH_IMAGES = 3
const MAX_SUMMARY_CHARS = 180
const MAX_TAGS = 4
const MAX_RAW_PARSE_CHARS = 16_384
const VISION_ASK_TIMEOUT_MS = 25_000

const VISUAL_SYSTEM_PROMPT = [
  '你是视觉记忆整理助手。请根据图片内容生成极简中文视觉摘要，用于后续聊天记忆召回。',
  '只输出严格 JSON（不要 Markdown 代码块、不要多余解释）：',
  '{"summary":"1到2句简洁中文描述，包含画面主体、场景、关键文字或动作","tags":["短标签1","短标签2","短标签3"]}',
  '要求：summary 控制在 120 字以内，忠实于画面不编造；tags 2到4个简短中文词（每个2到8字）。',
].join('\n')

/**
 * 解析视觉模型返回的摘要与标签（严格线性切分抗 ReDoS，兼容 JSON、带围栏 JSON 与纯文本降级）。
 * @param {string} raw
 * @returns {{ summary: string, tags: string[] } | null}
 */
export function parseVisualSummary(raw) {
  const text = String(raw || '').slice(0, MAX_RAW_PARSE_CHARS).trim()
  if (!text) return null
  let candidate = text
  const fenceStart = candidate.indexOf('```')
  if (fenceStart !== -1) {
    const afterOpen = candidate.indexOf('\n', fenceStart + 3)
    const bodyStart = afterOpen !== -1 ? afterOpen + 1 : fenceStart + 3
    const fenceEnd = candidate.indexOf('```', bodyStart)
    if (fenceEnd !== -1) candidate = candidate.slice(bodyStart, fenceEnd).trim()
  }
  const openBrace = candidate.indexOf('{')
  const closeBrace = openBrace !== -1 ? candidate.lastIndexOf('}') : -1
  if (openBrace !== -1 && closeBrace > openBrace) {
    try {
      const obj = /** @type {Record<string, unknown>} */ (JSON.parse(candidate.slice(openBrace, closeBrace + 1)))
      const summary = String(obj.summary || '').replace(/\s+/g, ' ').trim().slice(0, MAX_SUMMARY_CHARS)
      const tags = Array.isArray(obj.tags)
        ? [...new Set(obj.tags.map((t) => String(t ?? '').trim().slice(0, 16)).filter((t) => [...t].length >= 2))].slice(0, MAX_TAGS)
        : []
      if (summary) return { summary, tags }
    } catch {}
  }
  const plain = candidate.replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_SUMMARY_CHARS)
  return plain ? { summary: plain, tags: [] } : null
}

/**
 * @param {{ data: string, url?: string }} img
 * @returns {string}
 */
function imageFingerprint(img) {
  const url = String(img.url || '').trim()
  if (url) return `u:${url}`
  const hash = createHash('sha256').update(String(img.data || '').slice(0, 4096)).digest('hex').slice(0, 20)
  return `h:${hash}`
}

/**
 * 估算 base64 数据字节数。
 * @param {string} b64
 * @returns {number}
 */
function approxBase64Bytes(b64) {
  const len = String(b64 || '').length
  return Math.floor((len * 3) / 4)
}

/**
 * @typedef {{
 *   visualCountToday?: () => number,
 *   recordVisual?: (arg: {
 *     chatId?: string,
 *     window?: string,
 *     userId?: string,
 *     who?: string,
 *     mediaKind: string,
 *     summary: string,
 *     tags: string[],
 *     messageId?: string,
 *     perceptionId?: number | null,
 *     at?: number,
 *   }) => unknown,
 * }} VisualMindBridge
 */

/**
 * 创建后台视觉记忆记录器。
 * @param {{
 *   dsh: import('../core/llm.js').DshLlmCtx,
 *   getConfig: () => import('../../types/kith-chat.d.ts').HubConfig,
 *   getMind: () => VisualMindBridge | null | undefined,
 *   log: { debug: (...a: unknown[]) => void, warn: (...a: unknown[]) => void },
 *   isDisposed?: () => boolean,
 *   askModelFn?: typeof askModel,
 *   canUnderstandFn?: typeof canUnderstandImages,
 *   now?: () => number,
 * }} deps
 */
export function createVisualMemoryRecorder({
  dsh,
  getConfig,
  getMind,
  log,
  isDisposed = () => false,
  askModelFn = askModel,
  canUnderstandFn = canUnderstandImages,
  now = () => Date.now(),
}) {
  /** @type {Map<string, number>} */
  const recentFingerprints = new Map()
  /** @type {Set<string>} */
  const activeWindows = new Set()
  let inFlight = 0
  let reservedToday = 0

  /** 清理过期去重缓存。 @param {number} ts */
  function pruneDedup(ts) {
    for (const [k, at] of recentFingerprints) {
      if (ts - at > DEDUP_TTL_MS) recentFingerprints.delete(k)
    }
    while (recentFingerprints.size > DEDUP_MAX_ENTRIES) {
      const first = recentFingerprints.keys().next().value
      if (first === undefined) break
      recentFingerprints.delete(first)
    }
  }

  /** @param {import('../../types/kith-chat.d.ts').HubConfig} cfg */
  function dailyCapOf(cfg) {
    const raw = Number(cfg?.mind?.visualMemoryDailyCap)
    if (!Number.isFinite(raw)) return 30
    return Math.max(0, Math.min(200, Math.round(raw)))
  }

  /**
   * 尝试占一个今日写入名额（防并发连发超额）。
   * @param {import('../../types/kith-chat.d.ts').HubConfig} cfg
   * @param {VisualMindBridge | null | undefined} mind
   */
  function tryReserveCap(cfg, mind) {
    if (!mind || typeof mind.recordVisual !== 'function' || typeof mind.visualCountToday !== 'function') return false
    if (cfg?.debug) return false
    const cap = dailyCapOf(cfg)
    if (cap <= 0) return false
    const used = Number(mind.visualCountToday()) || 0
    if (used + reservedToday >= cap) return false
    reservedToday++
    return true
  }

  /**
   * 后台异步记录聊天收到的照片或短视频抽帧（fire-and-forget，绝不抛出、不阻塞主链路）。
   * @param {{
   *   chatId: string,
   *   userId: string,
   *   nickname?: string,
   *   messageId?: string,
   *   mediaKind: 'image' | 'video',
   *   images: Array<{ data: string, mediaType: string, url?: string, bytes?: number, frames?: number, isSticker?: boolean }>,
   *   text?: string,
   * }} args
   * @returns {Promise<boolean>}
   */
  async function recordTurn(args) {
    if (isDisposed()) return false
    const cfg = getConfig()
    const mind = getMind()
    if (!mind || typeof mind.recordVisual !== 'function') return false
    const scopeKey = String(args.chatId || '').trim()
    if (!scopeKey || !Array.isArray(args.images) || !args.images.length) return false
    const lockKey = `${scopeKey}:${args.mediaKind}`

    // 并发与单窗防重入节流：防止连发图造成额度风暴，同时允许同条消息的图片与短视频各自沉淀
    if (inFlight >= MAX_CONCURRENT || activeWindows.has(lockKey)) return false

    const ts = now()
    pruneDedup(ts)
    const eligible = args.images.filter((img) => {
      if (!img || typeof img.data !== 'string' || !img.data.length) return false
      if (img.isSticker) return false
      const byteSize = typeof img.bytes === 'number' ? img.bytes : approxBase64Bytes(img.data)
      if (args.mediaKind === 'image' && byteSize < MIN_PHOTO_BYTES) return false
      const fp = `${scopeKey}|${args.mediaKind}|${imageFingerprint(img)}`
      if (recentFingerprints.has(fp)) return false
      return true
    }).slice(0, MAX_BATCH_IMAGES)

    if (!eligible.length) return false
    if (!tryReserveCap(cfg, mind)) return false

    inFlight++
    activeWindows.add(lockKey)
    try {
      for (const img of eligible) {
        recentFingerprints.set(`${scopeKey}|${args.mediaKind}|${imageFingerprint(img)}`, ts)
      }
      const canSee = await canUnderstandFn(dsh, cfg)
      if (canSee === false || isDisposed()) return false
      const kindDesc = args.mediaKind === 'video' ? '对方发来的短视频抽帧画面（按时间顺序）' : '对方发来的聊天图片'
      const sender = String(args.nickname || args.userId || '对方').trim()
      const note = String(args.text || '').replace(/\s+/g, ' ').trim().slice(0, 120)
      const prompt = [
        `来源：${sender}发来的${kindDesc}（共 ${eligible.length} 张）。`,
        note ? `附带消息文本：${note}` : '',
        '请按要求输出 JSON 视觉摘要与短标签。',
      ].filter(Boolean).join('\n')

      const raw = await askModelFn(dsh, {
        system: VISUAL_SYSTEM_PROMPT,
        text: prompt,
        images: eligible.map((img) => ({ data: img.data, mediaType: img.mediaType || 'image/jpeg' })),
        maxTokens: 180,
        temperature: 0.2,
        signal: AbortSignal.timeout(VISION_ASK_TIMEOUT_MS),
        cfg,
        module: 'mind:visual',
        retryEmpty: false,
      })
      if (isDisposed()) return false
      const parsed = parseVisualSummary(raw)
      if (!parsed) return false

      const wrote = mind.recordVisual({
        chatId: args.chatId,
        userId: args.userId,
        mediaKind: args.mediaKind,
        summary: parsed.summary,
        tags: parsed.tags,
        messageId: args.messageId,
        at: now(),
      })
      return Boolean(wrote)
    } catch (err) {
      log.debug('后台视觉记忆生成失败（已跳过）：', err instanceof Error ? err.message : String(err))
      return false
    } finally {
      inFlight = Math.max(0, inFlight - 1)
      reservedToday = Math.max(0, reservedToday - 1)
      activeWindows.delete(lockKey)
    }
  }

  /**
   * 同步理解外部配图（例如 QQ 空间好友动态配图），并在额度内可选写入作用域隔离的视觉记忆。
   * @param {{
   *   images: Array<{ data: string, mediaType: string, url?: string }>,
   *   context?: string,
   *   window?: string,
   *   chatId?: string,
   *   who?: string,
   *   userId?: string,
   *   mediaKind?: string,
   *   recordVisual?: boolean,
   * }} args
   * @returns {Promise<{ ok: boolean, summary: string, tags: string[], saved?: boolean }>}
   */
  async function understandImages(args) {
    if (isDisposed() || !Array.isArray(args.images) || !args.images.length) {
      return { ok: false, summary: '', tags: [] }
    }
    const cfg = getConfig()
    try {
      const canSee = await canUnderstandFn(dsh, cfg)
      if (canSee === false || isDisposed()) return { ok: false, summary: '', tags: [] }
      const batch = args.images.filter((i) => i && typeof i.data === 'string' && i.data.length > 0).slice(0, 2)
      if (!batch.length) return { ok: false, summary: '', tags: [] }
      const prompt = [
        args.context ? `动态上下文：${String(args.context).replace(/\s+/g, ' ').trim().slice(0, 200)}` : '',
        `共 ${batch.length} 张配图，请按要求输出 JSON 视觉摘要与短标签。`,
      ].filter(Boolean).join('\n')
      const raw = await askModelFn(dsh, {
        system: VISUAL_SYSTEM_PROMPT,
        text: prompt,
        images: batch.map((img) => ({ data: img.data, mediaType: img.mediaType || 'image/jpeg' })),
        maxTokens: 200,
        temperature: 0.2,
        signal: AbortSignal.timeout(VISION_ASK_TIMEOUT_MS),
        cfg,
        module: 'qzone:visual',
        retryEmpty: false,
      })
      if (isDisposed()) return { ok: false, summary: '', tags: [] }
      const parsed = parseVisualSummary(raw)
      if (!parsed) return { ok: false, summary: '', tags: [] }

      let saved = false
      if (args.recordVisual !== false) {
        const mind = getMind()
        const targetWin = String(args.window || args.chatId || '').trim()
        const ts = now()
        pruneDedup(ts)
        const fp = `${targetWin}|${args.mediaKind || 'qzone_image'}|${imageFingerprint(batch[0])}`
        if (targetWin && !recentFingerprints.has(fp) && tryReserveCap(cfg, mind)) {
          try {
            recentFingerprints.set(fp, ts)
            const wrote = mind?.recordVisual?.({
              window: args.window,
              chatId: args.chatId,
              who: args.who,
              userId: args.userId,
              mediaKind: args.mediaKind || 'qzone_image',
              summary: parsed.summary,
              tags: parsed.tags,
              at: now(),
            })
            saved = Boolean(wrote)
          } finally {
            reservedToday = Math.max(0, reservedToday - 1)
          }
        }
      }
      return { ok: true, summary: parsed.summary, tags: parsed.tags, saved }
    } catch (err) {
      log.debug('配图视觉理解失败（降级为纯文本）：', err instanceof Error ? err.message : String(err))
      return { ok: false, summary: '', tags: [] }
    }
  }

  return {
    recordTurn: (/** @type {Parameters<typeof recordTurn>[0]} */ args) => { void recordTurn(args) },
    recordTurnAsync: recordTurn,
    understandImages,
    clearRuntime: () => { recentFingerprints.clear(); activeWindows.clear(); inFlight = 0; reservedToday = 0 },
  }
}
