// 关系上下文、群聊接话意愿、贴表情意愿、叫醒词与熟人破冰对象筛选。
import { classifyReactContext, filterReactPool } from '../chat/react-sticker.js'

const SOCIAL_IDLE_MS = 2 * 3600_000
const FRIEND_MIN_CLOSENESS = 0.45

/**
 * @typedef {{ chatId: string, kind: 'private' | 'group', userId: string, groupId: string, personId: string, name: string, closeness: number, score: number }} SocialShareTarget
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   mem: ReturnType<typeof import('../mind/index.js').createMind>['memory'],
 *   isOwnerChat: (chatId: string) => boolean,
 *   shortId: (id: unknown) => string,
 *   speakersOf: Map<string, string[]>,
 *   windowOf: (chatId: string) => string,
 *   personIn: (chatId: string, userId: string) => string,
 *   effects: () => { sticker?: number, voice?: number, delay?: number, chatty?: number } | null,
 *   debug: () => boolean,
 *   now?: () => number,
 *   getConfig?: () => Record<string, unknown> | undefined,
 *   ownerOf?: () => string,
 *   deliveryChat?: (chatId: string) => string,
 *   privateChatOf?: (personId: string) => string,
 *   parseChat?: (chatId: string) => { id: string, kind: string, platform?: string } | null,
 *   checkAllowed?: (cfg: Record<string, unknown>, target: { kind: string, chatId: string, userId?: string, groupId?: string }) => { allowed: boolean },
 *   isOwner?: (cfg: Record<string, unknown>, userId: unknown, chatId?: unknown) => boolean,
 *   groupName?: (groupId: string, platform?: string) => string,
 * }} deps
 */
