// 参考图沿用 qq_draw_image：请求形状、短期媒体来源、安全边界及原有发送 / 经历流程。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { createImageGen, customRequest, resolveDrawImage } from '../src/features/imagegen.js'
import { createHub } from '../src/chat/hub.js'
import { normalize } from '../src/core/config.js'
import { savePainting } from '../src/features/paintings.js'
import imagegenModule from '../src/modules/imagegen/index.js'
import { qqIn } from './helpers/qq-in.js'

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)])
const OTHER = Buffer.from(PNG)
OTHER[40] = 1
const b64 = PNG.toString('base64')
const log = { info() {}, warn() {}, debug() {}, error() {} }
const OWNER = '10000001', BOT = '20000002'
const privateChat = { kind: 'private', chatId: `private:${OWNER}`, userId: OWNER }
const groupChat = { kind: 'group', chatId: 'group:123', groupId: '123' }
const unsupported = { message: '这个生图服务不支持参考图' }
const config = (extra = {}) => normalize({ ownerQQ: OWNER, enabled: true, dryRun: false, freedom: false, imageGen: { enabled: true, baseUrl: 'https://image.example/v1', apiKey: 'key', model: 'image-test', stylePrompt: '水彩', ...extra } })
const result = () => new Response(JSON.stringify({ data: [{ b64_json: b64 }] }))
function sandbox(t) {
  const previous = process.env.KITH_DATA_DIR
  const dir = mkdtempSync(join(tmpdir(), 'kith-img2img-'))
  process.env.KITH_DATA_DIR = dir
  t.after(() => {
    if (previous === undefined) delete process.env.KITH_DATA_DIR
    else process.env.KITH_DATA_DIR = previous
    rmSync(dir, { recursive: true, force: true })
  })
  return dir
}

test('OpenAI 参考图：只请求 edits，multipart 包含图片、完整提示词、模型和本次尺寸', async () => {
  const seen = [], cfg = config()
  const gen = createImageGen({ getConfig: () => cfg, log, fetchImpl: async (url, init) => { seen.push({ url, init }); return result() } })
  assert.deepEqual(await gen.generate('把猫改成蓝色', { image: PNG, shape: 'portrait' }), PNG)
  assert.equal(seen.length, 1)
  const { url, init } = seen[0]
  assert.equal(url, 'https://image.example/v1/images/edits')
  assert.equal(init.method, 'POST')
  assert.equal(init.headers.authorization, 'Bearer key')
  assert.equal(init.headers['content-type'], undefined, 'multipart boundary 由 fetch 设置')
  assert.ok(init.body instanceof FormData)
  assert.deepEqual([...init.body.keys()].sort(), ['image', 'model', 'prompt', 'size'])
  assert.equal(init.body.get('prompt'), '水彩，把猫改成蓝色')
  assert.equal(init.body.get('model'), 'image-test')
  assert.equal(init.body.get('size'), '1024x1536')
  const image = init.body.get('image')
  assert.equal(image.type, 'image/png')
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG)
  await gen.generate('猫')
  assert.equal(seen[1].url, 'https://image.example/v1/images/generations')
  assert.equal(JSON.parse(seen[1].init.body).image, undefined)
})

test('OpenAI 不支持 edits / 参考图时明确报错，只发一次请求；其他失败保留原因', async () => {
  for (const [status, message, expected] of [
    [404, 'Not found', unsupported], [405, 'Method not allowed', unsupported],
    [400, 'This model does not support image edits', unsupported],
    [422, 'Unknown parameter: image', unsupported],
    [400, 'unsupported size', /unsupported size/], [401, 'invalid API key', /invalid API key/],
  ]) {
    let calls = 0
    const gen = createImageGen({ getConfig: () => config(), log, fetchImpl: async (url) => {
      calls++
      assert.match(url, /\/images\/edits$/)
      return new Response(JSON.stringify({ error: { message } }), { status })
    } })
    await assert.rejects(gen.generate('猫', { image: PNG }), expected)
    assert.equal(calls, 1, '不退回 generations，也不丢掉 image 重试')
  }
})

