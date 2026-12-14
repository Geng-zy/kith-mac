// 把模型的一轮回复拆成要发到 QQ 的「一条条消息」。
//
// 模型输出约定（写在人格卡里）：
//   - `|||` 分隔多条气泡
//   - `<voice>…</voice>` 包住的内容发成语音
//   - `<sticker:标签>` 发一张表情（可写 `<sticker:标签></sticker>`）
//   - `<poke>` = 戳一戳对方
//   - `<reply:编号>` 写在某句前面 = 这句以「引用回复」发出（群聊里引用提示词中带编号的那条消息）
//   - 整轮只输出 `[沉默]`（或空）= 这次不说话（群聊插话用）
// 另外顺手把模型偶尔漏出来的 Markdown 洗掉——QQ 不渲染 Markdown。


// 出站文本清洗在 chat/outbound-clean.js（纯字符串处理）；这里保留解析与投递，并把清洗接口原样再导出。
import { codeFences, unwrapDraftAndSay } from './output-guard.js'
import { VOICE_TAG_SOURCE, cleanSpeechForTts, splitSpeakable } from './tags.js'
import { cleanOutboundText, codeRanges, insideCode, isSilence, stripMarkdown, stripModelArtifacts } from './outbound-clean.js'
export { SILENCE, stripMarkdown, stripModelArtifacts, isSilence, stripToolText, cleanOutboundText, cleanOutboundSegments, capOutboundText } from './outbound-clean.js'

/**
 * @typedef {{ kind: 'text' | 'voice' | 'sticker' | 'image' | 'poke', value: string, replyTo?: string, code?: boolean }} ReplyItem
 * @param {unknown} text
 * @param {Parameters<typeof cleanOutboundText>[1]} [options]
 */
export function parseReply(text, options) {
  // 模型偶尔把换行写成 HTML `<br>`：当真正的换行处理；代码示例里的字面量保留。
  // 先按工具 / 提示词复读清洗，再剥掉模型漏进来的特殊 token 和消息编号（m12345 这种）。
  // 顺序不能反：特殊 token 先剥会把 DSML 工具调用拆碎，工具清洗就认不出来了
  const sanitized = cleanOutboundText(text, options)
  /** @type {string[]} */
  const fenced = []
  let masked = ''
  let cursor = 0
  let prefix = '\uE000code'
  while (sanitized.includes(prefix)) prefix += 'x'
  for (const span of codeFences(sanitized)) {
    masked += unwrapDraftAndSay(sanitized.slice(cursor, span.start)) + prefix + fenced.length + '\uE001'
    fenced.push(sanitized.slice(span.start, span.end))
    cursor = span.end
  }
  const cleaned = stripModelArtifacts(masked + unwrapDraftAndSay(sanitized.slice(cursor)))
  const code = codeRanges(cleaned)
  const raw = cleaned.replace(/<br\s*\/?>/gi, (tag, offset) => insideCode(code, offset, offset + tag.length) ? tag : '\n').trim()
  if (isSilence(raw)) return { silent: true, items: /** @type {ReplyItem[]} */ ([]) }
  /** @type {ReplyItem[]} */
  const items = []
  let replyTo = '' // 等着挂到下一条气泡上的「引用回复」编号
  /** @param {number} from */
  const attach = (from) => {
    if (replyTo && items.length > from) {
      items[from].replyTo = replyTo
      replyTo = ''
    }
  }
  for (const bubble of raw.split('|||')) {
    const part = bubble.trim()
    if (!part) continue
    // 依次切出 reply / voice / sticker / markdown 图片，其余是文字
    const re = new RegExp(`<poke\\s*\\/?>|<reply:\\s*(\\d+)\\s*>|${VOICE_TAG_SOURCE}|<sticker:([^>]+?)>(?:\\s*<\\/sticker>)?|!\\[[^\\]]*\\]\\(\\s*([^)\\s]+)\\s*\\)`, 'gi')
    let last = 0
    let m
    while ((m = re.exec(part)) !== null) {
      let from = items.length
      pushText(items, part.slice(last, m.index))
      attach(from)
      from = items.length
      if (m[0].toLowerCase().startsWith('<poke')) {
        if (!items.some((i) => i.kind === 'poke')) items.push({ kind: 'poke', value: '' })
      } else if (m[1] !== undefined) {
        replyTo = m[1]
      } else if (m[2] !== undefined) {
        const v = stripMarkdown(m[2])
        if (v && (cleanSpeechForTts(v) || splitSpeakable(v).extras)) items.push({ kind: 'voice', value: v })
      } else if (m[3] !== undefined) {
        const v = m[3].trim()
        if (v) items.push({ kind: 'sticker', value: v })
      } else if (m[4] !== undefined) {
        items.push({ kind: 'image', value: m[4] })
      }
      attach(from)
      last = re.lastIndex
    }
    const from = items.length
    pushText(items, part.slice(last))
    attach(from)
  }
  // 一轮最多引用一次，多的去掉（大多数时候正常发就好）
  let quoted = false
  for (const it of items) {
    if (!it.replyTo) continue
    if (quoted) delete it.replyTo
    quoted = true
  }
  if (items.length === 0) return { silent: true, items: /** @type {ReplyItem[]} */ ([]) }
  for (const item of items) {
    if (item.kind !== 'text' && item.kind !== 'voice') continue
    const value = item.value.replace(new RegExp(prefix + '(\\d+)\uE001', 'g'), (_, i) => fenced[Number(i)])
    if (value !== item.value) {
      item.kind = 'text'
      item.value = value
      item.code = true
    }
  }
  return { silent: false, items: capBubbles(items) }
}

