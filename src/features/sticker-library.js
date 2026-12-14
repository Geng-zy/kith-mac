// 表情库的纯逻辑：标签、匹配、挑一张、淘汰谁。不碰网络、不碰 DSH、可纯测。
// 从 features/stickers.js 拆出来：这层是「给一串表情条目算出用哪张 / 删哪张」，
// 采集与收藏（createStickerStore，374 行）才需要网络、限额与串行写。
// 库文件路径与读写仍在这里（loadLibrary/stickerPath），四个消费者直接从这里取。

import { join } from 'node:path'
import { dataDir, readJson, writeJson } from '../core/store.js'
import { stickerFileIn } from '../core/sticker-path.js'

/** 表情库目录（采集侧也要用，作为路径的唯一来源）。 */
export const stickerDir = () => dataDir('stickers')
const dir = () => stickerDir()
const indexFile = () => join(dir(), 'index.json')

export const DEFAULT_TAGS = ['开心', '卖萌', '生气', '委屈', '无语', '嘲讽', '疑惑', '早晚安']

/**
 * @typedef {{ md5: string, file: string, name?: string, tags?: string[], primary?: boolean, from?: string, uses?: number, lastUsed?: number, at?: number, market?: { emojiId?: string, packageId?: number, key?: string } }} StickerItem
 * @typedef {{ items: StickerItem[] }} StickerLib
 * @returns {StickerLib}
 */
export function loadLibrary() {
  return readJson(indexFile(), () => ({ items: [] }))
}

/** @param {StickerLib} lib */
export function saveLibrary(lib) {
  writeJson(indexFile(), lib, { durable: true })
}

/** @param {{ file?: string } | null | undefined} item */
export function stickerPath(item) {
  return stickerFileIn(dir(), /** @type {{ file?: string }} */ (item))
}

/** 模糊匹配：备注 / 标签里包含关键词得分高；完全找不到返回 null。
 * @param {StickerItem[]} items
 * @param {unknown} query
 * @returns {StickerItem | null}
 */
export function matchSticker(items, query) {
  const q = String(query || '').trim()
  if (!q || !items.length) return null
  // 同名变体有主图时优先用主图；没有主图再在变体里随机。
  const named = items.filter((it) => it.name === q)
  if (named.length) return named.find((it) => it.primary) || named[Math.floor(Math.random() * named.length)]
  /** @type {StickerItem | null} */
  let best = null
  let bestScore = 0
  for (const it of items) {
    const hay = [it.name || '', ...(it.tags || [])]
    let s = 0
    for (const h of hay) {
      if (!h) continue
      if (h === q) s = Math.max(s, 10)
      else if (h.includes(q) || q.includes(h)) s = Math.max(s, 6)
      else {
        const common = [...q].filter((c) => h.includes(c)).length
        if (common >= 2) s = Math.max(s, common / Math.max(q.length, 1) * 4)
      }
    }
    if (s > bestScore || (s === bestScore && s > 0 && Math.random() < 0.5)) {
      best = it
      bestScore = s
    }
  }
  return bestScore >= 1.5 ? best : null
}

/** 打了这个标签的表情不参与自动配（太吓人、容易误会的梗图靠手动发）。 */
export const NEVER_RANDOM = '不随机'

/** 语义线索 → 候选标签/名称词（用于让自然口语也能命中贴切表情，杜绝未命中时盲抽）。 */
const SEMANTIC_CUES = /** @type {Array<[RegExp, string[]]>} */ ([
  [/(?:晚安|早安|睡啦|睡了|好梦|困死|困了|起床|午安)/u, ['早晚安', '晚安', '早安', '睡觉', '困']],
  [/(?:哈哈|hhh|好耶|太棒|开心|高兴|笑死|乐死|快乐|耶！|🎉|🥳)/iu, ['开心', '大笑', '笑', '快乐', '得意']],
  [/(?:哼！|气死|烦死|生气|讨厌|不理你|揍你|发火|怄火)/u, ['生气', '发怒', '哼', '嫌弃']],
  [/(?:呜呜|委屈|难过|伤心|好累|心累|抱抱|可怜|想哭|哭了|😭|😢)/u, ['委屈', '难过', '可怜', '哭', '抱抱']],
  [/(?:无语|汗|离谱|服了|行吧|emm|无奈|头大)/iu, ['无语', '无奈', '汗', '流汗', '捂脸']],
  [/(?:真的假的|啊？|啥？|什么鬼|疑惑|问号|懵了|看不懂)/u, ['疑惑', '问号', '懵', '惊讶']],
  [/(?:蹭蹭|贴贴|卖萌|可爱|爱你|喜欢你|么么|乖啦|比心|❤️|🥰)/u, ['卖萌', '可爱', '贴贴', '比心', '爱心']],
  [/(?:就这|嘲讽|菜哦|呵呵|吃瓜|doge)/iu, ['嘲讽', '斜眼笑', '吃瓜', 'doge']],
])

