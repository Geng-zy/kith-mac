// 睡觉时做梦：把最近的经历、旧记忆和心事打散了拼一段；情绪强的、被叫醒的更容易记得。
// 梦不会被当成真发生过的事（sleep.js 的 NOT_EVIDENCE 里有 'dream'）。
// 从 memory/sleep.js 抽出来：梦是整理流程最后一步，只读经历、只写一条 dream，与其它步骤互不依赖。

import { placeOf } from '../place.js'

const DAY = 86400000
/** @param {unknown} x */
const clamp01 = (x) => Math.min(1, Math.max(0, Number(x) || 0))
/** @param {unknown} x @param {number} n */
const clip = (x, n) => [...String(x || '').toWellFormed()].slice(0, n).join('')

/**
 * @typedef {{ id: string, gist: string } & Record<string, unknown>} DreamEpisodeRow
 * @typedef {import('../../../types/kith-mind.d.ts').MindEpisode} MindEpisode
 * @param {{
 *   store: import('../../../types/kith-mind.d.ts').MindStoreHandle,
 *   mem: {
 *     dueIntentions: (opts: { within: number }) => DreamEpisodeRow[],
 *     ask: (scene: string, system: string, text: string, maxTokens: number) => Promise<string>,
 *     insert: (o: import('../../../types/kith-mind.d.ts').MindInsertInput) => unknown,
 *     row?: (id: unknown) => MindEpisode | null,
 *     visibleForAudience?: (e: MindEpisode | null | undefined, audienceWindow?: string | null) => boolean,
 *   },
 *   now: () => number,
 *   random: () => number,
 *   log?: unknown,
 *   name: () => string,
 *   parseJson?: unknown,
 *   setting: (k: string) => unknown,
 *   sourceUnchanged: (e: DreamEpisodeRow) => boolean,
 *   journal?: ReturnType<typeof import('../store-v5.js').createV5Stores>['journal'],
 *   isOwnerWindow?: (w: string) => boolean,
 *   isPrivateHistoryWindow?: (w: string) => boolean,
 *   place?: (w: string) => import('../../../types/kith-mind.d.ts').MindPlace,
 * }} deps
 */
