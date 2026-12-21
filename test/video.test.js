import { test } from 'node:test'
import assert from 'node:assert/strict'
import video, { videoFile } from '../src/modules/video/index.js'

function setup({ owner = true, result = '/tmp/out/a.mp4', active = true, sendFails = false, receipt = {} } = {}) {
  const sent = []
  const calls = []
  let tool = null
  let dispose
  let finish
  const done = new Promise((r) => { finish = r })
  const hub = {
    turnSendersAllOwner: () => owner,
    sendSegments: async (chatId, segs) => {
      if (sendFails) throw sendFails instanceof Error ? sendFails : new Error('网关不收')
      if (receipt) { sent.push({ chatId, segs }); finish() }
      return receipt
    },
    sendFile: async (chatId, file) => { sent.push({ chatId, file }); finish(); return {} },
    sendText: async (chatId, text) => { sent.push({ chatId, text }); finish() },
  }
  const providers = {
    generate: async (cfg, args) => {
      calls.push({ provider: cfg.provider, prompt: args.prompt, seconds: args.seconds })
      if (result instanceof Error) throw result
      const out = typeof result === 'function' ? await result(args) : result
      return typeof out === 'string' ? { file: out } : out
    },
    testConnectivity: async () => ({ ok: true, message: 'ok' }),
  }
  const rules = []
  const api = {
    core: { hub },
    config: () => ({
      freedom: false,
      video: {
        provider: 'minimax',
        confirmBeforeGenerate: false,
        selfCheck: false,
        minimax: { apiKey: active ? 'sk-test' : '' },
      },
    }),
    log: { warn() {} },
    rule: (f) => rules.push(f),
    tool: (f) => { tool = f },
    onDispose(f) { dispose = f },
  }
  video.setup(api, { providers })
  const chat = { chatId: 'private:1', kind: 'private', userId: '1' }
  return { get: (c = chat) => tool({ chat: c, sessionId: 's' }), rules, sent, calls, done, dispose }
}

test('返回值统一提取路径或 { file }', () => {
  assert.equal(videoFile('a.mp4'), 'a.mp4')
  assert.equal(videoFile({ file: 'b.mp4' }), 'b.mp4')
  assert.equal(videoFile(null), '')
})

test('工具马上返回，做好后自动按视频发回聊天', async () => {
  const s = setup()
  const r = await s.get().execute({ prompt: '一条鱼', seconds: '6' })
  assert.equal(r.ok, true)
  await s.done
  assert.deepEqual(s.calls[0], { provider: 'minimax', prompt: '一条鱼', seconds: 6 })
  assert.equal(s.sent[0].segs[0].type, 'video')
  assert.match(s.sent[0].segs[0].data.file, /^file:/)
})

test('发视频失败时改发文件', async () => {
  const s = setup({ sendFails: true })
  await s.get().execute({ prompt: '一条鱼' })
  await s.done
  assert.equal(s.sent[0].file, '/tmp/out/a.mp4')
})

test('失败时告诉对方', async () => {
  const s = setup({ result: new Error('显存不够') })
  await s.get().execute({ prompt: '一条鱼' })
  await s.done
  assert.match(s.sent[0].text, /视频任务.*显存不够/)
})

test('视频发送结果不明时不重复发文件', async () => {
  const s = setup({ sendFails: Object.assign(new Error('超时'), { uncertain: true }) })
  await s.get().execute({ prompt: '一条鱼' })
  await s.done
  assert.match(s.sent[0].text, /可能已发出/)
  assert.equal(s.sent.some((message) => message.file), false)
})

test('生好视频却被发送钩子挡下时，报告未确认送达，也不绕过钩子改发文件', async () => {
  const s = setup({ receipt: null })
  await s.get().execute({ prompt: '一条鱼' })
  await s.done
  assert.match(s.sent[0].text, /已生成，未确认送达/)
  assert.equal(s.sent.some((message) => message.file), false)
})

test('卸载后通知后端取消，拒绝旧工具的后续请求', async () => {
  let signal
  let finish
  const s = setup({ result: (options) => { signal = options.signal; return new Promise((resolve) => { finish = resolve }) } })
  const tool = s.get()
  await tool.execute({ prompt: '一条鱼' })
  s.dispose()
  assert.equal(signal.aborted, true)
  finish('/tmp/out/a.mp4')
  assert.equal((await tool.execute({ prompt: '下一段' })).ok, false)
  assert.deepEqual(s.sent, [])
})

test('只有管理员能生成，后台会话和没开时没有工具，规则跟着开关走', async () => {
  const s = setup({ owner: false })
  assert.equal((await s.get().execute({ prompt: 'x' })).ok, false)
  assert.equal(s.calls.length, 0)
  assert.deepEqual(s.get({ chatId: 'system:x', kind: 'system' }), [])
  const off = setup({ active: false })
  assert.deepEqual(off.get(), [])
  assert.deepEqual(off.rules[0](), [])
  assert.match(setup().rules[0]()[0], /远程视频生成/)
})

test('一次只跑一段', async () => {
  const s = setup()
  await s.get().execute({ prompt: 'a' })
  assert.equal((await s.get().execute({ prompt: 'b' })).ok, false)
  await s.done
})
