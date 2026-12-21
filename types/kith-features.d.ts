// Kith 内置能力（Built-in Features）公共类型声明。
// 放在 types/ 根目录，避免 src/modules/ 与 src/channels/ 反向依赖 src/host/。

export type ChatId = `private:${string}` | `group:${string}` | `system:${string}`

export interface Chat {
  chatId: ChatId
  kind: 'private' | 'group' | 'system'
  userId?: string
  groupId?: string
  title?: string
}

export interface Message {
  kind: 'private' | 'group'
  chatId: ChatId
  userId: string
  groupId: string
  nickname: string
  role: string
  messageId: string
  text: string
  mentioned: boolean
  replyId: string
  images: unknown[]
  stickers: unknown[]
  records: unknown[]
  forwards: unknown[]
  raw: Record<string, unknown>
}

export interface ReplyItem {
  kind: 'text' | 'voice' | 'sticker' | 'poke' | 'image'
  value: unknown
  replyTo?: string
}

export interface Segment {
  type: string
  data: Record<string, unknown>
}

export interface GroupDecision {
  reply: boolean
  mode?: 'must' | 'engaged' | 'interject'
  reason?: string
}

export interface ModelSelection {
  provider: string
  model: string
  reasoningEffort?: string
}

export interface Where {
  chat: Chat
  level: 'full' | 'social' | 'chat'
  sessionId: string
}

export interface Tool {
  name: string
  description: string
  parameters: Record<string, unknown>
  output: Record<string, unknown>
  execute(args: Record<string, unknown>, exec?: unknown): Promise<unknown>
}

export interface Command {
  name: string
  aliases?: string[]
  desc?: string
  sensitive?: boolean
  run(arg: string, msg: Message): string | void | Promise<string | void>
}

export interface Logger {
  debug(...a: unknown[]): void
  info(...a: unknown[]): void
  warn(...a: unknown[]): void
  error(...a: unknown[]): void
  child(area: string): Logger
}

export type Off = () => void

export interface ChatLogRow {
  t: number
  chatId: string
  who: string
  text: string
  uid?: string
  via?: string
  originId?: string
  [key: string]: unknown
}

export interface OwnerMessageOptions {
  text?: string
  image?: Buffer
  wav?: Buffer
  via?: string
  originId?: string
  assertAuthorized?: () => unknown
}

export interface KithConfig {
  enabled?: boolean
  debug?: boolean
  dryRun?: boolean
  ownerQQ?: string
  ownerName?: string
  ownerLevel?: string
  freedom?: boolean
  longTasks?: boolean
  allow?: { private?: unknown[]; groups?: unknown[] }
  drawAllow?: { private?: unknown[]; groups?: unknown[] }
  group?: { ownerTools?: string; ownerToolsGroups?: unknown[] }
  profilePerms?: Record<string, string>
  botQQ?: string
  bili?: {
    enabled?: boolean
    ownerOnly?: boolean
    allowGroups?: boolean
    shareThrottleSec?: number
    groupQueueLimit?: number
    includeDanmaku?: boolean
    includeComments?: boolean
    includeSubtitles?: boolean
    visualUnderstand?: boolean
    galleryMaxEntries?: number
    pollPausedNotice?: boolean
    [key: string]: unknown
  }
  song: { enabled?: boolean; ownerOnly?: boolean; pypiMirror?: string; [key: string]: unknown }
  imageGen: {
    provider?: string
    allowGif?: boolean
    img2img?: boolean
    seeOwn?: boolean
    galleryShown?: number
    custom?: { url?: string; [key: string]: unknown }
    [key: string]: unknown
  }
  stickers: {
    enabled?: boolean
    collect?: boolean
    collectMode?: string
    maxLibrary?: number
    caption?: boolean
    webp?: boolean
    maxPerHour?: number
    captionModel?: { provider?: string; model?: string }
    [key: string]: unknown
  }
  local?: { ffmpegPath?: string }
  platforms?: Record<string, {
    ownerQQ?: string
    botQQ?: string
    allow?: { private?: unknown[]; groups?: unknown[] }
    drawAllow?: { private?: unknown[]; groups?: unknown[] }
    [key: string]: unknown
  }>
  [key: string]: unknown
}

