// 记忆：记住、忘记、想起、被改写、睡觉整理和做梦、删除重算。
// 规矩同心智核心：不引用 Kith；模型（think）、向量（embed）、心情和精力（state）都由外面注入。
// 设计见设计文档「记忆」一章。

import { createHash, randomUUID } from 'node:crypto'
import { retention, initialStability, levelOf } from './curve.js'
import { createVectorState, createVectorIndex } from './vectors.js'
import { createEmbeddingOps } from './embedding-ops.js'
import { estimateTokens } from '../budget.js'
import { zonedToEpoch, shortTime, dayKey, localParts, parseBirthday } from '../clock.js'
import { placeOf, shortId } from '../place.js'
import { keywords } from './words.js'
import { createKeywordHits } from './keywords.js'
import { createRecall } from './recall.js'
import { createVisibility } from './visibility.js'
import { createRender } from './render.js'
import { createStrengthen } from './strengthen.js'
import { createFollowups } from './followups.js'
import { createEncodePending } from './encode-pending.js'
import { createEncodingState } from './encoding-state.js'
import { createEncodeBatch } from './encode-batch.js'
import { createSharing } from './sharing.js'
import { createDeletion } from './deletion.js'
import { createSpecial } from './special.js'
import { createWorking } from './working.js'
import { createPanel } from './panel.js'
import { createPrivacyText } from './privacy-text.js'

import { anchorDates, relativeDayWords, pendingLabel, parseStrictMemoryJson, sanitizeMemoryGist, KINDS } from './text.js'
export { parseJson, parseStrictMemoryJson, sanitizeMemoryGist, KINDS } from './text.js'
const DAY = 86400000
/** @param {unknown} s */
const hash = (s) => createHash('sha1').update(String(s)).digest('hex').slice(0, 16)
/** @param {unknown} x */
const clamp01 = (x) => Math.min(1, Math.max(0, Number(x) || 0))

/**
 * @typedef {import('../../../types/kith-mind.d.ts').MindEpisode} MindEpisode
 * @param {{
 *   store: import('../../../types/kith-mind.d.ts').MindStoreHandle,
 *   now: () => number,
 *   setting: (key: string) => unknown,
 *   identity: () => { name: string },
 *   person: (id: unknown) => { name?: string, noMemory?: boolean } | null | undefined,
 *   nameOf?: (id: unknown) => string,
 *   place?: (w: string | null | undefined) => import('../../../types/kith-mind.d.ts').MindPlace,
 *   isOwner?: (id: unknown) => boolean,
 *   isOwnerWindow?: (w: unknown) => boolean,
 *   canon?: (id: unknown) => string,
 *   threads?: ReturnType<typeof import('../store-v5.js').createV5Stores>['threads'],
 *   visual?: ReturnType<typeof import('../store-v5.js').createV5Stores>['visual'],
 *   isPrivateHistoryWindow: (w: unknown) => boolean,
 *   care?: (about: unknown) => number,
 *   firstMet?: () => Array<{ id: string, firstSeen?: number, owner?: boolean }>,
 *   onDeleted?: (e: MindEpisode) => void,
 *   onRecalled?: (items: Array<Record<string, unknown>>, opts: { window?: string }) => void,
 *   recordDeletion: (id: string, kind: string) => void,
 *   recordPrivacy?: (id: string, enabled: boolean) => void,
 *   recordShareRevoked?: (id: string) => void,
 *   budget: { reserve: (scene: string, est: number) => ((used?: number) => void) | null },
 *   tz: () => string,
 *   log?: import('../../../types/kith-mind.d.ts').MindLog,
 *   random?: () => number,
 * }} deps
 */
