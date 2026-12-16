// @ts-check
// 本地生图（MFLUX）模型预设目录、输入安全校验、下载源计划与 CLI 参数构建（纯逻辑模块，无网络/子进程副作用）。

import { lstatSync } from 'node:fs'
import {
  CUSTOM_BASE_MODELS,
  CUSTOM_MODEL_SOURCES,
  DEFAULT_LOCAL_PRESET,
  DOWNLOAD_SOURCES,
  LEGACY_QWEN_PRESET_ID,
  LOCAL_MODEL_PRESET_IDS,
  LOCAL_PRESET_IMPLICIT,
  isValidRepoId,
  sanitizeLocalPath,
  sanitizeLoraPaths,
  splitLoraPathEntries,
} from '../core/local-image-schema.js'

export {
  CUSTOM_BASE_MODELS,
  CUSTOM_MODEL_SOURCES,
  DEFAULT_LOCAL_PRESET,
  DOWNLOAD_SOURCES,
  LEGACY_QWEN_PRESET_ID,
  LOCAL_MODEL_PRESET_IDS,
  LOCAL_PRESET_IMPLICIT,
  isValidRepoId,
  sanitizeLocalPath,
  sanitizeLoraPaths,
  splitLoraPathEntries,
}

export const HF_MIRROR_ENDPOINT = 'https://hf-mirror.com'
export const HF_OFFICIAL_ENDPOINT = 'https://huggingface.co'

/**
 * 在所有 Python 下载与推理入口最前面注入 truststore，复用 macOS 系统证书根信任链，
 * 根治代理/公司网络/旧 certifi 下的 `httpx.ConnectError: [SSL: UNEXPECTED_EOF_WHILE_READING]`。
 * 保留 try/except 兜底以兼容尚未重新部署的老 venv 离线推理。
 */
export const TRUSTSTORE_PREAMBLE = 'try:\n import truststore; truststore.inject_into_ssl()\nexcept ImportError:\n pass\n'

/**
 * 严格注入版本（用于下载与探针阶段；venv 安装阶段已锁定 truststore）。
 */
export const TRUSTSTORE_STRICT_PREAMBLE = 'import truststore; truststore.inject_into_ssl(); '

/**
 * @typedef {{
 *   id: typeof CUSTOM_BASE_MODELS[number],
 *   label: string,
 *   mfluxBaseModel: string,
 *   entry: string,
 *   cliScript: string,
 *   defaultSteps: number,
 *   supportsEdit: boolean,
 * }} BaseModelSpec
 */

/**
 * 核实对应 `mflux==0.22.0` 的 `pyproject.toml` `[project.scripts]` 与 `model_config.py` 别名。
 * @type {Record<typeof CUSTOM_BASE_MODELS[number], BaseModelSpec>}
 */
