// @ts-check
// 配置变更响应与敏感凭据脱敏登记（从 src/host.js 拆出）。

import { registerSecret } from '../core/redact.js'
import { ownerAuthorizationRevision } from '../core/config.js'
import { parseKeyList } from '../voice/key-pool.js'

/** @typedef {Record<string, unknown>} DynamicRecord */

/**
 * 启动前恢复暂存备份并清理过期本地留档。
 * @param {object} backupApi
 * @param {() => number} backupApi.applyPendingRestore
 * @param {() => void} backupApi.pruneLocalBackups
 * @param {() => void} backupApi.prunePreRestore
 * @param {{ info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void, error: (...a: unknown[]) => void }} log
 */
export function restorePendingOnBoot(backupApi, log) {
  try {
    const restored = backupApi.applyPendingRestore()
    try { backupApi.pruneLocalBackups(); backupApi.prunePreRestore() } catch (err) { log.warn('备份保留清理失败：', err instanceof Error ? err.message : String(err)) }
    if (restored) log.info(`已恢复备份：${restored} 个文件，原来的文件在 backups/ 里留了底`)
  } catch (err) { log.error('恢复备份失败：', err instanceof Error ? err.message : String(err)) }
}

/**
 * 将当前配置中的全部凭据/密钥注册进日志脱敏器。
 * @param {DynamicRecord} cfg
 */
export function registerConfigSecrets(cfg) {
  const snowluma = /** @type {Record<string, unknown> | undefined} */ (cfg.snowluma)
  for (const k of ['httpToken', 'wsToken']) registerSecret(/** @type {string | undefined} */ (snowluma?.[k]))
  const platforms = /** @type {Record<string, Record<string, unknown> | undefined> | undefined} */ (cfg.platforms)
  for (const [key, fields] of Object.entries({
    qq: ['httpToken', 'wsToken'],
    telegram: ['token'],
    feishu: ['appSecret', 'encryptKey', 'verificationToken'],
    qqbot: ['clientSecret'],
    dingtalk: ['clientSecret'],
    wecom: ['secret', 'token', 'encodingAesKey'],
    'wechat-clawbot': ['botToken'],
    bridge: ['accessToken', 'webhookSecret'],
  })) {
    for (const field of fields) registerSecret(/** @type {string | undefined} */ (platforms?.[key]?.[field]))
  }
  const imageGen = /** @type {{ apiKey?: string, fallbacks?: { apiKey?: string }[] } | undefined} */ (cfg.imageGen)
  registerSecret(imageGen?.apiKey)
  for (const item of imageGen?.fallbacks || []) registerSecret(item.apiKey)
  const bridge = /** @type {{ token?: string } | undefined} */ (cfg.bridge)
  registerSecret(bridge?.token)
  const mind = /** @type {{ embedKey?: string } | undefined} */ (cfg.mind)
  registerSecret(mind?.embedKey)
  const backup = /** @type {{ remote?: { token?: string, webdav?: { password?: string } } } | undefined} */ (cfg.backup)
  registerSecret(backup?.remote?.token)
  registerSecret(backup?.remote?.webdav?.password)
  const voice = /** @type {{ asrApi?: { apiKey?: string }, breeze?: { key?: string, password?: string }, doubao?: { apiKey?: string, accessToken?: string }, fish?: { apiKey?: string, keys?: unknown } } | undefined} */ (cfg.voice)
  registerSecret(voice?.asrApi?.apiKey)
  registerSecret(voice?.breeze?.key)
  registerSecret(voice?.breeze?.password)
  registerSecret(voice?.doubao?.apiKey)
  registerSecret(voice?.doubao?.accessToken)
  registerSecret(voice?.fish?.apiKey)
  for (const k of parseKeyList(voice?.fish?.keys)) registerSecret(k)
  const video = /** @type {{ minimax?: { apiKey?: string }, custom?: { apiKey?: string } } | undefined} */ (cfg.video)
  registerSecret(video?.minimax?.apiKey)
  registerSecret(video?.custom?.apiKey)
  const song = /** @type {{ neteaseCookie?: string } | undefined} */ (cfg.song)
  registerSecret(song?.neteaseCookie)
  const alerts = /** @type {{ disconnect?: { webhookSecret?: string } } | undefined} */ (cfg.alerts)
  registerSecret(alerts?.disconnect?.webhookSecret)
}

/**
 * 配置保存后按差异触发平台启停/重启、联动工具刷新、称呼同步、模块重载与云备份排程。
 * @param {object} deps
 * @param {DynamicRecord} deps.before
 * @param {DynamicRecord} deps.cfg
 * @param {{ get: (id: string) => unknown }} deps.channels
 * @param {{ resetInbox: () => void, resetAccount: () => void, state: () => string, stop: () => void, restart: () => void, start: () => void }} deps.qq
 * @param {() => { refresh: () => void } | null} deps.getBridge
 * @param {() => { mind?: { self?: { change: (patch: { what: string, content: string, why: string }, meta: { by: string }) => void } }, resetEmbedCooldown?: () => void } | null} deps.getMind
 * @param {() => { sync: () => Promise<unknown>, emit: (ev: string, ...args: unknown[]) => void } | null} deps.getMods
 * @param {() => void} deps.scheduleBackup
 * @param {{ warn: (...a: unknown[]) => void, debug: (...a: unknown[]) => void }} deps.log
 */
