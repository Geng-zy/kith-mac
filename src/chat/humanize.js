// @ts-check
// 去人机味三层省 Token 漏斗与第 3 层极精瘦单次「判定 + 自然口语补写」引擎。
// 强不变量：绝不在后台静默吞消息；命中或洗空必须补写自然人话发出，超时/出错 fail-open 发原文兜底。

import { askModel as defaultAskModel, defaultModel as resolveDefaultModel } from '../core/llm.js'
import { normalizeHumanizeConfig } from '../core/config-normalize-chat.js'
import { VERBATIM_REQUEST } from './reply-style.js'
import { createAntiRepeatTracker, detectAiSmell, isHumanizableItem, scrubObviousAiArtifacts } from './humanize-rules.js'

export { normalizeHumanizeConfig }

/**
 * @typedef {import('./reply.js').ReplyItem} HumanizeItem
 * @typedef {import('../../types/kith-core.d.ts').ChatHumanizeConfig} HumanizeConfig
 * @typedef {{ provider: string, model: string }} ModelRef
 * @typedef {{ kind: 'local' } | { kind: 'remote', provider: string, model: string } | null} ResolvedHumanizeTarget
 */

const SYSTEM_PROMPT = [
  '你是手机聊天口语质检员。以下4类必判pass:false并改成熟人随手发的自然短口语：①AI客服/百科腔与工具长汇报；②网文霸总装深沉评判腔（点评轻重稳沉、「这话我记下了/行，我认/不拦/你掂量/问别人还是问自己」）；③不是…而是…/假深刻；④舞台动作描写或voice含书面长句/英文缩写。',
  '改写红线：保留核心事实与意图、不编造新细节、尽量保持气泡条数且voice须能一口气念出、不输出多余标签或解释。',
  '正反例：坏["这句话稳，我记下了"]→好["哈哈行，那就这么说定了"]；坏["这不是敷衍，而是我认真想过的。"]→好["我真没敷衍你，刚才认真想过的"]。',
  '只输出严格JSON：{"pass":true,"bubbles":[]} 或 {"pass":false,"bubbles":["自然口语1",...]}。若原句已被洗空必判pass:false并补写非空口语。',
].join('\n')

/** @param {string} text @param {number} max */
const clip = (text, max) => {
  const s = String(text || '').replace(/\s+/g, ' ').trim()
  return [...s].length <= max ? s : [...s].slice(0, max).join('')
}

/** @param {unknown} m @returns {m is ModelRef} */
const isFlashModel = (m) => {
  if (!m || typeof m !== 'object') return false
  const rec = /** @type {Record<string, unknown>} */ (m)
  const provider = String(rec.provider || '').trim()
  const model = String(rec.model || '').trim()
  return Boolean(provider && model) && (/deepseek.*flash/i.test(model) || (/deepseek/i.test(provider) && /flash/i.test(model)))
}

/**
 * 解析第 3 层改写模型：local 仅本地、custom 不完整回退 auto-flash、auto-flash 优先匹配当前聊天 provider 的 DeepSeek Flash。
 * @param {{ humanizeCfg: HumanizeConfig, cfg: Record<string, unknown>, chatId?: string, dsh?: import('../core/llm.js').DshLlmCtx | null, availableModels?: (() => unknown) | null, getChatModel?: ((chatId: string) => ModelRef | null | undefined) | null }} args
 * @returns {ResolvedHumanizeTarget}
 */
export function resolveHumanizeTarget({ humanizeCfg, cfg, chatId = '', dsh, availableModels, getChatModel }) {
  if (humanizeCfg.modelSource === 'local') return { kind: 'local' }
  if (humanizeCfg.modelSource === 'custom' && humanizeCfg.customModel.provider && humanizeCfg.customModel.model) {
    return { kind: 'remote', provider: humanizeCfg.customModel.provider, model: humanizeCfg.customModel.model }
  }
  const chatSel = getChatModel?.(chatId) || null
  const current = (chatSel?.provider && chatSel?.model ? chatSel : null)
    || (dsh ? resolveDefaultModel(dsh, /** @type {import('../core/llm.js').LlmCfg} */ (cfg)) : null)
  const rawAvail = typeof availableModels === 'function' ? availableModels() : null
  const avail = Array.isArray(rawAvail) ? rawAvail.filter(isFlashModel) : []
  if (avail.length) {
    const picked = (current?.provider ? avail.find((m) => m.provider === current.provider) : null) || avail[0]
    return { kind: 'remote', provider: picked.provider, model: picked.model }
  }
  return current ? { kind: 'remote', provider: current.provider, model: current.model } : null
}

