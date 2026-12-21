// 统一运行环境盘点、安全缓存清理与受控卸载深模块单测（全部在 os.tmpdir() 隔离执行，绝不触碰真实 ~）。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { EventEmitter } from 'node:events'
import { createServer } from 'node:http'
import { createRuntimeInventory } from '../../src/features/runtime-inventory.js'
import { assertSafeManagedPath, hasManagedPython, isSafeAllowedRoot, measurePathBytes, measureSingleFileBytes } from '../../src/features/runtime-fs.js'
import { registerRuntimeRoutes } from '../../src/features/runtime-routes.js'
import { createImageGen } from '../../src/features/imagegen.js'
import { createLocalModel } from '../../src/mind-adapter/local-runner.js'
import { createHttpKit } from '../../src/host/http.js'
import { POST_ONLY } from '../../src/host/post-only.js'
import { edgeInstallStatus, installEdge } from '../../src/voice/edge.js'

/** @param {string} p @param {string | Buffer} [body] */
function touch(p, body = '') {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, body)
}

/** 隔离影响运行环境路径的环境变量。 */
function isolateRuntimeEnvs(t) {
  const keys = ['KITH_PYTHON_ROOT', 'KITH_CACHE_ROOT', 'KITH_UV_CACHE_DIR', 'KITH_HF_HOME', 'KITH_PYENV', 'KITH_RVC_ROOT']
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  for (const k of keys) delete process.env[k]
  t.after(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
  })
}

/** 构造完整隔离的测试环境目录树。 */
function makeFixture(fakeHome) {
  const realPy = join(fakeHome, 'Kith', 'runtime', 'python', 'cpython-3.13.18', 'bin', 'python3.13')
  touch(realPy, Buffer.alloc(1000, 1))
  chmodSync(realPy, 0o755)
  const uv = join(fakeHome, 'Kith', 'runtime', 'bin', 'uv')
  touch(uv, Buffer.alloc(500, 2))
  chmodSync(uv, 0o755)
  const ffmpeg = join(fakeHome, 'Kith', 'bin', 'ffmpeg')
  touch(ffmpeg, Buffer.alloc(300, 3))
  chmodSync(ffmpeg, 0o755)
  const rb = join(fakeHome, 'Kith', 'rvc', 'bin', 'rubberband')
  touch(rb, Buffer.alloc(200, 4))
  chmodSync(rb, 0o755)

  // 4 套健康 venv + 1 套损坏 venv（voice-edge 悬空软链）
  const healthyVenvs = [
    join(fakeHome, 'Kith', 'mind', 'env'),
    join(fakeHome, 'Kith', 'imagegen', 'env'),
    join(fakeHome, 'Kith', 'rvc', 'env'),
    join(fakeHome, 'Kith', 'rvc', 'Applio', '.venv'),
  ]
  for (const v of healthyVenvs) {
    touch(join(v, 'pyvenv.cfg'), 'home = ' + dirname(realPy) + '\n')
    mkdirSync(join(v, 'bin'), { recursive: true })
    symlinkSync(realPy, join(v, 'bin', 'python'))
    touch(join(v, 'lib', 'pkg.bin'), Buffer.alloc(400, 5))
  }
  const brokenEdge = join(fakeHome, 'Kith', 'pyenv')
  touch(join(brokenEdge, 'pyvenv.cfg'), 'home = /missing\n')
  mkdirSync(join(brokenEdge, 'bin'), { recursive: true })
  symlinkSync(join(fakeHome, 'missing-python'), join(brokenEdge, 'bin', 'python'))

  // 模型与用户数据（绝不得被清理或卸载误删）
  const mindModel = join(fakeHome, 'Kith', 'mind', 'models', 'Qwen3.5-9B-mlx4', 'weights.bin')
  touch(mindModel, Buffer.alloc(600, 6))
  const rvcVoice = join(fakeHome, 'Kith', 'rvc', 'models', 'her.pth')
  touch(rvcVoice, Buffer.alloc(700, 7))
  const dshData = join(fakeHome, '.dsh', 'plugins-data', 'kith')
  touch(join(dshData, 'mind.sqlite'), 'sqlite-data')
  touch(join(dshData, 'config.json'), '{}')
  // 外部 qwen-studio 旧 venv（卸载 imagegen 时绝不得误删）
  const extLegacyVenv = join(fakeHome, '.dsh', 'qwen-studio', 'venv')
  touch(join(extLegacyVenv, 'bin', 'python'), 'legacy-ext')

  // 安全缓存目录
  touch(join(fakeHome, 'Kith', 'cache', 'uv', 'wheel.whl'), Buffer.alloc(800, 8))
  touch(join(fakeHome, 'Kith', 'cache', 'hf', 'blob.bin'), Buffer.alloc(900, 9))
  touch(join(fakeHome, 'Kith', 'mind', 'downloads', 'tmp.bin'), Buffer.alloc(250, 1))
  touch(join(fakeHome, 'Kith', 'rvc', 'cache', 'mpl.cache'), Buffer.alloc(150, 1))

  return { realPy, dshData, mindModel, rvcVoice, extLegacyVenv }
}

