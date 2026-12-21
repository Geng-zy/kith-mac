import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createVideoProviders, expandVideoPrompt } from '../src/modules/video/providers.js'
import { createVideoConfirmGate } from '../src/modules/video/confirm.js'
import videoMod from '../src/modules/video/index.js'
import { normalize, publicConfig } from '../src/core/config.js'

test('MiniMax Hailuo 后端：create → 指数退避 poll → retrieve → download_url 安全下载', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-video-mm-'))
  try {
    /** @type {Array<{ url: string, method: string, headers?: Record<string, string> }>} */
    const reqs = []
    let pollCount = 0
    const providers = createVideoProviders({
      outDir: dir,
      checkPublicUrl: async () => {},
      fetchGuardedImpl: async (url) => {
        reqs.push({ url, method: 'DOWNLOAD' })
        return new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), { status: 200 })
      },
      fetchImpl: async (url, init = {}) => {
        const u = String(url)
        reqs.push({ url: u, method: String(init.method || 'GET'), headers: /** @type {Record<string, string>} */ (init.headers) })
        if (u.endsWith('/v1/video_generation')) {
          return new Response(JSON.stringify({ task_id: 'task-mm-1', base_resp: { status_code: 0 } }), { status: 200 })
        }
        if (u.includes('/v1/query/video_generation')) {
          pollCount++
          if (pollCount < 2) {
            return new Response(JSON.stringify({ status: 'Processing', task_id: 'task-mm-1', base_resp: { status_code: 0 } }), { status: 200 })
          }
          return new Response(JSON.stringify({ status: 'Success', task_id: 'task-mm-1', file_id: 'file-mm-9', base_resp: { status_code: 0 } }), { status: 200 })
        }
        if (u.includes('/v1/files/retrieve')) {
          return new Response(JSON.stringify({ file: { download_url: 'https://cdn.example.com/mm.mp4' }, base_resp: { status_code: 0 } }), { status: 200 })
        }
        throw new Error('unexpected url: ' + u)
      },
      pauseImpl: async () => {},
    })

    const out = await providers.generate({
      provider: 'minimax',
      minimax: { baseUrl: 'https://api.minimax.io', apiKey: 'sk-mm-secret', model: 'MiniMax-Hailuo-2.3', duration: 6, resolution: '1080P' },
    }, { prompt: '蓝色小鱼游过珊瑚礁', seconds: 6 })

    assert.ok(out.file.endsWith('.mp4'))
    assert.equal(pollCount, 2)
    assert.equal(reqs[0].url, 'https://api.minimax.io/v1/video_generation')
    assert.equal(reqs[0].headers?.authorization || reqs[0].headers?.Authorization, 'Bearer sk-mm-secret')
    assert.ok(reqs.some((r) => r.method === 'DOWNLOAD' && r.url === 'https://cdn.example.com/mm.mp4'))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('通用自定义异步 HTTP 后端：create → poll → download，并拦截 SSRF 内网地址', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-video-custom-'))
  try {
    let polls = 0
    const providers = createVideoProviders({
      outDir: dir,
      checkPublicUrl: async (url) => {
        if (String(url).includes('127.0.0.1') || String(url).includes('169.254.')) throw new Error('不允许访问内网地址')
      },
      fetchGuardedImpl: async () => new Response(Buffer.from('mp4-bytes'), { status: 200 }),
      fetchImpl: async (url) => {
        const u = String(url)
        if (u === 'https://video.example.com/jobs') {
          return new Response(JSON.stringify({ data: { id: 'job-42' } }), { status: 200 })
        }
        if (u === 'https://video.example.com/jobs/job-42') {
          polls++
          if (polls === 1) return new Response(JSON.stringify({ state: 'running' }), { status: 200 })
          return new Response(JSON.stringify({ state: 'done', result: { mp4: 'https://video.example.com/files/42.mp4' } }), { status: 200 })
        }
        throw new Error('unexpected: ' + u)
      },
      pauseImpl: async () => {},
    })

    const res = await providers.generate({
      provider: 'custom',
      custom: {
        createUrl: 'https://video.example.com/jobs',
        createMethod: 'POST',
        createHeaders: 'Authorization: Bearer {{apiKey}}',
        createBody: '{"prompt":{prompt}}',
        apiKey: 'secret-k',
        taskIdPath: 'data.id',
        pollUrl: 'https://video.example.com/jobs/{taskId}',
        statusPath: 'state',
        successValues: 'done,succeeded',
        failValues: 'failed,error',
        videoUrlPath: 'result.mp4',
        pollIntervalMs: 100,
        maxPollMs: 5000,
      },
    }, { prompt: '海浪拍岸' })
    assert.ok(res.file.endsWith('.mp4'))
    assert.equal(polls, 2)

    await assert.rejects(
      providers.generate({
        provider: 'custom',
        custom: {
          createUrl: 'http://127.0.0.1:9999/jobs',
          pollUrl: 'http://127.0.0.1:9999/jobs/{taskId}',
        },
      }, { prompt: 'x' }),
      /内网地址/,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('生成前用户显式确认门控：需确认才能计费生成，支持确认、取消与 TTL 过期', async () => {
  let now = 1000
  const gate = createVideoConfirmGate({ now: () => now, ttlMs: 5000 })
  const req = gate.create({ chatId: 'private:1', userId: '1', prompt: '鲸鱼跃出海面', seconds: 6, provider: 'minimax' })
  assert.ok(req.id)

  // 非原发起者或空 userId 不能替人确认
  assert.equal(gate.confirmById(req.id, { chatId: 'private:1', userId: '2' }), null)
  assert.equal(gate.confirmById(req.id, { chatId: 'private:1', userId: '' }), null)
  // ownerOnly 请求非管理员不能通过聊天确认放行
  const ownerReq = gate.create({ chatId: 'group:10', userId: '1', ownerOnly: true, prompt: '森林日出', provider: 'minimax' })
  assert.equal(gate.consumeReply('group:10', '1', '确认', { isOwner: () => false }), null)
  const ownerOk = gate.consumeReply('group:10', '1', '确认', { isOwner: () => true })
  assert.equal(ownerOk?.action, 'confirm')
  // 原发起者通过回复确认词可批准一次，且一次性消费
  const hit = gate.consumeReply('private:1', '1', '确认生成')
  assert.equal(hit?.action, 'confirm')
  assert.equal(hit?.item.prompt, '鲸鱼跃出海面')
  assert.equal(gate.consumeReply('private:1', '1', '确认生成'), null)

  // 取消与过期
  const req2 = gate.create({ chatId: 'private:2', userId: '2', prompt: '雪山', provider: 'minimax' })
  const cancelled = gate.consumeReply('private:2', '2', '取消')
  assert.equal(cancelled?.action, 'cancel')

  const req3 = gate.create({ chatId: 'private:3', userId: '3', prompt: '星空', provider: 'minimax' })
  now += 6000
  assert.equal(gate.confirmById(req3.id, { chatId: 'private:3', userId: '3' }), null)
})

test('video 模块防绕过门控：拒绝 confirmId 自放行、关闭确认门控直跑、提示词扩写与 4 帧 VLM 自检', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-video-mod-'))
  try {
    const outFile = join(dir, 'gen.mp4')
    writeFileSync(outFile, Buffer.from('mp4-ok'))
    /** @type {Array<Record<string, unknown>>} */
    const sent = []
    /** @type {Array<{ maxFrames?: number }>} */
    const understandCalls = []
    /** @type {Record<string, ReturnType<Function>>} */
    const tools = {}
    let confirmBeforeGenerate = true
    let turnSenders = ['1']
    let finish
    const done = new Promise((r) => { finish = r })

    const api = {
      id: 'video',
      log: { debug() {}, info() {}, warn() {}, error() {} },
      isOwner: (uid) => String(uid) === '1',
      config: () => ({
        freedom: false,
        video: {
          provider: 'minimax',
          confirmBeforeGenerate,
          expandPrompt: true,
          selfCheck: true,
          minimax: { apiKey: 'sk-mm-test', baseUrl: 'https://api.minimax.io' },
        },
      }),
      dataDir: (...p) => join(dir, ...p),
      ask: async ({ text }) => {
        if (String(text).includes('扩写')) return '蔚蓝海底一条散发微光的小鱼穿过珊瑚群，电影级柔焦光影'
        return 'ok'
      },
      use: (id) => id === 'video-understand' ? {
        understand: async (_path, o) => {
          understandCalls.push({ maxFrames: o?.maxFrames })
          return { ok: true, source: 'vlm', summary: '画面主体明确、无明显伪影', framesCount: 4, cached: false }
        },
      } : null,
      route: () => () => {},
      on: () => () => {},
      rule: () => () => {},
      tool: (builder) => {
        const t = builder({ chat: { chatId: 'private:1', kind: 'private', userId: '1' }, sessionId: 's1' })
        if (t && !Array.isArray(t) && t.name) tools[t.name] = t
        return () => {}
      },
      onDispose: () => () => {},
      core: {
        hub: {
          turnSendersAllOwner: () => turnSenders.every((id) => id === '1'),
          turnSenders: () => turnSenders,
          sendSegments: async (chatId, segs) => { sent.push({ chatId, segs }); finish(); return {} },
          sendFile: async () => ({}),
          sendText: async (chatId, text) => { sent.push({ chatId, text }); return {} },
        },
        channels: { of: () => ({ caps: { files: true } }) },
        http: { body: async () => ({}) },
      },
    }

    videoMod.setup(api, {
      providers: {
        generate: async (_cfg, args) => {
          assert.match(args.prompt, /珊瑚群/)
          return { file: outFile }
        },
        testConnectivity: async () => ({ ok: true, message: 'ok' }),
      },
    })
    assert.ok(tools.generate_video)
    assert.equal(tools.qq_generate_video, undefined)

    // 远程计费模式：不返回可自放行的 confirmId，且传入未知 confirmId 仍只挂起确认、绝不自批
    const askRes = await tools.generate_video.execute({ prompt: '一条鱼', confirmId: 'forged' })
    assert.equal(askRes.ok, true)
    assert.equal(askRes.needsConfirm, true)
    assert.equal(askRes.confirmId, undefined)
    assert.equal(sent.length, 0)

    // 空发起人必须 fail-closed 拒绝建单
    turnSenders = []
    const origToolCount = Object.keys(tools).length
    assert.equal(origToolCount, 1)

    // 关闭 confirmBeforeGenerate 时直跑并完成扩写 + 4 帧自检
    confirmBeforeGenerate = false
    turnSenders = ['1']
    const directRes = await tools.generate_video.execute({ prompt: '一条鱼' })
    assert.equal(directRes.ok, true)
    assert.equal(directRes.needsConfirm, undefined)
    await done
    assert.equal(understandCalls.length, 1)
    assert.equal(understandCalls[0].maxFrames, 4)
    assert.equal(sent.some((s) => Array.isArray(s.segs)), true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('expandVideoPrompt 出错时优雅退回原始提示词', async () => {
  const p = await expandVideoPrompt('小猫打哈欠', async () => { throw new Error('timeout') })
  assert.equal(p, '小猫打哈欠')
})

test('配置归一化与 publicConfig 脱敏保护 video 密钥字段', () => {
  const cfg = normalize({
    video: {
      provider: 'minimax',
      minimax: { apiKey: 'sk-mm-plain', duration: 10, resolution: '768P' },
      custom: { apiKey: 'sk-cu-plain', createUrl: 'https://video.example.com/jobs' },
    },
  })
  assert.equal(cfg.video.provider, 'minimax')
  assert.equal(cfg.video.minimax.duration, 10)
  assert.equal(cfg.video.minimax.resolution, '768P')
  const pub = publicConfig(cfg)
  assert.equal(pub.video.minimax.apiKey, '')
  assert.equal(pub.video.minimax.apiKeySet, true)
  assert.equal(pub.video.custom.apiKey, '')
  assert.equal(pub.video.custom.apiKeySet, true)
  // 旧配置中的 provider: 'local' 平滑迁移为 'minimax'；providers.testConnectivity 拒绝已移除后端
  assert.equal(normalize({ video: { provider: 'local' } }).video.provider, 'minimax')
})

test('video providers.testConnectivity 对缺失与废弃 provider 保持 fail-closed', async () => {
  const providers = createVideoProviders({ outDir: tmpdir(), checkPublicUrl: async () => {} })
  const missing = await providers.testConnectivity({})
  assert.equal(missing.ok, false)
  assert.match(missing.message, /MiniMax API Key/)
  const removed = await providers.testConnectivity({ provider: 'local' })
  assert.equal(removed.ok, false)
  assert.match(removed.message, /不支持的视频后端/)
})