export const BASE_MODEL_SPECS = {
  'z-image-turbo': {
    id: 'z-image-turbo',
    label: 'Z-Image-Turbo',
    mfluxBaseModel: 'z-image-turbo',
    entry: 'from mflux.models.z_image.cli.z_image_turbo_generate import main; main()',
    cliScript: 'mflux-generate-z-image-turbo',
    defaultSteps: 8,
    supportsEdit: false,
  },
  'z-image': {
    id: 'z-image',
    label: 'Z-Image Base',
    mfluxBaseModel: 'z-image',
    entry: 'from mflux.models.z_image.cli.z_image_generate import main; main()',
    cliScript: 'mflux-generate-z-image',
    defaultSteps: 25,
    supportsEdit: false,
  },
  'flux2-klein': {
    id: 'flux2-klein',
    label: 'FLUX.2-klein',
    mfluxBaseModel: 'flux2-klein-4b',
    entry: 'from mflux.models.flux2.cli.flux2_generate import main; main()',
    cliScript: 'mflux-generate-flux2',
    defaultSteps: 4,
    supportsEdit: false,
  },
  'flux1-schnell': {
    id: 'flux1-schnell',
    label: 'FLUX.1-schnell',
    mfluxBaseModel: 'schnell',
    entry: 'from mflux.models.flux.cli.flux_generate import main; main()',
    cliScript: 'mflux-generate',
    defaultSteps: 4,
    supportsEdit: false,
  },
  'flux1-dev': {
    id: 'flux1-dev',
    label: 'FLUX.1-dev',
    mfluxBaseModel: 'dev',
    entry: 'from mflux.models.flux.cli.flux_generate import main; main()',
    cliScript: 'mflux-generate',
    defaultSteps: 20,
    supportsEdit: false,
  },
  'qwen-image': {
    id: 'qwen-image',
    label: 'Qwen-Image',
    mfluxBaseModel: 'qwen-image',
    entry: 'from mflux.models.qwen.cli.qwen_image_generate import main; main()',
    cliScript: 'mflux-generate-qwen',
    defaultSteps: 20,
    supportsEdit: false,
  },
  'qwen-image-2.1': {
    id: 'qwen-image-2.1',
    label: 'Qwen-Image 2.1（支持改画）',
    mfluxBaseModel: 'qwen-image-2.1',
    entry: 'from mflux.models.qwen21.cli.qwen21_edit_generate import main; main()',
    cliScript: 'mflux-generate-qwen-2.1-edit',
    defaultSteps: 20,
    supportsEdit: true,
  },
}

/** @type {Record<string, number>} */
export const Z_IMAGE_TURBO_4BIT_FILES = {
  'text_encoder/0.safetensors': 2135435096,
  'text_encoder/1.safetensors': 127582112,
  'text_encoder/model.safetensors.index.json': 51337,
  'tokenizer/added_tokens.json': 707,
  'tokenizer/chat_template.jinja': 4168,
  'tokenizer/merges.txt': 1671853,
  'tokenizer/special_tokens_map.json': 613,
  'tokenizer/tokenizer.json': 11422654,
  'tokenizer/tokenizer_config.json': 5404,
  'tokenizer/vocab.json': 2776833,
  'transformer/0.safetensors': 2140225941,
  'transformer/1.safetensors': 1323528964,
  'transformer/model.safetensors.index.json': 61611,
  'vae/0.safetensors': 164654116,
  'vae/model.safetensors.index.json': 17383,
}

/** @type {Record<string, number>} */
export const FLUX2_KLEIN_4BIT_FILES = {
  'text_encoder/0.safetensors': 2135435237,
  'text_encoder/1.safetensors': 127582075,
  'text_encoder/model.safetensors.index.json': 51332,
  'tokenizer/chat_template.jinja': 4168,
  'tokenizer/tokenizer.json': 11422650,
  'tokenizer/tokenizer_config.json': 376,
  'transformer/0.safetensors': 2145323769,
  'transformer/1.safetensors': 34727728,
  'transformer/model.safetensors.index.json': 26908,
  'vae/0.safetensors': 165107888,
  'vae/model.safetensors.index.json': 17547,
}

/** @type {Record<string, number>} */
export const QWEN_21_4BIT_FILES = {
  LICENSE: 7831,
  NOTICE: 331,
  'model_index.json': 447,
  'processor/chat_template.jinja': 5292,
  'processor/preprocessor_config.json': 507,
  'processor/tokenizer.json': 11422650,
  'processor/tokenizer_config.json': 733,
  'scheduler/scheduler_config.json': 485,
  'text_encoder/config.json': 1516,
  'text_encoder/model.safetensors.index.json': 95963,
  'text_encoder/0.safetensors': 2138745628,
  'text_encoder/1.safetensors': 2145597770,
  'text_encoder/2.safetensors': 843423144,
  'transformer/config.json': 369,
  'transformer/model.safetensors.index.json': 48913,
  'transformer/0.safetensors': 2123573843,
  'transformer/1.safetensors': 2024999541,
  'vae/config.json': 2078,
  'vae/model.safetensors.index.json': 15902,
  'vae/0.safetensors': 1350988935,
}

