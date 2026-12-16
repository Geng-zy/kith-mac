// Schema v5 一等数据表访问器：life_threads、shared_lore、inner_journal、visual_memories。
// 纯 SQLite 访问层（无独立内存缓存），天然兼容 store.tx() / SAVEPOINT 回滚与 VACUUM INTO 快照。

import { randomUUID } from 'node:crypto'

/**
 * @typedef {import('../../types/kith-mind.d.ts').MindStoreHandle} MindStoreHandle
 * @typedef {import('../../types/kith-mind.d.ts').MindLifeThread} MindLifeThread
 * @typedef {import('../../types/kith-mind.d.ts').MindSharedLore} MindSharedLore
 * @typedef {import('../../types/kith-mind.d.ts').MindInnerJournalEntry} MindInnerJournalEntry
 * @typedef {import('../../types/kith-mind.d.ts').MindVisualMemory} MindVisualMemory
 */

/** @param {unknown} v @param {string} label */
function reqStr(v, label) {
  const s = String(v ?? '').trim()
  if (!s) throw new Error(`${label} 不能为空`)
  return s
}

/** @param {unknown} v @returns {number | null} */
function toFiniteInt(v) {
  if (v == null || typeof v === 'boolean' || (typeof v === 'string' && !v.trim())) return null
  const n = Number(v)
  return Number.isFinite(n) ? Math.trunc(n) : null
}

/** @param {unknown} limit @param {number} def @param {number} [max] */
function resolveLimit(limit, def, max = 200) {
  if (limit == null || typeof limit === 'boolean' || (typeof limit === 'string' && !limit.trim())) return def
  const n = Number(limit)
  if (!Number.isFinite(n)) return def
  if (n <= 0) return 0
  return Math.min(max, Math.floor(n))
}

/** @param {unknown} raw @returns {Record<string, unknown> | null} */
function parseJsonObj(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? /** @type {Record<string, unknown>} */ (parsed)
      : null
  } catch {
    return null
  }
}

/** @param {unknown} raw @returns {string[]} */
function parseTags(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map((x) => String(x || '').trim()).filter(Boolean) : []
  } catch {
    return []
  }
}

/** @param {Record<string, unknown>} row @returns {MindLifeThread} */
function toThread(row) {
  return {
    id: String(row.id),
    personId: String(row.person_id),
    topic: String(row.topic),
    detail: row.detail == null ? null : String(row.detail),
    status: String(row.status),
    scope: String(row.scope),
    window: String(row.window),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    nextCheckAt: row.next_check_at == null ? null : Number(row.next_check_at),
    lastAskedAt: row.last_asked_at == null ? null : Number(row.last_asked_at),
    meta: parseJsonObj(row.json),
  }
}

/** @param {Record<string, unknown>} row @returns {MindSharedLore} */
function toLore(row) {
  return {
    id: String(row.id),
    personId: String(row.person_id),
    kind: String(row.kind),
    text: String(row.text),
    scope: String(row.scope),
    window: String(row.window),
    at: Number(row.at),
    sourceId: row.source_id == null ? null : Number(row.source_id),
    pinned: Boolean(row.pinned),
  }
}

/** @param {Record<string, unknown>} row @returns {MindInnerJournalEntry} */
function toJournal(row) {
  return {
    id: String(row.id),
    at: Number(row.at),
    kind: String(row.kind),
    text: String(row.text),
    visibility: String(row.visibility),
    sharedAt: row.shared_at == null ? null : Number(row.shared_at),
    sourceRef: row.source_ref == null ? null : String(row.source_ref),
    meta: parseJsonObj(row.json),
  }
}

/** @param {Record<string, unknown>} row @returns {MindVisualMemory} */
function toVisual(row) {
  return {
    id: String(row.id),
    perceptionId: row.perception_id == null ? null : Number(row.perception_id),
    window: String(row.window),
    who: row.who == null ? null : String(row.who),
    mediaKind: String(row.media_kind),
    summary: String(row.summary),
    tags: parseTags(row.tags_json),
    at: Number(row.at),
  }
}