test('measurePathBytes 不跟随符号链接且在循环软链下不死循环', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-rtfs-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))

  const outside = join(work, 'outside')
  touch(join(outside, 'huge.bin'), Buffer.alloc(50_000, 9))

  const target = join(work, 'target')
  touch(join(target, 'a.bin'), Buffer.alloc(123, 1))
  mkdirSync(join(target, 'sub'), { recursive: true })
  touch(join(target, 'sub', 'b.bin'), Buffer.alloc(456, 2))
  // 指向外部大目录的软链 + 指向自身的循环软链
  symlinkSync(outside, join(target, 'escape-link'))
  symlinkSync(target, join(target, 'sub', 'loop-self'))

  const bytes = await measurePathBytes(target)
  assert.equal(bytes, 123 + 456, '只统计真实文件，绝不跟随外部或循环软链')
})

test('getOverview 盘点准确、汇聚 5 套 venv 健康/忙碌状态、去重汇总且支持 30s 缓存与 refresh', async (t) => {
  isolateRuntimeEnvs(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-ov-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))
  const { dshData } = makeFixture(fakeHome)

  let clock = 1_000_000
  let mindStarting = true
  let imgPending = 2
  let songCurrent = { title: '小幸运' }
  let edgeBusy = true

  const inv = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    now: () => clock,
    getConfig: () => ({}),
    probes: {
      getMindLocalStatus: () => ({ running: false, starting: mindStarting }),
      getMindInstallStatus: () => ({ running: false }),
      getImageLocalStatus: () => ({ running: false, pending: imgPending }),
      getSongStatus: () => ({ install: { running: false }, current: songCurrent, queue: [], profileJob: null }),
      getEdgeInstallStatus: () => ({ installing: edgeBusy }),
    },
  })

  // 并发调用去重（单飞）且 30s 内命中缓存
  const [ov1, ov2] = await Promise.all([inv.getOverview(), inv.getOverview()])
  assert.equal(ov1.scannedAt, 1_000_000)
  assert.equal(ov2.scannedAt, ov1.scannedAt)

  assert.equal(ov1.sharedBase.runtimeRoot, join(fakeHome, 'Kith', 'runtime'))
  assert.equal(ov1.sharedBase.legacyPending, false)
  assert.equal(ov1.sharedBase.uv.installed, true)
  assert.equal(ov1.sharedBase.uv.bytes, 500)
  assert.equal(ov1.sharedBase.python.installed, true)
  assert.equal(ov1.sharedBase.python.bytes, 1000)
  assert.equal(ov1.sharedBase.ffmpeg.ready, true)
  assert.equal(ov1.sharedBase.ffmpeg.source, 'managed')
  assert.equal(ov1.sharedBase.ffmpeg.repairRoute, '/local/ffmpeg/install')
  assert.equal(ov1.sharedBase.rubberband.ready, true)
  assert.equal(ov1.sharedBase.rubberband.source, 'managed')

  assert.equal(ov1.venvs.length, 5)
  const byId = Object.fromEntries(ov1.venvs.map((v) => [v.id, v]))
  assert.equal(byId.mind.healthy, true)
  assert.equal(byId.mind.busy, true)
  assert.equal(byId.mind.repairRoute, '/mind/local/install')
  assert.equal(byId.imagegen.healthy, true)
  assert.equal(byId.imagegen.busy, true)
  assert.equal(byId.imagegen.repairRoute, '/image/local/install')
  assert.equal(byId['song-separator'].busy, true)
  assert.equal(byId['song-applio'].busy, true)
  assert.equal(byId['song-applio'].repairRoute, '/song/install')
  assert.equal(byId['voice-edge'].exists, true)
  assert.equal(byId['voice-edge'].healthy, false, '悬空 bin/python 软链应判为不健康')
  assert.equal(byId['voice-edge'].busy, true)
  assert.equal(byId['voice-edge'].repairRoute, '/voice/install')

  // 模型与缓存盘点
  const rvcModels = ov1.models.find((m) => m.id === 'rvc-models')
  assert.equal(rvcModels?.userOwned, true)
  assert.equal(rvcModels?.bytes, 700)
  const uvCache = ov1.caches.find((c) => c.id === 'uv-cache')
  assert.equal(uvCache?.bytes, 800)
  assert.ok(ov1.totalBytes >= 500 + 1000 + 300 + 200 + 4 * 400 + 600 + 700 + 800 + 900 + 250 + 150)

  // 10s 后仍命中缓存（不重算）
  clock += 10_000
  mindStarting = false
  const ovCached = await inv.getOverview()
  assert.equal(ovCached.scannedAt, 1_000_000)

  // refresh: true 强制重算，反映最新探针状态
  imgPending = 0
  songCurrent = null
  edgeBusy = false
  const ovFresh = await inv.getOverview({ refresh: true })
  assert.equal(ovFresh.scannedAt, 1_010_000)
  assert.equal(ovFresh.venvs.every((v) => v.busy === false), true)
})

