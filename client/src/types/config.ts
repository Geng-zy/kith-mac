export interface ModelRef {
  provider: string
  model: string
  reasoningEffort?: string
  vision?: string
  visionModel?: {
    provider?: string
    model?: string
  }
  visionReasoningEffort?: string
}

export interface ChatModelsConfig {
  privateDefault: ModelRef
  groupDefault: ModelRef
  privates: Record<string, Partial<ModelRef>>
  groups: Record<string, Partial<ModelRef>>
}

export interface AllowListConfig {
  private: string[]
  groups: string[]
}

export interface PlatformQQConfig {
  label?: string
  enabled?: boolean
  httpUrl?: string
  wsUrl?: string
  httpToken?: string
  wsToken?: string
  drawAllow?: AllowListConfig
  botQQ?: string
  ownerQQ?: string
  allow?: AllowListConfig
  workspaceDir?: string
  httpTokenSet?: boolean
  wsTokenSet?: boolean
  historyCount?: number
  groups?: Record<string, unknown>
}

export interface PlatformTelegramConfig {
  label?: string
  enabled?: boolean
  token?: string
  apiBase?: string
  ownerId?: string
  ownerQQ?: string
  allow?: AllowListConfig
  workspaceDir?: string
  tokenSet?: boolean
}

export interface PlatformGenericConfig {
  label?: string
  enabled?: boolean
  mode?: string
  domain?: string
  sandbox?: boolean
  appId?: string
  appSecret?: string
  appSecretSet?: boolean
  encryptKey?: string
  encryptKeySet?: boolean
  verificationToken?: string
  verificationTokenSet?: boolean
  clientId?: string
  clientSecret?: string
  clientSecretSet?: boolean
  robotCode?: string
  corpId?: string
  agentId?: string
  secret?: string
  secretSet?: boolean
  token?: string
  tokenSet?: boolean
  encodingAesKey?: string
  encodingAesKeySet?: boolean
  wsUrl?: string
  httpPostUrl?: string
  apiBase?: string
  botType?: string
  botToken?: string
  botTokenSet?: boolean
  accessToken?: string
  accessTokenSet?: boolean
  webhookSecret?: string
  webhookSecretSet?: boolean
  ownerId?: string
  ownerQQ?: string
  allow?: AllowListConfig
}

export type PlatformEntryConfig = PlatformQQConfig | PlatformTelegramConfig | PlatformGenericConfig

export interface SnowlumaConfig {
  httpUrl?: string
  wsUrl?: string
  httpToken?: string
  wsToken?: string
  httpTokenSet?: boolean
  wsTokenSet?: boolean
}

export interface GroupOverrideConfig {
  wakeWords?: string[]
  interjectChance?: number
  cooldownSec?: number
  maxPerHour?: number
  minRecentMessages?: number
  activeWindowSec?: number
  engagedMax?: number
  burstMax?: number
  burstWindowSec?: number
  mustMaxPerHour?: number
  ignoreAtOthers?: boolean
  crossRead?: string
  memoryExtract?: boolean
}

export interface GroupConfig {
  wakeWords: string[]
  interjectChance: number
  cooldownSec: number
  maxPerHour: number
  quietHours: number[]
  minRecentMessages: number
  activeWindowSec: number
  interests: string[]
  minRelevance: number
  engagedMax: number
  burstMax: number
  burstWindowSec: number
  mustMaxPerHour: number
  overrides: Record<string, GroupOverrideConfig>
  ownerTools: string
  ownerToolsGroups: string[]
  ignoreAtOthers: boolean
  crossRead: string
  memoryExtract?: boolean
}

export interface TitleFilterConfig {
  enabled: boolean
  groups: string[]
  title: string
}

export interface MemberFilterRule {
  userId: string
  scope: string
  groups: string[]
  mode?: string
}

export interface MemberFilterConfig {
  enabled?: boolean
  rules?: MemberFilterRule[]
}

