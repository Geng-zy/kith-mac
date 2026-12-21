import type {
  ImageGenConfig,
  ImageLocalStatusResponse,
  LocalImageBaseModel,
  LocalImageBaseModelInfo,
  LocalImageCustomSource,
  LocalImageDownloadSource,
  LocalImagePresetId,
  LocalImagePresetInfo,
} from '../types'
import type { SelectOption } from '../components/Primitives'

export const FALLBACK_LOCAL_PRESETS: readonly LocalImagePresetInfo[] = [
  {
    id: 'z-image-turbo-4bit',
    label: 'Z-Image-Turbo · 4 位（推荐）',
    memoryHint: '16GB 优选 · 中文与自然语言友好',
    sizeGiB: 5.5,
    defaultSteps: 8,
    supportsEdit: false,
    baseModel: 'z-image-turbo',
    hfRepo: 'filipstrand/Z-Image-Turbo-mflux-4bit',
    revision: 'b3a8f31115a11f2f9e2fa0bfbc8d78dcc3e6568b',
    modelscopeRepo: 'OsaurusAI/Z-Image-Turbo-mflux-4bit',
    licenseUrl: 'https://huggingface.co/filipstrand/Z-Image-Turbo-mflux-4bit',
    installed: false,
  },
  {
    id: 'flux2-klein-4bit',
    label: 'FLUX.2-klein · 4 位（轻快）',
    memoryHint: '16GB 轻快备选 · 4 步极速出图',
    sizeGiB: 4.3,
    defaultSteps: 4,
    supportsEdit: false,
    baseModel: 'flux2-klein',
    hfRepo: 'mflux-community/flux2-klein-4b-mflux-q4',
    revision: '794cd159538149ad9830848508c31f0ea7088e58',
    modelscopeRepo: 'mlx-community/flux2-klein-4b-4bit',
    licenseUrl: 'https://huggingface.co/mflux-community/flux2-klein-4b-mflux-q4',
    installed: false,
  },
  {
    id: 'qwen-image-2.1-4bit',
    label: 'Qwen Image 2.1 · 4 位（支持改画）',
    memoryHint: '24GB+ 推荐 · 支持参考图编辑',
    sizeGiB: 9.9,
    defaultSteps: 20,
    supportsEdit: true,
    baseModel: 'qwen-image-2.1',
    hfRepo: 'OsaurusAI/Qwen-Image-2.1-mflux-4bit',
    revision: '235fd28de40d745382e9d7a33f008c7735ec21c2',
    modelscopeRepo: 'OsaurusAI/Qwen-Image-2.1-mflux-4bit',
    licenseUrl: 'https://huggingface.co/OsaurusAI/Qwen-Image-2.1-mflux-4bit/blob/235fd28de40d745382e9d7a33f008c7735ec21c2/LICENSE',
    installed: false,
  },
]

export const FALLBACK_BASE_MODELS: readonly LocalImageBaseModelInfo[] = [
  { id: 'z-image-turbo', label: 'Z-Image-Turbo', defaultSteps: 8, supportsEdit: false },
  { id: 'z-image', label: 'Z-Image Base', defaultSteps: 25, supportsEdit: false },
  { id: 'flux2-klein', label: 'FLUX.2-klein', defaultSteps: 4, supportsEdit: false },
  { id: 'flux1-schnell', label: 'FLUX.1-schnell', defaultSteps: 4, supportsEdit: false },
  { id: 'flux1-dev', label: 'FLUX.1-dev', defaultSteps: 20, supportsEdit: false },
  { id: 'qwen-image', label: 'Qwen-Image', defaultSteps: 20, supportsEdit: false },
  { id: 'qwen-image-2.1', label: 'Qwen-Image 2.1（支持改画）', defaultSteps: 20, supportsEdit: true },
]

