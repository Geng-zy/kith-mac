// 给对方的某条消息「贴个表情」：要不要贴、贴哪个由她（心智）与语境、配置一起决定，
// 并且和发消息走同一套闸（总开关 / 试运行 / 频率上限），附带拟人阅读停顿。从 chat/hub.js 拆出（2026-11-30 R3 第十二刀）。

/** 负面 / 抱怨 / 难过 / 严肃场景下绝对禁用的违和表情。 */
export const INAPPROPRIATE_ON_NEGATIVE = new Set([
  '微笑', '玫瑰', '呲牙', '调皮', '偷笑', '得意', '坏笑', '狂笑', '大笑', '笑哭', '斜眼笑', '可爱', '飞吻', '示爱',
])

const SUPPRESS_DISTRESS_RE = /(?:去世|过世|葬礼|生病|发烧|住院|急诊|车祸|受伤|出事|抑郁|自杀|不想活|绝望|分手|离婚|裁员|被辞|被开除|挂科|吵架)/u
const SUPPRESS_HELP_RE = /(?:帮我|帮一下|求助|怎么办|怎么弄|怎么解决|怎么修|报错|出错|失败|崩溃|崩了|打不开|连不上|bug|异常|请教|急事|救命)/iu
const SERIOUS_QUESTION_RE = /(?:为什么|请问|怎么回事|啥情况|什么原因|能不能|是不是).{2,}[？?]\s*$/u
const SAD_RE = /(?:难过|伤心|想哭|哭了|呜呜|好累|累死|心累|失落|委屈|压力大|焦虑|失眠|emo|破防|受不了|好惨|唉|😭|😢|💔|😞|😔)/iu
const COMPLAIN_RE = /(?:抱怨|气死|烦死|烦死了|吐了|无语死了|倒霉|讨厌|恶心|离谱|坑死|坑爹|加班|被骂|挨骂|吵死|太难了|搞心态|血压)/u
const CELEBRATE_RE = /(?:成功|过了|上岸|拿到|好消息|生日快乐|发工资|赢了|考完|搞定|录取|升职|加薪|太棒了|好耶|🎉|🥳)/iu
const LAUGH_RE = /(?:哈哈|hhh|笑死|233|绷不住|离大谱|乐死|😂|🤣)/iu
const WARM_RE = /(?:谢谢|感谢|辛苦|早安|晚安|好吃|好看|可爱|喜欢|爱你|❤️|🥰)/iu

/** @typedef {'suppress' | 'sad' | 'complain' | 'celebrate' | 'laugh' | 'warm' | 'neutral'} ReactTone */

/**
 * 识别对方消息语境：区分严肃/求助/重大负面（宁可不贴）、难过/抱怨（仅允许安抚/共情）与轻快场景。
 * @param {unknown} text
 * @returns {ReactTone}
 */
export function classifyReactContext(text) {
  const t = String(text || '').trim()
  if (!t) return 'neutral'
  if (SUPPRESS_DISTRESS_RE.test(t) || SUPPRESS_HELP_RE.test(t) || SERIOUS_QUESTION_RE.test(t)) return 'suppress'
  if (SAD_RE.test(t)) return 'sad'
  if (COMPLAIN_RE.test(t)) return 'complain'
  if (CELEBRATE_RE.test(t)) return 'celebrate'
  if (LAUGH_RE.test(t)) return 'laugh'
  if (WARM_RE.test(t)) return 'warm'
  return 'neutral'
}

/**
 * 过滤掉与当前语境违和的表情。
 * @param {string[]} pool
 * @param {ReactTone} tone
 * @returns {string[]}
 */
export function filterReactPool(pool, tone) {
  if (!Array.isArray(pool) || !pool.length || tone === 'suppress') return []
  if (tone === 'sad' || tone === 'complain') {
    return pool.filter((name) => !INAPPROPRIATE_ON_NEGATIVE.has(name))
  }
  return pool.slice()
}

/**
 * 无心智覆盖时的语境选表情子池；气氛不合适时返回空数组（不贴）。
 * @param {unknown} text
 * @returns {string[]}
 */
export function selectReactPool(text) {
  const tone = classifyReactContext(text)
  if (tone === 'suppress') return []
  if (tone === 'sad') return ['拥抱', '爱心']
  if (tone === 'complain') return ['拥抱', '捂脸', '无奈']
  if (tone === 'celebrate') return ['赞', '鼓掌', '庆祝']
  if (tone === 'laugh') return ['笑哭', '捂脸', '斜眼笑']
  if (tone === 'warm') return ['爱心', '赞', '比心']
  return ['赞', '吃瓜', '托腮', 'OK', '暗中观察']
}

/**
 * 计算贴表情前的拟人阅读停顿（1200–3500ms）。
 * @param {() => number} [rand]
 */
export function reactReadDelay(rand = Math.random) {
  const r = Math.min(1, Math.max(0, Number(rand()) || 0))
  return Math.round(1200 + r * 2300)
}

