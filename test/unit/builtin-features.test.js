// 原生内置能力宿主（builtin-features + builtin-feature-api）与桥接联动单测。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { API_VERSION, createBuiltinFeatures } from '../../src/host/builtin-features.js'
import { scopeCoreForFeature } from '../../src/host/builtin-feature-api.js'
import { BUILTINS } from '../../src/modules/index.js'
import { QQ_FEATURES } from '../../src/channels/qq/features/index.js'
import { normalize } from '../../src/core/config-normalize.js'
import { compareVersions } from '../../src/core/update.js'
import { defineTool } from '../../src/core/tools.js'
import { startMockOneBot } from '../helpers/mock-onebot.js'
import { createFakeDsh } from '../helpers/fake-dsh.js'

const noopLog = { info() {}, warn() {}, debug() {}, error() {}, child() { return this } }

/** @param {import('node:test').TestContext} t */
function makeTempDataDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'kith-builtin-features-'))
  const wsDir = join(dir, 'ws')
  const trashDir = join(dir, 'trash')
  const dshHome = join(dir, 'dsh')
  mkdirSync(wsDir, { recursive: true })
  mkdirSync(trashDir, { recursive: true })
  mkdirSync(dshHome, { recursive: true })
  const prev = {
    KITH_DATA_DIR: process.env.KITH_DATA_DIR,
    KITH_WORKSPACE: process.env.KITH_WORKSPACE,
    KITH_TRASH_DIR: process.env.KITH_TRASH_DIR,
    DSH_HOME: process.env.DSH_HOME,
  }
  process.env.KITH_DATA_DIR = dir
  process.env.KITH_WORKSPACE = wsDir
  process.env.KITH_TRASH_DIR = trashDir
  process.env.DSH_HOME = dshHome
  t.after(() => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
    rmSync(dir, { recursive: true, force: true })
  })
  return dir
}

/** @param {Record<string, unknown>} [overrides] */
function makeStubCore(overrides = {}) {
  return {
    hub: {
      sendText: async () => {},
      sendBackground: async () => {},
      sendSegments: async () => ({ queued: false, simulated: false }),
      sendFile: async () => {},
      sendVoiceFile: async () => ({ queued: false, simulated: false }),
      sendSticker: async () => 'ok',
      turnSendersAllOwner: () => true,
      turnHasOwner: () => true,
      containsProtectedText: () => false,
      chatOfSession: () => 'private:10001',
      sessions: () => ({}),
      recentMedia: () => [],
      stickerOf: () => null,
      referenceImage: async () => null,
      groupName: async () => '测试群',
    },
    onebot: { call: async () => ({}), state: 'connected' },
    channels: {
      get: (p) => (p === 'qq' ? { platform: 'qq' } : null),
      list: () => [{ platform: 'qq' }],
      of: () => ({ caps: { images: true, voice: true, files: true, groupAdmin: true, stickers: true, poke: true } }),
      can: () => true,
      require: () => ({}),
      features: () => ({ platform: 'qq', label: 'QQ', caps: { images: true, voice: true } }),
    },
    groupRoles: { peek: () => '', canManage: () => true, label: () => '群主', get: async () => 'owner' },
    mutes: { muted: () => false, set: () => {}, clear: () => {} },
    http: {
      body: async () => ({}),
      raw: async () => Buffer.alloc(0),
      query: () => ({}),
      send: () => {},
    },
    ask: async () => '',
    listModels: async () => [],
    defaultModel: () => null,
    logger: noopLog,
    personas: {},
    root: '.',
    getConfig: () => normalize({ ownerQQ: '10001', botQQ: '20002' }),
    ...overrides,
  }
}

