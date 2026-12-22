// 插件配置的对外门面：读数、存数、对外公开、面板合并。
// 默认值在 config-defaults.js，归一化在 config-normalize.js —— 这里只保留「和磁盘打交道」的部分。
// 配置文件 ~/.dsh/plugins-data/kith/config.json

import { randomUUID } from 'node:crypto'
import { dataDir, readJsonStrict, tightenFileMode, writeJson } from './store.js'
import { deepMerge, isObj, normalize } from './config-normalize.js'
import { LOCAL_PRESET_IMPLICIT } from './local-image-schema.js'

// 对外契约不变：这两样一直是从 config.js 导出的，测试与面板都在用
export { DEFAULTS } from './config-defaults.js'
export { normalize } from './config-normalize.js'

const SECRETS = [
  ['snowluma', 'httpToken'],
  ['snowluma', 'wsToken'],
  ['platforms', 'qq', 'httpToken'],
  ['platforms', 'qq', 'wsToken'],
  ['platforms', 'telegram', 'token'],
  ['platforms', 'feishu', 'appSecret'],
  ['platforms', 'feishu', 'encryptKey'],
  ['platforms', 'feishu', 'verificationToken'],
  ['platforms', 'qqbot', 'clientSecret'],
  ['platforms', 'dingtalk', 'clientSecret'],
  ['platforms', 'wecom', 'secret'],
  ['platforms', 'wecom', 'token'],
  ['platforms', 'wecom', 'encodingAesKey'],
  ['platforms', 'wechat-clawbot', 'botToken'],
  ['platforms', 'bridge', 'accessToken'],
  ['platforms', 'bridge', 'webhookSecret'],
  ['imageGen', 'apiKey'],
  ['video', 'minimax', 'apiKey'],
  ['video', 'custom', 'apiKey'],
  ['mind', 'embedKey'],
  ['song', 'neteaseCookie'],
  ['bridge', 'token'],
  ['voice', 'asrApi', 'apiKey'],
  ['voice', 'breeze', 'key'],
  ['voice', 'breeze', 'password'],
  ['voice', 'doubao', 'apiKey'],
  ['voice', 'doubao', 'accessToken'],
  ['voice', 'fish', 'apiKey'],
  ['voice', 'fish', 'keys'],
  ['backup', 'remote', 'token'],
  ['backup', 'remote', 'webdav', 'password'],
  ['alerts', 'disconnect', 'webhookSecret'],
]
/** @typedef {Record<string, unknown>} DynRec */
/** @type {Map<string, string[]>} */
const extraSecrets = new Map()
/** @param {string[]} path */
export function registerSecretField(path) { extraSecrets.set(path.join('\u0000'), path) }
const allSecrets = () => [...SECRETS, ...extraSecrets.values()]
/** @param {DynRec} obj @param {string[]} path @param {boolean} create @returns {DynRec | null} */
const parentOf = (obj, path, create) => {
  let cur = obj
  for (const k of path.slice(0, -1)) {
    if (!isObj(cur[k])) { if (!create) return null; cur[k] = {} }
    cur = /** @type {DynRec} */ (cur[k])
  }
  return cur
}
/** @param {DynRec} obj @param {string[]} path */
const getAt = (obj, path) => { const p = parentOf(obj, path, false); const last = path.at(-1); return p && last !== undefined ? p[last] : undefined }
const FILE = () => dataDir('config.json')

/** 在某次更新里新增、会替她公开发东西的功能。以后再加这类功能，把配置键名加到这里。 */
export const OPT_IN_ON_UPDATE = ['qzoneSocial']

export function loadConfig() {
  const file = FILE()
  tightenFileMode(file, 0o600)
  const raw = readJsonStrict(file, {})
  // 老配置（向导上线前就填好了两个号）直接算向导已完成
  if (raw && raw.setupDone === undefined && raw.botQQ && raw.ownerQQ) raw.setupDone = true
  // 更新插件后新增的、会公开发东西的功能：老用户先关着，等他们自己在面板里打开（新安装照常默认开）
  if (raw && raw.setupDone) for (const k of OPT_IN_ON_UPDATE) if (raw[k] === undefined) raw[k] = { enabled: false }
  return normalize(raw)
}