export interface ChatHub {
  [key: string]: unknown
  sessions(): Record<string, { sessionId: string; title?: string; [key: string]: unknown }>
  chatLogDays(): string[]
  chatLogOf(day: string): ChatLogRow[]
  receiveOwnerMessage(chatId: string, options?: OwnerMessageOptions): Promise<{ ok: true }>
  chatOfSession?(id: string): string
  discardRejectedInputs?(sessionId: string, inputs: unknown[]): void
  turnSendersAllOwner(sessionId: string): boolean
  sendSticker(chatId: string, name: string, a?: unknown, b?: unknown, opts?: { detailed?: boolean }): Promise<string>
  sendText(chatId: string, text: string): Promise<unknown>
  sendVoiceFile(chatId: string, file: string, note: string, opts?: { isCurrent?: () => boolean; allowQueue?: boolean }): Promise<{ queued?: boolean; simulated?: boolean } | null | undefined>
  sendFile(chatId: string, file: string, name?: string): Promise<unknown>
  sendSegments(chatId: string, segments: Segment[], note?: string, opts?: Record<string, unknown>): Promise<{ queued?: boolean; simulated?: boolean; [key: string]: unknown } | null | undefined>
  containsProtectedText(chatId: string, text: string): boolean
  quoteIdOf?(sessionId: string): string | undefined
  canSeeImages?(chat: Chat): Promise<boolean | null>
  referenceImage(chat: unknown, mode: string, opt?: { replyId?: unknown }): Promise<unknown>
  stickerOf(chatId: string, idx: number): unknown
  recentMedia(chatId: string): Array<{ userId: string; seg: unknown }>
}

export interface MediaAccess {
  mimeOf(bytes: Buffer): string
  avatar(): { bytes: Buffer; type: string } | null
  sticker(md5: string): { bytes: Buffer; type: string } | null
  ffmpegPath(): string
  parseWav(bytes: Buffer): { rate: number; channels: number; data: Buffer }
  toMono16k(bytes: Buffer): Buffer
}

export interface Events {
  message: (msg: Message) => boolean | void | Promise<boolean | void>
  reply: (text: string, info: { chatId: ChatId; userText: string }) => string | null | void | Promise<string | null | void>
  'reply/items': (items: ReplyItem[], info: { chatId: ChatId; text: string; userText: string }) => ReplyItem[] | null | void | Promise<ReplyItem[] | null | void>
  send: (message: Segment[], info: { chatId: ChatId; note: string; force: boolean }) => Segment[] | null | void | Promise<Segment[] | null | void>
  'group/decide': (decision: GroupDecision, info: { msg: Message; policy: Record<string, unknown>; recentTexts: string[]; memScore: number }) => Partial<GroupDecision> | void | Promise<Partial<GroupDecision> | void>
  prompt: (content: Array<Record<string, unknown>>, info: { chat: Chat; senderId: string; queryText?: string; recentMessages: { speakerId: string; at: number; text: string }[] }) => Array<Record<string, unknown>> | null | void | Promise<Array<Record<string, unknown>> | null | void>
  model: (selection: ModelSelection | null, chat: Chat) => ModelSelection | void
  persona: (text: string) => string | void
  rules: (text: string, kind: 'private' | 'social') => string | void
  poke: (event: Record<string, unknown>) => boolean | void | Promise<boolean | void>
  activity: (a: { kind: 'in' | 'out'; chatId: ChatId; userId?: string; nickname?: string; text?: string; reply?: string; direct?: boolean; owner?: boolean }) => void
  'chat/log': (row: ChatLogRow) => void
  onebot: (event: Record<string, unknown>) => void
  'onebot/state': (state: string) => void
  'platform/raw': (payload: { platform: string; event: Record<string, unknown> }) => void
  'platform/state': (payload: { platform: string; state: string }) => void
  config: (cfg: Record<string, unknown>, before: Record<string, unknown>) => void
  'song/sung': (info: { title: string; chatId: ChatId }) => void
  [custom: string]: (...args: never[]) => unknown
}

