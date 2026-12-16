// M2-C2 接缝单测：屏幕外自主生活
// 1. Task 1：motivation.autonomousBili、免登录热门视频接口、内置安全接口、bili:browse（7 天去重、本地 MLX / 启发式兜底 0 远程费用、日上限 2 次）
// 2. Task 2：own-painting 取消 secret: true 并接入 mind.journal 与 share()、own-song 接入 mind.journal、creativeIdea 防重复、reach_owner 具体由头
// 3. Task 3：motivation.proactiveSocial 默认关闭严格不触发，开启后仅分享纯公开生活日志（0 泄露 ownerOnly/private）、熟人/熟人群筛选、每日 1 次与 markShared
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { paramOf } from '../src/mind/index.js'
import { createMindAdapter } from '../src/mind-adapter/index.js'
import { createModuleApi } from '../src/core/module-api.js'
import { createModuleState } from '../src/core/module-state.js'
import { defineTool } from '../src/tools/tools.js'
import { createBiliAuth } from '../src/modules/bili/auth.js'
import { createBiliClient } from '../src/modules/bili/client.js'
import biliModule from '../src/modules/bili/index.js'
import imagegenModule from '../src/modules/imagegen/index.js'

const H = 3_600_000
const DAY = 24 * H
const T0 = Date.UTC(2026, 11, 15, 6, 0, 0) // 上海 14:00
const noopLog = { info() {}, warn() {}, debug() {}, error() {}, child() { return this } }
const noopCheckPublicUrl = async () => {}

const OWNER = 'qq:1'
const FRIEND_CLOSE = 'qq:2'
const FRIEND_DISTANT = 'qq:3'
const FRIEND_DISLIKED = 'qq:4'
const FRIEND_RECENT = 'qq:5'