/** 情绪名 / 心情标签 → 候选标签词（中性平静心情不强行配图）。 */
const EMOTION_CUES = /** @type {Array<[RegExp, string[]]>} */ ([
  [/开心|快乐|兴奋|得意|喜悦|心情很好|心情不错/u, ['开心', '卖萌']],
  [/委屈|难过|伤心|失落|低落|不太开心/u, ['委屈', '难过', '可怜']],
  [/生气|愤怒|烦躁|有点烦|不满/u, ['生气', '无语']],
  [/无语|无奈|尴尬/u, ['无语', '无奈']],
  [/疑惑|好奇|惊讶/u, ['疑惑', '惊讶']],
  [/害羞|心动|喜爱|安心|放松/u, ['卖萌', '可爱', '爱心']],
  [/困|疲惫|有点蔫/u, ['早晚安', '困']],
])

/**
 * 在候选池中按精确/包含关系匹配表情（不走松散单字盲凑）。
 * @param {StickerItem[]} pool
 * @param {string} keyword
 * @returns {StickerItem | null}
 */
function matchSemanticCandidate(pool, keyword) {
  const q = String(keyword || '').trim()
  if (!q) return null
  const exact = pool.filter((it) => it.name === q || (it.tags || []).includes(q))
  if (exact.length) return exact.find((it) => it.primary) || exact[Math.floor(Math.random() * exact.length)]
  const partial = pool.filter((it) => {
    const hay = [it.name || '', ...(it.tags || [])].filter(Boolean)
    return hay.some((h) => h.length >= 2 && (h.includes(q) || q.includes(h)))
  })
  if (partial.length) return partial.find((it) => it.primary) || partial[Math.floor(Math.random() * partial.length)]
  return null
}

/**
 * 自动配表情：仅在候选表情的标签/名称/语义或当前情绪真正命中时返回表情包；
 * 无匹配直接返回 `null`，彻底移除未命中时的纯随机盲抽兜底；带「不随机」标签的不参与。
 * @param {StickerItem[]} items
 * @param {unknown} replyText
 * @param {{ mood?: string, emotion?: string, emotions?: string[] }} [opts]
 * @returns {StickerItem | null}
 */
export function pickForReply(items, replyText, opts = {}) {
  if (!items.length) return null
  const pool = items.filter((i) => !(i.tags || []).includes(NEVER_RANDOM))
  if (!pool.length) return null // 全被打上标签时，这一轮就不自动配
  const text = String(replyText || '').trim()

  // 1) 直接命中候选表情的标签或名称（或默认标签）
  if (text) {
    const directWords = [...new Set([
      ...DEFAULT_TAGS,
      ...pool.flatMap((i) => [...(i.tags || []), i.name || '']),
    ])].filter((w) => w && [...w].length >= 2)
    for (const w of directWords) {
      if (text.includes(w)) {
        const hit = matchSemanticCandidate(pool, w) || matchSticker(pool, w)
        if (hit) return hit
      }
    }
    // 2) 回复语义线索映射到候选标签/名称
    for (const [re, keywords] of SEMANTIC_CUES) {
      if (!re.test(text)) continue
      for (const kw of keywords) {
        const hit = matchSemanticCandidate(pool, kw)
        if (hit) return hit
      }
    }
  }

  // 3) 若调用方传入了当前情绪/心情，仅在情绪词真正命中候选表情时配图
  const emotionTerms = [
    ...(Array.isArray(opts?.emotions) ? opts.emotions : []),
    opts?.emotion || '',
    opts?.mood || '',
  ].map((s) => String(s || '').trim()).filter(Boolean)
  for (const term of emotionTerms) {
    const direct = matchSemanticCandidate(pool, term)
    if (direct) return direct
    for (const [re, keywords] of EMOTION_CUES) {
      if (!re.test(term)) continue
      for (const kw of keywords) {
        const hit = matchSemanticCandidate(pool, kw)
        if (hit) return hit
      }
    }
  }

  return null
}

/** 超过上限时该清掉哪张：只看偷来的，最少被发过的里最老的那张。
 * @param {StickerItem[]} items
 */
export function pickEvict(items) {
  // 管理员加的、从 QQ 收藏导进来的不清（那些本来就在机器人号的收藏里）
  const pool = items.filter((i) => !i.from || !['manual', 'panel', 'qq', 'tool'].includes(i.from))
  if (!pool.length) return null
  return pool.slice().sort((a, b) => (a.uses || 0) - (b.uses || 0) || (a.lastUsed || a.at || 0) - (b.lastUsed || b.at || 0))[0]
}