export const DOWNLOAD_SOURCE_OPTIONS: SelectOption<LocalImageDownloadSource>[] = [
  { value: 'auto', label: '自动（国内优先镜像）', desc: '自动测速，国内网络优先走 hf-mirror 镜像' },
  { value: 'hf-mirror', label: 'hf-mirror 国内镜像', desc: 'Hugging Face 国内高速镜像，直连慢或 SSL 异常时推荐' },
  { value: 'modelscope', label: '魔搭社区 ModelScope', desc: '阿里魔搭国内直下，稳定不易断连' },
  { value: 'huggingface', label: 'Hugging Face 直连', desc: '官方源直连（需稳定国际网络或系统代理）' },
]

export const CUSTOM_SOURCE_OPTIONS: SelectOption<LocalImageCustomSource>[] = [
  { value: 'modelscope', label: '魔搭社区（ModelScope）', desc: '按仓库 ID 从魔搭下载并缓存到本地' },
  { value: 'huggingface', label: 'Hugging Face', desc: '按仓库 ID 从 HF 或镜像源下载' },
  { value: 'local', label: '本机目录', desc: '直接读取磁盘上已有的 MLX / MFLUX 权重目录' },
]

export function customModelPlaceholder(source: LocalImageCustomSource | string | undefined): string {
  if (source === 'modelscope') return '例如：OsaurusAI/Z-Image-Turbo-mflux-4bit'
  if (source === 'local') return '例如：/Users/yourname/models/my-mflux-model'
  return '例如：filipstrand/Z-Image-Turbo-mflux-4bit'
}

export function formatPresetLabel(preset: LocalImagePresetInfo): string {
  const size = `${preset.sizeGiB.toFixed(1)} GiB`
  const steps = `${preset.defaultSteps} 步`
  if (preset.id === 'z-image-turbo-4bit') return `Z-Image-Turbo · 4 位（16GB 推荐 · ${size} · ${steps}）`
  if (preset.id === 'flux2-klein-4bit') return `FLUX.2-klein · 4 位（16GB 轻快 · ${size} · ${steps}）`
  if (preset.id === 'qwen-image-2.1-4bit') return `Qwen Image 2.1 · 4 位（支持改画 · 建议 24GB+ · ${size} · ${steps}）`
  return `${preset.label}（${size} · ${steps}）`
}

export function buildPresetOptions(presets: readonly LocalImagePresetInfo[]): SelectOption<LocalImagePresetId>[] {
  const list = presets.length ? presets : FALLBACK_LOCAL_PRESETS
  const out: SelectOption<LocalImagePresetId>[] = list.map((p) => ({
    value: p.id,
    label: formatPresetLabel(p),
    desc: `${p.memoryHint}${p.installed ? ' · 已下载' : ''}`,
  }))
  out.push({
    value: 'custom',
    label: '自定义模型（魔搭 / Hugging Face / 本地目录）',
    desc: '自由填写仓库 ID 或本机 MFLUX 权重目录，适配动漫画风等社区微调模型',
  })
  return out
}

export function parseLoraPathsInput(raw: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const part of raw.split(/[\r\n,，]+/)) {
    const clean = part.trim()
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
    if (out.length >= 8) break
  }
  return out
}

const REPO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/
const PATH_TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/

