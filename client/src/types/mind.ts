export interface MindParamGroup {
  id: string
  label: string
}

export interface MindParamOption {
  value: string
  label: string
}

export type MindParamValue = string | number | boolean | null

export interface MindParamSpec {
  key: string
  group: string
  label: string
  def: MindParamValue
  source: string
  hint?: string
  ownerOnly?: boolean
  advanced?: boolean
  min?: number
  max?: number
  step?: number
  unit?: string
  options?: MindParamOption[]
}

export interface MindSettingsResponse {
  ready?: boolean
  reason?: string
  message?: string
  groups?: MindParamGroup[]
  params?: MindParamSpec[]
  values?: Record<string, MindParamValue>
  saved?: Record<string, MindParamValue>
}

export interface MindSleepReport {
  encode?: number
  embed?: number
  reembed?: number
  links?: number
  replay?: { count?: number; notes?: number }
  review?: number
  reconsolidate?: number
  recompute?: number
  soften?: number
  archive?: number
  dream?: { generated?: number; remembered?: number }
  personality?: { updated?: number; proposed?: number }
  relations?: { updated?: number }
  story?: { updated?: boolean }
}

export interface MindUsageBucket {
  calls?: number
  tokens?: number
  cost?: number
}

export interface MindUsageSummary {
  day?: string
  tokens?: number
  byKind?: Record<string, MindUsageBucket>
}

export interface MindBodyState {
  energy?: number
  sleepiness?: number
  pressure?: number
  hunger?: number
  asleep?: boolean
  sleepAt?: number
  groggy?: boolean
  lastMeal?: { at?: number; food?: string; by?: string } | null
  lastSleep?: { start?: number; end?: number; hours?: number; quality?: number; wokenBy?: string } | null
  shift?: number
}

export interface MindMoodState {
  v?: number
  a?: number
  at?: number
  label?: string
  value?: number
  reason?: string
  history?: Array<{ at?: number; v?: number; a?: number; label?: string; why?: string }>
}

export interface MindEmotionEntry {
  name: string
  intensity?: number
  i?: number
  target?: string
  targetName?: string
  why?: string
  source?: string
  hidden?: boolean
  at?: number
  window?: string
  reg?: string
}

export interface MindNowResponse {
  body?: MindBodyState
  mood?: MindMoodState
  emotions?: MindEmotionEntry[]
  history?: MindEmotionEntry[]
  hunger?: boolean
  feedOnlyByOwner?: boolean
  now?: string
  ownerQQ?: string
}

export interface MindInnerDiaryItem {
  at: number
  thought: string
  feel?: { name?: string } | null
  plan?: string
  by?: string
  repeated?: boolean
  deep?: { reason?: string; thought?: string } | null
  wander?: boolean
}

export interface MindInnerNeed {
  id: string
  name: string
  deficit: number
  label?: string
  value?: number
}

export interface MindInnerWant {
  id: string
  text: string
  at: number
  label?: string
  strength?: number
  motive?: string
  why?: string
  satisfied?: boolean
}

export interface MindInnerAction {
  id: string
  label: string
  cost?: number
  enabled?: boolean
  cooling?: boolean
  why?: string
}

export interface MindInnerMotive {
  id: string
  label: string
  motive: number
  available?: boolean
  why?: string
  cooling?: boolean
  wants: string[]
  wantIds?: string[]
}

export interface MindInnerOutreachLog {
  at: number
  kind?: string
  target?: string
  text?: string
  sent?: boolean
  reason?: string
}

export interface MindGrantRequest {
  n: number
  what: string
  why?: string
  status: string
  at: number
  id?: string
  action?: string
  label?: string
  reason?: string
  expiresAt?: number
}

export interface MindLocalModelStatus {
  configured?: boolean
  python?: string
  modelDir?: string
  reason?: string
  running?: boolean
  lastError?: string
  calls?: number
  lastUse?: number
  install?: {
    running?: boolean
    step?: string
    stepIndex?: number
    steps?: string[]
    log?: string[]
    ok?: boolean | null
    message?: string
    startedAt?: number
    installed?: boolean
    supported?: boolean
    root?: string
    paths?: Record<string, string>
  }
}

export interface MindLocalInstallPollResponse {
  downloadedBytes?: number
  progressDetail?: string
  running?: boolean
  step?: string
  log?: string[]
  message?: string
  supported?: boolean
  local?: MindLocalModelStatus
  paths?: {
    model?: string
    python?: string
    [key: string]: string | undefined
  }
}