const MAX_BUBBLES = 5

/** 文字气泡最多 5 条，多出来的并进最后一条（防止刷屏）。 @param {ReplyItem[]} items @returns {ReplyItem[]} */
function capBubbles(items) {
  const texts = items.filter((i) => i.kind === 'text')
  if (texts.length <= MAX_BUBBLES) return items
  const keep = new Set(texts.slice(0, MAX_BUBBLES - 1))
  const tail = texts.slice(MAX_BUBBLES - 1)
  const tailReply = tail.find((t) => t.replyTo)?.replyTo
  /** @type {ReplyItem} */
  const merged = { kind: 'text', value: tail.map((t) => t.value).join('\n'), ...(tailReply ? { replyTo: tailReply } : {}) }
  /** @type {ReplyItem[]} */
  const out = []
  let placed = false
  for (const it of items) {
    if (it.kind !== 'text' || keep.has(it)) out.push(it)
    else if (!placed) { out.push(merged); placed = true }
  }
  return out
}

/**
 * 群聊防刷屏压缩：优先合并相邻文本气泡，尽量保留末尾的 `<sticker>` / `<poke>` 等媒体互动动作，不再静默截断丢媒体。
 * @param {ReplyItem[]} items
 * @param {number} [max]
 * @returns {ReplyItem[]}
 */
