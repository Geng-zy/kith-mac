// @ts-check
// 纯内存撤回原文短期缓存：按规范化会话 ID 严格隔离，带 TTL 与容量上限，绝不落盘。

import { normChat } from '../channels/index.js'

const DEFAULT_TTL_MS = 10 * 60_000
const DEFAULT_MAX_PER_CHAT = 50
const DEFAULT_MAX_TOTAL = 500
const MAX_SNIPPET_CHARS = 240

/**
 * @typedef {{ userId: string, nickname: string, text: string, at: number }} RecallCacheEntry
 * @typedef {RecallCacheEntry & { seq: number }} StoredRecallEntry
 */

/**
 * 创建纯内存撤回原文缓存。
 * @param {{ ttlMs?: number, maxPerChat?: number, maxTotal?: number, now?: () => number }} [opts]
 */
export function createRecallCache({
  ttlMs = DEFAULT_TTL_MS,
  maxPerChat = DEFAULT_MAX_PER_CHAT,
  maxTotal = DEFAULT_MAX_TOTAL,
  now = Date.now,
} = {}) {
  /** @type {Map<string, Map<string, StoredRecallEntry>>} */
  const byChat = new Map()
  /** @type {Array<{ scope: string, mid: string, seq: number }>} */
  const globalQueue = []
  let totalCount = 0
  let nextSeq = 1

  /** @param {unknown} chatId */
  const scopeOf = (chatId) => {
    const raw = String(chatId || '').trim()
    if (!raw) return ''
    return normChat(raw) || raw
  }

  /** @param {string} scope @param {string} mid */
  const deleteEntry = (scope, mid) => {
    const bucket = byChat.get(scope)
    if (!bucket || !bucket.delete(mid)) return false
    totalCount = Math.max(0, totalCount - 1)
    if (bucket.size === 0) byChat.delete(scope)
    return true
  }

  /** @param {number} ts */
  const pruneExpired = (ts) => {
    for (const [scope, bucket] of byChat) {
      for (const [mid, entry] of bucket) {
        if (ts - entry.at > ttlMs) {
          bucket.delete(mid)
          totalCount = Math.max(0, totalCount - 1)
        }
      }
      if (bucket.size === 0) byChat.delete(scope)
    }
    if (globalQueue.length > maxTotal * 4) {
      let write = 0
      for (let i = 0; i < globalQueue.length; i++) {
        const item = globalQueue[i]
        if (byChat.get(item.scope)?.get(item.mid)?.seq === item.seq) globalQueue[write++] = item
      }
      globalQueue.length = write
    }
  }

  /**
   * 写入一条最近收到的消息（仅存内存）。
   * @param {string} chatId
   * @param {string} messageId
   * @param {{ userId?: unknown, nickname?: unknown, text?: unknown, at?: number }} entry
   */
  function remember(chatId, messageId, entry) {
    const scope = scopeOf(chatId)
    const mid = String(messageId || '').trim()
    if (!scope || !mid || mid === '0') return
    const ts = typeof entry?.at === 'number' ? entry.at : now()
    pruneExpired(ts)

    let bucket = byChat.get(scope)
    if (!bucket) {
      bucket = new Map()
      byChat.set(scope, bucket)
    }
    const existed = bucket.has(mid)
    if (existed) bucket.delete(mid)
    else totalCount++

    const seq = nextSeq++
    const text = String(entry?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_SNIPPET_CHARS)
    bucket.set(mid, {
      userId: String(entry?.userId ?? ''),
      nickname: String(entry?.nickname ?? ''),
      text,
      at: ts,
      seq,
    })
    globalQueue.push({ scope, mid, seq })

    while (bucket.size > maxPerChat) {
      const oldestMid = bucket.keys().next().value
      if (oldestMid === undefined) break
      bucket.delete(oldestMid)
      totalCount = Math.max(0, totalCount - 1)
    }

    while (totalCount > maxTotal && globalQueue.length > 0) {
      const oldest = globalQueue.shift()
      if (!oldest) break
      if (byChat.get(oldest.scope)?.get(oldest.mid)?.seq !== oldest.seq) continue
      deleteEntry(oldest.scope, oldest.mid)
    }
  }

  /**
   * 按严格会话作用域读取缓存（不跨会话）。
   * @param {string} chatId
   * @param {string} messageId
   * @returns {RecallCacheEntry | null}
   */
  function get(chatId, messageId) {
    const scope = scopeOf(chatId)
    const mid = String(messageId || '').trim()
    if (!scope || !mid || mid === '0') return null
    const bucket = byChat.get(scope)
    const hit = bucket?.get(mid)
    if (!hit) return null
    if (now() - hit.at > ttlMs) {
      deleteEntry(scope, mid)
      return null
    }
    return { userId: hit.userId, nickname: hit.nickname, text: hit.text, at: hit.at }
  }

  /**
   * 命中后取出并从短期缓存移除，避免重复触发。
   * @param {string} chatId
   * @param {string} messageId
   * @returns {RecallCacheEntry | null}
   */
  function take(chatId, messageId) {
    const hit = get(chatId, messageId)
    if (!hit) return null
    const scope = scopeOf(chatId)
    const mid = String(messageId || '').trim()
    deleteEntry(scope, mid)
    return { userId: hit.userId, nickname: hit.nickname, text: hit.text, at: hit.at }
  }

  function clear() {
    byChat.clear()
    globalQueue.length = 0
    totalCount = 0
  }

  return {
    remember,
    get,
    take,
    clear,
    size: () => totalCount,
  }
}