/**
 * @typedef {{
 *   id: 'z-image-turbo-4bit' | 'flux2-klein-4bit' | 'qwen-image-2.1-4bit',
 *   label: string,
 *   memoryHint: string,
 *   sizeGiB: number,
 *   defaultSteps: number,
 *   supportsEdit: boolean,
 *   baseModel: typeof CUSTOM_BASE_MODELS[number],
 *   dirName: string,
 *   hfRepo: string,
 *   revision: string,
 *   modelscopeRepo: string,
 *   licenseUrl: string,
 *   files: Record<string, number>,
 *   requiredFiles: string[],
 *   exactSizeMatch: boolean,
 * }} LocalImagePreset
 */

/** @type {readonly LocalImagePreset[]} */
export const LOCAL_IMAGE_PRESETS = Object.freeze([
  {
    id: 'z-image-turbo-4bit',
    label: 'Z-Image-Turbo · 4 位（推荐）',
    memoryHint: '16GB 优选 · 中文与自然语言友好',
    sizeGiB: 5.5,
    defaultSteps: 8,
    supportsEdit: false,
    baseModel: 'z-image-turbo',
    dirName: 'z-image-turbo-4bit',
    hfRepo: 'filipstrand/Z-Image-Turbo-mflux-4bit',
    revision: 'b3a8f31115a11f2f9e2fa0bfbc8d78dcc3e6568b',
    modelscopeRepo: 'OsaurusAI/Z-Image-Turbo-mflux-4bit',
    licenseUrl: 'https://huggingface.co/filipstrand/Z-Image-Turbo-mflux-4bit',
    files: Z_IMAGE_TURBO_4BIT_FILES,
    requiredFiles: [
      'text_encoder/0.safetensors',
      'text_encoder/1.safetensors',
      'text_encoder/model.safetensors.index.json',
      'tokenizer/tokenizer.json',
      'tokenizer/tokenizer_config.json',
      'transformer/0.safetensors',
      'transformer/1.safetensors',
      'transformer/model.safetensors.index.json',
      'vae/0.safetensors',
      'vae/model.safetensors.index.json',
    ],
    exactSizeMatch: false,
  },
  {
    id: 'flux2-klein-4bit',
    label: 'FLUX.2-klein · 4 位（轻快）',
    memoryHint: '16GB 轻快备选 · 4 步极速出图',
    sizeGiB: 4.3,
    defaultSteps: 4,
    supportsEdit: false,
    baseModel: 'flux2-klein',
    dirName: 'flux2-klein-4bit',
    hfRepo: 'mflux-community/flux2-klein-4b-mflux-q4',
    revision: '794cd159538149ad9830848508c31f0ea7088e58',
    modelscopeRepo: 'mlx-community/flux2-klein-4b-4bit',
    licenseUrl: 'https://huggingface.co/mflux-community/flux2-klein-4b-mflux-q4',
    files: FLUX2_KLEIN_4BIT_FILES,
    requiredFiles: [
      'text_encoder/0.safetensors',
      'text_encoder/1.safetensors',
      'text_encoder/model.safetensors.index.json',
      'tokenizer/tokenizer.json',
      'tokenizer/tokenizer_config.json',
      'transformer/0.safetensors',
      'transformer/1.safetensors',
      'transformer/model.safetensors.index.json',
      'vae/0.safetensors',
      'vae/model.safetensors.index.json',
    ],
    exactSizeMatch: false,
  },
  {
    id: 'qwen-image-2.1-4bit',
    label: 'Qwen Image 2.1 · 4 位（支持改画）',
    memoryHint: '24GB+ 推荐 · 支持参考图编辑',
    sizeGiB: 9.9,
    defaultSteps: 20,
    supportsEdit: true,
    baseModel: 'qwen-image-2.1',
    dirName: 'qwen-image-2.1',
    hfRepo: 'OsaurusAI/Qwen-Image-2.1-mflux-4bit',
    revision: '235fd28de40d745382e9d7a33f008c7735ec21c2',
    modelscopeRepo: 'OsaurusAI/Qwen-Image-2.1-mflux-4bit',
    licenseUrl: 'https://huggingface.co/OsaurusAI/Qwen-Image-2.1-mflux-4bit/blob/235fd28de40d745382e9d7a33f008c7735ec21c2/LICENSE',
    files: QWEN_21_4BIT_FILES,
    requiredFiles: Object.keys(QWEN_21_4BIT_FILES),
    exactSizeMatch: true,
  },
])