export function applyConfigTransitions({
  before,
  cfg,
  channels,
  qq,
  getBridge,
  getMind,
  getMods,
  scheduleBackup,
  log,
}) {
  if (
    before.enabled !== cfg.enabled
    || before.dryRun !== cfg.dryRun
    || before.debug !== cfg.debug
    || before.botQQ !== cfg.botQQ
    || ownerAuthorizationRevision(before) !== ownerAuthorizationRevision(cfg)
  ) {
    qq.resetInbox()
  }

  // 每个平台只执行一个动作：stop / restart / start，避免一次保存既 start 又 restart。
  const beforePlatforms = /** @type {Record<string, DynamicRecord | undefined> | undefined} */ (before.platforms)
  const afterPlatforms = /** @type {Record<string, DynamicRecord | undefined> | undefined} */ (cfg.platforms)
  const beforeQq = beforePlatforms?.qq || {}
  const afterQq = afterPlatforms?.qq || {}
  const turnedOff = Boolean(before.enabled && !cfg.enabled)
  const turnedOn = Boolean(!before.enabled && cfg.enabled)

  if (turnedOff) qq.stop()
  else if (before.botQQ !== cfg.botQQ) {
    qq.resetAccount()
    if (qq.state() === 'connected') qq.restart()
  } else if (['enabled', 'wsUrl', 'httpUrl', 'wsToken', 'httpToken'].some((k) => beforeQq[k] !== afterQq[k])) {
    if (afterQq.enabled === false) qq.stop()
    else if (qq.state() !== 'stopped') qq.restart()
  } else if (turnedOn) qq.start()

  const platformKeys = new Set([
    ...Object.keys(beforePlatforms || {}),
    ...Object.keys(afterPlatforms || {}),
  ])
  for (const key of platformKeys) {
    if (key === 'qq') continue
    const beforeP = beforePlatforms?.[key] || {}
    const afterP = afterPlatforms?.[key] || {}
    const changed = JSON.stringify(beforeP) !== JSON.stringify(afterP)
    const ch = /** @type {{ stop?: () => void, restart?: () => Promise<void>, start?: () => Promise<void>, state?: () => string } | undefined} */ (channels.get(key))
    if (!ch) continue
    if (turnedOff || !afterP.enabled) {
      try { ch.stop?.() } catch (err) { log.warn(`${key} 停止失败：`, err instanceof Error ? err.message : String(err)) }
    } else if (changed) {
      Promise.resolve(ch.restart ? ch.restart() : ch.start?.()).catch((err) => log.warn(`${key} 重启失败：`, err instanceof Error ? err.message : String(err)))
    } else if (turnedOn && afterP.enabled && ch.state?.() === 'stopped') {
      Promise.resolve(ch.start?.()).catch((err) => log.warn(`${key} 启动失败：`, err instanceof Error ? err.message : String(err)))
    }
  }

  const bridge = getBridge()
  const beforeBridge = /** @type {{ dshTools?: unknown } | undefined} */ (before.bridge)
  const afterBridge = /** @type {{ dshTools?: unknown } | undefined} */ (cfg.bridge)
  if (bridge && beforeBridge?.dshTools !== afterBridge?.dshTools) bridge.refresh()

  const mind = getMind()
  if (mind) {
    const beforeMind = /** @type {{ embedKey?: unknown, embedBackend?: unknown } | undefined} */ (before.mind)
    const afterMind = /** @type {{ embedKey?: unknown, embedBackend?: unknown } | undefined} */ (cfg.mind)
    if (beforeMind?.embedKey !== afterMind?.embedKey || beforeMind?.embedBackend !== afterMind?.embedBackend) {
      mind.resetEmbedCooldown?.()
    }
  }
  if (mind && String(before.ownerName || '') !== String(cfg.ownerName || '') && String(cfg.ownerName || '').trim()) {
    try {
      mind.mind?.self?.change({ what: 'ownerCall', content: String(cfg.ownerName).trim(), why: '管理员在面板里改了称呼' }, { by: 'owner' })
    } catch (err) {
      log.debug('称呼没跟着改：', err instanceof Error ? err.message : String(err))
    }
  }

  const mods = getMods()
  if (mods && (JSON.stringify(before.modules) !== JSON.stringify(cfg.modules) || before.safeMode !== cfg.safeMode)) {
    mods.sync().catch(() => {})
  }
  mods?.emit('config', cfg, before)
  const beforeBackup = /** @type {{ remote?: unknown } | undefined} */ (before.backup)
  const afterBackup = /** @type {{ remote?: unknown } | undefined} */ (cfg.backup)
  if (JSON.stringify(beforeBackup?.remote) !== JSON.stringify(afterBackup?.remote)) scheduleBackup()
}
