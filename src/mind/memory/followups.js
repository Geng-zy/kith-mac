/**
 * @typedef {import('../../../types/kith-mind.d.ts').MindEpisode} MindEpisode
 * @typedef {import('../../../types/kith-mind.d.ts').MindLifeThread} MindLifeThread
 * @param {{
 *   store: import('../../../types/kith-mind.d.ts').MindStoreHandle,
 *   now: () => number,
 *   S: (k: string) => unknown,
 *   DAY: number,
 *   save: (e: MindEpisode) => void,
 *   row: (id: unknown) => MindEpisode | null,
 *   keywordHits: (text: string, audienceWindow?: string | null) => Map<string, number>,
 *   visibleIn: (e: MindEpisode | null | undefined, audienceWindow?: string | null) => boolean,
 *   visibleForRecall?: unknown,
 *   place: (w: string | null | undefined) => import('../../../types/kith-mind.d.ts').MindPlace,
 *   deps: {
 *     care?: (about: unknown) => number,
 *     isOwner?: (id: unknown) => boolean,
 *     isOwnerWindow?: (w: unknown) => boolean,
 *     canon?: (id: unknown) => string,
 *     person?: (id: unknown) => { noMemory?: boolean } | null | undefined,
 *     threads?: ReturnType<typeof import('../store-v5.js').createV5Stores>['threads'],
 *   },
 * }} deps
 */
