// @ts-check
// 统一运行环境盘点与安全治理深模块：
// - 单点汇总共享底座（Python / uv / FFmpeg / Rubber Band）、5 套受管 venv、模型目录与安全缓存目录；
// - 提供非阻塞 30s TTL 缓存 + 并发单飞去重（带 epoch 防乱序写回）、白名单安全缓存清理与强确认受控环境卸载。
// 分层约束：仅依赖 node:*、src/core/* 与同层 ./runtime-fs.js（不 import song/、voice/、host/、chat/）。

import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  MANAGED_BINARIES, PY_VERSION, RUNTIME_VENV_SPECS, SAFE_CACHE_DIRS, UV_VERSION,
  legacyRuntimeRoot, sharedRuntimeRoot,
} from '../core/runtime-manifest.js'
import { probeFfmpegStatus } from '../core/tools-managed.js'
import { dataDir as defaultDataDir } from '../core/store.js'
import {
  assertSafeManagedPath, checkVenvHealth, clearManagedDirContents, hasManagedPython,
  isSameOrInside, looksLikeVenvDir, measurePathBytes, probeRubberbandStatus,
  removeManagedVenvDir, safeEnvParent, safeLstat, safeStat, samePath, sumUniquePathBytes,
} from './runtime-fs.js'

/** @typedef {import('../../types/kith-core.d.ts').ConfigObject} ConfigObject */
/** @typedef {import('../../types/kith-core.d.ts').RuntimeVenvId} RuntimeVenvId */
/** @typedef {import('../../types/kith-core.d.ts').RuntimeOverview} RuntimeOverview */
/** @typedef {import('../../types/kith-core.d.ts').RuntimeCacheClearResult} RuntimeCacheClearResult */
/** @typedef {import('../../types/kith-core.d.ts').RuntimeUninstallResult} RuntimeUninstallResult */

/** @type {Readonly<Record<RuntimeVenvId, string>>} */
const REPAIR_ROUTES = Object.freeze({
  mind: '/mind/local/install', imagegen: '/image/local/install',
  'song-separator': '/song/install', 'song-applio': '/song/install', 'voice-edge': '/voice/install',
})

/**
 * @typedef {{
 *   getMindLocalStatus?: () => { running?: boolean, starting?: boolean } | null | undefined,
 *   getMindInstallStatus?: () => { running?: boolean } | null | undefined,
 *   getImageLocalStatus?: () => { running?: boolean, pending?: number } | null | undefined,
 *   getSongStatus?: () => { install?: { running?: boolean }, current?: unknown, queue?: unknown[], profileJob?: { running?: boolean } | null } | null | undefined,
 *   getEdgeInstallStatus?: () => { installing?: boolean } | null | undefined,
 * }} RuntimeProbes
 * @param {{
 *   homeDir?: string, dataDirPath?: string, getConfig?: () => Partial<ConfigObject>,
 *   probes?: RuntimeProbes, env?: NodeJS.ProcessEnv, now?: () => number,
 *   cacheTtlMs?: number, pathEnv?: string, log?: { info?: (msg: string) => void, warn?: (msg: string) => void },
 * }} [deps]
 */
