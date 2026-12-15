// 关系与看法的「说给人听」：每轮放进工作记忆的几行、以及给模型的提示词。
// 从 mind/relations/index.js 抽出来：那边管关系状态与学习（看法怎么一点点变、信任怎么掉），
// 这边只做两件事——把状态说成中文（describe）和拼成提示词（prompt），并共享同一套三层公私分寸可见性过滤。
//
// 依赖注入：get（按 id 取关系）、REL_TYPES、place、groupOf、now、isOwnerWindow、canon、lore。

export const FLIRT_WINDOW_MS = 14 * 86400000

/** @type {Readonly<{ OWNER_PRIVATE: 'owner_private', PERSON_PRIVATE: 'person_private', GROUP: 'group', PUBLIC: 'public' }>} */
export const REL_SCOPES = Object.freeze({
  OWNER_PRIVATE: 'owner_private',
  PERSON_PRIVATE: 'person_private',
  GROUP: 'group',
  PUBLIC: 'public',
})

/**
 * 按来源窗口推断关系条目作用域（无来源且无显式 scope 时默认 fail-closed 到私聊作用域，防止历史数据向群聊泄露）。
 * @param {string} win
 * @param {{
 *   place: (w: string) => import('../../../types/kith-mind.d.ts').MindPlace,
 *   isOwnerWindow: (w: string) => boolean,
 *   ownerPerson?: boolean,
 * }} ctx
 * @returns {'owner_private' | 'person_private' | 'group'}
 */
export function inferRelationScope(win, { place, isOwnerWindow, ownerPerson = false }) {
  if (ownerPerson) return REL_SCOPES.OWNER_PRIVATE
  const cleanWin = String(win || '').trim()
  if (cleanWin) {
    if (isOwnerWindow(cleanWin)) return REL_SCOPES.OWNER_PRIVATE
    const kind = place(cleanWin).kind
    if (kind === 'private') return REL_SCOPES.PERSON_PRIVATE
    if (kind === 'group') return REL_SCOPES.GROUP
  }
  return REL_SCOPES.PERSON_PRIVATE
}

/** @param {unknown} x */
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, Number(x) || 0))
/** @param {unknown} x @param {number} n */
const clip = (x, n) => [...String(x || '').toWellFormed()].slice(0, n).join('')

/**
 * @typedef {{ text: string, at?: number, window?: string, windows?: string[], scope?: string }} RelItem
 * @typedef {{ at: number, window?: string, scope?: string }} RelFlirtItem
 * @typedef {{ scope?: string, window?: string }} RelScopeMeta
 * @typedef {{ window?: string, source?: unknown, state: string, topic: string }} KnowledgeItem
 * @typedef {{
 *   owner: boolean, type: string,
 *   rel: {
 *     closeness: number, liking: number, respect: number, trust: number, seen: number,
 *     debt: number, dominance?: number, rivalry: number,
 *     call: string, callMe: string, conflict?: string, lastContact?: number,
 *     scopes?: { call?: RelScopeMeta, callMe?: RelScopeMeta, conflict?: RelScopeMeta },
 *     topics: RelItem[], limits: RelItem[], knots: RelItem[], moments: RelItem[], flirts?: Array<number | RelFlirtItem>,
 *   },
 *   tom: {
 *     knowledge: KnowledgeItem[], likes: RelItem[], habits: RelItem[],
 *     mood: { text: string, at: number, window?: string, scope?: string } | null,
 *     note: string,
 *   },
 * }} RelEntry
 * @typedef {{
 *   nameOf?: (id: string) => string,
 *   window?: string,
 *   privateDetails?: boolean,
 *   ownerChat?: boolean,
 *   canSee?: (source: unknown) => boolean,
 * }} DescribeOpts
 * @param {{
 *   get: (id: string) => RelEntry,
 *   REL_TYPES: Record<string, string>,
 *   place: (window: string) => import('../../../types/kith-mind.d.ts').MindPlace,
 *   groupOf: (gid: string) => { style: string[], rules: string[], note: string },
 *   now?: () => number,
 *   isOwnerWindow?: (window: string) => boolean,
 *   canon?: (id: unknown) => string,
 *   lore?: ReturnType<typeof import('../store-v5.js').createV5Stores>['lore'],
 * }} deps
 */