test('clearCache 严格白名单、安装中忙碌拦截、软链逃逸拦截与保护用户数据/模型/venv', async (t) => {
  isolateRuntimeEnvs(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-cache-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))
  const { dshData, mindModel, rvcVoice } = makeFixture(fakeHome)

  let installing = true
  const inv = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    getConfig: () => ({}),
    probes: {
      getMindInstallStatus: () => ({ running: installing }),
    },
  })

  // 1) 非法 target 拒绝
  const bad = await inv.clearCache({ target: '../mind/models' })
  assert.equal(bad.ok, false)
  assert.match(bad.message, /不支持|白名单/)

  // 2) 安装进行中拒绝清理
  const busyRes = await inv.clearCache({ target: 'all' })
  assert.equal(busyRes.ok, false)
  assert.match(busyRes.message, /正在安装|等待完成/)

  // 3) 空闲时清理单项 uv-cache
  installing = false
  const single = await inv.clearCache({ target: 'uv-cache' })
  assert.equal(single.ok, true)
  assert.equal(single.freedBytes, 800)
  assert.equal(single.cleared.length, 1)
  assert.equal(existsSync(join(fakeHome, 'Kith', 'cache', 'uv', 'wheel.whl')), false)
  assert.equal(existsSync(join(fakeHome, 'Kith', 'cache', 'hf', 'blob.bin')), true, '未选中的 hf-cache 保持不变')

  // 4) 软链逃逸拦截：把 rvc-cache 替换为指向 ~/.dsh/plugins-data/kith 的软链
  const rvcCache = join(fakeHome, 'Kith', 'rvc', 'cache')
  rmSync(rvcCache, { recursive: true, force: true })
  symlinkSync(dshData, rvcCache)
  const escapeRes = await inv.clearCache({ target: 'rvc-cache' })
  assert.equal(escapeRes.ok, false)
  assert.match(escapeRes.message, /符号链接|安全/)
  assert.equal(existsSync(join(dshData, 'mind.sqlite')), true, '绝不触碰 mind.sqlite')

  // 恢复真实目录后清理 all，验证模型、venv 与 ~/.dsh 完好
  rmSync(rvcCache, { force: true })
  touch(join(rvcCache, 'a.tmp'), Buffer.alloc(150, 1))
  const allRes = await inv.clearCache({ target: 'all' })
  assert.equal(allRes.ok, true)
  assert.equal(allRes.freedBytes, 900 + 250 + 150)
  assert.equal(existsSync(mindModel), true, '心智模型权重完好')
  assert.equal(existsSync(rvcVoice), true, 'RVC 音色模型完好')
  assert.equal(existsSync(join(fakeHome, 'Kith', 'mind', 'env', 'pyvenv.cfg')), true, 'venv 完好')
  assert.equal(existsSync(join(dshData, 'mind.sqlite')), true, 'mind.sqlite 完好')
  assert.equal(existsSync(join(dshData, 'config.json')), true, 'config.json 完好')
})

