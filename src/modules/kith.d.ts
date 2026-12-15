// Kith 扩展模块的类型提示（插件每次启动会更新这个文件，别改它）。
// 用法：在模块入口文件 export default 的上一行写
//   /** @type {import('../kith').KithModule} */
// VS Code 等编辑器就会给 api.* 补全和参数说明。完整说明见同目录的 API.md。

export type ChatId = `private:${string}` | `group:${string}` | `system:${string}`

export interface Chat {
  chatId: ChatId
  kind: 'private' | 'group' | 'system'
  userId?: string
  groupId?: string
  title?: string
}

/** 收到的一条消息（已解析）。 */
export interface Message {
  kind: 'private' | 'group'
  chatId: ChatId
  userId: string
  groupId: string
  nickname: string
  /** 在群里的身份：owner / admin / member，私聊是空串 */
  role: string
  messageId: string
  text: string
  /** @ 了她 */
  mentioned: boolean
  /** 引用的那条消息 id */
  replyId: string
  images: unknown[]
  stickers: unknown[]
  records: unknown[]
  forwards: unknown[]
  /** 原始 OneBot 事件 */
  raw: Record<string, unknown>
}

/** 拆好的一条回复。 */
export interface ReplyItem {
  kind: 'text' | 'voice' | 'sticker' | 'poke' | 'image'
  value: unknown
  /** 群里引用回复的编号 */
  replyTo?: string
}

/** OneBot v11 消息段，比如 { type: 'text', data: { text: '你好' } } */
export interface Segment { type: string; data: Record<string, unknown> }

export interface GroupDecision {
  reply: boolean
  /** must 被叫到必须回 / engaged 正在参与话题 / interject 插话 */
  mode?: 'must' | 'engaged' | 'interject'
  reason?: string
}

export interface ModelSelection { provider: string; model: string; reasoningEffort?: string }

