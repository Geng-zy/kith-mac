import type {
  LocalImageBaseModel,
  LocalImageDownloadSource,
  LocalImagePresetId,
} from './config'

export interface ApiBase {
  ok?: boolean
  aborted?: boolean
  message?: string
  error?: string
}

export type ApiResponse<T extends object = Record<string, never>> = T & ApiBase

export interface ApiGetOptions {
  signal?: AbortSignal
}

export function errMsg(err: unknown, fallback = '未知错误'): string {
  if (err instanceof Error) return err.message || fallback
  if (typeof err === 'string') return err || fallback
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as { message?: unknown }).message
    if (typeof m === 'string' && m) return m
  }
  return fallback
}

export interface ModelDescriptor {
  provider: string
  model: string
  name?: string
  reasoning?: boolean | { effort?: string; supported?: boolean; levels?: string[] }
  vision?: boolean
}

export interface ModelsResponse {
  list?: ModelDescriptor[]
}

export interface UsageBreakdownRow {
  key: string
  runs: number
  promptTokens?: number
  completionTokens?: number
  cachedTokens?: number
  totalTokens: number
  total?: number
  cost: number
  cacheHitRate: number
}

export interface UsageRangeSummary {
  runs: number
  promptTokens?: number
  completionTokens?: number
  cachedTokens?: number
  totalTokens: number
  total?: number
  cost: number
  cacheHitRate: number
  peakCost?: number
  offPeakCost?: number
  peakTokens?: number
  freshCost?: number
  cachedCost?: number
  outputCost?: number
  unpricedCalls?: number
  unpricedTokens?: number
  assumedCalls?: number
  peakRatio?: number
  unpricedModels?: Array<{ model: string; calls?: number; tokens?: number }>
  byModule?: UsageBreakdownRow[]
  byChat?: UsageBreakdownRow[]
  byModel?: UsageBreakdownRow[]
}

export interface UsageResponse {
  currency?: string
  peak?: boolean
  days?: number
  range?: string
  ranges?: {
    today: UsageRangeSummary
    yesterday: UsageRangeSummary
    last7: UsageRangeSummary
    last30: UsageRangeSummary
  }
  current?: UsageRangeSummary
}

export interface LogEntry {
  t: number
  time: string
  level: string
  area: string
  text: string
}

export interface LogsResponse {
  entries?: LogEntry[]
}

export interface FaceDescriptor {
  id: string | number
  name: string
}

export interface EmojiDescriptor {
  char: string
  name: string
  id: string | number
}

export interface FacesResponse {
  faces?: FaceDescriptor[]
  emojis?: EmojiDescriptor[]
}

export interface ChatNamesResponse {
  private?: Record<string, string>
  groups?: Record<string, string>
}

export interface BackupEntry {
  name: string
  bytes: number
  at: number
  createdAt?: string
  remote?: boolean
  parts?: number
}

export interface BackupJob {
  running?: boolean
  step?: string
  progress?: number
  total?: number
  done?: boolean
  ok?: boolean | null
  message?: string
  error?: string
  log?: string[]
  kind?: string
  result?: {
    name?: string
    files?: number
    message?: string
    skipped?: string[]
  }
}

export interface BackupPendingRestore {
  name?: string
  at?: number
  reason?: string
  files?: number
  createdAt?: string
}

export interface BackupDeferredSessions {
  remaining?: number
  target?: string
}

export interface BackupStateResponse {
  job?: BackupJob | null
  list?: BackupEntry[]
  remote?: BackupEntry[]
  pending?: BackupPendingRestore | null
  deferredSessions?: BackupDeferredSessions | null
  modules?: string[]
  dir?: string
}

export interface AsrStatusResponse {
  enabled?: boolean
  message?: string
}

export interface BreezeStatusResponse {
  mode?: string
  hasKey?: boolean
  online?: boolean
  balance?: number | string | null
  note?: string
  emailSet?: boolean
  passwordSet?: boolean
  autoClaim?: boolean
  lastClaimAt?: number
  lastTier?: string
}

export interface KnowledgeEntry {
  id: string
  title: string
  text: string
  source?: string
  folder?: string
  tags?: string[]
  enabled?: boolean
  at?: number
  updatedAt?: number
  hits?: number
}

export interface KnowledgeFileItem {
  path: string
  title: string
  scope: string
}

export interface KnowledgeHit {
  path: string
  snippet: string
}

export interface KnowledgeListResponse {
  list?: KnowledgeFileItem[]
  items?: KnowledgeEntry[]
}

export interface KnowledgeReadResponse {
  text?: string
  total?: number
  truncated?: boolean
}