/** @param {string} id @returns {LocalImagePreset | undefined} */
export function getPresetById(id) {
  return LOCAL_IMAGE_PRESETS.find((p) => p.id === id)
}

/** @param {LocalImagePreset} preset */
export function presetTotalBytes(preset) {
  return Object.values(preset.files).reduce((sum, n) => sum + n, 0)
}

/**
 * 运行时校验 LoRA 路径（安全规则 + `.safetensors` 后缀 + 禁止符号链接 + 实际为常规文件且存在）。
 * @param {unknown} rawPaths
 * @param {{ statFn?: typeof lstatSync }} [opts]
 * @returns {{ ok: boolean, paths: string[], error?: string }}
 */
export function validateLoraPaths(rawPaths, { statFn = lstatSync } = {}) {
  const items = splitLoraPathEntries(rawPaths)
  /** @type {string[]} */
  const paths = []
  const seen = new Set()
  for (const raw of items) {
    const clean = sanitizeLocalPath(raw)
    if (!clean) return { ok: false, paths: [], error: `LoRA 路径不合法（需绝对路径且不得含 .. 或控制字符）：${raw.slice(0, 80)}` }
    if (!/\.safetensors$/i.test(clean)) return { ok: false, paths: [], error: `LoRA 文件必须为 .safetensors 后缀：${clean.slice(0, 80)}` }
    const st = statFn(clean, { throwIfNoEntry: false })
    if (!st) return { ok: false, paths: [], error: `找不到 LoRA 文件：${clean.slice(0, 120)}` }
    if (typeof st.isSymbolicLink === 'function' && st.isSymbolicLink()) {
      return { ok: false, paths: [], error: `LoRA 不支持符号链接，请填写真实 .safetensors 文件路径：${clean.slice(0, 120)}` }
    }
    if (!st.isFile()) return { ok: false, paths: [], error: `找不到 LoRA 文件：${clean.slice(0, 120)}` }
    if (!seen.has(clean)) {
      seen.add(clean)
      paths.push(clean)
    }
    if (paths.length >= 8) break
  }
  return { ok: true, paths }
}

/**
 * 将自定义仓库 ID 转为安全目录名（仅含 `[A-Za-z0-9._-]`）。
 * @param {'huggingface' | 'modelscope'} source
 * @param {string} repo
 */
export function safeModelSlug(source, repo) {
  const safe = String(repo || '').trim().replace(/[^A-Za-z0-9._-]+/g, '--').replace(/^\.+/, 'm')
  return `custom-${source}-${safe}`.slice(0, 120)
}

/**
 * 解析当前生效的本地生图模型选择，并处理老用户 Qwen Image 2.1 平滑兼容。
 * @param {Record<string, unknown> | undefined} imageGenCfg
 * @param {{ hasLegacyQwen?: boolean, hasPresetWeights?: (id: string) => boolean }} [probes]
 */
