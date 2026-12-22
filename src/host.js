// @ts-check
// Kith · 宿主半边（DSH 插件组合根）
//
// 让 DSH 里的 AI 以独立 QQ 号「大肥鱼」住在 QQ 里：
//   SnowLuma（OneBot v11）⇄ 本插件 ⇄ DSH 会话（Kith 自带的 preset + 人格）
// ⚠ 安全默认：总开关关、试运行开。不手动打开，一句都不会真的发到 QQ。

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { loadConfig, mergeFromPanel, ownerAuthorizationRevision, publicConfig, saveConfig } from './core/config.js'
import { createLogger } from './core/logger.js'
import { LEGACY_PLATFORM, parsePerson, shortRef } from './channels/index.js'
import { createHub, workspaceDirOf } from './chat/hub.js'
import { moveWorkspace, realWorkspace } from './core/workspace-move.js'
import { createGroupRoles } from './chat/group-roles.js'
import { askModel, clearReasoningCache, clearVisionCache, defaultModel } from './core/llm.js'
import { mimeOf } from './core/image-info.js'
import { createMediaAccess } from './core/media.js'
import { listModels as listProviderModels } from './core/models-list.js'
import { dataDir, ensureDir } from './core/store.js'
import { createTasks } from './core/tasks.js'
import { initUsage, usageReport } from './core/usage.js'
import { changelogSection } from './core/changelog.js'
import { isPeak, nextChange } from './core/offpeak.js'
import { commandList, createMutes, parseCommand, runCommand } from './chat/commands.js'
import { currentPersonaText, deletePersona, listPersonas, readPersona, savePersona, seedPersonas } from './persona/personas.js'
import { API_VERSION, createBuiltinFeatures } from './host/builtin-features.js'
import { createExtensionsEngine } from './extensions/engine.js'
import * as backupApi from './core/backup.js'
import { downloadWebdavBackup, listWebdavBackups, pushBackup } from './core/backup-push.js'
import { createBridge } from './core/bridge.js'
import { setSsrpMode } from './core/net.js'
import { createQrSessionManager } from './core/qr.js'
import { songVenvDirsForRoot } from './core/runtime-manifest.js'
import { ensureRuntimeMigrated } from './core/runtime-migrate.js'
import { probeFfmpegStatus } from './core/tools-managed.js'
import { createKnowledge } from './features/knowledge.js'
import { createWebTools } from './features/web-tools.js'
import { createMind } from './host/mind.js'
import { installPromptVariables } from './host/prompt-vars.js'
import { applyPanelSave } from './host/panel-save.js'
import { createOverview } from './host/overview.js'
import { createAvatarStore } from './host/avatar.js'
import { createBackupScheduler } from './host/backup-schedule.js'
import { applyConfigTransitions, registerConfigSecrets, restorePendingOnBoot } from './host/config-reactions.js'
import { createHostChannels, createHubHooks, createMediaProxies } from './host/channel-wiring.js'
import { createWebMount } from './host/web-routes.js'
import { createSafetyAndLifecycle } from './host/safety-lifecycle.js'

export const name = 'kith'
// Cordis 的 ctx 对未声明的服务属性会直接抛 cannot get property … without inject（rc.3 实测）。
// 仅声明 desktop / web / headless 三套 profile 都提供的核心基础服务；
// webServer 与 workspaceRegistry 仅存在于 desktop / web，通过 ctx.inject / ctx.get 按需挂载，避免阻塞 headless。
export const inject = ['agents', 'sessions', 'timer', 'attachments', 'systemPrompt', 'llm', 'tools']

const ROOT = join(import.meta.dirname, '..')
const VERSION = (() => { try { return String(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version || '?') } catch { return '?' } })()
const PREFIX = '/kith/api'

/** @typedef {Record<string, unknown>} DynamicRecord */
/** @typedef {import('./core/llm.js').DshLlmCtx & import('./chat/hub.js').HubDsh & Parameters<typeof installPromptVariables>[0] & DynamicRecord} HostDshCtx */
/** @typedef {import('../types/kith-core.d.ts').ConfigObject & import('../types/kith-chat.d.ts').HubConfig & import('./host/overview.js').OverviewConfig & { cost?: { offPeakHolidays?: string[] }, bridge: { dshTools?: boolean, http?: boolean, token?: string, allowTargets?: string } & DynamicRecord } & DynamicRecord} HostConfig */

/**
 * Cordis 插件入口：装配配置、渠道、心智核心、聊天中枢、原生内置能力及按需面板接口。
 * @param {HostDshCtx} ctx
 */