/**
 * 创建 Schema v5 的 4 个一等表访问器：`threads`、`lore`、`journal`、`visual`。
 * @param {{
 *   store: MindStoreHandle,
 *   now: () => number,
 *   canon?: (id: unknown) => string,
 * }} deps
 */
export function createV5Stores({ store, now, canon = (id) => String(id || '') }) {
  /** @param {unknown} id */
  const normPerson = (id) => canon(String(id ?? '').trim())

  // ---------- 1. life_threads：持续生活线索 ----------
  const threads = {
    /**
     * 新增或更新生活线索；未指定 id 时按 (personId, topic) 对 status='open' 线索自动去重更新。
     * @param {{
     *   id?: string,
     *   personId: string,
     *   topic: string,
     *   detail?: string | null,
     *   status?: string,
     *   scope?: string,
     *   window: string,
     *   nextCheckAt?: number | null,
     *   meta?: Record<string, unknown> | null,
     * }} input
     * @returns {MindLifeThread}
     */
    upsert({ id, personId, topic, detail, status, scope, window: win, nextCheckAt, meta }) {
      const pid = normPerson(reqStr(personId, 'personId'))
      const cleanTopic = reqStr(topic, 'topic')
      const cleanWin = reqStr(win, 'window')
      const cleanId = id == null ? '' : String(id).trim()
      const ts = now()

      return store.tx(() => {
        /** @type {Record<string, unknown> | undefined} */
        let existing
        if (cleanId) {
          existing = store.prep('SELECT * FROM life_threads WHERE id = ?').get(cleanId)
        } else {
          const topicKey = cleanTopic.toLowerCase()
          const targetScope = scope !== undefined ? String(scope).trim() : ''
          const openRows = store.prep("SELECT * FROM life_threads WHERE person_id = ? AND status = 'open' ORDER BY updated_at DESC").all(pid)
          existing = openRows.find((r) => {
            if (String(r.topic || '').trim().toLowerCase() !== topicKey) return false
            if (!targetScope) return true
            if (String(r.scope || '').trim() !== targetScope) return false
            return targetScope !== 'group' || String(r.window || '').trim() === cleanWin
          })
        }

        if (existing) {
          const nextDetail = detail !== undefined ? (detail == null ? null : String(detail)) : (existing.detail == null ? null : String(existing.detail))
          const nextStatus = status !== undefined ? (String(status).trim() || String(existing.status)) : String(existing.status)
          const nextScope = scope !== undefined ? (String(scope).trim() || String(existing.scope)) : String(existing.scope)
          const nextCheck = nextCheckAt !== undefined ? toFiniteInt(nextCheckAt) : (existing.next_check_at == null ? null : Number(existing.next_check_at))
          /** @type {string | null} */
          let nextJson = existing.json == null ? null : String(existing.json)
          if (meta !== undefined) {
            if (meta === null) {
              nextJson = null
            } else {
              const prev = parseJsonObj(existing.json)
              nextJson = JSON.stringify(prev ? { ...prev, ...meta } : meta)
            }
          }
          const updated = store.prep(
            'UPDATE life_threads SET person_id = ?, topic = ?, detail = ?, status = ?, scope = ?, window = ?, updated_at = ?, next_check_at = ?, json = ? WHERE id = ? RETURNING *'
          ).get(pid, cleanTopic, nextDetail, nextStatus, nextScope, cleanWin, ts, nextCheck, nextJson, String(existing.id))
          if (!updated) throw new Error('更新生活线索失败')
          return toThread(updated)
        }

        const newId = cleanId || `th:${randomUUID()}`
        const initStatus = String(status || 'open').trim() || 'open'
        const initScope = String(scope || 'private').trim() || 'private'
        const initDetail = detail == null ? null : String(detail)
        const initNextCheck = toFiniteInt(nextCheckAt)
        const initJson = meta == null ? null : JSON.stringify(meta)
        const created = store.prep(
          'INSERT INTO life_threads (id, person_id, topic, detail, status, scope, window, created_at, updated_at, next_check_at, last_asked_at, json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?) RETURNING *'
        ).get(newId, pid, cleanTopic, initDetail, initStatus, initScope, cleanWin, ts, ts, initNextCheck, initJson)
        if (!created) throw new Error('写入生活线索失败')
        return toThread(created)
      })
    },

    /**
     * 查询到期需要跟进的活跃线索（命中 life_threads_due 索引）。
     * @param {{ now?: number, personId?: string, window?: string, scope?: string, limit?: number }} [opts]
     * @returns {MindLifeThread[]}
     */
    due({ now: at, personId, window: win, scope, limit = 20 } = {}) {
      const lim = resolveLimit(limit, 20)
      if (!lim) return []
      const cutoff = toFiniteInt(at) ?? now()
      const clauses = ["status = 'open'", 'next_check_at IS NOT NULL', 'next_check_at <= ?']
      /** @type {unknown[]} */
      const params = [cutoff]
      if (personId != null && String(personId).trim()) {
        clauses.push('person_id = ?')
        params.push(normPerson(personId))
      }
      if (win != null && String(win).trim()) {
        clauses.push('window = ?')
        params.push(String(win).trim())
      }
      if (scope != null && String(scope).trim()) {
        clauses.push('scope = ?')
        params.push(String(scope).trim())
      }
      params.push(lim)
      return store.prep(
        `SELECT * FROM life_threads WHERE ${clauses.join(' AND ')} ORDER BY next_check_at ASC, updated_at DESC LIMIT ?`
      ).all(...params).map(toThread)
    },

    /**
     * 按人/状态/作用域列出线索。
     * @param {{ personId?: string, status?: string, scope?: string, window?: string, limit?: number }} [opts]
     * @returns {MindLifeThread[]}
     */
    list({ personId, status, scope, window: win, limit = 50 } = {}) {
      const lim = resolveLimit(limit, 50)
      if (!lim) return []
      /** @type {string[]} */
      const clauses = []
      /** @type {unknown[]} */
      const params = []
      if (personId != null && String(personId).trim()) {
        clauses.push('person_id = ?')
        params.push(normPerson(personId))
      }
      if (status != null && String(status).trim()) {
        clauses.push('status = ?')
        params.push(String(status).trim())
      }
      if (scope != null && String(scope).trim()) {
        clauses.push('scope = ?')
        params.push(String(scope).trim())
      }
      if (win != null && String(win).trim()) {
        clauses.push('window = ?')
        params.push(String(win).trim())
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')} ` : ''
      params.push(lim)
      return store.prep(
        `SELECT * FROM life_threads ${where}ORDER BY updated_at DESC, created_at DESC LIMIT ?`
      ).all(...params).map(toThread)
    },

    /**
     * 记录已关心/追问，并可选更新下次检查时间。
     * @param {string} id
     * @param {{ now?: number, nextCheckAt?: number | null }} [opts]
     * @returns {MindLifeThread | null}
     */
    markAsked(id, { now: at, nextCheckAt } = {}) {
      const cleanId = String(id ?? '').trim()
      if (!cleanId) return null
      const ts = toFiniteInt(at) ?? now()
      const row = nextCheckAt !== undefined
        ? store.prep('UPDATE life_threads SET last_asked_at = ?, updated_at = ?, next_check_at = ? WHERE id = ? RETURNING *').get(ts, ts, toFiniteInt(nextCheckAt), cleanId)
        : store.prep('UPDATE life_threads SET last_asked_at = ?, updated_at = ? WHERE id = ? RETURNING *').get(ts, ts, cleanId)
      return row ? toThread(row) : null
    },

    /**
     * 结束或变更一条线索状态（非 open 时自动清空 next_check_at）。
     * @param {string} id
     * @param {{ status?: string, detail?: string | null, now?: number }} [opts]
     * @returns {MindLifeThread | null}
     */
    resolve(id, { status = 'done', detail, now: at } = {}) {
      const cleanId = String(id ?? '').trim()
      if (!cleanId) return null
      const ts = toFiniteInt(at) ?? now()
      const nextStatus = String(status || 'done').trim() || 'done'
      const clearCheck = nextStatus !== 'open'
      /** @type {string[]} */
      const sets = ['status = ?', 'updated_at = ?']
      /** @type {unknown[]} */
      const params = [nextStatus, ts]
      if (clearCheck) sets.push('next_check_at = NULL')
      if (detail !== undefined) {
        sets.push('detail = ?')
        params.push(detail == null ? null : String(detail))
      }
      params.push(cleanId)
      const row = store.prep(`UPDATE life_threads SET ${sets.join(', ')} WHERE id = ? RETURNING *`).get(...params)
      return row ? toThread(row) : null
    },
  }

  // ---------- 2. shared_lore：按人+作用域隔离的互称/老梗/雷区/瞬间 ----------
  const lore = {
    /**
     * 新增共同记忆条目；同 (personId, kind, scope, text) 幂等去重。
     * @param {{
     *   id?: string,
     *   personId: string,
     *   kind: string,
     *   text: string,
     *   scope: string,
     *   window: string,
     *   at?: number,
     *   sourceId?: number | null,
     *   pinned?: boolean,
     * }} input
     * @returns {MindSharedLore}
     */
    add({ id, personId, kind, text, scope, window: win, at, sourceId, pinned = false }) {
      const pid = normPerson(reqStr(personId, 'personId'))
      const cleanKind = reqStr(kind, 'kind')
      const cleanText = reqStr(text, 'text')
      const cleanScope = reqStr(scope, 'scope')
      const cleanWin = reqStr(win, 'window')
      const cleanId = id == null ? '' : String(id).trim()
      const ts = toFiniteInt(at) ?? now()
      const srcId = toFiniteInt(sourceId)
      const pinVal = pinned ? 1 : 0

      return store.tx(() => {
        const dup = store.prep(
          'SELECT * FROM shared_lore WHERE person_id = ? AND scope = ? AND window = ? AND kind = ? AND text = ? LIMIT 1'
        ).get(pid, cleanScope, cleanWin, cleanKind, cleanText)
        if (dup) {
          const nextPinned = dup.pinned ? 1 : pinVal
          const nextSource = dup.source_id != null ? Number(dup.source_id) : srcId
          if (nextPinned !== Number(dup.pinned) || nextSource !== (dup.source_id == null ? null : Number(dup.source_id))) {
            const refreshed = store.prep('UPDATE shared_lore SET pinned = ?, source_id = ? WHERE id = ? RETURNING *').get(nextPinned, nextSource, String(dup.id))
            if (!refreshed) throw new Error('更新共同记忆失败')
            return toLore(refreshed)
          }
          return toLore(dup)
        }

        const newId = cleanId || `lr:${randomUUID()}`
        const created = store.prep(
          `INSERT INTO shared_lore (id, person_id, kind, text, scope, window, at, source_id, pinned)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             person_id = excluded.person_id, kind = excluded.kind, text = excluded.text,
             scope = excluded.scope, window = excluded.window, at = excluded.at,
             source_id = excluded.source_id, pinned = excluded.pinned
           RETURNING *`
        ).get(newId, pid, cleanKind, cleanText, cleanScope, cleanWin, ts, srcId, pinVal)
        if (!created) throw new Error('写入共同记忆失败')
        return toLore(created)
      })
    },

    /**
     * 按人/类型/允许作用域/窗口严格过滤列表；显式传入空 scopes 返回空数组（fail-closed）。
     * @param {{ personId?: string, kind?: string, scopes?: string[], window?: string, limit?: number }} [opts]
     * @returns {MindSharedLore[]}
     */
    list({ personId, kind, scopes, window: win, limit = 50 } = {}) {
      const lim = resolveLimit(limit, 50)
      if (!lim) return []
      /** @type {string[]} */
      const clauses = []
      /** @type {unknown[]} */
      const params = []
      if (personId != null && String(personId).trim()) {
        clauses.push('person_id = ?')
        params.push(normPerson(personId))
      }
      if (scopes !== undefined) {
        const allowed = [...new Set((Array.isArray(scopes) ? scopes : []).map((s) => String(s || '').trim()).filter(Boolean))]
        if (!allowed.length) return []
        if (allowed.length === 1) {
          clauses.push('scope = ?')
          params.push(allowed[0])
        } else {
          clauses.push('scope IN (SELECT value FROM json_each(?))')
          params.push(JSON.stringify(allowed))
        }
      }
      if (win != null && String(win).trim()) {
        clauses.push('window = ?')
        params.push(String(win).trim())
      }
      if (kind != null && String(kind).trim()) {
        clauses.push('kind = ?')
        params.push(String(kind).trim())
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')} ` : ''
      params.push(lim)
      return store.prep(
        `SELECT * FROM shared_lore ${where}ORDER BY pinned DESC, at DESC, rowid DESC LIMIT ?`
      ).all(...params).map(toLore)
    },

    /**
     * 按 id 删除单条记录，返回删除行数。
     * @param {string} id
     * @returns {number}
     */
    remove(id) {
      const cleanId = String(id ?? '').trim()
      if (!cleanId) return 0
      return Number(store.prep('DELETE FROM shared_lore WHERE id = ?').run(cleanId).changes)
    },

    /**
     * 按 (personId, kind, 可选 text/scope/window) 删除匹配项；latest=true 时只删最新一条。
     * @param {{ personId: string, kind: string, text?: string, scope?: string, window?: string, latest?: boolean }} opts
     * @returns {number}
     */
    removeMatch({ personId, kind, text, scope, window: win, latest = false }) {
      const pid = normPerson(reqStr(personId, 'personId'))
      const cleanKind = reqStr(kind, 'kind')
      const clauses = ['person_id = ?', 'kind = ?']
      /** @type {unknown[]} */
      const params = [pid, cleanKind]
      if (scope != null && String(scope).trim()) {
        clauses.push('scope = ?')
        params.push(String(scope).trim())
      }
      if (win != null && String(win).trim()) {
        clauses.push('window = ?')
        params.push(String(win).trim())
      }
      if (text != null && String(text).trim()) {
        clauses.push('text = ?')
        params.push(String(text).trim())
      }
      const where = clauses.join(' AND ')
      return store.tx(() => {
        if (latest) {
          const hit = store.prep(`SELECT id FROM shared_lore WHERE ${where} ORDER BY at DESC, rowid DESC LIMIT 1`).get(...params)
          if (!hit) return 0
          return Number(store.prep('DELETE FROM shared_lore WHERE id = ?').run(String(hit.id)).changes)
        }
        return Number(store.prep(`DELETE FROM shared_lore WHERE ${where}`).run(...params).changes)
      })
    },
  }

  // ---------- 3. inner_journal：内心独白与个人生活日志 ----------
  const journal = {
    /**
     * 写入一条个人生活日志 / 内心独白。
     * @param {{
     *   id?: string,
     *   kind: string,
     *   text: string,
     *   visibility?: string,
     *   sourceRef?: string | null,
     *   meta?: Record<string, unknown> | null,
     *   at?: number,
     * }} input
     * @returns {MindInnerJournalEntry}
     */
    add({ id, kind, text, visibility = 'private', sourceRef, meta, at }) {
      const cleanKind = reqStr(kind, 'kind')
      const cleanText = reqStr(text, 'text')
      const vis = String(visibility || 'private').trim() || 'private'
      const cleanId = id == null ? '' : String(id).trim()
      const newId = cleanId || `jr:${randomUUID()}`
      const ts = toFiniteInt(at) ?? now()
      const ref = sourceRef == null ? null : (String(sourceRef).trim() || null)
      const json = meta == null ? null : JSON.stringify(meta)

      const row = store.prep(
        `INSERT INTO inner_journal (id, at, kind, text, visibility, shared_at, source_ref, json)
         VALUES (?, ?, ?, ?, ?, NULL, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           at = excluded.at, kind = excluded.kind, text = excluded.text,
           visibility = excluded.visibility, source_ref = excluded.source_ref, json = excluded.json
         RETURNING *`
      ).get(newId, ts, cleanKind, cleanText, vis, ref, json)
      if (!row) throw new Error('写入内心日志失败')
      return toJournal(row)
    },

    /**
     * 查询近期日志（按 kind 过滤时命中 inner_journal_kind 索引）。
     * @param {{ kind?: string, visibility?: string, since?: number, limit?: number }} [opts]
     * @returns {MindInnerJournalEntry[]}
     */
    recent({ kind, visibility, since, limit = 20 } = {}) {
      const lim = resolveLimit(limit, 20)
      if (!lim) return []
      /** @type {string[]} */
      const clauses = []
      /** @type {unknown[]} */
      const params = []
      if (kind != null && String(kind).trim()) {
        clauses.push('kind = ?')
        params.push(String(kind).trim())
      }
      if (visibility != null && String(visibility).trim()) {
        clauses.push('visibility = ?')
        params.push(String(visibility).trim())
      }
      const sinceAt = toFiniteInt(since)
      if (sinceAt != null) {
        clauses.push('at >= ?')
        params.push(sinceAt)
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')} ` : ''
      params.push(lim)
      return store.prep(
        `SELECT * FROM inner_journal ${where}ORDER BY at DESC, rowid DESC LIMIT ?`
      ).all(...params).map(toJournal)
    },

    /**
     * 查询可分享但尚未分享的条目（严格命中 inner_journal_share 索引）。
     * @param {{ kind?: string, since?: number, limit?: number }} [opts]
     * @returns {MindInnerJournalEntry[]}
     */
    unshared({ kind, since, limit = 20 } = {}) {
      const lim = resolveLimit(limit, 20)
      if (!lim) return []
      const clauses = ["visibility = 'shareable'", 'shared_at IS NULL']
      /** @type {unknown[]} */
      const params = []
      const sinceAt = toFiniteInt(since)
      if (sinceAt != null) {
        clauses.push('at >= ?')
        params.push(sinceAt)
      }
      if (kind != null && String(kind).trim()) {
        clauses.push('kind = ?')
        params.push(String(kind).trim())
      }
      params.push(lim)
      return store.prep(
        `SELECT * FROM inner_journal WHERE ${clauses.join(' AND ')} ORDER BY at DESC, rowid DESC LIMIT ?`
      ).all(...params).map(toJournal)
    },

    /**
     * 标记日志条目已分享（幂等保留首次分享时间）。
     * @param {string} id
     * @param {number} [at]
     * @returns {MindInnerJournalEntry | null}
     */
    markShared(id, at) {
      const cleanId = String(id ?? '').trim()
      if (!cleanId) return null
      const ts = toFiniteInt(at) ?? now()
      const row = store.prep('UPDATE inner_journal SET shared_at = COALESCE(shared_at, ?) WHERE id = ? RETURNING *').get(ts, cleanId)
      return row ? toJournal(row) : null
    },
  }

  // ---------- 4. visual_memories：图片/表情包/视频关键帧视觉摘要 ----------
  const visual = {
    /**
     * 写入一条视觉摘要记录。
     * @param {{
     *   id?: string,
     *   perceptionId?: number | null,
     *   window: string,
     *   who?: string | null,
     *   mediaKind: string,
     *   summary: string,
     *   tags?: string[],
     *   at?: number,
     * }} input
     * @returns {MindVisualMemory}
     */
    add({ id, perceptionId, window: win, who, mediaKind, summary, tags, at }) {
      const cleanWin = reqStr(win, 'window')
      const cleanMedia = reqStr(mediaKind, 'mediaKind')
      const cleanSummary = reqStr(summary, 'summary')
      const cleanId = id == null ? '' : String(id).trim()
      const newId = cleanId || `vm:${randomUUID()}`
      const pid = toFiniteInt(perceptionId)
      const whoVal = who != null && String(who).trim() ? normPerson(who) : null
      const cleanTags = Array.isArray(tags)
        ? [...new Set(tags.map((t) => String(t ?? '').trim()).filter(Boolean))]
        : []
      const tagsJson = cleanTags.length ? JSON.stringify(cleanTags) : null
      const ts = toFiniteInt(at) ?? now()

      const row = store.prep(
        `INSERT INTO visual_memories (id, perception_id, window, who, media_kind, summary, tags_json, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           perception_id = excluded.perception_id, window = excluded.window, who = excluded.who,
           media_kind = excluded.media_kind, summary = excluded.summary, tags_json = excluded.tags_json, at = excluded.at
         RETURNING *`
      ).get(newId, pid, cleanWin, whoVal, cleanMedia, cleanSummary, tagsJson, ts)
      if (!row) throw new Error('写入视觉摘要失败')
      return toVisual(row)
    },

    /**
     * 按窗口/人物/时间查询近期视觉摘要（按 window 查询时命中 visual_memories_window 索引）。
     * @param {{ window?: string, who?: string, since?: number, limit?: number }} [opts]
     * @returns {MindVisualMemory[]}
     */
    recent({ window: win, who, since, limit = 20 } = {}) {
      const lim = resolveLimit(limit, 20)
      if (!lim) return []
      /** @type {string[]} */
      const clauses = []
      /** @type {unknown[]} */
      const params = []
      if (win != null && String(win).trim()) {
        clauses.push('window = ?')
        params.push(String(win).trim())
      }
      if (who != null && String(who).trim()) {
        clauses.push('who = ?')
        params.push(normPerson(who))
      }
      const sinceAt = toFiniteInt(since)
      if (sinceAt != null) {
        clauses.push('at >= ?')
        params.push(sinceAt)
      }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')} ` : ''
      params.push(lim)
      return store.prep(
        `SELECT * FROM visual_memories ${where}ORDER BY at DESC, rowid DESC LIMIT ?`
      ).all(...params).map(toVisual)
    },

    /**
     * 按感知记录 id 查询关联的视觉摘要（命中 visual_memories_perception 索引）。
     * @param {number} perceptionId
     * @returns {MindVisualMemory[]}
     */
    forPerception(perceptionId) {
      const pid = toFiniteInt(perceptionId)
      if (pid == null) return []
      return store.prep(
        'SELECT * FROM visual_memories WHERE perception_id = ? ORDER BY at ASC, rowid ASC'
      ).all(pid).map(toVisual)
    },

    /**
     * 统计指定时间点以来已写入的视觉记忆条数（用于按本地日界线控制每日写入上限）。
     * @param {number} sinceMs
     * @returns {number}
     */
    countSince(sinceMs) {
      const since = toFiniteInt(sinceMs)
      if (since == null) return 0
      const row = store.prep('SELECT COUNT(*) AS n FROM visual_memories WHERE at >= ?').get(since)
      return Number(row?.n || 0)
    },

    /**
     * 在单个窗口内按关键词/标签检索视觉记忆（严格限定 window = ?，绝不跨窗检索）。
     * 命中关键词/标签的记录排在前列，其余按最近时间回退补足；未命中且 matchOnly 为 true 时返回空数组。
     * @param {string} win
     * @param {string[]} [keywords]
     * @param {number} [limit]
     * @param {{ matchOnly?: boolean }} [opts]
     * @returns {MindVisualMemory[]}
     */
    searchForWindow(win, keywords = [], limit = 3, { matchOnly = false } = {}) {
      const cleanWin = String(win || '').trim()
      const lim = resolveLimit(limit, 3)
      if (!cleanWin || !lim) return []
      const rows = store.prep(
        'SELECT * FROM visual_memories WHERE window = ? ORDER BY at DESC, rowid DESC LIMIT 60'
      ).all(cleanWin).map(toVisual)
      if (!rows.length) return []
      const terms = [...new Set(
        (Array.isArray(keywords) ? keywords : [])
          .map((k) => String(k || '').trim().toLowerCase())
          .filter((k) => [...k].length >= 2)
      )].slice(0, 12)
      if (!terms.length) return matchOnly ? [] : rows.slice(0, lim)

      const scored = rows.map((row, idx) => {
        const sumLow = row.summary.toLowerCase()
        const tagsLow = row.tags.map((t) => t.toLowerCase())
        let score = 0
        for (const term of terms) {
          if (tagsLow.some((t) => t.includes(term) || term.includes(t))) score += 2
          else if (sumLow.includes(term)) score += 1
        }
        return { row, score, idx }
      })

      const matched = scored
        .filter((x) => x.score > 0)
        .sort((a, b) => (b.score - a.score) || (b.row.at - a.row.at) || (a.idx - b.idx))
        .map((x) => x.row)
      if (matchOnly) return matched.slice(0, lim)
      if (matched.length >= lim) return matched.slice(0, lim)
      const picked = new Set(matched.map((r) => r.id))
      const fallback = rows.filter((r) => !picked.has(r.id))
      return [...matched, ...fallback].slice(0, lim)
    },
  }

  return { threads, lore, journal, visual }
}