test('uninstallEnv 强确认校验、非法 id / 忙碌拦截、仅删托管 venv 且保护模型与外部 qwen-studio', async (t) => {
  isolateRuntimeEnvs(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-uninst-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))
  const { dshData, mindModel, rvcVoice, extLegacyVenv } = makeFixture(fakeHome)

  let mindBusy = true
  const inv = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    getConfig: () => ({}),
    probes: {
      getMindLocalStatus: () => ({ running: mindBusy, starting: false }),
    },
  })

  // 1) 缺 confirm: true 拒绝
  assert.equal((await inv.uninstallEnv({ id: 'mind', confirm: false })).ok, false)
  // 2) 非法 id 拒绝
  assert.equal((await inv.uninstallEnv({ id: '../runtime', confirm: true })).ok, false)
  // 3) 忙碌中拒绝
  const busy = await inv.uninstallEnv({ id: 'mind', confirm: true })
  assert.equal(busy.ok, false)
  assert.match(busy.message, /运行中|等待/)
  assert.equal(existsSync(join(fakeHome, 'Kith', 'mind', 'env')), true)

  // 4) 空闲后卸载 mind 与 imagegen：仅删除托管 env，模型 / mind.sqlite / 外部 ~/.dsh/qwen-studio/venv 完好
  mindBusy = false
  const uMind = await inv.uninstallEnv({ id: 'mind', confirm: true })
  assert.equal(uMind.ok, true)
  assert.equal(uMind.id, 'mind')
  assert.ok((uMind.freedBytes || 0) >= 400)
  assert.equal(existsSync(join(fakeHome, 'Kith', 'mind', 'env')), false)
  assert.equal(existsSync(mindModel), true, '卸载 mind venv 绝不删除模型权重')
  assert.equal(existsSync(join(dshData, 'mind.sqlite')), true, '卸载绝不删除 mind.sqlite')

  const uImg = await inv.uninstallEnv({ id: 'imagegen', confirm: true })
  assert.equal(uImg.ok, true)
  assert.equal(existsSync(join(fakeHome, 'Kith', 'imagegen', 'env')), false)
  assert.equal(existsSync(join(extLegacyVenv, 'bin', 'python')), true, '绝不删除外部 ~/.dsh/qwen-studio/venv')
  assert.equal(existsSync(rvcVoice), true)
})

test('edgeInstallStatus 与 installEdge 并发防重入守卫', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-edge-lock-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))

  assert.equal(edgeInstallStatus().installing, false)
  /** @type {() => void} */
  let release = () => {}
  const gate = new Promise((r) => { release = () => r(undefined) })

  const p1 = installEdge(undefined, {
    root: join(work, 'rvc'),
    pyenvDir: join(work, 'pyenv'),
    uvImpl: async () => 'test-uv',
    cn: false,
    run: async (_cmd, args) => {
      if (args[0] === 'venv') {
        assert.equal(edgeInstallStatus().installing, true)
        await gate
        touch(join(work, 'pyenv', 'bin', 'python'), '')
      }
      return { code: 0, out: '', err: '' }
    },
  })

  // 等待进入 run 回调
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(edgeInstallStatus().installing, true)
  const p2 = await installEdge(undefined, {
    root: join(work, 'rvc'),
    pyenvDir: join(work, 'pyenv'),
    run: async () => ({ code: 0, out: '', err: '' }),
  })
  assert.equal(p2.ok, false)
  assert.match(p2.message, /正在安装/)

  release()
  const r1 = await p1
  assert.equal(r1.ok, true)
  assert.equal(edgeInstallStatus().installing, false)
})

test('空 runtime/python 不误报已安装，且自定义 KITH_PYTHON_ROOT 下可安全清理嵌套 cache 而不伤底座', async (t) => {
  isolateRuntimeEnvs(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-edge-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))
  const customRoot = join(fakeHome, 'custom-rt')
  const emptyPy = join(customRoot, 'python')
  mkdirSync(emptyPy, { recursive: true })
  touch(join(customRoot, 'bin', 'uv'), Buffer.alloc(100, 1))
  touch(join(customRoot, 'cache', 'uv', 'a.whl'), Buffer.alloc(320, 2))
  assert.equal(hasManagedPython(emptyPy), false, '空 python 目录不应判为已安装')

  const inv = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: join(fakeHome, '.dsh', 'plugins-data', 'kith'),
    env: { KITH_PYTHON_ROOT: customRoot, PATH: '' },
    pathEnv: '',
  })
  const ov = await inv.getOverview({ refresh: true })
  assert.equal(ov.sharedBase.python.installed, false)
  assert.equal(ov.sharedBase.uv.installed, true)

  const cleared = await inv.clearCache({ target: 'uv-cache' })
  assert.equal(cleared.ok, true)
  assert.equal(cleared.freedBytes, 320)
  assert.equal(existsSync(join(customRoot, 'bin', 'uv')), true, '自定义底座 bin/uv 完好')
  assert.equal(existsSync(emptyPy), true, '自定义底座 python 目录完好')
})