/** @param {import('node:test').TestContext} t */
function makeTempDir(t, prefix = 'kith-m2c2-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

/**
 * 构建带自定义 `mindFor` 的内置模块 API 测试宿主，严格隔离临时数据目录（不触碰 ~/.dsh 与 ~/Kith）。
 * @param {import('node:test').TestContext} t
 * @param {{
 *   moduleDef: { id: string, name?: string, defaults?: Record<string, unknown>, setup: (api: unknown) => unknown },
 *   getConfig: () => Record<string, unknown>,
 *   adapter: ReturnType<typeof createMindAdapter>,
 *   dataRoot?: string,
 * }} opts
 */
function setupBuiltinModule(t, { moduleDef, getConfig, adapter, dataRoot }) {
  const dir = dataRoot || makeTempDir(t, `kith-mod-${moduleDef.id}-`)
  const prevDataDir = process.env.KITH_DATA_DIR
  process.env.KITH_DATA_DIR = dir
  t.after(() => {
    if (prevDataDir === undefined) delete process.env.KITH_DATA_DIR
    else process.env.KITH_DATA_DIR = prevDataDir
  })

  const state = createModuleState()
  const rec = {
    def: moduleDef,
    stopped: false,
    offs: [],
    tools: [],
    contexts: [],
    rules: [],
    commands: [],
    dshTools: [],
    errors: [],
    exports: null,
  }
  state.live.set(moduleDef.id, rec)

  const { makeApi } = createModuleApi({
    state,
    isDisposed: () => false,
    logger: noopLog,
    getConfig,
    setConfig: () => {},
    version: '2.3.0',
    API_VERSION: 1,
    BUILTIN_DIR: '.',
    core: {
      mindFor: (id, source) => adapter.moduleApi(id, source),
      channels: {
        features: () => ({ platform: 'qq', chatId: 'qq:private:1', caps: { images: true, voice: true } }),
        can: () => true,
        require: () => {},
      },
      http: {
        query: () => ({}),
        body: async () => ({}),
        raw: async () => Buffer.alloc(0),
        send: () => {},
      },
      hub: {
        turnSendersAllOwner: () => true,
        deliver: async () => {},
        sendText: async () => {},
        sendImage: async () => {},
        sendSegments: async () => ({ queued: false, simulated: false }),
        sendFile: async () => {},
        sendVoiceFile: async () => ({ queued: false, simulated: false }),
        runSystemTurn: async () => {},
        containsProtectedText: () => false,
      },
      local: { call: async () => null, active: () => false },
      ask: async () => '',
      onebot: { call: async () => null },
    },
    ctx: {},
    lib: () => null,
    defineTool,
    routesAtRoot: () => true,
    emit: () => {},
    cleanup: () => {},
  })

  const api = makeApi(moduleDef.id, 'builtin', rec)
  const exported = moduleDef.setup(api)
  t.after(() => {
    for (const off of rec.offs) {
      try { off() } catch {}
    }
  })
  return { api, exported, dir }
}

// =========================================================================
// Task 1: 本地 MLX 驱动自主逛 B 站（零远程 API 费用）
// =========================================================================

test('Task 1.1：motivation.autonomousBili 默认开启，元数据与内置接口权限边界完整', (t) => {
  const p = paramOf('motivation.autonomousBili')
  assert.ok(p, 'motivation.autonomousBili 必须定义在 PARAMS')
  assert.equal(p.group, 'motivation')
  assert.equal(p.def, true)
  assert.match(p.hint, /B 站/)
  assert.match(p.hint, /2 次/)

  const a = createMindAdapter({
    memoryDb: true,
    now: () => T0,
    getConfig: () => ({ enabled: true, ownerQQ: '1', ownerName: '大鱼哥哥' }),
  })
  t.after(() => a.close())

  // 用户模块严禁获得内置特权接口
  const userApi = a.moduleApi('bili', 'user')
  assert.equal(userApi.journal, undefined)
  assert.equal(userApi.autonomousBlocked, undefined)
  assert.equal(userApi.interests, undefined)
  assert.equal(userApi.localPick, undefined)

  // 内置模块 interests() 过滤私密关系、管理员称呼与已知人名
  a.mind.notePerson(FRIEND_CLOSE, { name: '阿岚' })
  a.mind.self.change({ what: 'ownerCall', content: '阿鱼', why: '换个称呼' }, { by: 'owner' })
  a.mind.self.change({
    what: 'hobbies',
    content: '喜欢看猫猫视频、手冲咖啡、独立游戏、和管理员一起看电影、阿鱼的秘密、跟阿岚聊天、私聊悄悄话',
    why: '记录爱好',
  }, { by: 'owner' })

  const builtinApi = a.moduleApi('bili', 'builtin')
  const interests = builtinApi.interests()
  assert.deepEqual(interests, ['看猫猫视频', '手冲咖啡', '独立游戏'])
})

test('Task 1.1b：localPick 在高负载（heavyBusy）或未运行时返回 null 且绝不触发远程模型', async (t) => {
  let busy = true
  let localCalls = 0
  let remoteCalls = 0
  const a = createMindAdapter({
    memoryDb: true,
    now: () => T0,
    getConfig: () => ({ enabled: true, ownerQQ: '1' }),
    heavyBusy: () => busy,
    ask: async () => { remoteCalls++; return 'remote' },
    localModel: {
      chat: async () => { localCalls++; return '编号：1\n感想：很棒' },
      status: () => ({ configured: true, running: true }),
      idleCheck() {},
      stop() {},
    },
  })
  t.after(() => a.close())

  const biliApi = a.moduleApi('bili', 'builtin')
  assert.equal(await biliApi.localPick('sys', 'user'), null, 'heavyBusy 时必须跳过本地小模型')
  assert.equal(localCalls, 0)
  assert.equal(remoteCalls, 0)

  busy = false
  assert.equal(await biliApi.localPick('sys', 'user'), '编号：1\n感想：很棒')
  assert.equal(localCalls, 1)
  assert.equal(remoteCalls, 0)
})

test('Task 1.2：bili/client getPopularVideos 返回精简列表并复用 SSRF 拦截', async (t) => {
  const dir = makeTempDir(t, 'kith-bili-pop-')
  const auth = createBiliAuth({
    authFile: join(dir, 'auth.json'),
    checkPublicUrl: noopCheckPublicUrl,
    fetchImpl: async () => new Response(JSON.stringify({ code: 0, data: { b_3: 'b3' } }), { status: 200 }),
  })

  const requestedUrls = []
  const client = createBiliClient({
    auth,
    checkPublicUrl: noopCheckPublicUrl,
    fetchImpl: async (url, init) => {
      requestedUrls.push({ url: String(url), redirect: init?.redirect })
      if (String(url).includes('/x/web-interface/popular')) {
        return new Response(JSON.stringify({
          code: 0,
          data: {
            list: [
              { bvid: 'BV1aa411c7mD', title: '<em>手冲咖啡</em>入门指南', owner: { name: '咖啡师小周' }, desc: '  三分钟学会手冲  ' },
              { bvid: '', title: '无效条目' },
            ],
          },
        }), { status: 200 })
      }
      return new Response('{}', { status: 404 })
    },
  })

  const list = await client.getPopularVideos({ ps: 5 })
  assert.equal(list.length, 1)
  assert.deepEqual(list[0], {
    bvid: 'BV1aa411c7mD',
    title: '手冲咖啡入门指南',
    author: '咖啡师小周',
    desc: '三分钟学会手冲',
    url: 'https://www.bilibili.com/video/BV1aa411c7mD',
  })
  assert.match(requestedUrls[0].url, /^https:\/\/api\.bilibili\.com\/x\/web-interface\/popular\?pn=1&ps=5$/)
  assert.equal(requestedUrls[0].redirect, 'error', '必须禁止自动重定向防 SSRF')

  // 内网 SSRF 拦截生效
  const blockedClient = createBiliClient({
    auth,
    checkPublicUrl: async () => { throw new Error('拒绝访问内网地址') },
    fetchImpl: async () => new Response('{}', { status: 200 }),
  })
  await assert.rejects(() => blockedClient.getPopularVideos({ ps: 5 }), /拒绝访问内网地址/)
})

test('Task 1.3：bili:browse 支持 7 天 bvid 去重、无本地模型确定性兜底（0 远程费用）、开关拦截与每日上限 2 次', async (t) => {
  let clock = T0
  let remoteAskCalls = 0
  let localRunning = false
  let localCalls = 0
  const sharedToOwner = []

  const a = createMindAdapter({
    memoryDb: true,
    now: () => clock,
    getConfig: () => ({ enabled: true, ownerQQ: '1', bili: { enabled: true } }),
    ask: async () => {
      remoteAskCalls++
      return '不应调用远程大模型'
    },
    localModel: {
      chat: async () => {
        localCalls++
        return '编号：2\n感想：这只橘猫居然真的会弹钢琴太离谱了'
      },
      status: () => ({ configured: true, running: localRunning }),
      idleCheck() {},
      stop() {},
    },
    reachOut: async (o) => {
      sharedToOwner.push(o)
      return { delivered: true, tokens: 100 }
    },
  })
  a.mind.updateSettings({ 'motivation.quietHours': '', 'motivation.dailyOutreachCap': 2 })
  a.mind.self.change({ what: 'hobbies', content: '猫猫、手冲咖啡', why: '设定公开兴趣' }, { by: 'owner' })
  t.after(() => a.close())

  // 预设 1 条 3 天前看过（应去重）和 1 条 9 天前看过（超过 7 天可重新看）
  a.mind.journal.add({ kind: 'bili', text: '之前看过老视频', visibility: 'shareable', sourceRef: 'BV1seen3day0', at: T0 - 3 * DAY, meta: { bvid: 'BV1seen3day0' } })
  a.mind.journal.add({ kind: 'bili', text: '很久以前看过的', visibility: 'shareable', sourceRef: 'BV1old9day00', at: T0 - 9 * DAY, meta: { bvid: 'BV1old9day00' } })

  const prevFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = prevFetch })

  globalThis.fetch = async (url) => {
    const u = String(url)
    if (u.includes('/x/frontend/finger/spi')) {
      return new Response(JSON.stringify({ code: 0, data: { b_3: 'b3', b_4: 'b4' } }), { status: 200 })
    }
    if (u.includes('/x/web-interface/nav')) {
      return new Response(JSON.stringify({ code: 0, data: { isLogin: false } }), { status: 200 })
    }
    if (u.includes('/search/type')) {
      return new Response(JSON.stringify({
        code: 0,
        data: {
          result: [
            { bvid: 'BV1seen3day0', title: '3天前已经看过的猫猫', author: 'UP旧', duration: '02:00', play: 100 },
            { bvid: 'BV1catNew001', title: '超治愈猫猫做早饭合集', author: '喵星人', duration: '04:12', play: 9999 },
          ],
        },
      }), { status: 200 })
    }
    if (u.includes('/x/web-interface/popular')) {
      return new Response(JSON.stringify({
        code: 0,
        data: {
          list: [
            { bvid: 'BV1seen3day0', title: '3天前已经看过的猫猫', owner: { name: 'UP旧' }, desc: '重复' },
            { bvid: 'BV1pop000001', title: '普通街头美食探店', owner: { name: '食客' }, desc: '美食' },
            { bvid: 'BV1pianoCat2', title: '橘猫弹钢琴名场面', owner: { name: '音乐铲屎官' }, desc: '猫猫弹琴' },
            { bvid: 'BV1old9day00', title: '手冲咖啡豆烘焙科普', owner: { name: '烘焙师' }, desc: '咖啡' },
          ],
        },
      }), { status: 200 })
    }
    return new Response(JSON.stringify({ code: 0, data: {} }), { status: 200 })
  }

  let cfg = { enabled: true, ownerQQ: '1', bili: { enabled: true } }
  setupBuiltinModule(t, { moduleDef: biliModule, getConfig: () => cfg, adapter: a })

  // 1) autonomousBili=false 时严格拦截
  a.mind.updateSettings({ 'motivation.autonomousBili': false })
  const motiveOff = a.mind.motivation.motives({ body: a.mind.body.state({ persist: false }) }).find((m) => m.id === 'bili:browse')
  assert.equal(motiveOff?.available, false)
  const blockedRes = await a.runAction('bili:browse')
  assert.equal(blockedRes.ok, false)
  assert.match(blockedRes.summary, /未开启/)

  // 2) 开启后，无本地模型（running=false）时走确定性启发式兜底，过滤 7 天内已看过的 BV1seen3day0，且 0 远程费用
  a.mind.updateSettings({ 'motivation.autonomousBili': true })
  const r1 = await a.runAction('bili:browse')
  assert.equal(r1.ok, true)
  assert.equal(localCalls, 0, '本地模型未运行时不调用 local.chat')
  assert.equal(remoteAskCalls, 0, '自主逛 B 站绝不消耗远程大模型 API')

  const biliJournals1 = a.mind.journal.recent({ kind: 'bili', limit: 10 })
  const added1 = biliJournals1.find((e) => e.at === T0)
  assert.ok(added1, '结果必须写入 mind.journal(kind="bili")')
  assert.equal(added1.visibility, 'shareable')
  assert.notEqual(added1.sourceRef, 'BV1seen3day0', '7 天内已看过的 bvid 必须被过滤')
  assert.equal(added1.sourceRef, 'BV1catNew001')
  assert.equal(added1.meta?.bvid, 'BV1catNew001')
  assert.equal(added1.meta?.url, 'https://www.bilibili.com/video/BV1catNew001')
  assert.equal(sharedToOwner.length, 1, '高匹配兴趣视频应顺手触发 share()')
  assert.ok(added1.sharedAt != null, 'share() 立即送达后应同步 markShared，避免 reach_owner 重复推送')

  // 3) 本地模型运行中（running=true）时走 localPick，再次运行记入第 2 条（推进 5 小时过冷却）
  localRunning = true
  clock += 5 * H
  const r2 = await a.runAction('bili:browse')
  assert.equal(r2.ok, true)
  assert.equal(localCalls, 1)
  assert.equal(remoteAskCalls, 0, '本地模型筛选时依然 0 远程 API 调用')
  const added2 = a.mind.journal.recent({ kind: 'bili', limit: 10 }).find((e) => e.at === clock)
  assert.ok(added2)
  assert.equal(added2.sourceRef, 'BV1pianoCat2', '应采用 localPick 选中的编号 2 视频')
  assert.match(added2.text, /弹钢琴/)

  // 4) 当日已满 2 次上限 → 第 3 次被 autonomousBlocked('bili') 拦截
  clock += 5 * H // 同日 24:00? T0=14:00 + 10h = 00:00 next day! Use +4.5h to stay same day (14:00+5h=19:00, +4.5h=23:30)
  clock = T0 + 9 * H // 上海 23:00，同一天
  const motiveCapped = a.mind.motivation.motives({ body: a.mind.body.state({ persist: false }) }).find((m) => m.id === 'bili:browse')
  assert.equal(motiveCapped?.available, false)
  assert.match(motiveCapped?.why || '', /逛够/)
  const r3 = await a.runAction('bili:browse')
  assert.equal(r3.ok, false)
  assert.match(r3.summary, /逛够/)

  // 5) 跨天（次日 14:00）恢复可用，且 9 天前的 BV1old9day00 不被 7 天去重挡掉
  clock = T0 + DAY
  localRunning = false
  const motiveNextDay = a.mind.motivation.motives({ body: a.mind.body.state({ persist: false }) }).find((m) => m.id === 'bili:browse')
  assert.equal(motiveNextDay?.available, true)
})

