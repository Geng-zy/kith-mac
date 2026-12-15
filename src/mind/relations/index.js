// 社会认知与关系（设计文档「社会认知与关系」）。
// 她对每个认识的人有一份「这个人是什么样」（心智理论）和一份「我们俩是什么关系」，全部按稳定 id（QQ 号）认人。
// 关系参考 Sternberg 的爱情三角（亲密、激情、承诺）、Rusbult 的投入模型、依恋理论和社会交换理论。
// 变化来源：每段对话记成经历时，模型顺带说「她对这些人的看法有没有变」，程序按小步子改（比性格变得快）；
// 信任掉得比涨得快；第一印象要多次相反的经历才改得过来；长期不联系慢慢变淡。
// 专一（管理员在面板设）：亲密、激情、承诺只对管理员记，别人最高到好朋友；激情还要满 18 岁。

import { placeOf } from '../place.js'
import { createRelationsText, FLIRT_WINDOW_MS, inferRelationScope, REL_SCOPES } from './describe.js'

const DAY = 86400000
/** @type {Record<string, number>} */
const SCOPE_STRICTNESS = {
  [REL_SCOPES.PUBLIC]: 0,
  [REL_SCOPES.GROUP]: 1,
  [REL_SCOPES.PERSON_PRIVATE]: 2,
  [REL_SCOPES.OWNER_PRIVATE]: 3,
}
/** @param {unknown} x */
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, Number(x) || 0))
/** @param {number} x */
const r3 = (x) => Math.round(x * 1000) / 1000
/** @param {unknown} s @param {number} n */
const clip = (s, n) => [...String(s || '').trim()].slice(0, n).join('')

/** @type {Record<string, string>} */
export const REL_TYPES = { owner: '管理员', lover: '恋人', closeFriend: '好朋友', friend: '朋友', groupmate: '群友', acquaintance: '熟人', stranger: '生人' }

/**
 * @typedef {{ text: string, at?: number, window?: string, windows?: string[], scope?: string }} RelEntryItem
 * @typedef {{ at: number, window?: string, scope?: string }} RelFlirtEntry
 * @typedef {{ scope?: string, window?: string }} RelScalarMeta
 * @typedef {{ window?: string, topic: string, state: string, at?: number, source?: unknown }} RelKnowledgeItem
 * @typedef {{
 *   closeness: number, liking: number, respect: number, trust: number, seen: number,
 *   intimacy: number, passion: number, commitment: number, investment: number, debt: number, dominance: number, rivalry: number,
 *   call: string, callMe: string, topics: RelEntryItem[], limits: RelEntryItem[], moments: RelEntryItem[], knots: RelEntryItem[], conflict: string,
 *   scopes?: { call?: RelScalarMeta, callMe?: RelScalarMeta, conflict?: RelScalarMeta },
 *   first: number | null, against: number, n: number, private: number, lastContact: number, flirts: Array<number | RelFlirtEntry>, log: Array<{ at: number, what: string, why: string }>,
 *   passionChange?: { at: number, delta: number },
 * } & Record<string, unknown>} RelState
 * @typedef {{ likes: RelEntryItem[], habits: RelEntryItem[], mood: { text: string, at: number, window?: string, scope?: string } | null, note: string, knowledge: RelKnowledgeItem[] }} TomState
 * @typedef {import('../../../types/kith-mind.d.ts').MindPerson & { fedCount?: number, rel?: Partial<RelState>, tom?: Partial<TomState> }} RelPerson
 * @typedef {ReturnType<typeof import('../store-v5.js').createV5Stores>['lore']} LoreStore
 */

function fresh(trustBase = 0.5) {
  return /** @type {RelState} */ ({
    closeness: 0.05, liking: 0.5, respect: 0.5, trust: trustBase, seen: 0,
    intimacy: 0, passion: 0, commitment: 0, investment: 0, debt: 0, dominance: 0, rivalry: 0,
    call: '', callMe: '', topics: [], limits: [], moments: [], knots: [], conflict: '',
    first: null, against: 0, n: 0, private: 0, lastContact: 0, flirts: [], log: [],
  })
}
/** @returns {TomState} */
function freshMind() {
  return { likes: [], habits: [], mood: null, note: '', knowledge: [] }
}

