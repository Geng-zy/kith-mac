// @ts-check
// 配置归一化子模块（语音/TTS/ASR、表情、日记、空间互动、本地模型、生图与翻唱）。

import { DIARY_AUDIENCES } from './qzone-audience.js'
import {
  CUSTOM_BASE_MODELS,
  CUSTOM_MODEL_SOURCES,
  DEFAULT_LOCAL_PRESET,
  DOWNLOAD_SOURCES,
  LOCAL_MODEL_PRESET_IDS,
  LOCAL_PRESET_IMPLICIT,
  isValidRepoId,
  sanitizeLocalPath,
  sanitizeLoraPaths,
} from './local-image-schema.js'

/**
 * @typedef {{
 *   BIG: number,
 *   isObj: (v: unknown) => v is Record<string, unknown>,
 *   num: (v: unknown, d: number, lo: number, hi: number) => number,
 *   bool: (v: unknown, d: boolean) => boolean,
 *   qqList: (v: unknown) => string[],
 *   hhmm: (v: unknown, d: string) => string,
 *   defaults: {
 *     voice: { http: Record<string, unknown>, breeze: Record<string, unknown>, doubao: Record<string, unknown>, fish: Record<string, unknown>, asrApi: Record<string, unknown> },
 *     diary: { rich: Record<string, unknown>, archive: Record<string, unknown> },
 *     imageGen: { codex: Record<string, string>, custom: Record<string, unknown> },
 *     video: { minimax: Record<string, unknown>, custom: Record<string, unknown> },
 *   },
 * }} MediaPrimitives
 */