export function createMemory(deps) {
  const { store, now, setting } = deps
  const log = deps.log || { debug() {}, info() {}, warn() {}, error() {} }
  const random = deps.random || Math.random
  const place = deps.place || placeOf
  /** @param {unknown} pid */
  const nameOf = (pid) => deps.nameOf?.(pid) || deps.person?.(pid)?.name || shortId(pid)
  const vectors = createVectorIndex(store)
  // 外面接进来的能力：想（模型）、算向量、此刻的心情和精力
  /** @type {((req: { scene: string, system: string, text: string, maxTokens: number }) => Promise<string | { text?: string, tokens?: number }>) | null} */
  let think = null
  /** @type {((texts: string[], opts?: { query?: boolean }) => Promise<number[][] | null>) | null} */
  let embed = null
  /** @type {(() => string | null) | null} */
  let embeddingIdentity = null
  /** @type {(() => boolean) | null} */
  let embeddingReady = null
  /** @type {((query: string, docs: string[], opts?: { timeoutMs?: number }) => Promise<number[]>) | null} */
  let rerank = null
  let state = () => ({ valence: 0, energy: 1 })
  // 记经历时顺带问的（人格的状态记录、对人的看法）和收到结果后交给谁：由心智入口接上，记忆本身不认识它们
  /** @type {(w: string) => string} */
  let encodeExtra = () => ''
  /** @type {((o: { window: string, rows: Array<{ id: number, at: number, who: string, dir: string, text: string }>, parsed: Record<string, unknown>, evidence: Array<Record<string, unknown>> }) => void) | null} */
  let onEncoded = null
  /** @param {{ think?: typeof think, embed?: typeof embed, embeddingIdentity?: typeof embeddingIdentity, embeddingReady?: typeof embeddingReady, rerank?: typeof rerank, state?: typeof state, encodeExtra?: typeof encodeExtra, onEncoded?: typeof onEncoded }} [o] */
  function connect(o = {}) {
    if (o.think !== undefined) think = o.think
    if (o.embed !== undefined) embed = o.embed
    if (o.embeddingIdentity !== undefined) embeddingIdentity = o.embeddingIdentity
    if (o.embeddingReady !== undefined) embeddingReady = o.embeddingReady
    if (o.rerank !== undefined) rerank = o.rerank
    if (o.state !== undefined) state = o.state
    if (o.encodeExtra !== undefined) encodeExtra = o.encodeExtra
    if (o.onEncoded !== undefined) onEncoded = o.onEncoded
  }

  /** @param {string} k */
  const S = (k) => setting('memory.' + k)
  const levels = () => ({ clear: Number(S('levelClear')), vague: Number(S('levelVague')), tip: Number(S('levelTip')), strongCue: Number(S('strongCue')) })
  const embedModel = () => String(embeddingIdentity?.() ?? S('embedModel') ?? '')

  /** @param {Record<string, unknown>} r @returns {MindEpisode} */
  function hydrateRow(r) {
    const cleanGist = sanitizeMemoryGist(r.gist)
    let data = {}
    try { data = JSON.parse(String(r.json || '{}')) } catch {}
    return /** @type {MindEpisode} */ ({ ...r, gist: cleanGist || String(r.gist || ''), data })
  }

  /** @param {unknown} id @returns {MindEpisode | null} */
  function row(id) {
    const r = store.prep('SELECT * FROM episodes WHERE id = ?').get(String(id))
    return r ? hydrateRow(r) : null
  }
  /** 批量按 id 取回记忆（单条 json_each 预编译语句复用，消除 N+1 查询与语句缓存膨胀）。 @param {unknown[]} ids @returns {Map<string, MindEpisode>} */
  function rows(ids) {
    const unique = [...new Set((ids || []).map((x) => String(x || '')).filter(Boolean))]
    /** @type {Map<string, MindEpisode>} */
    const out = new Map()
    if (!unique.length) return out
    const q = store.prep('SELECT * FROM episodes WHERE id IN (SELECT value FROM json_each(?))')
    for (let i = 0; i < unique.length; i += 500) {
      const chunk = unique.slice(i, i + 500)
      for (const r of q.all(JSON.stringify(chunk))) {
        const e = hydrateRow(r)
        out.set(e.id, e)
      }
    }
    return out
  }
  const privacyText = createPrivacyText({
    store, deps, place, getOwnerPrivate: () => ownerPrivate, getTouchAudience: () => touchAudience,
  })
  const { publicQuote, notePrivacyContext } = privacyText
  const visibility = createVisibility({
    store, deps, place, row, S, publicSourceLines: privacyText.publicSourceLines,
    hasPrivateCue: privacyText.hasPrivateCue,
    privateContext: privacyText.privateContext,
    compact: privacyText.compact,
    getJointExperience: () => privacyText.jointExperience,
    anchorDates, relativeDayWords,
  })
  const { ownerPrivate, shareSourceAllowed, hasSecretScope, audienceRevision, touchAudience, visibleIn, visibleForRecall, visibleForAudience, sourceVisible, originalLines: _originalLines, visibleOriginalLines, sourceDay, memorySummary, protectedText, sharedText, sharesIn, restrictedShareText } = visibility

  /** @param {MindEpisode} e */
  function save(e) {
    let oldGist = ''
    try { oldGist = String(store.prep('SELECT gist FROM episodes WHERE id = ?').get(String(e.id))?.gist || '') } catch {}
    store.prep('UPDATE episodes SET gist = ?, detail = ?, strength = ?, stability = ?, last_recall = ?, status = ?, json = ? WHERE id = ?')
      .run(e.gist, e.detail ?? null, e.strength, e.stability, e.last_recall ?? null, e.status, JSON.stringify(e.data || {}), e.id)
    // 文字改了，旧语义向量必须失效；下一轮按新文字重算。
    if (oldGist !== String(e.gist || '') && oldGist) {
      try { vectors.remove(e.id); queueJob('embed', e.id) } catch (error) { log.debug('记忆改写后向量失效失败：', error instanceof Error ? error.message : String(error)) }
    }
  }
  /** 此刻记得多少：从最后一次想起（没有就从发生时）算起。 @param {MindEpisode} e @param {number} [at] */
  function rOf(e, at = now()) {
    return retention(e.stability, at - (e.last_recall || e.at || at), S('forgetting'))
  }

  // ---------- 模型调用（带预算） ----------
  // ---------- 模型与向量调用（实现在 embedding-ops.js） ----------
  // 惰性创建：think/embed 由 connect() 事后接上，canEmbed 稍后才定义，
  // 构造期就建会拿到空值或撞 TDZ。
  /** @type {ReturnType<typeof createEmbeddingOps> | null} */
  let embeddingOps = null
  const opsOf = () => (embeddingOps ||= createEmbeddingOps({
    getThink: () => think, getEmbed: () => embed, getEmbedModel: embedModel, canEmbed,
    budget: deps.budget, vectors, row, log, estimateTokens, queueJob: (k, r, d) => queueJob(k, r, d), hash,
  }))
  /** @param {string} scene @param {string} system @param {string} text @param {number} [maxTokens] */
  const ask = (scene, system, text, maxTokens) => opsOf().ask(scene, system, text, maxTokens)
  /** @param {string[]} ids */
  const embedEpisodes = (ids) => opsOf().embedEpisodes(ids)
  /** @param {string} text @param {number} [timeoutMs] */
  const embedText = (text, timeoutMs) => opsOf().embedText(text, timeoutMs)

  // ---------- 后台任务 ----------
  /** @param {string} kind @param {unknown} ref @param {Record<string, unknown>} [data] */
  function queueJob(kind, ref, data = {}) {
    store.prep('INSERT OR IGNORE INTO jobs (kind, at, ref, json) VALUES (?, ?, ?, ?)').run(kind, now(), ref ? String(ref) : null, JSON.stringify(data))
  }
  /** @param {string} kind @param {number} [limit] */
  function takeJobs(kind, limit = 50) {
    return store.prep('SELECT id, ref, json FROM jobs WHERE kind = ? ORDER BY id LIMIT ?').all(kind, limit).map((j) => ({ id: Number(j.id), ref: j.ref ? String(j.ref) : undefined, data: /** @type {Record<string, unknown>} */ (JSON.parse(String(j.json || '{}'))) }))
  }
  /** @param {number} id */
  function doneJob(id) {
    store.prep('DELETE FROM jobs WHERE id = ?').run(id)
  }

  // ---------- 新增一段经历 ----------
  /** @param {import('../../../types/kith-mind.d.ts').MindInsertInput} o */
  function insert({ id, at, window, gist, detail, kind, importance = 0.5, emotion = null, about = '', speaker = '', who = [], sources = [], due = null, attention = 1, extra = {} }) {
    const st = state() || {}
    const stability = initialStability({
      base: Number(S('baseStability')),
      intensity: emotion?.intensity || 0,
      importance,
      attention,
      energy: st.energy ?? 1,
      emotionBoost: Number(S('emotionBoost')),
    })
    const data = { kind, importance: clamp01(importance), emotion, about, speaker, who, sources, ...(due ? { due } : {}), moodAtEncoding: st.valence ?? 0, hits: 0, ...extra }
    const eid = id || 'm:' + hash([at, window, gist, random()].join('|'))
    const cleanGist = sanitizeMemoryGist(gist) || String(gist || '').trim()
    store.prep('INSERT OR IGNORE INTO episodes (id, at, window, gist, detail, strength, stability, last_recall, status, json) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)')
      .run(eid, at, window || null, cleanGist, detail ? String(detail) : null, clamp01(importance), stability, 'live', JSON.stringify(data))
    // 不管从哪来的（聊天、整理出来的、梦、模块交来的）都要有向量，才能按意思想起来；算过的会自动跳过
    queueJob('embed', eid)
    return eid
  }

  // ---------- 记住：一段聊天结束后记下来 ----------
  const { cursorOf, pendingThrough, encodeThrough, pendingWindows } = createEncodingState({ store, encodeWindow })

  // 只有清楚属于日常公共话题、能逐字对回来源的片段，才可以从管理员私聊另存一份可分享摘要。
  /** @param {string} name */
  const ENCODE_SYSTEM = (name) => `你是${name || '她'}自己的记忆。下面是${name || '她'}刚经历的一段聊天（“你”就是${name || '她'}）。把值得记住的事记下来，像人一样只记要紧的，闲聊里没意思的不记。

规矩：
- 别人说的关于他自己的事，才算 fact（about 和 speaker 是同一个人）；A 说 B 的事，记成 hearsay。
- 你自己的猜测、看法记成 belief，gist 用“我觉得……”开头，不要当成事实。
- 你答应要做、或者打算做的事记成 intention，能看出时间就填 due（格式 YYYY-MM-DD HH:mm，按聊天里的时间），看不出就填 null。
- 别人亲口说到他自己一件还没结果、他在意的事（面试、考试、体检、等录取或通知、比赛、看病、搬家……）记成 pending，about 和 speaker 都是他，due 填结果大概出来的时间（看不出就填 null）。区分担心、打算、已经提交和已有结果，对方问「能退吗」只说明在问可不可以，不能记成已经申请或有一笔退款在处理。
- 别人说到的生日、纪念日这类每年都会再来的日子，记成 date：yearly 填 MM-DD，about 是谁的（你自己的填 self），gist 写清是什么日子。
- 其他经历记成 event。
- 只记聊天里真有的内容，不要补充、不要编。
- gist 一句话大意；detail 补充细节（谁、说了什么、怎么回事），可以空。
- 摘要里的今天、昨天、明天等按对应原话的日期换成 YYYY-MM-DD。日期无法核对时省略，别把说话日期直接当事件日期。引用原话则保留原措辞。
- importance 0~1：对你来说多重要（和你在乎的人和事越相关越高）。
- emotion：以对话为依据，记录你当时的感受。name 用一个词，intensity 0~1，valence -1~1（负面到正面）。区分带着期待的紧张和因担忧而焦虑；仅凭话题看不出感受就填 null。
- who：涉及的人的 id 列表（行首方括号里的 id）。about：这件事主要关于谁（id），speaker：这件事是谁说的（id，你自己是 self）。
- sources：依据的行号。
- secret：只有在管理员私聊整理私人经历、私密关系、身份信息、承诺或被要求保密的事时才填 true。
- publicQuote（可选）：管理员私聊里明确无隐私的天气、公开影视、音乐、游戏、开源技术或日常饮食，可以从管理员原话中选一段独立的连续原文。连同它前后的消息判断用途。代称、暗语、相约、只点到为止的话，以及前后要求只留在这里的原话，就算字面是天气或电影也不分享。不能含姓名、身份、地点、行程、私下关系或承诺。只有清楚属于日常话题时才填，不确定就留空。

只输出 JSON：{"episodes":[{"type":"event|fact|hearsay|belief|intention|pending|date","gist":"","detail":"","importance":0.5,"emotion":{"name":"","intensity":0.5,"valence":0},"who":[],"about":"","speaker":"","due":null,"yearly":null,"sources":[1],"secret":false,"publicQuote":""}]}；没有值得记的就输出 {"episodes":[]}。`

  /**
   * 把一个窗口里还没记的消息记成经历。
   * force=false 时只在窗口停了 encodeIdleMinutes 以后才记（一段聊天结束了才记）。
   * @param {string} window
   * @param {Parameters<typeof encodeBatch>[1]} [options]
   */
  /** @type {Map<string, Promise<Awaited<ReturnType<typeof encodeBatch>>>>} */
  const encoding = new Map()
  /** @param {string} window @param {Parameters<typeof encodeBatch>[1]} [options] */
  function encodeWindow(window, options) {
    const previous = encoding.get(window)
    const run = previous
      ? previous.catch(() => {}).then(() => encodeBatch(window, options))
      : encodeBatch(window, options)
    const active = run.finally(() => { if (encoding.get(window) === active) encoding.delete(window) })
    encoding.set(window, active)
    return active
  }

  const encodeBatch = createEncodeBatch({
    store, now, S, deps, log, cursorOf, sourceDay, publicQuote, insert, ask, parseJson: parseStrictMemoryJson,
    anchorDates, parseBirthday, zonedToEpoch, dayKey, shortTime, clamp01, embedEpisodes,
    encodeSystem: ENCODE_SYSTEM, getEncodeExtra: () => encodeExtra, getOnEncoded: () => onEncoded,
  })

  const encodePending = createEncodePending({ store, now, deps, log, dayKey, encodeWindow, pendingWindows, cursorOf })

  // ---------- 关键词 ----------
  const keywordHits = createKeywordHits({ store, visibleIn, visibleForRecall, visibleForAudience, row, rows })

  const render = createRender({ memorySummary, pendingLabel, KINDS })
  const recall = createRecall({ store, now, S, getState: () => state(), embedText, vectors, embedModel, keywordHits, row, rows, visibleIn, visibleForRecall, visibleForAudience, rOf, levelOf, levels, getRerank: () => rerank, log, deps, render, hasSecretScope })

  /** 想起来的被加强；隔得越久想起，加得越多。按设置的概率排进睡觉时的改写。 */
  const strengthen = createStrengthen({ store, now, S, row, rOf, save, queueJob, state, random })

  // ---------- 惦记别人的事 ----------
  /**
   * 到时候该问一问的事：这几个人的、没放下的、还没问够的、到了该问的时间的。
   * deps.care(人) 0～1：她有多在乎这个人（心疼人的程度 + 亲近），决定问不问、问几次、隔多久。
   */
  const followupsKit = createFollowups({ store, now, S, DAY, save, row, keywordHits, visibleIn, visibleForRecall, place, deps })
  const { pendingRows: _pendingRows, dueFollowups, dueThreads, markAsked, closeFollowup, followups, dueIntentions, completeIntention } = followupsKit

  const special = createSpecial({ store, now, deps, DAY, visibleIn, visibleForRecall, localParts, nameOf, row, save })
  const { specialDays, dueNow, pendingReminders, setReminderDelivery } = special
  const working = createWorking({
    store, now, S, deps, recall, row, visibleIn, visibleForRecall, save, keywords, markAsked, strengthen,
    dueIntentions, dueFollowups, dueThreads, memorySummary, specialDays, visibleOriginalLines,
    embedText, vectors, embedModel, sharesIn, insert, queueJob, hash, nameOf, dayKey, shortTime,
  })
  const { noteSaid, workingMemory, remember } = working


  const deletion = createDeletion({ store, now, S, deps, vectors, row, save, queueJob, touchAudience })
  const { deleteEpisode, deleteEpisodeRaw, applyDeletions, boost, setPrivateOnly } = deletion

  const sharing = createSharing({
    store, now, deps, place, ownerPrivate, shareSourceAllowed, insert, save, touchAudience, randomUUID, keywordHits, row, visibleIn,
  })
  const { shareEpisode, revokeShare, privacyCandidates } = sharing

  /**
   * 群里的话题和她的记忆有多相关（0～1，同步、只查本地全文索引，插话判断用）。
   * 只算她还记得的（没归档的）；三个字以上的词才能查。
   * @param {string} text
   * @param {{ audienceWindow?: string | null }} [opts]
   */
  function topicScore(text, { audienceWindow } = {}) {
    let best = 0
    for (const cov of keywordHits(text, audienceWindow).values()) best = Math.max(best, cov)
    return best
  }

  const panel = createPanel({ store, now, place, rOf, levelOf, levels, shareSourceAllowed, visibleIn, visibleForRecall, render, visibleOriginalLines, row })
  const { list, sourceCounts, related, recallMore, counts } = panel

  const vectorState = createVectorState({ store, getEmbedModel: () => embedModel(), isEmbedConnected: () => Boolean(embed), isEmbeddingReady: () => embeddingReady?.() })
  const { staleVectorIds, vectorProgress, canEmbed } = vectorState

  return {
    connect, encodeWindow, encodeThrough, encodePending, pendingThrough, pendingWindows, recall, recallMore, strengthen, workingMemory, visibleIn, visibleForRecall, visibleForAudience, sourceVisible, protectedText, sharesIn, sharedText, restrictedShareText, privacyCandidates,
    dueIntentions, completeIntention, noteSaid, specialDays, dueNow, pendingReminders, setReminderDelivery, dueFollowups, closeFollowup, followups, remember, topicScore, deleteEpisode, deleteEpisodeRaw, applyDeletions, boost, setPrivateOnly, shareEpisode, revokeShare, audienceRevision, touchAudience, notePrivacyContext, list, sourceCounts, related, counts,
    embedEpisodes, staleVectorIds, vectorProgress, embedModel, canEmbed, canThink: () => Boolean(think), queueJob, takeJobs, doneJob, ask, row, rows, save, rOf, vectors, insert,
  }
}
