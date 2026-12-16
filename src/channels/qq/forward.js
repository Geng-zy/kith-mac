// 合并转发：把聊天记录展开成文字，顺带收集里面的图片。转发里可以再套转发，所以按层往下拉。

import { isLegacyDirectRecord, parseMessageEvent } from './convert.js'
import { MAX_FORWARD_CHARS, forwardBody, forwardSummary, replaceForwardPlaceholder } from '../forward-format.js'

export { MAX_FORWARD_CHARS, forwardBody, forwardSummary, replaceForwardPlaceholder }

export const MAX_FORWARD_DEPTH = 5 // 最多展开几层
export const MAX_FORWARD_LINES = 200 // 一条消息里所有层加起来最多几行
export const MAX_FORWARD_IMAGES = 6 // 转发里最多带几张图给她
const MAX_LINE = 500

/** @param {unknown} res @returns {Array<Record<string, unknown>>} */
function extractForwardNodes(res) {
  if (Array.isArray(res)) return res.filter((x) => Boolean(x && typeof x === 'object'))
  if (!res || typeof res !== 'object') return []
  const r = /** @type {Record<string, unknown>} */ (res)
  if (Array.isArray(r.messages)) return r.messages.filter((x) => Boolean(x && typeof x === 'object'))
  if (Array.isArray(r.message)) return r.message.filter((x) => Boolean(x && typeof x === 'object'))
  if (r.data && typeof r.data === 'object') {
    if (Array.isArray(r.data)) return r.data.filter((x) => Boolean(x && typeof x === 'object'))
    const d = /** @type {Record<string, unknown>} */ (r.data)
    if (Array.isArray(d.messages)) return d.messages.filter((x) => Boolean(x && typeof x === 'object'))
    if (Array.isArray(d.message)) return d.message.filter((x) => Boolean(x && typeof x === 'object'))
  }
  return []
}

/** @param {Record<string, unknown>} rawNode */
function unwrapForwardNode(rawNode) {
  const d = rawNode.type === 'node' && rawNode.data && typeof rawNode.data === 'object'
    ? /** @type {Record<string, unknown>} */ (rawNode.data)
    : rawNode
  const senderObj = d.sender && typeof d.sender === 'object'
    ? /** @type {Record<string, unknown>} */ (d.sender)
    : rawNode.sender && typeof rawNode.sender === 'object'
      ? /** @type {Record<string, unknown>} */ (rawNode.sender)
      : {}
  const uid = senderObj.user_id ?? d.user_id ?? d.uin ?? rawNode.user_id ?? rawNode.uin
  const who = String(senderObj.card || senderObj.nickname || d.nickname || d.name || rawNode.nickname || (uid !== undefined && uid !== null && String(uid) !== '' ? uid : '某人'))
  const message = d.message ?? d.content ?? d.raw_message ?? rawNode.message ?? rawNode.content ?? rawNode.raw_message ?? []
  return { uid, who, message }
}

/**
 * 展开一条合并转发。
 * @typedef {{ count: number, seen: Set<unknown>, lines: string[], images: unknown[], stickers: unknown[] }} ForwardState
 * @param {{ call: (action: string, params: Record<string, unknown>, opts?: Record<string, unknown>) => Promise<unknown> }} onebot
 * @param {unknown} id
 * @param {{ selfId?: unknown, faceName?: (id: unknown) => string | undefined, log?: { warn?: (...a: unknown[]) => void, debug?: (...a: unknown[]) => void }, depth?: number, maxDepth?: number, state?: ForwardState }} [opts]
 * @returns {Promise<{lines:string[], images:unknown[], stickers:unknown[]}>} 拉不到时 lines 为空
 */
export async function readForward(onebot, id, { selfId, faceName, log, depth = 1, maxDepth = MAX_FORWARD_DEPTH, state } = {}) {
  const st = state || { count: 0, seen: new Set(), lines: [], images: [], stickers: [] }
  const inlineObj = id && typeof id === 'object' && 'nodes' in id && Array.isArray(/** @type {{ nodes?: unknown[] }} */ (id).nodes)
    ? /** @type {{ id?: unknown, nodes: unknown[] }} */ (id)
    : null
  const fid = inlineObj ? (inlineObj.id ? String(inlineObj.id) : '') : String(id ?? '').trim()
  if (fid) {
    if (st.seen.has(fid)) return st // 转发套自己时别转圈
    st.seen.add(fid)
  } else if (!inlineObj) {
    return st
  }
  const pad = '  '.repeat(depth)
  /** @type {Array<Record<string, unknown>>} */
  let nodes = []
  if (inlineObj) {
    nodes = inlineObj.nodes.filter((x) => Boolean(x && typeof x === 'object')).map((x) => /** @type {Record<string, unknown>} */ (x))
  } else {
    /** @type {string} */
    let lastReason = ''
    try {
      const res = await onebot.call('get_forward_msg', { id: fid }, { timeoutMs: 15000 })
      nodes = extractForwardNodes(res)
    } catch (error) {
      lastReason = error instanceof Error ? error.message : String(error)
    }
    if (!nodes.length) {
      try {
        const res2 = await onebot.call('get_forward_msg', { message_id: fid }, { timeoutMs: 15000 })
        nodes = extractForwardNodes(res2)
      } catch (error2) {
        lastReason = lastReason || (error2 instanceof Error ? error2.message : String(error2))
      }
    }
    if (!nodes.length && lastReason) {
      const warnFn = log?.warn || log?.debug
      warnFn?.(`拉合并转发失败（${fid.slice(0, 40)}）：${lastReason.slice(0, 160)}`)
      return st
    }
  }
  const depthCap = Math.max(1, Number(maxDepth) || MAX_FORWARD_DEPTH)
  for (const rawNode of nodes) {
    if (st.count >= MAX_FORWARD_LINES) break
    st.count++
    const { uid, who, message } = unwrapForwardNode(rawNode)
    if (isLegacyDirectRecord(message)) continue
    const m = parseMessageEvent({ message_type: 'private', user_id: /** @type {string | number | undefined} */ (uid), message }, String(selfId || ''), { faceName })
    const parts = []
    if (m.text) parts.push(m.text)
    if (m.records.length) parts.push(m.records.length > 1 ? `[语音×${m.records.length}]` : '[语音]')
    const bodyText = parts.join(' ') || (m.images.length || m.stickers.length ? '（图片/表情）' : '（空消息）')
    st.lines.push(`${pad}${who}：${bodyText.slice(0, MAX_LINE)}`)
    for (const seg of m.images) if (st.images.length + st.stickers.length < MAX_FORWARD_IMAGES) st.images.push(seg)
    for (const seg of m.stickers) if (st.images.length + st.stickers.length < MAX_FORWARD_IMAGES) st.stickers.push(seg)
    if (depth < depthCap) {
      for (const inner of m.forwards) await readForward(onebot, inner, { selfId, faceName, log, depth: depth + 1, maxDepth: depthCap, state: st })
    } else if (m.forwards.length) st.lines.push(`${pad}  （里面还有一层转发，太深了没展开）`)
  }
  return st
}