export interface MindInnerJournalEntry {
  id: string
  at: number
  kind: string
  text: string
  visibility: string
  sharedAt?: number | null
  sourceRef?: string | null
  meta?: Record<string, unknown> | null
}

export interface MindInnerLifeThread {
  id: string
  personId: string
  personName?: string
  topic: string
  detail?: string | null
  status: string
  scope: string
  window: string
  createdAt: number
  updatedAt: number
  nextCheckAt?: number | null
  lastAskedAt?: number | null
}

export interface MindSocialOutreachSummary {
  enabled: boolean
  todayCount: number
  dailyCap: number
  lastAt?: number
}

export interface MindInnerResponse {
  diary?: MindInnerDiaryItem[]
  journal?: MindInnerJournalEntry[]
  threads?: MindInnerLifeThread[]
  timezone?: string
  boredom?: number
  motivation?: {
    needs?: MindInnerNeed[]
    wants?: MindInnerWant[]
    learned?: Record<string, { runs: number; expect: number; weight?: number; count?: number }>
    log?: Array<{ at: number; ok?: boolean; label?: string; summary?: string; action?: string; result?: string; why?: string }>
    actions?: MindInnerAction[]
  }
  motives?: MindInnerMotive[]
  actThreshold?: number
  outreach?: {
    pending?: { at?: number; reason?: string; kind?: string } | null
    day?: string
    count?: number
    log?: MindInnerOutreachLog[]
  }
  socialOutreach?: MindSocialOutreachSummary
  grants?: {
    requests?: MindGrantRequest[]
    granted?: Record<string, unknown>
  }
  local?: MindLocalModelStatus
  usage?: MindUsageSummary
}

export interface MindIdentity {
  name?: string
  nickname?: string
  age?: number | null
  birthday?: string
  isBirthdayToday?: boolean
  timezone?: string
  exclusive?: boolean
  sexualDesire?: boolean
  ownerId?: string
}

export interface MindStoryChapter {
  id?: string
  title?: string
  summary?: string
  text?: string
  at?: number
}

export interface MindTrait {
  id: string
  key?: string
  label: string
  group?: string
  base: number
  cur: number
  shadow?: number | null
  text?: string
  band?: number
  baseBand?: number
  current?: number
  inferred?: number
  why?: string
  confirmed?: boolean
}

export interface MindTraitAlert {
  at: number
  text: string
  read?: boolean
}

export interface MindHabit {
  id?: string
  sit: string
  act: string
  active?: boolean
  strength?: number
  count?: number
  at?: number
}

export interface MindVersionEntry {
  id: string | number
  at: number
  by?: string
  kind?: string
  source?: string
  note?: string
  reason?: string
  summary?: string
  pinned?: boolean
  data?: {
    chars?: number
    what?: string
    name?: string
    card?: string
    text?: string
    body?: string
    prompt?: string
    before?: string
    after?: string
    cur?: Record<string, number>
    traits?: Record<string, number>
    values?: Record<string, number>
    habits?: MindHabit[]
    profile?: Record<string, unknown>
  }
}

export type MindVersionsByKind = Record<string, MindVersionEntry[]>

export interface MindSelfGoal {
  text: string
  at?: number
}

export interface MindSelfResponse {
  identity?: MindIdentity
  card?: string
  profile?: {
    ownerCall?: string
    values?: string
    hobbies?: string
    looks?: string
    goals?: MindSelfGoal[]
    story?: {
      text?: string
      summary?: string
      at?: number
      chapters?: MindStoryChapter[]
      shareable?: boolean
      from?: string[]
    }
  }
  ownerCall?: string
  ownerCallOk?: boolean | string
  personality?: {
    confirmed?: boolean
    inferred?: { at?: number; values?: Record<string, number>; why?: Record<string, string> }
    shadowMode?: boolean
    traits?: MindTrait[]
    habits?: MindHabit[]
    alerts?: MindTraitAlert[]
  }
  versions?: MindVersionsByKind
  prompt?: string
}

export interface MindPersonFollowup {
  id: string
  about?: string
  gist: string
  asks?: number
  nextAt: number
  text?: string
  at?: number
  dueAt?: number
  done?: boolean
}

export type MindTextTag = { text?: string } | string

