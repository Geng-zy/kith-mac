// @ts-check
// 去人机味漏斗第 1 层（0ms 规则清洗）与第 2 层（0ms 精准打分器 + 近 6 轮防复读）。

import { VERBATIM_REQUEST, normalizeCustomCliches, polishChatProse } from './reply-style.js'

export { normalizeCustomCliches }

/**
 * @typedef {import('./reply.js').ReplyItem} HumanizeItem
 * @typedef {{ items: HumanizeItem[], changed: boolean, emptiedByScrub: boolean, emptiedCount: number, skipped: boolean }} ScrubResult
 * @typedef {{ needsRewrite: boolean, score: number, reasons: string[], families: string[] }} SmellResult
 * @typedef {{ check: (chatId: string, texts: string[]) => { repeated: boolean, reason: string }, record: (chatId: string, texts: string[]) => void, clear: (chatId?: string) => void }} AntiRepeatTracker
 */

const SERVICE_TAIL_RE = /(?:[。！!？?，,；;\s]*)(?:希望(?:这些|以上|这)?(?:信息|内容|回答|建议)?(?:能)?(?:对(?:你|您))?(?:有所|有)?帮助|(?:如果|若)(?:你|您)?(?:还有|有)(?:任何|什么|别的|其他|更多)?(?:问题|疑问|需要(?:帮忙的)?)[，,]?(?:欢迎|请)?随时(?:告诉我|问我|联系我|来找我|说)|(?:还有|有)?什么(?:我)?可以帮(?:到)?(?:你|您)(?:的)?(?:吗|么)?|(?:如有|如果有)(?:任何)?(?:其他)?(?:问题|需要)[，,]?(?:请)?随时(?:告诉我|联系我|沟通)|祝(?:你|您)(?:生活愉快|工作顺利|一切顺利|好运)|很高兴(?:能)?(?:为您|为你|帮到你)服务)[。！!？?~～\s]*$/u

const STAGE_ACTION_CUE = /顿了顿|轻笑|低笑|嗤笑|冷笑|苦笑|浅笑|笑了一声|笑了笑|扯了扯嘴角|勾了勾嘴角|嘴角(?:微扬|勾起|上扬|一勾|轻勾)|挑(?:了挑)?眉|皱(?:了皱)?眉|叹(?:了口)?气|轻叹|耸(?:了耸)?肩|眨(?:了眨)?眼|托(?:着)?腮|歪(?:了歪)?头|摇(?:了摇)?头|点(?:了点)?头|垂(?:下)?眼|抬眼|抬眸|敛眸|移开视线|盯着你|看了你一眼|沉默(?:了)?(?:片刻|一会儿|几秒)?|停顿(?:片刻|一下)?|声音(?:压低|微沉|放轻|低沉)|压低声音|喉结(?:滚动|微动)|指尖(?:轻敲|摩挲|一顿)|摊手|摆手|抱臂|揉(?:了揉)?眉心/u
const STAGE_BRACKET_RE = /(?:（([^）]{1,24})）|\(([^)]{1,24})\)|\*([^*\n]{1,24})\*)/gu
const LIST_DOT_PREFIX_RE = /^[ \t]*[1-9]\d?\.[ \t]+/gm
const LIST_DUN_PREFIX_RE = /^[ \t]*[1-9]\d?、[ \t]*(?![0-9一二三四五六七八九十两])/gmu
const FIRST_SECOND_RE = /首先[\s\S]{0,60}其次/u

// 4 大特征族（打破短句盲区：3-12 字命中即判红；避开「比较重要/确认下来/默认这个」等日常词误报）
const FLASH_PRETENTIOUS_RE = /(?:比(?:之前|刚才)(?:的)?(?:都)?(?:重|轻|稳|沉|平|强)|比(?!较).{1,6}都(?:重|轻|稳|沉|平|强)|这句话稳|声音没抖|说[得的]比谁都响|这话(?:我)?(?:记下|留着|收下|不接)|我记下了|我记得了|这个账我记住了|你这句话我记着|收不回去|行[，,]\s*我认|(?<![确默承否辨公指追])认(?:你|下来|这个|得实)|就是认了|这句话接[得的]漂亮|没接你(?:那句)?|我不(?:拦|催)|你(?:自己)?掂量|睡吧[，,]\s*我守着|你去[，,]\s*我跟|问别人还是问自己|是.{1,4}告诉你的.{0,4}还是你自己想明白的|什么心思都写[在着])/u
const FLASH_SHORT_COMMENT_RE = /^(?:很平|很直|稳|不催|我跟)[。！!~～]*$/u
const ANTITHESIS_DEEP_RE = /(?:不是.{1,18}[，,]?而是|本质上|某种程度上|某种意义上)/u
const NOVEL_RP_RE = /(?:顿了顿|尾音|扯了扯嘴角|嘴角勾起|带着一丝|眼底闪过|眸光|空气仿佛凝固|骨节分明|声音低沉|嗓音沙哑|喉结|指节泛白)/u
const AI_SERVICE_RE = /(?:首先[\s\S]{0,60}其次|(?:^|[，,。；;\n]\s*)其次[，,：:\s]|此外|不仅如此|综上所述|总而言之|值得注意的是|需要注意的是|需要我进一步|您)/u
const VOICE_WRITTEN_RE = /(?:由于|因此|然而|此外|综上所述|鉴于|与此同时|不仅如此|虽然.{4,}但是|尽管.{4,}但)/u
const VOICE_ACRONYM_RE = /\b(?!(?:OK|QQ|TV|MV|UP|BGM|COS|PK|CP)\b)[A-Z]{2,6}\b/