// 请求头：正常是字符串（一行一个）；手写成对象 / 数组时展开成同样的多行文本，
// 免得下游按行解析时认不出来，静默把头全丢掉。
/** @param {unknown} v */
const headerLines = (v) => {
  if (typeof v === 'string') return v
  if (Array.isArray(v)) return v.map((x) => String(x ?? '')).join('\n')
  if (v && typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${x ?? ''}`).join('\n')
  return v == null ? '' : String(v)
}

// 请求体：正常是字符串；手写成对象 / 数组时序列化回去（占位符 {text} / {reqid} 照样能替换）
/** @param {unknown} v */
const bodyText = (v) => {
  if (typeof v === 'string') return v
  if (v && typeof v === 'object') return JSON.stringify(v, null, 2)
  return v == null ? '' : String(v)
}

const IMAGE_PROVIDERS = ['openai', 'seedream', 'xai', 'gemini', 'sensenova', 'comfyui', 'custom', 'codex', 'local']

/**
 * 归一化语音合成（含 HTTP / Breeze / CosyVoice / edge-tts）与云端语音识别设置。
 * @param {Record<string, unknown>} v
 * @param {MediaPrimitives} p
 */
function normalizeVoiceConfig(v, { BIG, isObj, num, defaults }) {
  v.autoChance = num(v.autoChance, 0.10, 0, 1)
  v.autoMaxChars = num(v.autoMaxChars, 65, 1, BIG)
  v.emojiSeparate = v.emojiSeparate !== false
  // 通用 HTTP 引擎（接火山 / 阿里 / 讯飞这类云 TTS）：method 只认 GET / POST，其余当 GET；
  // 地址、请求头、请求体一律转成字符串——手改 config.json 写成对象、数组或数字时，也按原意
  // 拼得出去，不会变成 "[object Object]" 或者带着填错的空格。
  if (!isObj(v.http)) v.http = structuredClone(defaults.voice.http)
  const http = /** @type {Record<string, unknown>} */ (v.http)
  http.urlTemplate = String(http.urlTemplate ?? '').trim()
  http.method = String(http.method ?? '').trim().toUpperCase() === 'POST' ? 'POST' : 'GET'
  http.headers = headerLines(http.headers)
  http.body = bodyText(http.body)
  http.sampleRate = num(http.sampleRate, 24000, 8000, 48000)

  // Breeze 语音：地址 / 音色 id / 语气说明；Key 不回显（publicConfig 里换成 keySet）
  if (!isObj(v.breeze)) v.breeze = structuredClone(defaults.voice.breeze)
  const bz = /** @type {Record<string, unknown>} */ (v.breeze)
  const defBz = defaults.voice.breeze
  bz.mode = ['cloud', 'local'].includes(String(bz.mode)) ? String(bz.mode) : 'cloud'
  bz.url = String(bz.url ?? '').trim().slice(0, 400) || defBz.url
  bz.key = String(bz.key ?? '').trim().slice(0, 400)
  bz.voiceId = String(bz.voiceId ?? '').trim().slice(0, 200)
  bz.siteUrl = String(bz.siteUrl ?? '').trim().slice(0, 400) || defBz.siteUrl
  bz.email = String(bz.email ?? '').trim().slice(0, 200)
  bz.password = String(bz.password ?? '').slice(0, 400)
  bz.autoClaim = bz.autoClaim !== false
  bz.model = String(bz.model ?? '').trim().slice(0, 100) || defBz.model
  bz.languageCode = String(bz.languageCode ?? '').trim().slice(0, 20) || defBz.languageCode
  bz.instructions = String(bz.instructions ?? '').trim().slice(0, 500)
  bz.outputFormat = String(bz.outputFormat ?? '').trim().slice(0, 60) || defBz.outputFormat
  bz.guidanceScale = num(bz.guidanceScale, 0, 0, 20)
  bz.timeoutMs = num(bz.timeoutMs, 60000, 5000, 600000)

  if (!isObj(v.doubao)) v.doubao = structuredClone(defaults.voice.doubao)
  const db = /** @type {Record<string, unknown>} */ (v.doubao)
  const defDb = defaults.voice.doubao
  db.url = String(db.url ?? '').trim().replace(/\/+$/, '').slice(0, 400) || defDb.url
  db.apiKey = String(db.apiKey ?? '').trim().slice(0, 400)
  db.appId = String(db.appId ?? '').trim().slice(0, 200)
  db.accessToken = String(db.accessToken ?? '').trim().slice(0, 400)
  db.voiceType = String(db.voiceType ?? '').trim().slice(0, 200) || defDb.voiceType
  db.modelVersion = ['auto', '1.0', '2.0'].includes(String(db.modelVersion)) ? String(db.modelVersion) : 'auto'
  db.resourceId = String(db.resourceId ?? '').trim().slice(0, 120)
  db.encoding = ['mp3', 'ogg_opus', 'pcm'].includes(String(db.encoding)) ? String(db.encoding) : 'mp3'
  db.speedRatio = num(db.speedRatio, 1, 0.5, 2)
  db.volumeRatio = num(db.volumeRatio, 1, 0.1, 3)
  db.pitchRatio = num(db.pitchRatio, 1, 0.5, 2)
  db.sampleRate = num(db.sampleRate, 24000, 8000, 48000)
  db.timeoutMs = num(db.timeoutMs, 30000, 3000, 180000)

  if (!isObj(v.fish)) v.fish = structuredClone(defaults.voice.fish)
  const fsCfg = /** @type {Record<string, unknown>} */ (v.fish)
  const defFish = defaults.voice.fish
  fsCfg.url = String(fsCfg.url ?? '').trim().replace(/\/+$/, '').slice(0, 400) || defFish.url
  fsCfg.apiKey = String(fsCfg.apiKey ?? '').trim().slice(0, 400)
  fsCfg.keys = Array.isArray(fsCfg.keys) ? fsCfg.keys.map((k) => String(k ?? '').trim()).filter(Boolean).join('\n').slice(0, 4000) : String(fsCfg.keys ?? '').trim().slice(0, 4000)
  fsCfg.userId = String(fsCfg.userId ?? '').trim().slice(0, 120) || 'self'
  fsCfg.referenceId = String(fsCfg.referenceId ?? '').trim().slice(0, 200)
  fsCfg.model = String(fsCfg.model ?? '').trim().slice(0, 80) || defFish.model
  fsCfg.format = ['mp3', 'wav', 'opus'].includes(String(fsCfg.format)) ? String(fsCfg.format) : 'mp3'
  fsCfg.sampleRate = num(fsCfg.sampleRate, 24000, 8000, 48000)
  fsCfg.timeoutMs = num(fsCfg.timeoutMs, 45000, 3000, 180000)

  // 云端语音识别：provider 只认内置两项和 custom；地址/模型留空时由 asr.js 用预置默认值
  if (!isObj(v.asrApi)) v.asrApi = structuredClone(defaults.voice.asrApi)
  const asrApi = /** @type {Record<string, unknown>} */ (v.asrApi)
  asrApi.provider = ['', 'siliconflow', 'openai', 'custom'].includes(String(asrApi.provider)) ? asrApi.provider : ''
  for (const k of ['baseUrl', 'model', 'apiKey', 'language']) asrApi[k] = String(asrApi[k] ?? '').trim()
  asrApi.baseUrl = String(asrApi.baseUrl).replace(/\/+$/, '')
  asrApi.prefer = ['qq', 'cloud'].includes(String(asrApi.prefer)) ? asrApi.prefer : 'qq'

  if (v.engine === 'windows') v.engine = 'system' // 老配置里系统自带语音叫 windows
  if (!['auto', 'edge', 'system', 'cosyvoice', 'gptsovits', 'http', 'breeze', 'doubao', 'fish'].includes(String(v.engine))) v.engine = 'auto'
  v.songVoice = String(v.songVoice || '').slice(0, 120)
  v.songPitch = Math.max(-24, Math.min(24, Math.round(Number(v.songPitch) || 0)))
  const cosy = /** @type {Record<string, unknown>} */ (v.cosyvoice)
  cosy.sampleRate = num(cosy.sampleRate, 22050, 8000, 48000)
  if (!['sft', 'instruct'].includes(String(cosy.mode))) cosy.mode = 'sft'
  // edge-tts 的语速 / 音调：只认 ±N% 和 ±NHz，写着玩的回落默认值，超范围的夹回来。
  // ⚠ 0 也必须带符号：面板的选项是 '+0%' / '+0Hz'，少了正号既对不上下拉框，
  //   又会让 `rate !== '+0%'` 成立、把 --rate=0% 传给 edge-tts（它会直接报错）。
  /** @param {number} n @param {string} unit */
  const signed = (n, unit) => (n < 0 ? '-' : '+') + Math.abs(n) + unit
  const pct = /^([+-]?\d{1,3})\s*%$/.exec(String(v.rate || '').trim())
  v.rate = signed(pct ? Math.max(-50, Math.min(50, Number(pct[1]))) : 0, '%')
  const hz = /^([+-]?\d{1,3})\s*Hz$/i.exec(String(v.pitch || '').trim())
  v.pitch = signed(hz ? Math.max(-80, Math.min(80, Number(hz[1]))) : 0, 'Hz')
}

/**
 * 归一化生图及回退引擎列表设置。
 * @param {Record<string, unknown>} ig
 * @param {Record<string, unknown> | null} rawIg
 * @param {MediaPrimitives} p
 */
function normalizeImageGenConfig(ig, rawIg, { isObj, num, bool, defaults }) {
  ig.fallbackEnabled = bool(ig.fallbackEnabled, false)
  const fallbackIds = new Set()
  ig.fallbacks = (Array.isArray(ig.fallbacks) ? ig.fallbacks : []).flatMap((item) => {
    const obj = isObj(item) ? item : {}
    const id = String(obj.id || '').slice(0, 80)
    if (!/^[a-z0-9_-]+$/i.test(id) || fallbackIds.has(id)) return []
    fallbackIds.add(id)
    const prov = String(obj.provider || '')
    return [{
      id,
      provider: IMAGE_PROVIDERS.includes(prov) ? prov : 'openai',
      baseUrl: String(obj.baseUrl || '').trim().replace(/\/+$/, '').slice(0, 500),
      apiKey: String(obj.apiKey || '').trim(),
      model: String(obj.model || '').trim().slice(0, 200),
    }]
  }).slice(0, 5)
  ig.enabled = bool(ig.enabled, false)
  delete ig.ownerOnly
  delete ig.localDraw
  ig.seeOwn = bool(ig.seeOwn, true)
  ig.img2img = bool(ig.img2img, true)
  ig.allowGif = bool(ig.allowGif, false)
  if (!/^\d{3,4}x\d{3,4}$/.test(String(ig.size))) ig.size = '1024x1024'
  ig.galleryShown = Math.min(50, Math.max(1, Math.round(Number(ig.galleryShown) || 20)))
  ig.shape = ['her', 'square', 'portrait', 'landscape', 'wide'].includes(String(ig.shape)) ? ig.shape : 'her'
  ig.provider = IMAGE_PROVIDERS.includes(String(ig.provider)) ? ig.provider : 'openai'
  const rawSteps = ig.localSteps
  if (rawSteps === 0 || rawSteps === '' || rawSteps === null || rawSteps === undefined || rawSteps === 'auto') {
    ig.localSteps = 0
  } else {
    const parsedSteps = Number(rawSteps)
    ig.localSteps = Number.isFinite(parsedSteps) && parsedSteps > 0
      ? Math.max(4, Math.min(50, Math.round(parsedSteps)))
      : 0
  }
  const rawPreset = typeof rawIg?.localModelPreset === 'string' ? rawIg.localModelPreset.trim() : ''
  ig.localModelPreset = LOCAL_MODEL_PRESET_IDS.includes(/** @type {typeof LOCAL_MODEL_PRESET_IDS[number]} */ (String(ig.localModelPreset)))
    ? String(ig.localModelPreset)
    : DEFAULT_LOCAL_PRESET
  if (!rawPreset) {
    Object.defineProperty(ig, LOCAL_PRESET_IMPLICIT, { value: true, enumerable: false, configurable: true })
  }
  ig.downloadSource = DOWNLOAD_SOURCES.includes(/** @type {typeof DOWNLOAD_SOURCES[number]} */ (String(ig.downloadSource))) ? String(ig.downloadSource) : 'auto'
  ig.customSource = CUSTOM_MODEL_SOURCES.includes(/** @type {typeof CUSTOM_MODEL_SOURCES[number]} */ (String(ig.customSource))) ? String(ig.customSource) : 'huggingface'
  ig.customBaseModel = CUSTOM_BASE_MODELS.includes(/** @type {typeof CUSTOM_BASE_MODELS[number]} */ (String(ig.customBaseModel))) ? String(ig.customBaseModel) : 'z-image-turbo'
  ig.customModel = ig.customSource === 'local'
    ? sanitizeLocalPath(ig.customModel)
    : (isValidRepoId(ig.customModel) ? String(ig.customModel).trim() : '')
  ig.loraPaths = sanitizeLoraPaths(ig.loraPaths)
  ig.loraScale = num(ig.loraScale, 1, 0, 2)

  if (!isObj(ig.codex)) ig.codex = { ...defaults.imageGen.codex }
  const igx = /** @type {Record<string, unknown>} */ (ig.codex)
  const codexImageModels = [defaults.imageGen.codex.model, 'gpt-image-1.5', 'chatgpt-image-latest', 'gpt-image-2.5-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.6-sunburst']
  if (!codexImageModels.includes(String(igx.model))) igx.model = defaults.imageGen.codex.model
  igx.quality = ['auto', 'low', 'medium', 'high', 'xhigh', 'max'].includes(String(igx.quality)) ? igx.quality : 'auto'
  igx.background = ['auto', 'transparent', 'opaque'].includes(String(igx.background)) ? igx.background : 'auto'

  if (!isObj(ig.custom)) ig.custom = { ...defaults.imageGen.custom }
  const igc = /** @type {Record<string, unknown>} */ (ig.custom)
  igc.method = String(igc.method || 'GET').toUpperCase() === 'POST' ? 'POST' : 'GET'
  igc.bodyType = igc.bodyType === 'form' ? 'form' : 'json'
  igc.url = String(igc.url || '').trim().slice(0, 2000)
  igc.responsePath = String(igc.responsePath || '').trim().slice(0, 200)
  igc.params = (Array.isArray(igc.params) ? igc.params : [])
    .map((param) => {
      const po = isObj(param) ? param : {}
      return { key: String(po.key || '').trim().slice(0, 60), value: String(po.value != null ? po.value : '').slice(0, 500) }
    })
    .filter((param) => param.key)
    .slice(0, 30)
}

/**
 * 归一化语音、表情、日记、空间互动、本地小模型/环境、生图与翻唱设置。
 * @param {Record<string, unknown>} c
 * @param {Record<string, unknown>} raw
 * @param {MediaPrimitives} p
 */
export function normalizeMediaConfig(c, raw, p) {
  const { BIG, isObj, num, bool, qqList, hhmm, defaults } = p
  normalizeVoiceConfig(/** @type {Record<string, unknown>} */ (c.voice), p)

  const st = /** @type {Record<string, unknown>} */ (c.stickers)
  st.caption = bool(st.caption, true)
  st.autoChance = num(st.autoChance, 0.12, 0, 1)
  // 主动贴表情：自己的概率（默认 0.12），不从 autoChance 取值；老配置里存成 null 的按默认算
  st.reactChance = num(st.reactChance ?? 0.12, 0.12, 0, 1)
  st.reactMaxPerHour = num(st.reactMaxPerHour, 10, 0, BIG)
  st.react = bool(st.react, true)
  st.faces = st.faces !== false
  st.collectMode = ['ask', 'auto', 'owner'].includes(String(st.collectMode)) ? st.collectMode : 'auto'
  st.maxPerHour = num(st.maxPerHour, 20, 0, BIG)
  st.maxLibrary = num(st.maxLibrary, 300, 1, BIG)
  // 起名单独挑的模型：两半都填了才认；填一半 / 脏数据都当没填（回落到聊天模型）
  st.captionModel = (() => {
    const m = isObj(st.captionModel) ? st.captionModel : {}
    const provider = String(m.provider || '').trim()
    const model = String(m.model || '').trim()
    return provider && model ? { provider, model } : { provider: '', model: '' }
  })()

  const dy = /** @type {Record<string, unknown>} */ (c.diary)
  dy.enabled = bool(dy.enabled, false)
  dy.qzoneWebCompat = dy.qzoneWebCompat === true
  dy.timesPerDay = num(dy.timesPerDay, 2, 0, 48)
  dy.dayStart = hhmm(dy.dayStart, '04:00')
  dy.windowStart = hhmm(dy.windowStart, '10:00')
  dy.windowEnd = hhmm(dy.windowEnd, '23:30')
  dy.minGapMinutes = num(dy.minGapMinutes, 180, 0, BIG)
  dy.attachImage = bool(dy.attachImage, true)
  if (!isObj(dy.rich)) dy.rich = { ...defaults.diary.rich }
  const dr = /** @type {Record<string, unknown>} */ (dy.rich)
  for (const key of ['enabled', 'stickers', 'browsing', 'local']) dr[key] = bool(dr[key], Boolean(defaults.diary.rich[key]))
  dr.folder = typeof dr.folder === 'string' ? dr.folder.trim() : ''
  if (dr.folder && !String(dr.folder).startsWith('/')) dr.folder = ''
  delete dr.cards
  dr.maxImages = Math.round(num(dr.maxImages, 2, 1, 9))
  if (!isObj(dy.archive)) dy.archive = { ...defaults.diary.archive }
  const da = /** @type {Record<string, unknown>} */ (dy.archive)
  da.enabled = bool(da.enabled, false)
  da.folder = typeof da.folder === 'string' ? da.folder.trim() : ''
  if (da.folder && !String(da.folder).startsWith('/')) da.folder = ''
  dy.minChars = num(dy.minChars, 60, 1, BIG)
  dy.maxChars = num(dy.maxChars, 140, 1, BIG)
  dy.visibility = DIARY_AUDIENCES.includes(String(dy.visibility)) ? dy.visibility : 'all'
  dy.audienceQQs = qqList(dy.audienceQQs).slice(0, 200).join('\n')

  const q = /** @type {Record<string, unknown>} */ (c.qzoneSocial)
  q.enabled = bool(q.enabled, false)
  q.replyOwn = bool(q.replyOwn, true)
  q.commentFriends = bool(q.commentFriends, true)
  q.like = bool(q.like, true)
  q.friendChance = num(q.friendChance, 0.3, 0, 1)
  q.ownerChance = num(q.ownerChance, 0.7, 0, 1)
  q.maxPerDay = num(q.maxPerDay, 8, 0, BIG)
  delete q.intervalMin // 什么时候逛空间由她自己决定（心智核心的动机）

  const local = /** @type {Record<string, unknown>} */ (c.local)
  const rawLocal = isObj(raw?.local) ? raw.local : null
  for (const k of ['tts', 'image', 'song', 'asr', 'video']) local[k] = bool(local[k], false)
  local.videoTimeoutMin = num(local.videoTimeoutMin, 20, 1, BIG)
  local.ffmpegPath = String(rawLocal?.ffmpegPath ?? '').trim()
  local.hashes = Object.fromEntries(Object.entries(isObj(local.hashes) ? local.hashes : {}).filter(([k, val]) => ['tts', 'image', 'song', 'asr', 'video'].includes(k) && typeof val === 'string' && /^[a-f0-9]{64}$/.test(val)))

  normalizeImageGenConfig(/** @type {Record<string, unknown>} */ (c.imageGen), isObj(raw?.imageGen) ? raw.imageGen : null, p)

  if (!isObj(c.video)) c.video = { provider: 'local', confirmBeforeGenerate: true, expandPrompt: false, selfCheck: true, minimax: structuredClone(defaults.video.minimax), custom: structuredClone(defaults.video.custom) }
  const vd = /** @type {Record<string, unknown>} */ (c.video)
  vd.provider = ['local', 'minimax', 'custom'].includes(String(vd.provider)) ? String(vd.provider) : 'local'
  vd.confirmBeforeGenerate = bool(vd.confirmBeforeGenerate, true)
  vd.expandPrompt = bool(vd.expandPrompt, false)
  vd.selfCheck = bool(vd.selfCheck, true)
  if (!isObj(vd.minimax)) vd.minimax = structuredClone(defaults.video.minimax)
  const vmm = /** @type {Record<string, unknown>} */ (vd.minimax)
  vmm.baseUrl = String(vmm.baseUrl || defaults.video.minimax.baseUrl).trim().replace(/\/+$/, '').slice(0, 400)
  vmm.apiKey = String(vmm.apiKey || '').trim().slice(0, 400)
  vmm.model = String(vmm.model || defaults.video.minimax.model).trim().slice(0, 120)
  vmm.duration = Number(vmm.duration) === 10 ? 10 : 6
  vmm.resolution = vmm.resolution === '768P' ? '768P' : '1080P'
  if (!isObj(vd.custom)) vd.custom = structuredClone(defaults.video.custom)
  const vcu = /** @type {Record<string, unknown>} */ (vd.custom)
  vcu.createUrl = String(vcu.createUrl || '').trim().slice(0, 1000)
  vcu.createMethod = String(vcu.createMethod || 'POST').toUpperCase() === 'GET' ? 'GET' : 'POST'
  vcu.createHeaders = headerLines(vcu.createHeaders)
  vcu.createBody = bodyText(vcu.createBody || defaults.video.custom.createBody)
  vcu.apiKey = String(vcu.apiKey || '').trim().slice(0, 400)
  vcu.taskIdPath = String(vcu.taskIdPath || 'task_id').trim().slice(0, 120)
  vcu.pollUrl = String(vcu.pollUrl || '').trim().slice(0, 1000)
  vcu.pollHeaders = headerLines(vcu.pollHeaders)
  vcu.statusPath = String(vcu.statusPath || 'status').trim().slice(0, 120)
  vcu.successValues = String(vcu.successValues || defaults.video.custom.successValues).trim().slice(0, 200)
  vcu.failValues = String(vcu.failValues || defaults.video.custom.failValues).trim().slice(0, 200)
  vcu.videoUrlPath = String(vcu.videoUrlPath || 'video_url').trim().slice(0, 120)
  vcu.pollIntervalMs = num(vcu.pollIntervalMs, 3000, 500, 30000)
  vcu.maxPollMs = num(vcu.maxPollMs, 600000, 10000, 1800000)

  const song = /** @type {Record<string, unknown>} */ (c.song)
  song.enabled = bool(song.enabled, false)
  song.ownerOnly = bool(song.ownerOnly, true)
  song.pitch = num(song.pitch, 0, -24, 24)
  song.maxVoiceSec = num(song.maxVoiceSec, 120, 1, BIG)
  song.vocalVolume = num(song.vocalVolume, 1, 0, 10)
  song.instVolume = num(song.instVolume, 0.8, 0, 10)
  if (!['auto', 'head'].includes(String(song.clipStart))) song.clipStart = 'auto'
  // 老配置：'' 是以前的默认（没开），改成自动；tuna 是以前的「用镜像」
  const mirrorKey = String(song.pypiMirror ?? '')
  song.pypiMirror = mirrorKey === '' ? 'auto' : mirrorKey === 'tuna' ? 'cn' : mirrorKey
  if (!['auto', 'cn', 'off'].includes(String(song.pypiMirror))) song.pypiMirror = 'auto'
  song.root = String(song.root || '').trim()
  song.localMusic = bool(song.localMusic, true)
  song.localMusicDir = String(song.localMusicDir || '').trim()
  song.indexRate = num(song.indexRate, 0.3, 0, 1)
  song.volumeEnvelope = num(song.volumeEnvelope, 0.5, 0, 1)
  song.protect = num(song.protect, 0.33, 0, 0.5)
  if (!isObj(song.enhance)) song.enhance = {}
  const enhance = /** @type {Record<string, unknown>} */ (song.enhance)
  for (const k of ['enabled', 'dereverb', 'splitBacking', 'duetSplit', 'autoKey', 'toneMatch']) enhance[k] = bool(enhance[k], true)
  enhance.backEnvelope = num(enhance.backEnvelope, 0, 0, 1)

  if (!isObj(c.bili)) c.bili = {}
  const bl = /** @type {Record<string, unknown>} */ (c.bili)
  bl.enabled = bool(bl.enabled, false)
  bl.ownerOnly = bool(bl.ownerOnly, false)
  bl.allowGroups = bool(bl.allowGroups, true)
  bl.shareThrottleSec = num(bl.shareThrottleSec, 60, 0, 3600)
  bl.groupQueueLimit = num(bl.groupQueueLimit, 1, 1, 10)
  bl.includeDanmaku = bool(bl.includeDanmaku, true)
  bl.includeComments = bool(bl.includeComments, true)
  bl.includeSubtitles = bool(bl.includeSubtitles, true)
  bl.visualUnderstand = bool(bl.visualUnderstand, true)
  bl.galleryMaxEntries = num(bl.galleryMaxEntries, 48, 8, 240)
  bl.pollPausedNotice = bool(bl.pollPausedNotice, true)
}