function hasControlChars(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

export function isValidLocalPath(raw: string): boolean {
  const s = String(raw || '').trim()
  if (!s || s.length > 1024) return false
  if (hasControlChars(s) || PATH_TRAVERSAL_RE.test(s) || s.startsWith('-')) return false
  return s.startsWith('/')
}

export function isValidLoraPath(raw: string): boolean {
  const s = String(raw || '').trim()
  return isValidLocalPath(s) && /\.safetensors$/i.test(s)
}

export function validateLoraPaths(paths: readonly string[]): { valid: string[]; invalid: string[] } {
  const valid: string[] = []
  const invalid: string[] = []
  for (const raw of paths) {
    const clean = String(raw || '').trim()
    if (!clean) continue
    if (isValidLoraPath(clean)) valid.push(clean)
    else invalid.push(clean)
  }
  return { valid, invalid }
}

export function parseLoraScaleInput(raw: string): number | null {
  const s = String(raw ?? '').trim()
  if (!s) return null
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return Math.max(0, Math.min(2, n))
}

export function validateCustomModel(source: LocalImageCustomSource | string | undefined, raw: string | undefined): string {
  const s = String(raw || '').trim()
  if (!s) return '请先填写自定义模型的仓库 ID 或本机权重目录。'
  if (source === 'local') {
    return isValidLocalPath(s)
      ? ''
      : '本机权重目录需为绝对路径（以 / 开头），且不能包含 ..、控制字符或以 - 开头。'
  }
  if (s.length > 200 || !REPO_ID_RE.test(s)) {
    return '仓库 ID 需为 owner/repo 格式（以字母或数字开头，不能以 - 开头或包含非法字符）。'
  }
  const [owner, repo] = s.split('/')
  if (!owner || !repo || owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    return '仓库 ID 需为有效的 owner/repo 格式。'
  }
  return ''
}

const VALID_PRESET_IDS: readonly LocalImagePresetId[] = ['z-image-turbo-4bit', 'flux2-klein-4bit', 'qwen-image-2.1-4bit', 'custom']
const VALID_DOWNLOAD_SOURCES: readonly LocalImageDownloadSource[] = ['auto', 'hf-mirror', 'modelscope', 'huggingface']
const VALID_CUSTOM_SOURCES: readonly LocalImageCustomSource[] = ['huggingface', 'modelscope', 'local']
const VALID_BASE_MODELS: readonly LocalImageBaseModel[] = [
  'z-image-turbo', 'z-image', 'flux2-klein', 'flux1-schnell', 'flux1-dev', 'qwen-image', 'qwen-image-2.1',
]

function toPresetId(raw: unknown): LocalImagePresetId {
  const s = String(raw || '').trim()
  return VALID_PRESET_IDS.find((id) => id === s) ?? 'z-image-turbo-4bit'
}

function toDownloadSource(raw: unknown): LocalImageDownloadSource {
  const s = String(raw || '').trim()
  return VALID_DOWNLOAD_SOURCES.find((id) => id === s) ?? 'auto'
}

function toCustomSource(raw: unknown): LocalImageCustomSource {
  const s = String(raw || '').trim()
  return VALID_CUSTOM_SOURCES.find((id) => id === s) ?? 'huggingface'
}

function toBaseModelId(raw: unknown): LocalImageBaseModel {
  const s = String(raw || '').trim()
  return VALID_BASE_MODELS.find((id) => id === s) ?? 'z-image-turbo'
}

function normLocalFields(ig: Partial<ImageGenConfig> | undefined) {
  const loras = Array.isArray(ig?.loraPaths) ? ig.loraPaths.map((x) => String(x || '').trim()).filter(Boolean) : []
  const rawSteps = Number(ig?.localSteps)
  const rawScale = Number(ig?.loraScale)
  return {
    provider: String(ig?.provider || 'openai'),
    localModelPreset: toPresetId(ig?.localModelPreset),
    downloadSource: toDownloadSource(ig?.downloadSource),
    customSource: toCustomSource(ig?.customSource),
    customModel: String(ig?.customModel || '').trim(),
    customBaseModel: toBaseModelId(ig?.customBaseModel),
    loraPaths: loras,
    loraScale: Number.isFinite(rawScale) ? rawScale : 1,
    localSteps: Number.isFinite(rawSteps) && rawSteps > 0 ? Math.round(rawSteps) : 0,
  }
}

export function buildLocalSavePayload(draftIg: ImageGenConfig, view: Pick<SelectedLocalView, 'showLegacyNotice' | 'effectivePreset'>): Partial<ImageGenConfig> {
  const payload: Partial<ImageGenConfig> = { ...draftIg }
  if (view.showLegacyNotice) {
    delete payload.localModelPreset
  } else {
    payload.localModelPreset = view.effectivePreset
  }
  return payload
}

export interface SelectedLocalView {
  effectivePreset: LocalImagePresetId
  presets: readonly LocalImagePresetInfo[]
  baseModels: readonly LocalImageBaseModelInfo[]
  selectedPreset: LocalImagePresetInfo | null
  selectedBaseModel: LocalImageBaseModelInfo
  memoryHint: string
  licenseUrl: string
  supportsEdit: boolean
  recommendedSteps: number
  downloadLabel: string
  showLegacyNotice: boolean
  hasUnsavedLocalChanges: boolean
  selectedReady: boolean
  matchesServerModel: boolean
}

export function resolveSelectedLocalView(
  draftIg: Partial<ImageGenConfig> | undefined,
  savedIg: Partial<ImageGenConfig> | undefined,
  status: ImageLocalStatusResponse | null,
  opts: { presetTouched?: boolean } = {},
): SelectedLocalView {
  const presets = status?.presets?.length ? status.presets : FALLBACK_LOCAL_PRESETS
  const baseModels = status?.baseModels?.length ? status.baseModels : FALLBACK_BASE_MODELS
  const draftNorm = normLocalFields(draftIg)
  const savedNorm = savedIg ? normLocalFields(savedIg) : null

  const presetDiffFromSaved = Boolean(savedNorm && draftNorm.localModelPreset !== savedNorm.localModelPreset)
  const explicitPresetChange = Boolean(opts.presetTouched) || presetDiffFromSaved
  const showLegacyNotice = Boolean(status?.legacyFallback && !explicitPresetChange && status.activePreset)

  const effectivePreset: LocalImagePresetId = showLegacyNotice && status?.activePreset
    ? toPresetId(status.activePreset)
    : draftNorm.localModelPreset

  const selectedPreset = effectivePreset === 'custom'
    ? null
    : (presets.find((p) => p.id === effectivePreset) || presets[0] || FALLBACK_LOCAL_PRESETS[0]!)

  const baseId: LocalImageBaseModel = selectedPreset
    ? toBaseModelId(selectedPreset.baseModel)
    : draftNorm.customBaseModel
  const selectedBaseModel = baseModels.find((m) => m.id === baseId) || FALLBACK_BASE_MODELS[0]!

  const matchesServerModel = Boolean(status)
    && effectivePreset === status?.activePreset
    && (effectivePreset !== 'custom' || (
      !savedNorm
      || (draftNorm.customSource === savedNorm.customSource
        && draftNorm.customModel === savedNorm.customModel
        && draftNorm.customBaseModel === savedNorm.customBaseModel)
    ))

  const supportsEdit = selectedPreset ? selectedPreset.supportsEdit : selectedBaseModel.supportsEdit
  const recommendedSteps = matchesServerModel && status?.recommendedSteps
    ? status.recommendedSteps
    : (selectedPreset ? selectedPreset.defaultSteps : selectedBaseModel.defaultSteps)

  const memoryHint = selectedPreset
    ? selectedPreset.memoryHint
    : `${selectedBaseModel.label} 架构 · 建议至少 16 GB 统一内存`
  const licenseUrl = selectedPreset?.licenseUrl || ''

  const hasUnsavedLocalChanges = !savedNorm
    || Boolean(opts.presetTouched)
    || JSON.stringify(draftNorm) !== JSON.stringify(savedNorm)

  let downloadLabel = ''
  if (matchesServerModel && status) {
    if (status.remainingBytes && status.remainingBytes > 0) {
      downloadLabel = `约 ${(status.remainingBytes / 1024 ** 3).toFixed(1)} GiB 权重`
    }
  } else if (selectedPreset && !selectedPreset.installed) {
    downloadLabel = `约 ${selectedPreset.sizeGiB.toFixed(1)} GiB 权重`
  }

  const selectedReady = Boolean(status?.supported)
    && (matchesServerModel
      ? Boolean(status?.ready)
      : Boolean(status?.python && selectedPreset?.installed))

  return {
    effectivePreset,
    presets,
    baseModels,
    selectedPreset,
    selectedBaseModel,
    memoryHint,
    licenseUrl,
    supportsEdit,
    recommendedSteps,
    downloadLabel,
    showLegacyNotice,
    hasUnsavedLocalChanges,
    selectedReady,
    matchesServerModel,
  }
}