test('custom JSON / 表单：{image} 是原始 base64，继续沿用提示词和尺寸占位符', async () => {
  for (const bodyType of ['json', 'form']) {
    let seen
    const cfg = config({ provider: 'custom', custom: { method: 'POST', url: 'https://image.example/edit', bodyType, params: [
      { key: 'reference', value: '{image}' }, { key: 'text', value: '{prompt}' }, { key: 'size', value: '{size}' },
    ] } })
    const gen = createImageGen({ getConfig: () => cfg, log, fetchImpl: async (_url, init) => {
      seen = init
      return new Response(PNG, { headers: { 'content-type': 'image/png' } })
    } })
    assert.deepEqual(await gen.generate('猫', { image: PNG, shape: 'wide' }), PNG)
    const body = bodyType === 'json' ? JSON.parse(seen.body) : Object.fromEntries(new URLSearchParams(seen.body))
    assert.deepEqual(body, { reference: b64, text: '水彩，猫', size: '1536x864' })
    assert.equal(seen.headers['content-type'], bodyType === 'json' ? 'application/json' : 'application/x-www-form-urlencoded')
  }
})

test('custom GET：URL 和参数里的参考图都正确编码，包括 + / =', () => {
  const image = Buffer.from([0xfb, 0xff])
  const req = customRequest({ size: '1024x1024', custom: { method: 'GET', url: 'https://image.example/edit?img={image}', params: [{ key: 'reference', value: '{image}' }] } }, '猫', image)
  const url = new URL(req.url)
  assert.equal(url.searchParams.get('img'), image.toString('base64'))
  assert.equal(url.searchParams.get('reference'), image.toString('base64'))
  assert.equal(req.body, undefined)
})

test('custom 没有有效 {image} 占位时拒绝请求，服务拒绝参考图也不退回文生图', async () => {
  let calls = 0
  const cfg = config({ provider: 'custom', custom: { method: 'POST', url: 'https://image.example/edit', params: [{ key: '', value: '{image}' }] } })
  const gen = createImageGen({ getConfig: () => cfg, log, fetchImpl: async () => {
    calls++
    return new Response(JSON.stringify({ message: 'image input is not supported' }), { status: 400 })
  } })
  await assert.rejects(gen.generate('猫', { image: PNG }), unsupported)
  assert.equal(calls, 0)
  cfg.imageGen.custom.params = [{ key: 'image', value: '{image}' }]
  await assert.rejects(gen.generate('猫', { image: PNG }), unsupported)
  assert.equal(calls, 1)
})

test('Codex 现有 JSON 文生图保持原形；参考图走 /codex/images/edits 编辑端点', async () => {
  let requests = []
  const cfg = config({ provider: 'codex' })
  const gen = createImageGen({ getConfig: () => cfg, log,
    codexAuth: { status: () => ({ loggedIn: true }), ensureAccess: async () => ({ access: 'token', accountId: 'account' }) },
    fetchImpl: async (url, init) => {
      requests.push({ url, init, body: JSON.parse(init.body) })
      return result()
    },
  })
  assert.deepEqual(await gen.generate('给猫加帽子', { image: PNG }), PNG)
  assert.equal(requests[0].url, 'https://chatgpt.com/backend-api/codex/images/edits')
  assert.deepEqual(requests[0].body.images, [{ image_url: `data:image/png;base64,${b64}` }])
  assert.deepEqual(await gen.generate('猫'), PNG)
  assert.equal(requests[1].url, 'https://chatgpt.com/backend-api/codex/images/generations')
  assert.equal(requests[1].body.image, undefined)
  assert.equal(requests[1].body.images, undefined)
})

test('图库只接受文件名；任意路径、URL、base64 输入、伪图片一律拒绝', async (t) => {
  sandbox(t)
  const path = savePainting(PNG, '旧画'), file = basename(path)
  const context = { chat: privateChat, allowGlobalPaintings: true, hub: { referenceImage: () => { throw new Error('不该查询聊天') } } }
  assert.deepEqual(await resolveDrawImage(file, context), PNG)
  await assert.rejects(resolveDrawImage(file, { ...context, chat: groupChat, allowGlobalPaintings: false }), /找不到这张画作/)
  for (const ref of [path, '../secret.png', '..\\secret.png', 'C:\\secret.png', 'C:/secret.png', '/tmp/secret.png', 'https://image.example/a.png', 'file:///tmp/secret.png', 'base64://' + b64, 'a.png\0', { file }]) {
    await assert.rejects(resolveDrawImage(ref, context), /只接受/)
  }
  writeFileSync(path, '不是图片')
  await assert.rejects(resolveDrawImage(file, context), /不是可用的图片/)
  assert.equal(await resolveDrawImage(undefined, context), null)
})