/** @param {DynRec} cfg */
export function ownerAuthorizationRevision(cfg) {
  const binding = isObj(cfg.ownerAuthorization) ? cfg.ownerAuthorization : null
  return cfg.ownerQQ && binding?.owner === cfg.ownerQQ && typeof binding.revision === 'string'
    && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(binding.revision) ? binding.revision : ''
}

/**
 * 平台页和新面板会改 platforms.qq，旧面板/老模块会改顶层字段。
 * 保存时只有“这次真的改了”的一边覆盖另一边，避免旧镜像把新编辑冲掉。
 * @param {DynRec} next
 * @param {DynRec} [previous]
 */
export function reconcilePlatformAliases(next, previous = {}) {
  const nextPlatforms = isObj(next?.platforms) ? next.platforms : null
  const nq = nextPlatforms && isObj(nextPlatforms.qq) ? nextPlatforms.qq : null
  if (!nq) return next
  const prevPlatforms = isObj(previous?.platforms) ? previous.platforms : null
  const pq = prevPlatforms && isObj(prevPlatforms.qq) ? prevPlatforms.qq : {}
  const out = { ...next }
  /** @param {unknown} a @param {unknown} b */
  const changed = (a, b) => JSON.stringify(a) !== JSON.stringify(b)
  for (const key of ['botQQ', 'ownerQQ']) {
    const platformChanged = nq[key] !== undefined && nq[key] !== pq[key]
    const topChanged = next[key] !== undefined && next[key] !== previous[key]
    if (platformChanged && !topChanged) out[key] = nq[key]
  }
  if (nq.allow && changed(nq.allow, pq.allow) && !changed(next.allow, previous.allow)) out.allow = nq.allow
  if (nq.drawAllow && changed(nq.drawAllow, pq.drawAllow) && !changed(next.drawAllow, previous.drawAllow)) out.drawAllow = nq.drawAllow
  return out
}

/** @param {DynRec} cfg @param {DynRec} [previous] */
export function saveConfig(cfg, previous = loadConfig()) {
  const input = isObj(cfg) ? { ...cfg } : cfg
  const rawIg = isObj(input?.imageGen) ? input.imageGen : null
  const prevIg = isObj(previous?.imageGen) ? previous.imageGen : null
  // 若旧配置从未显式指定 localModelPreset，且本次保存未显式改动它，保持隐式状态以免破坏老用户 Qwen 2.1 平滑兼容
  if (rawIg && Boolean(/** @type {Record<symbol, unknown>} */ (rawIg)[LOCAL_PRESET_IMPLICIT])) {
    const cleanIg = { ...rawIg }
    delete cleanIg.localModelPreset
    input.imageGen = cleanIg
  } else if (prevIg && Boolean(/** @type {Record<symbol, unknown>} */ (prevIg)[LOCAL_PRESET_IMPLICIT]) && (!rawIg || !Object.hasOwn(rawIg, 'localModelPreset'))) {
    if (rawIg) {
      const cleanIg = { ...rawIg }
      delete cleanIg.localModelPreset
      input.imageGen = cleanIg
    }
  }
  const c = normalize(reconcilePlatformAliases(input, previous))
  // Only the previous authoritative configuration can carry an authorization forward.
  if (c.ownerQQ) {
    const revision = c.ownerQQ === previous.ownerQQ ? ownerAuthorizationRevision(previous) : ''
    c.ownerAuthorization = { owner: c.ownerQQ, revision: revision || randomUUID() }
  } else delete c.ownerAuthorization
  const toDisk = isObj(c.imageGen) && Boolean(/** @type {Record<symbol, unknown>} */ (c.imageGen)[LOCAL_PRESET_IMPLICIT])
    ? { ...c, imageGen: Object.fromEntries(Object.entries(c.imageGen).filter(([k]) => k !== 'localModelPreset')) }
    : c
  writeJson(FILE(), toDisk, { durable: true, mode: 0o600 })
  return c
}

