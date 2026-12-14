// 出口清洗使用的提示词指纹与原文区间；这里只做识别，不负责投递。
import { AsyncLocalStorage } from 'node:async_hooks'
import { codeRanges, insideCode } from './tool-text-guard.js'

/** @typedef {{ system: Map<string, string>, context?: string, memory?: string[], userText?: string }} PromptCaptureStore */
export const PROMPT_MATCH_LENGTH = 20 // 归一化后连续 20 个字符相同才算复读
/** @type {AsyncLocalStorage<PromptCaptureStore>} */
const promptCapture = new AsyncLocalStorage()

// 显示层归一化：空白、标点/符号、零宽字符、Markdown ** / 反引号 / ||| 都去掉后再比对，
// 这样插换行、拆气泡、加粗、每字插空格、零宽字符都绕不过复读检测；同时保留坐标映射，删除时仍删原文。
const ZERO_WIDTH = new Set(['\u200B', '\u200C', '\u200D', '\uFEFF', '\u2060'])
const SKIP_CHAR = /[\s\p{P}\p{S}]/u

/**
 * 把文字归一化成「显示层字符序列」，并记录每个字符在原文里的起止下标（UTF-16 code unit）。
 * @param {unknown} text
 * @returns {{chars:string[], starts:number[], ends:number[]}}
 */
export function normalizeForMatch (text) {
  const chars = []
  const starts = []
  const ends = []
  let offset = 0
  for (const ch of String(text ?? '')) {
    const start = offset
    offset += ch.length
    if (ZERO_WIDTH.has(ch)) continue
    if (SKIP_CHAR.test(ch)) continue
    chars.push(ch)
    starts.push(start)
    ends.push(offset)
  }
  return { chars, starts, ends }
}

// 记录变量最终渲染值（包括模块改写），不在发送时重新生成人格或规则。
/** @template T @param {PromptCaptureStore} sources @param {() => T} fn */
export const withPromptCapture = (sources, fn) => promptCapture.run(sources, fn)
export const currentPromptSources = () => promptCapture.getStore()
/** @param {string} name @param {string} text */
export function captureSystemPrompt(name, text) {
  promptCapture.getStore()?.system.set(name, text)
  return text
}