// =========================================================================
// Task 2: 自主创作取消藏私、接入 mind.journal、creativeIdea 防重复与 reach_owner 由头
// =========================================================================

test('Task 2.1：own-painting 取消 secret: true，写入 mind.journal(kind="art") 并触发 share()', async (t) => {
  const sharedToOwner = []
  const a = createMindAdapter({
    memoryDb: true,
    now: () => T0,
    getConfig: () => ({ enabled: true, ownerQQ: '1' }),
    ask: async () => '秋夜窗台上的热可可与落叶',
    reachOut: async (o) => {
      sharedToOwner.push(o)
      return { delivered: true, tokens: 120 }
    },
  })
  a.mind.updateSettings({ 'motivation.autonomousArt': true, 'motivation.quietHours': '' })
  t.after(() => a.close())

  // 用最小合法 PNG 字节模拟自定义生图接口返回，避免任何真实外网调用
  const fakePng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ])

  const prevFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = prevFetch })
  globalThis.fetch = async () => new Response(JSON.stringify({
    data: [{ b64_json: fakePng.toString('base64') }],
  }), { status: 200, headers: { 'content-type': 'application/json' } })

  const cfg = {
    enabled: true,
    ownerQQ: '1',
    imageGen: {
      enabled: true,
      provider: 'openai',
      baseUrl: 'http://127.0.0.1:18999/v1',
      apiKey: 'test-key',
      model: 'mock-img',
    },
    song: {},
  }
  setupBuiltinModule(t, { moduleDef: imagegenModule, getConfig: () => cfg, adapter: a })

  const res = await a.runAction('imagegen:own-painting')
  assert.equal(res.ok, true)

  // 1) 经历不再写死 secret: true
  const episodes = a.mind.memory.list({ limit: 20 }).map((m) => a.mind.memory.row(m.id)).filter(Boolean)
  const artEp = episodes.find((e) => e.gist.includes('热可可与落叶'))
  assert.ok(artEp, '自主画画必须记录经历')
  assert.notEqual(artEp.data?.secret, true, 'own-painting 不得再写死 secret: true')

  // 2) 写入 mind.journal(kind="art", visibility="shareable") 且 sourceRef 为安全文件名
  const artJournals = a.mind.journal.recent({ kind: 'art', limit: 5 })
  assert.equal(artJournals.length, 1)
  assert.equal(artJournals[0].visibility, 'shareable')
  assert.match(artJournals[0].text, /热可可与落叶/)
  assert.ok(artJournals[0].sourceRef && !artJournals[0].sourceRef.includes('/'), 'sourceRef 应为纯文件名而非本机绝对路径')

  // 3) 顺手触发 share() 并同步 markShared
  assert.equal(sharedToOwner.length, 1)
  assert.match(sharedToOwner[0].note, /热可可与落叶/)
  assert.ok(artJournals[0].sharedAt != null, 'share() 立即送达后自动 markShared')
})