/** 给面板看的版本：密码 / token 不回传原文，只告诉有没有填。 @param {DynRec} cfg */
export function publicConfig(cfg) {
  const c = structuredClone(cfg)
  delete c.ownerAuthorization
  const ig = isObj(c.imageGen) ? c.imageGen : null
  for (const item of Array.isArray(ig?.fallbacks) ? ig.fallbacks : []) {
    if (!isObj(item)) continue
    item.apiKeySet = Boolean(item.apiKey)
    item.apiKey = ''
  }
  // 面板上的「试运行」只表示「试运行但不调试」：调试开着时它显示为关，两个开关天然互斥
  c.dryRun = Boolean(c.dryRun && !c.debug)
  for (const path of allSecrets()) {
    const p = parentOf(c, path, false)
    const k = path.at(-1)
    if (!p || k === undefined) continue
    p[`${k}Set`] = Boolean(p[k])
    p[k] = ''
  }
  // 模块未启动/被关掉时，模块自己的 password 字段不会被 registerSecretField 登记；
  // 先按名字兜底脱敏，避免 /state 把明文密钥交出去。
  const secretName = /(?:password|passwd|pwd|token|apikey|api_key|secret|cookie|authorization|encryptkey|aeskey)$/i
  /** @param {unknown} value */
  const scrub = (value) => {
    if (!isObj(value)) return
    for (const [k, v] of Object.entries(value)) {
      if (isObj(v)) scrub(v)
      else if (secretName.test(k) && typeof v === 'string' && v) {
        value[k + 'Set'] = true
        value[k] = ''
      }
    }
  }
  if (isObj(c.ext)) scrub(c.ext)
  return c
}