export function createRuntimeInventory(deps = {}) {
  const home = deps.homeDir || homedir()
  const getConfig = deps.getConfig || (/** @type {() => Partial<ConfigObject>} */ (() => ({})))
  const probes = deps.probes || {}
  const env = deps.env || process.env
  const now = deps.now || (() => Date.now())
  const cacheTtlMs = deps.cacheTtlMs ?? 30_000
  const log = deps.log

  /** @type {RuntimeOverview | null} */
  let cachedOverview = null, cachedAt = 0, scanEpoch = 0, mutating = false
  /** @type {Promise<RuntimeOverview> | null} */
  let inFlightScan = null
  /** @type {Promise<RuntimeOverview> | null} */
  let inFlightRefresh = null
  const invalidateCache = () => { scanEpoch++; cachedOverview = null; cachedAt = 0; inFlightScan = null; inFlightRefresh = null }
  /** @param {string} message @param {Array<{ id: string, path: string, freedBytes: number }>} [cleared] @param {number} [freedBytes] @returns {RuntimeCacheClearResult} */
  const failClear = (message, cleared = [], freedBytes = 0) => ({ ok: false, message, cleared, freedBytes })

  function resolveLayout() {
    const cfg = /** @type {Partial<ConfigObject>} */ (getConfig() || {})
    const kithRoot = join(home, 'Kith')
    const runtimeRoot = env.KITH_PYTHON_ROOT || sharedRuntimeRoot(home)
    const legacyRoot = legacyRuntimeRoot(home)
    const cacheRoot = env.KITH_CACHE_ROOT || (env.KITH_PYTHON_ROOT ? join(env.KITH_PYTHON_ROOT, 'cache') : join(kithRoot, 'cache'))
    const uvCacheDir = env.KITH_UV_CACHE_DIR || join(cacheRoot, 'uv')
    const hfHome = env.KITH_HF_HOME || join(cacheRoot, 'hf')
    const songRoot = String(cfg.song?.root || '').trim() || env.KITH_RVC_ROOT || join(kithRoot, 'rvc')
    const pyenvDir = env.KITH_PYENV || join(kithRoot, 'pyenv')
    const dataRoot = deps.dataDirPath || defaultDataDir()

    /** @type {Record<RuntimeVenvId, string>} */
    const venvPaths = {
      mind: join(kithRoot, 'mind', 'env'),
      imagegen: join(kithRoot, 'imagegen', 'env'),
      'song-separator': join(songRoot, 'env'),
      'song-applio': join(songRoot, 'Applio', '.venv'),
      'voice-edge': pyenvDir,
    }
    const modelEntries = [
      { id: 'mind-models', label: '心智本地小模型权重', path: join(kithRoot, 'mind', 'models'), userOwned: false },
      { id: 'imagegen-models', label: '本地生图模型权重', path: join(kithRoot, 'imagegen', 'models'), userOwned: false },
      { id: 'rvc-separator-models', label: '人声分离模型', path: join(songRoot, 'separator-models'), userOwned: false },
      { id: 'rvc-models', label: 'RVC 音色模型（用户资产）', path: join(songRoot, 'models'), userOwned: true },
    ]
    /** @type {Record<string, string>} */
    const cachePathMap = {
      'uv-cache': uvCacheDir, 'hf-cache': hfHome, 'mind-downloads': join(kithRoot, 'mind', 'downloads'),
      'rvc-cache': join(songRoot, 'cache'), 'rvc-downloads': join(songRoot, 'downloads'),
    }
    return { cfg, kithRoot, runtimeRoot, legacyRoot, cacheRoot, songRoot, dataRoot, venvPaths, modelEntries, cachePathMap }
  }

  /** 强保护目录集合：~/.dsh、DSH_HOME、插件数据、底座、托管二进制、聊天工作区与模型权重。 @param {ReturnType<typeof resolveLayout>} l */
  const baseForbiddenRoots = ({ cfg, kithRoot, runtimeRoot, legacyRoot, songRoot, dataRoot, modelEntries }) => [
    join(home, '.dsh'), env.DSH_HOME || '', dataRoot, join(dataRoot, 'mind.sqlite'), join(dataRoot, 'config.json'),
    join(runtimeRoot, 'python'), join(runtimeRoot, 'bin'),
    join(sharedRuntimeRoot(home), 'python'), join(sharedRuntimeRoot(home), 'bin'),
    join(legacyRoot, 'python'), join(legacyRoot, 'bin'),
    join(kithRoot, 'bin'), join(songRoot, 'bin'), join(kithRoot, 'qq-chats'), String(cfg.workspaceDir || ''),
    ...modelEntries.map((m) => m.path),
  ].filter(Boolean)

  /** @param {RuntimeVenvId} id */
  function busyStateFor(id) {
    if (id === 'mind') {
      if (probes.getMindInstallStatus?.()?.running) return { busy: true, busyReason: '心智本地小模型正在安装中' }
      const st = probes.getMindLocalStatus?.()
      return st?.running || st?.starting ? { busy: true, busyReason: '心智本地小模型正在启动或运行中' } : { busy: false, busyReason: '' }
    }
    if (id === 'imagegen') {
      const st = probes.getImageLocalStatus?.()
      if (st?.running) return { busy: true, busyReason: '本地生图环境正在部署中' }
      return (st?.pending || 0) > 0 ? { busy: true, busyReason: '本地生图任务正在队列执行中' } : { busy: false, busyReason: '' }
    }
    if (id === 'song-separator' || id === 'song-applio') {
      const st = probes.getSongStatus?.()
      if (st?.install?.running) return { busy: true, busyReason: '翻唱环境正在安装中' }
      if (st?.current || (Array.isArray(st?.queue) && st.queue.length > 0)) return { busy: true, busyReason: '翻唱任务正在运行或排队中' }
      return st?.profileJob?.running ? { busy: true, busyReason: '音色档案正在生成中' } : { busy: false, busyReason: '' }
    }
    return probes.getEdgeInstallStatus?.()?.installing ? { busy: true, busyReason: '语音组件正在安装中' } : { busy: false, busyReason: '' }
  }

  function anyInstallerBusy() {
    if (probes.getMindInstallStatus?.()?.running) return '心智本地小模型正在安装或下载'
    if (probes.getImageLocalStatus?.()?.running) return '本地生图环境或模型正在部署下载'
    if (probes.getSongStatus?.()?.install?.running) return '翻唱环境正在安装或下载'
    if (probes.getEdgeInstallStatus?.()?.installing) return '语音组件正在安装'
    return ''
  }

  /** @returns {Promise<RuntimeOverview>} */
  async function scanOverview() {
    const { cfg, kithRoot, runtimeRoot, legacyRoot, songRoot, venvPaths, modelEntries, cachePathMap } = resolveLayout()
    const uvPath = join(runtimeRoot, 'bin', 'uv'), pyPath = join(runtimeRoot, 'python')
    const effPath = deps.pathEnv !== undefined ? deps.pathEnv : (env.PATH || '')
    const ffmpegSt = probeFfmpegStatus({
      configuredPath: String(cfg.local?.ffmpegPath || ''),
      managedPath: MANAGED_BINARIES.ffmpeg.defaultPath(home),
      pathEnv: effPath,
    })
    const rbSt = probeRubberbandStatus(songRoot, effPath, MANAGED_BINARIES.rubberband.version)

    const [uvBytes, pyBytes, ffBytes, rbBytes, venvItems, modelItems, cacheItems] = await Promise.all([
      safeStat(uvPath)?.isFile() ? measurePathBytes(uvPath) : Promise.resolve(0),
      safeLstat(pyPath)?.isDirectory() ? measurePathBytes(pyPath) : Promise.resolve(0),
      ffmpegSt.found ? measurePathBytes(ffmpegSt.path) : Promise.resolve(0),
      rbSt.ready ? measurePathBytes(rbSt.path) : Promise.resolve(0),
      Promise.all(RUNTIME_VENV_SPECS.map(async (spec) => {
        const p = venvPaths[spec.id], { exists, healthy } = checkVenvHealth(p), { busy, busyReason } = busyStateFor(spec.id)
        const bytes = exists ? await measurePathBytes(p) : 0
        return { id: spec.id, label: spec.label, description: spec.description, path: p, exists, healthy, busy, busyReason, bytes, packages: spec.packages, isolationNote: spec.isolationReason, repairRoute: REPAIR_ROUTES[spec.id] }
      })),
      Promise.all(modelEntries.map(async (m) => {
        const exists = Boolean(safeLstat(m.path)?.isDirectory())
        return { ...m, exists, bytes: exists ? await measurePathBytes(m.path) : 0 }
      })),
      Promise.all(SAFE_CACHE_DIRS.map(async (c) => {
        const p = cachePathMap[c.id] || c.defaultPath(home), exists = Boolean(safeLstat(p)?.isDirectory())
        return { id: c.id, label: c.label, description: c.description, path: p, exists, bytes: exists ? await measurePathBytes(p) : 0 }
      })),
    ])

    const managedSizeEntries = [
      { path: uvPath, bytes: uvBytes }, { path: pyPath, bytes: pyBytes },
      ...(ffmpegSt.found && (ffmpegSt.source === 'managed' || isSameOrInside(ffmpegSt.path, kithRoot)) ? [{ path: ffmpegSt.path, bytes: ffBytes }] : []),
      ...(rbSt.ready && (rbSt.source === 'managed' || isSameOrInside(rbSt.path, kithRoot) || isSameOrInside(rbSt.path, songRoot)) ? [{ path: rbSt.path, bytes: rbBytes }] : []),
      ...venvItems.filter((v) => v.exists).map((v) => ({ path: v.path, bytes: v.bytes })),
      ...modelItems.filter((m) => m.exists).map((m) => ({ path: m.path, bytes: m.bytes })),
      ...cacheItems.filter((c) => c.exists).map((c) => ({ path: c.path, bytes: c.bytes })),
    ]

    return {
      scannedAt: now(),
      totalBytes: sumUniquePathBytes(managedSizeEntries),
      sharedBase: {
        runtimeRoot,
        legacyPending: !samePath(legacyRoot, runtimeRoot) && Boolean(safeLstat(join(legacyRoot, 'python')) || safeLstat(join(legacyRoot, 'bin', 'uv'))),
        uv: { installed: Boolean(safeStat(uvPath)?.isFile()), version: UV_VERSION, path: uvPath, bytes: uvBytes },
        python: { installed: hasManagedPython(pyPath), version: PY_VERSION, path: pyPath, bytes: pyBytes },
        ffmpeg: { ready: ffmpegSt.found, source: ffmpegSt.source, path: ffmpegSt.path || ffmpegSt.managedPath, bytes: ffBytes, repairRoute: '/local/ffmpeg/install' },
        rubberband: { ready: rbSt.ready, source: rbSt.source, path: rbSt.path, bytes: rbBytes, version: rbSt.version },
      },
      venvs: venvItems, models: modelItems, caches: cacheItems,
    }
  }

  /** @param {{ refresh?: boolean }} [opts] @returns {Promise<RuntimeOverview>} */
  async function getOverview({ refresh = false } = {}) {
    if (!refresh && cachedOverview && now() - cachedAt < cacheTtlMs) return cachedOverview
    if (!refresh && inFlightScan) return inFlightScan
    if (refresh && inFlightRefresh) return inFlightRefresh
    const myEpoch = refresh ? ++scanEpoch : scanEpoch
    const p = scanOverview().then((ov) => {
      if (myEpoch === scanEpoch) { cachedOverview = ov; cachedAt = now() }
      return ov
    }).finally(() => {
      if (inFlightScan === p) inFlightScan = null
      if (inFlightRefresh === p) inFlightRefresh = null
    })
    inFlightScan = p
    if (refresh) inFlightRefresh = p
    return p
  }

  /** 白名单安全缓存清理。 @param {{ target?: string }} [opts] @returns {Promise<RuntimeCacheClearResult>} */
  async function clearCache({ target = 'all' } = {}) {
    if (mutating) return failClear('已有运行环境清理或卸载任务正在执行，请稍后再试')
    const cleanTarget = String(target).trim()
    if (!cleanTarget || (cleanTarget !== 'all' && !SAFE_CACHE_DIRS.some((c) => c.id === cleanTarget))) {
      return failClear(`不支持的缓存清理目标：${cleanTarget.slice(0, 64)}（仅允许白名单项或 all）`)
    }
    const busyWhy = anyInstallerBusy()
    if (busyWhy) return failClear(`当前${busyWhy}，请等待完成后再清理缓存`)

    const layout = resolveLayout()
    const { kithRoot, cacheRoot, songRoot, venvPaths, cachePathMap } = layout
    const forbiddenRoots = [...baseForbiddenRoots(layout), ...Object.values(venvPaths)]
    const allowedRoots = [kithRoot, songRoot, cacheRoot, safeEnvParent(env.KITH_UV_CACHE_DIR, home), safeEnvParent(env.KITH_HF_HOME, home)].filter(Boolean)
    const targets = cleanTarget === 'all' ? SAFE_CACHE_DIRS : SAFE_CACHE_DIRS.filter((c) => c.id === cleanTarget)

    /** @type {Array<{ id: string, label: string, path: string }>} */
    const verified = []
    for (const spec of targets) {
      const check = assertSafeManagedPath(cachePathMap[spec.id] || spec.defaultPath(home), { allowedRoots, forbiddenRoots, label: spec.label, homeDir: home })
      if (!check.ok) return failClear(check.message)
      verified.push({ id: spec.id, label: spec.label, path: check.resolved })
    }

    mutating = true
    try {
      /** @type {Array<{ id: string, path: string, freedBytes: number }>} */
      const cleared = []
      let freedBytes = 0
      for (const item of verified) {
        const res = await clearManagedDirContents(item.path, () => {
          const w = anyInstallerBusy()
          return w ? { ok: false, message: `当前${w}，已中止清理缓存` } : assertSafeManagedPath(item.path, { allowedRoots, forbiddenRoots, label: item.label, homeDir: home })
        })
        if (!res.ok) return failClear(res.message, cleared, freedBytes)
        cleared.push({ id: item.id, path: item.path, freedBytes: res.freedBytes })
        freedBytes += res.freedBytes
      }
      log?.info?.(`已清理运行环境缓存（目标=${cleanTarget}，释放 ${freedBytes} 字节）`)
      return { ok: true, message: freedBytes > 0 ? '缓存清理完成' : '缓存目录已是空的', cleared, freedBytes }
    } finally { mutating = false; invalidateCache() }
  }

  /** 受控运行环境卸载（仅删除受管 venv 本身，绝不删模型/用户数据/外部目录）。 @param {{ id?: string, confirm?: boolean }} [opts] @returns {Promise<RuntimeUninstallResult>} */
  async function uninstallEnv({ id = '', confirm = false } = {}) {
    if (mutating) return { ok: false, message: '已有运行环境清理或卸载任务正在执行，请稍后再试' }
    if (confirm !== true) return { ok: false, message: '请先二次确认（confirm: true）后再卸载运行环境' }
    const spec = RUNTIME_VENV_SPECS.find((s) => s.id === id)
    if (!spec) return { ok: false, message: `未知的受管运行环境：${String(id || '').slice(0, 64)}` }

    const { busy, busyReason } = busyStateFor(spec.id)
    if (busy) return { ok: false, message: `无法卸载：${busyReason}，请等待任务结束或停止服务后再试` }

    const layout = resolveLayout()
    const { kithRoot, songRoot, venvPaths } = layout
    const forbiddenRoots = [...baseForbiddenRoots(layout), ...Object.entries(venvPaths).filter(([k]) => k !== spec.id).map(([, v]) => v)]
    const allowedRoots = spec.id === 'voice-edge' ? [kithRoot, safeEnvParent(env.KITH_PYENV, home)].filter(Boolean) : [kithRoot, songRoot]
    const check = assertSafeManagedPath(venvPaths[spec.id], { allowedRoots, forbiddenRoots, label: spec.label, homeDir: home })
    if (!check.ok) return { ok: false, message: check.message }
    if (!safeLstat(check.resolved)) {
      invalidateCache()
      return { ok: true, id: spec.id, removedPath: check.resolved, freedBytes: 0, message: `${spec.label}当前未安装` }
    }
    if (!looksLikeVenvDir(check.resolved)) {
      return { ok: false, message: `${spec.label}目录结构不像受管虚拟环境（缺少 pyvenv.cfg 或 bin/python），出于安全原因拒绝删除` }
    }

    mutating = true
    try {
      const res = await removeManagedVenvDir(check.resolved, () => {
        const cur = busyStateFor(spec.id)
        if (cur.busy) return { ok: false, message: `无法卸载：${cur.busyReason}，已中止操作` }
        const re = assertSafeManagedPath(check.resolved, { allowedRoots, forbiddenRoots, label: spec.label, homeDir: home })
        return !re.ok ? re : (looksLikeVenvDir(check.resolved) ? { ok: true } : { ok: false, message: `${spec.label}目录结构已变化，出于安全原因中止删除` })
      })
      if (!res.ok) return { ok: false, message: res.message }
      log?.info?.(`已卸载受管运行环境 ${spec.id}（${check.resolved}，释放 ${res.freedBytes} 字节）`)
      return { ok: true, id: spec.id, removedPath: check.resolved, freedBytes: res.freedBytes, message: `已卸载 ${spec.label}（模型权重与用户数据已完整保留）` }
    } finally { mutating = false; invalidateCache() }
  }

  return { getOverview, clearCache, uninstallEnv, invalidateCache }
}