/** 工具生成函数拿到的「在哪儿」。 */
export interface Where {
  chat: Chat
  /** full 管理员私聊 / social 群聊和别人 */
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

export interface ToolSpec {
  name: string
  description: string
  /** 参数（JSON Schema 的 properties） */
  properties?: Record<string, unknown>
  required?: string[]
  /** 返回 { ok, message }：message 是给她看的结果 */
  execute(args: Record<string, unknown>, exec?: unknown): unknown | Promise<unknown>
}

export interface Command {
  name: string
  aliases?: string[]
  desc?: string
  /** 日志只记录命令名，发送失败时结束本次回执。 */
  sensitive?: boolean
  /** 返回的文字直接回给管理员 */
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

/** 已落盘的聊天流水；与现有每日 JSONL 使用同一结构。 */
export interface ChatLogRow {
  t: number
  chatId: string
  who: string
  text: string
  uid?: string
  via?: string
  /** 仅实时通知携带，不写入流水，用于来源端去重。 */
  originId?: string
  [key: string]: unknown
}

export interface OwnerMessageOptions {
  text?: string
  image?: Buffer
  /** PCM WAV；按现有 ASR 配置识别。 */
  wav?: Buffer
  /** 外部来源标签，最多 40 字；不改变聊天与记忆归属。 */
  via?: string
  /** 来源端的不透明标记，只进入实时通知。 */
  originId?: string
  /** 同步鉴权检查；入口、媒体准备完成、模型投递前都会调用，撤销时应抛错。 */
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
  local?: { ffmpegPath?: string; [key: string]: unknown }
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
  /** 仅供已经验证管理员身份的模块使用；仅接收已有且开放的 private/group 会话。 */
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
  /** 当前自定义头像，缺省使用插件默认头像；不返回文件路径。 */
  avatar(): { bytes: Buffer; type: string } | null
  /** 按当前运行的表情库精确匹配 md5；不存在或不是图片时返回 null。 */
  sticker(md5: string): { bytes: Buffer; type: string } | null
  /** 使用现有 ffmpeg 配置和本机探测；无可用程序时为空。 */
  ffmpegPath(): string
  parseWav(bytes: Buffer): { rate: number; channels: number; data: Buffer }
  toMono16k(bytes: Buffer): Buffer
}

/** 事件 → 监听函数的样子。返回值的意义见 API.md「事件」。 */
export interface Events {
  /** 返回 true = 接管这条消息，她不再处理 */
  message: (msg: Message) => boolean | void | Promise<boolean | void>
  /** 她要说的整段话：返回新文字改写，null 不发 */
  reply: (text: string, info: { chatId: ChatId; userText: string }) => string | null | void | Promise<string | null | void>
  /** 拆好的每一条（已经决定了哪条发语音、配不配表情）：返回新数组改写，null 不发 */
  'reply/items': (items: ReplyItem[], info: { chatId: ChatId; text: string; userText: string }) => ReplyItem[] | null | void | Promise<ReplyItem[] | null | void>
  /** 最终发给 QQ 的消息段（所有发送都经过这里，包括命令回复、模块发的）：返回新数组改写，null 不发 */
  send: (message: Segment[], info: { chatId: ChatId; note: string; force: boolean }) => Segment[] | null | void | Promise<Segment[] | null | void>
  /** 群里这条消息她回不回：返回对象覆盖决定，比如 { reply: true, mode: 'must' }（返回 null 无效，等于不改） */
  'group/decide': (decision: GroupDecision, info: { msg: Message; policy: Record<string, unknown>; recentTexts: string[]; memScore: number }) => Partial<GroupDecision> | void | Promise<Partial<GroupDecision> | void>
  /** 交给她的内容（[{ type: 'text', text }, { type: 'image', ... }]）：返回新数组改写，null 这次不交给她 */
  prompt: (content: Array<Record<string, unknown>>, info: { chat: Chat; senderId: string; queryText?: string; recentMessages: { speakerId: string; at: number; text: string }[] }) => Array<Record<string, unknown>> | null | void | Promise<Array<Record<string, unknown>> | null | void>
  /** 这个聊天用哪个模型（同步）：返回 { provider, model, reasoningEffort } */
  model: (selection: ModelSelection | null, chat: Chat) => ModelSelection | void
  /** 她的人格全文（同步）：返回新文字改写 */
  persona: (text: string) => string | void
  /** 她的规则全文（同步）：返回新文字改写 */
  rules: (text: string, kind: 'private' | 'social') => string | void
  /** 有人戳她：返回 true = 接管 */
  poke: (event: Record<string, unknown>) => boolean | void | Promise<boolean | void>
  /** 收到的消息 / 她发出去的话（只看） */
  activity: (a: { kind: 'in' | 'out'; chatId: ChatId; userId?: string; nickname?: string; text?: string; reply?: string; direct?: boolean; owner?: boolean }) => void
  /** 每条成功落盘后的流水快照；只看不改，调试模式不产生此事件。 */
  'chat/log': (row: ChatLogRow) => void
  /** 所有原始 OneBot 事件（只看，不管白名单） */
  onebot: (event: Record<string, unknown>) => void
  'onebot/state': (state: string) => void
  'platform/raw': (payload: { platform: string, event: Record<string, unknown> }) => void
  'platform/state': (payload: { platform: string, state: string }) => void
  config: (cfg: Record<string, unknown>, before: Record<string, unknown>) => void
  'module/start': (id: string) => void
  'module/stop': (id: string) => void
  'song/sung': (info: { title: string; chatId: ChatId }) => void
  [custom: string]: (...args: never[]) => unknown
}

/**
 * 心智核心给模块的接口。模块不能替她做决定、不能改她的人格、不能自己另存一份她的记忆；
 * 只能把她做过、看过的事告诉心智核心，和查她记得的事。
 */
export interface MindApi {
  /** 她经历了一件事。来自聊天的经历应提供 chatId。about 是带渠道的账号，也可给当前会话的裸账号。返回经历 id。 */
  experience(e: {
    text: string; kind?: 'event' | 'seen' | 'own-post'; about?: string; importance?: number; tags?: string[]; chatId?: ChatId
    meta?: { title?: string; author?: string; url?: string; platform?: string; id?: string | number; bvid?: string; file?: string; [key: string]: unknown }
    /** 限制经历的可见范围，例如仅好友或自己可见的动态。 */
    secret?: boolean
    /** 可对外发布的独立摘要。只用于无聊天来源且可公开的经历。 */
    publicSummary?: string
    /** 做这件事时的感受（名字用常见说法，比如 满足、开心、无聊） */
    emotion?: { name: string; intensity: number }
    /** 花了她多少精力，0～0.3（唱一首歌大约 0.05） */
    effort?: number
  }): string | null
  /** 查她记得的事。level：clear 清楚、vague 只记得大概、tip 话到嘴边只想起一半。忘了的查不到。 */
  recall(query: string, opts?: { limit?: number }): Promise<Array<{ at: number; text: string; level: 'clear' | 'vague' | 'tip'; kind: string }>>
  /** 最近她做过、看过的事。publicOnly 只返回适合对外发布的摘要。 */
  recent(opts?: { hours?: number; tag?: string; limit?: number; publicOnly?: boolean }): Array<{ at: number; text: string; kind: string }>
  /** 她现在的时间（按她的时区）。 */
  now(): string
  /** 她醒着没有。 */
  awake(): boolean
  /** 查询可用的后台模型预算（不会占用额度）。 */
  actionBudget?(tokens?: number): true | string
  /** 把一件她能做的事交给她，由她自己决定什么时候做。返回撤销函数（模块停了会自动撤）。 */
  offer(a: {
    id: string; label: string; needs: Record<string, number>; effort?: number; delayHours?: number; cooldownMinutes?: number
    retryMinutes?: (result: { ok: boolean; summary?: string }) => number
    payoff?: number; keywords?: string[]; matchWant?: (text: string) => boolean; available?: () => true | string | false
    run: (ctx: { checkpoint: () => Promise<void>; signal: AbortSignal; wants: string[] }) => Promise<{ ok: boolean; summary?: string; outcome?: number; deferred?: boolean; budgetEstimate?: number }>
  }): () => void
  /** 管理员有没有批准她这项权限。 */
  granted(key: string): boolean
  /** 她刷到或做了想给管理员看的东西（不绕过退避与日上限）。 */
  share?(e: { text?: string; url?: string; hint?: string; importance?: number; journalId?: string }): Promise<{ ok: boolean; summary?: string }>
  /** 内置模块可用的最小生活日志接口（写入/查询 inner_journal）。 */
  journal?: {
    add(entry: { kind: string; text: string; visibility?: 'shareable' | 'private'; sourceRef?: string | null; meta?: Record<string, unknown> | null }): { id: string } | null
    recent(opts?: { kind?: string; limit?: number; since?: number; days?: number }): Array<{ id: string; at: number; kind: string; text: string; visibility: string; sharedAt: number | null; sourceRef: string | null; meta: Record<string, unknown> | null }>
  }
  /** 自主活动是否被当前开关/状态/每日上限拦住（空串代表可以）。 */
  autonomousBlocked?(kind: 'bili' | 'art' | 'song'): string
  /** 从自我档案提炼的安全公开兴趣词（绝不含私密关系或称呼）。 */
  interests?(): string[]
  /** 仅在本地 MLX 小模型运行且非高负载时调用的轻量筛选/感想接口（零远程 API 费用）；不可用时返回 null。 */
  localPick?(system: string, text: string): Promise<string | null>
  /** 自主创作是否被当前配置/预算拦住（空串代表可以）。 */
  creativeBlocked?(kind: 'art' | 'song', continuing?: boolean): string
  /** 自主创作目标会话。 */
  creativeTarget?(kind: 'art' | 'song', opts?: { continuing?: boolean }): string
  /** 让她想一个此刻想画的画面或想唱的歌。 */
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

export interface Api {
  id: string
  source: 'builtin' | 'user'
  /** 模块自己的文件夹（读自带的数据文件用；import.meta.url 指向加载快照） */
  dir: string
  apiVersion: number
  /** 插件版本 */
  version: string
  log: Logger