export interface MindApi {
  experience(e: {
    text: string; kind?: 'event' | 'seen' | 'own-post'; about?: string; importance?: number; tags?: string[]; chatId?: ChatId
    meta?: { title?: string; author?: string; url?: string; platform?: string; id?: string | number; bvid?: string; file?: string; [key: string]: unknown }
    secret?: boolean
    publicSummary?: string
    emotion?: { name: string; intensity: number }
    effort?: number
  }): string | null
  recall(query: string, opts?: { limit?: number }): Promise<Array<{ at: number; text: string; level: 'clear' | 'vague' | 'tip'; kind: string }>>
  recent(opts?: { hours?: number; tag?: string; limit?: number; publicOnly?: boolean }): Array<{ at: number; text: string; kind: string }>
  now(): string
  awake(): boolean
  actionBudget?(tokens?: number): true | string
  offer(a: {
    id: string; label: string; needs: Record<string, number>; effort?: number; delayHours?: number; cooldownMinutes?: number
    retryMinutes?: (result: { ok: boolean; summary?: string }) => number
    payoff?: number; keywords?: string[]; matchWant?: (text: string) => boolean; available?: () => true | string | false
    run: (ctx: { checkpoint: () => Promise<void>; signal: AbortSignal; wants: string[] }) => Promise<{ ok: boolean; summary?: string; outcome?: number; deferred?: boolean; budgetEstimate?: number }>
  }): () => void
  granted(key: string): boolean
  share?(e: { text?: string; url?: string; hint?: string; importance?: number; journalId?: string }): Promise<{ ok: boolean; summary?: string }>
  journal?: {
    add(entry: { kind: string; text: string; visibility?: 'shareable' | 'private'; sourceRef?: string | null; meta?: Record<string, unknown> | null }): { id: string } | null
    recent(opts?: { kind?: string; limit?: number; since?: number; days?: number }): Array<{ id: string; at: number; kind: string; text: string; visibility: string; sharedAt: number | null; sourceRef: string | null; meta: Record<string, unknown> | null }>
  }
  autonomousBlocked?(kind: 'bili' | 'art' | 'song'): string
  interests?(): string[]
  localPick?(system: string, text: string): Promise<string | null>
  creativeBlocked?(kind: 'art' | 'song', continuing?: boolean): string
  creativeTarget?(kind: 'art' | 'song', opts?: { continuing?: boolean }): string
  creativeIdea?(kind: 'art' | 'song', wants?: string[]): Promise<string>
}

export interface DshSessionHandle {
  id: string
  seq?: number
  surface?: {
    nodes: number[]
    deriveEventMessage: (event: Record<string, unknown>) => { content?: Array<Record<string, unknown>> } | null
  }
  append: (a: unknown, b?: unknown, c?: unknown) => unknown
}

export interface DshHost {
  on: (event: string, fn: (...args: never[]) => unknown, opts?: { global?: boolean }) => () => void
  get: (name: string) => Record<string, unknown> | undefined
  llm?: {
    resolveModelInfo?: (provider: string, model: string) => Promise<Record<string, unknown> | null>
    stream?: (p: Record<string, unknown>) => AsyncIterable<Record<string, unknown>>
  }
  attachments?: {
    admitPromptContent?: (c: unknown[]) => Promise<unknown[]>
  }
  sessionQuery?: {
    observeSession: (id: string, opts?: Record<string, unknown>) => Promise<{ events: Array<Record<string, unknown>>; [Symbol.dispose]?: () => void }>
  }
  sessions: {
    get: (id: string) => DshSessionHandle | null | undefined
    flush: (session: DshSessionHandle) => Promise<void>
    [key: string]: unknown
  }
  [key: string]: unknown
}

export interface HttpReq {
  method?: string
  url?: string
  headers?: Record<string, string | string[] | undefined>
  [key: string]: unknown
}

export interface FeatureApi {
  log: Logger

  config(): KithConfig
  setConfig(patch: Record<string, unknown> | ((cfg: KithConfig) => Record<string, unknown>)): KithConfig
  dataDir(...parts: string[]): string

  sendText(chatId: ChatId | string, text: string): Promise<unknown>
  reply(msg: Message, text: string): Promise<unknown>
  isOwner(userId: string | number): boolean
  ask(opts: string | { system?: string; text: string; maxTokens?: number; reasoningEffort?: string; images?: Array<{ data: string; mediaType: string }>; model?: { provider: string; model: string } }): Promise<string>