export function resolveLocalModel(imageGenCfg, { hasLegacyQwen = false, hasPresetWeights } = {}) {
  const cfg = imageGenCfg && typeof imageGenCfg === 'object' ? imageGenCfg : {}
  const rawPreset = typeof cfg.localModelPreset === 'string' ? cfg.localModelPreset.trim() : ''
  const isImplicit = !rawPreset || Boolean(/** @type {Record<symbol, unknown>} */ (cfg)[LOCAL_PRESET_IMPLICIT])
  const requestedPreset = LOCAL_MODEL_PRESET_IDS.includes(/** @type {typeof LOCAL_MODEL_PRESET_IDS[number]} */ (rawPreset))
    ? /** @type {typeof LOCAL_MODEL_PRESET_IDS[number]} */ (rawPreset)
    : DEFAULT_LOCAL_PRESET
  const rawSource = typeof cfg.downloadSource === 'string' ? cfg.downloadSource.trim() : ''
  const downloadSource = DOWNLOAD_SOURCES.includes(/** @type {typeof DOWNLOAD_SOURCES[number]} */ (rawSource))
    ? /** @type {typeof DOWNLOAD_SOURCES[number]} */ (rawSource)
    : 'auto'

  // 老用户平滑兼容：未显式指定预设、当前默认预设尚未下载、且本机已有完整 Qwen 2.1 权重 -> 继续使用 Qwen 2.1
  if (isImplicit && requestedPreset === DEFAULT_LOCAL_PRESET && hasLegacyQwen && !hasPresetWeights?.(DEFAULT_LOCAL_PRESET)) {
    const qwen = /** @type {LocalImagePreset} */ (getPresetById(LEGACY_QWEN_PRESET_ID))
    return {
      activePreset: qwen.id,
      preset: qwen,
      spec: BASE_MODEL_SPECS[qwen.baseModel],
      label: qwen.label,
      supportsEdit: qwen.supportsEdit,
      recommendedSteps: qwen.defaultSteps,
      downloadSource,
      legacyFallback: true,
      custom: null,
    }
  }

  if (requestedPreset === 'custom') {
    const rawCustomSource = typeof cfg.customSource === 'string' ? cfg.customSource.trim() : ''
    const customSource = CUSTOM_MODEL_SOURCES.includes(/** @type {typeof CUSTOM_MODEL_SOURCES[number]} */ (rawCustomSource))
      ? /** @type {typeof CUSTOM_MODEL_SOURCES[number]} */ (rawCustomSource)
      : 'huggingface'
    const rawBase = typeof cfg.customBaseModel === 'string' ? cfg.customBaseModel.trim() : ''
    const baseModel = CUSTOM_BASE_MODELS.includes(/** @type {typeof CUSTOM_BASE_MODELS[number]} */ (rawBase))
      ? /** @type {typeof CUSTOM_BASE_MODELS[number]} */ (rawBase)
      : 'z-image-turbo'
    const spec = BASE_MODEL_SPECS[baseModel]
    const rawCustomModel = typeof cfg.customModel === 'string' ? cfg.customModel.trim() : ''
    const customModel = customSource === 'local'
      ? sanitizeLocalPath(rawCustomModel)
      : (isValidRepoId(rawCustomModel) ? rawCustomModel : '')
    return {
      activePreset: /** @type {'custom'} */ ('custom'),
      preset: null,
      spec,
      label: customModel ? `自定义 · ${customModel}` : `自定义（${spec.label}）`,
      supportsEdit: spec.supportsEdit,
      recommendedSteps: spec.defaultSteps,
      downloadSource,
      legacyFallback: false,
      custom: {
        source: customSource,
        model: customModel,
        rawModel: rawCustomModel,
        baseModel,
      },
    }
  }

  const preset = /** @type {LocalImagePreset} */ (getPresetById(requestedPreset) || getPresetById(DEFAULT_LOCAL_PRESET))
  return {
    activePreset: preset.id,
    preset,
    spec: BASE_MODEL_SPECS[preset.baseModel],
    label: preset.label,
    supportsEdit: preset.supportsEdit,
    recommendedSteps: preset.defaultSteps,
    downloadSource,
    legacyFallback: false,
    custom: null,
  }
}

