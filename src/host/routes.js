// 面板路由的唯一注册点：host.js 只把依赖递进来，不关心具体有哪些页面。
// 拆出来的目的：host.js 是组合根，路由表属于「对外接口面」，两者分开才不会越滚越大。
// 契约：所有路径都在 /kith/api 前缀下、返回字段不变（docs/REFACTOR-PLAN.md §1.1 第 4 条）。
// 守护：test/host-routes.test.js 用 test/fixtures/host-routes.json 锁住整张路由表。

import { mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'

import { registerKnowledgeRoutes } from '../features/knowledge-routes.js'
import { registerPanelRoutes } from '../features/panel-routes.js'
import { registerMindRoutes } from '../features/mind-routes.js'
import { registerModelRoutes } from '../features/model-routes.js'
import { registerBackupRoutes } from '../features/backup-routes.js'
import { registerHostRoutes } from '../features/host-routes.js'
import { registerMiscRoutes } from '../features/misc-routes.js'
import { registerModuleRoutes } from '../features/module-routes.js'
import { createRuntimeInventory } from '../features/runtime-inventory.js'
import { registerRuntimeRoutes } from '../features/runtime-routes.js'
import { createLocalInstaller } from '../mind-adapter/install.js'

/**
 * @typedef {Parameters<typeof registerKnowledgeRoutes>[0]['route']
 *   & Parameters<typeof registerPanelRoutes>[0]['route']
 *   & Parameters<typeof registerMindRoutes>[0]['route']
 *   & Parameters<typeof registerModelRoutes>[0]['route']
 *   & Parameters<typeof registerBackupRoutes>[0]['route']
 *   & Parameters<typeof registerMiscRoutes>[0]['route']
 *   & Parameters<typeof registerHostRoutes>[0]['route']
 *   & Parameters<typeof registerModuleRoutes>[0]['route']
 *   & Parameters<typeof registerRuntimeRoutes>[0]['route']} AllRouteFn
 * @typedef {import('../../types/kith-core.d.ts').ConfigObject} ConfigObject
 * @typedef {ReturnType<typeof import('./http.js').createHttpKit>} HttpKit
 * @typedef {Parameters<typeof registerKnowledgeRoutes>[0]['knowledge']} KnowledgeDep
 * @typedef {NonNullable<Parameters<typeof registerBackupRoutes>[0]['remote']>} RemoteBackupDeps
 * @typedef {Parameters<typeof registerPanelRoutes>[0] & Parameters<typeof registerMindRoutes>[0] & Parameters<typeof registerModelRoutes>[0] & Parameters<typeof registerMiscRoutes>[0] & Parameters<typeof registerModuleRoutes>[0] & Parameters<typeof registerHostRoutes>[0]} SubRouteDeps
 * @param {object} d
 * @param {AllRouteFn} d.route 单条路由注册（带 effect）
 * @param {HttpKit} d.http createHttpKit 的产物：{ send, readBody, readRaw, query }
 * @param {() => ConfigObject} d.getConfig
 * @param {(next: unknown) => ConfigObject} d.setConfig
 * @param {() => ReturnType<typeof import('./mind.js').createMind>} d.getMind 心智核心实例（可能还没起来）
 * @param {SubRouteDeps['hub']} d.hub 聊天中枢
 * @param {SubRouteDeps['ctx']} d.ctx DSH 上下文（模型路由要用）
 * @param {SubRouteDeps['onebot']} d.onebot QQ 网关
 * @param {SubRouteDeps['qq']} d.qq QQ 平台对象
 * @param {SubRouteDeps['channels']} d.channels 渠道管理器
 * @param {SubRouteDeps['mods'] & { use?: (id: string) => unknown }} d.mods 模块内核
 * @param {SubRouteDeps['bridge']} d.bridge 宿主联动
 * @param {SubRouteDeps['local']} d.local 本地接口
 * @param {KnowledgeDep} d.knowledge 知识库
 * @param {import('../../types/kith-core.d.ts').Logger} d.log 日志
 * @param {import('../../types/kith-core.d.ts').LoggerFactory} d.logger 日志器
 * @param {string} d.trashDir
 * @param {SubRouteDeps['overview']} d.overview
 * @param {SubRouteDeps['usageReport']} d.usageReport
 * @param {SubRouteDeps['applyPanelSave']} d.applyPanelSave
 * @param {(cfg: ConfigObject, patch: Record<string, unknown>) => ConfigObject} d.mergeFromPanel
 * @param {SubRouteDeps['clearReasoningCache']} d.clearReasoningCache
 * @param {SubRouteDeps['clearVisionCache']} d.clearVisionCache
 * @param {SubRouteDeps['startWatchdog']} d.startWatchdog
 * @param {SubRouteDeps['commandList']} d.commandList
 * @param {string} d.root
 * @param {string} d.version
 * @param {SubRouteDeps['changelogSection']} d.changelogSection
 * @param {SubRouteDeps['moveWorkspace']} d.moveWorkspace
 * @param {SubRouteDeps['workspaceDirOf']} d.workspaceDirOf
 * @param {SubRouteDeps['shortRef']} d.shortRef
 * @param {SubRouteDeps['parsePerson']} d.parsePerson
 * @param {string} d.legacyPlatform
 * @param {SubRouteDeps['readPersona']} d.readPersona
 * @param {SubRouteDeps['savePersona']} d.savePersona
 * @param {SubRouteDeps['listPersonas']} d.listPersonas
 * @param {SubRouteDeps['deletePersona']} d.deletePersona
 * @param {SubRouteDeps['listProviderModels']} d.listProviderModels
 * @param {SubRouteDeps['listModels']} d.listModels
 * @param {SubRouteDeps['askModel']} d.askModel
 * @param {SubRouteDeps['dataDir']} d.dataDir
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['getJob']} d.getBackupJob
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['setJob']} d.setBackupJob
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['listBackups']} d.listBackups
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['pendingRestore']} d.pendingRestore
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['pendingSessions']} d.pendingSessions
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['pendingModules']} d.pendingModules
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['inspectBackup']} d.inspectBackup
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['createBackup']} d.createBackup
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['stageReceivedBackup']} d.stageReceivedBackup
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['stageRestore']} d.stageRestore
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['cancelRestore']} d.cancelRestore
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['retryPendingSessions']} d.retryPendingSessions
 * @param {NonNullable<Parameters<typeof registerBackupRoutes>[0]['backup']>['cancelPendingSessions']} d.cancelPendingSessions
 * @param {RemoteBackupDeps['getPushJob']} d.getPushJob
 * @param {RemoteBackupDeps['nextAt']} d.nextPushAt
 * @param {RemoteBackupDeps['doPush']} d.doPush
 * @param {RemoteBackupDeps['cancelPush']} d.cancelPush
 * @param {RemoteBackupDeps['listWebdavBackups']} d.listWebdavBackups
 * @param {RemoteBackupDeps['downloadWebdavBackup']} d.downloadWebdavBackup
 * @param {SubRouteDeps['backgroundText']} d.backgroundText
 * @param {SubRouteDeps['workspaceList']} d.workspaceList
 * @param {SubRouteDeps['normalizeWorkspace']} d.normalizeWorkspace
 * @param {SubRouteDeps['localAudioFile']} d.localAudioFile
 * @param {SubRouteDeps['localImageBuffer']} d.localImageBuffer
 * @param {SubRouteDeps['avatarFile']} d.avatarFile
 * @param {SubRouteDeps['avatarInfo']} d.avatarInfo
 * @param {SubRouteDeps['mimeOf']} d.mimeOf
 * @param {SubRouteDeps['ensureDir']} d.ensureDir
 * @param {SubRouteDeps['community']} d.community
 * @param {SubRouteDeps['parseCommand']} d.parseCommand
 * @param {SubRouteDeps['apiVersion']} d.apiVersion
 */
export function registerAllRoutes(d) {
  const {
    route, http, getConfig, setConfig, getMind, hub, ctx, onebot, qq, channels, mods, bridge, local, knowledge,
    log, logger,
  } = d
  const { send, readBody, readRaw, query } = http
  /** @param {unknown} req @param {number} [max] */
  const readBodyU = (req, max) => readBody(/** @type {import('./http.js').HttpReq} */ (req), max)
  /** @param {unknown} req @param {number} max */
  const readRawU = (req, max) => readRaw(/** @type {import('./http.js').HttpReq} */ (req), max)
  /** @param {unknown} req */
  const queryU = (req) => query(/** @type {import('./http.js').HttpReq} */ (req))
  /** @param {unknown} res @param {number} code @param {unknown} body @param {string} [type] */
  const sendU = (res, code, body, type) => send(/** @type {import('./http.js').HttpRes} */ (res), code, body, type)

  /** @param {string} dir */
  const openFolder = (dir) => {
    mkdirSync(dir, { recursive: true })
    const opener = 'open'
    // 子进程起不来是以 error 事件抛的，没人听就是未捕获异常，会把 DSH 整个带走（#135）
    return new Promise((resolve) => {
      const child = spawn(opener, [dir], { detached: true, stdio: 'ignore' })
      child.once('error', (error) => resolve({ ok: false, message: `打不开文件夹：${dir}（${error.message}）` }))
      child.once('spawn', () => { child.unref(); resolve({ ok: true, message: '打开了' }) })
    })
  }

  // 备份：文件里有账号凭证，只存在本机文件夹，不提供网页下载
  // 心智核心的库：本地备份、云备份（包括「仅配置」）都要带一份完整的
  const captureMind = () => {
    const mind = getMind()
    return mind ? () => mind.backupFiles() : null
  }
  /** @param {(req: unknown) => Promise<unknown> | unknown} run @returns {(req: unknown) => Promise<unknown>} */
  const backupAction = (run) => async (req) => {
    const r = /** @type {import('./http.js').HttpReq} */ (req)
    if (r.method !== 'POST' || r.headers?.['x-kith-backup'] !== '1') return { ok: false, message: '请从面板发起操作' }
    return run(req)
  }
  /** @param {(req: unknown) => Promise<unknown> | unknown} run @returns {(req: unknown) => Promise<unknown>} */
  const runtimeAction = (run) => async (req) => {
    const r = /** @type {import('./http.js').HttpReq} */ (req)
    if (r.method !== 'POST' || r.headers?.['x-kith-runtime'] !== '1') return { ok: false, message: '请从面板发起操作' }
    return run(req)
  }

  const localInstaller = createLocalInstaller({
    trashDir: d.trashDir,
    log: logger.child('mind'),
    mirror: () => String(getConfig().song?.pypiMirror || 'auto'),
  })

  // ---------- 概览与设置 ----------

  registerKnowledgeRoutes({ route, readBody: readBodyU, query: queryU, knowledge })
  // ---------- 面板核心接口（概览/用量/保存/命令/日志/变更/搬家） ----------
  registerPanelRoutes({
    route, readBody: readBodyU, query: queryU, getConfig, setConfig, qq, onebot, hub, mods, log,
    logger: /** @type {SubRouteDeps['logger']} */ (/** @type {unknown} */ (logger)),
    overview: d.overview, usageReport: d.usageReport, applyPanelSave: d.applyPanelSave,
    mergeFromPanel: d.mergeFromPanel, clearReasoningCache: d.clearReasoningCache, clearVisionCache: d.clearVisionCache,
    startWatchdog: d.startWatchdog, commandList: d.commandList, root: d.root, version: d.version,
    changelogSection: d.changelogSection, moveWorkspace: d.moveWorkspace, workspaceDirOf: d.workspaceDirOf,
  })

  // ---------- 心智核心（面板「心情与记忆」「人物」「心智设置」） ----------
  // 记忆 / 设置 / 她现在 / 关系 / 人格与自我五组端点，按原顺序在 features/mind-routes.js 里注册。
  registerMindRoutes({
    route, readBody: readBodyU, query: queryU, getMind, getConfig, shortRef: d.shortRef, localInstaller,
    parsePerson: d.parsePerson, legacyPlatform: d.legacyPlatform, hub, log,
    readPersona: d.readPersona, savePersona: d.savePersona,
    clearEmbedKey: () => setConfig({ ...getConfig(), mind: { ...getConfig().mind, embedKey: '' } }),
  })

  registerModelRoutes({
    route, readBody: readBodyU, getConfig, getMind, listProviderModels: d.listProviderModels, listModels: d.listModels,
    clearReasoningCache: d.clearReasoningCache, clearVisionCache: d.clearVisionCache, askModel: d.askModel, ctx,
  })

  // ---------- 人格与自我 ----------


  // 备份：本机 + 云共用一份路由表，依赖按领域收成两个对象（以前是 19 个平铺参数、36 行清单）
  registerBackupRoutes({
    route, backupAction, readBody: readBodyU, readRaw: readRawU, query: queryU, dataDir: d.dataDir, openFolder, log,
    getConfig, setConfig, mergeFromPanel: d.mergeFromPanel, version: d.version,
    workspaceDirOf: d.workspaceDirOf, captureMind, getMind,
    backup: {
      getJob: d.getBackupJob, setJob: d.setBackupJob, listBackups: d.listBackups,
      pendingRestore: d.pendingRestore, pendingSessions: d.pendingSessions, pendingModules: d.pendingModules,
      inspectBackup: d.inspectBackup, createBackup: d.createBackup, stageReceivedBackup: d.stageReceivedBackup,
      stageRestore: d.stageRestore, cancelRestore: d.cancelRestore,
      retryPendingSessions: d.retryPendingSessions, cancelPendingSessions: d.cancelPendingSessions,
    },
    remote: {
      getPushJob: d.getPushJob, nextAt: d.nextPushAt, doPush: d.doPush, cancelPush: d.cancelPush,
      listWebdavBackups: d.listWebdavBackups, downloadWebdavBackup: d.downloadWebdavBackup,
    },
  })

  // ---------- 杂项接口（调试 / 通知 / 本地脚本 / 表情 / bridge / 形象图） ----------
  registerMiscRoutes({
    route, readBody: readBodyU, query: queryU, getConfig, setConfig, channels, hub, bridge, local, openFolder, send: sendU, onebot, log, ctx,
    qq, backgroundText: d.backgroundText,
    workspaceList: d.workspaceList, normalizeWorkspace: d.normalizeWorkspace,
    listPersonas: d.listPersonas, readPersona: d.readPersona, savePersona: d.savePersona,
    deletePersona: d.deletePersona, getMind, askModel: d.askModel,
    localAudioFile: d.localAudioFile, localImageBuffer: d.localImageBuffer,
    avatarFile: d.avatarFile, avatarInfo: d.avatarInfo, dataDir: d.dataDir, root: d.root, mimeOf: d.mimeOf,
    ensureDir: d.ensureDir,
  })

  registerHostRoutes({ route, ctx, getConfig })


  // ---------- 模块（面板「扩展」页） ----------
  registerModuleRoutes({
    route, readBody: readBodyU, query: queryU, getConfig, mods, community: d.community, hub, parseCommand: d.parseCommand,
    send: sendU, openFolder, root: d.root, apiVersion: d.apiVersion,
  })

  // ---------- 运行环境盘点与安全治理 ----------
  const runtimeInventory = createRuntimeInventory({
    dataDirPath: d.dataDir(),
    getConfig,
    log: logger.child('runtime'),
    probes: {
      getMindLocalStatus: () => {
        const st = getMind()?.local?.status?.()
        return st ? { running: Boolean(st.running), starting: Boolean(st.starting) } : null
      },
      getMindInstallStatus: () => localInstaller.status(),
      getImageLocalStatus: () => {
        const mod = /** @type {{ localStatus?: () => { running?: boolean, pending?: number } | null } | null} */ (mods.use?.('imagegen') ?? null)
        return mod?.localStatus?.() ?? null
      },
      getSongStatus: () => {
        const mod = /** @type {{ status?: () => { install?: { running?: boolean }, current?: unknown, queue?: unknown[], profileJob?: { running?: boolean } | null } | null } | null} */ (mods.use?.('song') ?? null)
        return mod?.status?.() ?? null
      },
      getEdgeInstallStatus: () => {
        const mod = /** @type {{ edgeInstallStatus?: () => { installing?: boolean } | null } | null} */ (mods.use?.('voice') ?? null)
        return mod?.edgeInstallStatus?.() ?? null
      },
    },
  })
  registerRuntimeRoutes({ route, runtimeAction, readBody: readBodyU, query: queryU, runtimeInventory })
}