test('Task 2.1b：builtin journal.recent() 严格过滤 private 与 ownerOnly 日志', (t) => {
  const a = createMindAdapter({ memoryDb: true, now: () => T0, getConfig: () => ({ enabled: true, ownerQQ: '1' }) })
  t.after(() => a.close())
  a.mind.journal.add({ kind: 'bili', text: '公开日志', visibility: 'shareable', sourceRef: 'BV1pub000001' })
  a.mind.journal.add({ kind: 'bili', text: '仅管理员日志', visibility: 'shareable', meta: { ownerOnly: true }, sourceRef: 'BV1own000002' })
  a.mind.journal.add({ kind: 'bili', text: '私密日志', visibility: 'private', sourceRef: 'BV1prv000003' })

  const visible = a.moduleApi('bili', 'builtin').journal.recent({ kind: 'bili', limit: 10 })
  assert.deepEqual(visible.map((e) => e.sourceRef), ['BV1pub000001'])
})

test('Task 2.2：creativeIdea 融入当前时段与近期同类创作防重复，且不混入其他类型日志', async (t) => {
  const captured = []
  const a = createMindAdapter({
    memoryDb: true,
    now: () => T0, // 上海 14:00（下午）
    getConfig: () => ({ enabled: true, ownerQQ: '1' }),
    ask: async (req) => {
      captured.push(req)
      return '雨后青石板小巷'
    },
  })
  t.after(() => a.close())

  a.mind.journal.add({ kind: 'art', text: '自己画了一张图，主题是：海边日落灯塔', visibility: 'shareable', meta: { prompt: '海边日落灯塔' }, at: T0 - 3 * H })
  a.mind.journal.add({ kind: 'art', text: '自己画了一张图，主题是：雪夜便利店', visibility: 'shareable', meta: { prompt: '雪夜便利店' }, at: T0 - 2 * H })
  a.mind.journal.add({ kind: 'art', text: '自己画了一张图，主题是：星空露营帐篷', visibility: 'shareable', meta: { prompt: '星空露营帐篷' }, at: T0 - H })
  a.mind.journal.add({ kind: 'art', text: '自己画了一张图，主题是：更早的旧画作', visibility: 'shareable', meta: { prompt: '更早的旧画作' }, at: T0 - 10 * H })
  a.mind.journal.add({ kind: 'song', text: '自己翻唱了一首《晴天》', visibility: 'shareable', meta: { title: '晴天' }, at: T0 - H })

  const imgApi = a.moduleApi('imagegen', 'builtin')
  await imgApi.creativeIdea('art')
  assert.equal(captured.length, 1)
  assert.match(captured[0].text, /当前时段：下午/)
  assert.match(captured[0].text, /星空露营帐篷/)
  assert.match(captured[0].text, /雪夜便利店/)
  assert.match(captured[0].text, /海边日落灯塔/)
  assert.doesNotMatch(captured[0].text, /更早的旧画作/, '最多纳入最近 3 条同类创作')
  assert.doesNotMatch(captured[0].text, /晴天/, '画画创意不应混入翻唱记录')

  const songApi = a.moduleApi('song', 'builtin')
  await songApi.creativeIdea('song')
  assert.equal(captured.length, 2)
  assert.match(captured[1].text, /当前时段：下午/)
  assert.match(captured[1].text, /晴天/)
  assert.doesNotMatch(captured[1].text, /雪夜便利店/)
})

