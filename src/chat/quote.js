// 引用消息解析：QQ 引用只有 message_id，正文要再取一次；带短期缓存。
import { expandQuotedForwards } from '../channels/forward-format.js'

const CACHE_MAX = 200

/**
 * @typedef {{ ok: boolean, who: string, uid: string, text: string, images: unknown[], stickers: unknown[], records: number, isBot: boolean, at: number, chatId: string, time: number }} QuoteCacheItem
 * @param {{
 *   channelOf: (chatId: string) => {
 *     quote?: (chatId: string, id: string) => Promise<{ time: number, userId: string, nickname: string, msg: { text?: string, images?: unknown[], stickers?: unknown[], records?: unknown[], forwards?: unknown[], forwardExpanded?: boolean } }>,
 *     forward?: (id: unknown, opts?: { maxDepth?: number }) => Promise<{ lines: string[], images: unknown[], stickers: unknown[] }>,
 *   } | null | undefined,
 *   getConfig: () => { botQQ?: unknown },
 *   selfId: unknown,
 *   log: { debug: (...a: unknown[]) => void },
 * }} deps
 */
export function createQuoteResolver({ channelOf, getConfig, selfId, log }) {
  /** @type {Map<string, QuoteCacheItem>} */
  const cache = new Map() // chatId|replyId → { ok, who, uid, text, images, stickers, records, isBot }

  /** @param {unknown} replyId @param {unknown} [ctx] */
  async function quotedInfo(replyId, ctx = null) {
    const id = String(replyId || '')
    if (!id) return null
    const c = ctx && typeof ctx === 'object' ? /** @type {{ chatId?: unknown, groupId?: unknown, userId?: unknown }} */ (ctx) : null
    const chatId = String(c?.chatId || (c?.groupId ? `group:${c.groupId}` : c?.userId ? `private:${c.userId}` : ''))
    const key = `${chatId}|${id}`
    const hit = cache.get(key)
    if (hit) {
      hit.at = Date.now()
      cache.delete(key)
      cache.set(key, hit)
      return hit
    }
    /** @type {QuoteCacheItem} */
    const out = { ok: false, who: '', uid: '', text: '', images: [], stickers: [], records: 0, isBot: false, at: 0, chatId, time: 0 }
    try {
      const channel = channelOf(chatId)
      if (!channel?.quote) throw new Error('这个平台读不了引用')
      const q = await channel.quote(chatId, id)
      // 被引用那条消息的发生时间，供「今晚/昨天」按历史时刻理解。
      out.time = q.time
      out.uid = q.userId
      out.who = q.nickname
      const parsed = q.msg
      const expanded = !parsed.forwardExpanded && Array.isArray(parsed.forwards) && parsed.forwards.length && typeof channel.forward === 'function'
        ? await expandQuotedForwards(parsed, {
            readForward: (ref, opts) => /** @type {NonNullable<typeof channel.forward>} */ (channel.forward)(ref, opts),
            onError: (error) => log.debug(`引用里的合并转发展开失败（${id}）：`, error instanceof Error ? error.message : String(error)),
          })
        : {
            text: String(parsed.text || '').trim(),
            images: [...(parsed.images || [])],
            stickers: [...(parsed.stickers || [])],
            expanded: Boolean(parsed.forwardExpanded),
          }
      out.text = expanded.text.slice(0, expanded.expanded ? 800 : 300)
      out.images = expanded.images
      out.stickers = expanded.stickers
      out.records = (parsed.records || []).length
      out.isBot = out.uid === String(selfId || getConfig().botQQ)
      out.ok = true
      out.at = Date.now()
    } catch (error) {
      log.debug(`引用消息没拉到（${id}）：`, error instanceof Error ? error.message : String(error))
    }
    if (out.ok) {
      const oldest = cache.keys().next().value
      if (cache.size >= CACHE_MAX && oldest !== undefined) cache.delete(oldest)
      cache.set(key, out)
    }
    return out
  }

  quotedInfo.cache = cache
  return quotedInfo
}