function mediaHub(t) {
  sandbox(t)
  const cfg = normalize({ freedom: false, botQQ: BOT, ownerQQ: OWNER, enabled: false, dryRun: true, titleFilter: { enabled: false }, stickers: { collect: false }, allow: { private: ['10000002'], groups: ['123'] } })
  const hub = createHub({ dsh: {}, getConfig: () => cfg, log, onebot: {}, stickers: {} })
  t.after(() => hub.dispose())
  return hub
}
const send = (hub, buf, user = OWNER, group = '') => qqIn(hub, {
  message_type: group ? 'group' : 'private', self_id: BOT, user_id: user, sender: { nickname: '测试' },
  ...(group ? { group_id: group } : {}), message_id: 1,
  message: [{ type: 'image', data: { file: 'base64://' + buf.toString('base64') } }],
})

test('last 复用 hub 最近图片：群 / 私聊隔离，取当前聊天最新一张，不限定管理员', async (t) => {
  const hub = mediaHub(t)
  await send(hub, PNG)
  await send(hub, PNG, OWNER, '123')
  await send(hub, OTHER, '10000002', '123')
  assert.deepEqual(await resolveDrawImage('last', { hub, chat: privateChat }), PNG)
  assert.deepEqual(await resolveDrawImage('对方最近发的图', { hub, chat: groupChat }), OTHER)
  await assert.rejects(resolveDrawImage('last', { hub, chat: { chatId: 'group:999' } }), /没有收到图片/)
})

test('last 保留同一条消息中照片 / 表情的先后顺序，不把更早的照片当最后一张', async (t) => {
  const hub = mediaHub(t)
  await qqIn(hub, { message_type: 'private', self_id: BOT, user_id: OWNER, sender: { nickname: '测试' }, message_id: 2,
    message: [
      { type: 'image', data: { file: 'base64://' + b64 } },
      { type: 'image', data: { file: 'base64://' + OTHER.toString('base64'), sub_type: 1 } },
    ],
  })
  assert.deepEqual(await hub.referenceImage(privateChat), OTHER)
})

test('last 沿用 30 分钟有效期，取不到图就报错', async (t) => {
  const hub = mediaHub(t)
  let now = 1_800_000_000_000
  t.mock.method(Date, 'now', () => now)
  await send(hub, PNG)
  now += 30 * 60_000
  await assert.rejects(resolveDrawImage('last', { hub, chat: privateChat }), /最近半小时没有收到图片/)
})

test('quote 复用已读取的引用，按聊天隔离并保留短期有效期，读取失败可重试', async (t) => {
  sandbox(t)
  let now = 1_800_000_000_000, gets = 0
  let retries = 0
  t.mock.method(Date, 'now', () => now)
  const cfg = normalize({ freedom: false, enabled: true, botQQ: BOT, ownerQQ: OWNER, dryRun: true,
    merge: { enabled: true, waitSec: 3600, maxSec: 3600 },
    titleFilter: { enabled: false }, stickers: { collect: false }, allow: { groups: ['123', '456'] },
  })
  const hub = createHub({ dsh: {}, getConfig: () => cfg, log, stickers: {},
    hooks: { groupDecide: () => ({ reply: false }) },
    onebot: { call: async (action, params) => {
      assert.equal(action, 'get_msg')
      if (String(params.message_id) === '43') {
        if (++retries === 1) throw new Error('网关暂时读不到引用')
        return { message_type: 'group', group_id: '123', sender: { user_id: OWNER }, message: [{ type: 'image', data: { file: 'base64://' + b64 } }] }
      }
      gets++
      const source = gets <= 2 ? { message_type: 'group', group_id: gets === 1 ? '123' : '456' } : { message_type: 'private' }
      return { ...source, sender: { user_id: OWNER }, message: [{ type: 'image', data: { file: 'base64://' + (gets === 2 ? OTHER : PNG).toString('base64') } }] }
    } },
  })
  t.after(() => hub.dispose())
  const quote = (group = '', id = '42') => qqIn(hub, {
    message_type: group ? 'group' : 'private', self_id: BOT, user_id: OWNER, sender: { nickname: '测试' },
    ...(group ? { group_id: group } : {}), message_id: '99',
    message: [{ type: 'reply', data: { id } }, { type: 'text', data: { text: '参考引用的图' } }],
  })
  await quote('123')
  await quote('456') // 相同 message_id 在另一个聊天必须重新按该聊天解析。
  assert.equal(gets, 2)
  assert.deepEqual(await hub.referenceImage(groupChat, 'quote'), PNG)
  assert.deepEqual(await hub.referenceImage({ chatId: 'group:456' }, 'quote'), OTHER)
  await assert.rejects(hub.referenceImage(privateChat, 'quote'), /没有可用的引用图片/)
  await quote()
  assert.deepEqual(await hub.referenceImage(privateChat, 'quote'), PNG)
  assert.equal(gets, 3)
  assert.deepEqual(hub.recentMedia(privateChat.chatId), [], '引用图仍放原有引用缓存，不另存一份最近媒体')
  now += 30 * 60_000
  await assert.rejects(hub.referenceImage(privateChat, 'quote'), /没有可用的引用图片/)
  await quote('123', '43')
  await assert.rejects(hub.referenceImage(groupChat, 'quote'), /没有可用的引用图片/)
  await quote('123', '43')
  assert.deepEqual(await hub.referenceImage(groupChat, 'quote'), PNG)
  assert.equal(retries, 2)
})