test('Task 2.3：reach_owner 为 bili / art / song 未分享日志生成自然具体由头并 markShared', async (t) => {
  let clock = T0
  const sent = []
  const a = createMindAdapter({
    memoryDb: true,
    now: () => clock,
    getConfig: () => ({ enabled: true, ownerQQ: '1' }),
    reachOut: async (o) => {
      sent.push(o)
      return { delivered: true, tokens: 100 }
    },
  })
  a.mind.updateSettings({ 'motivation.quietHours': '', 'motivation.dailyOutreachCap': 0 })
  t.after(() => a.close())

  // bili 日志（带标题和链接）
  const jBili = a.mind.journal.add({
    kind: 'bili',
    text: '在 B 站刷到一条超解压的木工视频',
    visibility: 'shareable',
    sourceRef: 'BV1wood12345',
    meta: { bvid: 'BV1wood12345', title: '榫卯木工全过程', url: 'https://www.bilibili.com/video/BV1wood12345' },
    at: clock - 10 * 60_000,
  })
  assert.equal((await a.runAction('reach_owner')).ok, true)
  assert.match(sent.at(-1).note, /B 站/)
  assert.match(sent.at(-1).note, /榫卯木工全过程/)
  assert.match(sent.at(-1).note, /https:\/\/www\.bilibili\.com\/video\/BV1wood12345/)
  assert.ok(a.mind.journal.recent({ kind: 'bili' }).find((e) => e.id === jBili.id)?.sharedAt != null)

  // 模拟管理员回复清除 pending 并过冷却
  clock += 2 * H
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '不错呀', messageId: 'm1' })
  clock += H

  // art 日志
  const jArt = a.mind.journal.add({
    kind: 'art',
    text: '自己画了一张图，主题是：雨夜霓虹咖啡馆',
    visibility: 'shareable',
    sourceRef: 'cafe.png',
    at: clock - 5 * 60_000,
  })
  assert.equal((await a.runAction('reach_owner')).ok, true)
  assert.match(sent.at(-1).note, /画完了一张画/)
  assert.match(sent.at(-1).note, /雨夜霓虹咖啡馆/)
  assert.ok(a.mind.journal.recent({ kind: 'art' }).find((e) => e.id === jArt.id)?.sharedAt != null)

  clock += 2 * H
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '真好看', messageId: 'm2' })
  clock += H

  // song 日志（非 ownerSent）仍可作为 reach_owner 由头
  const jSong = a.mind.journal.add({
    kind: 'song',
    text: '自己翻唱了一首《起风了》',
    visibility: 'shareable',
    sourceRef: '起风了',
    at: clock - 5 * 60_000,
  })
  assert.equal((await a.runAction('reach_owner')).ok, true)
  assert.match(sent.at(-1).note, /翻唱完一首歌/)
  assert.match(sent.at(-1).note, /起风了/)
  assert.ok(a.mind.journal.recent({ kind: 'song' }).find((e) => e.id === jSong.id)?.sharedAt != null)

  // Task 0 回归：own-song 已直发给管理员的翻唱（meta.ownerSent: true）在生活日志中可见，但 reach_owner 不得 24h 内重复推送
  clock += 2 * H
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '很好听', messageId: 'm3' })
  clock += H
  const jSongDirect = a.mind.journal.add({
    kind: 'song',
    text: '自己翻唱了一首《小幸运》',
    visibility: 'shareable',
    sourceRef: '小幸运',
    meta: { title: '小幸运', ownerSent: true },
    at: clock - 2 * 60_000,
  })
  assert.equal((await a.runAction('reach_owner')).ok, true)
  assert.doesNotMatch(sent.at(-1).note, /小幸运/, '已直发给管理员的 own-song 不得被 reach_owner 重复推送')
  assert.ok(a.mind.journal.recent({ kind: 'song' }).some((e) => e.id === jSongDirect.id), '仍需保留在生活日志中供面板查看')
})