/** 严格解析第 3 层 JSON 输出。 @param {unknown} raw @returns {{ pass: boolean, bubbles: string[] } | null} */
export function parseHumanizeJson(raw) {
  const s = String(raw || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const start = s.indexOf('{')
  const end = s.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    const obj = JSON.parse(s.slice(start, end + 1))
    if (!obj || typeof obj !== 'object' || typeof obj.pass !== 'boolean') return null
    const bubbles = Array.isArray(obj.bubbles) ? obj.bubbles.map((/** @type {unknown} */ b) => (typeof b === 'string' ? b.trim() : '')).filter(Boolean) : []
    return { pass: obj.pass, bubbles }
  } catch { return null }
}

/** 回填改写气泡并保留非文本/语音气泡及 replyTo/kind 元数据。 @param {HumanizeItem[]} originalItems @param {string[]} rewritten */
function applyRewrittenBubbles(originalItems, rewritten) {
  const slotCount = originalItems.filter(isHumanizableItem).length
  if (!slotCount || !rewritten.length) return originalItems
  /** @type {HumanizeItem[]} */
  const out = []
  let slotIdx = 0
  for (const item of originalItems) {
    if (!isHumanizableItem(item)) { out.push(item); continue }
    if (slotIdx < rewritten.length) {
      out.push({ ...item, value: rewritten[slotIdx] })
      if (slotIdx === slotCount - 1 && rewritten.length > slotCount) {
        for (let k = slotCount; k < rewritten.length; k++) out.push({ kind: item.kind, value: rewritten[k] })
      }
    }
    slotIdx++
  }
  return out
}

/** 保障非空兜底：绝不因清洗洗空而静默吞消息。 @param {HumanizeItem[]} scrubbed @param {HumanizeItem[]} originals @param {boolean} dropEmptiesIfOthersRemain */
function ensureNonEmpty(scrubbed, originals, dropEmptiesIfOthersRemain) {
  if (!scrubbed.some((it) => isHumanizableItem(it) && String(it.value || '').trim().length > 0)) return originals
  if (dropEmptiesIfOthersRemain) return scrubbed.filter((it) => !isHumanizableItem(it) || String(it.value || '').trim().length > 0)
  return scrubbed.map((it, idx) => (isHumanizableItem(it) && !String(it.value || '').trim() ? originals[idx] : it))
}

/** 带清理定时器的安全超时包装。 @template T @param {Promise<T>} task @param {number} timeoutMs @returns {Promise<T>} */
function withTimeout(task, timeoutMs) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`humanize timeout (${timeoutMs}ms)`)), timeoutMs)
    timer.unref?.()
  })
  return /** @type {Promise<T>} */ (Promise.race([task, timeout]).finally(() => { if (timer) clearTimeout(timer) }))
}

/**
 * 创建三层去人机味与自然口语补写引擎。
 * @param {{
 *   dsh?: import('../core/llm.js').DshLlmCtx | null,
 *   getConfig: () => Record<string, unknown> & { chat?: { clicheFilters?: string | string[], humanize?: Partial<HumanizeConfig> } },
 *   getMind?: () => { local?: { status?: () => { running?: boolean, starting?: boolean, configured?: boolean }, chat?: (messages: Array<{ role: string, content: string }>, opts?: { maxTokens?: number, temperature?: number, timeoutMs?: number }) => Promise<string | null> } } | null | undefined,
 *   availableModels?: (() => unknown) | null,
 *   getChatModel?: ((chatId: string) => ModelRef | null | undefined) | null,
 *   getPersonaCue?: (() => string) | null,
 *   log?: { debug?: (...a: unknown[]) => void, warn?: (...a: unknown[]) => void },
 *   askModelImpl?: typeof defaultAskModel,
 *   repeatTracker?: import('./humanize-rules.js').AntiRepeatTracker,
 * }} deps
 */
