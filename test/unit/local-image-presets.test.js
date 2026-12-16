import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mergeFromPanel, normalize } from '../../src/core/config.js'
import {
  BASE_MODEL_SPECS,
  CUSTOM_BASE_MODELS,
  DEFAULT_LOCAL_PRESET,
  LOCAL_IMAGE_PRESETS,
  buildDownloadPlan,
  buildMfluxGenerateArgs,
  formatLocalImageError,
  isValidRepoId,
  resolveLocalModel,
  safeModelSlug,
  sanitizeLocalPath,
  sanitizeLoraPaths,
  validateLoraPaths,
} from '../../src/features/local-image-presets.js'

test('内置模型预设表包含 3 个已核实预设及完整元信息', () => {
  assert.equal(DEFAULT_LOCAL_PRESET, 'z-image-turbo-4bit')
  const ids = LOCAL_IMAGE_PRESETS.map((p) => p.id)
  assert.deepEqual(ids, ['z-image-turbo-4bit', 'flux2-klein-4bit', 'qwen-image-2.1-4bit'])
  for (const preset of LOCAL_IMAGE_PRESETS) {
    assert.ok(preset.label)
    assert.ok(preset.memoryHint)
    assert.ok(preset.sizeGiB > 0)
    assert.ok(preset.defaultSteps >= 4)
    assert.equal(typeof preset.supportsEdit, 'boolean')
    assert.ok(CUSTOM_BASE_MODELS.includes(preset.baseModel))
    assert.equal(isValidRepoId(preset.hfRepo), true)
    assert.ok(preset.revision.length >= 16)
    if (preset.modelscopeRepo) assert.equal(isValidRepoId(preset.modelscopeRepo), true)
  }
  const qwen = LOCAL_IMAGE_PRESETS.find((p) => p.id === 'qwen-image-2.1-4bit')
  const zImg = LOCAL_IMAGE_PRESETS.find((p) => p.id === 'z-image-turbo-4bit')
  const klein = LOCAL_IMAGE_PRESETS.find((p) => p.id === 'flux2-klein-4bit')
  assert.equal(zImg?.defaultSteps, 8)
  assert.equal(zImg?.supportsEdit, false)
  assert.equal(klein?.defaultSteps, 4)
  assert.equal(klein?.supportsEdit, false)
  assert.equal(qwen?.defaultSteps, 20)
  assert.equal(qwen?.supportsEdit, true)
})

test('配置规范化支持新字段默认值、枚举白名单、LoRA 路径与步数自动/夹紧', () => {
  const def = normalize({}).imageGen
  assert.equal(def.localModelPreset, 'z-image-turbo-4bit')
  assert.equal(def.downloadSource, 'auto')
  assert.equal(def.customSource, 'huggingface')
  assert.equal(def.customModel, '')
  assert.equal(def.customBaseModel, 'z-image-turbo')
  assert.deepEqual(def.loraPaths, [])
  assert.equal(def.loraScale, 1)
  assert.equal(def.localSteps, 0)

  const dirty = normalize({
    imageGen: {
      provider: 'local',
      localModelPreset: 'nonexistent',
      downloadSource: 'invalid-source',
      customSource: 's3',
      customModel: '  bad repo with spaces  ',
      customBaseModel: 'sdxl-unknown',
      loraPaths: '/models/anime.safetensors, ../evil.safetensors, /models/bad.bin, /models/style.safetensors, /models/a\x00b.safetensors',
      loraScale: 9.5,
      localSteps: 1000,
    },
  }).imageGen

  assert.equal(dirty.localModelPreset, 'z-image-turbo-4bit')
  assert.equal(dirty.downloadSource, 'auto')
  assert.equal(dirty.customSource, 'huggingface')
  assert.equal(dirty.customModel, '')
  assert.equal(dirty.customBaseModel, 'z-image-turbo')
  assert.deepEqual(dirty.loraPaths, ['/models/anime.safetensors', '/models/style.safetensors'])
  assert.equal(dirty.loraScale, 2)
  assert.equal(dirty.localSteps, 50)

  const customValid = normalize({
    imageGen: {
      provider: 'local',
      localModelPreset: 'custom',
      downloadSource: 'modelscope',
      customSource: 'modelscope',
      customModel: 'MyOrg/My-Anime-4bit',
      customBaseModel: 'flux1-schnell',
      loraPaths: ['/Users/test/lora/a.safetensors'],
      loraScale: -1,
      localSteps: 2,
    },
  }).imageGen
  assert.equal(customValid.localModelPreset, 'custom')
  assert.equal(customValid.downloadSource, 'modelscope')
  assert.equal(customValid.customSource, 'modelscope')
  assert.equal(customValid.customModel, 'MyOrg/My-Anime-4bit')
  assert.equal(customValid.customBaseModel, 'flux1-schnell')
  assert.equal(customValid.loraScale, 0)
  assert.equal(customValid.localSteps, 4)
})