/** 面板保存时：没改的密码字段（空串）保留原值。 @param {DynRec} current @param {DynRec} incoming */
export function mergeFromPanel(current, incoming) {
  const inc = isObj(incoming) ? incoming : {}
  const next = deepMerge(current, inc)
  for (const path of allSecrets()) {
    const v = getAt(inc, path)
    const p = parentOf(next, path, v !== undefined)
    const k = path.at(-1)
    if (!p || k === undefined) continue
    if (v === null) p[k] = '' // 明确传 null = 清空
    else if (v === undefined || v === '') p[k] = getAt(current, path) ?? ''
    delete p[`${k}Set`]
    delete p[`${k}Hint`]
  }
  const incIg = isObj(inc.imageGen) ? inc.imageGen : null
  const curIg = isObj(current.imageGen) ? current.imageGen : null
  const nextIg = isObj(next.imageGen) ? next.imageGen : (next.imageGen = {})
  // 面板保存其他设置且未显式提交 localModelPreset 时，延续隐式标记，避免老用户 Qwen 2.1 兼容意外失效
  if (curIg && Boolean(/** @type {Record<symbol, unknown>} */ (curIg)[LOCAL_PRESET_IMPLICIT]) && (!incIg || incIg.localModelPreset === undefined)) {
    delete nextIg.localModelPreset
  }
  if (Array.isArray(incIg?.fallbacks)) {
    const saved = new Map((Array.isArray(curIg?.fallbacks) ? curIg.fallbacks : []).filter(isObj).map((item) => [item.id, item]))
    nextIg.fallbacks = incIg.fallbacks.filter(isObj).map((item) => {
      const old = saved.get(item.id)
      const provider = ['openai', 'seedream', 'xai', 'gemini', 'sensenova', 'comfyui', 'custom', 'codex', 'local'].includes(String(item.provider)) ? item.provider : 'openai'
      const sameEndpoint = old && old.baseUrl === String(item.baseUrl || '').trim().replace(/\/+$/, '') && provider === old.provider
      return { ...item, apiKey: item.apiKey === null ? '' : item.apiKey || (sameEndpoint ? old.apiKey : '') }
    })
  }
  // 主生图密钥跟实际服务端点绑定：换 provider / 地址时不能默默继承旧 Key。
  if (incIg) {
    const before = curIg || {}
    const after = incIg
    const oldProvider = String(before.provider || 'openai')
    const newProvider = String(after.provider || oldProvider)
    /** @param {DynRec} ig */
    const endpointOf = (ig) => {
      const custom = isObj(ig?.custom) ? ig.custom : null
      const comfy = isObj(ig?.comfy) ? ig.comfy : null
      return String(ig?.provider === 'custom' ? custom?.url : ig?.provider === 'comfyui' ? comfy?.baseUrl : ig?.baseUrl || '').trim().replace(/\/+$/, '')
    }
    const oldBase = endpointOf(before)
    const newBase = endpointOf({ ...before, ...after, provider: newProvider, custom: { ...(isObj(before.custom) ? before.custom : null), ...(isObj(after.custom) ? after.custom : null) }, comfy: { ...(isObj(before.comfy) ? before.comfy : null), ...(isObj(after.comfy) ? after.comfy : null) } })
    if (after.apiKey !== null && !after.apiKey && (oldProvider !== newProvider || oldBase !== newBase)) nextIg.apiKey = ''
  }
  // ASR Key 也跟实际识别端点绑定（内置 provider 的空地址用预设地址）。
  const incVoice = isObj(inc.voice) ? inc.voice : null
  const curVoice = isObj(current.voice) ? current.voice : null
  const nextVoice = isObj(next.voice) ? next.voice : null
  if (incVoice && isObj(incVoice.asrApi)) {
    /** @type {Record<string, string>} */
    const preset = { siliconflow: 'https://api.siliconflow.cn/v1', openai: 'https://api.openai.com/v1' }
    /** @param {unknown} v */
    const endpoint = (v) => {
      const vo = isObj(v) ? v : {}
      const provider = String(vo.provider || '')
      const base = String(vo.baseUrl || preset[provider] || '').trim().replace(/\/+$/, '').replace(/\/audio\/(?:speech|transcriptions)\/?$/i, '')
      return provider + '|' + base
    }
    const before = endpoint(curVoice?.asrApi)
    const after = endpoint(nextVoice?.asrApi)
    const nextAsr = nextVoice && isObj(nextVoice.asrApi) ? nextVoice.asrApi : null
    if (nextAsr && before !== after && !String(incVoice.asrApi.apiKey || '').trim()) nextAsr.apiKey = ''
  }
  // Breeze 登录密码跟站点 + 邮箱绑定；换账号不继承旧密码。
  if (incVoice && isObj(incVoice.breeze)) {
    const before = isObj(curVoice?.breeze) ? curVoice.breeze : {}
    const nextBz = nextVoice && isObj(nextVoice.breeze) ? nextVoice.breeze : null
    const after = nextBz || {}
    const same = String(before.siteUrl || '').replace(/\/+$/, '') === String(after.siteUrl || '').replace(/\/+$/, '') && String(before.email || '').toLowerCase() === String(after.email || '').toLowerCase()
    if (nextBz && !same && !String(incVoice.breeze.password || '').trim()) nextBz.password = ''
    /** @param {unknown} v */
    const endpoint = (v) => String((isObj(v) ? v.url : undefined) || 'https://api.breeze.blue').trim().replace(/\/+$/, '')
    if (nextBz && endpoint(curVoice?.breeze) !== endpoint(nextBz) && !String(incVoice.breeze.key || '').trim()) nextBz.key = ''
  }
  // 豆包 / Fish / 生视频密钥均跟实际请求端点绑定：切换接口地址时不继承旧 Key。
  if (incVoice && isObj(incVoice.doubao)) {
    const nextDb = nextVoice && isObj(nextVoice.doubao) ? nextVoice.doubao : null
    const dbUrl = (/** @type {unknown} */ v) => String((isObj(v) ? v.url : undefined) || 'https://openspeech.bytedance.com/api/v3/tts/unidirectional').trim().replace(/\/+$/, '')
    if (nextDb && dbUrl(curVoice?.doubao) !== dbUrl(nextDb)) {
      if (!String(incVoice.doubao.apiKey || '').trim()) nextDb.apiKey = ''
      if (!String(incVoice.doubao.accessToken || '').trim()) nextDb.accessToken = ''
    }
  }
  if (incVoice && isObj(incVoice.fish)) {
    const nextFish = nextVoice && isObj(nextVoice.fish) ? nextVoice.fish : null
    const fishUrl = (/** @type {unknown} */ v) => String((isObj(v) ? v.url : undefined) || 'https://api.fish.audio').trim().replace(/\/+$/, '')
    if (nextFish && fishUrl(curVoice?.fish) !== fishUrl(nextFish)) {
      if (!String(incVoice.fish.apiKey || '').trim()) nextFish.apiKey = ''
      if (!String(incVoice.fish.keys || '').trim()) nextFish.keys = ''
    }
  }
  const incVideo = isObj(inc.video) ? inc.video : null
  const curVideo = isObj(current.video) ? current.video : null
  const nextVideo = isObj(next.video) ? next.video : null
  if (incVideo && isObj(incVideo.minimax)) {
    const nextMm = nextVideo && isObj(nextVideo.minimax) ? nextVideo.minimax : null
    const mmUrl = (/** @type {unknown} */ v) => String((isObj(v) ? v.baseUrl : undefined) || 'https://api.minimax.io').trim().replace(/\/+$/, '')
    if (nextMm && mmUrl(curVideo?.minimax) !== mmUrl(nextMm) && !String(incVideo.minimax.apiKey || '').trim()) nextMm.apiKey = ''
  }
  if (incVideo && isObj(incVideo.custom)) {
    const nextCu = nextVideo && isObj(nextVideo.custom) ? nextVideo.custom : null
    const cuUrl = (/** @type {unknown} */ v) => String((isObj(v) ? v.createUrl : undefined) || '').trim().replace(/\/+$/, '')
    if (nextCu && cuUrl(curVideo?.custom) !== cuUrl(nextCu) && !String(incVideo.custom.apiKey || '').trim()) nextCu.apiKey = ''
  }
  // 联动密钥只由插件生成，面板不能改
  const nextBridge = isObj(next.bridge) ? next.bridge : (next.bridge = {})
  const curBridge = isObj(current.bridge) ? current.bridge : null
  nextBridge.token = curBridge?.token || ''
  // 用户扩展信任哈希与安全模式只能走带 x-kith-extension: 1 守卫的 /extensions/* 接口，严禁被 /save 覆盖或陈旧快照回滚
  if (isObj(current.extensions)) next.extensions = structuredClone(current.extensions)
  const incGroup = isObj(inc.group) ? inc.group : null
  const nextGroup = isObj(next.group) ? next.group : null
  if (nextGroup && incGroup?.overrides) nextGroup.overrides = incGroup.overrides
  // 按聊天选模型：两张表整张替换（deepMerge 会让删掉的条目又回来）
  const incCm = isObj(inc.chatModels) ? inc.chatModels : null
  const nextCm = isObj(next.chatModels) ? next.chatModels : null
  if (nextCm && incCm?.privates) nextCm.privates = incCm.privates
  if (nextCm && incCm?.groups) nextCm.groups = incCm.groups
  if (isObj(inc.allow)) next.allow = { ...(isObj(current.allow) ? current.allow : {}), ...inc.allow }
  if (Object.hasOwn(inc, 'memberFilter')) next.memberFilter = inc.memberFilter
  return normalize(reconcilePlatformAliases(next, current))
}
