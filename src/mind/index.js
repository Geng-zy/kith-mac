// 心智核心入口。
// 规矩：本目录不引用 Kith 的任何代码；外部服务（时间、日志、模型、宿主的会话、聊天平台）都由对接层注入；不认识任何聊天平台。
// 第一阶段（骨架）：数据库、设置、身份（名字、小名、年龄生日、时区、专一）、人格卡版本、
// 感知记录（收到和发出的每条消息）、认识的人、版本管理、删除记录、快照备份。

import { basename, join } from 'node:path'
import { statSync, existsSync, rmSync } from 'node:fs'
import { openRecoverableStore, GENERATED_COLUMNS } from './store.js'
import { resolveSettings, paramOf, clampParam } from './params.js'
import { dayKey, describeCalendarDay, describeNow, validTimeZone } from './clock.js'
import { createBudget } from './budget.js'
import { createMemory } from './memory/index.js'
import { createSleep } from './memory/sleep.js'
import { createBody } from './body/index.js'
import { createEmotion } from './emotion/index.js'
import { createMotivation } from './motivation/index.js'
import { createInner } from './inner/index.js'
import { createPersonality } from './personality/index.js'
import { createSelf } from './self/index.js'
import { createRelations } from './relations/index.js'
import { makePlace, shortId } from './place.js'
import { createConversation } from './conversation.js'

export { PARAMS, GROUPS, paramOf } from './params.js'
export { effortForScene, speechScene } from './conversation.js'
export { wantsMeal, wantsOwnerChat } from './motivation/index.js'
export { createEmbedClient, createRerankClient } from './memory/embed-client.js'
export { parseJson, sanitizeMemoryGist } from './memory/text.js'
export { placeOf, shortId } from './place.js'

/** @type {import('../../types/kith-mind.d.ts').MindLog} */
const noopLog = { debug() {}, info() {}, warn() {}, error() {} }

import { createImport } from './import.js'
import { createForgetting } from './forgetting.js'
import { createIdentityMap } from './identity-map.js'
import { createPeopleGraph } from './people-graph.js'
import { createSettings } from './settings.js'
import { createVersions } from './versions.js'
import { createPeople } from './people.js'
import { createPerception } from './perception.js'
import { createDeletionLog } from './deletion-log.js'
import { createSnapshots } from './snapshots.js'
import { createIdentity } from './identity.js'
import { createPersona } from './persona.js'
import { createStatus } from './status.js'
import { createV5Stores } from './store-v5.js'

/**
 * @typedef {ReturnType<typeof createSettings>} MindSettingsApi
 * @typedef {ReturnType<typeof createIdentity>} MindIdentityApi
 * @typedef {ReturnType<typeof createPersona>} MindPersonaApi
 * @typedef {ReturnType<typeof createPeople>} MindPeopleApi
 * @typedef {ReturnType<typeof createPerception>} MindPerceptionApi
 * @typedef {ReturnType<typeof createImport>} MindImportApi
 * @typedef {ReturnType<typeof createPeopleGraph>} MindPeopleGraphApi
 * @typedef {ReturnType<typeof createDeletionLog>} MindDeletionApi
 * @typedef {ReturnType<typeof createForgetting>} MindForgettingApi
 * @param {import('../../types/kith-mind.d.ts').MindCreateOptions} opts
 */