  on<K extends keyof Events>(event: K, fn: Events[K]): Off
  emit(event: string, ...args: unknown[]): void
  tool(builder: Tool | Tool[] | ((where: Where) => Tool | Tool[] | null | undefined)): Off
  context(fn: (args: { chat: Chat; sessionId: string }) => string | void): Off
  rule(fn: string | ((kind: 'private' | 'social', cfg: KithConfig) => string | string[] | void)): Off
  every(ms: number, fn: () => unknown, label?: string): Off
  route(path: string, handler: (req: HttpReq, res: Record<string, unknown>) => unknown, options?: { access?: 'panel' }): Off
  onDispose(fn: () => void): Off

  use<T = Record<string, unknown>>(id: string): T | null
  can(ref: string, cap: string): boolean
  require(ref: string, cap: string, reason?: string): unknown

  mind: MindApi | null
  core: {
    hub: ChatHub
    media: MediaAccess
    onebot: { call(action: string, params?: Record<string, unknown>, opts?: Record<string, unknown>): Promise<unknown>; state: string; [key: string]: unknown }
    channels: {
      get(platform: string): Record<string, unknown> | null
      list(): Array<Record<string, unknown>>
      of(ref: string): { caps?: Record<string, boolean | undefined>; [key: string]: unknown } | null
      features?(ref: string): { platform: string; label: string; caps: Record<string, boolean>; meta?: Record<string, unknown> | null; [key: string]: unknown } | null
      can(ref: string, cap: string): boolean
      require?(ref: string, cap: string, reason?: string): unknown
    }
    qr?: {
      create(input: { id?: string; provider?: string; url: string; qrDataUrl?: string; meta?: Record<string, unknown>; ttlMs?: number; autoPoll?: boolean; pollFn?: (ctx: { id: string; session: Record<string, unknown> }) => Promise<{ status: string; message?: string; credential?: unknown; meta?: Record<string, unknown> }>; onConfirmed?: (res: { status: string; credential?: unknown; session: Record<string, unknown>; [k: string]: unknown }) => unknown }): Record<string, unknown>
      poll(id: string): Promise<Record<string, unknown>>
      get(id: string): Record<string, unknown> | null
      cancel(id: string): Record<string, unknown> | null
      list(): Array<Record<string, unknown>>
      dispose(): void
    }
    groupRoles: Record<string, unknown>
    mutes: { muted(chatId: string): boolean; set(chatId: string, minutes: number): void; clear(chatId: string): void }
    logger: Logger
    ask(opts: string | Record<string, unknown>): Promise<string>
    listModels(): Promise<{ provider: string; model: string; name: string }[]>
    defaultModel(): ModelSelection | null
    http: { body(req: HttpReq): Promise<Record<string, unknown>>; raw(req: HttpReq, max: number): Promise<Buffer>; query(req: HttpReq): Record<string, string>; send(res: unknown, code: number, body: unknown, type?: string): void }
    personas: Record<string, unknown>
    root: string
    getConfig(): KithConfig
    tasks?: { start(spec: Record<string, unknown>): { ok?: boolean; message?: string; [key: string]: unknown } }
    taskRequesters?: (args: { chat: Chat; sessionId: string }) => string[]
    herVoice?: { tell(args: { chatId?: string; facts?: string; must?: string[]; fallback?: string; via?: 'auto' | 'direct'; clean?: ((text: string) => string) | null }): Promise<'session' | 'direct' | 'fallback' | false> }
  }
  dsh: DshHost
}

export interface BuiltinFeatureDef {
  id: string
  name?: string
  version?: string
  description?: string
  tab?: string
  platforms?: string[]
  platform?: string
  platformFeature?: boolean
  setup(api: FeatureApi): unknown
}

export interface FeatureErrorEntry {
  at: number
  label: string
  message: string
}

export interface FeatureStatusItem {
  id: string
  name: string
  description: string
  version: string
  running: 'builtin' | null
  enabled: boolean
  tab: string
  platform: string
  platformFeature: boolean
  tools: string[]
  routes: string[]
  error: string
  errors: FeatureErrorEntry[]
  startedAt: number
}