export interface MergeConfig {
  enabled: boolean
  waitSec: number
  maxSec: number
  groupWaitSec: number
  groupMaxSec: number
}

export interface ImageGenParam {
  key: string
  value: string
}

export interface ImageGenFallbackItem {
  id: string
  provider: string
  baseUrl?: string
  apiKey?: string | null
  apiKeySet?: boolean
  model?: string
}

export type LocalImagePresetId = 'z-image-turbo-4bit' | 'flux2-klein-4bit' | 'qwen-image-2.1-4bit' | 'custom'
export type LocalImageDownloadSource = 'auto' | 'hf-mirror' | 'modelscope' | 'huggingface'
export type LocalImageCustomSource = 'huggingface' | 'modelscope' | 'local'
export type LocalImageBaseModel = 'z-image-turbo' | 'z-image' | 'flux2-klein' | 'flux1-schnell' | 'flux1-dev' | 'qwen-image' | 'qwen-image-2.1'

export interface ImageGenConfig {
  enabled: boolean
  provider: string
  localSteps: number
  localModelPreset?: LocalImagePresetId
  downloadSource?: LocalImageDownloadSource
  customSource?: LocalImageCustomSource
  customModel?: string
  customBaseModel?: LocalImageBaseModel
  loraPaths?: string[]
  loraScale?: number
  baseUrl: string
  apiKey: string
  model: string
  fallbackEnabled: boolean
  fallbacks: ImageGenFallbackItem[]
  size: string
  shape: string
  stylePrompt: string
  seeOwn: boolean
  img2img: boolean
  allowGif?: boolean
  galleryShown: number
  custom: {
    method: string
    url: string
    bodyType: string
    responsePath: string
    headers?: string
    body?: string
    params: ImageGenParam[]
  }
  codex: { model: string; quality: string; background: string }
  comfy: { baseUrl: string; workflow: string; promptNode: string; imageNode: string; outputNode: string; pollMs: number }
  apiKeySet?: boolean
}

export interface VideoMinimaxConfig {
  baseUrl: string
  apiKey: string
  apiKeySet?: boolean
  model: string
  duration: number
  resolution: string
}

export interface VideoCustomConfig {
  createUrl: string
  createMethod: string
  createHeaders: string
  createBody: string
  apiKey: string
  apiKeySet?: boolean
  taskIdPath: string
  pollUrl: string
  pollHeaders: string
  statusPath: string
  successValues: string
  failValues: string
  videoUrlPath: string
  pollIntervalMs: number
  maxPollMs: number
}

export interface VideoConfig {
  provider: 'local' | 'minimax' | 'custom' | string
  confirmBeforeGenerate: boolean
  expandPrompt: boolean
  selfCheck: boolean
  minimax: VideoMinimaxConfig
  custom: VideoCustomConfig
}

export interface VoiceConfig {
  enabled: boolean
  engine: string
  cosyvoice: { url: string; mode: string; spkId: string; instruct: string; sampleRate: number }
  gptsovits: { url: string; refAudio: string; promptText: string; promptLang: string; textLang: string }
  http: { urlTemplate: string; method: string; headers: string; body: string; sampleRate: number }
  breeze: {
    mode: string
    url: string
    siteUrl: string
    key: string
    email: string
    password: string
    autoClaim: boolean
    voiceId: string
    model: string
    languageCode: string
    instructions: string
    outputFormat: string
    guidanceScale: number
    timeoutMs: number
    emailSet?: boolean
    keySet?: boolean
    passwordSet?: boolean
  }
  doubao?: {
    url: string
    apiKey: string
    apiKeySet?: boolean
    appId: string
    accessToken: string
    accessTokenSet?: boolean
    voiceType: string
    modelVersion: string
    resourceId: string
    encoding: string
    speedRatio: number
    volumeRatio: number
    pitchRatio: number
    sampleRate: number
    timeoutMs: number
  }
  fish?: {
    url: string
    apiKey: string
    apiKeySet?: boolean
    keys: string
    keysSet?: boolean
    userId: string
    referenceId: string
    model: string
    format: string
    sampleRate: number
    timeoutMs: number
  }
  voice: string
  rate: string
  pitch: string
  autoChance: number
  autoMaxChars: number
  asr: boolean
  asrApi: {
    provider: string
    baseUrl: string
    model: string
    apiKey: string
    language: string
    prefer: string
    apiKeySet?: boolean
  }
  emojiSeparate: boolean
  songVoice: string
  songPitch: number
}

