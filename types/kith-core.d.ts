// Core & Security & Persona & Integration domain TypeScript contracts (Phase 1-C2)

export type UnknownRecord = Record<string, unknown>

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogEntry {
  t: number
  time: string
  level: LogLevel
  area: string
  text: string
}

export interface Logger {
  debug: (...args: unknown[]) => void
  info: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
  child?: (area: string) => Logger
  recent?: (n?: number) => LogEntry[]
  onLog?: (fn: (entry: LogEntry) => void) => () => void
  clear?: () => void
}

export interface LoggerFactory {
  child: (area: string) => Logger
  recent?: (limit?: number, filter?: { level?: LogLevel; area?: string }) => LogEntry[]
  onEntry?: (fn: (entry: LogEntry) => void) => () => void
}

export type AccessLevel = 'full' | 'social' | 'chat'

export type ProfilePermLevel = 'owner' | 'never' | 'whitelist'

export interface ChatRef {
  platform: string
  kind: 'private' | 'group'
  id: string
}

export interface PersonRef {
  platform: string
  id: string
}

export interface AllowConfig {
  private: string[]
  groups: string[]
}

export interface ModelSpec {
  provider: string
  model: string
}

export type HumanizeMode = 'smart' | 'always' | 'rules-only' | 'off'
export type HumanizeModelSource = 'auto-flash' | 'custom' | 'local'
export type HumanizeEffort = 'none' | 'low' | 'medium'

export interface ChatHumanizeConfig {
  mode: HumanizeMode
  modelSource: HumanizeModelSource
  customModel: ModelSpec
  effort: HumanizeEffort
  timeoutMs: number
}

export interface ExtensionTrustEntry {
  hash: string
  enabled: boolean
}

export interface ExtensionsConfig {
  safeMode: boolean
  trusted: Record<string, ExtensionTrustEntry>
  settings: Record<string, UnknownRecord>
}

export interface ChatModelRule {
  chatId: string
  provider: string
  model: string
}

export type LocalImagePresetId = 'z-image-turbo-4bit' | 'flux2-klein-4bit' | 'qwen-image-2.1-4bit' | 'custom'
export type LocalImageDownloadSource = 'auto' | 'hf-mirror' | 'modelscope' | 'huggingface'
export type LocalImageCustomSource = 'huggingface' | 'modelscope' | 'local'
export type LocalImageBaseModel = 'z-image-turbo' | 'z-image' | 'flux2-klein' | 'flux1-schnell' | 'flux1-dev' | 'qwen-image' | 'qwen-image-2.1'

export interface LocalImagePresetInfo {
  id: Exclude<LocalImagePresetId, 'custom'>
  label: string
  memoryHint: string
  sizeGiB: number
  defaultSteps: number
  supportsEdit: boolean
  baseModel: LocalImageBaseModel
  hfRepo: string
  revision: string
  modelscopeRepo: string
  licenseUrl: string
  installed: boolean
}

export interface LocalImageStatus {
  supported: boolean
  ready: boolean
  running: boolean
  step: string
  message: string
  ok: boolean | null
  model: string
  python: string
  reusedModel: boolean
  reusedPython: boolean
  modelBytes: number
  remainingBytes: number
  memoryGiB: number
  pending: number
  presets: LocalImagePresetInfo[]
  activePreset: LocalImagePresetId
  activeModelLabel: string
  activeBaseModel: LocalImageBaseModel
  supportsEdit: boolean
  recommendedSteps: number
  downloadSource: LocalImageDownloadSource
  legacyFallback: boolean
  baseModels: Array<{ id: LocalImageBaseModel; label: string; defaultSteps: number; supportsEdit: boolean }>
  loraCount: number
  loraValid: boolean
}

