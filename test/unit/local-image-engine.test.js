import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createLocalImage } from '../../src/features/local-image.js'
import { createImageGen } from '../../src/features/imagegen.js'
import { QWEN_21_4BIT_FILES, Z_IMAGE_TURBO_4BIT_FILES } from '../../src/features/local-image-presets.js'
import { normalize } from '../../src/core/config.js'

const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])

function touch(path, data = '') {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
}

function populateFiles(dir, manifest, { exactSize = false, markComplete = false } = {}) {
  for (const [rel, size] of Object.entries(manifest)) {
    touch(join(dir, rel), exactSize ? Buffer.alloc(size) : 'ok')
  }
  if (markComplete) touch(join(dir, '.kith-model.json'), JSON.stringify({ source: 'test', completedAt: 1 }))
}

test('install 注入 truststore 依赖并在 4 种 downloadSource 下拼装正确下载环境', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-local-img-src-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))

  for (const scenario of [
    { name: 'auto-cn', downloadSource: 'auto', cn: true, expectBackend: 'hf', expectEndpoint: 'https://hf-mirror.com' },
    { name: 'auto-direct', downloadSource: 'auto', cn: false, expectBackend: 'hf', expectEndpoint: undefined },
    { name: 'hf-mirror', downloadSource: 'hf-mirror', cn: false, expectBackend: 'hf', expectEndpoint: 'https://hf-mirror.com' },
    { name: 'huggingface', downloadSource: 'huggingface', cn: true, expectBackend: 'hf', expectEndpoint: 'https://huggingface.co' },
    { name: 'modelscope', downloadSource: 'modelscope', cn: false, expectBackend: 'ms', expectEndpoint: undefined },
  ]) {
    const root = join(work, scenario.name)
    const calls = []
    let msInstalled = false
    const cfg = normalize({ imageGen: { provider: 'local', localModelPreset: 'z-image-turbo-4bit', downloadSource: scenario.downloadSource } })
    const backend = createLocalImage({
      root,
      legacy: join(work, 'legacy-' + scenario.name),
      supported: true,
      getConfig: () => cfg,
      cnCheck: async () => scenario.cn,
      uv: async () => 'test-uv',
      runImpl: async (cmd, args, opts) => {
        calls.push({ cmd, args, env: opts?.env })
        if (args[0] === 'venv') touch(join(root, 'env/bin/python'))
        if (args[0] === 'pip') {
          touch(join(root, 'env/bin/mflux-generate-z-image-turbo'))
          if (args.some((a) => /^modelscope==\d+\.\d+\.\d+$/.test(a))) msInstalled = true
        }
        if (args[0] === '-c' && args[1]?.includes('import modelscope') && !args[1]?.includes('snapshot_download')) {
          if (!msInstalled) throw new Error('No module named modelscope')
        }
        if (args[0] === '-c' && args[1]?.includes('snapshot_download')) {
          const targetDir = args[args.length - 1] === join(root, 'models/z-image-turbo-4bit')
            ? join(root, 'models/z-image-turbo-4bit')
            : args.find((a) => a.includes('models/z-image-turbo-4bit'))
          populateFiles(targetDir, Z_IMAGE_TURBO_4BIT_FILES)
        }
        return ''
      },
    })
    t.after(backend.dispose)

    const res = await backend.install()
    assert.equal(res.ok, true, `${scenario.name} should succeed: ${res.message}`)

    const pipCall = calls.find((c) => c.cmd === 'test-uv' && c.args[0] === 'pip' && c.args.some((a) => a.startsWith('mflux==')))
    assert.ok(pipCall, `${scenario.name} installs mflux`)
    assert.ok(pipCall.args.some((a) => a.startsWith('truststore==')), `${scenario.name} installs truststore`)

    const dlCall = calls.find((c) => c.args[0] === '-c' && c.args[1]?.includes('snapshot_download'))
    assert.ok(dlCall, `${scenario.name} invokes snapshot_download`)
    assert.match(dlCall.args[1], /import truststore; truststore\.inject_into_ssl\(\)/)
    assert.equal(dlCall.env?.HF_HUB_DISABLE_TELEMETRY, '1')

    if (scenario.expectBackend === 'hf') {
      assert.match(dlCall.args[1], /from huggingface_hub import snapshot_download/)
      assert.equal(dlCall.env?.HF_ENDPOINT, scenario.expectEndpoint)
    } else {
      assert.match(dlCall.args[1], /from modelscope\.hub\.snapshot_download import snapshot_download/)
      assert.ok(calls.some((c) => c.cmd === 'test-uv' && c.args.some((a) => /^modelscope==\d+\.\d+\.\d+$/.test(a))), 'modelscope 必须精确 == 锁定版本')
      assert.ok(dlCall.args.includes('OsaurusAI/Z-Image-Turbo-mflux-4bit'))
      // 再次 install 应复用已下载好的魔搭模型，不重复下载
      const before = calls.length
      const res2 = await backend.install()
      assert.equal(res2.ok, true)
      assert.equal(calls.slice(before).some((c) => c.args[1]?.includes('snapshot_download')), false)
    }
  }
})

