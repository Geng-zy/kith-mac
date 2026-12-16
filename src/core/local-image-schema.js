// @ts-check
// 本地生图配置的共享枚举白名单与纯输入校验（置于 core 层，供 config-normalize-media、config 与 features/local-image-presets 共用）。

/** 标记 config-normalize 阶段未显式指定 localModelPreset（用于老用户平滑兼容已部署的 Qwen Image 2.1）。 */
export const LOCAL_PRESET_IMPLICIT = Symbol.for('kith.imageGen.localModelPresetImplicit')

export const DEFAULT_LOCAL_PRESET = 'z-image-turbo-4bit'
export const LEGACY_QWEN_PRESET_ID = 'qwen-image-2.1-4bit'

export const LOCAL_MODEL_PRESET_IDS = /** @type {const} */ ([
  'z-image-turbo-4bit',
  'flux2-klein-4bit',
  'qwen-image-2.1-4bit',
  'custom',
])

export const DOWNLOAD_SOURCES = /** @type {const} */ ([
  'auto',
  'hf-mirror',
  'modelscope',
  'huggingface',
])

export const CUSTOM_MODEL_SOURCES = /** @type {const} */ ([
  'huggingface',
  'modelscope',
  'local',
])

export const CUSTOM_BASE_MODELS = /** @type {const} */ ([
  'z-image-turbo',
  'z-image',
  'flux2-klein',
  'flux1-schnell',
  'flux1-dev',
  'qwen-image',
  'qwen-image-2.1',
])

// 严格要求 owner 与 repo 均以字母或数字开头（禁止 -flag 注入与 ./.. 路径段）
const REPO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/
// eslint-disable-next-line no-control-regex
const CTRL_CHAR_RE = /[\x00-\x1f\x7f]/
const PATH_TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/

/**
 * 校验 Hugging Face / 魔搭仓库 ID（仅允许 `owner/repo`，字母/数字开头，禁止特殊字符与路径段）。
 * @param {unknown} raw
 * @returns {boolean}
 */
export function isValidRepoId(raw) {
  if (typeof raw !== 'string') return false
  const s = raw.trim()
  if (!s || s.length > 200 || !REPO_ID_RE.test(s)) return false
  const [owner, repo] = s.split('/')
  if (!owner || !repo || owner === '.' || owner === '..' || repo === '.' || repo === '..') return false
  return true
}

/**
 * 校验并清洗本地绝对路径（禁止控制字符、`..` 路径穿越与以 `-` 开头的参数注入）。
 * @param {unknown} raw
 * @returns {string}
 */
export function sanitizeLocalPath(raw) {
  if (typeof raw !== 'string') return ''
  const s = raw.trim()
  if (!s || s.length > 1024) return ''
  if (CTRL_CHAR_RE.test(s) || PATH_TRAVERSAL_RE.test(s) || s.startsWith('-')) return ''
  if (!s.startsWith('/')) return ''
  return s
}

/**
 * 拆解配置的 LoRA 路径原始条目（支持数组或逗号/换行分隔字符串）。
 * @param {unknown} raw
 * @returns {string[]}
 */
export function splitLoraPathEntries(raw) {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[\r\n,，]+/) : []
  return list.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
}

/**
 * 规范化配置中的 LoRA 路径列表（强制 `.safetensors` 后缀，不触盘）。
 * @param {unknown} raw
 * @returns {string[]}
 */
export function sanitizeLoraPaths(raw) {
  /** @type {string[]} */
  const out = []
  const seen = new Set()
  for (const item of splitLoraPathEntries(raw)) {
    const clean = sanitizeLocalPath(item)
    if (!clean || !/\.safetensors$/i.test(clean) || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
    if (out.length >= 8) break
  }
  return out
}
