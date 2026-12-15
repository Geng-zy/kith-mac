// Mind & Mind-Adapter domain TypeScript contracts (Phase 1-C2)

export interface MindLog {
  debug: (...args: unknown[]) => void
  info: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
}

export interface MindPlace {
  kind: 'private' | 'group' | 'other'
  id?: string
  platform?: string
}

export interface MindModelRequest {
  scene: string
  system: string
  text: string
  maxTokens: number
  reasoningEffort?: string
  signal?: AbortSignal
}

export interface MindCreateOptions {
  dir?: string
  ownerId?: string
  publicName?: string
  ownerName?: () => string
  place?: (window: unknown) => Partial<MindPlace> | null | undefined
  now?: () => number
  log?: MindLog
  memoryDb?: boolean
  random?: () => number
  model?: (request: MindModelRequest) => Promise<string | { text: string, tokens?: number }>
}

export interface MindStmt {
  run: (...args: unknown[]) => { changes: number, lastInsertRowid?: number | bigint }
  get: (...args: unknown[]) => Record<string, unknown> | undefined
  all: (...args: unknown[]) => Array<Record<string, unknown>>
}

export interface MindStoreHandle {
  get: <T>(key: string, fallback?: T) => T
  set: (key: string, value: unknown) => void
  del: (key: string) => void
  delete?: (key: string) => void
  tx: <T>(fn: () => T) => T
  onRollback?: (fn: () => void) => void
  checkpoint?: (mode?: 'PASSIVE' | 'FULL' | 'RESTART' | 'TRUNCATE') => void
  prep: (sql: string) => MindStmt
  snapshot: (target: string) => void
  bytes: () => Buffer
  check: () => unknown
  raw?: unknown
}

export interface MindEpisodeData {
  kind?: string
  about?: string
  secret?: boolean
  privateOnly?: boolean
  publicSource?: string
  publicSummary?: string
  shareWith?: string[]
  shareRevoked?: boolean
  from?: string[]
  derivedFrom?: string[]
  promptSources?: string[]
  needsRecompute?: boolean
  sources?: number[]
  audienceShares?: string[]
  outdated?: { by?: string, now?: string, at?: number }
  rewrittenWith?: string
  original?: { gist: string, detail?: string | null, at?: number }
  period?: { start: number, end: number }
  day?: string
  due?: number | null
  done?: number | boolean | null
  followup?: { asks?: number, nextAt?: number, lastAt?: number, done?: number | boolean, why?: string }
  toldTo?: Record<string, unknown> | null
  emotion?: { name?: string, intensity: number, valence?: number } | null
  importance?: number
  hits?: number
  yearly?: string
  softened?: boolean
  [key: string]: unknown
}

export interface MindPerceptionLine {
  id?: number
  at: number
  who?: string
  dir?: string
  text: string
  json?: string
  window?: string
}

export interface MindInsertInput {
  id?: string
  at: number
  window?: string | null
  gist: string
  detail?: string | null
  kind: string
  importance?: number
  emotion?: { name?: string, intensity: number, valence?: number } | null
  about?: string
  speaker?: string
  who?: string[]
  sources?: number[]
  due?: number | null
  attention?: number
  extra?: Record<string, unknown>
}

export interface MindPerson {
  id: string
  name?: string
  aliases?: string[]
  firstSeen?: number
  lastSeen?: number
  rel?: { closeness?: number, [key: string]: unknown }
  tom?: Record<string, unknown>
  owner?: boolean
  type?: string
  typeLabel?: string
  noMemory?: boolean
  ownerFields?: string[]
  ids?: string[]
  [key: string]: unknown
}

export interface MindEpisode {
  id: string
  at: number
  window?: string | null
  gist: string
  detail?: string | null
  strength: number
  stability: number
  last_recall?: number | null
  status: string
  json?: string
  kind?: string | null
  about?: string | null
  data: MindEpisodeData
  [key: string]: unknown
}

export interface MindLifeThread {
  id: string
  personId: string
  topic: string
  detail: string | null
  status: string
  scope: string
  window: string
  createdAt: number
  updatedAt: number
  nextCheckAt: number | null
  lastAskedAt: number | null
  meta: Record<string, unknown> | null
}

export interface MindSharedLore {
  id: string
  personId: string
  kind: string
  text: string
  scope: string
  window: string
  at: number
  sourceId: number | null
  pinned: boolean
}

export interface MindInnerJournalEntry {
  id: string
  at: number
  kind: string
  text: string
  visibility: string
  sharedAt: number | null
  sourceRef: string | null
  meta: Record<string, unknown> | null
}

export interface MindVisualMemory {
  id: string
  perceptionId: number | null
  window: string
  who: string | null
  mediaKind: string
  summary: string
  tags: string[]
  at: number
}