test('HTTP 路由集成：/runtime/overview、POST-only 405 与 x-kith-runtime 头守卫', async (t) => {
  isolateRuntimeEnvs(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-http-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))
  const { dshData, mindModel } = makeFixture(fakeHome)

  let clock = 2_000_000
  const inv = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    now: () => clock,
    getConfig: () => ({}),
  })
  const httpKit = createHttpKit({ getConfig: () => ({}) })
  /** @type {Map<string, (req: any) => Promise<unknown>>} */
  const handlers = new Map()
  const runtimeAction = (run) => async (req) => {
    if (req.method !== 'POST' || req.headers?.['x-kith-runtime'] !== '1') return { ok: false, message: '请从面板发起操作' }
    return run(req)
  }
  registerRuntimeRoutes({
    route: (path, fn) => { handlers.set(path, fn) },
    runtimeAction,
    readBody: (req) => httpKit.readBody(/** @type {any} */ (req)),
    query: (req) => httpKit.query(/** @type {any} */ (req)),
    runtimeInventory: inv,
  })

  assert.equal(POST_ONLY.has('/runtime/cache/clear'), true)
  assert.equal(POST_ONLY.has('/runtime/env/uninstall'), true)

  const srv = createServer(async (req, res) => {
    const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    if (POST_ONLY.has(pathname) && req.method !== 'POST') {
      httpKit.send(res, 405, { ok: false, message: 'method not allowed' })
      return
    }
    const fn = handlers.get(pathname)
    if (!fn) { httpKit.send(res, 404, { ok: false }); return }
    const out = await fn(req)
    httpKit.send(res, 200, out)
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', () => r(undefined)))
  t.after(() => new Promise((r) => srv.close(() => r(undefined))))
  const port = /** @type {import('node:net').AddressInfo} */ (srv.address()).port
  const base = `http://127.0.0.1:${port}`

  // 1) GET /runtime/overview 与 ?refresh=1
  const r1 = await fetch(`${base}/runtime/overview`)
  assert.equal(r1.status, 200)
  const j1 = await r1.json()
  assert.equal(j1.ok, true)
  assert.equal(j1.scannedAt, 2_000_000)
  assert.equal(j1.venvs.length, 5)

  clock += 5_000
  const jCached = await (await fetch(`${base}/runtime/overview`)).json()
  assert.equal(jCached.scannedAt, 2_000_000)
  const jFresh = await (await fetch(`${base}/runtime/overview?refresh=1`)).json()
  assert.equal(jFresh.scannedAt, 2_005_000)

  // 2) POST-only 端点用 GET 返回 405
  assert.equal((await fetch(`${base}/runtime/cache/clear`)).status, 405)
  assert.equal((await fetch(`${base}/runtime/env/uninstall`)).status, 405)

  // 3) 缺少 x-kith-runtime: 1 头被 runtimeAction 拦截
  const noHdr1 = await (await fetch(`${base}/runtime/cache/clear`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ target: 'uv-cache' }),
  })).json()
  assert.equal(noHdr1.ok, false)
  assert.match(noHdr1.message, /面板/)

  const noHdr2 = await (await fetch(`${base}/runtime/env/uninstall`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'mind', confirm: true }),
  })).json()
  assert.equal(noHdr2.ok, false)

  // 4) 非法非字符串与空字符串 target 均被显式拒绝（不静默回退 all）
  const badType = await (await fetch(`${base}/runtime/cache/clear`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kith-runtime': '1' },
    body: JSON.stringify({ target: 123 }),
  })).json()
  assert.equal(badType.ok, false)
  const emptyTarget = await (await fetch(`${base}/runtime/cache/clear`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kith-runtime': '1' },
    body: JSON.stringify({ target: '   ' }),
  })).json()
  assert.equal(emptyTarget.ok, false)
  assert.equal(existsSync(join(fakeHome, 'Kith', 'cache', 'uv', 'wheel.whl')), true)

  // 5) 带 x-kith-runtime: 1 正常清理缓存
  const okClear = await (await fetch(`${base}/runtime/cache/clear`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kith-runtime': '1' },
    body: JSON.stringify({ target: 'uv-cache' }),
  })).json()
  assert.equal(okClear.ok, true)
  assert.equal(okClear.freedBytes, 800)

  // 6) 卸载缺少 confirm: true 拒绝；带 confirm: true 成功且保留模型
  const noConfirm = await (await fetch(`${base}/runtime/env/uninstall`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kith-runtime': '1' },
    body: JSON.stringify({ id: 'mind' }),
  })).json()
  assert.equal(noConfirm.ok, false)

  const okUninst = await (await fetch(`${base}/runtime/env/uninstall`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kith-runtime': '1' },
    body: JSON.stringify({ id: 'mind', confirm: true }),
  })).json()
  assert.equal(okUninst.ok, true)
  assert.equal(okUninst.id, 'mind')
  assert.equal(existsSync(join(fakeHome, 'Kith', 'mind', 'env')), false)
  assert.equal(existsSync(mindModel), true)
})