test('SSL UNEXPECTED_EOF_WHILE_READING 错误附带中文下载源排查建议', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-local-img-ssl-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const root = join(work, 'root')
  const backend = createLocalImage({
    root,
    legacy: join(work, 'legacy'),
    supported: true,
    getConfig: () => normalize({ imageGen: { provider: 'local', localModelPreset: 'z-image-turbo-4bit', downloadSource: 'huggingface' } }),
    cnCheck: async () => false,
    uv: async () => 'test-uv',
    runImpl: async (_cmd, args) => {
      if (args[0] === 'venv') touch(join(root, 'env/bin/python'))
      if (args[0] === 'pip') touch(join(root, 'env/bin/mflux-generate-z-image-turbo'))
      if (args[1]?.includes('snapshot_download')) {
        throw new Error('httpx.ConnectError: [SSL: UNEXPECTED_EOF_WHILE_READING] EOF occurred in violation of protocol')
      }
      return ''
    },
  })
  t.after(backend.dispose)
  const res = await backend.install()
  assert.equal(res.ok, false)
  assert.match(res.message, /UNEXPECTED_EOF_WHILE_READING/)
  assert.match(res.message, /hf-mirror/)
  assert.match(res.message, /魔搭社区/)
})

test('老用户平滑兼容：未显式指定预设且本地已部署旧版 Qwen Image 2.1 时自动就绪', (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-local-img-legacy-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const root = join(work, 'root')
  const legacy = join(work, 'legacy')
  touch(join(legacy, 'venv/bin/python'))
  touch(join(legacy, 'venv/bin/mflux-generate-qwen-2.1-edit'))
  // 模拟旧版完整 Qwen 2.1 目录（利用 .kith-model.json 或 mock size — 这里用轻量 statMock 不占 10GB 磁盘！）
  const legacyModelDir = join(legacy, 'models/qwen-image-2.1')
  mkdirSync(legacyModelDir, { recursive: true })
  const sizeMap = new Map(Object.entries(QWEN_21_4BIT_FILES).map(([rel, size]) => [join(legacyModelDir, rel), size]))

  const oldCfg = normalize({ imageGen: { provider: 'local', localSteps: 20 } })
  const backend = createLocalImage({
    root,
    legacy,
    supported: true,
    getConfig: () => oldCfg,
    statImpl: (p, opts) => {
      const sz = sizeMap.get(String(p))
      if (sz !== undefined) return /** @type {any} */ ({ isFile: () => true, isDirectory: () => false, size: sz })
      if (String(p) === legacyModelDir) return /** @type {any} */ ({ isFile: () => false, isDirectory: () => true, size: 0 })
      if (opts?.throwIfNoEntry === false) return undefined
      throw new Error('ENOENT')
    },
  })
  t.after(backend.dispose)

  const st = backend.status()
  assert.equal(st.ready, true)
  assert.equal(st.reusedModel, true)
  assert.equal(st.reusedPython, true)
  assert.equal(st.activePreset, 'qwen-image-2.1-4bit')
  assert.equal(st.legacyFallback, true)
  assert.equal(st.supportsEdit, true)
  assert.equal(st.recommendedSteps, 20)
  assert.equal(st.presets.length, 3)
  assert.equal(st.presets.find((p) => p.id === 'qwen-image-2.1-4bit')?.installed, true)
})