export interface KnowledgeSearchResponse {
  list?: KnowledgeHit[]
  hasMore?: boolean
}

export interface OnebotDiagnoseItem {
  ok?: boolean
  label: string
  detail?: string
  hint?: string
}

export interface OnebotDiagnoseResponse {
  busy?: boolean
  problem?: string
  items?: OnebotDiagnoseItem[]
}

export interface HostModelItem {
  provider: string
  model: string
  name: string
  vision?: boolean
  reasoning?: boolean | null
}

export interface ModelsListResponse {
  list?: HostModelItem[]
}

export interface ModelPingResponse {
  ms?: number
}

export interface GroupsTitleItem {
  title: string
  count: number
  members: Array<{ id: string; name: string }>
}

export interface GroupsTitlesResponse {
  groups?: Array<{ groupId: string; name?: string }>
  titles?: GroupsTitleItem[]
}

export interface SecretaryLogItem {
  at: number
  allowed?: boolean
  reason?: string
}

export interface SecretaryDayCount {
  allowed?: number
  blocked?: number
}

export interface SecretaryStats {
  allowed?: number
  blocked?: number
  days?: Record<string, SecretaryDayCount>
}

export interface SecretaryResponse {
  list?: SecretaryLogItem[]
  stats?: SecretaryStats
}

export interface ImageGalleryItem {
  file: string
  bytes: number
  at: number
  prompt?: string
}

export interface ImageGalleryResponse {
  items?: ImageGalleryItem[]
  total?: number
  limit?: number
  dir?: string
}

export interface StickerItem {
  md5: string
  dhash?: string
  file: string
  name: string
  tags?: string[]
  from?: string
  at?: number
  width?: number
  height?: number
  bytes?: number
  emojiId?: string
  summary?: string
  uses?: number
  lastUsed?: number
  primary?: boolean
  variantOf?: string
}

export interface StickersResponse {
  items?: StickerItem[]
  dir?: string
}

export interface StickerCaptionJob {
  running?: boolean
  total?: number
  done?: number
  ok?: number
  failed?: number
  skipped?: number
  last?: string
  model?: string
  message?: string
}

export interface BreezeVoiceItem {
  id: string
  name?: string
  origin?: string
  desc?: string
}

export interface BreezeVoicesResponse {
  voices?: BreezeVoiceItem[]
}

export interface VoiceSongVoicesResponse {
  available?: boolean
  voices?: SongVoiceEntry[]
  message?: string
}

export interface VoiceTestResponse {
  mime?: string
  data?: string
}

export interface DoubaoVoicePreset {
  id: string
  name: string
  version: '2.0' | '1.0' | string
  resourceId: string
  gender: 'female' | 'male' | string
  desc: string
}

export interface DoubaoVoicesResponse {
  voices?: DoubaoVoicePreset[]
}

export interface FishKeyPoolItem {
  mask: string
  failures: number
  cooling: boolean
  cooldownRemainingMs: number
  lastError?: string
}

export interface FishBalanceResponse {
  hasKey?: boolean
  credit?: string | number | null
  note?: string
  poolStatus?: {
    total: number
    available: number
    cooling: number
    items: FishKeyPoolItem[]
  }
}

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

export interface LocalImageBaseModelInfo {
  id: LocalImageBaseModel
  label: string
  defaultSteps: number
  supportsEdit: boolean
}

export interface ImageLocalStatusResponse {
  ok?: boolean | null
  supported?: boolean
  ready?: boolean
  running?: boolean
  pending?: number
  step?: string
  model?: string
  python?: string
  modelBytes?: number
  remainingBytes?: number
  memoryGiB?: number
  reusedModel?: boolean
  reusedPython?: boolean
  presets?: LocalImagePresetInfo[]
  activePreset?: LocalImagePresetId
  activeModelLabel?: string
  activeBaseModel?: LocalImageBaseModel
  supportsEdit?: boolean
  recommendedSteps?: number
  downloadSource?: LocalImageDownloadSource
  legacyFallback?: boolean
  baseModels?: LocalImageBaseModelInfo[]
  loraCount?: number
  loraValid?: boolean
  image?: string
  message?: string
}

export interface ImageCodexStatusResponse {
  loggedIn?: boolean
  email?: string
  accountId?: string
  state?: string
  error?: string
  url?: string
  needPaste?: boolean
}

export interface ImageAppearanceItem {
  file: string
  primary?: boolean
}

export interface ImageAppearanceResponse {
  list?: ImageAppearanceItem[]
  description?: string
  max?: number
}

