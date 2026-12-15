import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { MIGRATIONS, SCHEMA, SCHEMA_VERSION, openStore } from '../src/mind/store.js'
import { createMind } from '../src/mind/index.js'

const T0 = Date.UTC(2026, 11, 1, 12, 0, 0)
const DAY = 86_400_000

test('1.1 Schema v1/v2/v3 无损幂等迁移至 v5 并启用 WAL/PRAGMA 与索引命中', (t) => {
  assert.equal(SCHEMA_VERSION, 5)

  // 从 v1 升至 v5
  const dir = mkdtempSync(join(tmpdir(), 'kith-p2c3-schema-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  const f1 = join(dir, 'v1.sqlite')
  const db1 = new DatabaseSync(f1)
  db1.exec(SCHEMA)
  db1.exec('PRAGMA user_version = 1')
  db1.prepare("INSERT INTO perception (at, window, who, dir, text) VALUES (?, 'qq:p:1', 'qq:1', 'in', 'hello')").run(T0)
  db1.prepare("INSERT INTO episodes (id, at, window, gist, strength, stability, status, json) VALUES ('e1', ?, 'qq:p:1', '周六一起去图书馆自习', 0.8, 2, 'live', ?)").run(
    T0,
    JSON.stringify({ kind: 'intention', about: 'qq:1', due: T0 + 3600_000 }),
  )
  db1.prepare("INSERT INTO episodes (id, at, window, gist, strength, stability, status, json) VALUES ('e2', ?, 'qq:p:1', '对方下周考驾照科目三', 0.7, 2, 'live', ?)").run(
    T0,
    JSON.stringify({ kind: 'pending', about: 'qq:1', followup: { asks: 0, nextAt: T0 } }),
  )
  db1.prepare("INSERT INTO versions (kind, at, by, reason, pinned, json) VALUES ('persona', ?, 'owner', 'init', 0, '{}')").run(T0)
  db1.close()

  const s1 = openStore(f1)
  assert.equal(s1.prep('PRAGMA user_version').get()?.user_version, 5)
  assert.equal(s1.prep('PRAGMA foreign_keys').get()?.foreign_keys, 1)
  assert.equal(s1.prep('PRAGMA cache_size').get()?.cache_size, -16000)
  assert.equal(s1.prep('PRAGMA temp_store').get()?.temp_store, 2)
  assert.equal(s1.prep('SELECT text FROM perception WHERE who = ?').get('qq:1')?.text, 'hello')

  const plan = (sql) => JSON.stringify(s1.prep('EXPLAIN QUERY PLAN ' + sql).all())
  assert.match(plan("SELECT window, MAX(at) FROM perception WHERE who = 'qq:1' GROUP BY window"), /perception_who_at/)
  assert.match(plan("SELECT id FROM versions WHERE kind = 'persona' AND id < 99 ORDER BY id DESC LIMIT 10"), /versions_kind_id/)
  assert.match(plan("SELECT * FROM episodes WHERE kind = 'intention' AND status = 'live' AND json_extract(json, '$.done') IS NULL AND json_extract(json, '$.due') BETWEEN 0 AND 9999999999999 ORDER BY json_extract(json, '$.due'), id"), /episodes_intention_due/)
  assert.match(plan("SELECT * FROM episodes WHERE kind = 'pending' AND status = 'live' AND json_extract(json, '$.followup.done') IS NULL ORDER BY at DESC LIMIT 200"), /episodes_pending_followup/)
  assert.match(plan("SELECT * FROM episodes WHERE status = 'live' AND rowid IN (SELECT rowid FROM episodes_fts WHERE episodes_fts MATCH '\"图书馆\"') ORDER BY at DESC, id DESC LIMIT 20 OFFSET 0"), /episodes_fts/)

  s1.checkpoint?.('PASSIVE')
  s1.checkpoint?.('TRUNCATE')
  s1.close()

  // 幂等再次打开 & v3 -> v5 兼容
  const f3 = join(dir, 'v3.sqlite')
  const db3 = new DatabaseSync(f3)
  db3.exec(SCHEMA)
  db3.exec(MIGRATIONS[2])
  db3.exec(MIGRATIONS[3])
  db3.exec('PRAGMA user_version = 3')
  db3.close()
  const s3 = openStore(f3)
  assert.equal(s3.prep('PRAGMA user_version').get()?.user_version, 5)
  s3.close()
})

test('1.2 嵌套 SAVEPOINT 事务与 vectors 内存缓存回滚一致性 + (model, dim) 分桶', () => {
  const m = createMind({ memoryDb: true, ownerId: 'qq:1', now: () => T0 })
  try {
    const store = m._store
    const vecs = m.memory.vectors

    vecs.put('base', 'bge-m3', [1, 0, 0])
    // 外层回滚（含内层 SAVEPOINT 提交）必须一起撤销 DB 和内存缓存
    assert.throws(() => {
      store.tx(() => {
        vecs.put('base', 'bge-m3', [0, 1, 0])
        store.tx(() => {
          vecs.put('nested', 'bge-m3', [0, 0, 1])
        })
        assert.equal(vecs.has('nested', 'bge-m3'), true)
        throw new Error('outer rollback')
      })
    }, /outer rollback/)
    assert.equal(vecs.has('nested', 'bge-m3'), false)
    assert.equal(store.prep('SELECT id FROM vectors WHERE id = ?').get('nested'), undefined)
    // base 必须还原到 [1, 0, 0]
    assert.ok(vecs.search([1, 0, 0], { model: 'bge-m3', limit: 1 })[0].sim > 0.99)

    // 外层提交中仅内层 SAVEPOINT 回滚：保留外层修改，撤掉内层修改
    store.tx(() => {
      vecs.put('outer-ok', 'bge-m3', [1, 0, 0])
      assert.throws(() => {
        store.tx(() => {
          vecs.put('inner-fail', 'bge-m3', [0, 1, 0])
          throw new Error('inner rollback')
        })
      }, /inner rollback/)
    })
    assert.equal(vecs.has('outer-ok', 'bge-m3'), true)
    assert.equal(vecs.has('inner-fail', 'bge-m3'), false)

    // 异构模型 / 维度分桶隔离：不崩溃、不跨维度比较
    vecs.put('other-dim', 'custom-4d', [1, 0, 0, 0])
    const hits3d = vecs.search([1, 0, 0], { limit: 10 })
    assert.ok(hits3d.every((h) => h.id !== 'other-dim'))
    assert.equal(vecs.similarity('outer-ok', 'other-dim'), 0)
  } finally {
    m.close()
  }
})

test('1.3 panel FTS5 路由、批量召回、archive/deletion/linkPerson 优化与 perception 留存裁剪', async () => {
  let nowAt = T0
  const m = createMind({ memoryDb: true, ownerId: 'qq:1', now: () => nowAt, random: () => 0.1 })
  try {
    const e1 = m.memory.insert({ id: 'm:1', at: T0 - 200 * DAY, window: 'qq:g:1', gist: '去年秋天在海边散步', kind: 'event', about: 'qq:2', who: ['qq:2'] })
    const e2 = m.memory.insert({ id: 'm:2', at: T0 - 1000, window: 'qq:g:1', gist: '明天要去图书馆还书', kind: 'intention', about: 'qq:2', who: ['qq:2'], due: T0 + 3600_000 })
    m._store.prep('INSERT INTO links (a, b, kind, weight) VALUES (?, ?, ?, ?)').run(e2, e1, 'cause', 0.9)

    // panel ≥3 字搜索走 FTS5（含 \0 不崩溃），＜3 字走 LIKE
    assert.doesNotThrow(() => m.memory.list({ q: '图书馆\0注入' }))
    const ftsHits = m.memory.list({ q: '图书馆' })
    assert.equal(ftsHits.length, 1)
    assert.equal(ftsHits[0].id, e2)
    const shortHits = m.memory.list({ q: '海边' })
    assert.equal(shortHits.length, 1)
    assert.equal(shortHits[0].id, e1)

    // recall + 联想命中
    const recalled = await m.memory.recall({ cue: '图书馆还书', audienceWindow: 'qq:g:1', limit: 5 })
    assert.ok(recalled.some((x) => x.id === e2))

    // linkPerson 只更新结构化 about/speaker/who，不替换无关文字
    const eTxt = m.memory.insert({ id: 'm:3', at: T0, window: 'qq:p:2', gist: '提到了 "qq:2" 这个字面串', kind: 'event', about: 'qq:2', speaker: 'qq:2', who: ['qq:2', 'qq:3'] })
    m.linkPerson('qq:2', 'qq:20')
    const after = m.memory.row(eTxt)
    assert.equal(after?.data.about, 'qq:20')
    assert.equal(after?.data.speaker, 'qq:20')
    assert.deepEqual(after?.data.who, ['qq:20', 'qq:3'])
    assert.match(after?.gist || '', /"qq:2"/)

    // perception 留存裁剪（180 天）：老于 180 天清理，近期保留；设 0 关闭
    m.perceive({ window: 'qq:p:1', who: 'qq:1', text: 'old line', at: T0 - 200 * DAY })
    m.perceive({ window: 'qq:p:1', who: 'qq:1', text: 'new line', at: T0 - 10 * DAY })
    assert.equal(m.prunePerception(0), 0)
    assert.equal(m.history('qq:p:1').length, 2)
    assert.equal(m.prunePerception(180), 1)
    assert.deepEqual(m.history('qq:p:1').map((x) => x.text), ['new line'])
  } finally {
    m.close()
  }
})