function drawTool(t, cfg, overrides = {}, tasks) {
  let build
  const generated = [], sent = [], events = [], references = []
  t.mock.method(globalThis, 'fetch', async (_url, init) => {
    if (init.body instanceof FormData) {
      const img = init.body.get('image')
      const buf = img ? Buffer.from(await img.arrayBuffer()) : null
      generated.push({ prompt: init.body.get('prompt'), size: init.body.get('size'), image: buf?.toString('base64') })
    } else {
      const body = JSON.parse(init.body)
      generated.push({ prompt: body.prompt, size: body.size, image: undefined })
    }
    return new Response(JSON.stringify({ data: [{ b64_json: OTHER.toString('base64') }] }))
  })
  const hub = {
    turnSendersAllOwner: () => true,
    referenceImage: async (chat, source) => { references.push({ chat, source }); return PNG },
    sendSegments: async (...args) => { sent.push(args); return { message_id: 1 } },
    canSeeImages: async () => false,
    ...overrides,
  }
  imagegenModule.setup({ config: () => cfg, log, dsh: {}, lazy: () => ({}), mind: { experience: (event) => events.push(event) },
    route() {}, tool: (fn) => { build = fn },
    core: { hub, tasks },
  })
  return { tool: build({ chat: privateChat, sessionId: 'img-test' }), generated, sent, events, references }
}

test('qq_draw_image 的 image 可选；quote 来源传递；沿用发送、存盘、经历和 seeOwn', async (t) => {
  const dir = sandbox(t), cfg = config({ seeOwn: false })
  const s = drawTool(t, cfg)
  assert.ok(!s.tool.parameters.required.includes('image'))
  const out = await s.tool.execute({ prompt: '换个颜色', image: 'quote' })
  assert.equal(out.ok, true, out.message)
  assert.deepEqual(s.references, [{ chat: privateChat, source: 'quote' }])
  assert.equal(s.generated[0].image, b64)
  assert.equal(s.sent.length, 1)
  assert.equal(s.sent[0][0], privateChat.chatId)
  assert.equal(s.sent[0][1][0].data.file, 'base64://' + OTHER.toString('base64'))
  assert.deepEqual(readFileSync(out.path), OTHER)
  assert.equal(readdirSync(join(dir, 'imagegen')).length, 1)
  assert.match(s.events[0].text, /^参考了一张图画了/)
  assert.equal(s.events[0].about, OWNER)
  assert.deepEqual(s.events[0].tags, ['画画'])
  assert.equal(out.image, undefined)
  assert.doesNotMatch(out.message, /已保存到本机/)
  const plain = await s.tool.execute({ prompt: '新画' })
  assert.equal(plain.ok, true)
  assert.match(s.events[1].text, /^按提示词画了一张图/)
  assert.equal(s.generated[1].image, undefined)
})