test('16 个内置能力全部原生启动，零磁盘扫描 dataDir/modules，status 不含任何历史 fork/user 字段', async (t) => {
  const dir = makeTempDataDir(t)
  // 即使磁盘上残留旧 user module 文件，也绝不能扫描或加载它
  const rogueDir = join(dir, 'modules', 'rogue-user-mod')
  mkdirSync(rogueDir, { recursive: true })
  writeFileSync(join(rogueDir, 'index.mjs'), "throw new Error('must never be imported')")

  let cfg = normalize({
    ownerQQ: '10001',
    botQQ: '20002',
    bili: { enabled: true },
    imageGen: { enabled: true, provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1', apiKey: 'sk-test' },
    song: { enabled: true },
    qqApi: { enabled: true },
  })

  const host = createBuiltinFeatures({
    ctx: { on: () => () => {}, get: () => undefined, sessions: { get: () => null, flush: async () => {} } },
    core: makeStubCore({ getConfig: () => cfg }),
    getConfig: () => cfg,
    setConfig: (next) => { cfg = next },
    logger: noopLog,
    version: '3.2.1',
  })
  t.after(() => host.dispose())

  assert.equal(API_VERSION, 1)
  assert.equal(BUILTINS.length, 9)
  assert.equal(QQ_FEATURES.length, 7)

  await host.boot()
  // 幂等验证
  const genAfterBoot = host.generation()
  await host.boot()
  assert.equal(host.generation(), genAfterBoot)

  const st = host.status()
  assert.equal(st.length, 16)
  assert.equal(st.some((item) => item.id === 'rogue-user-mod'), false, '严禁扫描磁盘上的旧 user modules')

  const forbiddenKeys = ['forkedFrom', 'hasUser', 'userDir', 'community', 'safeSkipped', 'useBuiltin', 'outdated', 'fallback', 'panel', 'settings', 'defaults']
  for (const item of st) {
    assert.equal(item.running, 'builtin', `${item.id} 必须以 builtin 状态运行`)
    assert.equal(item.enabled, true, `${item.id} enabled 应为 true`)
    assert.equal(item.error, '', `${item.id} 启动不应报错`)
    for (const k of forbiddenKeys) {
      assert.equal(k in item, false, `status(${item.id}) 不应包含历史字段 ${k}`)
    }
  }
  assert.equal(host.builtinOff().size, 0)
  assert.deepEqual(host.capabilitiesOf('bili'), [])

  // 验证 16 个能力的真实业务开关控制工具可见性
  const where = { chat: { chatId: 'private:10001', kind: 'private', userId: '10001' }, level: 'full', sessionId: 's1' }
  const namesOn = new Set(host.buildTools(where).map((tl) => tl.name))
  assert.equal(namesOn.has('bili_search'), true)
  assert.equal(namesOn.has('draw_image'), true)
  assert.equal(namesOn.has('song_cover'), true)
  assert.equal(namesOn.has('qq_api_find'), true)
  assert.equal(namesOn.has('qq_get_profile'), true)

  cfg = { ...cfg, bili: { ...cfg.bili, enabled: false }, imageGen: { ...cfg.imageGen, enabled: false }, song: { ...cfg.song, enabled: false }, qqApi: { enabled: false } }
  const namesOff = new Set(host.buildTools(where).map((tl) => tl.name))
  assert.equal(namesOff.has('bili_search'), false, 'bili.enabled=false 隐藏 B 站工具')
  assert.equal(namesOff.has('draw_image'), false, 'imageGen.enabled=false 隐藏生图工具')
  assert.equal(namesOff.has('song_cover'), false, 'song.enabled=false 隐藏翻唱工具')
  assert.equal(namesOff.has('qq_api_find'), false, 'qqApi.enabled=false 隐藏 QQ API 工具')

  // 验证内置能力路由与面板鉴权标记保留在 /kith/api 根下
  assert.equal(host.hasRoute('/kith/api/bili/status'), true)
  assert.equal(host.hasRoute('/kith/api/stickers'), true)
  assert.equal(host.hasRoute('/kith/api/diary/archive/collect'), true)
  assert.equal(host.routeAccess('/kith/api/diary/archive/collect'), 'panel')
  assert.equal(host.routeAccess('/kith/api/sticker/caption-stop'), 'panel')
})

test('platforms.qq.enabled=false 时跳过 QQ 专属特性，9 个通用内置能力照常启动', async (t) => {
  makeTempDataDir(t)
  const cfg = normalize({ ownerQQ: '10001', platforms: { qq: { enabled: false } } })
  const host = createBuiltinFeatures({
    ctx: { on: () => () => {}, get: () => undefined, sessions: { get: () => null, flush: async () => {} } },
    core: makeStubCore({ getConfig: () => cfg }),
    getConfig: () => cfg,
    setConfig: () => {},
    logger: noopLog,
    version: '3.2.1',
  })
  t.after(() => host.dispose())

  await host.boot()
  for (const b of BUILTINS) assert.equal(host.has(b.id), true, `通用能力 ${b.id} 应正常启动`)
  for (const q of QQ_FEATURES) assert.equal(host.has(q.id), false, `QQ 专属特性 ${q.id} 应跳过`)
})

test('工具/规则/路由/上下文/事件/定时器/心智 offer 完整协作，dispose 彻底清理且阻止停后写入', async (t) => {
  makeTempDataDir(t)
  let cfg = normalize({ ownerQQ: '10001', debug: false })
  let disposedFlag = false
  let mindOfferRevoked = false
  let tickCount = 0
  let capturedApi = null
  const seenEvents = []

  const featureA = {
    id: 'feat-a',
    name: '能力A',
    version: '1.0.0',
    description: '测试能力 A',
    setup(api) {
      capturedApi = api
      api.tool(() => [defineTool({ name: 'alpha_tool', description: 'alpha', execute: async () => ({ ok: true }) })])
      api.rule((kind) => (kind === 'private' ? '私聊规则A' : ''))
      api.context(({ chat }) => `上下文:${chat.chatId}`)
      api.route('/feat-a/ping', () => ({ ok: true, pong: true }), { access: 'panel' })
      api.on('custom/ping', (v) => seenEvents.push(v))
      api.on('reply', (text) => `${text}!`)
      api.on('persona', (text) => `${text}+P`)
      api.on('poke', (ev) => Boolean(ev?.take))
      api.every(1000, () => { tickCount += 1 }, 'tick')
      api.mind?.offer({ id: 'a', label: 'A', needs: {}, run: async () => ({ ok: true }) })
      api.onDispose(() => { disposedFlag = true })
      return { greet: (name) => `hi:${name}` }
    },
  }

  const featureB = {
    id: 'feat-b',
    name: '能力B',
    setup(api) {
      assert.throws(() => api.route('/feat-a/ping', () => ({})), /已经被/)
      assert.throws(() => api.route('/feat-b/bad', () => ({}), { access: 'public' }), /只支持 panel/)
      return { callA: (n) => api.use('feat-a')?.greet?.(n) }
    },
  }

  const host = createBuiltinFeatures({
    ctx: {},
    core: makeStubCore({
      getConfig: () => cfg,
      mindFor: () => ({
        offer: () => () => { mindOfferRevoked = true },
      }),
    }),
    getConfig: () => cfg,
    setConfig: (next) => { cfg = next },
    logger: noopLog,
    version: '3.2.1',
    features: [featureA, featureB],
  })

  await host.boot()
  assert.equal(host.use('feat-b').callA('kith'), 'hi:kith')
  assert.deepEqual(host.rules('private'), ['私聊规则A'])
  assert.deepEqual(host.rules('social'), [])
  assert.equal(host.contextFor({ chat: { chatId: 'private:1' }, sessionId: 's' }), '上下文:private:1')
  assert.equal(host.routeAccess('/kith/api/feat-a/ping'), 'panel')
  assert.deepEqual(await host.handle('/kith/api/feat-a/ping', {}, {}), { ok: true, pong: true })
  assert.equal((await host.handle('/kith/api/unknown', {}, {})).featureOff, true)

  host.emit('custom/ping', 42)
  assert.deepEqual(seenEvents, [42])
  assert.equal(await host.filter('reply', 'hello'), 'hello!')
  assert.equal(host.filterSync('persona', 'base'), 'base+P')
  assert.equal(await host.claim('poke', { take: true }), true)
  assert.equal(await host.claim('poke', { take: false }), false)

  // addTool 扩展接缝提升 generation 并支持撤销
  const g0 = host.generation()
  const offExtra = host.addTool(() => [defineTool({ name: 'ext_tool', description: 'ext', execute: async () => ({ ok: true }) })])
  assert.ok(host.generation() > g0)
  assert.ok(host.buildTools({}).some((tl) => tl.name === 'ext_tool'))
  offExtra()
  assert.equal(host.buildTools({}).some((tl) => tl.name === 'ext_tool'), false)

  // dispose 彻底释放全部资源并阻止停后写操作与停后注册
  assert.equal(Object.keys(capturedApi).length, 22, 'FeatureApi 必须保持最小 22 成员表面')
  host.dispose()
  assert.equal(disposedFlag, true)
  assert.equal(mindOfferRevoked, true)
  assert.equal(host.has('feat-a'), false)
  assert.equal(host.hasRoute('/kith/api/feat-a/ping'), false)
  assert.equal(host.buildTools({}).length, 0)
  assert.equal(host.rules('private').length, 0)
  assert.throws(() => capturedApi.emit('custom/ping', 99), /已停止/)
  assert.throws(() => capturedApi.setConfig({ debug: true }), /已停止/)
  capturedApi.on('custom/ping', () => {})
  capturedApi.every(1000, () => { tickCount += 1 })
  capturedApi.tool(() => [defineTool({ name: 'late_tool', description: 'late', execute: async () => ({}) })])
  assert.equal(host.buildTools({}).length, 0)
  assert.equal(tickCount, 0)
})

test('旧 config.json 中的 modules / safeMode 归一化时静默忽略且不报错，compareVersions 与 scopeCoreForFeature 正常', () => {
  const cfg = normalize({
    ownerQQ: '10001',
    modules: { bili: { enabled: false, useBuiltin: true }, profile: { enabled: false } },
    safeMode: true,
    chat: { shareRecentWithModules: true },
    ext: { demo: { flag: 1 } },
  })
  assert.equal('modules' in cfg, false, '归一化后不再保留旧 modules 键')
  assert.equal('safeMode' in cfg, false, '归一化后不再保留旧 safeMode 键')
  assert.equal(cfg.chat.shareRecentWithModules, true)
  assert.deepEqual(cfg.ext, { demo: { flag: 1 } })

  assert.equal(compareVersions('1.2.0', '1.2.0-beta.1'), 0)
  assert.equal(compareVersions('1.2.0-beta.2', '1.2.0-beta.1'), 0)
  assert.equal(compareVersions('3.2.1', '3.2.0'), 1)
  assert.equal(compareVersions('3.1.9', '3.2.0'), -1)

  const scoped = scopeCoreForFeature({ hub: { sendText: () => 'ok' }, features: { secret: 1 }, modules: { secret: 2 } }, 'bili')
  assert.equal(scoped.features, undefined)
  assert.equal(scoped.modules, undefined)
  assert.equal(Object.getPrototypeOf(scoped), null)
})

test('Bridge 联动完整回归：/open/* 密钥鉴权、失败回执、ctx.get(kith) 与 DSH 全局工具及 QQ 会话屏蔽', async (t) => {
  const OWNER = '10000001'
  const BOT = '20000002'
  const dir = makeTempDataDir(t)
  const mock = await startMockOneBot({ botQQ: BOT })
  t.after(() => mock.close())

  writeFileSync(join(dir, 'config.json'), JSON.stringify({
    enabled: true,
    dryRun: false,
    setupDone: true,
    workspaceDir: join(dir, 'ws'),
    botQQ: BOT,
    ownerQQ: OWNER,
    snowluma: { wsUrl: mock.wsUrl, httpUrl: mock.httpUrl, wsToken: mock.token, httpToken: mock.token },
    allow: { private: [], groups: [] },
    merge: { enabled: false },
    voice: { autoChance: 0 },
    stickers: { autoChance: 0, react: false },
  }))

  const fake = createFakeDsh({ brain: () => ({ reply: '收到啦' }) })
  const { apply } = await import('../../src/host.js')
  const app = apply(fake.ctx)
  t.after(() => fake.dispose())
  await app.ready
  app.onebot.start()
  for (let i = 0; i < 80 && app.onebot.state !== 'connected'; i++) {
    await new Promise((r) => setTimeout(r, 50))
  }
  assert.equal(app.onebot.state, 'connected')

  const sentToOwner = () => mock.calls
    .filter((c) => c.action === 'send_private_msg' && String(c.params.user_id) === OWNER)
    .map((c) => c.params.message.filter((s) => s.type === 'text').map((s) => s.data.text).join(''))

  // 1. /open/* 鉴权与白名单
  assert.equal((await fake.call('/open/info')).json().ok, false)
  await fake.call('/save', { bridge: { http: true } })
  const token = (await fake.call('/bridge/token')).json().token
  assert.match(token, /^ab_/)
  const h = { authorization: 'Bearer ' + token }
  assert.equal((await fake.call('/open/info', null, { authorization: 'Bearer wrong' })).json().ok, false)
  const info = (await fake.call('/open/info', null, h)).json()
  assert.equal(info.ok, true)
  assert.equal(info.modules.length, 16)
  assert.equal((await fake.call('/open/send', { target: 'private:123', text: 'x' }, h)).json().ok, false)

  const sentRes = (await fake.call('/open/send', { text: '联动发的' }, h)).json()
  assert.equal(sentRes.ok, true)
  assert.equal(sentRes.delivered, true)
  assert.equal(sentToOwner().includes('联动发的'), true)

  // /open/call 调原生内置能力导出
  const callRes = (await fake.call('/open/call', { module: 'stickers', method: 'library', args: [] }, h)).json()
  assert.equal(callRes.ok, true)
  assert.equal(Array.isArray(callRes.result.items), true)
  assert.equal((await fake.call('/open/call', { module: 'nope', method: 'x' }, h)).json().ok, false)

  // 面板拿不到密钥原文，也不能从面板改写密钥
  assert.equal((await fake.call('/state')).json().config.bridge.token, '')
  await fake.call('/save', { bridge: { token: 'hack' } })
  assert.equal(app.getConfig().bridge.token, token)

  // 2. 网关拒绝时不返回已发出回执
  mock.state.failMessage = true
  try {
    const httpFail = (await fake.call('/open/send', { text: '联动失败回执' }, h)).json()
    assert.equal(httpFail.ok, false)
    assert.equal(httpFail.delivered, false)
    const svcFail = await fake.ctx.get('kith').send({ text: '联动服务失败回执' })
    assert.equal(svcFail.ok, false)
    assert.match(svcFail.message, /未确认送达/)
  } finally {
    mock.state.failMessage = false
  }

  // 3. ctx.get('kith') 服务 + DSH 全局工具挂载（含 addDshTool 接缝）与 QQ 会话屏蔽
  const svc = fake.ctx.get('kith')
  assert.ok(svc && typeof svc.send === 'function')
  assert.ok(svc.use('stickers'))
  assert.equal(fake.ctx.globalTools.size, 0, '默认不挂全局工具')

  const offDshTool = app.features.addDshTool({ name: 'ext_dsh_probe', description: '探针', execute: async () => ({ ok: true }) }, 'probe')
  t.after(offDshTool)

  await fake.call('/save', { bridge: { dshTools: true } })
  assert.equal(fake.ctx.globalTools.has('kith_qq_send'), true)
  assert.equal(fake.ctx.globalTools.has('ext_dsh_probe'), true)
  const execRes = await fake.ctx.globalTools.get('kith_qq_send').execute({ text: '从 DSH 发的' })
  assert.equal(execRes.ok, true)
  assert.equal(sentToOwner().includes('从 DSH 发的'), true)

  // 她的 QQ 会话中必须屏蔽全局联动工具
  mock.push({ post_type: 'message', message_type: 'private', user_id: Number(OWNER), message_id: 901, sender: { nickname: '管理员' }, message: [{ type: 'text', data: { text: '在吗' } }] })
  for (let i = 0; i < 60; i++) {
    const agent = [...fake.agents.values()].find((a) => String(a.preset).startsWith('kith-private'))
    if (agent?.denied?.has('kith_qq_send')) break
    await new Promise((r) => setTimeout(r, 50))
  }
  const agent = [...fake.agents.values()].find((a) => String(a.preset).startsWith('kith-private'))
  assert.equal(agent?.denied?.has('kith_qq_send'), true)

  await fake.call('/save', { bridge: { dshTools: false } })
  assert.equal(fake.ctx.globalTools.size, 0)
})