test('generate：Z-Image-Turbo 参考图改画优雅降级 + 步数联动 + LoRA 透传与缺失拦截', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-local-img-gen-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const root = join(work, 'root')
  touch(join(root, 'env/bin/python'))
  touch(join(root, 'env/bin/mflux-generate-z-image-turbo'))
  // 仅有截断的非零文件但无完成标记时，不应误判为已就绪
  populateFiles(join(root, 'models/z-image-turbo-4bit'), Z_IMAGE_TURBO_4BIT_FILES)
  const preBackend = createLocalImage({
    root,
    legacy: join(work, 'legacy'),
    supported: true,
    getConfig: () => normalize({ imageGen: { provider: 'local', localModelPreset: 'z-image-turbo-4bit' } }),
    cnCheck: async () => false,
  })
  t.after(preBackend.dispose)
  assert.equal(preBackend.status().ready, false, '截断文件无 .kith-model.json 不应误判就绪')

  // 写入完成标记后就绪
  populateFiles(join(root, 'models/z-image-turbo-4bit'), Z_IMAGE_TURBO_4BIT_FILES, { markComplete: true })
  const goodLora = join(work, 'anime.safetensors')
  touch(goodLora, 'weights')

  const debugLogs = []
  const runCalls = []
  let currentCfg = normalize({
    imageGen: {
      provider: 'local',
      localModelPreset: 'z-image-turbo-4bit',
      localSteps: 0,
      loraPaths: [goodLora],
      loraScale: 0.75,
    },
  })

  const backend = createLocalImage({
    root,
    legacy: join(work, 'legacy'),
    supported: true,
    getConfig: () => currentCfg,
    log: { debug: (...a) => debugLogs.push(a.join(' ')), info() {}, warn() {} },
    runImpl: async (cmd, args) => {
      runCalls.push({ cmd, args })
      const outIdx = args.indexOf('--output')
      if (outIdx >= 0) writeFileSync(args[outIdx + 1], VALID_PNG)
      return ''
    },
  })
  t.after(backend.dispose)

  const st = backend.status()
  assert.equal(st.ready, true)
  assert.equal(st.activePreset, 'z-image-turbo-4bit')
  assert.equal(st.supportsEdit, false)
  assert.equal(st.recommendedSteps, 8)
  assert.equal(st.loraCount, 1)
  assert.equal(st.loraValid, true)

  const buf = await backend.generate('二次元蓝发少女', { size: '512x512', image: VALID_PNG, redraw: true })
  assert.deepEqual(buf, VALID_PNG)
  assert.equal(runCalls.length, 1)
  const args = runCalls[0].args
  assert.match(args[1], /import truststore; truststore\.inject_into_ssl\(\)/)
  assert.match(args[1], /z_image_turbo_generate/)
  assert.equal(args[args.indexOf('--steps') + 1], '8')
  assert.equal(args[args.indexOf('--base-model') + 1], 'z-image-turbo')
  assert.equal(args[args.indexOf('--lora-paths') + 1], goodLora)
  assert.equal(args[args.indexOf('--lora-scales') + 1], '0.75')
  assert.ok(!args.includes('--image-paths'), '不支持改画时降级纯文生图')
  assert.ok(debugLogs.some((l) => /降级/.test(l)), '降级应记录 debug 日志')

  // LoRA 文件缺失时拒绝执行，不拉起 Python
  currentCfg = normalize({
    imageGen: {
      provider: 'local',
      localModelPreset: 'z-image-turbo-4bit',
      loraPaths: [join(work, 'missing.safetensors')],
    },
  })
  assert.equal(backend.status().loraValid, false)
  await assert.rejects(() => backend.generate('测试缺失 LoRA'), /找不到 LoRA 文件/)
  assert.equal(runCalls.length, 1)
})