export function compactGroupItems(items, max = 3) {
  if (!Array.isArray(items) || items.length <= max) return items
  const out = items.map((it) => ({ ...it }))
  /** @param {number} a @param {number} b */
  const mergePair = (a, b) => {
    const first = out[a]
    const second = out[b]
    const replyTo = first.replyTo || second.replyTo
    out[a] = {
      ...first,
      value: `${first.value}\n${second.value}`,
      ...(replyTo ? { replyTo } : {}),
      ...(first.code || second.code ? { code: true } : {}),
    }
    out.splice(b, 1)
  }
  // 1) 优先从后往前合并相邻非代码文本气泡（保留首条的节奏和末尾的媒体动作）
  while (out.length > max) {
    let idx = -1
    for (let i = out.length - 2; i >= 0; i--) {
      if (out[i].kind === 'text' && out[i + 1].kind === 'text' && !out[i].code && !out[i + 1].code) {
        idx = i
        break
      }
    }
    if (idx < 0) break
    mergePair(idx, idx + 1)
  }
  // 2) 若仍超出且存在多条文本气泡（被媒体隔开），把靠后的非代码文本并入前一条文本，保留全部媒体动作
  while (out.length > max) {
    /** @type {number[]} */
    const textIndices = []
    for (let i = 0; i < out.length; i++) {
      if (out[i].kind === 'text' && !out[i].code) textIndices.push(i)
    }
    if (textIndices.length < 2) break
    const last = textIndices[textIndices.length - 1]
    const prev = textIndices[textIndices.length - 2]
    mergePair(prev, last)
  }
  if (out.length <= max) return out
  // 3) 若几乎全是媒体条仍超出上限，尽量保留末尾的 sticker / poke 互动动作，并保持原有顺序
  /** @type {number[]} */
  const keepIdx = []
  const interactiveTail = []
  for (let i = out.length - 1; i >= 0 && interactiveTail.length < max; i--) {
    if (out[i].kind === 'sticker' || out[i].kind === 'poke') interactiveTail.push(i)
    else break
  }
  const tailSet = new Set(interactiveTail)
  for (let i = 0; i < out.length && keepIdx.length + tailSet.size < max; i++) {
    if (!tailSet.has(i)) keepIdx.push(i)
  }
  for (const idx of interactiveTail.reverse()) keepIdx.push(idx)
  keepIdx.sort((a, b) => a - b)
  return keepIdx.map((i) => out[i])
}

/** @param {string[]} lines */
const isListBlock = (lines) => lines.length > 1 && lines.filter((l) => /^(\d+[.、)]|[-*+•·])/.test(l)).length >= Math.ceil(lines.length / 2)

/**
 * 一段文字拆成几条气泡：真人打字是一行一条发出去的。
 * 代码块与有序/无序列表保持完整；非代码块长文本（含 >240 字）也允许按自然段落/换行拆成合适长度的气泡。
 * @param {unknown} text
 */
export function splitLines(text) {
  const t = String(text || '').trim()
  if (!t) return []
  if (t.includes('```')) return [t]
  const allLines = t.split(/\n+/).map((s) => s.trim()).filter(Boolean)
  if (allLines.length <= 1) return allLines
  // 像列表 / 步骤的多行内容（一大半以数字或符号开头）整段发，不拆碎步骤
  if (isListBlock(allLines)) return [t]
  if (t.length <= 240) return allLines
  // 长文本优先按空行分段：既保留段落内部的列表/结构完整性，也把自然段拆成多条气泡
  const paragraphs = t.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean)
  if (paragraphs.length <= 1) return allLines
  /** @type {string[]} */
  const out = []
  for (const p of paragraphs) {
    const pLines = p.split(/\n+/).map((s) => s.trim()).filter(Boolean)
    if (pLines.length <= 1 || isListBlock(pLines) || p.length <= 180) out.push(p)
    else out.push(...pLines)
  }
  return out
}

/**
 * 把这一轮真发出去的东西写成一行（聊天流水、记忆、下次交给她时「我说过什么」都看这行）。
 * 表情必须留名字：只写 `[sticker]` 的话，她事后认不出自己发的是哪一张——
 * 被说「乱贴表情」时连自查都做不到。
 * @param {Array<{ kind: string, value?: unknown } | null | undefined>} items
 * @param {(v: unknown) => { name?: unknown, md5?: unknown } | null} [resolveSticker]
 */
export function itemsToLine(items, resolveSticker = () => null) {
  return (items || [])
    .map((i) => {
      if (!i) return ''
      if (i.kind === 'text' || i.kind === 'voice' || i.kind === 'mention') return String(i.value ?? '')
      if (i.kind === 'sticker') {
        const raw = i.value && typeof i.value === 'object' ? /** @type {{ name?: unknown, md5?: unknown }} */ (i.value) : resolveSticker(i.value)
        const name = raw?.name ? String(raw.name) : (raw?.md5 ? String(raw.md5).slice(0, 8) : '')
        return name ? `[表情：${name}]` : '[表情]'
      }
      return `[${i.kind}]`
    })
    .filter((s) => s !== '')
    .join(' ')
}

