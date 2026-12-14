// 发语音：TTS 合成、时长补齐、失败回退文字、表情单独补发。

import { readFileSync } from 'node:fs'
import { splitSpeakable } from './tags.js'
import { audioDurationSec } from './voice-file.js'
import { FILE_TIMEOUT_MS } from './file-policy.js'

/**
 * @param {{
 *   cleanOutboundText: typeof import('../security/outbound-clean.js').cleanOutboundText,
 *   cleaningFor: (chatId: string) => import('../security/outbound-clean.js').CleanOutboundOptions,
 *   channelOf: (chatId: string) => { caps?: { voice?: boolean } } | null | undefined,
 *   getConfig: () => { enabled?: boolean, dryRun?: boolean, voice: { emojiSeparate?: boolean }, local?: { ffmpegPath?: string } },
 *   audienceRevision: (chatId: string) => string,
 *   outputScope: import('node:async_hooks').AsyncLocalStorage<{ chatId?: string, checkedText?: Set<string> }>,
 *   mind?: { checkOutgoingPrivacy?: (chatId: string, text: string) => Promise<boolean> } | null,
 *   tts: { speak: (text: string) => Promise<{ engine: string, file: string }> },
 *   sendText: (chatId: string, text: string, replyId?: unknown, missed?: string[], userId?: unknown, opts?: Record<string, unknown>) => Promise<unknown>,
 *   sendSegments: (chatId: string, segs: Array<{ type: string, data: Record<string, unknown> }>, note: string, opts?: Record<string, unknown>) => Promise<unknown>,
 *   log: { warn: (...a: unknown[]) => void, debug: (...a: unknown[]) => void },
 *   failStore: import('node:async_hooks').AsyncLocalStorage<string[]>,
 *   definiteFailure: (chatId: string, err: unknown) => boolean,
 *   pause?: (ms: number, signal?: AbortSignal) => Promise<void>,
 *   random?: () => number,
 * }} deps
 */
export function createVoiceSender({
  cleanOutboundText, cleaningFor, channelOf, getConfig, audienceRevision, outputScope,
  mind, tts, sendText, sendSegments, log, failStore, definiteFailure, pause, random,
}) {
  const wait = typeof pause === 'function' ? pause : (/** @type {number} */ ms, /** @type {AbortSignal | undefined} */ signal) => {
    if (signal?.aborted) return Promise.resolve()
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(undefined) }
      const timer = setTimeout(done, ms)
      signal?.addEventListener('abort', done, { once: true })
    })
  }
  const rand = typeof random === 'function' ? random : Math.random
  /** @param {unknown} err */
  const errMsg = (err) => (err instanceof Error ? err.message : String(err))
  /** @param {string} chatId @param {string} text @param {unknown} [replyId] @param {unknown} [userId] @param {{ isCurrent?: () => boolean } & Record<string, unknown>} [opts] */
  return async function sendVoice(chatId, text, replyId, userId, opts = {}) {
    text = cleanOutboundText(text, cleaningFor(chatId))
    if (!text.trim()) return false
    if (channelOf(chatId)?.caps?.voice === false) return Boolean(await sendText(chatId, text, replyId, undefined, userId, opts))
    const revision = audienceRevision(chatId)
    const scope = outputScope.getStore()
    if (!(scope?.chatId === chatId && scope.checkedText?.has(text)) && await mind?.checkOutgoingPrivacy?.(chatId, text)) return false
    const originalIsCurrent = opts.isCurrent
    const isCurrent = () => audienceRevision(chatId) === revision && (originalIsCurrent?.() ?? true)
    if (!isCurrent()) return false
    opts = { ...opts, isCurrent }
    let b64, engine, extras, transcript, voiceDuration = 0
    try {
      const split = splitSpeakable(text)
      extras = split.extras
      transcript = split.spoken
      if (!split.spoken) {
        if (!extras) return false
        throw new Error('这条语音里只有表情/符号，没有能念的字')
      }
      const voice = await tts.speak(split.spoken)
      engine = voice.engine
      b64 = readFileSync(voice.file).toString('base64')
      voiceDuration = audioDurationSec(voice.file, getConfig)
    } catch (error) {
      log.warn('语音没合成出来，改发文字：', errMsg(error))
      await sendText(chatId, text, replyId, undefined, userId, opts)
      return false
    }
    // QQ 客户端不支持「引用 / @ + 语音」同一条消息：语音条一律单独成条。
    if (replyId || userId) log.debug(`语音条不能带引用/@（QQ 限制），单独发：${chatId}`)
    try {
      const r = await sendSegments(chatId, [{ type: 'record', data: { file: 'base64://' + b64, ...(voiceDuration ? { duration: voiceDuration } : {}) } }], `[语音·${engine}] ${transcript.slice(0, 120)}`, { ...opts, transcript, throwOnError: true, timeoutMs: FILE_TIMEOUT_MS })
      if (r || getConfig().dryRun || !getConfig().enabled) {
        if (extras && getConfig().voice.emojiSeparate !== false) {
          try {
            if (!getConfig().dryRun && getConfig().enabled && !opts.simulate) {
              const r0 = Math.min(1, Math.max(0, Number(rand()) || 0))
              await wait(Math.round(350 + r0 * 450), /** @type {AbortSignal | undefined} */ (opts.signal))
              if (!isCurrent()) return true
            }
            const sent = await sendText(chatId, extras, undefined, undefined, undefined, { ...opts, quiet: true })
            log.debug(sent ? `语音后面补发了一条表情：${chatId}` : '表情没补发出去（不影响语音条）')
          } catch (error) {
            log.debug('表情没补发出去：', errMsg(error))
          }
        }
        return true
      }
      const message = '语音没有发送'
      log.warn(message)
      failStore.getStore()?.push(message)
      return false
    } catch (error) {
      if (definiteFailure(chatId, error)) {
        log.warn('语音没发出去，改发文字：', errMsg(error))
        await sendText(chatId, text, replyId, undefined, userId, opts)
      } else {
        log.warn('语音发送结果不确定，不再改发文字：', errMsg(error))
        failStore.getStore()?.push(errMsg(error))
      }
      return false
    }
  }
}
