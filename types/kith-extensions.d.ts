// 用户扩展引擎（src/extensions/）共享 TypeScript 契约（M5-C1）

import type { Logger, LoggerFactory, UnknownRecord } from './kith-core.d.ts'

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

export interface ExtensionSettingSchema {
  key: string
  label: string
  type: ExtensionSettingType
  default?: string | number | boolean
  description?: string
  options?: ExtensionSettingOption[]
}

export interface ExtensionActionSchema {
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
  settings: ExtensionSettingSchema[]
  actions: ExtensionActionSchema[]
  ui?: string
}

export type ExtensionStatus =
  | 'enabled'
  | 'disabled'
  | 'untrusted'
  | 'changed'
  | 'safe-mode'
  | 'error'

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
  settings: UnknownRecord
  hasUi: boolean
}

export interface ExtensionListResult {
  ok: true
  dir: string
  safeMode: boolean
  list: ExtensionListItem[]
  legacyModulesNotice: {
    exists: boolean
    dir: string
    count: number
    names: string[]
  }
}

export interface ExtensionStorage {
  get: (key: string, fallback?: unknown) => unknown
  set: (key: string, value: unknown) => void
  delete: (key: string) => void
  all: () => UnknownRecord
}

export interface ExtensionMindApi {
  readonly experience: (o: UnknownRecord) => unknown
  readonly offer: (a: UnknownRecord) => () => void
  readonly recall: (query: string, opts?: UnknownRecord) => Promise<unknown>
  readonly recent: (opts?: number | UnknownRecord) => unknown
  readonly now: () => unknown
}

export interface ExtensionContext {
  readonly id: string
  readonly dir: string
  readonly dataDir: string
  readonly storage: ExtensionStorage
  readonly config: () => UnknownRecord
  readonly log: Logger
  readonly onDispose: (fn: () => unknown) => () => void
  readonly tool: (def: UnknownRecord | ((where: unknown) => unknown)) => () => void
  readonly dshTool: (def: UnknownRecord) => () => void
  readonly command: (name: string, handler: (arg: string, msg: unknown) => Promise<unknown> | unknown, opts?: { desc?: string; aliases?: string[]; sensitive?: boolean }) => () => void
  readonly on: (event: string, fn: (...args: unknown[]) => unknown) => () => void
  readonly claimMessage: (fn: (msg: unknown) => Promise<boolean> | boolean) => () => void
  readonly filter: (kind: 'reply' | 'items', fn: (value: unknown, info: unknown) => Promise<unknown> | unknown) => () => void
  readonly every: (ms: number, fn: () => Promise<unknown> | unknown, label?: string) => () => void
  readonly sendText: (chatId: string, text: string, replyTo?: unknown) => Promise<unknown>
  readonly sendImage: (chatId: string, src: unknown, replyTo?: unknown) => Promise<unknown>
  readonly sendVoice: (chatId: string, text: string, replyTo?: unknown) => Promise<unknown>
  readonly sendFile: (chatId: string, file: string, name?: string) => Promise<unknown>
  readonly sendSegments: (chatId: string, segs: unknown[], opts?: UnknownRecord) => Promise<unknown>
  readonly context: (fn: (args: unknown) => unknown) => () => void
  readonly rule: (fn: ((kind: string, cfg: UnknownRecord) => unknown) | string | string[]) => () => void
  readonly ask: (opts: string | UnknownRecord) => Promise<unknown>
  readonly mind: ExtensionMindApi | null
  readonly route: (subpath: string, handler: (req: unknown, res: unknown) => Promise<unknown> | unknown) => () => void
  readonly action: (actionId: string, handler: (payload?: UnknownRecord) => Promise<unknown> | unknown) => () => void
}

export interface ExtensionHostBridge {
  sendText?: (chatId: string, text: string, replyTo?: unknown) => Promise<unknown>
  sendImage?: (chatId: string, src: unknown, replyTo?: unknown) => Promise<unknown>
  sendVoice?: (chatId: string, text: string, replyTo?: unknown) => Promise<unknown>
  sendFile?: (chatId: string, file: string, name?: string) => Promise<unknown>
  sendSegments?: (chatId: string, segs: unknown[], opts?: UnknownRecord) => Promise<unknown>
  ask?: (opts: UnknownRecord) => Promise<unknown>
  mindFor?: (extId: string) => ExtensionMindApi | null
  isReservedCommand?: (name: string) => boolean
  isBuiltinTool?: (name: string) => boolean
  onToolsChanged?: () => void
}

export interface ExtensionsEngineDeps {
  extensionsDir?: string
  legacyModulesDir?: string
  getConfig: () => import('./kith-core.d.ts').ConfigObject
  setConfig: (next: unknown) => unknown
  logger: LoggerFactory
  host: ExtensionHostBridge
}

export interface ExtCommandEntry {
  name: string
  aliases: string[]
  desc: string
  module: string
  sensitive?: boolean
  run: (arg: string, msg: unknown) => Promise<unknown>
}

export interface ExtRuntimeStore {
  id: string
  dir: string
  manifest: ExtensionManifest
  tools: Array<unknown>
  dshTools: Array<UnknownRecord & { name: string; module: string }>
  commands: ExtCommandEntry[]
  listeners: Map<string, Array<(...args: unknown[]) => unknown>>
  claimers: Array<(msg: unknown) => Promise<boolean> | boolean>
  filters: {
    reply: Array<(v: unknown, info: unknown) => unknown>
    items: Array<(v: unknown, info: unknown) => unknown>
  }
  rules: Array<unknown>
  contexts: Array<(args: unknown) => unknown>
  actions: Map<string, (payload?: UnknownRecord) => Promise<unknown> | unknown>
  offs: Array<() => unknown>
}

export interface ExtRecord {
  id: string
  dir: string
  manifest: ExtensionManifest | null
  hash: string
  status: ExtensionStatus
  lastError: string
  startedAt: number
  stopped: boolean
  store: ExtRuntimeStore | null
}
