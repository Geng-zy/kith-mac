// M2-D 接缝单测：
// 1. mind.resetMemory()：重置前自动生成兜底快照、清空全部记忆/关系/v5 表与运行态 kv、保留 settings 与人格卡、完整性检查通过且重启可读写
// 2. POST /backup/mind-reset：缺头/缺 confirm 拒绝，合法请求返回快照名并触发重置
// 3. GET /mind/inner 返回 journal / threads / socialOutreach，POST /mind/thread/resolve 将生活线索标为 done
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createMind } from '../src/mind/index.js'
import { createMindAdapter } from '../src/mind-adapter/index.js'
import { registerMindRoutes } from '../src/features/mind-routes.js'
import { registerBackupRoutes } from '../src/features/backup-routes.js'
import { openStore } from '../src/mind/store.js'

const T0 = Date.UTC(2026, 11, 16, 6, 0, 0) // 上海 14:00
const OWNER = 'qq:1'
const FRIEND = 'qq:2'

/** @param {import('node:test').TestContext} t */
function makeTempDir(t, prefix = 'kith-m2d-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('mind.resetMemory() 自动生成快照、清空全部经历/v5 表与运行态 kv、完整保留设置与人格卡且重启可正常读写', (t) => {
  const dir = makeTempDir(t, 'kith-reset-')
  let clock = T0
  const m = createMind({ dir, ownerId: OWNER, now: () => clock })
  t.after(() => { try { m.close() } catch {} })

  // 1) 写入应保留的配置、人格卡、自我设定与版本
  m.updateSettings({ 'motivation.dailyOutreachCap': 5, 'body.weekendShiftHours': 2, 'motivation.proactiveSocial': true }, 'owner')
  m.setPersonaCard('你是大肥鱼，一只住在海边书店里的温柔小鲸鱼。', { by: 'owner', reason: '初始化人格卡', name: '大肥鱼' })
  m.self.change({ what: 'hobbies', content: '看书、听海浪、手冲咖啡', why: '记录爱好' }, { by: 'owner' })
  m.self.change({ what: 'ownerCall', content: '阿鱼', why: '习惯称呼' }, { by: 'owner' })
  // 模拟自我故事带有旧 episode 引用（重置时应清除悬空引用但保留 hobbies/ownerCall）
  const profBefore = m.self.profile()
  m._store.set('self.profile', {
    ...profBefore,
    story: { text: '旧故事', summary: '旧摘要', chapters: [{ at: T0, title: '旧章' }], at: T0, shareable: true, from: ['ep-old-1'] },
  })

  // 2) 写入应被清空的全部经历、关系、v5 表、运行态 kv 与 deletions.jsonl
  m.perceive({ window: 'qq:private:1', who: OWNER, name: '管理员', text: '今天天气真好', at: T0 - 60_000, msgId: 'p1' })
  const epId = m.memory.insert({ at: T0 - 30_000, window: 'qq:private:1', gist: '一起去海边散步喝咖啡', kind: 'event', importance: 0.8 })
  m.memory.insert({ at: T0 - 20_000, window: 'qq:private:2', gist: '和小北聊猫猫', kind: 'event', importance: 0.5 })
  m._store.prep('INSERT INTO links (a, b, kind, weight) VALUES (?, ?, ?, ?)').run(epId, 'ep-2', 'similar', 0.8)
  m.savePerson({ id: FRIEND, name: '小北', aliases: [], firstSeen: T0, lastSeen: T0, rel: { closeness: 0.7, liking: 0.8 } })
  // 通过 memory.vectors.put 预热内存向量缓存，验证 resetMemory() 同步清空内存索引
  m.memory.vectors.put(epId, 'bge-m3', [1, 0, 0, 0], 'h1')
  assert.equal(m.memory.vectors.has(epId), true)
  // 写入应被清理的 traits / habits / sleep-story 版本，验证不会残留旧记忆衍生版本
  const storyVerId = Number(m._store.prep('INSERT INTO versions (kind, at, by, reason, json) VALUES (?, ?, ?, ?, ?)').run('self', T0, 'sleep', '故事', JSON.stringify({ what: 'story', sources: [epId] })).lastInsertRowid)
  m._store.prep('INSERT INTO versions (kind, at, by, reason, json) VALUES (?, ?, ?, ?, ?)').run('traits', T0, 'sleep', '漂移', '{}')
  m._store.prep('INSERT INTO versions (kind, at, by, reason, json) VALUES (?, ?, ?, ?, ?)').run('habits', T0, 'sleep', '习惯', '{}')
  m._store.prep('INSERT INTO jobs (kind, at, ref, json) VALUES (?, ?, ?, ?)').run('reembed', T0, epId, '{}')
  m._store.prep('INSERT INTO usage (day, kind, calls, tokens) VALUES (?, ?, ?, ?)').run('2026-12-16', 'think', 3, 1200)
  m.recordDeletion('ep-del-1', 'memory')
  m.threads.upsert({ personId: OWNER, topic: '下周体检', detail: '周五拿报告', status: 'open', scope: 'owner_private', window: 'qq:private:1', nextCheckAt: T0 + 3600_000 })
  m.lore.add({ personId: FRIEND, kind: 'topic', text: '鸽子王', scope: 'person_private', window: 'qq:private:2' })
  m.journal.add({ kind: 'bili', text: '看了猫猫做饭', visibility: 'shareable', sourceRef: 'BV1cat000001' })
  m.visual.add({ window: 'qq:private:1', mediaKind: 'image', summary: '一杯手冲咖啡', tags: ['咖啡'] })
  m.emotion.feel([{ name: '快乐', intensity: 0.7, why: '开心' }], { source: 'test' })
  m.relations.setGroupNote('qq:group:9', '熟人群')
  m._store.set('outreach', { pending: { at: T0, reason: '想你了', kind: 'miss' }, day: '2026-12-16', count: 2, log: [] })
  m._store.set('outreach.social', { day: '2026-12-16', count: 1, lastAt: T0, lastChatId: 'private:2', log: [] })
  m._store.set('shares', [{ at: T0, text: '待分享', shown: 0 }])
  m._store.set('grants', { requests: [], granted: { qqAvatar: { at: T0 } } })
  m._store.set('dreams.log', [{ at: T0, text: '旧梦' }])

  const delLogPath = join(dir, 'deletions.jsonl')
  assert.equal(existsSync(delLogPath), true, '重置前 deletions.jsonl 应存在')

  // 3) 执行安全重置
  const res = m.resetMemory({ preservePersona: true, preserveSettings: true })
  assert.equal(res.ok, true)
  assert.ok(res.snapshot && existsSync(res.snapshot), '重置前必须自动生成 SQLite 兜底快照')
  assert.match(res.snapshotName, /^mind-.*\.sqlite$/)

  // 验证兜底快照里完整保留了重置前的历史数据
  const snapStore = openStore(res.snapshot)
  t.after(() => snapStore.close())
  assert.equal(Number(snapStore.prep('SELECT COUNT(*) AS n FROM episodes').get()?.n), 2)
  assert.equal(Number(snapStore.prep('SELECT COUNT(*) AS n FROM inner_journal').get()?.n), 1)

  // 4) 验证当前库全部经历/v5 表清空，且 FTS 与完整性检查健康
  for (const tbl of ['perception', 'episodes', 'links', 'people', 'vectors', 'deletions', 'jobs', 'usage', 'life_threads', 'shared_lore', 'inner_journal', 'visual_memories']) {
    assert.equal(Number(m._store.prep(`SELECT COUNT(*) AS n FROM ${tbl}`).get()?.n), 0, `表 ${tbl} 应已清空`)
  }
  assert.equal(m._store.prep("SELECT COUNT(*) AS n FROM episodes_fts WHERE episodes_fts MATCH '咖啡'").get()?.n, 0)
  assert.equal(m.memory.vectors.has(epId), false, '内存向量索引缓存应已清空')
  assert.equal(m.memory.vectors.search([1, 0, 0, 0], { model: 'bge-m3' }).length, 0, '向量检索不应命中已清空的旧记忆')
  assert.equal(m.listVersions('traits', 10).length, 0, '旧特质漂移版本应已清理')
  assert.equal(m.listVersions('habits', 10).length, 0, '旧习惯版本应已清理')
  assert.equal(m._store.prep('SELECT COUNT(*) AS n FROM versions WHERE id = ?').get(storyVerId)?.n, 0, '旧睡眠自我故事版本应已清理')
  assert.equal(existsSync(delLogPath), false, 'deletions.jsonl 应已清理')
  assert.equal(m._store.check(), null, 'PRAGMA integrity_check 必须通过')

  // 运行态 kv 全部清空
  for (const key of ['body', 'emotion', 'motivation', 'inner', 'outreach', 'outreach.social', 'shares', 'grants', 'dreams.log', 'rel.group.qq:group:9']) {
    assert.equal(m._store.get(key, null), null, `运行态 kv ${key} 应已清空`)
  }

  // 设置、人格卡、自我设定与版本历史完整保留
  assert.equal(m.setting('motivation.dailyOutreachCap'), 5)
  assert.equal(m.setting('body.weekendShiftHours'), 2)
  assert.equal(m.setting('motivation.proactiveSocial'), true)
  assert.match(m.personaCard(), /海边书店里的温柔小鲸鱼/)
  assert.equal(m.self.profile().hobbies, '看书、听海浪、手冲咖啡')
  assert.equal(m.self.ownerCall(), '阿鱼')
  assert.deepEqual(m.self.profile().story.from, [], '指向旧 episodes 的自我故事引用应已清空')
  assert.ok(m.listVersions('persona', 10).length >= 1, '人格卡版本历史应保留')

  // 5) 关闭并重新打开，验证重置后读写完全正常
  m.close()
  clock += 60_000
  const reopened = createMind({ dir, ownerId: OWNER, now: () => clock })
  t.after(() => reopened.close())
  assert.equal(reopened.setting('motivation.dailyOutreachCap'), 5)
  assert.match(reopened.personaCard(), /海边书店/)
  const freshJournal = reopened.journal.add({ kind: 'meal', text: '午饭自己吃了番茄鸡蛋面', visibility: 'shareable' })
  assert.equal(reopened.journal.recent({ limit: 5 }).length, 1)
  assert.equal(reopened.journal.recent({ limit: 5 })[0].id, freshJournal.id)
  const freshThread = reopened.threads.upsert({ personId: OWNER, topic: '新旅程', status: 'open', scope: 'owner_private', window: 'qq:private:1' })
  assert.equal(reopened.threads.list({ status: 'open' })[0].id, freshThread.id)
})