export function createDream({ store, mem, now, random, log: _log, name, parseJson: _parseJson, setting, sourceUnchanged, journal, isOwnerWindow = () => false, isPrivateHistoryWindow = () => false, place = placeOf }) {
  /** @param {string} k */
  const S = (k) => setting('memory.' + k)
  const DREAM_SYSTEM = () => `你是${name()}的梦。把下面这些最近的经历、旧记忆和心事打散了拼在一起，写一段梦（第一人称，一两百字，像真的梦那样跳跃、不讲逻辑）。
最后单独一行写：情绪强度=0到1之间的数。`

  /**
   * 判定梦境所有来源及传递血缘记忆的隐私级别（三层隔离，全程 fail-closed）：
   * - 任一来源或传递来源缺失、不可追溯（无 from 的旧梦/自发 belief）、跨人私聊、非管理员秘密或受限受众 → private；
   * - 否则若涉及管理员私聊 / privateOnly / 管理员秘密 / 管理员分享摘要 → shareable + meta.ownerOnly=true；
   * - 其余全部来源均公开安全 → shareable（无 ownerOnly）。
   * @param {DreamEpisodeRow[]} sources
   * @returns {{ visibility: 'shareable' | 'private', ownerOnly: boolean }}
   */
  function classifyDreamSources(sources) {
    if (!sources.length) return { visibility: 'shareable', ownerOnly: false }
    if (typeof mem.row !== 'function' || typeof mem.visibleForAudience !== 'function') {
      return { visibility: 'private', ownerOnly: false }
    }

    /** @type {Set<string>} */
    const visited = new Set()
    const queue = sources.map((s) => String(s?.id || '')).filter(Boolean)
    let hasOwnerPrivate = false
    while (queue.length) {
      const curId = queue.shift()
      if (!curId || visited.has(curId)) continue
      visited.add(curId)
      const e = mem.row(curId)
      if (!e) return { visibility: 'private', ownerOnly: false }
      if (e.data?.shareRevoked || e.data?.needsRecompute) return { visibility: 'private', ownerOnly: false }
      if ((e.data?.kind === 'dream' && !Array.isArray(e.data?.from)) || (!e.window && e.data?.kind === 'belief' && e.data?.speaker === 'self')) {
        return { visibility: 'private', ownerOnly: false }
      }
      const win = String(e.window || '').trim()
      const winKind = win ? place(win).kind : 'other'
      const isOwnerWin = Boolean(win && isOwnerWindow(win))
      const isPrivHist = Boolean(win && isPrivateHistoryWindow(win))
      if ((win && winKind === 'private' && !isOwnerWin) || (isPrivHist && !isOwnerWin)) {
        return { visibility: 'private', ownerOnly: false }
      }
      if (e.data?.secret === true && !isOwnerWin) return { visibility: 'private', ownerOnly: false }
      if (e.data?.audienceOnly && !isOwnerWin) return { visibility: 'private', ownerOnly: false }
      const isOwnerRestricted = Boolean(
        isOwnerWin
        || e.data?.privateOnly
        || e.data?.secret === true
        || e.data?.kind === 'shared-note'
        || e.data?.kind === 'public-note',
      )
      if (isOwnerRestricted) hasOwnerPrivate = true
      else if (!mem.visibleForAudience(e, '')) return { visibility: 'private', ownerOnly: false }

      const refs = [
        ...(Array.isArray(e.data?.audienceShares) ? e.data.audienceShares.map(String) : []),
        ...(Array.isArray(e.data?.derivedFrom) ? e.data.derivedFrom.map(String) : []),
        ...(Array.isArray(e.data?.from) ? e.data.from.map(String) : []),
        ...(Array.isArray(e.data?.promptSources) ? e.data.promptSources.map(String) : []),
        e.data?.publicSource ? String(e.data.publicSource) : '',
        e.data?.outdated?.by ? String(e.data.outdated.by) : '',
        e.data?.rewrittenWith ? String(e.data.rewrittenWith) : '',
      ].filter(Boolean)
      for (const ref of refs) queue.push(ref)
    }
    return { visibility: 'shareable', ownerOnly: hasOwnerPrivate }
  }

  /** 做梦。大部分醒来就忘；情绪强的、被叫醒的更容易记得。梦不会被当成真发生过的事。 @param {{ wokenUp?: boolean }} [opts] */
  async function dream({ wokenUp = false } = {}) {
    const recent = /** @type {DreamEpisodeRow[]} */ (store.prep("SELECT * FROM episodes WHERE status = 'live' AND at >= ? AND coalesce(kind, '') != 'dream' ORDER BY random() LIMIT 5").all(now() - 2 * DAY))
    const old = /** @type {DreamEpisodeRow[]} */ (store.prep("SELECT * FROM episodes WHERE status IN ('live', 'archived') AND at < ? ORDER BY random() LIMIT 2").all(now() - 7 * DAY))
    const worries = mem.dueIntentions({ within: 3 * DAY })
    if (!recent.length && !old.length) return null
    const out = await mem.ask('dream', DREAM_SYSTEM(), [...recent.map((x) => '最近：' + x.gist), ...old.map((x) => '以前：' + x.gist), ...worries.map((x) => '心事：' + x.gist)].join('\n'), 600)
    const sources = [...recent, ...old, ...worries]
    if (!sources.every(sourceUnchanged)) return null
    const m = out.match(/情绪强度\s*[=＝:：]\s*([01](?:\.\d+)?)/)
    const intensity = m ? clamp01(m[1]) : 0.3
    const text = out.replace(/\n?.*情绪强度.*$/m, '').trim()
    if (!text) return null
    const chance = Math.min(1, Number(S('dreamRecall')) * (0.5 + intensity * 1.5) * (wokenUp ? 2.5 : 1))
    const remembered = random() < chance
    const log2 = store.get('dreams.log', /** @type {Array<Record<string, unknown>>} */ ([]))
    log2.unshift({ at: now(), text, intensity, remembered })
    store.set('dreams.log', log2.slice(0, 30))
    /** @type {unknown} */
    let id = null
    if (remembered) {
      id = mem.insert({ at: now(), window: '', gist: text.slice(0, 300), kind: 'dream', importance: 0.3, emotion: { name: '梦里的感觉', intensity, valence: 0 }, speaker: 'self', attention: 0.7, extra: { from: sources.map((e) => e.id) } })
      if (journal) {
        const cls = classifyDreamSources(sources)
        journal.add({
          kind: 'dream',
          text: clip(text, 200),
          visibility: cls.visibility,
          sourceRef: id ? String(id) : null,
          meta: cls.ownerOnly ? { ownerOnly: true, intensity } : { intensity },
          at: now(),
        })
      }
    }
    store.set('dreams.last', { at: now(), text, intensity, remembered })
    return { text, intensity, remembered, id }
  }


  return { dream }
}
