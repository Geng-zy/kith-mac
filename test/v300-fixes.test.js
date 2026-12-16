import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEmbedClient } from '../src/mind/memory/embed-client.js'
import { createEmbeddingOps } from '../src/mind/memory/embedding-ops.js'
import { createQzoneSocial } from '../src/channels/qq/features/qzone-social/social.js'
import { createQzone } from '../src/channels/qq/features/diary/qzone.js'
import { mapMsgList } from '../src/channels/qq/qzone-parse.js'
import { createLifecycle } from '../src/mind-adapter/lifecycle.js'

test('5a: 向量接口 401/402/403 冷却熔断、仅记一条中文 warn，更新 Key 或 reset 后清除冷却', async () => {
  let now = 1_000_000
  let apiKey = 'sk-broken'
  let fetchCalls = 0
  const warns = []
  let statusToReturn = 402

  const embed = createEmbedClient({
    url: () => 'https://api.siliconflow.cn/v1',
    model: () => 'BAAI/bge-m3',
    key: () => apiKey,
    now: () => now,
    cooldownMs: 30 * 60_000,
    log: { warn: (...a) => warns.push(a.join(' ')) },
    fetch: async () => {
      fetchCalls++
      if (statusToReturn === 200) {
        return new Response(JSON.stringify({ data: [{ index: 0, embedding: [0.1, 0.2] }] }), { status: 200 })
      }
      return new Response('insufficient balance', { status: statusToReturn })
    },
  })

  // 首次返回 402 → 进入冷却，返回 null，记 1 条中文 warn
  const r1 = await embed(['测试'])
  assert.equal(r1, null)
  assert.equal(fetchCalls, 1)
  assert.equal(warns.length, 1)
  assert.match(warns[0], /402|余额/)
  assert.match(warns[0], /本地向量/)
  assert.equal(embed.inCooldown(), true)

  // 冷却期内短路返回 null，不再发网络请求，也不再刷 warn
  const r2 = await embed(['测试2'])
  assert.equal(r2, null)
  assert.equal(fetchCalls, 1)
  assert.equal(warns.length, 1)

  // embedding-ops 收到 null 时安全处理不抛 TypeError
  const ops = createEmbeddingOps({
    getThink: () => null,
    getEmbed: () => embed,
    getEmbedModel: () => 'BAAI/bge-m3',
    canEmbed: () => true,
    budget: { reserve: () => () => {} },
    vectors: { has: () => false, put: () => {} },
    row: (id) => ({ id, gist: '一条记忆' }),
    log: { debug() {}, info() {}, warn() {}, error() {} },
    estimateTokens: () => 10,
    queueJob: () => {},
    hash: () => 'h1',
  })
  assert.equal(await ops.embedEpisodes(['ep1']), 0)
  assert.equal(await ops.embedText('查一条'), null)
  assert.equal(fetchCalls, 1)

  // 更新 API Key 后自动清除冷却
  apiKey = 'sk-valid'
  statusToReturn = 200
  const r3 = await embed(['恢复了'])
  assert.deepEqual(r3, [[0.1, 0.2]])
  assert.equal(fetchCalls, 2)
  assert.equal(embed.inCooldown(), false)

  // 401 进入冷却后，显式 reset() 也可清除冷却
  statusToReturn = 401
  assert.equal(await embed(['再失败']), null)
  assert.equal(embed.inCooldown(), true)
  embed.reset()
  assert.equal(embed.inCooldown(), false)
  statusToReturn = 200
  assert.deepEqual(await embed(['重置后成功']), [[0.1, 0.2]])
})