export interface ImageLastError {
  at: number
  provider?: string
  message?: string
}

export interface VideoPendingItem {
  id: string
  chatId: string
  prompt: string
  seconds?: number
  provider: string
  createdAt: number
  expiresAt: number
}

export interface VideoStatusResponse {
  provider?: string
  active?: boolean
  running?: boolean
  understandReady?: boolean
  pending?: VideoPendingItem[]
  lastJob?: {
    provider: string
    prompt: string
    file?: string
    ok?: boolean
    error?: string
    at: number
    selfCheck?: { ok: boolean; source?: string; summary?: string; error?: string } | null
  } | null
}

export interface VideoUnderstandStatusResponse {
  ffmpegReady?: boolean
  entries?: number
  maxEntries?: number
  cacheBytes?: number
}

export interface ImageStatusResponse {
  lastError?: ImageLastError | null
}

export interface DiaryRecord {
  at: number
  text: string
  ok?: boolean
  tid?: string
  dryRun?: boolean
  visibility?: string
  target_uins?: string[]
  error?: string
  deletedAt?: number
  warnings?: string[]
  remoteCheckedAt?: number
  images?: string[]
  mode?: string
  source?: string
}

export interface DiaryHistoryResponse {
  items?: DiaryRecord[]
  list?: DiaryRecord[]
  next?: string
  automatic?: { available: boolean; reason?: string; count?: number; limit?: number }
  warning?: string
}

export interface QzoneSocialHistoryItem {
  at: number
  kind: string
  who?: string
  post?: string
  text?: string
}

export interface QzoneSocialStateResponse {
  count?: number
  lastReplyCheck?: number
  lastRun?: number
  history?: QzoneSocialHistoryItem[]
}

export interface DiaryFriendItem {
  qq: string
  name?: string
}

export interface DiaryFriendsResponse {
  friends?: DiaryFriendItem[]
}

export interface DiaryPreviewMedia {
  id: string
  src: string
  caption?: string
  kind?: string
  sourceKind?: string
  platform?: string
  title?: string
}

export interface DiaryPreviewResponse {
  label?: string
  text?: string
  media?: DiaryPreviewMedia[]
  warnings?: string[]
}

export interface DiaryArchiveResponse {
  count?: number
  lastAt?: number
  error?: string
}

export interface SongVoiceEntry {
  id: string
  hasIndex?: boolean
  hasProfile?: boolean
}

export interface SongInstallProgress {
  kind?: string
  done: number
  speed: number
  total?: number
  name?: string
}

export interface SongInstallState {
  running?: boolean
  step?: string
  stepIndex: number
  stepAt: number
  startedAt: number
  stepHint?: string
  steps?: string[]
  progress?: SongInstallProgress | null
  log: string[]
  ok?: boolean | null
  error?: string
  message?: string
}

export interface SongJob {
  id?: string
  song?: string
  songId?: string
  title?: string
  stage?: string
  voice?: string
  pitch?: number
  step?: string
  progress?: number
  at: number
  ok?: boolean | null
  error?: string
  message?: string
  running?: boolean
  out?: string
  duration?: number
}

export interface SongStatus {
  enabled?: boolean
  ready?: boolean
  root?: string
  defaultRoot: string
  rootCheck?: { ok: boolean; path?: string; message?: string; warn?: string; freeGB?: number | null }
  pypiMirror?: string
  parts: Record<string, boolean>
  voices: SongVoiceEntry[]
  profileJob?: SongJob | null
  separatorLinks?: string[]
  voice?: string
  install: SongInstallState
  current?: SongJob | null
  queue: SongJob[]
  history: SongJob[]
  message?: string
}

export interface SongSearchItem {
  id: string | number
  name: string
  artists?: string
  durationSec: number
  vip?: boolean
}

export interface SongSearchResponse {
  list?: SongSearchItem[]
}

export interface SongAccountResponse {
  nickname?: string
  vip?: boolean
}

export interface PersonaItem {
  id: string
  name: string
  nickname?: string
  tags?: string[]
  chars?: number
  body?: string
  source?: string
  builtin?: boolean
}

export interface PersonaGetResponse {
  persona?: PersonaItem
  draft?: { body: string; at?: number } | null
}

export interface FfmpegStatusResponse {
  found?: boolean
  path?: string
  source?: 'config' | 'managed' | 'path' | 'homebrew' | 'usr-local' | 'missing' | string
  managedPath?: string
  supported?: boolean
  platform?: string
  arch?: string
}

