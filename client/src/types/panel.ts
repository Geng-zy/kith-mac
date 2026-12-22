import type { PersonaItem, SongStatus } from './api'
import type { KithConfig } from './config'
import type { MindCounts, MindParamSpec, MindSleepReport, MindUsageSummary } from './mind'

export interface FeatureStatusItem {
  id: string
  name: string
  running?: string | null
  enabled?: boolean
  error?: string
  tab?: string
  description?: string
  version?: string
  platform?: string
  platformFeature?: boolean
}

export interface ChannelCaps {
  text?: boolean
  reply?: boolean
  images?: boolean
  quote?: boolean
  markdown?: boolean
  qrLogin?: boolean
  audioNative?: boolean
  threads?: boolean
  faces?: boolean
  stickers?: boolean
  voice?: boolean
  files?: boolean
  recall?: boolean
  poke?: boolean
  react?: boolean
  typing?: boolean
  history?: boolean
  forward?: boolean
  card?: boolean
  friendRequests?: boolean
  groupRequests?: boolean
  profile?: boolean
  groupAdmin?: boolean
}

export interface ChannelFeatureCategory {
  id: string
  label: string
  items: Array<{ key: string; label: string; supported: boolean }>
}

export interface ChannelQrRoutes {
  startPath: string
  pollPath: string
  cancelPath?: string
  logoutPath?: string
}

export interface ChannelMeta {
  id: string
  label: string
  description?: string
  authType?: string
  configPath?: string
  configSection?: string
  navTarget?: string
  docsHint?: string
  defaultL2Caps?: Record<string, boolean>
  qrRoutes?: ChannelQrRoutes | null
}

export interface ChannelStatus {
  platform: string
  label: string
  state: string
  ready?: boolean
  caps?: ChannelCaps
  features?: ChannelCaps
  featureCategories?: ChannelFeatureCategory[]
  meta?: ChannelMeta | null
  outbox?: { count: number; oldestAt?: number }
  problem?: string
  lastError?: string
  login?: { uin?: string; nickname?: string; username?: string } | null
  endpoint?: { httpUrl?: string; wsUrl?: string }
  counts?: { friends?: number; groups?: number }
}

export interface OneBotStatus {
  state: string
  login?: { uin?: string; nickname?: string } | null
  endpoint?: { httpUrl?: string; wsUrl?: string }
  problem?: string
}

export interface PanelSessionRecord {
  sessionId?: string
  mode?: string
  sessions?: Record<string, string>
  privacyRevision?: Record<string, string>
  preset?: string
  level?: string
  createdAt?: number
  lastInput?: number
  lastAt?: number
  title?: string
  model?: string
  debugSeeded?: boolean
  privacyBlocked?: Record<string, string>
}

export interface PanelStats {
  received?: number
  sent?: number
  voice?: number
  stickers?: number
  errors?: number
  day?: string
}

export interface PanelState {
  ok?: boolean
  version: string
  apiVersion?: number
  pendingRestart?: { fromVersion: string; toVersion: string; usedSource: string; updatedAt: string } | null
  home?: string
  config: KithConfig
  onebot: OneBotStatus
  channels?: ChannelStatus[]
  outbox?: { count: number; oldestAt?: number }
  stats?: PanelStats
  offpeak?: { peak?: boolean; next?: number }
  mood?: { value?: number; label?: string; reason?: string; history?: unknown[] }
  stickers?: { count?: number }
  diary?: { next?: string; last?: Record<string, unknown> }
  qzoneSocial?: { count?: number; lastRun?: number; lastReplyCheck?: number; history?: unknown[] }
  mind?: {
    sleep?: { at?: number; quality?: number; report?: MindSleepReport }
    usage?: MindUsageSummary
    counts?: MindCounts
    ready?: boolean
  }
  avatar?: { custom?: boolean; at?: number }
  voice?: { edgeInstalled?: boolean; custom?: { url?: string } }
  song?: SongStatus
  sessions?: Record<string, PanelSessionRecord>
  sessionHealth?: Array<{ chatId: string; status: string; detail?: string }>
  workspaceDir?: string
  workspaceReal?: string
  personas?: PersonaItem[]
  modules?: FeatureStatusItem[]
  bridge?: Record<string, unknown>
}

export interface ConnectionSummary {
  ok: boolean
  cls: 'ok' | 'warn' | 'err' | ''
  text: string
  detail: string
  warn?: boolean
}

export interface JumpTarget {
  section?: string
  subTab?: string
  setting?: MindParamSpec
}

export interface PageLoadState {
  loading: boolean
  error: string
  retry: (signal?: AbortSignal) => Promise<void> | void
}

export type DraftUpdater = KithConfig | ((prev: KithConfig) => KithConfig)
export type DraftSetter = (next: DraftUpdater) => void

export interface UpdateCheckResult {
  ok?: boolean
  installKind?: string
  currentVersion?: string
  latestVersion?: string
  hasUpdate?: boolean
  notes?: string
  releaseNotes?: string
  publishedAt?: string
  releaseUrl?: string
  cliUpgradeCmd?: string
  message?: string
  preservedLink?: boolean
  viaMirror?: boolean
  usedSource?: string
  updated?: boolean
  needsRestart?: boolean
  updatedVersion?: string
}
export type SaveConfigFn = (patch?: Partial<KithConfig>, immediate?: boolean) => Promise<boolean>
export type GoFn = (id: string, target?: JumpTarget) => void
export type ToastKind = 'ok' | 'err' | ''
export type ToastFn = (msg: unknown, kind?: ToastKind) => void

export interface TabPageProps {
  st: PanelState
  draft: KithConfig
  setDraft: DraftSetter
  save: SaveConfigFn
  toast: ToastFn
  reload: (signal?: AbortSignal) => Promise<void>
  go: GoFn
  jump: JumpTarget | null
  connection: ConnectionSummary
  displayName: string
  coreReady: boolean
  openWizard: () => void
  pageState: PageLoadState
  platformId?: string
  slot?: string
  updateInfo?: UpdateCheckResult | null
  onUpdateInfo?: (next: UpdateCheckResult | null) => void
  onSubTabChange?: (pageId: string, subTab: string, userPicked?: boolean) => void
}