/** 只把网关收到的消息段还原为流水正文。
 * @param {Array<{ type: string, data?: Record<string, unknown> }>} message
 * @param {{ transcript?: string, sticker?: { item: unknown, segment: { data: Record<string, unknown> } } }} [opts]
 */
export function deliveredItems(message, { transcript, sticker } = {}) {
  return message.flatMap(({ type, data }) => {
    if (type === 'reply') return []
    if (type === 'text') return typeof data?.text === 'string' && data.text.trim() ? [{ kind: 'text', value: data.text }] : []
    if (type === 'at') return [{ kind: 'mention', value: '@' + (data?.name || data?.qq || '') }]
    if (type === 'record' && transcript) return [{ kind: 'voice', value: transcript }]
    if (type === 'image' && sticker) {
      const source = sticker.segment.data
      if (source.file && data?.file === source.file
        || source.emoji_id && data?.emoji_id === source.emoji_id && data?.emoji_package_id === source.emoji_package_id) {
        return [{ kind: 'sticker', value: sticker.item }]
      }
    }
    return [{ kind: type }]
  })
}

/** 给工具和联动接口同一套回执语义。 */
export { describeDelivery } from '../core/delivery-text.js'

/** @param {ReplyItem[]} items @param {unknown} s */
function pushText(items, s) {
  const raw = String(s || '').replace(/<\/?reply[^>]*>/g, '').trim() // 写坏的引用标签直接去掉
  if (!raw || isSilence(raw)) return
  // 先按原始行结构拆分（保留 - / * / + 无序列表标记供 isListBlock 识别），再逐块洗 Markdown
  for (const chunk of splitLines(raw)) {
    const clean = stripMarkdown(chunk)
    if (clean && !isSilence(clean)) items.push({ kind: 'text', value: clean })
  }
}

/** 对方是不是明确要她发语音（「用语音说」「发个语音」「语音回我」……）。 @param {unknown} text */
export function wantsVoice(text) {
  const t = String(text || '')
  if (t.includes('不要语音') || t.includes('别发语音')) return false
  return /(用|发|来|给我|录)[^，。？！\n]{0,4}语音|语音[^，。？！\n]{0,4}(说|发|讲|回|念|唱)/.test(t)
}

/**
 * 发下一条之前停多久（毫秒）：
 * - 1–4 字微反应气泡（如「？」「等会」「笑死」「好」）：220–450ms 快连发；
 * - 正常文本：按自然打字速度 + 随机抖动；
 * - 语音气泡（`{ kind: 'voice', value }`）：按待朗读文本长度估算录音停顿（1500–4500ms）。
 * @param {string | { kind?: string, value?: unknown } | (() => number)} [next] 下一条要发的内容或气泡对象
 * @param {() => number} [rand]
 */
export function bubbleDelay(next = '', rand = Math.random) {
  /** @type {() => number} */
  let rng = rand
  let kind = 'text'
  let text = ''
  if (typeof next === 'function') {
    rng = next
  } else if (next && typeof next === 'object') {
    kind = String(next.kind || 'text')
    text = String(next.value ?? '')
  } else {
    text = String(next || '')
  }
  const r = Math.min(1, Math.max(0, Number(rng()) || 0))
  const trimmed = text.trim()
  const chars = [...trimmed].length
  if (kind === 'voice') {
    const base = Math.min(4000, 1500 + chars * 110)
    const jittered = Math.round(base * (0.9 + r * 0.25))
    return Math.min(4500, Math.max(1500, jittered))
  }
  if (kind === 'text' && chars >= 1 && chars <= 4) {
    const base = 220 + (chars - 1) * 45
    return Math.min(450, Math.max(220, Math.round(base + r * 95)))
  }
  const typing = 350 + (kind === 'text' ? chars : 0) * 110 // 大约每秒 9 个字
  return Math.round(Math.min(4500, Math.max(700, typing)) * (0.8 + r * 0.5))
}