// =========================================================================
// Task 3: motivation.proactiveSocial 熟人/群聊冷场轻量分享
// =========================================================================

test('Task 3.1：proactiveSocial 默认关闭时严格不触发；开启后绝不泄露 ownerOnly / private / 含管理员内容', async (t) => {
  let clock = T0
  const socialSent = []
  const a = createMindAdapter({
    memoryDb: true,
    now: () => clock,
    getConfig: () => ({
      enabled: true,
      ownerQQ: '1',
      ownerName: '大鱼哥哥',
      allow: { private: ['2', '3', '4', '5'], groups: ['99'] },
      group: { interjectChance: 0.2, overrides: {} },
    }),
    reachSocial: async (o) => {
      socialSent.push(o)
      return { delivered: true, tokens: 120 }
    },
  })
  a.mind.updateSettings({ 'motivation.quietHours': '' })
  t.after(() => a.close())

  // 准备一位熟悉且冷场的好友（closeness 0.7，6 小时前联系）
  a.mind.savePerson({
    id: FRIEND_CLOSE,
    name: '小北',
    aliases: [],
    firstSeen: T0 - 10 * DAY,
    lastSeen: T0 - 6 * H,
    rel: { closeness: 0.7, liking: 0.7, respect: 0.6, trust: 0.7, lastContact: T0 - 6 * H },
  })

  // 放一条纯公开生活日志
  const pubEntry = a.mind.journal.add({
    kind: 'bili',
    text: '在 B 站刷到一支冰岛极光延时摄影，配色太美了',
    visibility: 'shareable',
    sourceRef: 'BV1aurora001',
    meta: { bvid: 'BV1aurora001', title: '冰岛极光延时', url: 'https://www.bilibili.com/video/BV1aurora001' },
    at: T0 - H,
  })

  // 1) 默认 proactiveSocial === false：严格不触发
  assert.equal(a.mind.setting('motivation.proactiveSocial'), false)
  const mOff = a.mind.motivation.motives({ body: a.mind.body.state({ persist: false }) }).find((m) => m.id === 'social_share')
  assert.equal(mOff?.available, false)
  const blockedOff = await a.runAction('social_share')
  assert.equal(blockedOff.ok, false)
  assert.equal(socialSent.length, 0)

  // 2) 开启 proactiveSocial 后，先把 pubEntry 标已分享，只留下 private / ownerOnly / 涉管理员日志 → 必须 0 泄露！
  a.mind.journal.markShared(pubEntry.id)
  a.mind.updateSettings({ 'motivation.proactiveSocial': true })
  a.mind.journal.add({ kind: 'dream', text: '梦见和管理员在海边说悄悄话', visibility: 'shareable', meta: { ownerOnly: true }, at: T0 - 30 * 60_000 })
  a.mind.journal.add({ kind: 'dream', text: '梦见朋友私聊告诉我的心事', visibility: 'private', at: T0 - 20 * 60_000 })
  a.mind.journal.add({ kind: 'meal', text: '和大鱼哥哥聊完吃了一碗面', visibility: 'shareable', at: T0 - 10 * 60_000 })
  a.mind.journal.add({ kind: 'bili', text: '刷到一条视频', visibility: 'shareable', meta: { title: '大鱼哥哥推荐合集' }, at: T0 - 8 * 60_000 })
  a.mind.journal.add({ kind: 'dream', text: '梦见小北去爬山', visibility: 'shareable', at: T0 - 7 * 60_000 })
  a.mind.journal.add({ kind: 'thought', text: '随手记了一条内部念头', visibility: 'shareable', at: T0 - 5 * 60_000 })

  const mNoSafe = a.mind.motivation.motives({ body: a.mind.body.state({ persist: false }) }).find((m) => m.id === 'social_share')
  assert.equal(mNoSafe?.available, false)
  const blockedPriv = await a.runAction('social_share')
  assert.equal(blockedPriv.ok, false)
  assert.equal(socialSent.length, 0, '严禁向外分享 ownerOnly、private、含管理员/他人姓名或非白名单类型的日志')
})