export function createHumanizer(deps) {
  const ask = deps.askModelImpl || defaultAskModel
  const repeatTracker = deps.repeatTracker || createAntiRepeatTracker()

  /** @param {string} chatId @param {HumanizeItem[]} list */
  const finish = (chatId, list) => {
    if (chatId) {
      const texts = list.filter((it) => isHumanizableItem(it) && String(it.value || '').trim()).map((it) => String(it.value))
      if (texts.length) repeatTracker.record(chatId, texts)
    }
    return list
  }

  /** @param {HumanizeItem[]} items @param {{ chatId?: string, userText?: string, usedTools?: boolean }} [opts] @returns {Promise<HumanizeItem[]>} */
  async function humanizeItems(items, opts = {}) {
    if (!Array.isArray(items) || !items.length) return items
    const cfg = deps.getConfig() || {}
    const h = normalizeHumanizeConfig(cfg.chat?.humanize)
    if (h.mode === 'off') return items
    const userText = String(opts.userText || '')
    const chatId = String(opts.chatId || '')
    if (VERBATIM_REQUEST.test(userText) || !items.some(isHumanizableItem)) return items

    const customCliches = cfg.chat?.clicheFilters || []
    const scrub = scrubObviousAiArtifacts(items, { userText, customCliches, applyCustomCliche: h.mode === 'rules-only' })
    if (h.mode === 'rules-only') return finish(chatId, scrub.emptiedByScrub ? ensureNonEmpty(scrub.items, items, true) : scrub.items)

    const smell = detectAiSmell(scrub.items, { userText, usedTools: Boolean(opts.usedTools), customCliches, chatId, repeatTracker })
    if (h.mode !== 'always' && !smell.needsRewrite && !scrub.emptiedByScrub) return finish(chatId, scrub.items)

    const fallback = scrub.emptiedByScrub ? ensureNonEmpty(scrub.items, items, false) : scrub.items
    const target = resolveHumanizeTarget({ humanizeCfg: h, cfg, chatId, dsh: deps.dsh, availableModels: deps.availableModels, getChatModel: deps.getChatModel })
    if (!target) return finish(chatId, fallback)

    const lastLine = userText.trim().split('\n').map((l) => l.trim()).filter(Boolean).at(-1) || ''
    const reasons = [...smell.reasons, ...(scrub.emptiedByScrub ? ['气泡清洗后变空需补写'] : [])]
    const payload = items
      .map((orig, idx) => ({ orig, cur: scrub.items[idx] }))
      .filter(({ orig }) => isHumanizableItem(orig))
      .map(({ orig, cur }) => ({ k: orig.kind, t: String(cur.value || '').trim() || String(orig.value || '').trim() }))
    const userPrompt = [
      `对方：${clip(lastLine, 80) || '（无）'}`,
      `口癖：${clip(deps.getPersonaCue?.() || '自然随和', 50)}`,
      reasons.length ? `命中：${reasons.slice(0, 3).join('、')}` : '',
      `待检：${JSON.stringify(payload)}`,
    ].filter(Boolean).join('\n')

    try {
      /** @type {string | null} */
      let rawOut = null
      if (target.kind === 'local') {
        const local = deps.getMind?.()?.local
        const st = local?.status?.()
        if (!local || typeof local.chat !== 'function' || st?.running !== true || st?.starting === true) return finish(chatId, fallback)
        rawOut = await withTimeout(
          local.chat([{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: userPrompt }], { maxTokens: 260, temperature: 0.4, timeoutMs: h.timeoutMs }),
          h.timeoutMs,
        )
      } else {
        if (!deps.dsh) return finish(chatId, fallback)
        rawOut = await withTimeout(
          ask(deps.dsh, {
            system: SYSTEM_PROMPT,
            text: userPrompt,
            cfg: /** @type {import('../core/llm.js').LlmCfg} */ (cfg),
            model: { provider: target.provider, model: target.model },
            reasoningEffort: h.effort,
            maxTokens: 260,
            temperature: 0.4,
            retryEmpty: false,
            module: 'humanize',
            signal: AbortSignal.timeout(h.timeoutMs),
          }),
          h.timeoutMs,
        )
      }
      const parsed = parseHumanizeJson(rawOut)
      if (!parsed) return finish(chatId, fallback)
      if (!parsed.pass && parsed.bubbles.length > 0) return finish(chatId, applyRewrittenBubbles(items, parsed.bubbles))
      if (parsed.pass && scrub.emptiedByScrub) return finish(chatId, parsed.bubbles.length > 0 ? applyRewrittenBubbles(items, parsed.bubbles) : fallback)
      return finish(chatId, fallback)
    } catch (error) {
      deps.log?.debug?.('去人机味补写降级放行原文：', error instanceof Error ? error.message : String(error))
      return finish(chatId, fallback)
    }
  }

  return { humanizeItems, clear: () => repeatTracker.clear(), repeatTracker }
}