test('生图白名单和 img2img 在读图前检查；拒绝时不生成、不发送、不记经历', async (t) => {
  sandbox(t)
  for (const [cfg, overrides, message] of [
    [config(), { turnSendersAllOwner: () => false }, /未开放生图/],
    [config({ img2img: false }), {}, /参考图功能已关闭/],
  ]) {
    const s = drawTool(t, cfg, overrides)
    const out = await s.tool.execute({ prompt: '猫', image: 'last' })
    assert.equal(out.ok, false)
    assert.match(out.message, message)
    assert.equal(s.references.length + s.generated.length + s.sent.length + s.events.length, 0)
  }
  let calls = 0
  const gen = createImageGen({ getConfig: () => config({ img2img: false }), log, fetchImpl: async () => { calls++; return result() } })
  await assert.rejects(gen.generate('猫', { image: PNG }), /参考图功能已关闭/)
  assert.equal(calls, 0)
  assert.equal(normalize({}).imageGen.img2img, true)
})

test('工具拒绝任意路径，不调用生成服务，也不发送或记成功经历', async (t) => {
  sandbox(t)
  const s = drawTool(t, config())
  const out = await s.tool.execute({ prompt: '猫', image: 'C:\\private\\secret.png' })
  assert.equal(out.ok, false)
  assert.match(out.message, /不接受路径或网址/)
  assert.equal(s.references.length + s.generated.length + s.sent.length + s.events.length, 0)
})

test('发送失败沿用原流程：不保存画作、不记成功经历', async (t) => {
  const dir = sandbox(t), s = drawTool(t, config(), { sendSegments: async () => false })
  const out = await s.tool.execute({ prompt: '猫', image: 'last' })
  assert.equal(out.ok, false)
  assert.match(out.message, /画好了，但未确认图片已发到 QQ/)
  assert.equal(s.events.length, 0)
  assert.ok(!readdirSync(dir).includes('imagegen'))
})

test('后台生图已生成但未送达时，明确通知发送问题', async (t) => {
  sandbox(t)
  const notices = []
  let run
  let delivering = false
  const tasks = { start(task) { run = task.run; return { ok: true, taskId: 'test' } } }
  const s = drawTool(t, config(), { sendSegments: async () => null, sendText: async (_chatId, message) => { notices.push(message) } }, tasks)
  assert.equal((await s.tool.execute({ prompt: '猫' })).taskId, 'test')
  const result = await run({ checkpoint() {}, beginDelivery() { delivering = true }, isCurrent: () => true })
  assert.equal(delivering, true)
  assert.equal(result.ok, false)
  assert.deepEqual(notices, ['画好了，但未确认图片已发到 QQ。'])
  assert.equal(s.events.length, 0)
})

test('试运行生成并保存画作，不调用发送接口或记录已送达经历', async (t) => {
  const dir = sandbox(t)
  const s = drawTool(t, { ...config({ seeOwn: false }), dryRun: true })
  const out = await s.tool.execute({ prompt: '测试图', image: 'quote' })
  assert.equal(out.ok, true)
  assert.match(out.message, /试运行已生成图片并存入画作库/)
  assert.equal(s.sent.length, 0)
  assert.equal(s.events.length, 0)
  assert.equal(readdirSync(join(dir, 'imagegen')).length, 1)
})

test('xAI 参考图：JSON image 字段是包含 type/url 的对象', async () => {
  let seen = null
  const cfg = normalize({ ownerQQ: OWNER, enabled: true, dryRun: false, freedom: false, imageGen: { enabled: true, provider: 'xai', baseUrl: 'https://api.x.ai/v1', apiKey: 'xai-key', model: 'grok-2-image' } })
  const gen = createImageGen({ getConfig: () => cfg, log, fetchImpl: async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ data: [{ b64_json: b64 }] })) } })
  assert.deepEqual(await gen.generate('把猫改成蓝色', { image: PNG }), PNG)
  assert.equal(seen.url, 'https://api.x.ai/v1/images/edits')
  const body = JSON.parse(seen.init.body)
  assert.equal(body.model, 'grok-2-image')
  assert.equal(body.image.type, 'image_url')
  assert.match(body.image.url, /^data:image\/png;base64,/)
})