/**
 * @param {{
 *   getConfig: () => { enabled?: boolean, dryRun?: boolean, stickers?: { enabled?: boolean, react?: boolean, reactChance?: number, reactMaxPerHour?: number } },
 *   log: { debug?: (...a: unknown[]) => void, info: (...a: unknown[]) => void },
 *   mind?: { reactWish?: (o: { chatId: string, userId: string, text: string }) => { scale: number, pool?: string[], why?: string } | null | undefined, said?: (o: { chatId: string, message: string, kind: string }) => void } | null,
 *   mood: () => { sticker: number },
 *   channelOf: (chatId: string) => { caps?: { react?: boolean }, faces?: { idOf: (name: string) => string | number | null | undefined }, react?: (chatId: string, mid: string, id: string | number) => Promise<unknown> } | null | undefined,
 *   reactStamps: Map<string, number[]>,
 *   pause?: (ms: number) => Promise<void>,
 *   random?: () => number,
 *   isDisposed?: () => boolean,
 * }} deps
 */
export function createReactSticker({ getConfig, log, mind, mood, channelOf, reactStamps, pause, random, isDisposed }) {
  const wait = typeof pause === 'function' ? pause : (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms))
  const rand = typeof random === 'function' ? random : Math.random

  /** @param {{ chatId: string, userId?: string, nickname?: string, text?: string, messageId?: string }} msg */
  async function maybeReact(msg) {
    try {
      if (isDisposed?.()) return
      const cfg = getConfig()
      // 贴表情也是「对外做了个动作」，必须和发消息走同一套闸（#216 review）：
      // 总开关关掉就什么都不做；试运行开着只记一笔，不真往对方消息上贴。
      if (cfg.enabled === false) return
      if (cfg.dryRun) {
        log.debug?.(`${msg.chatId}：试运行模式，不真贴表情`)
        return
      }
      if (cfg.stickers?.enabled === false || cfg.stickers?.react === false) return
      const chance = cfg.stickers?.reactChance ?? 0
      if (!(chance > 0) || !msg.messageId || msg.messageId === '0') return

      const text = String(msg.text || '')
      const tone = classifyReactContext(text)
      if (tone === 'suppress') {
        log.debug?.(`${msg.chatId}：语境偏严肃或求助，跳过贴表情`)
        return
      }

      // 心智核心在：想不想贴、贴哪种由她（睡着、讨厌、正生 ta 气就不贴；按心情和这条在说什么挑）
      /** @type {{ scale: number, pool?: string[], why?: string } | null} */
      let wish = null
      try { wish = mind?.reactWish?.({ chatId: msg.chatId, userId: String(msg.userId || ''), text }) || null } catch {}
      const scale = wish ? wish.scale : mood().sticker
      if (!(scale > 0) || rand() >= chance * scale) return

      const cap = cfg.stickers?.reactMaxPerHour ?? 10
      const now0 = Date.now()
      const recent0 = (reactStamps.get(msg.chatId) || []).filter((t) => now0 - t < 3600_000)
      if (cap <= 0 || recent0.length >= cap) { reactStamps.set(msg.chatId, recent0); return }

      const channel = channelOf(msg.chatId)
      const faces = channel?.caps?.react && channel.faces
      if (!faces) return

      // 若心智明确给出了空池，不再盲退到通用池；气氛不合适时宁可不贴
      const rawPool = wish ? (Array.isArray(wish.pool) ? wish.pool : []) : selectReactPool(text)
      const candidates = filterReactPool(rawPool, tone).filter((name) => {
        const id = faces.idOf(name)
        return Boolean(id) && String(id).length <= 3
      })
      if (!candidates.length) {
        log.debug?.(`${msg.chatId}：没有贴切的表情候选，跳过贴表情`)
        return
      }

      const rPick = Math.min(1, Math.max(0, Number(rand()) || 0))
      const name = candidates[Math.min(candidates.length - 1, Math.floor(rPick * candidates.length))]
      const id = faces.idOf(name)
      if (!id || String(id).length > 3) return

      // 拟人阅读停顿（1200–3500ms），不阻断主回复流程
      const delayMs = reactReadDelay(rand)
      if (delayMs > 0) await wait(delayMs)
      if (isDisposed?.()) return

      const cfgAfter = getConfig()
      if (cfgAfter.enabled === false || cfgAfter.dryRun || cfgAfter.stickers?.enabled === false || cfgAfter.stickers?.react === false) return
      const capAfter = cfgAfter.stickers?.reactMaxPerHour ?? 10
      const ts = Date.now()
      const recent = (reactStamps.get(msg.chatId) || []).filter((t) => ts - t < 3600_000)
      if (capAfter <= 0 || recent.length >= capAfter) { reactStamps.set(msg.chatId, recent); return }

      await channel.react?.(msg.chatId, msg.messageId, id)
      recent.push(ts)
      reactStamps.set(msg.chatId, recent)
      log.info(`${msg.chatId}：给这条消息贴了个「${name}」（${id}）${wish ? '｜' + wish.why : ''}`)
      // 贴表情也是她做过的事：记进她的经历（不发消息）
      try { mind?.said?.({ chatId: msg.chatId, message: `（给${msg.nickname || msg.userId}刚才那条消息贴了个「${name}」）`, kind: 'reaction' }) } catch {}
    } catch (error) {
      log.debug?.('贴表情失败：', error instanceof Error ? error.message : String(error))
    }
  }

  return maybeReact
}
