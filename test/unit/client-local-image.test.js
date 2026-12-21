import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { LOCAL_IMAGE_PRESETS, CUSTOM_BASE_MODELS } from '../../src/features/local-image-presets.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')

async function loadLocalImageHelper() {
  const res = await build({
    entryPoints: [join(ROOT, 'client/src/lib/localImage.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
  })
  const code = res.outputFiles[0].text
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`)
}

test('前端静态兜底预设与后端 M3-C1 预设及架构清单严格一致', async () => {
  const mod = await loadLocalImageHelper()
  assert.deepEqual(
    mod.FALLBACK_LOCAL_PRESETS.map((p) => p.id),
    LOCAL_IMAGE_PRESETS.map((p) => p.id),
  )
  assert.deepEqual(
    mod.FALLBACK_BASE_MODELS.map((m) => m.id),
    [...CUSTOM_BASE_MODELS],
  )
  assert.deepEqual(
    mod.DOWNLOAD_SOURCE_OPTIONS.map((o) => o.value),
    ['auto', 'hf-mirror', 'modelscope', 'huggingface'],
  )
  assert.deepEqual(
    mod.CUSTOM_SOURCE_OPTIONS.map((o) => o.value),
    ['modelscope', 'huggingface', 'local'],
  )
})

test('预设选项文案清晰标注内存/体积/步数/改画/已下载状态', async () => {
  const mod = await loadLocalImageHelper()
  const opts = mod.buildPresetOptions(mod.FALLBACK_LOCAL_PRESETS.map((p) => ({
    ...p,
    installed: p.id === 'qwen-image-2.1-4bit',
  })))
  assert.equal(opts.length, 4)
  assert.match(opts[0].label, /Z-Image-Turbo.*5\.5 GiB.*8 步/)
  assert.match(opts[1].label, /FLUX\.2-klein.*4\.3 GiB.*4 步/)
  assert.match(opts[2].label, /Qwen Image 2\.1.*支持改画.*9\.9 GiB.*20 步/)
  assert.match(opts[2].desc, /已下载/)
  assert.equal(opts[3].value, 'custom')
  assert.match(opts[3].label, /自定义模型/)
})

test('resolveSelectedLocalView 正确处理默认预设、老用户 Qwen 兼容、未保存改动与自定义模型', async () => {
  const mod = await loadLocalImageHelper()
  const statusBase = {
    supported: true,
    ready: true,
    python: '/tmp/py',
    activePreset: 'qwen-image-2.1-4bit',
    activeBaseModel: 'qwen-image-2.1',
    supportsEdit: true,
    recommendedSteps: 20,
    legacyFallback: true,
    remainingBytes: 0,
    presets: mod.FALLBACK_LOCAL_PRESETS.map((p) => ({ ...p, installed: p.id === 'qwen-image-2.1-4bit' })),
    baseModels: mod.FALLBACK_BASE_MODELS,
    loraCount: 0,
    loraValid: true,
  }

  // 1) 老用户未改动草稿 -> 显示兼容中的 Qwen 2.1，支持改画，推荐 20 步，无未保存改动
  const savedOld = { provider: 'local', localModelPreset: 'z-image-turbo-4bit', downloadSource: 'auto', localSteps: 0, loraPaths: [], loraScale: 1 }
  const vLegacy = mod.resolveSelectedLocalView(savedOld, savedOld, statusBase)
  assert.equal(vLegacy.effectivePreset, 'qwen-image-2.1-4bit')
  assert.equal(vLegacy.showLegacyNotice, true)
  assert.equal(vLegacy.supportsEdit, true)
  assert.equal(vLegacy.recommendedSteps, 20)
  assert.equal(vLegacy.hasUnsavedLocalChanges, false)
  assert.equal(vLegacy.selectedReady, true)

  // 2) 老用户在下拉中显式切到 z-image-turbo-4bit（尚未保存）-> 立即切换到新模型视图并标记有未保存改动
  const draftSwitched = { ...savedOld, localModelPreset: 'z-image-turbo-4bit', downloadSource: 'modelscope' }
  const vSwitched = mod.resolveSelectedLocalView(draftSwitched, savedOld, statusBase, { presetTouched: true })
  assert.equal(vSwitched.effectivePreset, 'z-image-turbo-4bit')
  assert.equal(vSwitched.showLegacyNotice, false)
  assert.equal(vSwitched.supportsEdit, false)
  assert.equal(vSwitched.recommendedSteps, 8)
  assert.equal(vSwitched.hasUnsavedLocalChanges, true)
  assert.equal(vSwitched.selectedReady, false)
  assert.match(vSwitched.downloadLabel, /5\.5 GiB/)

  // 2b) 老用户未切预设、只改下载源 -> 仍保持兼容提示，同时识别未保存改动；保存载荷省略 localModelPreset 以保留隐式兼容
  const vOnlySource = mod.resolveSelectedLocalView({ ...savedOld, downloadSource: 'hf-mirror' }, savedOld, statusBase)
  assert.equal(vOnlySource.effectivePreset, 'qwen-image-2.1-4bit')
  assert.equal(vOnlySource.showLegacyNotice, true)
  assert.equal(vOnlySource.hasUnsavedLocalChanges, true)
  assert.equal('localModelPreset' in mod.buildLocalSavePayload(savedOld, vOnlySource), false)
  assert.equal(mod.buildLocalSavePayload(draftSwitched, vSwitched).localModelPreset, 'z-image-turbo-4bit')

  // 3) 修改 loraPaths / localSteps / 异常枚举值兜底
  assert.equal(
    mod.resolveSelectedLocalView({ ...savedOld, loraPaths: ['/a/anime.safetensors'] }, savedOld, statusBase).hasUnsavedLocalChanges,
    true,
  )
  assert.equal(
    mod.resolveSelectedLocalView({ ...savedOld, localSteps: 12 }, savedOld, statusBase).hasUnsavedLocalChanges,
    true,
  )
  const vCorrupt = mod.resolveSelectedLocalView(
    { ...savedOld, localModelPreset: 'corrupt-id', customBaseModel: 'corrupt-base' },
    savedOld,
    { ...statusBase, legacyFallback: false },
  )
  assert.equal(vCorrupt.effectivePreset, 'z-image-turbo-4bit')
  assert.equal(vCorrupt.selectedBaseModel.id, 'z-image-turbo')

  // 4) 自定义模型：架构为 qwen-image-2.1 时 supportsEdit=true，为 flux1-schnell 时 supportsEdit=false、推荐 4 步
  const vCustomQwen = mod.resolveSelectedLocalView(
    { ...savedOld, localModelPreset: 'custom', customSource: 'modelscope', customModel: 'Org/MyQwen', customBaseModel: 'qwen-image-2.1' },
    savedOld,
    statusBase,
  )
  assert.equal(vCustomQwen.effectivePreset, 'custom')
  assert.equal(vCustomQwen.supportsEdit, true)
  assert.equal(vCustomQwen.recommendedSteps, 20)

  const vCustomSchnell = mod.resolveSelectedLocalView(
    { ...savedOld, localModelPreset: 'custom', customSource: 'local', customModel: '/Users/me/model', customBaseModel: 'flux1-schnell' },
    savedOld,
    statusBase,
  )
  assert.equal(vCustomSchnell.supportsEdit, false)
  assert.equal(vCustomSchnell.recommendedSteps, 4)

  // 5) LoRA 文本拆解与占位提示
  assert.deepEqual(mod.parseLoraPathsInput('/a/one.safetensors, /b/two.safetensors\n/c/three.safetensors，/a/one.safetensors'), [
    '/a/one.safetensors',
    '/b/two.safetensors',
    '/c/three.safetensors',
  ])
  assert.match(mod.customModelPlaceholder('modelscope'), /OsaurusAI\/Z-Image-Turbo-mflux-4bit/)
  assert.match(mod.customModelPlaceholder('huggingface'), /filipstrand\/Z-Image-Turbo-mflux-4bit/)
  assert.match(mod.customModelPlaceholder('local'), /\/Users\//)
})

test('ImageGen.tsx 与 client/src/lib/localImage.ts 满足严格类型零 any、部署前自动保存与改画提示契约', () => {
  const imageGenSrc = readFileSync(join(ROOT, 'client/src/pages/ImageGen.tsx'), 'utf8')
  const helperSrc = readFileSync(join(ROOT, 'client/src/lib/localImage.ts'), 'utf8')
  for (const [name, src] of [['ImageGen.tsx', imageGenSrc], ['localImage.ts', helperSrc]]) {
    assert.doesNotMatch(src, /@ts-/, `${name} 不允许 @ts-* 抑制`)
    assert.doesNotMatch(src, /\bas\s+any\b|:\s*any\b/, `${name} 不允许 any`)
  }
  assert.match(imageGenSrc, /\/image\/local\/install/, '调用真实后端安装路由 /image/local/install')
  assert.match(imageGenSrc, /\/image\/local\/test/, '调用真实后端试画路由 /image/local/test')
  assert.match(imageGenSrc, /\/image\/local\/status/, '同步查询本地生图状态')
  assert.match(imageGenSrc, /当前本地模型仅支持文生图/, '非改画模型开启参考图时给出温和非阻断提示')
  assert.match(imageGenSrc, /已自动兼容你本机之前下载的 Qwen Image 2\.1 权重/, '展示老用户兼容提示')
  assert.match(imageGenSrc, /validateLoraPaths/, 'LoRA 路径需做前端实时校验')
  assert.match(imageGenSrc, /validateCustomModel/, '自定义模型部署前需做格式预校验')
  assert.match(imageGenSrc, /if\s*\(!latest\)/, '试画前若状态读取失败（latest === null）不得跳过就绪拦截')
})

test('M3-C2 边界回归：LoRA 路径实时校验、loraScale 留空不跳 0、customModel 预校验', async () => {
  const mod = await loadLocalImageHelper()

  // 1) LoRA 路径校验：合法绝对 .safetensors 通过；相对路径 / 路径穿越 / 控制字符 / 非 safetensors 拦截
  const checked = mod.validateLoraPaths([
    '/Users/me/loras/anime.safetensors',
    'relative/anime.safetensors',
    '/Users/me/../etc/passwd.safetensors',
    '/Users/me/loras/bad.ckpt',
    '/Users/me/loras/ctrl\u0000.safetensors',
    '-flag.safetensors',
  ])
  assert.deepEqual(checked.valid, ['/Users/me/loras/anime.safetensors'])
  assert.equal(checked.invalid.length, 5)
  assert.equal(mod.isValidLoraPath('/Users/me/loras/style.SAFETENSORS'), true)
  assert.equal(mod.isValidLoraPath('~/loras/style.safetensors'), false)

  // 2) loraScale 输入解析：留空返回 null（不误写 0），合法数值夹紧到 [0, 2]
  assert.equal(mod.parseLoraScaleInput(''), null)
  assert.equal(mod.parseLoraScaleInput('   '), null)
  assert.equal(mod.parseLoraScaleInput('abc'), null)
  assert.equal(mod.parseLoraScaleInput('0'), 0)
  assert.equal(mod.parseLoraScaleInput('1.25'), 1.25)
  assert.equal(mod.parseLoraScaleInput('-0.5'), 0)
  assert.equal(mod.parseLoraScaleInput('3.8'), 2)

  // 3) customModel 按来源预校验：HF/魔搭要求 owner/repo 且不能以 - 开头；本机目录要求绝对路径且无 ..
  assert.equal(mod.validateCustomModel('huggingface', 'filipstrand/Z-Image-Turbo-mflux-4bit'), '')
  assert.equal(mod.validateCustomModel('modelscope', 'OsaurusAI/Z-Image-Turbo-mflux-4bit'), '')
  assert.notEqual(mod.validateCustomModel('huggingface', ''), '')
  assert.notEqual(mod.validateCustomModel('huggingface', '-evil/repo'), '')
  assert.notEqual(mod.validateCustomModel('modelscope', 'owner/-repo'), '')
  assert.notEqual(mod.validateCustomModel('huggingface', 'only-one-segment'), '')
  assert.notEqual(mod.validateCustomModel('modelscope', 'a/b/c'), '')

  assert.equal(mod.validateCustomModel('local', '/Users/me/models/my-mflux'), '')
  assert.notEqual(mod.validateCustomModel('local', 'relative/dir'), '')
  assert.notEqual(mod.validateCustomModel('local', '/Users/me/../escape'), '')
  assert.notEqual(mod.validateCustomModel('local', '/Users/me/bad\npath'), '')
})