export function createMind(opts) {
  const log = opts.log || noopLog
  const now = opts.now || (() => Date.now())
  const file = opts.memoryDb ? ':memory:' : join(opts.dir || '', 'mind.sqlite')
  const { store, recovered } = openRecoverableStore(file)
  if (recovered) log.warn('心智数据库已从快照恢复：', recovered.snapshot)
  const deletionLog = opts.memoryDb ? '' : join(opts.dir || '', 'deletions.jsonl')
  const place = makePlace(opts.place)

  // 同平台 id 归一在 identity-map.js
  const identityMap = createIdentityMap({ store, opts })
  const { sameMap, canon, getOwnerId, setOwnerId, privateOwners } = identityMap

  // 设置在 settings.js（惰性：它要在「管理员日常原话」开关变化时通知记忆）
  /** @type {MindSettingsApi | null} */
  let settingsApi = null
  const settingsOf = () => (settingsApi ||= createSettings({
    store, now, resolveSettings, paramOf, clampParam, validTimeZone, getMemory: () => memory,
  }))
  /** @type {MindSettingsApi['savedSettings']} */
  const savedSettings = (...a) => settingsOf().savedSettings(...a)
  /** @type {MindSettingsApi['settings']} */
  const settings = (...a) => settingsOf().settings(...a)
  /** @type {MindSettingsApi['setting']} */
  const setting = (...a) => settingsOf().setting(...a)
  /** @type {MindSettingsApi['updateSettings']} */
  const updateSettings = (...a) => settingsOf().updateSettings(...a)
  /** @type {MindSettingsApi['resetSetting']} */
  const resetSetting = (...a) => settingsOf().resetSetting(...a)
  /** @type {MindSettingsApi['tz']} */
  const tz = (...a) => settingsOf().tz(...a)
  /** 今天哪一天（本地时区）：装配各层时就要用到，所以放在最前面。 */
  const today = () => dayKey(now(), tz())

  // 她是谁在 identity.js（惰性：要读设置与 id 归一表）
  /** @type {MindIdentityApi | null} */
  let identityApi = null
  const identityOf = () => (identityApi ||= createIdentity({
    store, now, settings: (...a) => settings(...a), canon, getOwnerId, setOwnerId, getMemory: () => memory,
  }))
  /** @type {MindIdentityApi['identity']} */
  const identity = (...a) => identityOf().identity(...a)
  /** @type {MindIdentityApi['setOwner']} */
  const setOwner = (...a) => identityOf().setOwner(...a)
  /** @type {MindIdentityApi['isOwner']} */
  const isOwner = (...a) => identityOf().isOwner(...a)
  /** @type {MindIdentityApi['wakeWords']} */
  const wakeWords = (...a) => identityOf().wakeWords(...a)

  // 人格卡与自我在 persona.js（惰性：要用到 id 归一、管理员判断与版本）
  /** @type {MindPersonaApi | null} */
  let personaApi = null
  const personaOf = () => (personaApi ||= createPersona({
    store, opts, now, place, isOwner: (id) => isOwner(id), canon, privateOwners,
    addVersion: (...a) => addVersion(...a), log,
  }))
  /** @type {MindPersonaApi['personaCard']} */
  const personaCard = (...a) => personaOf().personaCard(...a)
  /** @type {MindPersonaApi['publicPersona']} */
  const publicPersona = (...a) => personaOf().publicPersona(...a)
  /** @type {MindPersonaApi['setPersonaCard']} */
  const setPersonaCard = (...a) => personaOf().setPersonaCard(...a)
  /** @type {MindPersonaApi['isOwnerWindow']} */
  const isOwnerWindow = (...a) => personaOf().isOwnerWindow(...a)
  /** @type {MindPersonaApi['isPrivateHistoryWindow']} */
  const isPrivateHistoryWindow = (...a) => personaOf().isPrivateHistoryWindow(...a)

  // 版本历史在 versions.js
  const { addVersion, listVersions, deleteVersion, deleteVersions, getVersion, pinVersion, restorePersona } = createVersions({
    store, now, setting: (...a) => setting(...a), setPersonaCard: (...a) => setPersonaCard(...a), getMemory: () => memory,
  })

  // 认识的人在 people.js（惰性：它要读 id 归一表、管理员身份与记忆）
  /** @type {MindPeopleApi | null} */
  let peopleApi = null
  const peopleOf = () => (peopleApi ||= createPeople({
    store, canon, sameMap, isOwner: (id) => isOwner(id), setOwnerId: (v) => setOwnerId(v),
    memory: { get touchAudience() { return () => memory.touchAudience() } }, log, now,
  }))
  /** @type {MindPeopleApi['person']} */
  const person = (...a) => peopleOf().person(...a)
  /** @type {MindPeopleApi['notePerson']} */
  const notePerson = (...a) => peopleOf().notePerson(...a)
  /** @type {MindPeopleApi['listPeople']} */
  const listPeople = (...a) => peopleOf().listPeople(...a)
  /** @type {MindPeopleApi['savePerson']} */
  const savePerson = (...a) => peopleOf().savePerson(...a)
  /** @type {MindPeopleApi['linkPerson']} */
  const linkPerson = (...a) => peopleOf().linkPerson(...a)
  /** @type {MindPeopleApi['unlinkPerson']} */
  const unlinkPerson = (...a) => peopleOf().unlinkPerson(...a)
  /** @type {MindPeopleApi['idsOf']} */
  const idsOf = (...a) => peopleOf().idsOf(...a)

  // 感知记录在 perception.js（惰性：要用到管理员身份、私密窗口判断与记忆）
  /** @type {MindPerceptionApi | null} */
  let perceptionApi = null
  const perceptionOf = () => (perceptionApi ||= createPerception({
    store, now, canon, notePerson: (...a) => notePerson(...a), isOwner: (id) => isOwner(id),
    isOwnerWindow: (w) => isOwnerWindow(String(w || '')), isPrivateHistoryWindow: (w) => isPrivateHistoryWindow(String(w || '')),
    getOwnerId, getMemory: () => memory, log, place,
  }))
  /** @type {MindPerceptionApi['perceive']} */
  const perceive = (...a) => perceptionOf().perceive(...a)
  /** @type {MindPerceptionApi['noteAddressed']} */
  const noteAddressed = (...a) => perceptionOf().noteAddressed(...a)
  /** @type {MindPerceptionApi['lastOwnerMessageAt']} */
  const lastOwnerMessageAt = (...a) => perceptionOf().lastOwnerMessageAt(...a)
  /** @type {MindPerceptionApi['said']} */
  const said = (...a) => perceptionOf().said(...a)
  /** @type {MindPerceptionApi['history']} */
  const history = (...a) => perceptionOf().history(...a)
  /** @type {MindPerceptionApi['idFor']} */
  const perceptionIdFor = (...a) => perceptionOf().idFor(...a)
  /** @type {MindPerceptionApi['prune']} */
  const prunePerception = (...a) => perceptionOf().prune(...a)

  // 批量导入在 import.js（惰性创建：person/savePerson 在后面才定义）
  /** @type {MindImportApi | null} */
  let importApi = null
  const importOf = () => (importApi ||= createImport({ store, person: (id) => person(id), savePerson: (...a) => savePerson(...a), now, log }))
  /** @type {MindImportApi['importBatch']} */
  const importBatch = (...a) => importOf().importBatch(...a)
  /** @type {MindImportApi['imported']} */
  const imported = (...a) => importOf().imported(...a)
  /** @type {MindImportApi['importDone']} */
  const importDone = (...a) => importOf().importDone(...a)
  /** @type {MindImportApi['vectorOf']} */
  const vectorOf = (...a) => importOf().vectorOf(...a)
  /** @type {MindImportApi['episode']} */
  const episode = (...a) => importOf().episode(...a)

  // 关系星图在 people-graph.js（惰性：relations 后面才装配）
  /** @type {MindPeopleGraphApi | null} */
  let peopleGraphApi = null
  const peopleGraphOf = () => (peopleGraphApi ||= createPeopleGraph({ store, relations }))
  /** @type {MindPeopleGraphApi['peopleGraph']} */
  const peopleGraph = (...a) => peopleGraphOf().peopleGraph(...a)
  /** @type {MindPeopleGraphApi['peopleGraphAsync']} */
  const peopleGraphAsync = (...a) => peopleGraphOf().peopleGraphAsync(...a)

  // 删除记录在 deletion-log.js（惰性：要用到记忆与「忘掉一个人」）
  /** @type {MindDeletionApi | null} */
  let deletionApi = null
  const deletionOf = () => (deletionApi ||= createDeletionLog({
    store, getMemory: () => memory, forgetPerson: (id, o) => forgetPerson(id, o),
    historyOfPerson: (/** @type {string} */ id) => store.prep('SELECT DISTINCT window FROM perception WHERE who = ?').all(id).map((row) => String(row.window || '')),
    place, log, now, deletionLog,
  }))
  /** @type {MindDeletionApi['recordDeletion']} */
  const recordDeletion = (...a) => deletionOf().recordDeletion(...a)
  /** @type {MindDeletionApi['writeDeletion']} */
  const writeDeletion = (...a) => deletionOf().writeDeletion(...a)
  /** @type {MindDeletionApi['applyDeletionLog']} */
  const applyDeletionLog = (...a) => deletionOf().applyDeletionLog(...a)
  /** @type {MindDeletionApi['deletions']} */
  const deletions = (...a) => deletionOf().deletions(...a)

  // 「忘掉一个人」在 forgetting.js（惰性创建：它要碰记忆、情绪、会话、内心，这些都还没装配）
  /** @type {MindForgettingApi | null} */
  let forgettingApi = null
  const forgettingOf = () => (forgettingApi ||= createForgetting({
    store, canon, isOwner, person: (id) => person(id), savePerson: (...a) => savePerson(...a),
    now, log,
    getMemory: () => memory, getEmotion: () => emotion,
    getConversation: () => conversation, getInner: () => inner,
    recordDeletion: (id, kind) => recordDeletion(id, kind), writeDeletion: (id, kind, deleted) => writeDeletion(id, kind, deleted),
    addVersion: (/** @type {string} */ kind, /** @type {Record<string, unknown>} */ data, /** @type {{ by?: string, reason?: string }} */ meta) => addVersion(kind, data, meta), GENERATED_COLUMNS,
  }))
  /** @type {MindForgettingApi['forgetPerson']} */
  const forgetPerson = (...a) => forgettingOf().forgetPerson(...a)
  /** @type {MindForgettingApi['setNoMemory']} */
  const setNoMemory = (...a) => forgettingOf().setNoMemory(...a)
  /** @type {MindForgettingApi['forgottenList']} */
  const forgottenList = (...a) => forgettingOf().forgottenList(...a)
  /** @type {MindForgettingApi['restorePerson']} */
  const restorePerson = (...a) => forgettingOf().restorePerson(...a)

  // 快照与备份在 snapshots.js
  const { snapshot, backupBytes, exportTo } = createSnapshots({ store, opts, now })
  // Schema v5 一等表访问器（生活线索、共同记忆、内心日志、视觉摘要）
  const { threads, lore, journal, visual } = createV5Stores({ store, now, canon })

  // ---------- 记忆 ----------
  const budget = createBudget({ store, today: () => dayKey(now(), tz()), setting })
  // ---------- 人格、自我、关系 ----------
  const self = createSelf({
    store, now, setting, log, identity: () => identity(), personaCard: () => personaCard(), setPersonaCard: (...a) => setPersonaCard(...a), addVersion: (...a) => addVersion(...a), listVersions: (...a) => listVersions(...a), getVersion,
    // 对管理员的称呼：管理员一开始设的叫法；她改了以后关系里「你叫他」也跟着改
    ownerName: () => String(opts.ownerName?.() || ''),
    dayKey: (at) => dayKey(at, tz()),
    onOwnerCall: (call) => { const o = identity().ownerId; if (o) relations.edit(o, { call }) },
  })
  const personality = createPersonality({ store, now, setting, tz, log, isOwner: (id) => isOwner(id), addVersion: (kind, data, meta) => addVersion(kind, data, meta), listVersions: (/** @type {string} */ kind, /** @type {number | undefined} */ limit) => listVersions(kind, limit), getVersion, goals: () => self.goals() })
  const relations = createRelations({ store, now, setting, log, place, canon, lore, identity: () => identity(), isOwner, isOwnerWindow, person: (id) => person(id), savePerson, listPeople: () => listPeople(), trustBase: () => personality.value('trust') })
  // ---------- 身体和情绪 ----------
  const body = createBody({ store, now, setting, tz, log, random: opts.random })
  const emotion = createEmotion({ store, now, setting, log, random: opts.random, identity: () => identity(), isOwner: (id) => isOwner(id), person: (id) => person(id), closeness: (id) => relations.closeness(id), trait: (id) => personality.value(id), body: () => body.state({ persist: false }) })
  /** 此刻的身体和心情（记忆、说话方式都看它）。 */
  function feeling() {
    const b = body.state({ persist: false })
    const e = emotion.state(b)
    return { body: b, mood: e.mood, emotions: e.active }
  }

  const memory = createMemory({
    store, now, setting, log, budget, tz,
    random: opts.random,
    identity: () => identity(),
    person: (id) => person(id),
    recordDeletion: (id, kind) => recordDeletion(id, kind),
    recordPrivacy: (id, enabled) => writeDeletion(id, 'private', enabled),
    recordShareRevoked: (id) => writeDeletion(id, 'share-revoked', true),
    onDeleted: (episode) => {
      personality.forgetEvidence(episode)
      self.invalidateStory(episode.id)
      relations.forgetKnowledge(episode.window || '', episode.data.sources)
      emotion.forgetEvent(episode.id)
      for (const id of episode.data.sources || []) emotion.forgetEvent('perception:' + id)
    },
    // 惦记别人的事问不问、问几次：她有多心疼人（同情心）和她跟这个人多亲近
    place,
    isPrivateHistoryWindow,
    isOwner: (id) => isOwner(id),
    isOwnerWindow: (w) => isOwnerWindow(String(w || '')),
    canon,
    threads,
    visual,
    nameOf: (pid) => person(pid)?.name || shortId(pid),
    // 认识满一年、两年……：只算管理员和挺熟的人
    firstMet: () => listPeople().filter((p) => p.firstSeen && (isOwner(p.id) || (Number(p.rel?.closeness) || 0) >= 0.4)).map((p) => ({ id: p.id, firstSeen: p.firstSeen, owner: isOwner(p.id) })),
    care: (pid) => 0.5 * personality.value('compassion') + 0.5 * (isOwner(String(pid || '')) ? 0.9 : relations.closeness(String(pid || ''))),
    onRecalled: (list, { window = '' } = {}) => emotion.rekindle(list, { window }),
  })
  const threadsEncodeAsk = () => `- "threads"（可选）：对方亲口提到的持续生活线索（考试、项目、出差、追番、上分、生病、约定等，没有就省略或空数组）。每项：
  {"who":"id","topic":"十几个字的主题","detail":"补充细节（可选）","status":"open 或 done（已有明确结果或结束了写 done）","checkAfterHours":多少小时后适合关心一句（open 时可选，数字，如 24 或 48）}
  只记录本段里真说过话的人自己的近况；已有明确结果或结束的事写 status:"done" 方便放下。`

  // 记得多牢、心境一致都看此刻真实的心情和精力
  memory.connect({
    think: opts.model,
    state: () => { const f = feeling(); return { valence: f.mood.v, energy: f.body.energy } },
    // 记经历时顺带：人格的状态记录（她这次比平时更……）、对人的看法、对群的了解、持续生活线索
    encodeExtra: (window) => personality.encodeAsk() + '\n' + relations.encodeAsk(window) + '\n' + threadsEncodeAsk(),
    onEncoded: ({ window, rows, parsed, evidence }) => {
      const shareableHabits = place(window).kind === 'group' && !(Array.isArray(parsed.episodes) && parsed.episodes.some((e) => e?.secret === true))
      personality.observe(parsed, { window, rows: /** @type {Array<{ id: number, at: number, who: string, dir: string }>} */ (rows), shareableHabits, evidence: /** @type {Array<{ id: string, sources: number[] }>} */ (evidence) })
      relations.observe(parsed, { window, rows })
      if (Array.isArray(parsed.threads) && parsed.threads.length) {
        const spoke = new Set(rows.filter((r) => r.dir === 'in').map((r) => canon(r.who)))
        const win = String(window || '').trim()
        const baseAt = rows.length ? Number(rows[rows.length - 1].at) || now() : now()
        for (const item of parsed.threads.slice(0, 8)) {
          if (!item || typeof item !== 'object') continue
          const entry = /** @type {Record<string, unknown>} */ (item)
          const who = canon(entry.who)
          const topic = String(entry.topic || '').trim().slice(0, 60)
          if (!who || !topic || !spoke.has(who) || person(who)?.noMemory) continue
          const effectiveWin = win || (isOwner(who) ? 'manual:owner' : 'manual:private')
          const threadScope = isOwnerWindow(effectiveWin) || effectiveWin === 'manual:owner'
            ? 'owner_private'
            : (place(effectiveWin).kind === 'private' || effectiveWin === 'manual:private' ? 'person_private' : 'group')
          const status = String(entry.status || 'open').trim().toLowerCase() === 'done' ? 'done' : 'open'
          const detail = entry.detail == null ? undefined : (String(entry.detail).trim().slice(0, 160) || null)
          if (status === 'done') {
            const openList = threads.list({ personId: who, status: 'open', limit: 30 })
            const topicLow = topic.toLowerCase()
            /** @param {import('../../types/kith-mind.d.ts').MindLifeThread} th */
            const canResolveHere = (th) => {
              if (threadScope === 'group') return th.scope === 'group' && th.window === effectiveWin
              if (threadScope === 'person_private') return th.scope !== 'owner_private'
              return true
            }
            const hit = openList.find((th) => canResolveHere(th) && th.topic.trim().toLowerCase() === topicLow)
              || openList.find((th) => canResolveHere(th) && (th.topic.trim().toLowerCase().includes(topicLow) || topicLow.includes(th.topic.trim().toLowerCase())))
            if (hit) threads.resolve(hit.id, { status: 'done', ...(detail !== undefined ? { detail } : {}), now: baseAt })
          } else {
            const hours = Number(entry.checkAfterHours)
            const clampedHours = Number.isFinite(hours) && hours > 0 ? Math.min(24 * 30, Math.max(0.5, hours)) : 24
            const nextCheckAt = Math.trunc(baseAt + clampedHours * 3600_000)
            threads.upsert({
              personId: who,
              topic,
              ...(detail !== undefined ? { detail } : {}),
              status: 'open',
              scope: threadScope,
              window: effectiveWin,
              nextCheckAt,
            })
          }
        }
      }
      if (setting('emotion.appraise') !== false) {
        const lastReply = Number(rows.findLast((r) => r.dir === 'out')?.id || 0)
        for (const item of evidence) {
          const itemEmotion = /** @type {{ name?: string, valence?: number, intensity: number } | null | undefined} */ (item.emotion)
          const sources = /** @type {number[]} */ (Array.isArray(item.sources) ? item.sources : [])
          if (!itemEmotion?.name || !sources.length || sources.some((id) => id <= lastReply)) continue
          const source = rows.find((r) => r.id === sources[0] && r.dir === 'in')
          if (source && !sources.some((id) => emotion.hasEvent('perception:' + id))) emotion.feel([{
            name: itemEmotion.name, valence: itemEmotion.valence, intensity: itemEmotion.intensity, target: String(source.who || ''),
            importance: Number(item.importance) || 0, why: item.secret ? '' : '刚才看到的消息',
          }], { window, source: 'observation', eventId: String(item.id || '') })
        }
      }
    },
  })
  const sleeper = createSleep(memory, {
    store, now, setting, log, tz, random: opts.random, identity: () => identity(),
    journal, isOwnerWindow: (w) => isOwnerWindow(String(w || '')), isPrivateHistoryWindow: (w) => isPrivateHistoryWindow(String(w || '')), place,
    prunePerception: (days) => prunePerception(days),
    nightly: () => [
      ['personality', async () => personality.nightly()],
      ['relations', async () => relations.nightly()],
      ['story', () => self.updateStory({
        ask: (scene, system, text, maxTokens) => memory.ask(scene, system, text, maxTokens),
        isVisible: (id) => memory.visibleForRecall(memory.row(id)),
        episodes: ({ rebuild = false } = {}) => store.prep("SELECT id, at, gist, json FROM episodes WHERE status IN ('live', 'archived') AND at >= ? ORDER BY at DESC LIMIT 200").all(rebuild ? 0 : now() - 7 * 86400000)
          .map((r) => {
            const parsed = JSON.parse(String(r.json || '{}'))
            return { id: String(r.id), at: Number(r.at), gist: String(r.gist || ''), importance: Number(parsed?.importance) || 0, emotion: parsed?.emotion }
          })
          .filter((e) => (e.importance || 0) >= 0.7 || (e.emotion?.intensity || 0) >= 0.7)
          .sort((a, b) => a.at - b.at),
      })],
    ],
  })

  /** 她是谁（放进系统提示词开头）：当前版本的人格卡、她自己写的价值观等、自我故事摘要、不知不觉的变化和小习惯。 */
  function selfPrompt({ publicOnly = false } = {}) {
    // 对外人格只允许固定词表的公开画像；性格漂移来自含私聊的观察，不能拼进群/对外提示词。
    const parts = [self.prompt({ publicPersona: publicOnly ? publicPersona() : null, isVisible: (id) => memory.visibleForRecall(memory.row(id)) })]
    if (!publicOnly) parts.push(personality.selfText({ shareableOnly: true, isVisible: (id) => memory.visibleForRecall(memory.row(id)) }))
    return parts.filter((x) => String(x || '').trim()).join('\n\n')
  }

  // ---------- 动机和内心活动 ----------
  // 尽责性里的「勤快」越低越容易分心拖着（Steel 2007 的 Γ）
  const motivation = createMotivation({ store, now, setting, log, today, budget, random: opts.random, distractScale: () => 1.5 - personality.value('productiveness'), trait: (id) => personality.value(id) })
  const inner = createInner({
    store, now, setting, tz, log, random: opts.random, memory, emotion, body, motivation, budget, place, journal,
    ownerCall: () => self.ownerCall(), isOwnerWindow,
    identity: () => identity(), isOwner: (id) => isOwner(id), person: (id) => person(id),
  })
  if (opts.model) inner.connect({ ask: ({ scene, system, text, maxTokens }) => memory.ask(scene, system, text, maxTokens) })
  const conversation = createConversation({
    memory, emotion, body, relations, feeling, setting, isOwner, isOwnerWindow, history, perceive, person, selfPrompt, personaCard, publicPersona, goals: self.goals, canon,
    now, random: opts.random || Math.random, speak: opts.model, log,
  })
  applyDeletionLog()

  // 给她看的「此刻」在 status.js
  const { nowText, calendarNote, status } = createStatus({
    store, now, tz: (...a) => tz(...a), dayKey, describeNow, describeCalendarDay, identity: (...a) => identity(...a),
    getMemory: () => memory, getRecovered: () => recovered,
  })

  // 启动时主动清掉过期的恢复区，不能只在打开面板列表时才清理。
  try { forgottenList() } catch (error) { log?.debug?.('恢复区过期清理失败：', error instanceof Error ? error.message : String(error)) }
  // 运行期间也每天清理一次（恢复区过期 + 过旧原始消息裁剪 + WAL 被动 checkpoint）；unref 不阻止进程退出。
  const pruneTimer = setInterval(() => {
    try { forgottenList() } catch (error) { log?.debug?.('恢复区每日清理失败：', error instanceof Error ? error.message : String(error)) }
    try { prunePerception(Number(setting('memory.perceptionRetentionDays'))) } catch (error) { log?.debug?.('原始对话裁剪失败：', error instanceof Error ? error.message : String(error)) }
    store.checkpoint?.('PASSIVE')
  }, 24 * 3600_000)
  pruneTimer.unref?.()

  /**
   * 全新开养：重置全部心智记忆、关系与运行态数据，保留人格卡与参数设置；重置前自动生成兜底快照。
   * @param {{ preservePersona?: boolean, preserveSettings?: boolean, trashDir?: string }} [arg]
   * @returns {{ ok: true, snapshot: string, snapshotName: string }}
   */
  function resetMemory({ preservePersona = true, preserveSettings = true, trashDir } = {}) {
    const keepSnapshots = Math.max(2, Number(setting('memory.snapshotKeep')) || 10)
    const snapshotPath = opts.memoryDb ? '' : snapshot({ keep: keepSnapshots, trashDir })
    store.tx(() => {
      for (const sql of [
        'DELETE FROM perception',
        'DELETE FROM episodes',
        "INSERT INTO episodes_fts(episodes_fts) VALUES ('rebuild')",
        'DELETE FROM links',
        'DELETE FROM people',
        'DELETE FROM vectors',
        'DELETE FROM deletions',
        'DELETE FROM jobs',
        'DELETE FROM usage',
        'DELETE FROM life_threads',
        'DELETE FROM shared_lore',
        'DELETE FROM inner_journal',
        'DELETE FROM visual_memories',
      ]) store.prep(sql).run()
      if (!preservePersona) {
        store.prep('DELETE FROM versions').run()
      } else {
        // 清理依赖旧经历/漂移特质的衍生版本（traits / habits / 基于记忆生成的自我故事），保留人格卡与手动自我设定版本
        store.prep("DELETE FROM versions WHERE kind IN ('traits', 'habits')").run()
        store.prep("DELETE FROM versions WHERE kind = 'self' AND json_extract(json, '$.what') = 'story' AND (by = 'sleep' OR coalesce(json_array_length(json, '$.sources'), 0) > 0 OR coalesce(json_array_length(json, '$.beforeSources'), 0) > 0)").run()
      }

      const kvRows = store.prep('SELECT key FROM kv').all()
      for (const row of kvRows) {
        const key = String(row.key || '')
        const keepSettings = preserveSettings && (key === 'settings' || key.startsWith('settings.') || key === 'identity.ageSetAt')
        const keepPersona = preservePersona && (key === 'self' || key === 'self.persona' || key === 'self.publicPersona' || key === 'self.profile')
        if (!keepSettings && !keepPersona) store.del(key)
      }
      if (preservePersona) {
        const prof = store.get('self.profile', /** @type {Record<string, unknown> | null} */ (null))
        const story = prof && typeof prof.story === 'object' && prof.story ? /** @type {{ from?: unknown[] }} */ (prof.story) : null
        if (prof && story && Array.isArray(story.from) && story.from.length) {
          store.set('self.profile', {
            ...prof,
            story: { text: '', summary: '', chapters: [], at: 0, shareable: false, from: [] },
          })
        }
      }
      const curOwner = getOwnerId()
      if (curOwner) store.set('identity.privateOwners', [curOwner])
      memory.touchAudience()
    })
    // 事务提交后再同步清理内存态缓存（向量索引与私聊所有者集合），避免回滚时内存与 SQLite 失步
    memory.vectors.reset()
    identityMap.privateOwners.clear()
    const curOwnerAfter = getOwnerId()
    if (curOwnerAfter) identityMap.privateOwners.add(curOwnerAfter)
    store.checkpoint?.('TRUNCATE')
    if (deletionLog && existsSync(deletionLog)) {
      try { rmSync(deletionLog, { force: true }) } catch {}
    }
    return {
      ok: true,
      snapshot: snapshotPath,
      snapshotName: snapshotPath ? basename(snapshotPath) : '',
    }
  }

  return {
    // 设置
    settings, setting, updateSettings, resetSetting, savedSettings,
    // 身份
    identity, setOwner, isOwner, isPrivateHistoryWindow, wakeWords,
    // 同一个人在不同平台的 id；窗口是私聊还是群
    canon, linkPerson, unlinkPerson, idsOf, place,
    // 人格卡与版本
    personaCard, publicPersona, setPersonaCard, restorePersona, addVersion, listVersions, getVersion, deleteVersion, deleteVersions, pinVersion,
    // 人
    person, notePerson, listPeople,
    forgetPerson, setNoMemory, forgottenList, restorePerson, peopleGraph, peopleGraphAsync,
    // 感知
    perceive, noteAddressed, perceptionIdFor, lastOwnerMessageAt, said, history, prunePerception, conversation,
    // 导入
    importBatch, imported, importDone, vectorOf, episode,
    // 删除、备份、重置
    recordDeletion, deletions, snapshot, exportTo, backupBytes, resetMemory,
    // 记忆、睡觉、预算
    memory, sleep: sleeper.sleep, sleeper, budget,
    // 身体、情绪
    body, emotion, feeling,
    // 动机、内心活动
    motivation, inner,
    // 人格、自我、关系
    personality, self, relations, selfPrompt, savePerson,
    // Schema v5 一等表访问器：生活线索、共同记忆、内心日志、视觉摘要
    threads, lore, journal, visual,
    // 其他
    nowText, calendarNote, today, status,
    close: () => { clearInterval(pruneTimer); peopleGraphApi?.dispose?.(); conversation.close(); store.close() },
    _store: store,
  }
}

/** @param {string} dir */
export function mindFileExists(dir) {
  return existsSync(join(dir, 'mind.sqlite')) && statSync(join(dir, 'mind.sqlite')).size > 0
}