  // ---- 配置 ----
  config(): KithConfig
  setConfig(patch: Record<string, unknown> | ((cfg: KithConfig) => Record<string, unknown>)): KithConfig
  settings(): Record<string, unknown>
  saveSettings(patch: Record<string, unknown>): Record<string, unknown>
  dataDir(...parts: string[]): string

  // ---- 发消息 ----
  send(chatId: ChatId | string, text: string): Promise<unknown>
  sendText(chatId: ChatId | string, text: string): Promise<unknown>
  /** 回某一条消息：群里以「引用回复」发出（对方能看到在回他），私聊直接发 */
  reply(msg: Message, text: string): Promise<unknown>
  /** 这个 QQ 号是不是管理员 */
  isOwner(userId: string | number): boolean
  sendImage(chatId: ChatId | string, src: string): Promise<unknown>
  /** 发文件：本机绝对路径，或网关能取到的网址 / base64://（网关看不到本机路径时，小文件会自动改用 base64） */
  sendFile(chatId: ChatId | string, file: string, name?: string): Promise<unknown>
  /** 把本机音频文件当语音条发出去 */
  sendVoiceFile(chatId: ChatId | string, file: string, note?: string): Promise<unknown>
  sendSegments(chatId: ChatId | string, segments: Segment[], note?: string): Promise<{ queued?: boolean; simulated?: boolean; [key: string]: unknown } | null | undefined>
  onebot(action: string, params?: Record<string, unknown>, opts?: { timeoutMs?: number }): Promise<unknown>

  // ---- 模型 ----
  ask(opts: string | { system?: string; text: string; maxTokens?: number; reasoningEffort?: string; images?: Array<{ data: string; mediaType: string }>; model?: { provider: string; model: string } }): Promise<string>
  think(prompt: string, opts?: { title?: string; timeoutMs?: number }): Promise<string>