export interface ConfigObject extends UnknownRecord {
  enabled: boolean
  dryRun: boolean
  debug: boolean
  setupDone: boolean
  botQQ: string
  ownerQQ: string
  ownerName: string
  ownerLevel: AccessLevel
  allow: AllowConfig
  drawAllow: AllowConfig
  gateway: string
  workspaceDir: string
  longTasks: boolean
  subagentBackground: boolean
  approvalNotify: boolean
  approvalViaQQ: boolean
  freedom: boolean
  model: {
    vision: 'auto' | 'on' | 'off'
    visionModel: ModelSpec
    visionReasoningEffort: string
    [k: string]: unknown
  }
  chatModels: ChatModelRule[]
  profilePerms: Record<string, ProfilePermLevel>
  platforms: Record<string, UnknownRecord>
  group: UnknownRecord
  voice: UnknownRecord
  stickers: UnknownRecord
  diary: UnknownRecord
  qzoneSocial: UnknownRecord
  local: { ffmpegPath?: string }
  imageGen: {
    localSteps?: number
    localModelPreset?: LocalImagePresetId
    downloadSource?: LocalImageDownloadSource
    customSource?: LocalImageCustomSource
    customModel?: string
    customBaseModel?: LocalImageBaseModel
    loraPaths?: string[]
    loraScale?: number
    [k: string]: unknown
  }
  song: UnknownRecord
  mind: UnknownRecord
  memory: UnknownRecord
  merge: UnknownRecord
  titleFilter: UnknownRecord
  memberFilter: UnknownRecord
  files: UnknownRecord
  security: UnknownRecord
  browser: UnknownRecord
  cost: UnknownRecord
  backup: UnknownRecord
  ext: Record<string, UnknownRecord>
  extensions?: ExtensionsConfig
  usage: { pricing: Record<string, UnknownRecord> } & UnknownRecord
  bridge: UnknownRecord
  persona: { current: string } & UnknownRecord
  qqApi: { enabled: boolean } & UnknownRecord
  web?: {
    enabled?: boolean
    searchUrl?: string
    maxResults?: number
    timeoutSec?: number
    [k: string]: unknown
  }
  notice: UnknownRecord
  snowluma: UnknownRecord
}

export interface DshPluginHost {
  logger?: Partial<Record<LogLevel, (...args: unknown[]) => void>>
  [k: string]: unknown
}

export type RuntimeVenvId = 'mind' | 'imagegen' | 'song-separator' | 'song-applio' | 'voice-edge'

export interface UpstreamIsolationConflict {
  readonly package: string
  readonly envs: readonly RuntimeVenvId[]
  readonly constraints: Readonly<Record<string, string>>
  readonly reason: string
}

export interface RuntimeVenvSpec {
  readonly id: RuntimeVenvId
  readonly label: string
  readonly description: string
  readonly pythonVersion: string
  readonly defaultPath: (home?: string) => string
  readonly packages: readonly string[]
  readonly optionalPackages: Readonly<Record<string, string>>
  readonly alignedSharedPackages: readonly string[]
  readonly requirementsFile?: string
  readonly upstreamRepo?: string
  readonly upstreamCommit?: string
  readonly isolationReason: string
}

export interface SafeCacheDirSpec {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly safeToClear: boolean
  readonly envVar?: string
  readonly defaultPath: (home?: string) => string
}

export interface RuntimeMigrateOptions {
  homeDir?: string
  legacyRoot?: string
  runtimeRoot?: string
  venvDirs?: readonly string[]
  extraVenvDirs?: readonly string[]
  log?: {
    debug?: (msg: string) => void
    info?: (msg: string) => void
    warn?: (msg: string) => void
  }
  renameImpl?: typeof import('node:fs').renameSync
}

export type RuntimeMigrateSkipReason = 'custom_python_root' | 'same_root' | 'in_flight'

export interface RuntimeMigrateResult {
  skipped: boolean
  reason?: RuntimeMigrateSkipReason
  migratedPython: boolean
  migratedUv: boolean
  cleanedLegacyBin: boolean
  rewrittenVenvs: string[]
  brokenVenvs: string[]
  errors: string[]
}

export interface RuntimeVenvInventoryItem {
  id: RuntimeVenvId
  label: string
  description: string
  path: string
  exists: boolean
  healthy: boolean
  busy: boolean
  busyReason: string
  bytes: number
  packages: readonly string[]
  isolationNote: string
  repairRoute: string
}

export interface RuntimeModelInventoryItem {
  id: string
  label: string
  path: string
  exists: boolean
  bytes: number
  userOwned: boolean
}

export interface RuntimeCacheInventoryItem {
  id: string
  label: string
  description: string
  path: string
  exists: boolean
  bytes: number
}

export interface RuntimeOverview {
  scannedAt: number
  totalBytes: number
  sharedBase: {
    runtimeRoot: string
    legacyPending: boolean
    uv: { installed: boolean; version: string; path: string; bytes: number }
    python: { installed: boolean; version: string; path: string; bytes: number }
    ffmpeg: { ready: boolean; source: string; path: string; bytes: number; repairRoute: string }
    rubberband: { ready: boolean; source: string; path: string; bytes: number; version: string }
  }
  venvs: RuntimeVenvInventoryItem[]
  models: RuntimeModelInventoryItem[]
  caches: RuntimeCacheInventoryItem[]
}

export interface RuntimeCacheClearResult {
  ok: boolean
  message: string
  cleared: Array<{ id: string; path: string; freedBytes: number }>
  freedBytes: number
}

export interface RuntimeUninstallResult {
  ok: boolean
  message: string
  id?: RuntimeVenvId
  removedPath?: string
  freedBytes?: number
}