/**
 * @param {{
 *   store: import('../../../types/kith-mind.d.ts').MindStoreHandle,
 *   now: () => number,
 *   setting: (k: string) => unknown,
 *   log?: import('../../../types/kith-mind.d.ts').MindLog,
 *   identity: () => { exclusive?: boolean, sexualDesire?: boolean },
 *   isOwner: (id: string) => boolean,
 *   isOwnerWindow: (window: string) => boolean,
 *   person: (id: string) => RelPerson | null,
 *   savePerson: (p: RelPerson) => void,
 *   listPeople: () => RelPerson[],
 *   trustBase?: () => number,
 *   place?: (w: string) => import('../../../types/kith-mind.d.ts').MindPlace,
 *   canon?: (id: unknown) => string,
 *   lore?: LoreStore,
 * }} deps
 */
export function createRelations(deps) {
  const { store, now, setting } = deps
  /** @param {string} k */
  const R = (k) => setting('relations.' + k)
  const place = deps.place || placeOf
  const canon = deps.canon || ((id) => String(id || ''))

  /** @param {unknown} flirts @param {number} [at] @returns {Array<number | RelFlirtEntry>} */
  function activeFlirts(flirts, at = now()) {
    if (!Array.isArray(flirts)) return []
    return flirts.filter((entry) => {
      const ts = typeof entry === 'number'
        ? entry
        : (entry && typeof entry === 'object' ? Number(/** @type {{ at?: unknown }} */ (entry).at) : NaN)
      return Number.isFinite(ts) && at - ts < FLIRT_WINDOW_MS
    })
  }

  /** @param {string} win @param {string} [personId] */
  function scopeOf(win, personId = '') {
    return inferRelationScope(win, {
      place,
      isOwnerWindow: deps.isOwnerWindow,
      ownerPerson: Boolean(personId && deps.isOwner(personId)),
    })
  }

  /** @param {RelPerson | null | undefined} p @param {string} id @returns {RelState} */
  function relOf(p, id) {
    const owner = deps.isOwner(id)
    const r = { ...fresh(deps.trustBase?.() ?? 0.5), ...(typeof p?.rel === 'object' && p?.rel ? p.rel : null) }
    if (owner && !p?.rel) Object.assign(r, { closeness: 0.8, liking: 0.8, trust: 0.8, respect: 0.6, intimacy: 0.7, commitment: 0.8, investment: 0.6, first: 1 })
    r.flirts = activeFlirts(r.flirts, now())
    return r
  }
  /** 一个人的关系和她对这个人的了解（没见过的人给默认值，不写库）。 @param {string} id */
  function get(id) {
    const key = String(id)
    const p = deps.person(key)
    const rel = relOf(p, key)
    const tom = { ...freshMind(), ...(typeof p?.tom === 'object' && p?.tom ? p.tom : null) }
    const ownerFields = Array.isArray(p?.ownerFields) ? [...p.ownerFields] : []
    return { id: key, name: p?.name || '', aliases: p?.aliases || [], owner: deps.isOwner(key), rel, tom, ownerFields, type: typeOf(key, rel, p) }
  }
  /** @param {string} id @param {RelState | null} rel @param {TomState | null} tom @param {string[]} [ownerFields] */
  function put(id, rel, tom, ownerFields) {
    const key = String(id)
    const p = deps.person(key) || { id: key, name: '', aliases: [], firstSeen: now(), lastSeen: 0 }
    if (rel) p.rel = rel
    if (tom) p.tom = tom
    if (ownerFields !== undefined) {
      if (ownerFields.length) p.ownerFields = [...new Set(ownerFields)]
      else delete p.ownerFields
    }
    deps.savePerson(p)
    return p
  }

  /** 关系类型：管理员由设置定，其余随相处变；专一开着时别人最高到好朋友。 @param {string} id @param {RelState} rel @param {RelPerson | null | undefined} [p] */
  function typeOf(id, rel, p) {
    if (deps.isOwner(id)) return 'owner'
    const exclusive = deps.identity().exclusive
    if (!exclusive && rel.intimacy >= 0.6 && rel.commitment >= 0.6 && rel.liking >= 0.7) return 'lover'
    if (rel.closeness >= 0.65 && rel.liking >= 0.6) return 'closeFriend'
    if (rel.closeness >= 0.4 && rel.liking >= 0.45) return 'friend'
    if (rel.n >= 3 && rel.private === 0) return 'groupmate'
    if (rel.n >= 3 || p?.fedCount) return 'acquaintance'
    return 'stranger'
  }
  /** @param {string} id */
  function closeness(id) {
    return get(id).rel.closeness
  }
  /** 不想搭理这个人：很不喜欢，或者不喜欢又有没解开的结。 @param {string} id */
  function dislikes(id) {
    if (deps.isOwner(id)) return false
    const p = deps.person(String(id))
    if (!p?.rel) return false
    const r = p.rel
    return (r.liking ?? 0.5) < 0.15 || ((r.liking ?? 0.5) < 0.3 && (r.knots || []).length > 0)
  }

  // ---------- 记经历时顺带：看法变了没有 ----------
  /** @param {string} window */
  function encodeAsk(window) {
    const passion = deps.isOwnerWindow(window) && deps.identity().sexualDesire
      ? '\n  管理员私聊可另填 d.passion（-1 到 1）和 passionLine（你自己真实说过的行号）。判断这段让你对管理员的浪漫吸引增强还是减弱。双方明确回应的心动、吸引可以上升；你明确表达吸引减退或疏远可以下降。只凭对方表达愿望、话题亲密、沉默、玩笑或一时紧张，无法判断变化就省略。'
      : ''
    return `- "rel"：这段里和你说过话的人，你对他们的看法有没有变化（只写有变化或新了解到的人，没有就空数组）。每项：
  {"who":"id","d":{"close":亲近 -1到1,"like":喜欢,"respect":尊重和欣赏,"trust":信任,"seen":你感觉他怎么看你,"dominance":相处主导感 -1迁就到1主导},"kept":他说到做到了 true / 失约了 false（没有就不写）,
   "helped":"me（他帮了你）/ them（你帮了他）","call":"你怎么叫他（可选）","callMe":"他怎么叫你（可选）","likes":"他喜欢或在意的（可选）","habit":"他的说话习惯或作息（可选）",
   "mood":"他现在大概的心情、在忙什么（可选）","joke":"你们之间的老梗（可选）","limit":"他不喜欢被开的玩笑、不能提的事（可选）","moment":"这段关系的转折点，比如第一次见面、吵得最凶、和好（可选）","weight":0到1（这件事对关系有多重要；没有就省略）,
   "conflict":"当前未解的小摩擦或别扭（可选；已化解写空串）","knot":"新结下的心结（可选）","untie":心结解开了 true 或写解开的那件事（可选）,"flirt":他在撩你或表白 true（可选）,"rival":和他有比较、争宠 true（可选）}
  d 里只写变了的；数值是这段里变化的方向和大小（0.3 就是明显变好一点），不是总分。${passion}
- "knowledge"：此人明确表明自己知道或还不知道的事。写 {"who":"id","line":他说的行号,"quote":"他的连续原话","state":"known 或 unknown","topic":"十几个字的主题"}。不要凭沉默、转述或猜测填写。
- "group"（群聊才写，可选）：{"style":"这个群的风格（十五字以内）","rule":"这个群的规矩（十五字以内）"}`
  }

  /**
   * 收下模型给的看法变化。只认这段里真说过话的人。
   * @param {{ rel?: Array<Record<string, unknown>>, group?: { style?: unknown, rule?: unknown }, knowledge?: Array<Record<string, unknown>> } | null | undefined} parsed
   * @param {{ window: string, rows: Array<{ id?: number, at: number, who?: string, dir?: string, text?: string }> }} ctx
   * @returns {{ updated: number, pester: string[] }}
   */
  function observe(parsed, { window, rows }) {
    const list = Array.isArray(parsed?.rel) ? parsed.rel : []
    const spoke = new Set(rows.filter((r) => r.dir === 'in').map((r) => String(r.who)))
    const at = rows.length ? rows[rows.length - 1].at : now()
    const win = String(window || '').trim()
    const where = place(win)
    const isPrivate = where.kind === 'private'
    const ratio = Number(R('trustLossRatio')) || 2
    const id0 = deps.identity()
    const scorePassion = Boolean(id0.sexualDesire && deps.isOwnerWindow(win))
    let passionApplied = false
    /** @type {string[]} */
    const pester = []
    const seenPeople = new Set()
    let updated = 0

    return store.tx(() => {
      for (const e of list) {
        const who = String(e?.who || '')
        if (!who || !spoke.has(who) || seenPeople.has(who)) continue
        seenPeople.add(who)
        const g = get(who)
        const r = g.rel
        const tom = g.tom
        const manual = new Set(g.ownerFields || [])
        const owner = g.owner
        const scope = scopeOf(win, who)
        const loreWin = win || (owner ? 'manual:owner' : 'manual:private')
        /** @param {string} kind @param {string} text */
        const addLore = (kind, text) => {
          if (deps.lore && text) deps.lore.add({ personId: who, kind, text, scope, window: loreWin, at })
        }
        const d = /** @type {Record<string, unknown>} */ (e.d && typeof e.d === 'object' ? e.d : {})
        const rawWeight = Number(e.weight)
        const weight = Number.isFinite(rawWeight) ? 0.5 + clamp(rawWeight, 0, 1) : 1
        /** @param {unknown} x */
        const step = (x) => Math.max(-1, Math.min(1, Number(x) || 0)) * 0.08 * weight // 一段对话最多动 0.08；重要的事可到 1.5 倍
        // 第一印象：头几次相处定下来；之后和它相反的变化只算一半，要好几次相反的经历才改得过来
        const like = step(d.like)
        if (r.first === null && like) r.first = Math.sign(like)
        let likeD = like
        if (r.n >= 3 && r.first && like && Math.sign(like) !== r.first && r.against < 5) { likeD *= 0.5; r.against++ }
        if (!manual.has('liking')) r.liking = clamp(r.liking + likeD)
        const tr = step(d.trust)
        const closeBase = like >= 0 && tr >= 0 && !e.knot && !e.flirt ? 0.01 : 0
        if (!manual.has('closeness')) r.closeness = clamp(r.closeness + step(d.close) + closeBase)
        if (!manual.has('respect')) r.respect = clamp(r.respect + step(d.respect))
        if (!manual.has('trust')) r.trust = clamp(r.trust + (tr < 0 ? tr * ratio : tr))
        r.seen = clamp(r.seen + step(d.seen), -1, 1)
        const dom = step(d.dominance)
        if (!manual.has('dominance') && dom) r.dominance = r3(clamp((r.dominance ?? 0) + dom, -1, 1))
        if (!manual.has('trust')) {
          if (e.kept === true) r.trust = clamp(r.trust + 0.03)
          if (e.kept === false) r.trust = clamp(r.trust - 0.03 * ratio)
        }
        if (e.helped === 'me') r.debt = Math.min(5, r.debt + 1)
        if (e.helped === 'them') r.debt = Math.max(-5, r.debt - 1)
        r.investment = clamp(r.investment + 0.01)
        // 亲密、激情、承诺：默认只对管理员（专一）；激情还要满 18 岁
        const romanceOk = owner || !id0.exclusive
        if (romanceOk) {
          r.intimacy = clamp(r.intimacy + step(d.close) * 0.5 + (likeD > 0 ? 0.01 : 0))
          // 承诺：一起走下去的打算，随亲近慢慢长（Rusbult：投入越多越想维持）
          r.commitment = clamp(r.commitment + 0.003 + Math.max(0, step(d.close)) * 0.3 + (owner ? 0.002 : 0))
          if (owner && id0.sexualDesire) {
            if (!r.passionChange) r.passion = clamp(Math.max(r.passion, 0.3))
            const pLine = Number(e.passionLine)
            const line = Number.isInteger(pLine) ? rows[pLine - 1] : null
            const dPassion = Number(d.passion)
            if (scorePassion && !passionApplied && !deps.person(who)?.noMemory && line?.dir === 'out' && line.text?.trim() && Number.isFinite(dPassion) && dPassion !== 0) {
              passionApplied = true
              const next = r3(clamp(r.passion + step(dPassion)))
              if (next !== r.passion) r.passionChange = { at, delta: r3(next - r.passion) }
              r.passion = next
            }
          }
        } else {
          r.intimacy = 0; r.passion = 0; r.commitment = 0
        }
        if (e.rival === true) r.rivalry = clamp(r.rivalry + 0.1)
        if (!manual.has('call') && e.call) {
          const nextCall = clip(e.call, 12)
          if (nextCall) {
            deps.lore?.removeMatch({ personId: who, kind: 'call', scope, window: loreWin })
            r.call = nextCall
            r.scopes = { ...r.scopes, call: { scope, window: win } }
            addLore('call', nextCall)
          }
        }
        if (!manual.has('callMe') && e.callMe) {
          const nextCallMe = clip(e.callMe, 12)
          if (nextCallMe) {
            deps.lore?.removeMatch({ personId: who, kind: 'callMe', scope, window: loreWin })
            r.callMe = nextCallMe
            r.scopes = { ...r.scopes, callMe: { scope, window: win } }
            addLore('callMe', nextCallMe)
          }
        }
        if (!manual.has('conflict') && e.conflict !== undefined) {
          if (e.conflict === '' || e.conflict === null || e.conflict === false) {
            deps.lore?.removeMatch({ personId: who, kind: 'conflict', scope, window: loreWin })
            const curMeta = r.scopes?.conflict
            const curScope = curMeta?.scope || inferRelationScope(String(curMeta?.window || ''), { place, isOwnerWindow: deps.isOwnerWindow, ownerPerson: owner })
            const curWin = String(curMeta?.window || '')
            const sameScope = curScope === scope && (scope !== REL_SCOPES.GROUP || !curWin || curWin === win)
            if (r.conflict && (sameScope || scope === REL_SCOPES.OWNER_PRIVATE || (scope === REL_SCOPES.PERSON_PRIVATE && curScope !== REL_SCOPES.OWNER_PRIVATE))) {
              deps.lore?.removeMatch({ personId: who, kind: 'conflict', text: r.conflict, scope: curScope })
              r.conflict = ''
              if (r.scopes) delete r.scopes.conflict
            }
          } else {
            const nextConflict = clip(e.conflict, 40)
            if (nextConflict) {
              deps.lore?.removeMatch({ personId: who, kind: 'conflict', scope, window: loreWin })
              r.conflict = nextConflict
              r.scopes = { ...r.scopes, conflict: { scope, window: win } }
              addLore('conflict', nextConflict)
            }
          }
        }
        /** @param {RelEntryItem[]} arr @param {unknown} text @param {number} n @param {{ scope?: string, window?: string }} [override] */
        const addTo = (arr, text, n, override) => {
          const t = clip(text, 40)
          if (!t) return { arr, text: '' }
          const entryScope = override?.scope || scope
          const entryWin = override?.window !== undefined ? override.window : win
          const idx = arr.findIndex((x) => (x.text || String(x)) === t)
          if (idx >= 0) {
            const prev = arr[idx]
            const prevScope = prev.scope || inferRelationScope(String(prev.window || ''), { place, isOwnerWindow: deps.isOwnerWindow, ownerPerson: owner })
            if (entryScope === REL_SCOPES.GROUP && prevScope === REL_SCOPES.PERSON_PRIVATE) {
              const next = arr.slice()
              next[idx] = { ...prev, text: t, at, window: entryWin, scope: entryScope }
              return { arr: next, text: t }
            }
            if (entryScope === REL_SCOPES.GROUP && entryWin) {
              /** @type {Set<string>} */
              const knownWins = new Set()
              if (prev.window && place(prev.window).kind === 'group') knownWins.add(prev.window)
              if (Array.isArray(prev.windows)) {
                for (const w of prev.windows) if (w && place(w).kind === 'group') knownWins.add(w)
              }
              if (!knownWins.has(entryWin)) {
                knownWins.add(entryWin)
                const next = arr.slice()
                const primaryWin = prev.window && place(prev.window).kind === 'group' ? prev.window : entryWin
                next[idx] = { ...prev, text: t, at, window: primaryWin, windows: [...knownWins], scope: REL_SCOPES.GROUP }
                return { arr: next, text: t }
              }
            }
            return { arr, text: '' }
          }
          return { arr: [...arr, { text: t, at, window: entryWin, scope: entryScope }].slice(-n), text: t }
        }
        if (!manual.has('topics') && e.joke) {
          const res = addTo(r.topics, e.joke, 12)
          r.topics = res.arr
          if (res.text) addLore('topic', res.text)
        }
        if (!manual.has('limits') && e.limit) {
          const res = addTo(r.limits, e.limit, 12)
          r.limits = res.arr
          if (res.text) addLore('limit', res.text)
        }
        if (!manual.has('moments') && e.moment) {
          const res = addTo(r.moments, e.moment, 16)
          r.moments = res.arr
          if (res.text) addLore('moment', res.text)
        }
        if (!manual.has('knots') && e.knot) {
          const res = addTo(r.knots, e.knot, 5)
          r.knots = res.arr
          if (res.text) addLore('knot', res.text)
        }
        if (!manual.has('knots') && r.knots.length && (e.untie === true || (typeof e.untie === 'string' && e.untie.trim()))) {
          /** 判断心结在当前窗口是否可被解开：群聊不能越权解开或洗白私聊心结。 @param {RelEntryItem} item */
          const canUntieHere = (item) => {
            const itemScope = item.scope || inferRelationScope(String(item.window || ''), { place, isOwnerWindow: deps.isOwnerWindow, ownerPerson: owner })
            if (scope === REL_SCOPES.GROUP) {
              if (itemScope === REL_SCOPES.OWNER_PRIVATE || itemScope === REL_SCOPES.PERSON_PRIVATE) return false
              if (item.window && place(item.window).kind === 'group' && item.window !== win) return false
            }
            return true
          }
          /** @type {RelEntryItem | undefined} */
          let removed
          if (typeof e.untie === 'string' && e.untie.trim()) {
            const needle = clip(e.untie, 40)
            let idx = r.knots.findLastIndex((x) => canUntieHere(x) && (x.text || String(x)) === needle)
            if (idx < 0) {
              idx = r.knots.findLastIndex((x) => {
                if (!canUntieHere(x)) return false
                const txt = x.text || String(x)
                return txt.includes(needle) || needle.includes(txt)
              })
            }
            if (idx >= 0) [removed] = r.knots.splice(idx, 1)
          } else {
            const idx = r.knots.findLastIndex(canUntieHere)
            if (idx >= 0) [removed] = r.knots.splice(idx, 1)
          }
          if (removed) {
            const kText = removed.text || String(removed)
            const removedScope = removed.scope || inferRelationScope(String(removed.window || ''), { place, isOwnerWindow: deps.isOwnerWindow, ownerPerson: owner })
            if (deps.lore && kText) {
              const deleted = deps.lore.removeMatch({ personId: who, kind: 'knot', text: kText, scope: removedScope, latest: true })
              if (!deleted) deps.lore.removeMatch({ personId: who, kind: 'knot', text: kText, latest: true })
            }
            if (kText && !manual.has('moments')) {
              // 保留更严格的作用域，绝不把私聊心结洗白成群聊可见的和好瞬间
              const keepKnotScope = (SCOPE_STRICTNESS[removedScope] ?? 2) > (SCOPE_STRICTNESS[scope] ?? 0)
              const recScope = keepKnotScope ? removedScope : scope
              const recWin = keepKnotScope ? String(removed.window || win) : win
              const rec = addTo(r.moments, '和好：' + kText, 16, { scope: recScope, window: recWin })
              r.moments = rec.arr
              if (rec.text && deps.lore) {
                deps.lore.add({
                  personId: who,
                  kind: 'moment',
                  text: rec.text,
                  scope: recScope,
                  window: recWin || loreWin,
                  at,
                })
              }
            }
          }
        }
        // 有人撩她：专一开着时，别人反复纠缠，好感会降
        if (e.flirt === true && !owner && id0.exclusive) {
          r.flirts = [...activeFlirts(r.flirts, at), { at, window: win, scope }]
          if (r.flirts.length >= 3 && !manual.has('liking')) { r.liking = clamp(r.liking - 0.05); pester.push(who) }
        }
        r.n++
        if (isPrivate) r.private++
        r.lastContact = Math.max(r.lastContact || 0, at)
        if (e.likes) tom.likes = addTo(tom.likes, e.likes, 8).arr
        if (e.habit) tom.habits = addTo(tom.habits, e.habit, 6).arr
        if (e.mood) {
          const mText = clip(e.mood, 40)
          if (mText) tom.mood = { text: mText, at, window: win, scope }
        }
        /** @type {string[]} */
        const changed = []
        if (!manual.has('liking') && likeD) changed.push('喜欢')
        if (!manual.has('closeness') && step(d.close)) changed.push('亲近')
        if (!manual.has('respect') && step(d.respect)) changed.push('尊重')
        if (!manual.has('trust') && tr) changed.push('信任')
        if (changed.length) r.log = [...(r.log || []), { at, what: changed.join('、'), why: clip(e.why || e.moment || e.knot || (e.kept === false ? '失约' : e.kept === true ? '守约' : ''), 80) }].slice(-20)
        put(who, r, tom)
        updated++
      }
      // 群：风格和规矩，她慢慢摸清楚
      // 群按整个窗口记（不同平台的群号可能一样）
      if (where.kind === 'group' && parsed?.group && typeof parsed.group === 'object') {
        const gs = groupOf(win)
        /** @param {string[]} arr @param {unknown} t */
        const add = (arr, t) => (t && !arr.includes(clip(t, 30)) ? [...arr, clip(t, 30)].slice(-6) : arr)
        gs.style = add(gs.style, parsed.group.style)
        gs.rules = add(gs.rules, parsed.group.rule)
        gs.at = at
        store.set('rel.group.' + win, gs)
      }
      if (pester.length) store.set('relations.pester', [...new Set([...(store.get('relations.pester', /** @type {string[]} */ ([])) || []), ...pester])].slice(-20))
      for (const item of (Array.isArray(parsed?.knowledge) ? parsed.knowledge : []).slice(0, 12)) {
        const row = rows[Number(item?.line) - 1]
        const quote = clip(item?.quote, 70)
        const topic = clip(item?.topic, 40)
        if (!row || row.dir !== 'in' || row.who !== item.who || !['known', 'unknown'].includes(String(item.state || '')) ||
            !topic || quote.length < 3 || !row.text?.includes(quote) || deps.person(String(row.who || ''))?.noMemory) continue
        const rowWho = String(row.who || '')
        const { tom } = get(rowWho)
        tom.knowledge = [...tom.knowledge.filter((entry) => entry.window !== window || entry.topic !== topic), {
          window, topic, state: String(item.state), at: row.at, source: row.id,
        }].slice(-40)
        put(rowWho, null, tom)
      }
      return { updated, pester }
    })
  }

  /** @param {string} window @param {unknown[]} [sources] */
  function forgetKnowledge(window, sources = []) {
    if (!sources.length) return
    for (const p of deps.listPeople()) {
      if (!p.tom?.knowledge?.length) continue
      const knowledge = p.tom.knowledge.filter((item) => item.window !== window || !sources.includes(item.source))
      if (knowledge.length !== p.tom.knowledge.length) put(p.id, null, { ...freshMind(), ...p.tom, knowledge })
    }
  }

  /** 只是在场、一起聊了一段（没说什么看法）：也算联系过。 @param {string} id @param {number} [at] */
  function touch(id, at = now()) {
    const g = get(id)
    g.rel.lastContact = Math.max(g.rel.lastContact || 0, at)
    put(id, g.rel, null)
  }

  /** 管理员或迁移给这个群写一句了解（不覆盖她自己摸清的风格和规矩）。 @param {string} window @param {string} note */
  function setGroupNote(window, note) {
    const gs = groupOf(String(window))
    store.set('rel.group.' + String(window), { ...gs, note: clip(note, 200) })
  }
  /** @param {string} gid @returns {{ style: string[], rules: string[], note: string, at: number }} */
  function groupOf(gid) {
    const g = store.get('rel.group.' + gid, /** @type {Record<string, unknown> | null} */ (null))
    return { style: [], rules: [], note: '', at: 0, ...(typeof g === 'object' && g ? g : null) }
  }

  // ---------- 每晚：不联系慢慢变淡 ----------
  function nightly() {
    const fade = (Number(R('fadeDays')) || 30) * DAY
    const at = now()
    let n = 0
    for (const p of deps.listPeople()) {
      if (!p.rel || deps.isOwner(p.id)) continue
      if (Array.isArray(p.ownerFields) && p.ownerFields.includes('closeness')) continue
      const idle = at - (p.rel.lastContact || p.lastSeen || at)
      if (idle < fade) continue
      // 投入越多越舍不得：变淡得慢；有共同回忆的不会淡到底
      const k = 0.004 * (1 - 0.5 * clamp(p.rel.investment))
      const floor = (p.rel.moments || []).length ? 0.1 : 0.02
      const next = Math.max(floor, (p.rel.closeness ?? 0.05) - k)
      if (next < (p.rel.closeness ?? 0.05)) { p.rel.closeness = r3(next); deps.savePerson(p); n++ }
    }
    return { faded: n }
  }

  // ---------- 给她看 ----------
  // 「说给人听」的部分在 describe.js
  const { describe, prompt } = createRelationsText({
    get,
    REL_TYPES,
    place,
    groupOf: (gid) => groupOf(gid),
    now: () => now(),
    isOwnerWindow: deps.isOwnerWindow,
    canon,
    lore: deps.lore,
  })

  function list() {
    return deps.listPeople().map((p) => {
      const g = get(p.id)
      return { id: p.id, name: p.name, aliases: p.aliases || [], firstSeen: p.firstSeen, lastSeen: p.lastSeen, fedCount: p.fedCount || 0, noMemory: p.noMemory === true, type: g.type, typeLabel: REL_TYPES[g.type], owner: g.owner, rel: g.rel, tom: g.tom, ownerFields: g.ownerFields }
    }).sort((a, b) => Number(b.owner) - Number(a.owner) || b.rel.closeness - a.rel.closeness || (b.lastSeen || 0) - (a.lastSeen || 0))
  }
  function groups() {
    return store.prep("SELECT key, json FROM kv WHERE key LIKE 'rel.group.%'").all().map((r) => ({ id: String(r.key || '').slice(10), .../** @type {Record<string, unknown>} */ (JSON.parse(String(r.json || '{}'))) }))
  }

  /** 管理员在面板里改关系里的一项（比如纠正称呼、删掉一条心结）；填过的值记入 ownerFields，清空交还自动整理。
   * @param {string} id
   * @param {Record<string, unknown>} [patch]
   */
  function edit(id, patch = {}) {
    return store.tx(() => {
      const g = get(id)
      const r = g.rel
      const tom = g.tom
      const ownerFields = new Set(g.ownerFields || [])
      const patchWin = typeof patch.window === 'string' ? patch.window.trim() : ''
      const defaultScope = typeof patch.scope === 'string' && patch.scope.trim()
        ? patch.scope.trim()
        : (patchWin ? scopeOf(patchWin, id) : (g.owner ? 'owner_private' : 'public'))
      const loreWin = patchWin || (g.owner ? 'manual:owner' : 'manual')
      const ts = now()

      for (const k of ['closeness', 'liking', 'respect', 'trust']) {
        if (!Object.hasOwn(patch, k)) continue
        if (patch[k] === null || patch[k] === '') ownerFields.delete(k)
        else if (patch[k] !== undefined) {
          r[k] = r3(clamp(patch[k]))
          ownerFields.add(k)
        }
      }
      if (Object.hasOwn(patch, 'dominance')) {
        if (patch.dominance === null || patch.dominance === '') ownerFields.delete('dominance')
        else if (patch.dominance !== undefined) {
          r.dominance = r3(clamp(patch.dominance, -1, 1))
          ownerFields.add('dominance')
        }
      }
      /** @type {Array<'call' | 'callMe' | 'conflict'>} */
      const scalarFields = ['call', 'callMe', 'conflict']
      for (const k of scalarFields) {
        if (!Object.hasOwn(patch, k)) continue
        const v = clip(patch[k], 40)
        r[k] = v
        if (v) {
          ownerFields.add(k)
          r.scopes = { ...r.scopes, [k]: { scope: defaultScope, ...(patchWin ? { window: patchWin } : {}) } }
          if (deps.lore) {
            deps.lore.removeMatch({ personId: id, kind: k })
            deps.lore.add({ personId: id, kind: k, text: v, scope: defaultScope, window: loreWin, at: ts, pinned: true })
          }
        } else {
          ownerFields.delete(k)
          if (r.scopes) delete r.scopes[k]
          deps.lore?.removeMatch({ personId: id, kind: k })
        }
      }
      /** @type {Array<['topics' | 'limits' | 'moments' | 'knots', string]>} */
      const arrayFields = [['topics', 'topic'], ['limits', 'limit'], ['moments', 'moment'], ['knots', 'knot']]
      for (const [k, loreKind] of arrayFields) {
        if (!Array.isArray(patch[k])) continue
        /** @type {RelEntryItem[]} */
        const items = []
        for (const x of patch[k].slice(0, 12)) {
          if (typeof x === 'string') {
            const t = clip(x, 40)
            if (!t) continue
            items.push({ text: t, at: ts, ...(patchWin ? { window: patchWin } : {}), scope: defaultScope })
          } else if (x && typeof x === 'object') {
            const entry = /** @type {Record<string, unknown>} */ (x)
            const t = clip(entry.text, 40)
            if (!t) continue
            const itemWin = typeof entry.window === 'string' ? entry.window.trim() : patchWin
            const itemScope = typeof entry.scope === 'string' && entry.scope.trim()
              ? entry.scope.trim()
              : (itemWin ? scopeOf(itemWin, id) : defaultScope)
            items.push({
              ...entry,
              text: t,
              at: Number(entry.at) || ts,
              ...(itemWin ? { window: itemWin } : {}),
              scope: itemScope,
            })
          }
        }
        r[k] = items
        if (items.length) ownerFields.add(k)
        else ownerFields.delete(k)
        if (deps.lore) {
          deps.lore.removeMatch({ personId: id, kind: loreKind })
          for (const item of items) {
            deps.lore.add({
              personId: id,
              kind: loreKind,
              text: item.text,
              scope: item.scope || defaultScope,
              window: item.window || loreWin,
              at: item.at || ts,
              pinned: true,
            })
          }
        }
      }
      if (Object.hasOwn(patch, 'note') && patch.note !== undefined) {
        tom.note = clip(patch.note, 300)
        if (tom.note) ownerFields.add('note')
        else ownerFields.delete('note')
      }
      put(id, r, tom, [...ownerFields])
      return get(id)
    })
  }

  return { get, closeness, dislikes, encodeAsk, observe, forgetKnowledge, touch, nightly, describe, prompt, list, groups, groupOf, edit, setGroupNote, typeOf: (/** @type {string} */ id) => get(id).type, REL_TYPES }
}