/** @param {HumanizeItem} item */
export const isHumanizableItem = (item) => Boolean(item && !item.code && (item.kind === 'text' || item.kind === 'voice'))

/** 剥离网文舞台动作、客服尾壳与无意义编号前缀（不伤「1、2点」等中文概数）。 @param {string} raw */
function scrubSingleBubble(raw) {
  let out = raw.replace(STAGE_BRACKET_RE, (full, g1, g2, g3) => {
    const inner = String(g1 || g2 || g3 || '').trim()
    return STAGE_ACTION_CUE.test(inner) ? '' : full
  })
  out = out.replace(LIST_DOT_PREFIX_RE, '')
  if (out.includes('\n')) out = out.replace(LIST_DUN_PREFIX_RE, '')
  for (let i = 0; i < 3; i++) {
    const next = out.replace(SERVICE_TAIL_RE, '')
    if (next === out) break
    out = next
  }
  return out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[，,；;、\s]+/u, '')
    .trim()
}

/**
 * 第 1 层：0ms 确定性规则清洗。
 * @param {HumanizeItem[]} items
 * @param {{ userText?: string, customCliches?: string | string[], applyCustomCliche?: boolean }} [opts]
 * @returns {ScrubResult}
 */
export function scrubObviousAiArtifacts(items, opts = {}) {
  const userText = String(opts.userText || '')
  if (VERBATIM_REQUEST.test(userText)) {
    return { items: [...items], changed: false, emptiedByScrub: false, emptiedCount: 0, skipped: true }
  }
  const applyCustom = Boolean(opts.applyCustomCliche)
  const custom = applyCustom ? normalizeCustomCliches(opts.customCliches) : []
  let changed = false
  let emptiedCount = 0
  const next = items.map((item) => {
    if (!isHumanizableItem(item)) return item
    const before = String(item.value || '')
    // smart/always 模式下保留「首先…其次」结构送交第 2/3 层整句口语改写，避免仅剥离句首「首先」残留病句
    const keepStructureForL2 = !applyCustom && FIRST_SECOND_RE.test(before)
    const polished = keepStructureForL2 ? before : polishChatProse(before, userText, custom, { replaceRoleplay: applyCustom })
    const cleaned = scrubSingleBubble(polished)
    if (cleaned !== before) changed = true
    if (before.trim() && !cleaned) emptiedCount++
    return cleaned === before ? item : { ...item, value: cleaned }
  })
  return { items: next, changed, emptiedByScrub: emptiedCount > 0, emptiedCount, skipped: false }
}

/** 归一化文本用于近 6 轮防复读比对（有界截断防内存膨胀）。 @param {string} text */
const normForRepeat = (text) => String(text || '').replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase().slice(0, 120)

/** 提取单轮回复的句首壳（逗号/冒号前 3-6 字，或 ≥8 字句的前 4 字）。 @param {string[]} texts */
function extractShells(texts) {
  /** @type {Set<string>} */
  const shells = new Set()
  for (const raw of texts) {
    const t = String(raw || '').trim()
    if (!t) continue
    const leadMatch = /^([^\s，,。！？!?：:；;、]{3,6})[，,：:、]/u.exec(t)
    if (leadMatch) shells.add(leadMatch[1].toLowerCase())
    const norm = normForRepeat(t)
    if (norm.length >= 8) shells.add(norm.slice(0, 4))
  }
  return [...shells]
}

/**
 * 创建有界纯内存近 N 轮防复读追踪器（LRU 淘汰旧会话，防长跑内存增长）。
 * @param {{ maxChats?: number, windowSize?: number }} [opts]
 * @returns {AntiRepeatTracker}
 */
