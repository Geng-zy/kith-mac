// 面板核心接口：概览/用量/保存、命令与提示词、日志、变更说明、工作区搬家等。
// 合并原因：panel-core 与 panel-misc 同源（都是「面板自身的接口」），各 40/53 行、都只被 host/routes.js 引用一次。
// 守护：test/host-routes.test.js + test/fixtures/host-routes.json 逐条比对。

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validMemberFilter } from '../core/member-filter.js'
import { applyPluginUpdate, checkPluginUpdate } from '../core/update.js'

// 面板核心：概览、用量、保存设置、调试会话和首次向导完成。

/** @param {unknown} error */
const errMsg = (error) => (error instanceof Error ? error.message : String(error))

/**
 * @typedef {import('../../types/kith-core.d.ts').ConfigObject} PanelConfig
 * @typedef {{
 *   route: (path: string, fn: (req: unknown) => Promise<unknown>) => void,
 *   readBody: (req: unknown) => Promise<Record<string, unknown>>,
 *   query: (req: unknown) => Record<string, string | undefined>,
 *   getConfig: () => PanelConfig,
 *   setConfig: (cfg: PanelConfig) => unknown,
 *   overview: () => Promise<Record<string, unknown>>,
 *   usageReport: (opt: { range: string }) => Record<string, unknown>,
 *   applyPanelSave: (d: Record<string, unknown>) => Promise<{ message?: string }>,
 *   mergeFromPanel: unknown,
 *   clearReasoningCache: () => void,
 *   clearVisionCache: () => void,
 *   startWatchdog: () => void,
 *   qq: { ready: () => boolean },
 *   log: { info: (...a: unknown[]) => void },
 *   hub: { ensureDebugSession: () => Promise<unknown> },
 * }} PanelCoreDeps
 * @param {PanelCoreDeps} deps
 */
export function registerPanelCoreRoutes({
  route, readBody, query, getConfig, setConfig, overview, usageReport, applyPanelSave, mergeFromPanel,
  clearReasoningCache, clearVisionCache, startWatchdog, qq, log, hub,
}) {
  /** @type {Promise<Record<string, unknown>> | null} */
  let pendingOverview = null
  const sharedOverview = () => {
    if (pendingOverview) return pendingOverview
    const job = (async () => overview())().finally(() => {
      if (pendingOverview === job) pendingOverview = null
    })
    pendingOverview = job
    return job
  }
  route('/state', async () => sharedOverview())
  route('/usage', async (req) => ({ ok: true, ...usageReport({ range: query(req).range || '7' }) }))

  route('/save', async (req) => {
    const body = await readBody(req)
    if (body && Object.hasOwn(body, 'memberFilter') && !validMemberFilter(body.memberFilter)) {
      pendingOverview = null
      return { ...(await overview()), ok: false, code: 'invalid_member_filter', message: '成员触发限制格式不正确，未保存任何改动' }
    }
    const saved = await applyPanelSave({
      body,
      getConfig,
      setConfig,
      mergeFromPanel,
      clearReasoningCache,
      clearVisionCache,
      startWatchdog,
      qq,
      log,
      hub,
    })
    pendingOverview = null
    return { ...(await overview()), message: saved.message }
  })

  route('/debug/session', async () => {
    try { return await hub.ensureDebugSession() } catch (error) { return { ok: false, message: errMsg(error) } }
  })

  route('/setup/done', async (req) => {
    const cfg = getConfig()
    const body = await readBody(req)
    if (!cfg.botQQ || !cfg.ownerQQ || cfg.botQQ === cfg.ownerQQ) return { ok: false, message: '先填好不同的机器人 QQ 和你的 QQ' }
    if (body.existingConnection && !(cfg.enabled && qq.ready())) return { ok: false, message: 'QQ 网关还没通过机器人号核对，请先连接并核对后再进入面板' }
    setConfig({ ...cfg, setupDone: true })
    log.info('首次使用向导完成')
    pendingOverview = null
    return { ...(await overview()), message: '设置完成，大肥鱼可以上线啦' }
  })
}
// 面板杂项路由：日志、命令清单、更新说明、群/好友名称和工作区搬家。
// 这些只读或单一副作用入口从 host.js 拆出，避免宿主继续堆路由。


/**
 * @typedef {{
 *   route: (path: string, fn: (req: unknown) => Promise<unknown>) => void,
 *   readBody: (req: unknown) => Promise<Record<string, unknown>>,
 *   query: (req: unknown) => Record<string, string | undefined>,
 *   logger: { recent: (n: number, filter: { level: string, area: string }) => unknown[] },
 *   mods: { commands: () => unknown },
 *   commandList: (cmds: unknown) => unknown[],
 *   root: string,
 *   version: string,
 *   changelogSection: (text: string, version: string) => unknown,
 *   getConfig: () => PanelConfig,
 *   qq: { ready: () => boolean },
 *   onebot: { call: (action: string, params: Record<string, unknown>, opts: Record<string, unknown>) => Promise<unknown> },
 *   moveWorkspace: (from: string, to: unknown) => { ok: boolean, message?: string },
 *   workspaceDirOf: (cfg: PanelConfig) => string,
 *   log: { info: (...a: unknown[]) => void },
 * }} PanelMiscDeps
 * @param {PanelMiscDeps} deps
 */