export function createFollowups({ store, now, S, DAY, save, row, keywordHits, visibleIn, visibleForRecall: _visibleForRecall, place, deps }) {
  /** @param {string} win */
  const peerOf = (win) => {
    const p = place(win)
    if (p.kind !== 'private') return ''
    return p.platform ? `${p.platform}:${p.id}` : String(p.id || '')
  }
  /** @param {unknown} id */
  const canonId = (id) => (deps.canon ? deps.canon(id) : String(id || ''))

  /** @param {{ open?: boolean, sourceWindow?: string | null }} [opts] @returns {MindEpisode[]} */
  function pendingRows({ open = false, sourceWindow } = {}) {
    return store.prep(`SELECT * FROM episodes WHERE kind = 'pending' AND status = 'live'${open ? " AND json_extract(json, '$.followup.done') IS NULL" : ''} AND (? IS NULL OR window = ?) ORDER BY at DESC LIMIT 200`).all(sourceWindow ?? null, sourceWindow ?? null)
      .map((r) => /** @type {MindEpisode} */ ({ ...r, data: JSON.parse(String(r.json || '{}')) }))
  }
  /** @param {number} care */
  const followupMaxAsks = (care) => Math.max(1, Math.round((Number(S('followupMaxAsks')) || 3) * (0.4 + 0.6 * care)))
  /** @param {{ people?: string[], audienceWindow?: string | null, cue?: string, contextCue?: string, limit?: number }} [opts] */
  function dueFollowups({ people = [], audienceWindow, cue = '', contextCue = '', limit = 2 } = {}) {
    if (S('followup') === false || !people.length) return []
    const related = new Set([...keywordHits(cue, audienceWindow).keys(), ...keywordHits(contextCue, audienceWindow).keys()])
    if (!related.size) return []
    const at = now()
    /** @type {Array<{ e: MindEpisode, care: number }>} */
    const out = []
    for (const e of pendingRows({ open: true })) {
      const f = e.data.followup
      if (!f || f.done || !e.data.about || !people.includes(e.data.about) || !related.has(e.id) || !visibleIn(e, audienceWindow)) continue
      const care = Math.max(0, Math.min(1, Number(deps.care?.(e.data.about) ?? 0.5)))
      if (care < 0.3) continue // 不熟、她又不特别心疼人的：不追问
      if (Number(f.asks || 0) >= followupMaxAsks(care) || Number(f.nextAt || 0) > at) continue
      out.push({ e, care })
      if (out.length >= limit) break
    }
    return out
  }

  /**
   * 到期且满足三层隐私作用域隔离与 24 小时问后冷却的生活线索（无需对方先提关键词即可自然关心）。
   * @param {{ people?: string[], window?: string, limit?: number }} [opts]
   * @returns {MindLifeThread[]}
   */
  function dueThreads({ people = [], window = '', limit = 2 } = {}) {
    if (S('followup') === false || S('proactiveFollowup') === false || !deps.threads || !people.length) return []
    const win = String(window || '').trim()
    if (!win) return []
    const where = place(win)
    if (where.kind !== 'private' && where.kind !== 'group') return []
    const isOwnerHere = where.kind === 'private' && Boolean(deps.isOwnerWindow?.(win))
    const peer = where.kind === 'private' ? canonId(peerOf(win)) : ''
    const peopleList = [...new Set(people.map(canonId).filter(Boolean))]
    const peopleSet = new Set(peopleList)
    if (!peopleSet.size) return []
    const at = now()
    // 群聊按当前窗口精准查、私聊按在场人逐个查，避免其他用户/群的大量到期线索挤占配额
    /** @type {MindLifeThread[]} */
    const rows = where.kind === 'group'
      ? deps.threads.due({ now: at, window: win, limit: 30 })
      : peopleList.flatMap((pid) => deps.threads?.due({ now: at, personId: pid, limit: 30 }) || [])
    rows.sort((a, b) => (a.nextCheckAt ?? Infinity) - (b.nextCheckAt ?? Infinity) || b.updatedAt - a.updatedAt)
    /** @type {Set<string>} */
    const seenIds = new Set()
    /** @type {MindLifeThread[]} */
    const out = []
    for (const th of rows) {
      if (seenIds.has(th.id)) continue
      seenIds.add(th.id)
      const pid = canonId(th.personId)
      if (!pid || !peopleSet.has(pid)) continue
      if (deps.person?.(pid)?.noMemory) continue
      if (th.lastAskedAt != null && at - th.lastAskedAt < DAY) continue
      const thScope = String(th.scope || '').trim()
      const thWin = String(th.window || '').trim()
      const thWinKind = thWin ? place(thWin).kind : 'other'
      const isOwnerPrivateThread = thScope === 'owner_private'
        || Boolean(thWin && deps.isOwnerWindow?.(thWin))
        || (Boolean(deps.isOwner?.(pid)) && (thScope === 'private' || thScope === 'person_private'))
      const isGroupThread = thScope === 'group' || thWinKind === 'group'

      if (isOwnerPrivateThread) {
        // 层 1：管理员私聊线索仅在管理员私聊窗口出现
        if (!isOwnerHere) continue
      } else if (isGroupThread) {
        // 群内线索严格只在本群出现，不串群、不混入任何私聊
        if (where.kind !== 'group' || thWin !== win) continue
      } else if (where.kind === 'private') {
        // 好友私聊线索仅在对应本人私聊出现
        if (isOwnerHere) {
          if (!deps.isOwner?.(pid)) continue
        } else {
          if (!peer || pid !== peer) continue
          if (thWinKind === 'private' && canonId(peerOf(thWin)) !== peer) continue
        }
      } else {
        // 群聊下禁止任何私聊/未知作用域线索进入（仅显式 public 且不带他窗才允许）
        if (thScope !== 'public' || thWinKind === 'private') continue
      }
      out.push(th)
      if (out.length >= limit) break
    }
    return out
  }

  /** 这件事她提过一次了：往后推（越在乎隔得越短）。 @param {MindEpisode} e @param {number} care */
  function markAsked(e, care) {
    const at = now()
    const asks = (e.data.followup?.asks || 0) + 1
    const gap = (Number(S('followupGapDays')) || 2) * (1.5 - care) * DAY
    e.data.followup = { ...e.data.followup, asks, nextAt: at + gap, lastAt: at }
    if (asks >= followupMaxAsks(care)) Object.assign(e.data.followup, { done: at, why: 'asked-limit' })
    save(e)
  }
  /** 有结果了 / 对方说别问了 / 管理员在面板里取消：放下。 @param {string} id @param {string} [why] */
  function closeFollowup(id, why = 'done') {
    const e = row(id)
    if (!e || e.data.kind !== 'pending') return false
    e.data.followup = { ...(typeof e.data.followup === 'object' && e.data.followup ? e.data.followup : null), done: now(), why }
    save(e)
    return true
  }
  /** 还惦记着的（面板用）：某个人的，或者全部。 @param {{ person?: string, all?: boolean, audienceWindow?: string | null, sourceWindow?: string | null }} [opts] */
  function followups({ person: pid = '', all = false, audienceWindow, sourceWindow } = {}) {
    return pendingRows({ open: !all, sourceWindow })
      .filter((e) => (all || !e.data.followup?.done) && (!pid || e.data.about === pid) && visibleIn(e, audienceWindow))
      .map((e) => ({ id: e.id, at: e.at, gist: e.gist, about: e.data.about, due: e.data.due || null, asks: e.data.followup?.asks || 0, nextAt: e.data.followup?.nextAt || 0, done: e.data.followup?.done || 0 }))
  }

  // ---------- 工作记忆 ----------
  /** 到期或快到期的要做的事（前瞻记忆）。 @param {{ window?: string, audienceWindow?: string | null, sourceWindow?: string | null, within?: number }} [opts] */
  function dueIntentions({ window = '', audienceWindow, sourceWindow, within = 2 * 3600000 } = {}) {
    const at = now()
    return store.prep("SELECT * FROM episodes WHERE kind = 'intention' AND status = 'live' AND json_extract(json, '$.done') IS NULL AND (? IS NULL OR window = ?) ORDER BY at DESC LIMIT 50").all(sourceWindow ?? null, sourceWindow ?? null)
      .map((r) => /** @type {MindEpisode} */ ({ ...r, data: JSON.parse(String(r.json || '{}')) }))
      // 到期或快到期的；过期三天还没做的慢慢就不惦记了（还在记忆里，只是不再每轮提醒）。
      // 没说时间的：答应后（或上次想起后）一周内每轮记着，之后就不再时时挂在心上，聊到了还想得起来
      .filter((e) => !e.data.done && (e.data.due ? e.data.due <= at + within && e.data.due >= at - 3 * DAY : at - Math.max(e.at || 0, e.last_recall || 0) < 7 * DAY) && (!window || !e.window || e.window === window || e.data.due))
      .filter((e) => visibleIn(e, audienceWindow))
      .slice(0, 5)
  }
  /** @param {string} id */
  function completeIntention(id) {
    const e = row(id)
    if (!e || e.data.kind !== 'intention') return false
    e.data.done = now()
    save(e)
    return true
  }


  return { pendingRows, dueFollowups, dueThreads, markAsked, closeFollowup, followups, dueIntentions, completeIntention }
}