test('自定义本地模型目录与自定义魔搭模型：直接就绪与按 slug 下载推理', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-local-img-custom-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const root = join(work, 'root')
  touch(join(root, 'env/bin/python'))
  touch(join(root, 'env/bin/mflux-generate'))
  const localDir = join(work, 'my-schnell')
  touch(join(localDir, 'transformer/0.safetensors'), 'ok')

  const calls = []
  let cfg = normalize({
    imageGen: {
      provider: 'local',
      localModelPreset: 'custom',
      customSource: 'local',
      customModel: localDir,
      customBaseModel: 'flux1-schnell',
    },
  })
  const backend = createLocalImage({
    root,
    legacy: join(work, 'legacy'),
    supported: true,
    getConfig: () => cfg,
    cnCheck: async () => false,
    uv: async () => 'test-uv',
    runImpl: async (cmd, args) => {
      calls.push({ cmd, args })
      const outIdx = args.indexOf('--output')
      if (outIdx >= 0) writeFileSync(args[outIdx + 1], VALID_PNG)
      if (args[1]?.includes('snapshot_download')) {
        const dst = args[args.length - 1]
        touch(join(dst, 'transformer/0.safetensors'), 'ok')
      }
      return ''
    },
  })
  t.after(backend.dispose)

  const st1 = backend.status()
  assert.equal(st1.ready, true)
  assert.equal(st1.activePreset, 'custom')
  assert.equal(st1.recommendedSteps, 4)
  assert.equal(st1.model, localDir)

  await backend.generate('neon cat')
  assert.equal(calls[0].args[calls[0].args.indexOf('--model') + 1], localDir)
  assert.equal(calls[0].args[calls[0].args.indexOf('--base-model') + 1], 'schnell')
  assert.equal(calls[0].args[calls[0].args.indexOf('--steps') + 1], '4')

  // 切换到自定义魔搭模型
  cfg = normalize({
    imageGen: {
      provider: 'local',
      localModelPreset: 'custom',
      customSource: 'modelscope',
      customModel: 'AnimeOrg/Custom-Z-4bit',
      customBaseModel: 'z-image-turbo',
    },
  })
  assert.equal(backend.status().ready, false)
  const inst = await backend.install()
  assert.equal(inst.ok, true, inst.message)
  assert.equal(backend.status().ready, true)
  assert.match(backend.status().model, /custom-modelscope-AnimeOrg--Custom-Z-4bit$/)
})

test('Qwen Image 2.1 参考图改画入口与 createImageGen 自动步数联动', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-local-img-qwen-edit-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const root = join(work, 'root')
  touch(join(root, 'env/bin/python'))
  touch(join(root, 'env/bin/mflux-generate-qwen-2.1-edit'))
  const modelDir = join(root, 'models/qwen-image-2.1')
  mkdirSync(modelDir, { recursive: true })
  const sizeMap = new Map(Object.entries(QWEN_21_4BIT_FILES).map(([rel, size]) => [join(modelDir, rel), size]))

  const calls = []
  let cfg = normalize({
    imageGen: {
      enabled: true,
      provider: 'local',
      localModelPreset: 'qwen-image-2.1-4bit',
      localSteps: 0,
      img2img: true,
    },
  })

  const backend = createLocalImage({
    root,
    legacy: join(work, 'legacy'),
    supported: true,
    getConfig: () => cfg,
    cnCheck: async () => false,
    statImpl: (p, opts) => {
      const sz = sizeMap.get(String(p))
      if (sz !== undefined) return /** @type {any} */ ({ isFile: () => true, isDirectory: () => false, size: sz })
      if (String(p) === modelDir) return /** @type {any} */ ({ isFile: () => false, isDirectory: () => true, size: 0 })
      if (opts?.throwIfNoEntry === false) return undefined
      throw new Error('ENOENT')
    },
    runImpl: async (_cmd, args) => {
      calls.push(args)
      const outIdx = args.indexOf('--output')
      if (outIdx >= 0) writeFileSync(args[outIdx + 1], VALID_PNG)
      return ''
    },
  })
  t.after(backend.dispose)

  const gen = createImageGen({
    getConfig: () => cfg,
    log: { debug() {}, info() {}, warn() {} },
    localImage: backend,
  })
  t.after(() => gen.dispose())

  const out = await gen.generate('给小猫加上围巾', { image: VALID_PNG, redraw: true, size: '512x512' })
  assert.deepEqual(out, VALID_PNG)
  assert.equal(calls.length, 1)
  assert.match(calls[0][1], /qwen21_edit_generate/)
  assert.equal(calls[0][calls[0].indexOf('--steps') + 1], '20', 'localSteps=0 自动跟随 Qwen 2.1 默认 20 步')
  assert.ok(calls[0].includes('--image-paths'), 'Qwen 2.1 支持参考图改画')
  assert.equal(calls[0][calls[0].indexOf('--output-resolution') + 1], '512')

  // 手动指定 localSteps=14 时覆盖默认步数
  cfg = normalize({
    imageGen: {
      enabled: true,
      provider: 'local',
      localModelPreset: 'qwen-image-2.1-4bit',
      localSteps: 14,
      img2img: true,
    },
  })
  await gen.generate('换背景', { size: '512x512' })
  assert.equal(calls[1][calls[1].indexOf('--steps') + 1], '14')
})