export function apply(ctx) {
  const logger = createLogger({ dsh: /** @type {import('../types/kith-core.d.ts').DshPluginHost} */ (/** @type {unknown} */ (ctx)) })
  const log = logger.child('core')

  restorePendingOnBoot(backupApi, log)

  let cfg = /** @type {HostConfig} */ (loadConfig())
  if (cfg.ownerQQ && !ownerAuthorizationRevision(cfg)) {
    try { cfg = /** @type {HostConfig} */ (saveConfig(cfg, cfg)) } catch { log.warn('初始化管理员授权记录失败，本次启动使用会话授权') }
  }

  // 启动阶段（各子模块拉起 Python 之前）执行一次性零软链底座搬迁与 venv 自愈
  const songRoot = String(/** @type {DynamicRecord | undefined} */ (cfg.song)?.root || '').trim()
  ensureRuntimeMigrated({ log, extraVenvDirs: songVenvDirsForRoot(songRoot) })

  /** @type {ReturnType<typeof createMind>} */
  let mind = null
  /** @type {ReturnType<typeof createHub> | null} */
  let hub = null
  /** @type {ReturnType<typeof createBuiltinFeatures> | null} */
  let mods = null
  /** @type {ReturnType<typeof createExtensionsEngine> | null} */
  let extensions = null
  /** @type {ReturnType<typeof createBridge> | null} */
  let bridge = null
  /** @type {{ running?: boolean } | null} */
  let backupJob = null
  /** @type {ReturnType<typeof createBackupScheduler> | null} */
  let backupScheduler = null
  /** @type {ReturnType<typeof createSafetyAndLifecycle> | null} */
  let safety = null
  /** @type {ReturnType<typeof createOverview> | null} */
  let overview = null

  const getConfig = () => cfg
  setSsrpMode(() => {
    const sec = /** @type {{ ssrfMode?: string } | undefined} */ (getConfig().security)
    return sec?.ssrfMode === 'loose' ? 'loose' : 'strict'
  })
  registerConfigSecrets(cfg)

  const setConfig = (/** @type {unknown} */ next) => {
    const before = cfg
    cfg = /** @type {HostConfig} */ (saveConfig(/** @type {DynamicRecord} */ (next), before))
    registerConfigSecrets(cfg)
    applyConfigTransitions({
      before, cfg, channels: channelRuntime.channels,
      qq: channelRuntime.qq, getBridge: () => bridge,
      getMind: () => mind,
      getMods: () => mods, scheduleBackup: () => backupScheduler?.schedule(), log,
    })
    return cfg
  }

  seedPersonas()
  const usageCfg = /** @type {{ pricing?: DynamicRecord } | undefined} */ (cfg.usage)
  const costCfg = /** @type {{ offPeakHolidays?: string[] } | undefined} */ (cfg.cost)
  initUsage(usageCfg?.pricing, costCfg?.offPeakHolidays)

  const { ownerCall } = installPromptVariables(ctx, {
    getConfig,
    getMind: () => /** @type {ReturnType<Parameters<typeof installPromptVariables>[1]['getMind']>} */ (/** @type {unknown} */ (mind)),
    getMods: () => /** @type {ReturnType<Parameters<typeof installPromptVariables>[1]['getMods']>} */ (/** @type {unknown} */ (mods)),
    getExtensions: () => extensions,
  })
  const tasks = createTasks({ log: logger.child('后台任务') })
  const mutes = createMutes()
  const qr = createQrSessionManager()
  const channelRuntime = createHostChannels({
    ctx, getConfig, logger, log, getHub: () => hub, getMods: () => mods, getExtensions: () => extensions,
    getDangerGuard: () => safety?.dangerGuard ?? null, getApprovalRelay: () => safety?.approvalRelay ?? null,
    qr, dataDir,
    getFfmpegPath: () => probeFfmpegStatus({ configuredPath: String(/** @type {DynamicRecord | undefined} */ (getConfig().local)?.ffmpegPath || '') }).path,
  })
  const { channels, qq, onebot, outbox, listModels, availableModels } = channelRuntime
  /** @param {string} chatId @param {string} text @param {string} [note] @param {DynamicRecord} [opts] */
  const backgroundText = (chatId, text, note = '通知', opts = {}) => Promise.resolve(
    hub
      ? hub.sendBackground(chatId, [{ type: 'text', data: { text } }], note, opts)
      : undefined,
  ).then((res) => /** @type {{ queued?: boolean } | null | undefined} */ (res && typeof res === 'object' ? res : null))

  const use = (/** @type {string} */ id) => /** @type {Record<string, (...a: unknown[]) => unknown> | null} */ (mods?.use(id) || null)
  const trashDir = process.env.KITH_TRASH_DIR || join(homedir(), '.Trash')
  const groupRoles = createGroupRoles({ onebot, getConfig, log: logger.child('chat') })
  const { stickers, tts } = createMediaProxies(use)

  mind = createMind({
    dataDir, getConfig, log: logger.child('mind'), trashDir, askModel, ctx,
    getHub: () => /** @type {ReturnType<Parameters<typeof createMind>[0]['getHub']>} */ (/** @type {unknown} */ (hub)),
    ownerCall, backgroundText, readPersona, savePersona, legacyPlatform: LEGACY_PLATFORM, use,
  })

  const taskRequesters = (/** @type {{ chat?: { kind?: string, userId?: unknown }, sessionId: string }} */ { chat, sessionId }) => {
    const senders = hub?.turnSenders(sessionId) || []
    return senders.length ? senders : chat?.kind === 'private' && chat.userId ? [String(chat.userId)] : []
  }
  const webTools = createWebTools({ getConfig, log: logger.child('web') })

  hub = createHub({
    mind, trashDir, dsh: ctx, getConfig, log: logger.child('chat'), channels, onebot, stickers, tts,
    buildTools: (where) => {
      const builtins = [
        ...(/** @type {import('./chat/mount.js').MountTool[]} */ (mods?.buildTools(where) || [])),
        ...(/** @type {import('./chat/mount.js').MountTool[]} */ (tasks.tools(where, () => taskRequesters(where)))),
        ...(/** @type {import('./chat/mount.js').MountTool[]} */ (webTools.tools(where))),
        ...(mind ? /** @type {import('./chat/mount.js').MountTool[]} */ (mind.tools({ ...where, ownerTurn: () => Boolean(hub?.turnSendersAllOwner(where.sessionId)) })) : []),
        ...(mind && typeof mind.reminderTools === 'function' ? /** @type {import('./chat/mount.js').MountTool[]} */ (mind.reminderTools({ ...where, ownerTurn: () => Boolean(hub?.turnSendersAllOwner(where.sessionId)) })) : []),
      ]
      const builtinNames = new Set(builtins.map((t) => String(t?.name || '')).filter(Boolean))
      return [
        ...builtins,
        ...(/** @type {import('./chat/mount.js').MountTool[]} */ (extensions?.buildTools(where, builtinNames) || [])),
      ]
    },
    capabilitiesOf: (/** @type {string} */ id) => (typeof mods?.capabilitiesOf === 'function' ? mods.capabilitiesOf(id) : []),
    contextProviders: [
      (args) => String(mind?.contextFor(/** @type {Parameters<NonNullable<typeof mind>['contextFor']>[0]} */ (args)) || ''),
      ({ chat, sessionId, publicOnly }) => (publicOnly ? '' : mods?.contextFor({ chat, sessionId, publicOnly }) || ''),
      ({ chat, sessionId, publicOnly }) => (publicOnly ? '' : extensions?.contextFor({ chat, sessionId, publicOnly }) || ''),
    ],
    onActivity: (a) => { mods?.emit('activity', a); extensions?.emit('activity', a) },
    memoryScore: (text) => mind?.mind?.memory?.topicScore?.(text) ?? 0,
    onCommand: async (/** @type {import('../types/kith-chat.d.ts').InboundMessage} */ msg, /** @type {(n: string) => boolean} */ markSensitive) => {
      const extraCommands = /** @type {import('./chat/commands.js').ExtraCommand[]} */ ([...(mods?.commands() || []), ...(extensions?.commands() || [])])
      const cmd = parseCommand(msg.text, extraCommands)
      if (!cmd) return null
      if (cmd.ext) {
        const ext = /** @type {import('./chat/commands.js').ExtraCommand & { sensitive?: boolean }} */ (cmd.ext)
        return ext.sensitive === true && !markSensitive(cmd.name) ? '' : String((await ext.run?.(cmd.arg, msg)) ?? '')
      }
      return runCommand(cmd, msg, {
        getConfig, setConfig, mutes,
        hub: /** @type {NonNullable<typeof hub>} */ (hub),
        mind,
        qzone: /** @type {Parameters<typeof runCommand>[2]['qzone']} */ (use('diary')),
        song: /** @type {Parameters<typeof runCommand>[2]['song']} */ (use('song')),
        listModels, defaultModel: () => defaultModel(ctx, { model: {} }), extraCommands,
      })
    },
    isMuted: (chatId) => mutes.muted(chatId),
    moodEffects: () => mind?.effects?.() ?? { sticker: 1, voice: 1, delay: 1, chatty: 1 },
    availableModels,
    toolsGeneration: () => (mods ? mods.generation?.() || 0 : 0) + (extensions ? extensions.generation() : 0),
    hooks: createHubHooks({ getMods: () => mods, getExtensions: () => extensions, getBridge: () => bridge }),
  })

  const knowledge = createKnowledge()
  const webMount = createWebMount({
    ctx, prefix: PREFIX, getConfig, log,
    getMods: () => ({
      handle: (path, req, res) => {
        if (mods?.hasRoute(path)) return mods.handle(path, req, res)
        if (path.startsWith(`${PREFIX}/ext/`) && extensions?.hasRoute(path)) return extensions.handleRoute(path, req, res)
        return /** @type {NonNullable<typeof mods>} */ (mods).handle(path, req, res)
      },
    }),
    getWebhookHandler: channelRuntime.getWebhookHandler,
    getChannel: (id) => /** @type {DynamicRecord | null} */ (channels.get(id)),
    getRouteDeps: () => ({
      ...backupApi,
      getConfig, setConfig, getMind: () => mind, getBackupJob: () => backupJob, setBackupJob: (/** @type {DynamicRecord | null} */ next) => { backupJob = next },
      getPushJob: backupScheduler?.getPushJob, nextPushAt: backupScheduler?.nextAt, doPush: backupScheduler?.doPush, cancelPush: backupScheduler?.cancelPush,
      hub, ctx, onebot, qq, channels, mods, extensions, bridge, knowledge, log, logger,
      overview, usageReport, applyPanelSave,
      mergeFromPanel: (/** @type {import('../types/kith-core.d.ts').ConfigObject} */ cur, /** @type {DynamicRecord} */ inc) => /** @type {import('../types/kith-core.d.ts').ConfigObject} */ (mergeFromPanel(cur, inc)),
      clearReasoningCache, clearVisionCache,
      startWatchdog: safety?.startWatchdog, commandList, root: ROOT, version: VERSION, changelogSection, moveWorkspace, workspaceDirOf,
      backgroundText, listProviderModels, listModels, askModel, shortRef, parsePerson, legacyPlatform: LEGACY_PLATFORM,
      readPersona, savePersona, listPersonas, deletePersona, dataDir, trashDir, mimeOf, ensureDir,
      avatarFile: avatar.file, avatarInfo: avatar.info,
      workspaceList: safety?.workspaceList, normalizeWorkspace: safety?.normalizeWorkspace,
      listWebdavBackups, downloadWebdavBackup,
    }),
  })

  /** @type {Parameters<typeof createBuiltinFeatures>[0]['core'] & DynamicRecord} */
  const core = {
    hub: /** @type {Parameters<typeof createBuiltinFeatures>[0]['core']['hub']} */ (/** @type {unknown} */ (hub)), onebot, channels, platforms: channels, qr, groupRoles, mutes, logger, bridge: undefined, tasks, taskRequesters,
    root: ROOT,
    ask: (/** @type {Record<string, unknown>} */ opts) => askModel(ctx, { cfg: getConfig(), text: String(opts.text || ''), ...opts }),
    listModels, defaultModel: () => defaultModel(ctx, { model: {} }), http: webMount.http,
    media: createMediaAccess({ root: ROOT, use, config: getConfig }),
    herVoice: { tell: (/** @type {DynamicRecord} */ o) => safety?.herVoice.tell(o) },
    personas: { list: listPersonas, read: readPersona, current: () => currentPersonaText(String(/** @type {{ current?: unknown }} */ (cfg.persona).current || '')) },
    getConfig, setConfig,
    mindFor: (/** @type {string} */ moduleId, /** @type {string} */ source) => (mind ? /** @type {ReturnType<NonNullable<Parameters<typeof createBuiltinFeatures>[0]['core']['mindFor']>>} */ (/** @type {unknown} */ (mind.moduleApi(moduleId, source))) : null),
  }
  mods = createBuiltinFeatures({
    ctx: /** @type {Parameters<typeof createBuiltinFeatures>[0]['ctx']} */ (ctx),
    core, getConfig, setConfig, logger, version: VERSION,
  })
  extensions = createExtensionsEngine({
    getConfig, setConfig, logger,
    host: {
      sendText: (chatId, text, replyTo) => /** @type {NonNullable<typeof hub>} */ (hub).sendText(chatId, text, replyTo),
      sendImage: (chatId, src, replyTo) => /** @type {NonNullable<typeof hub>} */ (hub).sendImage(chatId, /** @type {Parameters<NonNullable<typeof hub>['sendImage']>[1]} */ (src), replyTo),
      sendVoice: (chatId, text, replyTo) => /** @type {NonNullable<typeof hub>} */ (hub).sendVoice(chatId, text, replyTo),
      sendFile: (chatId, file, name) => /** @type {NonNullable<typeof hub>} */ (hub).sendFile(chatId, file, name),
      sendSegments: (chatId, segs, opts) => /** @type {NonNullable<typeof hub>} */ (hub).sendSegments(chatId, /** @type {Parameters<NonNullable<typeof hub>['sendSegments']>[1]} */ (segs), typeof opts?.note === 'string' ? opts.note : '[ext]'),
      ask: (opts) => core.ask(opts),
      mindFor: (extId) => (mind ? /** @type {import('../types/kith-extensions.d.ts').ExtensionMindApi} */ (/** @type {unknown} */ (mind.moduleApi(extId, 'extension'))) : null),
      isReservedCommand: (cmdName) => Boolean(parseCommand('/' + String(cmdName || '').trim(), /** @type {import('./chat/commands.js').ExtraCommand[]} */ (mods?.commands() || []))),
      isBuiltinTool: (toolName) => {
        const builtinNames = new Set((mods?.status() || []).flatMap((m) => m.tools || []))
        return builtinNames.has(toolName)
      },
      onToolsChanged: () => bridge?.refresh?.(),
    },
  })
  try { qq?.setOutboxBarrier?.((chatId) => /** @type {NonNullable<typeof hub>} */ (hub).whenTurnIdle(chatId)) } catch (err) { log.debug('注入补发闸失败：', err instanceof Error ? err.message : String(err)) }
  const bridgeMods = {
    status: () => /** @type {NonNullable<typeof mods>} */ (mods).status(),
    use: (/** @type {string} */ id) => /** @type {NonNullable<typeof mods>} */ (mods).use(id),
    listen: (/** @type {string} */ ev, /** @type {(...a: unknown[]) => unknown} */ fn) => /** @type {NonNullable<typeof mods>} */ (mods).listen(ev, fn),
    dshTools: () => [...(/** @type {NonNullable<typeof mods>} */ (mods).dshTools()), ...(extensions?.dshTools() || [])],
  }
  bridge = createBridge({
    ctx, getConfig, setConfig,
    hub: /** @type {Parameters<typeof createBridge>[0]['hub']} */ (hub),
    mods: /** @type {Parameters<typeof createBridge>[0]['mods']} */ (/** @type {unknown} */ (bridgeMods)),
    log: logger.child('bridge'), version: VERSION, apiVersion: API_VERSION,
    overview: () => /** @type {ReturnType<Parameters<typeof createBridge>[0]['overview']>} */ (overview ? overview() : Promise.resolve({ onebot: { state: 'stopped', login: null }, config: { enabled: false, dryRun: true } })),
  })
  core.bridge = bridge

  safety = createSafetyAndLifecycle({
    ctx, logger, log, getConfig, hub, channels, tasks, qr, mods, extensions, bridge, mind, ownerCall,
    backgroundText, getBackupScheduler: () => /** @type {{ dispose: () => void }} */ (backupScheduler),
    disconnectAlerts: channelRuntime.disconnectAlerts,
  })
  core.dangerGuard = safety.dangerGuard

  const avatar = createAvatarStore({ dataDir })
  overview = createOverview({
    getConfig: () => cfg, version: VERSION, apiVersion: API_VERSION, homedir, publicConfig,
    qq, channels, outbox: /** @type {{ status: () => unknown }} */ (outbox), hub, nextChange, isPeak, getMind: () => mind, stickers, use,
    avatarInfo: avatar.info, workspaceDirOf, realWorkspace, listPersonas, mods, bridge, ctx,
  })
  backupScheduler = createBackupScheduler({
    getConfig, log, alive: () => !safety?.isUnloaded(), getBackupJob: () => backupJob,
    createBackup: backupApi.createBackup, pushBackup,
    captureMind: () => (mind ? () => mind.backupFiles() : null),
    workspaceDirOf: (c) => workspaceDirOf(/** @type {DynamicRecord} */ (c)), version: VERSION,
  })

  webMount.mount()
  backupScheduler.schedule()
  log.info(`Kith v${VERSION} 已加载｜总开关 ${cfg.enabled ? '开' : '关'}｜试运行 ${cfg.dryRun ? '开' : '关'}｜工作区 ${workspaceDirOf(cfg)}`)

  return {
    hub, onebot, getConfig, setConfig, logger, modules: mods, features: mods, extensions, bridge, ready: safety.booted,
    get stickers() { return use('stickers') },
    get qzone() { return use('diary') },
    get mind() { return mind },
  }
}