test('安全校验：HF/魔搭仓库 ID、本地路径、LoRA 后缀与文件存在性', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-lora-val-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const goodLora = join(dir, 'anime.safetensors')
  const wrongExt = join(dir, 'anime.ckpt')
  const fakeDir = join(dir, 'dir.safetensors')
  writeFileSync(goodLora, 'dummy')
  writeFileSync(wrongExt, 'dummy')
  mkdirSync(fakeDir)

  assert.equal(isValidRepoId('filipstrand/Z-Image-Turbo-mflux-4bit'), true)
  assert.equal(isValidRepoId('org_1/repo.v2-4bit'), true)
  assert.equal(isValidRepoId('../escape/repo'), false)
  assert.equal(isValidRepoId('org/..'), false)
  assert.equal(isValidRepoId('org/repo;rm -rf /'), false)
  assert.equal(isValidRepoId('only-one-part'), false)
  assert.equal(isValidRepoId('a/b/c'), false)
  assert.equal(isValidRepoId('--flag/repo'), false)
  assert.equal(isValidRepoId('org/-repo'), false)

  const linkLora = join(dir, 'link.safetensors')
  symlinkSync(wrongExt, linkLora)
  assert.equal(validateLoraPaths([linkLora]).ok, false, '拒绝符号链接绕过 .safetensors 校验')

  assert.equal(sanitizeLocalPath('/Users/test/models/z-image'), '/Users/test/models/z-image')
  assert.equal(sanitizeLocalPath('/Users/test/../etc/passwd'), '')
  assert.equal(sanitizeLocalPath('/Users/test/\x00bad'), '')
  assert.equal(sanitizeLocalPath('--inject-flag'), '')
  assert.equal(sanitizeLocalPath('relative/path'), '')

  assert.deepEqual(sanitizeLoraPaths([goodLora, wrongExt, '/a/../b.safetensors', goodLora]), [goodLora])

  const ok = validateLoraPaths([goodLora])
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.paths, [goodLora])

  assert.equal(validateLoraPaths([join(dir, 'missing.safetensors')]).ok, false)
  assert.equal(validateLoraPaths([wrongExt]).ok, false)
  assert.equal(validateLoraPaths([fakeDir]).ok, false)

  assert.equal(safeModelSlug('modelscope', 'OsaurusAI/Z-Image-Turbo-mflux-4bit'), 'custom-modelscope-OsaurusAI--Z-Image-Turbo-mflux-4bit')
})