test('POST /backup/mind-reset 校验头部与二次确认，合法请求返回快照并重置心智', async (t) => {
  const dir = makeTempDir(t, 'kith-backup-reset-')
  const mindDir = join(dir, 'mind')
  mkdirSync(mindDir, { recursive: true })
  const adapter = createMindAdapter({
    dir: mindDir,
    now: () => T0,
    getConfig: () => ({ enabled: true, ownerQQ: '1' }),
  })
  t.after(() => adapter.close())
  adapter.mind.journal.add({ kind: 'bili', text: '旧的 B 站日志', visibility: 'shareable', sourceRef: 'BV1old000001' })
  adapter.mind.updateSettings({ 'motivation.dailyOutreachCap': 4 }, 'owner')

  /** @type {Map<string, (req: unknown) => Promise<unknown>>} */
  const routes = new Map()
  const backupAction = (fn) => async (req) => {
    if (req?.method !== 'POST' || req?.headers?.['x-kith-backup'] !== '1') return { ok: false, message: '请从面板发起操作' }
    return fn(req)
  }

  registerBackupRoutes({
    route: (p, fn) => routes.set(p, fn),
    backupAction,
    readBody: async (req) => req?.body || {},
    readRaw: async () => Buffer.alloc(0),
    query: () => ({}),
    dataDir: (...parts) => join(dir, ...parts),
    openFolder: async () => ({ ok: true }),
    log: { info() {}, error() {} },
    getConfig: () => ({}),
    setConfig: () => ({}),
    mergeFromPanel: (c) => c,
    version: '3.0.0',
    workspaceDirOf: () => dir,
    captureMind: () => null,
    getMind: () => adapter,
  })

  const handler = routes.get('/backup/mind-reset')
  assert.ok(handler, '/backup/mind-reset 路由必须注册')

  // 1) 缺少头部被拒绝
  const noHeader = await handler({ method: 'POST', headers: {}, body: { confirm: true } })
  assert.equal(noHeader.ok, false)
  assert.equal(adapter.mind.journal.recent().length, 1)

  // 2) GET 被拒绝
  const getBlocked = await handler({ method: 'GET', headers: { 'x-kith-backup': '1' }, body: { confirm: true } })
  assert.equal(getBlocked.ok, false)

  // 3) 缺少 confirm: true 被拒绝
  const noConfirm = await handler({ method: 'POST', headers: { 'x-kith-backup': '1' }, body: {} })
  assert.equal(noConfirm.ok, false)
  assert.equal(adapter.mind.journal.recent().length, 1)

  // 4) 合法请求成功，返回快照文件名且清空记忆、保留设置
  const okRes = await handler({ method: 'POST', headers: { 'x-kith-backup': '1' }, body: { confirm: true } })
  assert.equal(okRes.ok, true)
  assert.match(String(okRes.snapshot || ''), /^mind-.*\.sqlite$/)
  assert.equal(existsSync(String(okRes.snapshotPath || '')), true)
  assert.equal(adapter.mind.journal.recent().length, 0)
  assert.equal(adapter.mind.setting('motivation.dailyOutreachCap'), 4)
})