/**
 * 构建权重下载计划（后端选择 + 环境变量 + 魔搭缺仓安全回退）。
 * @param {{
 *   downloadSource: typeof DOWNLOAD_SOURCES[number],
 *   cn: boolean,
 *   preset?: LocalImagePreset | null,
 *   custom?: { source: typeof CUSTOM_MODEL_SOURCES[number], model: string } | null,
 *   baseHfEnv: Record<string, string>,
 * }} opts
 */
export function buildDownloadPlan({ downloadSource, cn, preset, custom, baseHfEnv }) {
  /** @type {Record<string, string>} */
  const hfCommon = {
    ...baseHfEnv,
    HF_HUB_DISABLE_TELEMETRY: '1',
    HF_HUB_OFFLINE: '0',
    HF_HUB_ETAG_TIMEOUT: '60',
    HF_HUB_DOWNLOAD_TIMEOUT: '600',
    HF_HUB_DISABLE_XET: '1',
    HF_HUB_ENABLE_HF_TRANSFER: '0',
  }

  // 自定义模型按 customSource 路由
  if (custom) {
    if (custom.source === 'local') {
      return { backend: /** @type {'local'} */ ('local'), repo: custom.model, revision: '', env: hfCommon, fallbackFromModelScope: false, note: '' }
    }
    if (custom.source === 'modelscope') {
      return {
        backend: /** @type {'modelscope'} */ ('modelscope'),
        repo: custom.model,
        revision: '',
        env: { ...baseHfEnv, HF_HUB_DISABLE_TELEMETRY: '1', MODELSCOPE_LOG_LEVEL: '30' },
        fallbackFromModelScope: false,
        note: '',
      }
    }
    // custom.source === 'huggingface'
    const useMirror = downloadSource === 'hf-mirror' || downloadSource === 'modelscope' || (downloadSource === 'auto' && cn)
    /** @type {Record<string, string>} */
    const env = { ...hfCommon }
    if (downloadSource === 'huggingface') env.HF_ENDPOINT = HF_OFFICIAL_ENDPOINT
    else if (useMirror) env.HF_ENDPOINT = HF_MIRROR_ENDPOINT
    return {
      backend: /** @type {'huggingface'} */ ('huggingface'),
      repo: custom.model,
      revision: '',
      env,
      fallbackFromModelScope: downloadSource === 'modelscope',
      note: downloadSource === 'modelscope' ? '当前自定义模型源为 Hugging Face，改用 hf-mirror 镜像下载' : '',
    }
  }

  const target = /** @type {LocalImagePreset} */ (preset)
  if (downloadSource === 'modelscope') {
    if (target.modelscopeRepo && isValidRepoId(target.modelscopeRepo)) {
      return {
        backend: /** @type {'modelscope'} */ ('modelscope'),
        repo: target.modelscopeRepo,
        revision: '',
        env: { ...baseHfEnv, HF_HUB_DISABLE_TELEMETRY: '1', MODELSCOPE_LOG_LEVEL: '30' },
        fallbackFromModelScope: false,
        note: '',
      }
    }
    return {
      backend: /** @type {'huggingface'} */ ('huggingface'),
      repo: target.hfRepo,
      revision: target.revision,
      env: { ...hfCommon, HF_ENDPOINT: HF_MIRROR_ENDPOINT },
      fallbackFromModelScope: true,
      note: `${target.label} 暂无已核实的魔搭社区仓库，已自动回退至 hf-mirror 镜像下载`,
    }
  }

  /** @type {Record<string, string>} */
  const env = { ...hfCommon }
  if (downloadSource === 'hf-mirror' || (downloadSource === 'auto' && cn)) {
    env.HF_ENDPOINT = HF_MIRROR_ENDPOINT
  } else if (downloadSource === 'huggingface') {
    env.HF_ENDPOINT = HF_OFFICIAL_ENDPOINT
  }
  return {
    backend: /** @type {'huggingface'} */ ('huggingface'),
    repo: target.hfRepo,
    revision: target.revision,
    env,
    fallbackFromModelScope: false,
    note: '',
  }
}