  // ---- 往插件里加东西（都返回撤掉函数）----
  on<K extends keyof Events>(event: K, fn: Events[K]): Off
  emit(event: string, ...args: unknown[]): void
  tool(builder: Tool | Tool[] | ((where: Where) => Tool | Tool[] | null | undefined)): Off
  defineTool(spec: ToolSpec): Tool
  context(fn: (args: { chat: Chat; sessionId: string }) => string | void): Off
  rule(fn: string | ((kind: 'private' | 'social', cfg: KithConfig) => string | string[] | void)): Off
  command(c: Command): Off
  every(ms: number, fn: () => unknown, label?: string): Off
  later(ms: number, fn: () => unknown): Off
  /** access: panel 使模块管理路由复用宿主回环/可信代理、Host 与 CSRF 闸。 */
  route(path: string, handler: (req: HttpReq, res: Record<string, unknown>) => unknown, options?: { access?: 'panel' }): Off
  onDispose(fn: () => void): Off

  // ---- 别的模块和插件内部 ----
  use<T = Record<string, unknown>>(id: string): T | null
  lazy<T = Record<string, unknown>>(id: string): Partial<T>
  has(id: string): boolean
  /** 查询指定聊天/平台对应的 L2 能力矩阵；未知平台返回 null。 */
  features?(ref: string): { platform: string; label: string; caps: Record<string, boolean>; meta?: Record<string, unknown> | null; [key: string]: unknown } | null
  /** 检查指定聊天/平台是否支持某项 L2 能力。 */
  can?(ref: string, cap: string): boolean
  /** 断言指定聊天/平台支持某项 L2 能力，否则抛出 FeatureUnavailableError。 */
  require?(ref: string, cap: string, reason?: string): unknown
  /** 心智核心（没起来时是 null） */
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
    local: { call(name: string, args: unknown, opts?: { signal?: AbortSignal }): Promise<unknown>; active(name: string): boolean; [key: string]: unknown }
    groupRoles: Record<string, unknown>
    mutes: { muted(chatId: string): boolean; set(chatId: string, minutes: number): void; clear(chatId: string): void }
    logger: Logger
    ask(opts: string | Record<string, unknown>): Promise<string>
    listModels(): Promise<{ provider: string; model: string; name: string }[]>
    defaultModel(): ModelSelection | null
    http: { body(req: HttpReq): Promise<Record<string, unknown>>; raw(req: HttpReq, max: number): Promise<Buffer>; query(req: HttpReq): Record<string, string>; send(res: unknown, code: number, body: unknown, type?: string): void }
    personas: Record<string, unknown>
    modules: Record<string, unknown>
    root: string
    getConfig(): KithConfig
    setConfig(cfg: Record<string, unknown>): KithConfig
    tasks?: { start(spec: Record<string, unknown>): { ok?: boolean; message?: string; [key: string]: unknown } }
    taskRequesters?: (args: { chat: Chat; sessionId: string }) => string[]
    herVoice?: { tell(args: { chatId?: string; facts?: string; must?: string[]; fallback?: string; via?: 'auto' | 'direct'; clean?: ((text: string) => string) | null }): Promise<'session' | 'direct' | 'fallback' | false> }
  }
  /** DSH 给插件的 ctx：dsh.get('服务名') 拿 DSH 的任何服务 */
  dsh: DshHost
  /** 插件内部任何一个源码文件导出的东西：lib('features/memory.js') */
  lib<T = Record<string, unknown>>(path: string): T
}

export interface Setting {
  key: string
  label?: string
  type?: 'text' | 'number' | 'switch' | 'select' | 'textarea' | 'password'
  hint?: string
  placeholder?: string
  min?: number
  max?: number
  step?: number
  options?: (string | { value: string | number | boolean; label: string })[]
}

export interface KithModule {
  /** 小写字母开头，小写字母 / 数字 / -；和文件夹名一样。和内置模块同名 = 替换它 */
  id: string
  name?: string
  version?: string
  /** 按哪一版扩展接口写的 */
  api?: number
  description?: string
  defaults?: Record<string, unknown>
  settings?: Setting[]
  /** 自己画面板：模块文件夹里的文件名（默认 panel.js） */
  panel?: string | boolean
  /** 设置和面板放进哪个内置标签页（比如 'song'），不写就单独一页 */
  tab?: string
  /** 标签页状态点看哪个设置（相对这个模块的设置，比如 'loggedIn'）。不写时有 enabled 设置就看它，否则不显示点 */
  flag?: string
  setup(api: Api): unknown
}