test('安全边界回归：macOS APFS 大小写绕过、song.root=home 保护 ~/Downloads、非 venv 目录与跨 venv 卸载拦截', async (t) => {
  isolateRuntimeEnvs(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-sec-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))
  const { dshData, mindModel } = makeFixture(fakeHome)
  const downloadsFile = join(fakeHome, 'Downloads', 'important.pdf')
  touch(downloadsFile, Buffer.alloc(128, 9))

  // H1：macOS APFS 大小写变体绕过 .dsh 与 mind/models 必须被拦截
  const invCaseDsh = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    env: { KITH_UV_CACHE_DIR: join(fakeHome, '.DSH', 'plugins-data', 'kith') },
  })
  const rDsh = await invCaseDsh.clearCache({ target: 'uv-cache' })
  assert.equal(rDsh.ok, false)
  assert.equal(existsSync(join(dshData, 'mind.sqlite')), true, '大小写变体 .DSH 绝不得清理插件数据')

  const invCaseModel = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    env: { KITH_UV_CACHE_DIR: join(fakeHome, 'Kith', 'Mind', 'Models') },
  })
  const rModel = await invCaseModel.clearCache({ target: 'uv-cache' })
  assert.equal(rModel.ok, false)
  assert.equal(existsSync(mindModel), true, '大小写变体 Mind/Models 绝不得清理模型目录')

  // H2：config.song.root 设为 homeDir 时绝不能把 ~/Downloads 当成 rvc-downloads 清理
  const invHomeSong = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    getConfig: () => ({ song: { root: fakeHome } }),
  })
  const rDl = await invHomeSong.clearCache({ target: 'rvc-downloads' })
  assert.equal(rDl.ok, false)
  assert.equal(existsSync(downloadsFile), true, 'song.root=home 绝不得误删 ~/Downloads')

  // H2：uninstallEnv 拒绝删除不像 Python venv 的非空目录
  const nonVenvDir = join(fakeHome, 'Kith', 'not-a-venv')
  touch(join(nonVenvDir, 'notes.txt'), 'precious user notes')
  const invNonVenv = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    env: { KITH_PYENV: nonVenvDir },
  })
  const rNonVenv = await invNonVenv.uninstallEnv({ id: 'voice-edge', confirm: true })
  assert.equal(rNonVenv.ok, false)
  assert.match(rNonVenv.message, /不像受管虚拟环境/)
  assert.equal(existsSync(join(nonVenvDir, 'notes.txt')), true)

  // M2：跨 venv 卸载拦截（KITH_PYENV 指向 ~/Kith/mind/env 时绝不允许通过 voice-edge 绕过 mind 忙碌检查删除）
  const invCross = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
    env: { KITH_PYENV: join(fakeHome, 'Kith', 'mind', 'env') },
    probes: { getMindLocalStatus: () => ({ running: true, starting: false }) },
  })
  const rCross = await invCross.uninstallEnv({ id: 'voice-edge', confirm: true })
  assert.equal(rCross.ok, false)
  assert.equal(existsSync(join(fakeHome, 'Kith', 'mind', 'env', 'pyvenv.cfg')), true)

  // H3 & M1：并发 clearCache/uninstallEnv 互斥锁 + 变更期间进行中的 getOverview 绝不以旧快照污染缓存
  const invRace = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: dshData,
    pathEnv: '',
  })
  const scanPromise = invRace.getOverview({ refresh: true })
  const clearPromise = invRace.clearCache({ target: 'uv-cache' })
  const [ovStale, clearRes] = await Promise.all([scanPromise, clearPromise])
  assert.equal(clearRes.ok, true)
  assert.ok(ovStale.caches.length === 5)
  const ovAfter = await invRace.getOverview()
  const uvAfter = ovAfter.caches.find((c) => c.id === 'uv-cache')
  assert.equal(uvAfter?.bytes, 0, '变更前发起的 getOverview 绝不得覆盖缓存导致返回旧字节数')
})

