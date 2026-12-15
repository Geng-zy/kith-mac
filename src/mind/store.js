// 心智核心的数据库：一个 SQLite 文件，放她的全部数据。
// 只依赖 Node 自带的 node:sqlite，不引用 Kith 的任何代码。

import { copyFileSync, mkdirSync, mkdtempSync, existsSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'

/** @type {typeof import('node:sqlite').DatabaseSync | undefined} */
let DatabaseSync
/** @type {unknown} */
let loadError
try { ({ DatabaseSync } = await import('node:sqlite')) } catch (error) { loadError = error }

export const SCHEMA_VERSION = 5

export const SCHEMA = `
  CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, json TEXT NOT NULL);
  -- 感知记录：收到和发出的每条消息原文。msg_id 去重，同一条消息重复投递只记一次。
  CREATE TABLE IF NOT EXISTS perception (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    window TEXT NOT NULL,
    who TEXT NOT NULL,
    dir TEXT NOT NULL,
    text TEXT NOT NULL,
    msg_id TEXT,
    json TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS perception_msg ON perception(window, msg_id) WHERE msg_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS perception_window_at ON perception(window, at);
  -- 经历（情景记忆）。json 里放情绪、来源、可见范围等。
  CREATE TABLE IF NOT EXISTS episodes (
    id TEXT PRIMARY KEY,
    at INTEGER NOT NULL,
    window TEXT,
    gist TEXT NOT NULL,
    detail TEXT,
    strength REAL NOT NULL,
    stability REAL NOT NULL,
    last_recall INTEGER,
    status TEXT NOT NULL DEFAULT 'live',
    json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS episodes_at ON episodes(at);
  -- 经历之间的联系。
  CREATE TABLE IF NOT EXISTS links (a TEXT NOT NULL, b TEXT NOT NULL, kind TEXT NOT NULL, weight REAL NOT NULL, PRIMARY KEY (a, b, kind));
  -- 认识的人（按稳定的 id「平台:账号」，例如 qq:12345、wechat:wxid_x）。
  CREATE TABLE IF NOT EXISTS people (id TEXT PRIMARY KEY, json TEXT NOT NULL);
  -- 版本：人格卡、特质、价值观等每次变化一条。
  CREATE TABLE IF NOT EXISTS versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    at INTEGER NOT NULL,
    by TEXT NOT NULL,
    reason TEXT,
    pinned INTEGER NOT NULL DEFAULT 0,
    json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS versions_kind_at ON versions(kind, at);
  -- 向量（语义检索用）。id 和 episodes.id 对应；text_hash 对不上说明内容改过，要重算。
  CREATE TABLE IF NOT EXISTS vectors (id TEXT PRIMARY KEY, model TEXT NOT NULL, dim INTEGER NOT NULL, text_hash TEXT, vec BLOB NOT NULL);
  -- 删除记录：从备份恢复时先按它再删一遍，删掉的不会复活。
  CREATE TABLE IF NOT EXISTS deletions (id TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (id, kind));
`

// 往后每加一版结构，在这里加一段；老库打开时按顺序补上，数据不动。
/** @type {Record<number, string>} */
export const MIGRATIONS = {
  2: `
    -- 经历的全文检索（trigram 分词，中文也能按字找）。和 episodes 用触发器保持同步。
    CREATE VIRTUAL TABLE IF NOT EXISTS episodes_fts USING fts5(gist, detail, content='episodes', content_rowid='rowid', tokenize='trigram');
    CREATE TRIGGER IF NOT EXISTS episodes_ai AFTER INSERT ON episodes BEGIN
      INSERT INTO episodes_fts(rowid, gist, detail) VALUES (new.rowid, new.gist, coalesce(new.detail, ''));
    END;
    CREATE TRIGGER IF NOT EXISTS episodes_ad AFTER DELETE ON episodes BEGIN
      INSERT INTO episodes_fts(episodes_fts, rowid, gist, detail) VALUES ('delete', old.rowid, old.gist, coalesce(old.detail, ''));
    END;
    CREATE TRIGGER IF NOT EXISTS episodes_au AFTER UPDATE OF gist, detail ON episodes BEGIN
      INSERT INTO episodes_fts(episodes_fts, rowid, gist, detail) VALUES ('delete', old.rowid, old.gist, coalesce(old.detail, ''));
      INSERT INTO episodes_fts(rowid, gist, detail) VALUES (new.rowid, new.gist, coalesce(new.detail, ''));
    END;
    INSERT INTO episodes_fts(episodes_fts) VALUES ('rebuild');
    CREATE INDEX IF NOT EXISTS episodes_status ON episodes(status);
    CREATE INDEX IF NOT EXISTS links_b ON links(b);
    -- 后台要做的事（睡觉时改写记忆、补算向量……）
    CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, at INTEGER NOT NULL, ref TEXT, json TEXT NOT NULL DEFAULT '{}');
    CREATE UNIQUE INDEX IF NOT EXISTS jobs_kind_ref ON jobs(kind, ref) WHERE ref IS NOT NULL;
    -- 每天的模型用量（预算用）
    CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, kind TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, tokens INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind));
  `,
  3: `
    -- 经历的种类和「主要关于谁」直接从 json 里取出来建索引（不存两份，json 改了它们跟着变）：
    -- 每轮要找「要做的事」「惦记的事」「关于眼前这个人的事」，不用再逐行比对文字
    ALTER TABLE episodes ADD COLUMN kind TEXT GENERATED ALWAYS AS (json_extract(json, '$.kind')) VIRTUAL;
    ALTER TABLE episodes ADD COLUMN about TEXT GENERATED ALWAYS AS (json_extract(json, '$.about')) VIRTUAL;
    CREATE INDEX IF NOT EXISTS episodes_kind ON episodes(kind, status, at);
    CREATE INDEX IF NOT EXISTS episodes_about ON episodes(about, status, at);
  `,
  4: `
    -- 补全感知表按人/按时间检索与版本历史 (kind, id) 复合索引
    CREATE INDEX IF NOT EXISTS perception_who_at ON perception(who, at);
    CREATE INDEX IF NOT EXISTS perception_at ON perception(at);
    CREATE INDEX IF NOT EXISTS versions_kind_id ON versions(kind, id);
    -- 提醒到期与待追问部分表达式索引：消除热路径全表 json_extract 扫描与排序，同时不影响通用 episodes_kind 计划
    CREATE INDEX IF NOT EXISTS episodes_intention_due
      ON episodes(kind, status, json_extract(json, '$.due'), id)
      WHERE json_extract(json, '$.done') IS NULL;
    CREATE INDEX IF NOT EXISTS episodes_intention_open
      ON episodes(kind, status, at DESC)
      WHERE json_extract(json, '$.done') IS NULL;
    CREATE INDEX IF NOT EXISTS episodes_pending_followup
      ON episodes(kind, status, at DESC)
      WHERE json_extract(json, '$.followup.done') IS NULL;
  `,
  5: `
    -- 持续生活线索：考试、项目、追番、出差、生病、约定等跨天跟进事项
    CREATE TABLE IF NOT EXISTS life_threads (
      id TEXT PRIMARY KEY,
      person_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      detail TEXT,
      status TEXT NOT NULL DEFAULT 'open',
      scope TEXT NOT NULL DEFAULT 'private',
      window TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      next_check_at INTEGER,
      last_asked_at INTEGER,
      json TEXT
    );
    CREATE INDEX IF NOT EXISTS life_threads_due ON life_threads(status, next_check_at);
    CREATE INDEX IF NOT EXISTS life_threads_person ON life_threads(person_id, status);

    -- 共同经历与分寸边界：按人+作用域隔离的互称、老梗、雷区、共同瞬间、心结、矛盾
    CREATE TABLE IF NOT EXISTS shared_lore (
      id TEXT PRIMARY KEY,
      person_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      text TEXT NOT NULL,
      scope TEXT NOT NULL,
      window TEXT NOT NULL,
      at INTEGER NOT NULL,
      source_id INTEGER,
      pinned INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS shared_lore_person ON shared_lore(person_id, scope, kind);
    CREATE INDEX IF NOT EXISTS shared_lore_window ON shared_lore(window, kind);

    -- 内心独白与个人生活日志：梦境、自主刷 B 站、饮食、创作成果等（区分 private / shareable 与已分享状态）
    CREATE TABLE IF NOT EXISTS inner_journal (
      id TEXT PRIMARY KEY,
      at INTEGER NOT NULL,
      kind TEXT NOT NULL,
      text TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'private',
      shared_at INTEGER,
      source_ref TEXT,
      json TEXT
    );
    CREATE INDEX IF NOT EXISTS inner_journal_share ON inner_journal(visibility, shared_at, at);
    CREATE INDEX IF NOT EXISTS inner_journal_kind ON inner_journal(kind, at);

    -- 视觉摘要记忆：图片、表情包、视频关键帧的一句话摘要（供多模态视觉回忆使用）
    CREATE TABLE IF NOT EXISTS visual_memories (
      id TEXT PRIMARY KEY,
      perception_id INTEGER,
      window TEXT NOT NULL,
      who TEXT,
      media_kind TEXT NOT NULL,
      summary TEXT NOT NULL,
      tags_json TEXT,
      at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS visual_memories_window ON visual_memories(window, at);
    CREATE INDEX IF NOT EXISTS visual_memories_perception ON visual_memories(perception_id);
  `,
}

/** episodes 里由 json 算出来的列：原样放回一行时要跳过（不能直接写）。 */
export const GENERATED_COLUMNS = { episodes: new Set(['kind', 'about']) }

/**
 * 打开（或新建）心智数据库。
 * @param {string} file 数据库路径；':memory:' 用于测试
 */
export function openStore(file) {
  if (!DatabaseSync) throw new Error('这个 Node 没有 node:sqlite：' + (loadError instanceof Error ? loadError.message : '未知原因'))
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  try {
    return initialize(db, file)
  } catch (error) {
    db.close()
    throw error
  }
}

/** @param {import('node:sqlite').DatabaseSync} db */
function assertFts5(db) {
  let row
  try {
    row = db.prepare("SELECT sqlite_compileoption_used('ENABLE_FTS5') AS ok").get()
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    // 损坏库交给 openRecoverableStore 处理，不能误报成 FTS5 缺失。
    if (/not a database|malformed|corrupt/i.test(msg)) throw error
    throw new Error('当前 Node 的 SQLite 没有 FTS5，心智记忆无法启动；请使用自带 FTS5 的 Node 24+。' + (msg ? '（' + msg + '）' : ''))
  }
  if (!row || !Number(row.ok)) throw new Error('当前 Node 的 SQLite 没有启用 FTS5，心智记忆无法启动；请使用自带 FTS5 的 Node 24+。')
}

/** @param {import('node:sqlite').DatabaseSync} db @param {string} file */
function initialize(db, file) {
  assertFts5(db)
  db.exec('PRAGMA busy_timeout = 2000; PRAGMA foreign_keys = ON; PRAGMA cache_size = -16000; PRAGMA temp_store = MEMORY;')
  const version = Number(db.prepare('PRAGMA user_version').get()?.user_version || 0)
  if (version > SCHEMA_VERSION) {
    throw new Error(`心智数据库版本 ${version} 比插件新，保留原库不动`)
  }
  if (file !== ':memory:') verify(db)
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL')
  if (version < SCHEMA_VERSION) {
    db.exec('BEGIN IMMEDIATE')
    try {
      if (version < 1) db.exec(SCHEMA)
      for (let v = Math.max(2, version + 1); v <= SCHEMA_VERSION; v++) db.exec(MIGRATIONS[v])
      db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return wrap(db, file)
}

/** @param {import('node:sqlite').DatabaseSync} db */
function verify(db) {
  const rows = db.prepare('PRAGMA quick_check').all()
  if (rows.length !== 1 || Object.values(rows[0])[0] !== 'ok') {
    throw Object.assign(new Error('SQLite 完整性检查失败'), { errcode: 11 })
  }
}

/** 只在 SQLite 明确报告损坏时恢复，保留原库和 WAL 以便检查。 @param {string} file */
export function openRecoverableStore(file) {
  try { return { store: openStore(file), recovered: null } }
  catch (error) {
    const errCode = error && typeof error === 'object' && 'errcode' in error ? Number(error.errcode) : 0
    if (file === ':memory:' || !DatabaseSync || ![11, 26].includes(errCode & 255)) throw error
    const dir = dirname(file)
    const snapshots = join(dir, 'snapshots')
    const candidates = existsSync(snapshots) ? readdirSync(snapshots).filter((name) => /^mind-.*\.sqlite$/.test(name)).sort().reverse() : []
    for (const name of candidates) {
      const candidate = join(snapshots, name)
      /** @type {import('node:sqlite').DatabaseSync | undefined} */
      let db
      try {
        db = new DatabaseSync(candidate, { readOnly: true })
        const version = Number(db.prepare('PRAGMA user_version').get()?.user_version || 0)
        if (version < 1 || version > SCHEMA_VERSION) continue
        verify(db)
        db.prepare('SELECT key FROM kv LIMIT 1').get()
      } catch { continue }
      finally { db?.close() }
      const saved = mkdtempSync(join(dir, 'recovery-'))
      const staging = join(saved, 'validated.sqlite')
      copyFileSync(candidate, staging)
      copyFileSync(file, join(saved, basename(file)))
      for (const suffix of ['-wal', '-shm']) {
        if (existsSync(file + suffix)) renameSync(file + suffix, join(saved, basename(file) + suffix))
      }
      renameSync(staging, file)
      return { store: openStore(file), recovered: { snapshot: name, original: saved } }
    }
    throw error
  }
}

/** @param {import('node:sqlite').DatabaseSync} db @param {string} file */
function wrap(db, file) {
  /** @type {Map<string, import('node:sqlite').StatementSync>} */
  const stmt = new Map()
  /** @param {string} sql @returns {import('../../types/kith-mind.d.ts').MindStmt} */
  const prep = (sql) => {
    let s = stmt.get(sql)
    if (!s) { s = db.prepare(sql); stmt.set(sql, s) }
    return /** @type {import('../../types/kith-mind.d.ts').MindStmt} */ (/** @type {unknown} */ (s))
  }
  /** @template T @param {string} text @param {T} fallback @returns {T} */
  const parse = (text, fallback) => {
    try { return /** @type {T} */ (JSON.parse(text)) } catch { return fallback }
  }

  const CHECKPOINT_MODES = new Set(['PASSIVE', 'FULL', 'RESTART', 'TRUNCATE'])
  /** @param {'PASSIVE' | 'FULL' | 'RESTART' | 'TRUNCATE'} [mode] */
  function checkpoint(mode = 'PASSIVE') {
    if (file === ':memory:' || !CHECKPOINT_MODES.has(mode)) return
    try { db.exec(`PRAGMA wal_checkpoint(${mode})`) } catch {}
  }

  /** @param {string} target */
  function snapshot(target) {
    if (existsSync(target)) throw new Error('快照文件已存在：' + target)
    mkdirSync(dirname(target), { recursive: true })
    checkpoint('TRUNCATE')
    db.prepare('VACUUM INTO ?').run(target)
    return target
  }

  let txDepth = 0
  let savepointSeq = 0
  /** @type {Array<() => void>} */
  const txHooks = []

  return {
    file,
    db,
    prep,

    /** 注册当前事务回滚时需要撤销的副作用（按 LIFO 顺序执行，兼容 SAVEPOINT 嵌套回滚）。 @param {() => void} fn */
    onRollback(fn) {
      if (txDepth > 0 && typeof fn === 'function') txHooks.push(fn)
    },

    /** 在一个事务里执行；支持通过 SAVEPOINT 安全嵌套，出错回滚当前层及关联内存回调。 @template T @param {() => T} fn @returns {T} */
    tx(fn) {
      if (txDepth === 0) {
        db.exec('BEGIN IMMEDIATE')
        txDepth = 1
        try {
          const out = fn()
          db.exec('COMMIT')
          txHooks.length = 0
          txDepth = 0
          return out
        } catch (error) {
          txDepth = 0
          try { db.exec('ROLLBACK') } catch {}
          while (txHooks.length) {
            const undo = txHooks.pop()
            try { undo?.() } catch {}
          }
          throw error
        }
      }
      const sp = `ab_sp_${++savepointSeq}`
      const mark = txHooks.length
      db.exec(`SAVEPOINT ${sp}`)
      txDepth++
      try {
        const out = fn()
        db.exec(`RELEASE SAVEPOINT ${sp}`)
        txDepth--
        return out
      } catch (error) {
        txDepth--
        try {
          db.exec(`ROLLBACK TO SAVEPOINT ${sp}`)
          db.exec(`RELEASE SAVEPOINT ${sp}`)
        } catch {}
        while (txHooks.length > mark) {
          const undo = txHooks.pop()
          try { undo?.() } catch {}
        }
        throw error
      }
    },

    /** @template [T=unknown] @param {string} key @param {T} [fallback] @returns {T} */
    get(key, fallback = /** @type {T} */ (null)) {
      const row = /** @type {{ json?: string } | undefined} */ (prep('SELECT json FROM kv WHERE key = ?').get(key))
      return row && typeof row.json === 'string' ? parse(row.json, fallback) : fallback
    },
    /** @param {string} key @param {unknown} value */
    set(key, value) {
      prep('INSERT INTO kv (key, json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json').run(key, JSON.stringify(value))
    },
    /** @param {string} key */
    del(key) {
      prep('DELETE FROM kv WHERE key = ?').run(key)
    },

    /** 完整性检查；坏了返回错误说明，好的返回 null。 */
    check() {
      try {
        const row = db.prepare('PRAGMA integrity_check').get()
        const v = row && Object.values(row)[0]
        return v === 'ok' ? null : String(v)
      } catch (error) {
        return error instanceof Error ? error.message : String(error)
      }
    },

    /** WAL 检查点维护，防止 WAL 无限增长或备份漏帧。 */
    checkpoint,

    /** 在线快照：开着也能安全地备一份。 */
    snapshot,

    /**
     * 整个数据库的一份完整字节（给外部备份打包用）。
     * 通过 SQLite 生成独立快照，即使别的连接正在读写，也能包含当前已提交的 WAL 内容。
     */
    bytes() {
      if (file === ':memory:') throw new Error('内存数据库没有文件')
      const dir = mkdtempSync(join(tmpdir(), 'kith-mind-backup-'))
      try { return readFileSync(snapshot(join(dir, 'mind.sqlite'))) }
      finally { rmSync(dir, { recursive: true, force: true }) }
    },

    close() {
      checkpoint('TRUNCATE')
      try { db.close() } catch {}
    },
  }
}