test('老用户平滑兼容：未显式指定预设且本地已有 Qwen 2.1 权重时自动兼容就绪', () => {
  const oldCfg = normalize({ imageGen: { provider: 'local', localSteps: 20 } }).imageGen
  const resolvedOld = resolveLocalModel(oldCfg, { hasLegacyQwen: true, hasPresetWeights: () => false })
  assert.equal(resolvedOld.activePreset, 'qwen-image-2.1-4bit')
  assert.equal(resolvedOld.legacyFallback, true)
  assert.equal(resolvedOld.supportsEdit, true)

  // 老用户保存其他无关设置（未改动 localModelPreset）后仍保持 Qwen 2.1 平滑兼容
  const afterUnrelatedSave = mergeFromPanel(oldCfg ? { imageGen: oldCfg } : {}, { dryRun: false }).imageGen
  const resolvedAfterSave = resolveLocalModel(afterUnrelatedSave, { hasLegacyQwen: true, hasPresetWeights: () => false })
  assert.equal(resolvedAfterSave.activePreset, 'qwen-image-2.1-4bit')
  assert.equal(resolvedAfterSave.legacyFallback, true)

  // 若用户显式选了 z-image-turbo-4bit，则即使本地已有 Qwen 2.1，也尊重显式选择
  const explicitCfg = normalize({ imageGen: { provider: 'local', localModelPreset: 'z-image-turbo-4bit' } }).imageGen
  const resolvedExplicit = resolveLocalModel(explicitCfg, { hasLegacyQwen: true, hasPresetWeights: () => false })
  assert.equal(resolvedExplicit.activePreset, 'z-image-turbo-4bit')
  assert.equal(resolvedExplicit.legacyFallback, false)

  // 新用户无旧权重 -> 默认 z-image-turbo-4bit
  const freshCfg = normalize({}).imageGen
  const resolvedFresh = resolveLocalModel(freshCfg, { hasLegacyQwen: false, hasPresetWeights: () => false })
  assert.equal(resolvedFresh.activePreset, 'z-image-turbo-4bit')
  assert.equal(resolvedFresh.legacyFallback, false)
})