test('Task 1 探针接缝：local-runner status().starting 与 createImageGen().localStatus()', async (t) => {
  const work = mkdtempSync(join(tmpdir(), 'kith-seams-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const py = join(work, 'python')
  const modelDir = join(work, 'model')
  touch(py, '')
  touch(join(modelDir, 'config.json'), '{}')
  touch(join(modelDir, 'model.safetensors'), 'ok')

  /** @type {() => void} */
  let resolveHealth = () => {}
  let fetchCalls = 0
  let seenStarting = false
  const runner = createLocalModel({
    python: () => py,
    modelDir: () => modelDir,
    ensureMigrated: () => {},
    spawn: () => {
      const child = Object.assign(new EventEmitter(), {
        stderr: new EventEmitter(),
        stdout: new EventEmitter(),
        killed: false,
        kill() { this.killed = true; this.emit('exit', 0, null); return true },
      })
      return /** @type {any} */ (child)
    },
    fetch: async () => {
      fetchCalls++
      // 首次为启动前端口占用探测，返回 false；第二次为子进程就绪探测，验证 starting=true
      if (fetchCalls === 1) return /** @type {any} */ ({ ok: false })
      seenStarting = runner.status().starting === true
      await new Promise((r) => { resolveHealth = () => r(undefined) })
      return /** @type {any} */ ({ ok: true })
    },
  })
  assert.equal(runner.status().starting, false)
  const ensureP = runner.ensure()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(runner.status().starting, true, 'ensure() 进行中 status().starting 必须为 true')
  resolveHealth()
  assert.equal(await ensureP, true)
  assert.equal(seenStarting, true)
  assert.equal(runner.status().starting, false)
  assert.equal(runner.status().running, true)
  runner.stop()

  // createImageGen().localStatus() 透传 localImage.status()；无 localImage 时返回 null
  const fakeLocal = { status: () => ({ running: true, pending: 2, stage: 'download' }) }
  const genWithLocal = createImageGen({ getConfig: () => ({}), localImage: /** @type {any} */ (fakeLocal) })
  assert.deepEqual(genWithLocal.localStatus(), { running: true, pending: 2, stage: 'download' })
  const genNoLocal = createImageGen({ getConfig: () => ({}) })
  assert.equal(genNoLocal.localStatus(), null)
})

test('M4-C Task 0 回归：全平台大小写禁区拦截、祖先软链逃逸拦截与单二进制软链体积统计', async (t) => {
  isolateRuntimeEnvs(t)
  const fakeHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-t0-'))
  t.after(() => rmSync(fakeHome, { recursive: true, force: true }))
  const outside = mkdtempSync(join(tmpdir(), 'kith-rtinv-out-'))
  t.after(() => rmSync(outside, { recursive: true, force: true }))

  // (a) 全平台大小写不敏感禁区与系统根校验
  assert.equal(isSafeAllowedRoot('/USERS', fakeHome), false)
  assert.equal(isSafeAllowedRoot(join(fakeHome, 'DOWNLOADS'), fakeHome), false)
  const ciCheck = assertSafeManagedPath(join(fakeHome, '.DSH', 'plugins-data', 'kith'), {
    allowedRoots: [join(fakeHome, '.DSH', 'plugins-data')],
    forbiddenRoots: [join(fakeHome, '.dsh')],
    label: '测试目录',
    homeDir: fakeHome,
  })
  assert.equal(ciCheck.ok, false)

  // (b) 祖先软链逃逸：~/Kith 本身是软链指向外部目录时，任何落在该祖先下的操作均应拦截
  const outsideCache = join(outside, 'cache', 'uv')
  touch(join(outsideCache, 'blob.bin'), Buffer.alloc(200, 1))
  symlinkSync(outside, join(fakeHome, 'Kith'))
  const invAnc = createRuntimeInventory({
    homeDir: fakeHome,
    dataDirPath: join(fakeHome, '.dsh', 'plugins-data', 'kith'),
    pathEnv: '',
  })
  const ancRes = await invAnc.clearCache({ target: 'uv-cache' })
  assert.equal(ancRes.ok, false)
  assert.match(ancRes.message, /符号链接|安全/)
  assert.equal(existsSync(join(outsideCache, 'blob.bin')), true, '祖先软链逃逸绝不能删除外部文件')

  // 严格祖先软链（位于 homeDir 与 matchedRoot 之间，且带大小写变体前缀与段名）同样必须拦截
  const ancHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-strictanc-'))
  t.after(() => rmSync(ancHome, { recursive: true, force: true }))
  const outsideSub = join(outside, 'custom-sub', 'uv')
  touch(join(outsideSub, 'keep.whl'), Buffer.alloc(100, 7))
  symlinkSync(outside, join(ancHome, 'CustomLink'))
  const matchedUpper = join(ancHome.toUpperCase(), 'CustomLink', 'custom-sub')
  const strictAncCheck = assertSafeManagedPath(join(matchedUpper, 'uv'), {
    allowedRoots: [matchedUpper],
    forbiddenRoots: [join(ancHome, '.dsh')],
    label: '自定义缓存',
    homeDir: ancHome,
  })
  assert.equal(strictAncCheck.ok, false, '大小写变体下的严格祖先软链也必须 fail-closed 拦截')
  assert.equal(existsSync(join(outsideSub, 'keep.whl')), true)

  // 段名本身大小写不敏感（<home>/escape 建软链但传入 <home>/ESCAPE/sub）在区分大小写的文件系统上也必须拦截
  symlinkSync(outside, join(ancHome, 'escape'))
  const escapeUpperRoot = join(ancHome, 'ESCAPE', 'sub')
  const escapeAncCheck = assertSafeManagedPath(join(escapeUpperRoot, 'uv'), {
    allowedRoots: [escapeUpperRoot],
    forbiddenRoots: [join(ancHome, '.dsh')],
    label: '自定义缓存',
    homeDir: ancHome,
  })
  assert.equal(escapeAncCheck.ok, false, '段名大小写变体下的祖先软链也必须 fail-closed 拦截')

  // 多级嵌套大小写变体（真实目录 + 子级软链，且 homeDir 前缀也变体）同样必须拦截
  mkdirSync(join(ancHome, 'RealDir'), { recursive: true })
  symlinkSync(outside, join(ancHome, 'RealDir', 'nestedLink'))
  const nestedUpperRoot = join(ancHome.toUpperCase(), 'REALDIR')
  const nestedCheck = assertSafeManagedPath(join(nestedUpperRoot, 'NESTEDLINK', 'uv'), {
    allowedRoots: [nestedUpperRoot],
    forbiddenRoots: [join(ancHome, '.dsh')],
    label: '自定义缓存',
    homeDir: ancHome,
  })
  assert.equal(nestedCheck.ok, false, '嵌套大小写变体下的子级软链也必须 fail-closed 拦截')

  // 无 homeDir 覆盖的自定义托管根目录，多级缺失大小写变体祖先软链也必须拦截
  const externalRoot = join(ancHome, 'REALDIR', 'NESTEDLINK')
  const externalCheck = assertSafeManagedPath(join(externalRoot, 'uv'), {
    allowedRoots: [externalRoot],
    forbiddenRoots: [],
    label: '自定义缓存',
  })
  assert.equal(externalCheck.ok, false, '无 homeDir 覆盖时的多级大小写变体祖先软链也必须 fail-closed 拦截')

  // (c) 单二进制软链（如 Homebrew ffmpeg / rubberband）统计真实文件大小，而目录 measurePathBytes 仍绝不跟随软链
  const binHome = mkdtempSync(join(tmpdir(), 'kith-rtinv-bin-'))
  t.after(() => rmSync(binHome, { recursive: true, force: true }))
  const realFf = join(outside, 'cellar', 'ffmpeg')
  const realRb = join(outside, 'cellar', 'rubberband')
  touch(realFf, Buffer.alloc(1234, 3))
  touch(realRb, Buffer.alloc(567, 4))
  chmodSync(realFf, 0o755)
  chmodSync(realRb, 0o755)
  const linkFf = join(binHome, 'Kith', 'bin', 'ffmpeg')
  const linkRb = join(binHome, 'Kith', 'rvc', 'bin', 'rubberband')
  mkdirSync(dirname(linkFf), { recursive: true })
  mkdirSync(dirname(linkRb), { recursive: true })
  symlinkSync(realFf, linkFf)
  symlinkSync(realRb, linkRb)

  assert.equal(measureSingleFileBytes(linkFf), 1234)
  assert.equal(await measurePathBytes(linkFf), 0, 'measurePathBytes 仍严格不跟随软链')

  const invBin = createRuntimeInventory({
    homeDir: binHome,
    dataDirPath: join(binHome, '.dsh', 'plugins-data', 'kith'),
    pathEnv: '',
  })
  const ovBin = await invBin.getOverview({ refresh: true })
  assert.equal(ovBin.sharedBase.ffmpeg.ready, true)
  assert.equal(ovBin.sharedBase.ffmpeg.bytes, 1234)
  assert.equal(ovBin.sharedBase.rubberband.ready, true)
  assert.equal(ovBin.sharedBase.rubberband.bytes, 567)
})