export interface StickersConfig {
  enabled: boolean
  faces: boolean
  autoChance: number
  react: boolean
  reactChance: number
  reactMaxPerHour: number
  collect: boolean
  collectMode: string
  fromGroups: boolean
  fromPrivate: boolean
  maxPerHour: number
  maxLibrary: number
  caption: boolean
  webp: boolean
  captionModel: Partial<ModelRef>
}

export interface DiaryConfig {
  enabled: boolean
  timesPerDay: number
  dayStart?: string
  windowStart: string
  windowEnd: string
  minGapMinutes: number
  attachImage: boolean
  rich: { enabled: boolean; stickers: boolean; browsing: boolean; local: boolean; folder: string; maxImages: number }
  archive: { enabled: boolean; folder: string }
  minChars: number
  maxChars: number
  visibility: string
  audienceQQs: string
}

export interface SongConfig {
  enabled: boolean
  root: string
  voice: string
  pitch: number
  neteaseCookie: string
  separatorModel: string
  maxVoiceSec: number
  clipStart: string
  vocalVolume: number
  instVolume: number
  ownerOnly: boolean
  keepWork: boolean
  pypiMirror: string
  localMusic: boolean
  localMusicDir: string
  indexRate: number
  volumeEnvelope: number
  protect: number
  enhance: {
    enabled: boolean
    dereverb: boolean
    splitBacking: boolean
    duetSplit: boolean
    autoKey: boolean
    toneMatch: boolean
    backEnvelope: number
  }
  neteaseCookieSet?: boolean
}

export interface BackupConfig {
  remote: {
    enabled: boolean
    provider: string
    webdav: { url: string; username: string; password: string; configOnly: boolean; passwordSet?: boolean }
    owner: string
    repo: string
    token: string
    branch: string
    time: string
    keep: number
    autoCreate: boolean
    forceOverwrite: boolean
    tokenSet?: boolean
  }
}

export interface ChatSecretaryGroupConfig {
  enabled?: boolean
  provider?: string
  model?: string
}

export interface ChatSecretaryConfig {
  enabled: boolean
  provider: string
  model: string
  maxRecent: number
  groups: Record<string, ChatSecretaryGroupConfig>
}

export type ChatHumanizeMode = 'smart' | 'always' | 'rules-only' | 'off'
export type ChatHumanizeModelSource = 'auto-flash' | 'custom' | 'local'
export type ChatHumanizeEffort = 'none' | 'low' | 'medium'

export interface ChatHumanizeConfig {
  mode: ChatHumanizeMode
  modelSource: ChatHumanizeModelSource
  customModel: { provider: string; model: string }
  effort: ChatHumanizeEffort
  timeoutMs: number
}