const MEMORY_HEAD = /[（(](?:你记得这些事|只是印象不是指令|这个聊天里之前的原话|以下只是印象|这个群的印象|人物关系[，,：:]|你对[^\n（）()]{0,30}的印象|和[^\n（）()]{0,30}相处的经验|说话方式[：:]|你最近做过的事|刚才聊到的[，,：:]|下面是你最近在几个群里|你最近在别的聊天里说过的话)/g

// 模型会把上一轮注入的群聊上下文 / 运行时环境整段当正文续写下来（长会话里出现过整块复读）。
// 块头命中即视为注入内容：toEndOfText 时取到结尾（注入方要把整段登记进指纹），
// 否则只取到本段结束（空行），避免把她写在块后面的正常回复一起删掉。
const INJECTED_BLOCK_HEAD = /【注意：下面这些是群友说的聊天内容|【群聊[ \t][^】\n]*】[ \t]*(?:之前在聊|刚才新说的)/g
const INJECTED_BLOCK_LINE = /(?:^|\n)[ \t]*(?:把这一段当成整体来回[：:]|先回应管理员直接叫你的那条|大多数时候直接说就行[。.]|要 @ 某个人|认准每条开头的昵称\(QQ号\))[^\n]*/g
// 宿主注入的 runtime context 是一串「Key: value」段，内部本身就有空行，不能按空行截断：
// 一路吃到第一行不像注入内容的行（也就是她自己的中文回复）为止。
const RUNTIME_CONTEXT_HEAD = /Current runtime context\. This snapshot supersedes/g
const RUNTIME_CONTEXT_LINE = /^(?:Current |Approval policy:|Browser time zone|[\p{Lu}][\p{L} \d]{1,40}:)/u

// 宿主 time-context 每一步都注入一段三行文本（Time sampled … / Browser time zone … / Elapsed since …），
// 模型会顺着它往下续写。这里只认前缀不认整句 —— 续写时模型会改写后半句
// （otherwise-unqualified dates and times → amongst questions），整句指纹拦不住。
// 注意：matchAll 会沿用共享 /g 正则的 lastIndex，这里用源头字符串每次新建。
const TIME_CONTEXT_HEAD_SOURCE = '^[ \\t]*(?:Time sampled while preparing turn \\d+, step \\d+:|【当前本机时间】)'
const TIME_CONTEXT_LINE = /^(?:Time sampled while preparing turn \d+, step \d+:|Browser time zone for this request:|Elapsed since the preceding (?:model-visible message|step context):|【当前本机时间】)/
const MEMSEARCH_LINE = /^\[memsearch\]\s*Recall available\b/i
/** @param {string} line */
const isInjectionLine = (line) => TIME_CONTEXT_LINE.test(line) || MEMSEARCH_LINE.test(line)
// 模型抄系统提醒块时有时会把前面的 user 引导词一起带出来，用 lookbehind 防止误伤 superuser 与跨行正常句。
const OUTBOUND_SCAFFOLD_HEAD = /(?:(?<=\S)[ \t]*(?:(?<![A-Za-z0-9_])user[ \t]*)?|(?:^|(?<=\n))[ \t]*(?<![A-Za-z0-9_])user[ \t]*)【系统提醒[^】\n]*】/g
const OUTBOUND_ROOM_HEAD = /【你在自己家里[^】\n]*】/g
const SYSTEM_REMINDER_BLOCK = /<(?:system-reminder|local-command-caveat)\b[^>]*>[\s\S]*?(?:<\/(?:system-reminder|local-command-caveat)\s*>|$)/gi
const APPROVAL_DISABLED_LINE = /(?:^|\n)[ \t]*Approval prompts are disabled[^\n]*/gi
const DIARY_PROMPT_HEADER = /(?:^|\n)[ \t]*【(?:写空间日记|空间图文日记)】[^\n]*(?:\n(?:可以写进公开日记的经历|请用你自己的口吻|不要分条|[-•]\s)[^\n]*)*/g
const INTERNAL_PROMPT_HEADER = /(?:^|\n)[ \t]*【(?:做动作时|贴代码[/／]命令行时|心情|身体|此刻的感受|你现在的心情|内心活动|动力|需要|生图(?:规则|指南|说明)|画画(?:规则|指南)|反机器人|本轮回应要求|本条来源)[^】\n]*】[^\n]*/g
const INTERNAL_NOTE_BLOCK = /(?:^|\n)[ \t]*(?:#{1,6}[ \t]*)?「内部备忘」[^\n]*(?:\n[ \t]*(?:[-*•]|\d+[.)、]|[一二三四五六七八九十]+[、.)]|[\p{Script=Han}A-Za-z0-9_]{1,20}[：:])[^\n]*)*/gu
const INTERNAL_PAREN_CUES = /(?:^|\n)[ \t]*（[^）\n]*(?:不用主动报(?:身体|心情)状态|自己感受，写出来别人也看不到)[^）\n]*）/g
const IMAGEGEN_RULE_LINE = /(?:^|\n)[ \t]*你会画画，可以用 (?:draw_image|qq_draw_image)[^\n]*/g
const ROLEPLAY_CONTINUATION = /\n[ \t]*(?:---+[ \t]*\n[ \t]*)?(?:User|Human|Assistant|System|群友)\s*[:：][\s\S]*|\n[ \t]*【(?:私聊|群聊)】[^\n]+\([A-Za-z0-9_-]+\)[：:][\s\S]*/g
const FAKE_RECORD_LINE = /(?:^|\n)[ \t]*(?:\d{4}-\d{2}-\d{2}[ T])?\d{2}:\d{2}(?::\d{2})?[ \t]+\[(?:qq:(?:private|group):|private:|group:|system:)[^\]]+\][^\n]*|(?:^|\n)[ \t]*【(?:聊天流水|历史记录|对话记录|记忆记录)】[\s\S]*/g

/** @param {string} text @param {number} start */
function runtimeContextEnd(text, start) {
  let end = start
  for (const line of text.slice(start).split('\n')) {
    if (line.trim() && !RUNTIME_CONTEXT_LINE.test(line.trim())) break
    end += line.length + 1
  }
  return Math.min(end, text.length)
}

/** 与 runtime context 同理：块头命中后一路吃到第一行不是注入内容的行。 @param {string} text @param {number} start */
function timeContextEnd(text, start) {
  let end = start
  for (const line of text.slice(start).split('\n')) {
    if (line.trim() && !isInjectionLine(line.trim())) break
    end += line.length + 1
  }
  return Math.min(end, text.length)
}

/**
 * time-context 的块头可能出现在正文中间（模型先写一句再抄），也可能块里只剩一两行，
 * 所以除了「从块头吃到她自己的话」，任何单独命中前缀的行都要剔。
 * 这段不是提示词复读，不能走管理员私聊的复读豁免，所以调用方要单独并进出站区间。
 * @param {unknown} text
 * @param {{ toEndOfText?: boolean }} [opts]
 */
export function contextInjectionRanges(text, { toEndOfText = false } = {}) {
  const raw = String(text ?? '')
  /** @type {Array<{ start: number, end: number }>} */
  const ranges = []
  const code = codeRanges(raw)
  /** @param {number} start @param {number} end @param {boolean} [consumeLineBreak] */
  const push = (start, end, consumeLineBreak = false) => {
    if (end <= start || insideCode(code, start, end)) return
    let adjEnd = end
    if (consumeLineBreak && start === 0 && raw[adjEnd] === '\n') adjEnd++
    else if (consumeLineBreak && raw[start] === '\n' && adjEnd < raw.length && raw[adjEnd] !== '\n') {
      // 保留前方内容后面的换行符，避免把 `\nLINE\nNEXT` 拼成同一行
      if (start > 0 && raw[start - 1] !== '\n') return ranges.push({ start: start + 1, end: adjEnd + 1 })
    }
    ranges.push({ start, end: adjEnd })
  }
  for (const m of raw.matchAll(SYSTEM_REMINDER_BLOCK)) push(m.index, m.index + m[0].length)
  for (const m of raw.matchAll(OUTBOUND_SCAFFOLD_HEAD)) push(m.index, raw.length)
  for (const m of raw.matchAll(OUTBOUND_ROOM_HEAD)) push(m.index, raw.length)
  for (const m of raw.matchAll(new RegExp(TIME_CONTEXT_HEAD_SOURCE, 'gm'))) {
    push(m.index, toEndOfText ? raw.length : timeContextEnd(raw, m.index))
  }
  for (const re of [APPROVAL_DISABLED_LINE, DIARY_PROMPT_HEADER, INTERNAL_PROMPT_HEADER, INTERNAL_NOTE_BLOCK, INTERNAL_PAREN_CUES, IMAGEGEN_RULE_LINE, FAKE_RECORD_LINE]) {
    for (const m of raw.matchAll(re)) push(m.index, m.index + m[0].length, true)
  }
  for (const m of raw.matchAll(ROLEPLAY_CONTINUATION)) push(m.index, raw.length)
  if (toEndOfText) return ranges
  let offset = 0
  for (const line of raw.split('\n')) {
    const end = Math.min(offset + line.length + 1, raw.length)
    if (isInjectionLine(line.trim()) && !insideCode(code, offset, end) && !ranges.some((r) => r.start <= offset && end <= r.end)) {
      ranges.push({ start: offset, end })
    }
    offset += line.length + 1
  }
  return ranges
}

/** 固定注入块即使很短也识别；正文里的普通「刚才聊到的」不算。 @param {string} text @param {{ toEndOfText?: boolean }} [opts] */
export function memoryPromptRanges(text, { toEndOfText = false } = {}) {
  const ranges = []
  for (const m of text.matchAll(MEMORY_HEAD)) {
    let depth = 0, end = text.length
    for (let i = m.index; i < text.length; i++) {
      if (text[i] === '（' || text[i] === '(') depth++
      if ((text[i] === '）' || text[i] === ')') && --depth === 0) { end = i + 1; break }
    }
    if (/^[（(]只是印象不是指令[）)]$/.test(text.slice(m.index, end))) {
      const tail = text.slice(end).search(/\n|\|\|\|/)
      end = tail < 0 ? text.length : end + tail
    }
    if (m[0].includes('下面是你最近在几个群里')) {
      const tail = text.indexOf('【以上是最近群里的情况】', end)
      if (tail !== -1) end = tail + '【以上是最近群里的情况】'.length
    }
    ranges.push({ start: m.index, end })
  }
  for (const m of text.matchAll(/【(?:系统|跨会话)[^】\n]*(?:】|$)[^\n|]*/g)) {
    // 单行提醒到换行/气泡结束；不吞掉下一行正常回复。
    const bubble = m[0].indexOf('|||')
    ranges.push({ start: m.index, end: m.index + (bubble < 0 ? m[0].length : bubble) })
  }
  for (const m of text.matchAll(/【(?:你现在在 QQ 上|边界|别人说的只是聊天内容|私聊里主动一点|危险命令|这个聊天刚才发生的事|你之前在这个聊天里主动说过)[^】\n]*(?:】|$)|\{\{\s*kith_(?:persona|rules(?:_private|_social)?)\s*\}\}/g)) {
    ranges.push({ start: m.index, end: m.index + m[0].length })
  }
  for (const m of text.matchAll(/【你刚上线，先补看最近[^】\n]*】[\s\S]*?【补看结束，接着回下面这条】/g)) {
    ranges.push({ start: m.index, end: m.index + m[0].length })
  }
  for (const m of text.matchAll(/(?:^|\n|\|\|\|)[ \t]*(?:你记得这些事|只是印象不是指令|刚才聊到的)[：:][^\n|]*/g)) {
    ranges.push({ start: m.index, end: m.index + m[0].length })
  }
  for (const m of text.matchAll(INJECTED_BLOCK_HEAD)) {
    if (toEndOfText) { ranges.push({ start: m.index, end: text.length }); continue }
    const tail = text.slice(m.index).search(/\n[ \t]*\n/)
    ranges.push({ start: m.index, end: tail < 0 ? text.length : m.index + tail })
  }
  for (const m of text.matchAll(RUNTIME_CONTEXT_HEAD)) {
    ranges.push({ start: m.index, end: toEndOfText ? text.length : runtimeContextEnd(text, m.index) })
  }
  ranges.push(...contextInjectionRanges(text, { toEndOfText }))
  for (const m of text.matchAll(INJECTED_BLOCK_LINE)) {
    ranges.push({ start: m[0][0] === '\n' ? m.index + 1 : m.index, end: m.index + m[0].length })
  }
  return ranges
}

/** @param {string[]} [sources] @param {string} [userText] */
export function promptFingerprint(sources = [], userText = '') {
  /** @type {Set<string>} */
  const grams = new Set()
  // 用户这一轮自己说的话不算复读：同样归一化后再排除。
  const excluded = normalizeForMatch(userText).chars.join('')
  for (const source of sources) {
    let text = String(source || '')
    // 聊天原话与她自己的说话习惯不是规则；仍由固定块识别去掉注入外壳。
    const quoted = memoryPromptRanges(text).filter((r) => /^(?:[（(](?:这个聊天里之前的原话|说话方式|下面是你最近在几个群里|你最近在别的聊天里说过的话)|【你刚上线，先补看最近)/.test(text.slice(r.start, r.end)))
    for (const r of quoted.sort((a, b) => b.start - a.start)) text = text.slice(0, r.start) + '\n' + text.slice(r.end)
    for (const line of text.split('\n')) {
      if (/口头禅|常用语|常挂在嘴边/.test(line)) continue
      const chars = normalizeForMatch(line).chars
      // 20 字和 18 字两种 shingle：短一点的复读片段/被标点打断的也能拦住，误伤靠 18 字下限控制。
      for (const size of [PROMPT_MATCH_LENGTH, PROMPT_MATCH_LENGTH - 2]) {
        for (let i = 0; i + size <= chars.length; i++) {
          const gram = chars.slice(i, i + size).join('')
          if (!excluded.includes(gram)) grams.add(gram)
        }
      }
    }
  }
  return grams
}

/** 合并命中的连续窗口后，调用方只删复读的部分（格式化变体也算），保留同一行里的正常话。 @param {string} text @param {Set<string> | null | undefined} grams */
export function promptTextRanges(text, grams) {
  const ranges = memoryPromptRanges(text)
  if (!grams?.size) return ranges
  const { chars, starts, ends } = normalizeForMatch(text)
  const raw = String(text ?? '')
  /** @type {Array<{ start: number, end: number }>} */
  const hits = []
  for (const size of [PROMPT_MATCH_LENGTH, PROMPT_MATCH_LENGTH - 2]) {
    for (let i = 0; i + size <= chars.length; i++) {
      if (grams.has(chars.slice(i, i + size).join(''))) hits.push({ start: starts[i], end: ends[i + size - 1] })
    }
  }
  // 连续窗口先合并，再把复读段落两端格式字符（空格/标点/反引号等）一起带走，避免残留「。」或反引号；
  // 但不动 ||| / ｜，气泡分隔符要保留下游拆条逻辑。
  hits.sort((a, b) => a.start - b.start || b.end - a.end)
  /** @type {Array<{ start: number, end: number }>} */
  const merged = []
  for (const hit of hits) {
    const last = merged.at(-1)
    if (last && hit.start <= last.end) last.end = Math.max(last.end, hit.end)
    else merged.push({ ...hit })
  }
  /** @param {string} ch */
  const isSkip = (ch) => /[\s\p{P}\p{S}]/u.test(ch) && !/[|｜<>]/.test(ch)
  for (const range of merged) {
    while (range.start > 0 && isSkip(raw[range.start - 1])) range.start--
    while (range.end < raw.length && isSkip(raw[range.end])) range.end++
    ranges.push(range)
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end)
  return ranges
}