export function createAntiRepeatTracker({ maxChats = 200, windowSize = 6 } = {}) {
  /** @type {Map<string, Array<{ norms: string[], shells: string[] }>>} */
  const history = new Map()

  /** @param {string} chatId @param {string[]} texts */
  function check(chatId, texts) {
    if (!chatId || !texts.length) return { repeated: false, reason: '' }
    const rows = history.get(chatId)
    if (!rows || !rows.length) return { repeated: false, reason: '' }
    const curNorms = texts.map(normForRepeat).filter((s) => s.length >= 6)
    const curShells = extractShells(texts)
    for (const n of curNorms) {
      if (rows.some((r) => r.norms.includes(n))) {
        return { repeated: true, reason: '近6轮复读相同句式' }
      }
    }
    const prev = rows.at(-1)
    for (const sh of curShells) {
      if (prev && prev.shells.includes(sh)) {
        return { repeated: true, reason: `连续复读句首壳(${sh})` }
      }
      const hits = rows.reduce((acc, r) => acc + (r.shells.includes(sh) ? 1 : 0), 0)
      if (hits >= 2) {
        return { repeated: true, reason: `近6轮高频复读句首壳(${sh})` }
      }
    }
    return { repeated: false, reason: '' }
  }

  /** @param {string} chatId @param {string[]} texts */
  function record(chatId, texts) {
    if (!chatId || !texts.length) return
    const norms = texts.map(normForRepeat).filter((s) => s.length >= 6)
    const shells = extractShells(texts)
    if (!norms.length && !shells.length) return
    const prev = history.get(chatId) || []
    const next = [...prev, { norms, shells }].slice(-windowSize)
    if (history.has(chatId)) history.delete(chatId)
    history.set(chatId, next)
    while (history.size > maxChats) {
      const oldest = history.keys().next().value
      if (oldest === undefined) break
      history.delete(oldest)
    }
  }

  /** @param {string} [chatId] */
  function clear(chatId) {
    if (chatId) history.delete(chatId)
    else history.clear()
  }

  return { check, record, clear }
}

/**
 * 第 2 层：0ms 精准人机味打分器（打破短句盲区，覆盖 4 大特征族 + 自定义词 + 工具后长汇报 + 语音书面化 + 近 6 轮防复读）。
 * @param {HumanizeItem[]} items
 * @param {{ userText?: string, usedTools?: boolean, customCliches?: string | string[], chatId?: string, repeatTracker?: AntiRepeatTracker | null }} [opts]
 * @returns {SmellResult}
 */
export function detectAiSmell(items, opts = {}) {
  const userText = String(opts.userText || '')
  if (VERBATIM_REQUEST.test(userText)) {
    return { needsRewrite: false, score: 0, reasons: [], families: [] }
  }
  const eligible = items.filter((it) => isHumanizableItem(it) && String(it.value || '').trim().length > 0)
  if (!eligible.length) return { needsRewrite: false, score: 0, reasons: [], families: [] }

  /** @type {Set<string>} */
  const families = new Set()
  /** @type {string[]} */
  const reasons = []
  /** @param {string} family @param {string} reason */
  const hit = (family, reason) => {
    if (!families.has(family)) {
      families.add(family)
      reasons.push(reason)
    }
  }

  const custom = normalizeCustomCliches(opts.customCliches)
  let totalChars = 0

  for (const item of eligible) {
    const text = String(item.value || '').trim()
    totalChars += text.length
    const clauses = text.split(/[，,。！？!?\n]+/u).map((c) => c.trim()).filter(Boolean)

    if (FLASH_PRETENTIOUS_RE.test(text) || FLASH_SHORT_COMMENT_RE.test(text) || clauses.some((c) => FLASH_SHORT_COMMENT_RE.test(c))) {
      hit('flash_pretentious', '女频装深沉/霸总评判腔')
    }
    if (ANTITHESIS_DEEP_RE.test(text)) {
      hit('antithesis_deep', '不是…而是…/假深刻句式')
    }
    if (NOVEL_RP_RE.test(text)) {
      hit('novel_rp', '网文舞台描写腔')
    }
    if (AI_SERVICE_RE.test(text)) {
      hit('ai_service', 'AI客服/书面汇报腔')
    }
    if (item.kind === 'voice') {
      const commaCount = (text.match(/[，,；;：:]/gu) || []).length
      const writtenLong = (text.length > 35 && VOICE_WRITTEN_RE.test(text)) || (text.length > 45 && commaCount >= 3)
      if (writtenLong || VOICE_ACRONYM_RE.test(text)) {
        hit('voice_written', '语音气泡书面化或含英文缩写')
      }
    }
    if (custom.length) {
      const matched = custom.find((word) => text.includes(word))
      if (matched) hit('custom_cliche', `命中自定义禁词(${matched})`)
    }
  }

  if (opts.usedTools && totalChars > 45) {
    hit('used_tools_report', '工具调用后长条汇报')
  }

  if (opts.chatId && opts.repeatTracker) {
    const rep = opts.repeatTracker.check(opts.chatId, eligible.map((it) => String(it.value || '')))
    if (rep.repeated) hit('anti_repeat', rep.reason)
  }

  return {
    needsRewrite: families.size > 0,
    score: families.size,
    reasons,
    families: [...families],
  }
}