test('下载源计划与 4 种 downloadSource 环境变量拼装 + 缺魔搭仓库时回退 hf-mirror', () => {
  const preset = LOCAL_IMAGE_PRESETS[0]
  const base = { HF_HOME: '/tmp/hf', HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1' }

  const pAutoCn = buildDownloadPlan({ downloadSource: 'auto', cn: true, preset, baseHfEnv: base })
  assert.equal(pAutoCn.backend, 'huggingface')
  assert.equal(pAutoCn.env.HF_ENDPOINT, 'https://hf-mirror.com')
  assert.equal(pAutoCn.env.HF_HUB_DISABLE_TELEMETRY, '1')

  const pAutoDirect = buildDownloadPlan({ downloadSource: 'auto', cn: false, preset, baseHfEnv: base })
  assert.equal(pAutoDirect.backend, 'huggingface')
  assert.equal(pAutoDirect.env.HF_ENDPOINT, undefined)

  const pMirror = buildDownloadPlan({ downloadSource: 'hf-mirror', cn: false, preset, baseHfEnv: base })
  assert.equal(pMirror.backend, 'huggingface')
  assert.equal(pMirror.env.HF_ENDPOINT, 'https://hf-mirror.com')

  const pHf = buildDownloadPlan({ downloadSource: 'huggingface', cn: true, preset, baseHfEnv: base })
  assert.equal(pHf.backend, 'huggingface')
  assert.equal(pHf.env.HF_ENDPOINT, 'https://huggingface.co')

  const pMs = buildDownloadPlan({ downloadSource: 'modelscope', cn: false, preset, baseHfEnv: base })
  assert.equal(pMs.backend, 'modelscope')
  assert.equal(pMs.repo, preset.modelscopeRepo)

  // 无 modelscopeRepo 时明确回退 hf-mirror，绝不编造仓库 ID
  const noMsPreset = { ...preset, modelscopeRepo: '' }
  const pMsFallback = buildDownloadPlan({ downloadSource: 'modelscope', cn: false, preset: noMsPreset, baseHfEnv: base })
  assert.equal(pMsFallback.backend, 'huggingface')
  assert.equal(pMsFallback.fallbackFromModelScope, true)
  assert.equal(pMsFallback.env.HF_ENDPOINT, 'https://hf-mirror.com')
})

test('mflux CLI 参数构建：多架构 + truststore 注入 + LoRA + 参考图改画降级 + 步数联动', () => {
  // 1) Z-Image-Turbo（不支持改画，传入参考图时降级为纯文生图）
  const zSpec = BASE_MODEL_SPECS['z-image-turbo']
  const zBuilt = buildMfluxGenerateArgs({
    spec: zSpec,
    modelArg: '/tmp/models/z-image-turbo-4bit',
    prompt: '一只橘猫在窗台晒太阳',
    width: 1024,
    height: 1024,
    steps: 0, // 自动跟随默认步数 8
    seed: 42,
    output: '/tmp/out.png',
    referencePath: '/tmp/ref.png',
    redraw: true,
    loraPaths: ['/tmp/anime.safetensors'],
    loraScale: 0.8,
  })
  assert.equal(zBuilt.degradedEdit, true)
  assert.equal(zBuilt.usedSteps, 8)
  assert.equal(zBuilt.args[0], '-c')
  assert.match(zBuilt.args[1], /import truststore; truststore\.inject_into_ssl\(\)/)
  assert.match(zBuilt.args[1], /mflux\.models\.z_image\.cli\.z_image_turbo_generate/)
  assert.ok(zBuilt.args.includes('--base-model'))
  assert.equal(zBuilt.args[zBuilt.args.indexOf('--base-model') + 1], 'z-image-turbo')
  assert.equal(zBuilt.args[zBuilt.args.indexOf('--steps') + 1], '8')
  assert.ok(!zBuilt.args.includes('--image-paths'))
  assert.ok(!zBuilt.args.includes('--output-resolution'))
  assert.equal(zBuilt.args[zBuilt.args.indexOf('--lora-paths') + 1], '/tmp/anime.safetensors')
  assert.equal(zBuilt.args[zBuilt.args.indexOf('--lora-scales') + 1], '0.8')

  // 2) Qwen Image 2.1（支持改画）
  const qBuilt = buildMfluxGenerateArgs({
    spec: BASE_MODEL_SPECS['qwen-image-2.1'],
    modelArg: '/tmp/models/qwen-image-2.1',
    prompt: '给猫戴上草帽',
    width: 512,
    height: 512,
    steps: 16,
    seed: 7,
    output: '/tmp/out2.png',
    referencePath: '/tmp/ref.png',
    redraw: true,
    loraPaths: ['/tmp/a.safetensors', '/tmp/b.safetensors'],
    loraScale: 1.2,
  })
  assert.equal(qBuilt.degradedEdit, false)
  assert.equal(qBuilt.usedSteps, 16)
  assert.equal(qBuilt.args[qBuilt.args.indexOf('--image-paths') + 1], '/tmp/ref.png')
  assert.equal(qBuilt.args[qBuilt.args.indexOf('--output-resolution') + 1], '512')
  const scaleIdx = qBuilt.args.indexOf('--lora-scales')
  assert.deepEqual(qBuilt.args.slice(scaleIdx + 1, scaleIdx + 3), ['1.2', '1.2'])

  // 3) FLUX.1-schnell custom baseModel 映射到 mflux 真实别名 schnell
  const fBuilt = buildMfluxGenerateArgs({
    spec: BASE_MODEL_SPECS['flux1-schnell'],
    modelArg: '/tmp/models/custom-schnell',
    prompt: 'cyberpunk street',
    width: 1024,
    height: 1024,
    steps: 0,
    seed: 9,
    output: '/tmp/out3.png',
  })
  assert.equal(fBuilt.usedSteps, 4)
  assert.equal(fBuilt.args[fBuilt.args.indexOf('--base-model') + 1], 'schnell')
  assert.match(fBuilt.args[1], /mflux\.models\.flux\.cli\.flux_generate/)

  // 4) SSL EOF 报错友好提示
  const errText = formatLocalImageError('httpx.ConnectError: [SSL: UNEXPECTED_EOF_WHILE_READING] EOF occurred in violation of protocol')
  assert.match(errText, /UNEXPECTED_EOF_WHILE_READING/)
  assert.match(errText, /hf-mirror/)
  assert.match(errText, /魔搭社区/)
})