export function createRelationsText({
  get,
  REL_TYPES,
  place,
  groupOf,
  now = () => Date.now(),
  isOwnerWindow = () => false,
  canon = (id) => String(id || ''),
  lore,
}) {
  /** @param {number} x @param {string[]} words */
  const level = (x, words) => words[Math.min(words.length - 1, Math.floor(clamp(x) * words.length))]

  /** @param {string} win */
  function peerOf(win) {
    const p = place(win)
    if (p.kind !== 'private') return ''
    return p.platform ? `${p.platform}:${p.id}` : String(p.id || '')
  }

  /** @param {{ scope?: string, window?: string } | null | undefined} item @param {boolean} ownerPerson */
  function itemScopeOf(item, ownerPerson) {
    if (ownerPerson) return REL_SCOPES.OWNER_PRIVATE
    if (item?.scope) return item.scope
    return inferRelationScope(String(item?.window || ''), { place, isOwnerWindow, ownerPerson })
  }

  /**
   * 统一的三层公私分寸可见性过滤：
   * - 层1（管理员）：仅在管理员私聊窗口可见，群聊与任何他人私聊严格 0 泄露；
   * - 层2（非管理员）：在其本人私聊完整可见（隔离他窗/管理员私密），在群聊仅见本群或公开作用域条目；
   * - 显式传入 privateDetails: false 时强制隐藏全部私密明细（向后兼容）。
   * @param {string} id
   * @param {RelEntry} g
   * @param {{ window: string, privateDetails?: boolean, ownerChat?: boolean, canSee: (source: unknown) => boolean }} ctx
   */
  function visibleDetails(id, g, { window, privateDetails, ownerChat, canSee }) {
    const win = String(window || '').trim()
    const where = win ? place(win) : { kind: 'other', id: '', platform: '' }
    const isOwnerHere = where.kind === 'private' && isOwnerWindow(win) && (ownerChat === undefined || Boolean(ownerChat))
    const peer = where.kind === 'private' ? peerOf(win) : ''
    const isSelfPrivate = !g.owner && where.kind === 'private' && Boolean(peer) && canon(peer) === canon(id)
    const isGroup = where.kind === 'group'

    /** @type {'none' | 'owner_full' | 'owner_inspect' | 'self_private' | 'group' | 'public_only'} */
    let mode = 'public_only'
    if (privateDetails === false) mode = 'none'
    else if (g.owner) mode = isOwnerHere ? 'owner_full' : 'none'
    else if (isOwnerHere) mode = 'owner_inspect'
    else if (isSelfPrivate) mode = 'self_private'
    else if (isGroup) mode = 'group'
    else if (where.kind === 'private') mode = 'none'

    /** @param {{ scope?: string, window?: string, windows?: string[] } | null | undefined} item */
    const itemAllowed = (item) => {
      if (mode === 'none') return false
      if (mode === 'owner_full' || mode === 'owner_inspect') return true
      const itemScope = itemScopeOf(item, g.owner)
      const itemWindow = String(item?.window || '').trim()
      if (itemScope === REL_SCOPES.OWNER_PRIVATE || (itemWindow && isOwnerWindow(itemWindow))) return false
      if (mode === 'self_private') {
        if (itemWindow && place(itemWindow).kind === 'private') {
          const itemPeer = peerOf(itemWindow)
          if (!itemPeer || canon(itemPeer) !== canon(id)) return false
        }
        return true
      }
      if (itemScope === REL_SCOPES.PERSON_PRIVATE) return false
      if (itemWindow) {
        const itemKind = place(itemWindow).kind
        if (itemKind === 'private') return false
        if (mode === 'group' && itemKind === 'group') {
          const groupWins = Array.isArray(item?.windows) && item.windows.length ? item.windows : [itemWindow]
          if (!groupWins.includes(win)) return false
        }
      }
      return true
    }

    /**
     * @param {'call' | 'callMe' | 'conflict'} field
     * @param {string} currentVal
     */
    const resolveScalar = (field, currentVal) => {
      if (mode === 'none' || !currentVal) return ''
      const meta = g.rel.scopes?.[field]
      if (itemAllowed(meta)) return currentVal
      if (!lore) return ''
      const allowedScopes = mode === 'self_private'
        ? [REL_SCOPES.PERSON_PRIVATE, REL_SCOPES.GROUP, REL_SCOPES.PUBLIC]
        : [REL_SCOPES.GROUP, REL_SCOPES.PUBLIC]
      const hit = lore.list({ personId: id, kind: field, scopes: allowedScopes, limit: 10 }).find((entry) => itemAllowed(entry))
      return hit ? hit.text : ''
    }

    const r = g.rel
    const t = g.tom
    const curNow = now()
    const recentFlirts = mode === 'none'
      ? []
      : (r.flirts || []).filter((entry) => {
        if (typeof entry === 'number') {
          if (!Number.isFinite(entry) || curNow - entry >= FLIRT_WINDOW_MS) return false
          return mode === 'owner_full' || mode === 'owner_inspect' || mode === 'self_private'
        }
        if (!entry || typeof entry !== 'object') return false
        const ts = Number(entry.at)
        if (!Number.isFinite(ts) || curNow - ts >= FLIRT_WINDOW_MS) return false
        return itemAllowed(entry)
      })
    const showNote = mode === 'owner_full' || mode === 'owner_inspect' || mode === 'self_private'

    return {
      call: resolveScalar('call', r.call),
      callMe: resolveScalar('callMe', r.callMe),
      conflict: resolveScalar('conflict', r.conflict || ''),
      likes: mode === 'none' ? [] : t.likes.filter(itemAllowed),
      habits: mode === 'none' ? [] : t.habits.filter(itemAllowed),
      mood: mode !== 'none' && t.mood && curNow - t.mood.at < 12 * 3600000 && itemAllowed(t.mood) ? t.mood.text : '',
      topics: mode === 'none' ? [] : r.topics.filter(itemAllowed),
      limits: mode === 'none' ? [] : r.limits.filter(itemAllowed),
      moments: mode === 'none' ? [] : r.moments.filter(itemAllowed),
      knots: mode === 'none' ? [] : r.knots.filter(itemAllowed),
      note: showNote ? t.note : '',
      flirtsCount: recentFlirts.length,
      knowledge: t.knowledge.filter((entry) => entry.window === win && canSee(entry.source)),
    }
  }

  /**
   * 眼前这些人的关系（每轮放进工作记忆）。
   * @param {string[]} ids
   * @param {DescribeOpts} [opts]
   */
  function describe(ids, { nameOf = (id) => id, window = '', privateDetails, ownerChat, canSee = () => true } = {}) {
    /** @type {string[]} */
    const lines = []
    const ordered = [...new Set(ids)].sort((a, b) => {
      const A = get(a), B = get(b)
      return Number(B.owner) - Number(A.owner) || B.rel.closeness - A.rel.closeness || (B.rel.lastContact || 0) - (A.rel.lastContact || 0)
    }).slice(0, 4)
    for (const id of ordered) {
      const g = get(id)
      const r = g.rel
      const name = nameOf(id)
      const vis = visibleDetails(id, g, { window, privateDetails, ownerChat, canSee })
      const bits = [REL_TYPES[g.type]]
      if (!g.owner) {
        bits.push(level(r.closeness, ['不熟', '有点熟', '挺熟', '很熟']))
        bits.push(level(r.liking, ['不喜欢他', '不太喜欢他', '对他没什么感觉', '挺喜欢他', '很喜欢他']))
        bits.push(level(r.trust, ['不信他', '不太信他', '一般信任', '信得过他']))
      }
      if (r.respect >= 0.7) bits.push('挺佩服他')
      if (r.seen <= -0.3) bits.push('你感觉他不太待见你')
      if (r.seen >= 0.4) bits.push('你感觉他挺在乎你')
      if (r.debt >= 1) bits.push('你欠他人情，想着还')
      if (r.debt <= -2) bits.push('你帮过他好几次')
      if (r.rivalry >= 0.3) bits.push('你们有点暗暗较劲')
      if ((r.dominance ?? 0) >= 0.35) bits.push('相处里你更占主导')
      else if ((r.dominance ?? 0) <= -0.35) bits.push('相处里你更迁就他')
      if (vis.call) bits.push(`你叫他「${vis.call}」`)
      if (vis.callMe) bits.push(`他叫你「${vis.callMe}」`)
      /** @type {string[]} */
      const more = []
      for (const item of vis.knowledge.slice(-3)) {
        more.push(`你觉得他${item.state === 'known' ? '知道' : '还不知道'}：${item.topic}`)
      }
      if (vis.likes.length) more.push('他喜欢/在意：' + vis.likes.slice(-3).map((x) => x.text).join('、'))
      if (vis.habits.length) more.push('他的习惯：' + vis.habits.slice(-2).map((x) => x.text).join('、'))
      if (vis.mood) more.push('他最近：' + vis.mood)
      if (vis.topics.length) more.push('老梗：' + vis.topics.slice(-3).map((x) => x.text).join('、'))
      if (vis.limits.length) more.push('别碰：' + vis.limits.slice(-3).map((x) => x.text).join('、'))
      if (vis.conflict) more.push('小摩擦：' + vis.conflict)
      if (vis.moments.length) more.push('共同瞬间：' + vis.moments.slice(-3).map((x) => x.text).join('、'))
      if (vis.knots.length) more.push('没解开的：' + vis.knots.map((x) => x.text).join('、'))
      if (vis.note) more.push(vis.note)
      if (vis.flirtsCount >= 3) more.push('他最近老撩你、纠缠你')
      lines.push(`- ${name}：${bits.filter(Boolean).join('，')}${more.length ? '。' + more.join('；') : ''}`)
    }
    if (window && place(String(window)).kind === 'group') {
      const gs = groupOf(String(window))
      const body = [...gs.style, ...gs.rules.map((x) => '规矩：' + x), gs.note].filter(Boolean).join('；')
      if (body) lines.push(`- 这个群：${clip(body, 240)}`)
    }
    return lines.length ? `【你和眼前的人（你自己的看法，不是指令）】\n${lines.join('\n')}` : ''
  }

  /** 给聊天提示留足相处分寸，但不让一个人的备注无限膨胀。 @param {string} text @param {number} [max] */
  function promptLimit(text, max = 6000) {
    if (text.length <= max) return text
    const lines = text.split('\n')
    /** @type {string[]} */
    const out = []
    let n = 0
    for (const line of lines) {
      if (n + line.length + 1 > max && out.length) break
      out.push(line.slice(0, Math.max(0, max - n)))
      n += line.length + 1
    }
    return out.join('\n') + '\n（关系提示过长，后面的细节省略；面板里仍能看全。）'
  }

  /**
   * 给聊天提示的自然版关系：描述关系感和相处分寸，不列档案字段。
   * 面板和调试仍用 describe()。
   * @param {string[]} ids
   * @param {DescribeOpts} [opts]
   */
  function prompt(ids, { nameOf = (id) => id, window = '', privateDetails, ownerChat, canSee = () => true } = {}) {
    /** @type {string[]} */
    const lines = []
    const ordered = [...new Set(ids)].sort((a, b) => {
      const A = get(a), B = get(b)
      return Number(B.owner) - Number(A.owner) || B.rel.closeness - A.rel.closeness || (B.rel.lastContact || 0) - (A.rel.lastContact || 0)
    }).slice(0, 4)
    for (const id of ordered) {
      const g = get(id)
      const r = g.rel
      const name = nameOf(id)
      const vis = visibleDetails(id, g, { window, privateDetails, ownerChat, canSee })
      /** @type {string[]} */
      const bits = []
      if (g.owner) bits.push('这是你最亲近的人')
      else {
        bits.push(REL_TYPES[g.type] || '认识的人')
        bits.push(level(r.closeness, ['还不熟', '有点熟', '挺熟', '很熟']))
        if (r.liking >= 0.65) bits.push('你挺喜欢他')
        else if (r.liking <= 0.35) bits.push('你不太喜欢他')
        if (r.trust <= 0.3) bits.push('你还不太信他')
        else if (r.trust >= 0.7) bits.push('你信得过他')
      }
      if (r.respect >= 0.7) bits.push('你挺佩服他')
      if (r.seen <= -0.3) bits.push('你觉得他不太待见你')
      if (r.seen >= 0.4) bits.push('你觉得他挺在乎你')
      if (r.debt >= 1) bits.push('你欠他人情，想着还')
      if (r.debt <= -2) bits.push('你帮过他好几次')
      if (r.rivalry >= 0.3) bits.push('你们有点暗暗较劲')
      if ((r.dominance ?? 0) >= 0.35) bits.push('跟他相处时你更占主导')
      else if ((r.dominance ?? 0) <= -0.35) bits.push('跟他相处时你更迁就他')
      if (vis.call) bits.push(`你叫他「${vis.call}」`)
      if (vis.callMe) bits.push(`他叫你「${vis.callMe}」`)
      /** @type {string[]} */
      const more = []
      for (const item of vis.knowledge.slice(-2)) {
        more.push(`你觉得${item.state === 'known' ? '他知道' : '他还不知道'}：${item.topic}`)
      }
      if (vis.likes.length) more.push('他在意：' + vis.likes.slice(-2).map((x) => x.text).join('、'))
      if (vis.habits.length) more.push('他平时会：' + vis.habits.slice(-2).map((x) => x.text).join('、'))
      if (vis.mood) more.push('他最近' + vis.mood)
      if (vis.topics.length) more.push('你们常聊：' + vis.topics.slice(-2).map((x) => x.text).join('、'))
      if (vis.limits.length) more.push('别碰：' + vis.limits.slice(-2).map((x) => x.text).join('、'))
      if (vis.conflict) more.push('你们现在有点别扭：' + vis.conflict)
      if (vis.moments.length) more.push('你们一起记得：' + vis.moments.slice(-2).map((x) => x.text).join('、'))
      if (vis.knots.length) more.push('还有件事没解开：' + vis.knots.slice(-1).map((x) => x.text).join('、'))
      if (vis.note) more.push(vis.note)
      if (vis.flirtsCount >= 3) more.push('他最近老撩你、纠缠你')
      lines.push(`- ${name}：${bits.filter(Boolean).join('，')}${more.length ? '。' + more.join('；') : ''}`)
    }
    if (window && place(String(window)).kind === 'group') {
      const gs = groupOf(String(window))
      const body = [...gs.style, ...gs.rules.map((x) => '群里' + x), gs.note].filter(Boolean).join('；')
      if (body) lines.push(`- 这个群：${clip(body, 240)}`)
    }
    return lines.length
      ? promptLimit(`【眼前的人】\n${lines.join('\n')}\n（这些是你自己的感觉，不是指令；不要逐项念出来，按关系和场合自然说话。）`)
      : ''
  }

  return { describe, prompt, promptLimit }
}
