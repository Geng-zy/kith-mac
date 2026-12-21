// Chat domain shared types (expanded in Phase 1-C2 Task 3)

export type HubConfig = {
  enabled?: boolean
  dryRun?: boolean
  debug?: boolean
  ownerQQ?: unknown
  ownerName?: unknown
  botQQ?: unknown
  ownerLevel?: string
  freedom?: boolean
  longTasks?: boolean
  subagentBackground?: boolean
  allow?: { private?: unknown[]; groups?: unknown[] }
  drawAllow?: { private?: unknown[]; groups?: unknown[] }
  group?: { ownerTools?: string; ownerToolsGroups?: unknown[]; overrides?: Record<string, { interjectChance?: number } | undefined> }
  profilePerms?: Record<string, string>
  platforms?: Record<string, { ownerQQ?: unknown; botQQ?: unknown; allow?: { private?: unknown[]; groups?: unknown[] }; drawAllow?: { private?: unknown[]; groups?: unknown[] } }>
  local?: { ffmpegPath?: string }
  files?: { relayHost?: unknown; dirs?: unknown[]; maxMB?: unknown; enabled?: boolean; imageByPath?: boolean; relay?: boolean }
  stickers: { enabled?: boolean; faces?: boolean; autoChance: number; collectMode?: string; collect?: boolean; fromGroups?: boolean; fromPrivate?: boolean; react?: boolean; reactChance?: number; reactMaxPerHour?: number }
  voice: { enabled?: boolean; emojiSeparate?: boolean; autoMaxChars: number; autoChance: number; asr?: boolean; asrApi?: { prefer?: string } & Record<string, unknown> } & Record<string, unknown>
  model: { provider?: string; model?: string; vision?: string; visionModel?: { provider?: unknown; model?: unknown }; visionReasoningEffort?: string; reasoningEffort?: string } & Record<string, unknown>
  memory?: { keepChatlogDays?: number }
  mind?: { embedBackend?: 'remote' | 'local'; embedKey?: string; visualMemoryDailyCap?: number }
  merge: { enabled?: boolean; groupWaitSec: number; waitSec: number; groupMaxSec: number; maxSec: number }
  chat?: {
    everyStep?: boolean
    replyMarker?: boolean
    thinkingGuard?: boolean
    rescueFromThinking?: boolean
    clicheFilters?: string | string[]
    seedHistory?: boolean
    seedHistoryCount?: number
    turnTimeoutMinutes?: unknown
    recallReaction?: 'tactful' | 'ignore'
    humanize?: Partial<import('./kith-core.d.ts').ChatHumanizeConfig>
    secretary?: { enabled?: boolean; provider?: string; model?: string; maxRecent?: number; groups?: Record<string, Record<string, unknown>> }
  }
  titleFilter?: { enabled?: boolean; title?: string; groups?: unknown[] }
  persona?: { current?: string }
  chatModels?: unknown
}

export interface InboundMessage {
  chatId: string
  kind: string
  userId: string
  groupId?: string | number
  nickname: string
  text: string
  wakeText?: string
  messageId?: string
  replyId?: string
  mentioned?: boolean
  atOthers?: boolean
  platform?: string
  selfId?: string
  subType?: string
  sourceGroupId?: string
  segments?: unknown[]
  raw?: Record<string, unknown>
  recovered?: boolean
  images: unknown[]
  stickers: unknown[]
  records: unknown[]
  videos?: Array<{ url?: string, file?: string, name?: string }>
  files: unknown[]
  forwards?: unknown[]
}

export interface GroupContextEntry {
  contextEntryId?: string
  t: number
  uid: string
  nick: string
  text: string
  observedText: string
  at: boolean
  backgroundOnly?: boolean
  systemCard?: boolean
  records?: unknown[]
  mid: string
  direct: boolean
  replyId?: string
  images: unknown[]
  stickers: unknown[]
  videos?: Array<{ url?: string, file?: string, name?: string }>
  voicePromise?: Promise<string> | null
  voiceText?: string
  forwards?: unknown[]
  forwardExpanded?: boolean
  forwardPromise?: Promise<void> | null
  mediaPending?: boolean
  self?: boolean
}