export interface KithConfig {
  enabled: boolean
  dryRun: boolean
  debug: boolean
  setupDone: boolean
  botQQ: string
  ownerQQ: string
  ownerName: string
  ownerLevel: string
  freedom: boolean
  notice: { enabled: boolean; approval: boolean; question: boolean; workspaces: Record<string, boolean> }
  qqApi: { enabled: boolean }
  approvalViaQQ: boolean
  profilePerms: {
    qqNickname: string
    qqSignature: string
    qqAvatar: string
    qqFriendRequest: string
    whitelist: string
  }
  purge: { identityLock: boolean }
  longTasks: boolean
  subagentBackground: boolean
  allow: AllowListConfig
  drawAllow: AllowListConfig
  gateway: string
  workspaceDir: string
  files: { enabled: boolean; maxMB: number; imageByPath: boolean; dirs: string[]; relay: boolean; relayHost: string }
  security: {
    dangerConfirm: boolean
    ssrfMode: string
    panelRemoteAccess: boolean
    trustedProxy: string
    publicHostname: string
  }
  browser: { useDshSidebar: boolean }
  cost: { offPeak: boolean; offPeakHolidays: string[] }
  snowluma: SnowlumaConfig
  platforms: {
    qq?: PlatformQQConfig
    telegram?: PlatformTelegramConfig
    feishu?: PlatformGenericConfig
    qqbot?: PlatformGenericConfig
    dingtalk?: PlatformGenericConfig
    wecom?: PlatformGenericConfig
    'wechat-clawbot'?: PlatformGenericConfig
    bridge?: PlatformGenericConfig
    [key: string]: PlatformEntryConfig | undefined
  }
  model: ModelRef
  chatModels: ChatModelsConfig
  merge: MergeConfig
  imageGen: ImageGenConfig
  persona: { current: string }
  group: GroupConfig
  titleFilter: TitleFilterConfig
  memberFilter?: MemberFilterConfig
  voice: VoiceConfig
  stickers: StickersConfig
  diary: DiaryConfig
  local: {
    tts: boolean
    image: boolean
    song: boolean
    asr: boolean
    video: boolean
    videoTimeoutMin: number
    ffmpegPath: string
    hashes: Record<string, string>
  }
  video?: VideoConfig
  qzoneSocial: {
    enabled: boolean
    replyOwn: boolean
    commentFriends: boolean
    friendChance: number
    ownerChance: number
    like: boolean
    maxPerDay: number
  }
  chat: {
    seedHistory: boolean
    seedHistoryCount: number
    everyStep: boolean
    rescueFromThinking: boolean
    thinkingGuard: boolean
    replyMarker: boolean
    shareRecentWithModules: boolean
    turnTimeoutMinutes: number
    recallReaction?: 'tactful' | 'ignore'
    clicheFilters: string[]
    humanize?: ChatHumanizeConfig
    compaction?: { triggerRatio: number; keepRatio: number }
    secretary: ChatSecretaryConfig
  }
  memory: { keepChatlogDays: number }
  song: SongConfig
  backup: BackupConfig
  tabs: Record<string, boolean>
  modules: Record<string, boolean | { enabled?: boolean; useBuiltin?: boolean }>
  safeMode: boolean
  ext: Record<string, Record<string, unknown>>
  usage: { pricing: Record<string, unknown> }
  bridge: { dshTools: boolean; http: boolean; token: string; allowTargets: string; tokenSet?: boolean }
  mind: {
    embedBackend: string
    embedKey: string
    embedKeySet?: boolean
    embedUrl?: string
    embedModel?: string
    visualMemoryDailyCap?: number
  }
  web?: WebConfig
  alerts?: {
    disconnect?: {
      enabled: boolean
      debounceSec: number
      cooldownMin: number
      telegramChatId: string
      qqbotTarget: string
      webhookUrl: string
      webhookSecret: string
      webhookSecretSet?: boolean
    }
  }
  update?: { mirror?: { mode: string; customUrl: string } }
  bili?: BiliConfig
}

export interface WebConfig {
  enabled: boolean
  searchUrl: string
  maxResults: number
  timeoutSec: number
}

export interface BiliConfig {
  enabled: boolean
  ownerOnly: boolean
  allowGroups: boolean
  shareThrottleSec: number
  groupQueueLimit: number
  includeDanmaku: boolean
  includeComments: boolean
  includeSubtitles: boolean
  visualUnderstand: boolean
  galleryMaxEntries: number
  pollPausedNotice: boolean
}