export function registerPanelMiscRoutes({
  route, readBody, query, logger, mods, commandList, root, version, changelogSection,
  getConfig, qq, onebot, moveWorkspace, workspaceDirOf, log,
}) {
  route('/logs', async (req) => {
    const q = query(req)
    return { ok: true, entries: logger.recent(Number(q.limit) || 300, { level: q.level || '', area: q.area || '' }) }
  })

  route('/commands', async () => ({ ok: true, list: commandList(mods.commands()) }))

  route('/access/chat-names', async () => {
    const cfg = getConfig()
    /** @param {string} action @param {string} idKey @param {string} nameKey @param {'private' | 'groups'} kind */
    const namesOf = async (action, idKey, nameKey, kind) => {
      if (!cfg.allow[kind].length || !qq.ready()) return {}
      const bot = cfg.botQQ
      try {
        const rows = await onebot.call(action, {}, { wsOnly: true, timeoutMs: 2500 })
        if (getConfig().botQQ !== bot || !qq.ready()) return {}
        const allowed = new Set(cfg.allow[kind])
        return Object.fromEntries((Array.isArray(rows) ? rows : []).flatMap((/** @type {Record<string, unknown>} */ row) => {
          const id = String(row?.[idKey] ?? '')
          const name = String(row?.[nameKey] ?? '').trim().slice(0, 100)
          return name && allowed.has(id) ? [[id, name]] : []
        }))
      } catch { return {} }
    }
    const [privates, groups] = await Promise.all([
      namesOf('get_friend_list', 'user_id', 'nickname', 'private'),
      namesOf('get_group_list', 'group_id', 'group_name', 'groups'),
    ])
    return { ok: true, private: privates, groups }
  })

  route('/changelog', async () => {
    let text = ''
    try { text = readFileSync(join(root, 'CHANGELOG.md'), 'utf8') } catch {}
    return { ok: true, version, notes: changelogSection(text, version) }
  })

  route('/update/check', async (req) => {
    const body = await readBody(req).catch(() => /** @type {Record<string, unknown>} */ ({}))
    const cfgMirror = /** @type {{ update?: { mirror?: unknown } }} */ (getConfig()).update?.mirror
    try {
      return await checkPluginUpdate({ root, currentVersion: version, mirror: body.mirror ?? cfgMirror })
    } catch (error) {
      return { ok: false, message: errMsg(error) }
    }
  })

  route('/update/apply', async (req) => {
    const body = await readBody(req).catch(() => /** @type {Record<string, unknown>} */ ({}))
    const cfgMirror = /** @type {{ update?: { mirror?: unknown } }} */ (getConfig()).update?.mirror
    try {
      const result = await applyPluginUpdate({ root, currentVersion: version, mirror: body.mirror ?? cfgMirror })
      if (result.ok && 'updated' in result && result.updated) log.info(result.message)
      return result
    } catch (error) {
      return { ok: false, message: errMsg(error) }
    }
  })

  route('/workspace/move', async (req) => {
    const r = moveWorkspace(workspaceDirOf(getConfig()), (await readBody(req)).to)
    if (r.ok) log.info(r.message)
    return r
  })
}

/**
 * 面板核心接口的统一入口：先核心（概览/用量/保存/命令/日志/变更/搬家），再杂项。
 * 顺序与拆分前 src/host/routes.js 一致。
 * @param {PanelCoreDeps & PanelMiscDeps} d
 */
export function registerPanelRoutes(d) {
  registerPanelCoreRoutes({
    route: d.route, readBody: d.readBody, query: d.query, getConfig: d.getConfig, setConfig: d.setConfig,
    overview: d.overview, usageReport: d.usageReport, applyPanelSave: d.applyPanelSave, mergeFromPanel: d.mergeFromPanel,
    clearReasoningCache: d.clearReasoningCache, clearVisionCache: d.clearVisionCache, startWatchdog: d.startWatchdog,
    qq: d.qq, log: d.log, hub: d.hub,
  })
  registerPanelMiscRoutes({
    route: d.route, readBody: d.readBody, query: d.query, logger: d.logger, mods: d.mods,
    commandList: d.commandList, root: d.root, version: d.version, changelogSection: d.changelogSection,
    getConfig: d.getConfig, qq: d.qq, onebot: d.onebot, moveWorkspace: d.moveWorkspace,
    workspaceDirOf: d.workspaceDirOf, log: d.log,
  })
}
