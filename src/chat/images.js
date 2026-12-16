// 收到图片的下载、缩小和动图说明。

import { gifFrames, mimeOf } from '../core/image-info.js'
import { findFfmpeg, findSharp, shrinkImage, shrinkWithSharp } from '../core/img.js'

/**
 * @param {{
 *   getConfig: () => { local?: { ffmpegPath?: string } },
 *   channelOf: (chatId: string) => unknown,
 *   segmentBytes: (seg: unknown, chan: unknown, opts: { maxBytes: number, allowLocal: boolean }) => Promise<Buffer>,
 *   log: { debug: (...a: unknown[]) => void },
 *   maxImageBytes: number,
 *   maxMessageImages: number,
 *   modelImageBytes: number,
 * }} deps
 */
export function createImageTools({
  getConfig, channelOf, segmentBytes, log, maxImageBytes, maxMessageImages, modelImageBytes,
}) {
  /** @param {Array<{ frames: number }>} imgs */
  const animatedNote = (imgs) => {
    const n = imgs.filter((img) => img.frames > 1).length
    return n ? `（其中 ${n} 张是动图，你看到的可能只是其中一帧，别说它是静态的，也别编没看到的动作）` : ''
  }

  /** @param {Buffer} buf */
  async function fitForModel(buf) {
    if (buf.length <= modelImageBytes) return buf
    const ffmpeg = findFfmpeg(getConfig().local?.ffmpegPath || '')
    const small = (ffmpeg ? await shrinkImage(buf, 2048, ffmpeg) : null) || await shrinkWithSharp(await findSharp(), buf, 2048)
    if (!small || small.length > modelImageBytes) throw new Error(`图片 ${Math.round(buf.length / 1048576)}MB 缩不下来`)
    return small
  }

  /** @param {{ chatId: string, stickers: unknown[], images: unknown[] }} msg */
  async function imagesOf(msg) {
    const out = []
    const stickerSet = new Set(Array.isArray(msg.stickers) ? msg.stickers : [])
    for (const seg of [...(msg.stickers || []), ...(msg.images || [])].slice(0, maxMessageImages)) {
      try {
        const raw = await segmentBytes(seg, channelOf(msg.chatId), { maxBytes: maxImageBytes, allowLocal: false })
        const frames = gifFrames(raw)
        const buf = await fitForModel(raw)
        const mime = mimeOf(buf)
        if (!mime.startsWith('image/')) continue
        const segObj = seg && typeof seg === 'object' ? /** @type {{ data?: Record<string, unknown>, url?: unknown }} */ (seg) : null
        const segData = segObj?.data && typeof segObj.data === 'object' ? segObj.data : null
        const subType = Number(segData?.subType ?? segData?.sub_type ?? 0)
        const isSticker = stickerSet.has(seg) || subType === 1
        const url = String(segData?.url || segObj?.url || '').trim()
        out.push({ data: buf.toString('base64'), mediaType: mime, frames, isSticker, url, bytes: buf.length })
      } catch (error) {
        log.debug('图片下载失败：', error instanceof Error ? error.message : String(error))
      }
    }
    return out
  }

  return { animatedNote, fitForModel, imagesOf }
}