export function createSocialPreferences({ mind, mem, isOwnerChat, shortId, speakersOf, windowOf, personIn, effects, debug, now = () => Date.now(), getConfig, ownerOf, deliveryChat, privateChatOf, parseChat, checkAllowed, isOwner, groupName }) {
  /** @param {{ chatId: string, kind?: string, userId?: string } | null | undefined} chat */
  function relationContext(chat) {
    if (!chat || chat.kind === 'system') return ''
    try {
      const group = chat.kind === 'group'
      const people = group ? speakersOf.get(windowOf(chat.chatId)) || [] : [personIn(chat.chatId, chat.userId || '')].filter(Boolean)
      /** @param {string} pid */
      const nameOf = (pid) => (mind.isOwner(pid) ? (isOwnerChat(chat.chatId) ? mind.self.ownerCall() : '管理员') : mind.person(pid)?.name || shortId(pid))
      const parts = []
      const here = windowOf(chat.chatId)
      const rel = mind.relations.prompt(people, { nameOf, window: here, ownerChat: isOwnerChat(here),
        canSee: (source) => mem.sourceVisible(Number(source), here) })
      if (rel) parts.push(rel)
      const scene = mind.personality.sceneText({ group, withOwner: people.some((p) => mind.isOwner(p)) })
      if (scene) parts.push(scene)
      const text = parts.join('\n')
      if (text.length <= 6000) return text
      return text.slice(0, 6000).replace(/[^\n]*$/, '') + '\n（关系提示过长，后面的细节省略。）'
    } catch { 
      return ''
     }
  }

  /** @param {string} userId @param {string} chatId */
  function dislikes(userId, chatId) {
    try { return mind.relations.dislikes(personIn(chatId, userId)) } catch { return false }
  }
  function ignoreChance() {
    return Number(mind.setting('relations.ignoreDisliked')) || 0
  }

  /** @param {{ chatId?: string, texts?: string[], speakers?: string[] }} [opts] */
  function groupInterest({ chatId = '', texts = [], speakers = [] } = {}) {
    try {
      const scale = Number(mind.setting('relations.interjectScale'))
      if (!(scale > 0)) return { chance: 0, relevance: 0, why: '群里主动接话关着' }
      const soc = mind.personality.value('sociability')
      const base = 0.02 + 0.33 * Math.pow(soc, 1.5)
      const joined = texts.join(' ')
      let rel = 0
      try { rel = Math.max(0, Math.min(1, mem.topicScore(joined, { audienceWindow: windowOf(chatId) }))) } catch {}
      const hobbies = String(mind.self.profile().hobbies || '').split(/[，,、；;。\s]+/).filter((w) => [...w].length >= 2)
      const hits = hobbies.filter((w) => joined.includes(w)).length
      rel = Math.min(1, rel * 0.7 + hits * 0.3)
      const people = speakers.map((u) => personIn(chatId, u)).filter(Boolean)
      const close = Math.max(0, ...people.map((id) => (mind.isOwner(id) ? 0.8 : mind.relations.closeness(id))))
      const fx = effects()?.chatty ?? 1
      const chance = Math.min(0.8, base * (1 + 3 * rel) * (1 + close) * fx * scale)
      return { chance, relevance: rel, why: `爱社交 ${soc.toFixed(2)}，话题相关 ${rel.toFixed(2)}，在场最亲近 ${close.toFixed(2)}，心情倍数 ${fx.toFixed(2)}` }
    } catch {
      return { chance: 0.1, relevance: 0, why: '算不出来，按一般' }
    }
  }

  /** @param {{ chatId?: string, userId?: string, text?: string }} [opts] */
  function reactWish({ chatId = '', userId = '', text = '' } = {}) {
    if (debug()) return null
    try {
      const body = mind.body.state()
      if (body.asleep) return { scale: 0, pool: [], why: '睡着了' }
      const pid = mind.canon(personIn(chatId, userId))
      if (dislikes(userId, chatId)) return { scale: 0, pool: [], why: '不想理 ta' }
      const st = mind.emotion.state(body)
      const sore = st.active.find((e) => e.target === pid && (e.def?.v ?? 0) < -0.2 && e.intensity > 0.3)
      if (sore) return { scale: 0, pool: [], why: `对 ta 还${sore.name}着` }
      const { v, a, label } = st.mood
      const close = mind.isOwner(pid) ? 0.8 : mind.relations.closeness(pid)
      const expr = mind.personality.value('expressiveness')
      let scale = (effects()?.sticker ?? 1) * (0.4 + close) * (0.5 + expr)
      const t = String(text || '')
      const tone = classifyReactContext(t)
      if (tone === 'suppress') return { scale: 0, pool: [], why: '语境严肃或对方在求助，不贴表情' }
      let pool
      if (tone === 'sad') pool = v < 0 ? ['拥抱', '爱心', '可怜'] : ['拥抱', '爱心']
      else if (tone === 'complain') { pool = ['拥抱', '捂脸', '无奈']; scale *= 0.6 }
      else if (tone === 'celebrate') pool = ['赞', '鼓掌', '庆祝']
      else if (tone === 'laugh') pool = v > -0.15 ? ['笑哭', '斜眼笑', '捂脸'] : ['捂脸']
      else if (tone === 'warm') pool = ['爱心', '赞', '比心']
      else if (v >= 0.25 && a >= 0.3) pool = ['赞', '偷笑', '可爱']
      else if (v >= 0.25) pool = ['爱心', '赞', '可爱']
      else if (v > -0.15) pool = ['吃瓜', '托腮', '暗中观察', 'OK']
      else { pool = ['无奈', 'emm', '捂脸']; scale *= 0.5 }
      pool = filterReactPool(pool, tone)
      if (!pool.length) return { scale: 0, pool: [], why: '气氛不合适，不贴表情' }
      return { scale: Math.max(0, Math.min(2, scale)), pool, why: `${label}，亲近 ${close.toFixed(2)}，爱用表情 ${expr.toFixed(2)}` }
    } catch { 
      return null
     }
  }
  function interjectCap() {
    return Number(mind.setting('relations.interjectCapPerHour')) || 0
  }
  /** @param {string[]} [extra] */
  function wakeWords(extra = []) {
    return mind.wakeWords(extra)
  }

  /** 查询指定窗口的最近活跃时间与消息条数。 @param {string} win */
  function windowStats(win) {
    try {
      const row = mind._store.prep('SELECT MAX(at) AS lastAt, COUNT(*) AS total FROM perception WHERE window = ?').get(win)
      return { lastAt: Number(row?.lastAt) || 0, total: Number(row?.total) || 0 }
    } catch {
      return { lastAt: 0, total: 0 }
    }
  }

  /**
   * 为 `proactiveSocial` 挑选熟悉、气氛合适且非近期刚聊过的私聊好友或熟人群聊。
   * 严格校验白名单、亲近度、不讨厌、无活跃负面情绪与冷场时长。
   * @param {{ excludeChatId?: string }} [opt]
   * @returns {SocialShareTarget | null}
   */
  function pickSocialTarget({ excludeChatId = '' } = {}) {
    if (!deliveryChat || !privateChatOf || !parseChat || !checkAllowed) return null
    const cfg = getConfig?.() || {}
    const at = now()
    const ownerId = ownerOf?.() || ''
    const body = mind.body.state({ persist: false })
    if (body.asleep) return null
    const emo = mind.emotion.state(body)
    const activeEmos = Array.isArray(emo?.active) ? emo.active : []
    /** @type {SocialShareTarget[]} */
    const candidates = []

    // 1) 私聊熟人好友（closeness >= 0.45，不讨厌、无未解冲突、无活跃负面情绪、在白名单且非近期刚聊过）
    for (const p of mind.relations.list()) {
      if (!p || p.owner || mind.isOwner(p.id) || p.noMemory || (ownerId && p.id === ownerId)) continue
      const closeness = Number(p.rel?.closeness) || 0
      if (closeness < FRIEND_MIN_CLOSENESS) continue
      if (mind.relations.dislikes(p.id)) continue
      if (p.rel?.conflict) continue
      const hasNegative = activeEmos.some((e) => e.target === p.id && (e.def?.v ?? 0) < -0.1 && e.intensity > 0.15)
      if (hasNegative) continue
      const rawChat = privateChatOf(p.id)
      const chatId = rawChat ? deliveryChat(rawChat) : ''
      const parsed = chatId ? parseChat(chatId) : null
      if (!chatId || !parsed || parsed.kind !== 'private') continue
      if (isOwner?.(cfg, parsed.id, chatId)) continue
      if (!checkAllowed(cfg, { kind: 'private', chatId, userId: parsed.id }).allowed) continue
      const win = windowOf(chatId)
      const stats = windowStats(win)
      const lastAt = Math.max(Number(p.rel?.lastContact) || 0, stats.lastAt)
      if (lastAt > 0 && at - lastAt < SOCIAL_IDLE_MS) continue
      candidates.push({
        chatId,
        kind: 'private',
        userId: parsed.id,
        groupId: '',
        personId: p.id,
        name: p.name || shortId(p.id),
        closeness,
        score: closeness + (chatId === excludeChatId ? -0.3 : 0),
      })
    }

    // 2) 启用了自主发言的熟人群聊（在白名单、未禁用自主发言、有群聊熟识度、冷场且无活跃负面情绪）
    const interjectScale = Number(mind.setting('relations.interjectScale'))
    const gCfg = cfg.group && typeof cfg.group === 'object' ? /** @type {Record<string, unknown>} */ (cfg.group) : {}
    const overrides = gCfg.overrides && typeof gCfg.overrides === 'object' ? /** @type {Record<string, Record<string, unknown>>} */ (gCfg.overrides) : {}

    /** @type {Set<string>} */
    const groupWindows = new Set()
    for (const g of mind.relations.groups()) {
      if (g?.id) groupWindows.add(windowOf(String(g.id)))
    }
    const rawAllow = cfg.allow && typeof cfg.allow === 'object' ? /** @type {{ groups?: unknown[] }} */ (cfg.allow) : null
    for (const gid of rawAllow?.groups || []) {
      const s = String(gid || '').trim()
      if (s) groupWindows.add(windowOf(s.includes(':') ? s : `group:${s}`))
    }
    const platforms = cfg.platforms && typeof cfg.platforms === 'object' ? /** @type {Record<string, { allow?: { groups?: unknown[] } }>} */ (cfg.platforms) : null
    if (platforms) {
      for (const [plat, pCfg] of Object.entries(platforms)) {
        for (const gid of pCfg?.allow?.groups || []) {
          const s = String(gid || '').trim()
          if (s) groupWindows.add(windowOf(s.includes(':') ? s : `${plat}:group:${s}`))
        }
      }
    }

    for (const win of groupWindows) {
      const chatId = deliveryChat(win)
      const parsed = chatId ? parseChat(chatId) : null
      if (!chatId || !parsed || parsed.kind !== 'group') continue
      if (!checkAllowed(cfg, { kind: 'group', chatId, groupId: parsed.id }).allowed) continue
      const ov = overrides[parsed.id] || overrides[win] || overrides[chatId] || {}
      const ovChance = typeof ov.interjectChance === 'number' ? ov.interjectChance : undefined
      // 与 src/chat/on-message-gate.js 对齐：单群 0 禁言、单群 1 强制开启，其余遵循 relations.interjectScale > 0
      const autonomousOn = ovChance === 0 ? false : ovChance === 1 ? true : interjectScale > 0
      if (!autonomousOn) continue
      const gInfo = mind.relations.groupOf(win)
      const stats = windowStats(win)
      const familiar = Boolean(gInfo.at > 0 || (Array.isArray(gInfo.style) && gInfo.style.length > 0) || gInfo.note || stats.total >= 3)
      if (!familiar) continue
      if (stats.lastAt > 0 && at - stats.lastAt < SOCIAL_IDLE_MS) continue
      const hasNegative = activeEmos.some((e) => e.window === win && (e.def?.v ?? 0) < -0.1 && e.intensity > 0.15)
      if (hasNegative) continue
      const score = 0.48 + (stats.total >= 10 ? 0.08 : 0) + (gInfo.style?.length ? 0.05 : 0) + (chatId === excludeChatId ? -0.3 : 0)
      candidates.push({
        chatId,
        kind: 'group',
        userId: '',
        groupId: parsed.id,
        personId: '',
        name: groupName?.(parsed.id, parsed.platform) || parsed.id,
        closeness: 0.5,
        score,
      })
    }

    candidates.sort((a, b) => b.score - a.score || b.closeness - a.closeness)
    return candidates[0] || null
  }

  return { relationContext, dislikes, ignoreChance, groupInterest, reactWish, interjectCap, wakeWords, pickSocialTarget }
}