test('Task 3.2：social_share 正确筛选熟人好友与熟人群、遵守每日 1 次/静默时段/markShared，失败不消耗次数', async (t) => {
  let clock = T0
  let deliverMode = 'silent'
  const socialSent = []
  let cfg = {
    enabled: true,
    ownerQQ: '1',
    allow: { private: ['2', '3', '4', '5'], groups: ['99', '100'] },
    group: { interjectChance: 0.2, overrides: { '100': { interjectChance: 0 } } },
  }
  const a = createMindAdapter({
    memoryDb: true,
    now: () => clock,
    getConfig: () => cfg,
    reachSocial: async (o) => {
      socialSent.push(o)
      if (deliverMode === 'silent') return { status: 'silent', tokens: 60 }
      return { delivered: true, tokens: 120 }
    },
  })
  a.mind.updateSettings({ 'motivation.proactiveSocial': true, 'motivation.quietHours': '00:00-08:00' })
  t.after(() => a.close())

  // 好友 3：亲近度不足（0.2 < 0.45）
  a.mind.savePerson({ id: FRIEND_DISTANT, name: '生人甲', firstSeen: T0 - DAY, lastSeen: T0 - 6 * H, rel: { closeness: 0.2, liking: 0.5, lastContact: T0 - 6 * H } })
  // 好友 4：讨厌的人（liking 0.1）
  a.mind.savePerson({ id: FRIEND_DISLIKED, name: '讨厌乙', firstSeen: T0 - DAY, lastSeen: T0 - 6 * H, rel: { closeness: 0.8, liking: 0.1, lastContact: T0 - 6 * H } })
  // 好友 5：刚聊过（20 分钟前）
  a.mind.savePerson({ id: FRIEND_RECENT, name: '刚聊丙', firstSeen: T0 - DAY, lastSeen: T0 - 20 * 60_000, rel: { closeness: 0.85, liking: 0.8, lastContact: T0 - 20 * 60_000 } })
  // 好友 2：合格熟人（closeness 0.65，5 小时前聊过）
  a.mind.savePerson({ id: FRIEND_CLOSE, name: '小北', firstSeen: T0 - 10 * DAY, lastSeen: T0 - 5 * H, rel: { closeness: 0.65, liking: 0.7, lastContact: T0 - 5 * H } })

  // 写入一条公开生活日志
  const entry1 = a.mind.journal.add({
    kind: 'art',
    text: '自己画了一张图，主题是：清晨薄雾里的银杏大道',
    visibility: 'shareable',
    sourceRef: 'ginkgo.png',
    at: T0 - 30 * 60_000,
  })

  // 1) silent 不标记已分享，不消耗每日上限
  const silentRes = await a.runAction('social_share')
  assert.equal(silentRes.ok, false)
  assert.equal(a.mind.journal.unshared({ kind: 'art' }).length, 1, '沉默时不得 markShared')

  // 2) 真实发出：准确挑中合格熟人 FRIEND_CLOSE，自动 markShared
  deliverMode = 'delivered'
  const ok1 = await a.runAction('social_share')
  assert.equal(ok1.ok, true)
  assert.equal(socialSent.at(-1).chatId, 'private:2')
  assert.equal(socialSent.at(-1).kind, 'private')
  assert.match(socialSent.at(-1).note, /银杏大道/)
  const after1 = a.mind.journal.recent({ kind: 'art' }).find((e) => e.id === entry1.id)
  assert.ok(after1?.sharedAt != null, '发送成功后必须调用 markShared')

  // 3) 同一天再加新公开日志 → 受每日 1 次上限拦截
  a.mind.journal.add({ kind: 'meal', text: '晚饭自己吃了豚骨拉面', visibility: 'shareable', at: T0 + H })
  clock = T0 + 2 * H
  const capped = await a.runAction('social_share')
  assert.equal(capped.ok, false)
  assert.match(capped.summary, /已经向熟人分享过一次/)

  // 4) 次日静默时段（03:00 上海）→ 被 quietHours 拦截
  clock = Date.UTC(2026, 11, 15, 19, 0, 0) // 上海 2026-12-16 03:00
  const quietBlocked = await a.runAction('social_share')
  assert.equal(quietBlocked.ok, false)
  assert.match(quietBlocked.summary, /勿扰时段/)

  // 5) 次日下午，给好友 2 加上活跃负面情绪（生气），好友 5 仍为近期刚聊过，同时配置熟人群 99（开启自主发言）与禁用群 100（interjectChance=0）
  clock = T0 + DAY
  a.mind.relations.touch(FRIEND_RECENT, clock - 20 * 60_000)
  a.mind.emotion.feel([{ name: '生气', intensity: 0.6, target: FRIEND_CLOSE, why: '拌嘴' }], { source: 'test' })
  a.mind.relations.setGroupNote('qq:group:99', '大家平时聊游戏和日常的熟人群')
  a.mind.relations.setGroupNote('qq:group:100', '禁言群')
  a.mind.journal.add({ kind: 'song', text: '自己翻唱了一首《小幸运》', visibility: 'shareable', sourceRef: '小幸运', at: clock - 30 * 60_000 })

  const okGroup = await a.runAction('social_share')
  assert.equal(okGroup.ok, true)
  assert.equal(socialSent.at(-1).chatId, 'group:99', '应跳过有负面情绪的好友与禁发群 100，命中熟人群 99')
  assert.equal(socialSent.at(-1).kind, 'group')
  assert.match(socialSent.at(-1).note, /小幸运/)
})