/**
 * 构建 `python -c ...` 的 MFLUX 推理参数数组（零 shell 拼接，强制带 truststore 前导）。
 * @param {{
 *   spec: BaseModelSpec,
 *   modelArg: string,
 *   prompt: string,
 *   width: number,
 *   height: number,
 *   steps?: number,
 *   seed: number,
 *   output: string,
 *   referencePath?: string,
 *   redraw?: boolean,
 *   loraPaths?: string[],
 *   loraScale?: number,
 * }} opts
 */
export function buildMfluxGenerateArgs({
  spec, modelArg, prompt, width, height, steps, seed, output,
  referencePath = '', redraw = false, loraPaths = [], loraScale = 1,
}) {
  const numericSteps = Number(steps)
  const usedSteps = Number.isFinite(numericSteps) && numericSteps > 0
    ? Math.max(4, Math.min(50, Math.round(numericSteps)))
    : spec.defaultSteps
  const code = `${TRUSTSTORE_PREAMBLE}${spec.entry}`
  const args = [
    '-c', code,
    '--model', modelArg,
    '--base-model', spec.mfluxBaseModel,
    `--prompt=${prompt}`,
    '--width', String(width),
    '--height', String(height),
    '--steps', String(usedSteps),
    '--seed', String(seed),
    '--low-ram',
    '--mlx-cache-limit-gb', '4',
    '--output', output,
  ]
  const validLoras = loraPaths.filter(Boolean)
  if (validLoras.length) {
    const clampedScale = Number.isFinite(Number(loraScale)) ? Math.max(0, Math.min(2, Number(loraScale))) : 1
    args.push('--lora-paths', ...validLoras)
    args.push('--lora-scales', ...validLoras.map(() => String(clampedScale)))
  }
  let degradedEdit = false
  if (referencePath) {
    if (spec.supportsEdit) {
      args.push('--image-paths', referencePath)
      if (redraw) args.push('--output-resolution', '512')
    } else {
      degradedEdit = true
    }
  }
  return { args, usedSteps, degradedEdit }
}

const NETWORK_SSL_RE = /SSL|UNEXPECTED_EOF|EOF_WHILE_READING|ConnectError|ReadTimeout|ConnectTimeout|ConnectionReset|TLSV1|CERTIFICATE_VERIFY_FAILED|timed out|超时|ECONNRESET|ETIMEDOUT/i

/**
 * 格式化本地生图部署错误：保留精简原始报错，并在 SSL/EOF/网络超时时附中文排查建议。
 * @param {unknown} error
 */
export function formatLocalImageError(error) {
  const raw = (error instanceof Error ? error.message : String(error || '')).trim().slice(0, 320) || '未知错误'
  if (NETWORK_SSL_RE.test(raw)) {
    return `${raw}（网络或 SSL 连接异常：可在「本地生图 → 下载源」切换为「hf-mirror」或「魔搭社区（ModelScope）」后重试，并检查代理设置）`
  }
  return raw
}

/** 面向前端状态接口的预设摘要（隐藏大体积内部文件表）。 @param {(id: string) => boolean} isInstalled */
export function publicPresetList(isInstalled) {
  return LOCAL_IMAGE_PRESETS.map((p) => ({
    id: p.id,
    label: p.label,
    memoryHint: p.memoryHint,
    sizeGiB: p.sizeGiB,
    defaultSteps: p.defaultSteps,
    supportsEdit: p.supportsEdit,
    baseModel: p.baseModel,
    hfRepo: p.hfRepo,
    revision: p.revision,
    modelscopeRepo: p.modelscopeRepo,
    licenseUrl: p.licenseUrl,
    installed: Boolean(isInstalled(p.id)),
  }))
}

/** 面向前端状态接口的自定义架构族列表。 */
export function publicBaseModelList() {
  return CUSTOM_BASE_MODELS.map((id) => {
    const s = BASE_MODEL_SPECS[id]
    return { id: s.id, label: s.label, defaultSteps: s.defaultSteps, supportsEdit: s.supportsEdit }
  })
}