test('GET /mind/inner 返回 journal、threads 与 socialOutreach，POST /mind/thread/resolve 标为完结', async (t) => {
  const adapter = createMindAdapter({
    memoryDb: true,
    now: () => T0,
    getConfig: () => ({ enabled: true, ownerQQ: '1' }),
  })
  t.after(() => adapter.close())

  adapter.mind.updateSettings({ 'motivation.proactiveSocial': true }, 'owner')
  adapter.mind.notePerson(FRIEND, { name: '小北' })
  adapter.mind.journal.add({ kind: 'bili', text: '刷到一只会弹琴的橘猫', visibility: 'shareable', sourceRef: 'BV1cat999999' })
  const th = adapter.mind.threads.upsert({
    personId: FRIEND,
    topic: '驾照科目三考试',
    detail: '下周二路考',
    status: 'open',
    scope: 'person_private',
    window: 'qq:private:2',
    nextCheckAt: T0 + 24 * 3600_000,
  })

  /** @type {Map<string, (req?: unknown) => Promise<unknown> | unknown>} */
  const routes = new Map()
  registerMindRoutes({
    route: (p, fn) => routes.set(p, fn),
    readBody: async (req) => req?.body || {},
    query: () => ({}),
    getMind: () => adapter,
    getConfig: () => ({ ownerQQ: '1', persona: { current: 'dafeiyu' } }),
    clearEmbedKey: () => {},
    shortRef: (s) => String(s),
    localInstaller: { status: () => ({ running: false }) },
    parsePerson: () => null,
    legacyPlatform: 'qq',
    hub: { groupName: () => '' },
    log: { info() {}, warn() {}, debug() {}, error() {} },
    readPersona: () => null,
    savePersona: () => {},
  })

  const innerHandler = routes.get('/mind/inner')
  const resolveHandler = routes.get('/mind/thread/resolve')
  assert.ok(innerHandler)
  assert.ok(resolveHandler)

  const before = await innerHandler()
  assert.equal(before.ok, true)
  assert.equal(before.journal.length, 1)
  assert.equal(before.journal[0].kind, 'bili')
  assert.equal(before.threads.length, 1)
  assert.equal(before.threads[0].topic, '驾照科目三考试')
  assert.equal(before.threads[0].personName, '小北')
  assert.equal(before.socialOutreach.enabled, true)
  assert.equal(before.socialOutreach.todayCount, 0)
  assert.equal(before.socialOutreach.dailyCap, 1)

  // 缺 id 拒绝
  const badRes = await resolveHandler({ body: {} })
  assert.equal(badRes.ok, false)

  // 合法 id 标记完结
  const doneRes = await resolveHandler({ body: { id: th.id } })
  assert.equal(doneRes.ok, true)
  assert.equal(doneRes.thread.status, 'done')

  const after = await innerHandler()
  assert.equal(after.threads.length, 0, '完结后不再出现在 open 生活线索列表')
})