export interface QrLoginSessionSnapshot {
  id: string
  provider: string
  url: string
  qrDataUrl?: string
  status: 'pending' | 'scanned' | 'confirmed' | 'expired' | 'cancelled' | 'error' | string
  message: string
  createdAt?: number
  expiresAt?: number
  pollCount?: number
  hasCredential?: boolean
}

export interface QrLoginStartResponse {
  session?: QrLoginSessionSnapshot
}

export interface QrLoginPollResponse {
  session?: QrLoginSessionSnapshot
  loggedIn?: boolean
}

export interface BiliAccountStatus {
  loggedIn: boolean
  paused: boolean
  pauseReason?: string
  pausedAt?: number
  mid?: string
  uname?: string
  hasBuvid?: boolean
  updatedAt?: number
}

export interface BiliShotItem {
  file: string
  bvid: string
  title?: string
  page?: number
  source?: string
  bytes?: number
  createdAt: number
}

export interface BiliStatusResponse {
  active: boolean
  videoUnderstandReady: boolean
  account: BiliAccountStatus
  shotsCount: number
  maxEntries: number
  throttleSec: number
  queueLimit: number
}

export interface BiliShotsResponse {
  items: BiliShotItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export type RuntimeVenvId = 'mind' | 'imagegen' | 'song-separator' | 'song-applio' | 'voice-edge'

export interface RuntimeVenvItem {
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

export interface RuntimeModelItem {
  id: string
  label: string
  path: string
  exists: boolean
  bytes: number
  userOwned: boolean
}

export interface RuntimeCacheItem {
  id: string
  label: string
  description: string
  path: string
  exists: boolean
  bytes: number
}

export interface RuntimeSharedBase {
  runtimeRoot: string
  legacyPending: boolean
  uv: { installed: boolean; version: string; path: string; bytes: number }
  python: { installed: boolean; version: string; path: string; bytes: number }
  ffmpeg: { ready: boolean; source: string; path: string; bytes: number; repairRoute: string }
  rubberband: { ready: boolean; source: string; path: string; bytes: number; version: string }
}

export interface RuntimeOverviewResponse {
  scannedAt: number
  totalBytes: number
  sharedBase: RuntimeSharedBase
  venvs: RuntimeVenvItem[]
  models: RuntimeModelItem[]
  caches: RuntimeCacheItem[]
}

export interface RuntimeCacheClearResponse {
  cleared: Array<{ id: string; path: string; freedBytes: number }>
  freedBytes: number
}

export interface RuntimeUninstallResponse {
  id?: RuntimeVenvId
  removedPath?: string
  freedBytes?: number
}

export type ExtensionPermission =
  | 'tools'
  | 'commands'
  | 'hooks'
  | 'timers'
  | 'media'
  | 'llm'
  | 'mind'
  | 'routes'
  | 'ui'

export type ExtensionSettingType = 'string' | 'number' | 'boolean' | 'select'

export interface ExtensionSettingOption {
  value: string
  label: string
}

export interface ExtensionSettingField {
  key: string
  label: string
  type: ExtensionSettingType
  default?: string | number | boolean
  description?: string
  options?: ExtensionSettingOption[]
}

export interface ExtensionActionDef {
  id: string
  label: string
  description?: string
}

export interface ExtensionManifest {
  id: string
  name: string
  version: string
  description: string
  author?: string
  entry: string
  permissions: ExtensionPermission[]
  settings: ExtensionSettingField[]
  actions: ExtensionActionDef[]
  ui?: string
}

export type ExtensionStatus =
  | 'enabled'
  | 'disabled'
  | 'untrusted'
  | 'changed'
  | 'safe-mode'
  | 'error'

export interface ExtensionLegacyModulesNotice {
  exists: boolean
  dir: string
  count: number
  names: string[]
}

export interface ExtensionListItem {
  id: string
  dir: string
  status: ExtensionStatus
  manifest: ExtensionManifest | null
  hash: string
  trustedHash: string
  enabled: boolean
  lastError: string
  startedAt: number
  settings: Record<string, unknown>
  hasUi: boolean
}

export interface ExtensionListResponse {
  dir?: string
  safeMode?: boolean
  list?: ExtensionListItem[]
  legacyModulesNotice?: ExtensionLegacyModulesNotice
}

export interface ExtensionMutationResponse {
  item?: ExtensionListItem | null
  list?: ExtensionListItem[]
}

export interface ExtensionConfigResponse {
  settings?: Record<string, unknown>
}

export interface ExtensionActionResponse {
  result?: unknown
}

export interface ExtensionSafeModeResponse {
  safeMode?: boolean
  list?: ExtensionListItem[]
}

export interface ExtensionUiResponse {
  id?: string
  html?: string
}
