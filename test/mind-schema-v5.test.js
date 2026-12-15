import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS, SCHEMA, SCHEMA_VERSION, openRecoverableStore, openStore } from '../src/mind/store.js'
import { createMind } from '../src/mind/index.js'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
const HOUR = 3_600_000

test('Schema v5：全新初始化与真实 v4 旧库无损原子升级，并验证关键查询命中全部 v5 索引', (t) => {
  assert.equal(SCHEMA_VERSION, 5)
  const dir = mkdtempSync(join(tmpdir(), 'kith-v5-migrate-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  // 1) 全新初始化直接到达 v5
  const freshFile = join(dir, 'fresh.sqlite')
  const fresh = openStore(freshFile)
  assert.equal(fresh.prep('PRAGMA user_version').get()?.user_version, 5)
  const tables = fresh.prep("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => String(r.name))
  for (const name of ['life_threads', 'shared_lore', 'inner_journal', 'visual_memories']) {
    assert.ok(tables.includes(name), `全新库应包含 ${name}`)
  }
  fresh.close()

  // 2) 真实 v4 旧库写入业务数据后升级到 v5，原有数据完整保留
  const v4File = join(dir, 'v4.sqlite')
  const db4 = new DatabaseSync(v4File)
  db4.exec(SCHEMA)
  db4.exec(MIGRATIONS[2])
  db4.exec(MIGRATIONS[3])
  db4.exec(MIGRATIONS[4])
  db4.exec('PRAGMA user_version = 4')
  db4.prepare("INSERT INTO kv (key, json) VALUES ('v4.marker', ?)").run(JSON.stringify({ ok: true }))
  db4.prepare("INSERT INTO perception (at, window, who, dir, text) VALUES (?, 'qq:p:1', 'qq:1', 'in', 'v4历史消息')").run(T0)
  db4.prepare("INSERT INTO episodes (id, at, window, gist, strength, stability, status, json) VALUES ('ep-v4', ?, 'qq:p:1', 'v4旧记忆', 0.9, 3, 'live', ?)").run(
    T0,
    JSON.stringify({ kind: 'event', about: 'qq:1' }),
  )
  db4.prepare("INSERT INTO people (id, json) VALUES ('qq:1', ?)").run(JSON.stringify({ id: 'qq:1', name: '小明' }))
  db4.close()

  const upgraded = openStore(v4File)
  assert.equal(upgraded.prep('PRAGMA user_version').get()?.user_version, 5)
  assert.deepEqual(upgraded.get('v4.marker'), { ok: true })
  assert.equal(upgraded.prep('SELECT text FROM perception WHERE who = ?').get('qq:1')?.text, 'v4历史消息')
  assert.equal(upgraded.prep('SELECT gist FROM episodes WHERE id = ?').get('ep-v4')?.gist, 'v4旧记忆')
  assert.equal(JSON.parse(String(upgraded.prep('SELECT json FROM people WHERE id = ?').get('qq:1')?.json)).name, '小明')

  // 3) EXPLAIN QUERY PLAN 验证关键索引命中
  const plan = (sql) => JSON.stringify(upgraded.prep('EXPLAIN QUERY PLAN ' + sql).all())
  assert.match(
    plan("SELECT * FROM life_threads WHERE status = 'open' AND next_check_at IS NOT NULL AND next_check_at <= 9999999999999 ORDER BY next_check_at ASC LIMIT 20"),
    /life_threads_due/,
  )
  assert.match(
    plan("SELECT * FROM life_threads WHERE person_id = 'qq:1' AND status = 'open'"),
    /life_threads_person/,
  )
  assert.match(
    plan("SELECT * FROM shared_lore WHERE person_id = 'qq:1' AND scope = 'private' AND kind = 'nickname'"),
    /shared_lore_person/,
  )
  assert.match(
    plan("SELECT * FROM shared_lore WHERE person_id = 'qq:1' AND scope IN (SELECT value FROM json_each('[\"public\",\"group:10\"]')) AND kind = 'meme'"),
    /shared_lore_person/,
  )
  assert.match(
    plan("SELECT * FROM shared_lore WHERE window = 'qq:g:10' AND kind = 'meme'"),
    /shared_lore_window/,
  )
  assert.match(
    plan("SELECT * FROM inner_journal WHERE visibility = 'shareable' AND shared_at IS NULL ORDER BY at DESC LIMIT 20"),
    /inner_journal_share/,
  )
  assert.match(
    plan("SELECT * FROM inner_journal WHERE kind = 'dream' AND at >= 0 ORDER BY at DESC LIMIT 10"),
    /inner_journal_kind/,
  )
  assert.match(
    plan("SELECT * FROM visual_memories WHERE window = 'qq:p:1' ORDER BY at DESC LIMIT 20"),
    /visual_memories_window/,
  )
  assert.match(
    plan('SELECT * FROM visual_memories WHERE perception_id = 123'),
    /visual_memories_perception/,
  )
  upgraded.close()

  // 幂等再次打开不出错
  const reopened = openStore(v4File)
  assert.equal(reopened.prep('PRAGMA user_version').get()?.user_version, 5)
  reopened.close()
})

test('mind.threads：upsert 去重更新、due 到期排序、markAsked、resolve 与边界校验', () => {
  let clock = T0
  const m = createMind({ memoryDb: true, ownerId: 'qq:1', now: () => clock })
  try {
    // 新增线索
    const t1 = m.threads.upsert({
      personId: 'qq:1',
      topic: '研究生复试',
      detail: '周五下午面试',
      scope: 'private',
      window: 'qq:p:1',
      nextCheckAt: T0 + 2 * HOUR,
      meta: { priority: 'high' },
    })
    assert.ok(t1.id.startsWith('th:'))
    assert.equal(t1.status, 'open')
    assert.equal(t1.scope, 'private')
    assert.equal(t1.detail, '周五下午面试')
    assert.deepEqual(t1.meta, { priority: 'high' })

    // 同 personId + topic 活跃线索智能去重更新（不重复创建，合并 meta，保留 createdAt）
    clock = T0 + HOUR
    const t1Updated = m.threads.upsert({
      personId: 'qq:1',
      topic: ' 研究生复试 ',
      detail: '改到周六上午九点',
      window: 'qq:p:1',
      nextCheckAt: T0 + 3 * HOUR,
      meta: { room: '302' },
    })
    assert.equal(t1Updated.id, t1.id)
    assert.equal(t1Updated.createdAt, T0)
    assert.equal(t1Updated.updatedAt, T0 + HOUR)
    assert.equal(t1Updated.detail, '改到周六上午九点')
    assert.deepEqual(t1Updated.meta, { priority: 'high', room: '302' })
    assert.equal(m.threads.list({ personId: 'qq:1' }).length, 1)

    // 另一条更早到期的公开群线索
    const t2 = m.threads.upsert({
      personId: 'qq:2',
      topic: '追新番结局',
      scope: 'group',
      window: 'qq:g:555',
      nextCheckAt: T0 + 1.5 * HOUR,
    })
    // 一条无 nextCheckAt 的线索不应出现在 due 中
    m.threads.upsert({ personId: 'qq:1', topic: '随口提的装修', window: 'qq:p:1' })

    // due 查询按 next_check_at ASC 排序，支持 window / scope / personId 过滤
    const dueAll = m.threads.due({ now: T0 + 4 * HOUR })
    assert.deepEqual(dueAll.map((x) => x.id), [t2.id, t1.id])
    assert.deepEqual(m.threads.due({ now: T0 + 2 * HOUR }).map((x) => x.id), [t2.id])
    assert.deepEqual(m.threads.due({ now: T0 + 4 * HOUR, scope: 'private', window: 'qq:p:1' }).map((x) => x.id), [t1.id])
    assert.deepEqual(m.threads.due({ now: T0 + 4 * HOUR, limit: 0 }), [])

    // markAsked 更新 lastAskedAt 并推迟下次检查
    const asked = m.threads.markAsked(t1.id, { now: T0 + 4 * HOUR, nextCheckAt: T0 + 10 * HOUR })
    assert.equal(asked?.lastAskedAt, T0 + 4 * HOUR)
    assert.equal(asked?.nextCheckAt, T0 + 10 * HOUR)
    assert.deepEqual(m.threads.due({ now: T0 + 5 * HOUR, personId: 'qq:1' }), [])
    assert.equal(m.threads.markAsked('th:missing'), null)

    // resolve 结束线索并清空 nextCheckAt；之后同名新线索应新建而非覆盖已结束线索
    const done = m.threads.resolve(t1.id, { status: 'done', detail: '复试顺利通过啦', now: T0 + 6 * HOUR })
    assert.equal(done?.status, 'done')
    assert.equal(done?.detail, '复试顺利通过啦')
    assert.equal(done?.nextCheckAt, null)
    assert.equal(m.threads.resolve('th:missing'), null)

    const reopenedTopic = m.threads.upsert({
      personId: 'qq:1',
      topic: '研究生复试',
      detail: '帮学弟准备复试',
      window: 'qq:p:1',
    })
    assert.notEqual(reopenedTopic.id, t1.id)
    assert.equal(m.threads.list({ personId: 'qq:1', status: 'open' }).length, 2)
    assert.equal(m.threads.list({ personId: 'qq:1', status: 'done' }).length, 1)

    assert.throws(() => m.threads.upsert({ personId: '', topic: 'x', window: 'w' }))
  } finally {
    m.close()
  }
})

test('mind.lore：幂等去重、作用域严格过滤（含空 scopes fail-closed）、remove 与 removeMatch', () => {
  let clock = T0
  const m = createMind({ memoryDb: true, ownerId: 'qq:1', now: () => clock })
  try {
    const a1 = m.lore.add({
      personId: 'qq:1',
      kind: 'nickname',
      text: '小鱼干',
      scope: 'private',
      window: 'qq:p:1',
      sourceId: 42,
    })
    // 同 (personId, kind, scope, text) 幂等去重，pinned 可从 false 升级为 true
    clock += 1000
    const a1Dup = m.lore.add({
      personId: 'qq:1',
      kind: 'nickname',
      text: '小鱼干',
      scope: 'private',
      window: 'qq:p:1',
      pinned: true,
    })
    assert.equal(a1Dup.id, a1.id)
    assert.equal(a1Dup.pinned, true)
    assert.equal(a1Dup.sourceId, 42)
    assert.equal(m.lore.list({ personId: 'qq:1' }).length, 1)

    // 不同作用域不冲突，可严格按 scopes / window 隔离
    clock += 1000
    const g1 = m.lore.add({ personId: 'qq:1', kind: 'meme', text: '深夜放毒', scope: 'group:555', window: 'qq:g:555' })
    clock += 1000
    const g2 = m.lore.add({ personId: 'qq:1', kind: 'meme', text: '摸鱼王者', scope: 'group:555', window: 'qq:g:555' })
    clock += 1000
    const p1 = m.lore.add({ personId: 'qq:1', kind: 'boundary', text: '别提加班', scope: 'public', window: 'qq:p:1' })

    // 严格作用域过滤：私聊专属条目绝不混入群聊可见范围
    const groupVisible = m.lore.list({ personId: 'qq:1', scopes: ['public', 'group:555'] })
    assert.equal(groupVisible.some((x) => x.scope === 'private'), false)
    assert.deepEqual(groupVisible.map((x) => x.id).sort(), [g1.id, g2.id, p1.id].sort())
    // 显式空 scopes 必须 fail-closed 返回空数组
    assert.deepEqual(m.lore.list({ personId: 'qq:1', scopes: [] }), [])
    // window + kind 过滤
    assert.equal(m.lore.list({ window: 'qq:g:555', kind: 'meme' }).length, 2)

    // removeMatch latest=true 只删最新一条（g2）
    assert.equal(m.lore.removeMatch({ personId: 'qq:1', kind: 'meme', latest: true }), 1)
    assert.deepEqual(m.lore.list({ personId: 'qq:1', kind: 'meme' }).map((x) => x.id), [g1.id])

    // remove 按 id 删除 & 重复删除返回 0
    assert.equal(m.lore.remove(g1.id), 1)
    assert.equal(m.lore.remove(g1.id), 0)

    // removeMatch 按 text 精准删
    assert.equal(m.lore.removeMatch({ personId: 'qq:1', kind: 'boundary', text: '别提加班' }), 1)
    assert.equal(m.lore.list({ personId: 'qq:1', kind: 'boundary' }).length, 0)
  } finally {
    m.close()
  }
})

test('mind.journal 与 mind.visual：可分享筛选、幂等 markShared、标签去重、感知关联与跨平台 canon 归一', () => {
  const m = createMind({ memoryDb: true, ownerId: 'qq:1', now: () => T0 })
  try {
    // 跨平台身份绑定后，threads / lore / visual 统一归到主 id
    m.linkPerson('tg:99', 'qq:99')
    const th = m.threads.upsert({ personId: 'tg:99', topic: '学吉他', window: 'tg:p:99' })
    assert.equal(th.personId, 'qq:99')
    assert.equal(m.threads.list({ personId: 'qq:99' }).length, 1)

    // inner_journal
    const jPriv = m.journal.add({ kind: 'monologue', text: '今天有点想家', visibility: 'private', at: T0 })
    const jShare1 = m.journal.add({
      kind: 'bili',
      text: '刷到一个超解压的修蹄视频',
      visibility: 'shareable',
      sourceRef: 'BV1xx411c7mD',
      meta: { bvid: 'BV1xx411c7mD' },
      at: T0 + 1000,
    })
    const jShare2 = m.journal.add({ kind: 'dream', text: '梦见在云上吃草莓蛋糕', visibility: 'shareable', at: T0 + 2000 })

    assert.equal(jPriv.visibility, 'private')
    assert.equal(jShare1.sourceRef, 'BV1xx411c7mD')
    assert.deepEqual(jShare1.meta, { bvid: 'BV1xx411c7mD' })

    // unshared 严格只返回 visibility='shareable' AND shared_at IS NULL
    assert.deepEqual(m.journal.unshared().map((x) => x.id), [jShare2.id, jShare1.id])
    assert.deepEqual(m.journal.unshared({ kind: 'bili' }).map((x) => x.id), [jShare1.id])

    // markShared 幂等保留首次分享时间
    const shared1 = m.journal.markShared(jShare1.id, T0 + 5000)
    assert.equal(shared1?.sharedAt, T0 + 5000)
    const sharedAgain = m.journal.markShared(jShare1.id, T0 + 9999)
    assert.equal(sharedAgain?.sharedAt, T0 + 5000)
    assert.deepEqual(m.journal.unshared().map((x) => x.id), [jShare2.id])
    assert.equal(m.journal.markShared('jr:missing'), null)
    assert.equal(m.journal.recent({ since: T0 + 1500 }).length, 1)

    // visual_memories
    const v1 = m.visual.add({
      perceptionId: 701,
      window: 'qq:p:1',
      who: 'tg:99',
      mediaKind: 'image',
      summary: '一只橘猫趴在键盘上打盹',
      tags: ['猫', '键盘', '猫', ' '],
      at: T0 + 100,
    })
    const v2 = m.visual.add({
      perceptionId: 701,
      window: 'qq:p:1',
      who: 'qq:99',
      mediaKind: 'sticker',
      summary: '探头偷看表情包',
      tags: ['表情包'],
      at: T0 + 200,
    })
    m.visual.add({
      perceptionId: 702,
      window: 'qq:g:555',
      mediaKind: 'video_frame',
      summary: '窗外下着晚霞雨',
      at: T0 + 300,
    })

    assert.equal(v1.who, 'qq:99')
    assert.deepEqual(v1.tags, ['猫', '键盘'])
    assert.deepEqual(m.visual.forPerception(701).map((x) => x.id), [v1.id, v2.id])
    assert.deepEqual(m.visual.forPerception(99999), [])
    assert.deepEqual(m.visual.forPerception(/** @type {number} */ (/** @type {unknown} */ ('   '))), [])
    assert.deepEqual(m.visual.recent({ window: 'qq:p:1', who: 'tg:99' }).map((x) => x.id), [v2.id, v1.id])
    assert.equal(m.visual.recent({ window: 'qq:p:1', since: T0 + 150 }).length, 1)
  } finally {
    m.close()
  }
})

test('事务与嵌套 SAVEPOINT 回滚对 4 张 v5 新表全部生效', () => {
  const m = createMind({ memoryDb: true, ownerId: 'qq:1', now: () => T0 })
  try {
    const store = m._store

    // 1) 外层 tx 回滚（含内层成功 SAVEPOINT）：4 张表全部回滚干净
    assert.throws(() => {
      store.tx(() => {
        m.threads.upsert({ personId: 'qq:1', topic: '外层线索', window: 'qq:p:1', nextCheckAt: T0 })
        m.lore.add({ personId: 'qq:1', kind: 'meme', text: '外层老梗', scope: 'private', window: 'qq:p:1' })
        store.tx(() => {
          m.journal.add({ kind: 'dream', text: '内层梦境', visibility: 'shareable' })
          m.visual.add({ perceptionId: 10, window: 'qq:p:1', mediaKind: 'image', summary: '内层图片' })
        })
        assert.equal(m.journal.recent().length, 1)
        assert.equal(m.visual.recent().length, 1)
        throw new Error('abort outer')
      })
    }, /abort outer/)

    assert.equal(m.threads.list().length, 0)
    assert.equal(m.lore.list().length, 0)
    assert.equal(m.journal.recent().length, 0)
    assert.equal(m.visual.recent().length, 0)

    // 2) 外层提交、仅内层 SAVEPOINT 回滚：外层保留，内层撤销
    store.tx(() => {
      m.threads.upsert({ personId: 'qq:1', topic: '保留线索', window: 'qq:p:1', nextCheckAt: T0 })
      m.lore.add({ personId: 'qq:1', kind: 'nickname', text: '保留昵称', scope: 'private', window: 'qq:p:1' })
      assert.throws(() => {
        store.tx(() => {
          m.journal.add({ kind: 'monologue', text: '撤销日志' })
          m.visual.add({ perceptionId: 11, window: 'qq:p:1', mediaKind: 'image', summary: '撤销图' })
          throw new Error('abort inner')
        })
      }, /abort inner/)
    })

    assert.deepEqual(m.threads.list().map((x) => x.topic), ['保留线索'])
    assert.deepEqual(m.lore.list().map((x) => x.text), ['保留昵称'])
    assert.equal(m.journal.recent().length, 0)
    assert.equal(m.visual.recent().length, 0)
  } finally {
    m.close()
  }
})

test('snapshots.snapshot() 与损坏恢复后，4 张 v5 新表数据完整保留', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-v5-snap-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const m1 = createMind({ dir, ownerId: 'qq:1', now: () => T0 })
  const th = m1.threads.upsert({ personId: 'qq:1', topic: '去海边旅行', detail: '下周三出发', window: 'qq:p:1', nextCheckAt: T0 + HOUR })
  const lr = m1.lore.add({ personId: 'qq:1', kind: 'moment', text: '一起看跨年烟花', scope: 'private', window: 'qq:p:1', pinned: true })
  const jr = m1.journal.add({ kind: 'bili', text: '收藏了烤布蕾食谱', visibility: 'shareable', sourceRef: 'BV1demo' })
  const vm = m1.visual.add({ perceptionId: 88, window: 'qq:p:1', who: 'qq:1', mediaKind: 'image', summary: '海边日落照片', tags: ['海边', '日落'] })

  const snapPath = m1.snapshot({ keep: 3 })
  assert.ok(snapPath.endsWith('.sqlite'))
  const bytes = m1.backupBytes()
  assert.ok(bytes.length > 0)
  m1.close()

  // 蓄意破坏主库文件，触发 openRecoverableStore 自动从快照恢复
  const dbPath = join(dir, 'mind.sqlite')
  writeFileSync(dbPath, Buffer.from('corrupted-not-a-sqlite-file-1234567890'))

  const probe = openRecoverableStore(dbPath)
  assert.ok(probe.recovered?.snapshot, '损坏主库应从快照自动恢复')
  assert.equal(probe.store.prep('PRAGMA user_version').get()?.user_version, 5)
  probe.store.close()

  // 重新通过 createMind 打开验证 4 张表数据 100% 完好
  const m2 = createMind({ dir, ownerId: 'qq:1', now: () => T0 + 2 * HOUR })
  try {
    assert.deepEqual(m2.threads.due().map((x) => ({ id: x.id, topic: x.topic, detail: x.detail })), [{ id: th.id, topic: '去海边旅行', detail: '下周三出发' }])
    assert.deepEqual(m2.lore.list({ personId: 'qq:1', scopes: ['private'] }).map((x) => ({ id: x.id, text: x.text, pinned: x.pinned })), [{ id: lr.id, text: '一起看跨年烟花', pinned: true }])
    assert.deepEqual(m2.journal.unshared().map((x) => ({ id: x.id, text: x.text, sourceRef: x.sourceRef })), [{ id: jr.id, text: '收藏了烤布蕾食谱', sourceRef: 'BV1demo' }])
    assert.deepEqual(m2.visual.forPerception(88).map((x) => ({ id: x.id, summary: x.summary, tags: x.tags })), [{ id: vm.id, summary: '海边日落照片', tags: ['海边', '日落'] }])
  } finally {
    m2.close()
  }
})