test('5b: QQ 空间空说说列表（code:0 + msglist:null）按空列表静默跳过不刷 warn，code=-3000 给出中文登录过期提示', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'kith-qzone-5b-'))
  const prevDataDir = process.env.KITH_DATA_DIR
  process.env.KITH_DATA_DIR = tmp
  try {
    // 1) mapMsgList 直接兼容 code=0 且 msglist=null
    assert.deepEqual(mapMsgList({ code: 0, total: 0, msglist: null }), { total: 0, msglist: [] })

    const warns = []
    const debugs = []
    let mode = 'empty-gateway-error'

    const social = createQzoneSocial({
      getConfig: () => ({
        enabled: true,
        dryRun: false,
        debug: false,
        botQQ: '10001',
        ownerQQ: '20002',
        qzoneSocial: { enabled: true, replyOwn: true, commentFriends: false, like: false, friendChance: 0, ownerChance: 0, maxPerDay: 5 },
      }),
      onebot: {
        call: async (action) => {
          if (action === 'get_qzone_msg_list') {
            if (mode === 'empty-gateway-error') {
              throw new Error('QZone 响应结构异常：{"code":0,"subcode":0,"msglist":null,"total":0}')
            }
            if (mode === 'auth-expired') {
              throw new Error('qzone list failed: code=-3000 请先登录空间')
            }
          }
          return null
        },
      },
      hub: { selfId: '10001', runSystemTurn: async () => '' },
      log: {
        debug: (...a) => debugs.push(a.join(' ')),
        info() {},
        warn: (...a) => warns.push(a.join(' ')),
      },
    })

    // 空列表网关误报：正常跳过、记 debug、不刷 warn
    const res1 = await social.run({ force: true, scope: 'replies' })
    assert.equal(res1.ok, true)
    assert.equal(res1.replies, 0)
    assert.equal(warns.length, 0, '空列表不应打 warn 刷屏')
    assert.ok(debugs.some((d) => /空|msglist/.test(d)), '应记一条 debug 日志')

    // code=-3000：给出清晰中文登录态过期提示
    mode = 'auth-expired'
    const res2 = await social.run({ force: true, scope: 'replies' })
    assert.equal(res2.ok, false)
    assert.match(res2.message, /登录态已过期/)
    assert.match(warns[0], /登录态已过期/)

    // diary/qzone.js syncHistory 同样兼容 code=0 + msglist=null
    writeFileSync(join(tmp, 'diary.json'), JSON.stringify({ history: [{ tid: 't1', text: '旧说说', ok: true, at: Date.now() - 10_000 }] }))
    const diary = createQzone({
      getConfig: () => ({ enabled: true, dryRun: false, debug: false, botQQ: '10001', diary: { enabled: true } }),
      onebot: {
        call: async (action) => {
          if (action === 'get_qzone_msg_list') return { code: 0, msglist: null }
          return null
        },
      },
      hub: { runSystemTurn: async () => '' },
      log: { debug() {}, info() {}, warn() {} },
    })
    const syncRes = await diary.syncHistory()
    assert.equal(syncRes.ok, true, 'diary syncHistory 收到 code=0 且 msglist=null 时不应报格式不完整')
  } finally {
    if (prevDataDir === undefined) delete process.env.KITH_DATA_DIR
    else process.env.KITH_DATA_DIR = prevDataDir
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('5c: 启动 inferTraits 遇 no API key 时优先回退已配置模型；无回退时延迟重试一次且 close() 干净取消 timer', async () => {
  // 场景 1：默认路由报 no API key，回退 chatModels.privateDefault 立即成功，不 warn
  const calls1 = []
  const warns1 = []
  let closed1 = false
  const lc1 = createLifecycle({
    opts: {
      getConfig: () => ({
        chatModels: { privateDefault: { provider: 'deepseek', model: 'deepseek-chat' } },
      }),
      inferRetryDelayMs: 50,
    },
    log: { debug() {}, info() {}, warn: (...a) => warns1.push(a.join(' ')), error() {} },
    mind: /** @type {any} */ ({ lastOwnerMessageAt: () => 0, close() {} }),
    local: { idleCheck() {}, stop() {} },
    localEmbedding: { close() {} },
    migrateLegacy: async () => {},
    replayDeletionsAfterRestore: async () => {},
    outreach: { noteContact() {}, lastContact: () => 0 },
    resolveOwnerAbsence: () => {},
    syncPersona: () => {},
    importLegacySocial: () => {},
    inferTraits: async (o) => {
      calls1.push(o || {})
      if (!o?.model) throw new Error('Provider anthropic has no API key configured')
      return { inferred: true }
    },
    dailySnapshot: () => {},
    encodeTick: () => {},
    bodyTick: async () => {},
    innerTick: async () => {},
    inner: { abort() {} },
    drain: () => {},
    isClosed: () => closed1,
    setClosed: () => { closed1 = true },
  })

  await lc1.start()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(calls1.length, 2, '首次失败后应立即尝试 fallback 模型')
  assert.deepEqual(calls1[1].model, { provider: 'deepseek', model: 'deepseek-chat' })
  assert.equal(warns1.length, 0, '回退成功不应 warn')
  await lc1.close()

  // 场景 2：无可用回退模型，延迟重试 1 次后成功
  let calls2 = 0
  const warns2 = []
  let closed2 = false
  const lc2 = createLifecycle({
    opts: { getConfig: () => ({}), inferRetryDelayMs: 40 },
    log: { debug() {}, info() {}, warn: (...a) => warns2.push(a.join(' ')), error() {} },
    mind: /** @type {any} */ ({ lastOwnerMessageAt: () => 0, close() {} }),
    local: { idleCheck() {}, stop() {} },
    localEmbedding: { close() {} },
    migrateLegacy: async () => {},
    replayDeletionsAfterRestore: async () => {},
    outreach: { noteContact() {}, lastContact: () => 0 },
    resolveOwnerAbsence: () => {},
    syncPersona: () => {},
    importLegacySocial: () => {},
    inferTraits: async () => {
      calls2++
      if (calls2 === 1) throw new Error('no API key')
      return { inferred: true }
    },
    dailySnapshot: () => {},
    encodeTick: () => {},
    bodyTick: async () => {},
    innerTick: async () => {},
    inner: { abort() {} },
    drain: () => {},
    isClosed: () => closed2,
    setClosed: () => { closed2 = true },
  })
  await lc2.start()
  await new Promise((r) => setTimeout(r, 80))
  assert.equal(calls2, 2, '应在延迟后重试 1 次')
  assert.equal(warns2.length, 0)
  await lc2.close()

  // 场景 3：安排重试后立即 close()，timer 应被清理且不再触发重试
  let calls3 = 0
  let closed3 = false
  const lc3 = createLifecycle({
    opts: { getConfig: () => ({}), inferRetryDelayMs: 60 },
    log: { debug() {}, info() {}, warn() {}, error() {} },
    mind: /** @type {any} */ ({ lastOwnerMessageAt: () => 0, close() {} }),
    local: { idleCheck() {}, stop() {} },
    localEmbedding: { close() {} },
    migrateLegacy: async () => {},
    replayDeletionsAfterRestore: async () => {},
    outreach: { noteContact() {}, lastContact: () => 0 },
    resolveOwnerAbsence: () => {},
    syncPersona: () => {},
    importLegacySocial: () => {},
    inferTraits: async () => {
      calls3++
      throw new Error('no API key')
    },
    dailySnapshot: () => {},
    encodeTick: () => {},
    bodyTick: async () => {},
    innerTick: async () => {},
    inner: { abort() {} },
    drain: () => {},
    isClosed: () => closed3,
    setClosed: () => { closed3 = true },
  })
  await lc3.start()
  await new Promise((r) => setTimeout(r, 15))
  await lc3.close()
  await new Promise((r) => setTimeout(r, 80))
  assert.equal(calls3, 1, 'close() 后必须清理延迟重试 timer，不再触发二次调用')
})