export interface MindPerson {
  id: string
  name: string
  nickname?: string
  aliases?: string[]
  firstSeen?: number
  lastSeen?: number
  fedCount?: number
  noMemory?: boolean
  type?: string
  typeLabel?: string
  owner?: boolean
  rel?: {
    closeness?: number
    liking?: number
    respect?: number
    trust?: number
    intimacy?: number
    commitment?: number
    passion?: number
    passionChange?: { delta: number; at: number }
    call?: string
    callMe?: string
    topics?: MindTextTag[]
    limits?: MindTextTag[]
    moments?: Array<{ at: number; text: string }>
    knots?: MindTextTag[]
    debt?: number
    rivalry?: number
    flirts?: unknown[]
    lastContact?: number
    n?: number
    affection?: number
    label?: string
  }
  tom?: {
    note?: string
    impression?: string
    likes?: MindTextTag[]
    habits?: MindTextTag[]
    knowledge?: Array<{ state?: string; topic: string }>
    mood?: { text: string; at: number }
    memes?: string[]
    taboos?: string[]
    knots?: string[]
    followups?: MindPersonFollowup[]
  }
  impression?: string
  note?: string
  followups?: MindPersonFollowup[]
  ids?: string[]
}

export interface MindBindCodeResponse {
  code?: string
  targetPersonId?: string
  expiresAt?: number
}

export interface MindGroupUnderstanding {
  id: string
  name?: string
  style?: string[]
  rules?: string[]
  note?: string
  at?: number
}

export interface MindForgottenPerson {
  id: string
  name?: string
  until: number
  episodes?: number
  perception?: number
  keepPerson?: boolean
  at?: number
}

export interface MindPeopleResponse {
  list?: MindPerson[]
  groups?: MindGroupUnderstanding[]
  forgotten?: MindForgottenPerson[]
  exclusive?: boolean
  passionEnabled?: boolean
}

export interface MindGraphNode {
  id: string
  name: string
  owner?: boolean
  closeness: number
  typeLabel?: string
  noMemory?: boolean
}

export interface MindGraphEdge {
  a: string
  b: string
  n: number
}

export interface MindPeopleGraphResponse {
  self?: string
  people?: MindGraphNode[]
  edges?: MindGraphEdge[]
  layout?: {
    size?: number
    order?: string[]
    positions?: Record<string, { x: number; y: number }>
  }
}

export interface MindCounts {
  perception?: number
  episodes?: number
  people?: number
  versions?: number
  vectors?: number
  memory?: { live?: number; archived?: number; forgotten?: number }
}

export interface MindStateResponse {
  status?: {
    identity?: MindIdentity
    now?: string
    today?: string
    counts?: MindCounts
    integrity?: { ok?: boolean; issues?: string[] } | null
    recovered?: { at?: number; count?: number } | boolean | null
  }
  usage?: MindUsageSummary
  sleep?: { at?: number; quality?: number; report?: MindSleepReport }
  dreams?: Array<{ at: number; text: string; intensity?: number; remembered?: boolean }>
  pending?: number
  deferredThoughts?: number
}

export interface MindMemoryRecord {
  id: string
  at: number
  platform?: string
  kind?: string
  level?: string
  emotion?: { name?: string } | null
  outdated?: { now?: string } | null
  gist: string
  detail?: string
  original?: { gist?: string } | null
  canShare?: boolean
  shareWith?: string[]
  privateOnly?: boolean
  text?: string
  originalText?: string
  rewritten?: boolean
  chatId?: string
  who?: string
  strength?: number
  shared?: boolean
  pinned?: boolean
}

export interface MindMemoryListResponse {
  items?: MindMemoryRecord[]
  list?: MindMemoryRecord[]
  sources?: Array<{ platform: string; count: number }>
  next?: number | null
  total?: number
  counts?: MindCounts
  vectors?: { enabled?: boolean; ready?: boolean; count?: number; backend?: string; reason?: string }
}

export interface MindMemoryRelatedItem {
  id: string
  at: number
  platform?: string
  relation: string
  gist: string
}

export interface MindMemoryRelatedResponse {
  items?: MindMemoryRelatedItem[]
}

export interface MindVectorsResponse {
  backend?: string
  error?: string
  total?: number
  done?: number
  model?: string
}

export interface MindFollowupsResponse {
  list?: MindPersonFollowup[]
}