export interface OnMessageDeps {
  LEGACY_PLATFORM: string
  addGroupImages: (m: InboundMessage, e: GroupContextEntry | null) => Promise<void>
  animatedNote: (imgs: unknown[]) => string
  bump: (k: 'errors' | 'received' | 'sent' | 'stickers' | 'voice') => void
  canSeeFor: (msg: InboundMessage) => Promise<boolean | undefined>
  channelOf: (chatId: string) => { forward: (id: unknown, opts?: { maxDepth?: number }) => Promise<{ lines: string[], images: unknown[], stickers: unknown[] }> }
  checkAllowed: (cfg: Record<string, unknown>, msg: InboundMessage) => { allowed: boolean, reason?: string }
  decideGroupReply: (opts: { now: number, hour: number, [k: string]: unknown }) => { reply?: boolean, mode?: string, reason?: string }
  dislikes?: (uid: string, chatId: string) => boolean
  enqueue: (chat: { chatId: string, kind: string, [k: string]: unknown }, content: Array<{ type: string, text?: string } & Record<string, unknown>>, senderId: string | undefined, wantVoice: boolean, mode?: string, extra?: { stickerPick?: number, observedText?: string, replyId?: unknown, messageId?: unknown }) => void
  forwardBody: (r: { lines: string[], images: unknown[], stickers: unknown[] }) => string
  getConfig: () => Record<string, unknown>
  groupBuf: Map<string, GroupContextEntry[]>
  groupEngaged: Map<string, number>
  groupEngagedRun: Map<string, number>
  groupInterjects: Map<string, number[]>
  groupKey: (chatId: string) => string
  groupMusts: Map<string, number[]>
  groupSaid: Map<string, number[]>
  hooks?: {
    message?: (msg: InboundMessage) => Promise<boolean>
    groupDecide?: (dec: Record<string, unknown>, ctx: Record<string, unknown>) => Promise<Record<string, unknown> | null | undefined>
  } | null
  imagesOf: (msg: InboundMessage) => Promise<Array<{ data: unknown, mediaType: string, frames?: number, isSticker?: boolean, url?: string, bytes?: number }>>
  indentBody: (text: string) => string
  inlineLabel: (nick: string) => string
  isMuted?: (chatId: string) => boolean
  isOwner: (cfg: Record<string, unknown>, uid: string, chatId: string) => boolean
  log: { info: (...a: unknown[]) => void, warn: (...a: unknown[]) => void, debug: (...a: unknown[]) => void }
  logChat: (chatId: string, nick: string, text: string, uid: string) => void
  maybeReact: (msg: InboundMessage) => Promise<unknown> | void
  memoryScore?: (text: string) => number
  mood: () => { chatty: number }
  normChat: (chatId: string) => string
  onActivity?: (ev: Record<string, unknown>) => void
  onCommand?: (msg: InboundMessage, markSensitive: (name: string) => boolean) => Promise<string | null | undefined>
  ownerAuthorizationRevision: (cfg: Record<string, unknown>) => string
  parseChat: (chatId: string) => { platform: string } | null
  pending: Map<string, unknown>
  policyFor: (g: Record<string, unknown>, ov: Record<string, Record<string, unknown>> | null | undefined, gid: unknown) => { activeWindowSec: number, interests: string[], wakeWords: string[], [k: string]: unknown }
  privateSources: Map<string, unknown>
  quoteImages: (quoted: { ok?: boolean, chatId?: string, uid?: unknown, images: unknown[], stickers: unknown[] } | null | undefined, take?: number) => Promise<Array<{ type: string, data: unknown, mediaType: string, name: string }>>
  quoteInline: (quoted: { ok?: boolean, isBot?: boolean, who?: unknown, uid?: unknown, text?: unknown, images: unknown[], stickers: unknown[], records?: unknown, time?: unknown } | null | undefined) => string
  quotedInfo: (replyId: unknown, msg: InboundMessage) => Promise<{ ok?: boolean, images: unknown[], stickers: unknown[] } | null>
  random: () => number
  recallCache?: { remember: (chatId: string, messageId: string, entry: { userId?: unknown, nickname?: unknown, text?: unknown, at?: number }) => void } | null
  recentFiles: Map<string, unknown[]>
  recentMedia: { remember: (chatId: string, items: Array<Record<string, unknown>>) => void }
  repliedToBot: (replyId: unknown, msg: InboundMessage) => Promise<boolean>
  sendSegments: (chatId: string, segs: Array<{ type: string, data: { text: string } }>, label: string, opts: Record<string, unknown>) => Promise<void>
  senderLabel: (chatId: string, uid: string) => string
  sentIds: Set<string>
  sleep: (ms: number) => Promise<void>
  stickerStash: { remember: (chatId: string, stickers: unknown[]) => number }
  stickers: { collect: (seg: unknown, chatId: string) => Promise<{ ok: boolean, reason?: string }> }
  titleFilter: { shouldIgnore: (raw: { group_id?: unknown, user_id?: unknown, sender?: { user_id?: unknown, title?: unknown } } | null | undefined) => Promise<boolean> }
  lastPrivateAt: Map<string, number>
  topicRelevance: (texts: string[], interests: string[], memScore: number) => number
  transcribe: (msg: InboundMessage) => Promise<string>
  videoFramesOf?: (msg: InboundMessage) => Promise<{ frames: Array<{ data: string, mediaType: string, timestampSec?: number }>, reason?: string }>
  recordVisualTurn?: (args: {
    chatId: string
    userId: string
    nickname?: string
    messageId?: string
    mediaKind: 'image' | 'video'
    images: Array<{ data: string, mediaType: string, url?: string, bytes?: number, frames?: number, isSticker?: boolean }>
    text?: string
  }) => void
  wantsVoice: (text: string) => boolean
  getMind: () => Record<string, unknown> | null | undefined
  getSelfId: () => string
  setSelfId: (id: string) => void
  setLastChat: (at: number) => void
  setLastOwner: (at: number, chatId: string) => void
  isDisposed: () => boolean
}
