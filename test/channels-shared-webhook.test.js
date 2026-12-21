import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCipheriv, createHash, createHmac, generateKeyPairSync, sign } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createReconnectingWsClient } from '../src/channels/shared/ws-client.js'
import {
  assertWebhookBodySize,
  constantTimeEqualText,
  decryptFeishuAes,
  decryptWecomAes,
  encryptWecomAes,
  isTimestampFresh,
  signQqBotEd25519,
  verifyDingTalkHmac,
  verifyFeishuSignature,
  verifyHmacSignature,
  verifyQqBotEd25519,
  verifyRawEd25519,
  verifyWecomSignature,
} from '../src/channels/shared/webhook-crypto.js'
import { sniffAudioFormat, transcodeAudio } from '../src/channels/shared/audio-transcode.js'
import { createHostChannels } from '../src/host/channel-wiring.js'
import { createWebMount } from '../src/host/web-routes.js'
import { createQrSessionManager } from '../src/core/qr.js'
import { registerSecret } from '../src/core/redact.js'

const noopLog = { info() {}, warn() {}, debug() {}, error() {}, child() { return this } }

test('ws-client 支持动态建连、心跳保活、指数退避重连、防并发与密钥脱敏', async () => {
  registerSecret('super_ws_token_xyz')
  /** @type {Array<{ url: string, headers?: Record<string, string>, sent: unknown[], closed: boolean, readyState: number, onopen?: Function, onmessage?: Function, onclose?: Function, onerror?: Function, close: Function }>} */
  const created = []
  let urlCalls = 0
  const states = []
  const errors = []

  const client = createReconnectingWsClient({
    url: async () => {
      urlCalls += 1
      if (urlCalls === 1) throw new Error('connect failed token=super_ws_token_xyz')
      return `wss://mock.example/ws?attempt=${urlCalls}`
    },
    headers: () => ({ Authorization: 'Bearer super_ws_token_xyz' }),
    heartbeatIntervalMs: 1000,
    minDelayMs: 20,
    maxDelayMs: 50,
    jitterRatio: 0,
    onBuildHeartbeat: () => JSON.stringify({ op: 'ping' }),
    onState: (s) => states.push(s),
    onError: (e) => errors.push(e),
    log: noopLog,
    wsFactory: (u, opts) => {
      const ws = {
        url: u,
        headers: opts.headers,
        sent: [],
        closed: false,
        readyState: 0,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send(d) { this.sent.push(d) },
        close() { this.closed = true; this.readyState = 3 },
      }
      created.push(ws)
      return ws
    },
  })

  client.start()
  // 重复 start 在连接期内应幂等不并发
  client.start()
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(errors.length, 1)
  assert.equal(errors[0].includes('super_ws_token_xyz'), false, '错误信息中的密钥必须脱敏')

  // 等待退避重连成功建连
  await new Promise((r) => setTimeout(r, 45))
  assert.equal(created.length, 1)
  assert.equal(created[0].headers.Authorization, 'Bearer super_ws_token_xyz')
  created[0].readyState = 1
  created[0].onopen?.({})
  assert.equal(client.state(), 'connected')
  assert.equal(client.isOpen(), true)

  assert.equal(client.sendHeartbeatNow(), true)
  assert.deepEqual(created[0].sent, ['{"op":"ping"}'])

  // 断线自动触发重连
  created[0].readyState = 3
  created[0].onclose?.({ code: 1006, reason: 'lost' })
  await new Promise((r) => setTimeout(r, 45))
  assert.equal(created.length, 2)

  client.stop()
  assert.equal(client.state(), 'stopped')
  assert.equal(created[1].closed, true)
})

test('webhook-crypto 全套加解密、签名验证、时间窗防重放与体积限制', () => {
  assert.equal(constantTimeEqualText('abc', 'abc'), true)
  assert.equal(constantTimeEqualText('abc', 'abd'), false)
  assert.equal(constantTimeEqualText('', ''), false)

  const now = 1_700_000_000_000
  assert.equal(isTimestampFresh(1_700_000_000, 300, now), true)
  assert.equal(isTimestampFresh(1_699_999_000, 300, now), false)
  assert.throws(() => assertWebhookBodySize('123456', 5), (err) => err.status === 413)

  const sig = createHmac('sha256', 'sec-1').update('payload-body').digest('hex')
  assert.equal(verifyHmacSignature({ secret: 'sec-1', payload: 'payload-body', signature: `sha256=${sig}`, prefix: 'sha256=' }), true)
  assert.equal(verifyHmacSignature({ secret: '', payload: 'payload-body', signature: sig }), false, '缺密钥必须 fail-closed')

  // 企业微信签名 & AES-256-CBC
  const aesKeyRaw = Buffer.alloc(32, 0x42).toString('base64').replace(/=+$/, '')
  const enc = encryptWecomAes({ encodingAesKey: aesKeyRaw, plainText: '<xml><Content>你好企微</Content></xml>', receiveId: 'corp_123' })
  const wecomSig = createHash('sha1').update(['tok_1', '1700000000', 'nonce1', enc].sort().join('')).digest('hex')
  assert.equal(verifyWecomSignature({ token: 'tok_1', timestamp: '1700000000', nonce: 'nonce1', msgEncrypt: enc, signature: wecomSig }), true)
  assert.equal(verifyWecomSignature({ token: 'tok_1', timestamp: '1700000000', nonce: 'nonce1', msgEncrypt: enc, signature: 'bad' }), false)
  const dec = decryptWecomAes({ encodingAesKey: aesKeyRaw, cipherBase64: enc, expectedReceiveId: 'corp_123' })
  assert.equal(dec.message, '<xml><Content>你好企微</Content></xml>')
  assert.throws(() => decryptWecomAes({ encodingAesKey: aesKeyRaw, cipherBase64: enc, expectedReceiveId: 'wrong_corp' }), /receiveId/)

  // 飞书签名 & AES-256-CBC
  const encryptKey = 'feishu-enc-key'
  const fKey = createHash('sha256').update(encryptKey, 'utf8').digest()
  const iv = Buffer.alloc(16, 0x11)
  const cipher = createCipheriv('aes-256-cbc', fKey, iv)
  const fCipherB64 = Buffer.concat([iv, cipher.update('{"type":"url_verification"}', 'utf8'), cipher.final()]).toString('base64')
  assert.equal(decryptFeishuAes({ encryptKey, cipherBase64: fCipherB64 }), '{"type":"url_verification"}')
  const fSig = createHash('sha256').update(`1700000000n1${encryptKey}{"a":1}`).digest('hex')
  assert.equal(verifyFeishuSignature({ encryptKey, timestamp: '1700000000', nonce: 'n1', rawBody: '{"a":1}', signature: fSig }), true)

  // 钉钉 HMAC
  const dtSign = createHmac('sha256', 'dt-sec').update(`${now}\ndt-sec`).digest('base64')
  assert.equal(verifyDingTalkHmac({ appSecret: 'dt-sec', timestampMs: now, signHeader: dtSign, nowMs: now }), true)
  assert.equal(verifyDingTalkHmac({ appSecret: 'dt-sec', timestampMs: now - 4_000_000, signHeader: dtSign, nowMs: now }), false)

  // QQ Bot Ed25519
  const cbSig = signQqBotEd25519({ botSecret: 'qq-bot-secret', timestamp: '1700000000', plainToken: 'tok-xyz' })
  assert.equal(verifyQqBotEd25519({ botSecret: 'qq-bot-secret', timestamp: '1700000000', rawBody: 'tok-xyz', signatureHex: cbSig }), true)
  assert.equal(verifyQqBotEd25519({ botSecret: 'qq-bot-secret', timestamp: '1700000000', rawBody: 'tampered', signatureHex: cbSig }), false)

  // Raw Ed25519 校验
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const rawPubHex = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex')
  const rawSigHex = sign(null, Buffer.from('hello-bridge'), privateKey).toString('hex')
  assert.equal(verifyRawEd25519({ publicKeyHex: rawPubHex, message: 'hello-bridge', signatureHex: rawSigHex }), true)
})

test('audio-transcode 格式嗅探、无 FFmpeg/SILK 降级及参数转码清理', async () => {
  assert.equal(sniffAudioFormat(Buffer.from('RIFF\x00\x00\x00\x00WAVEfmt ')), 'wav')
  assert.equal(sniffAudioFormat(Buffer.from('OggS\x00\x02\x00\x00OpusHead')), 'ogg-opus')
  assert.equal(sniffAudioFormat(Buffer.from('ID3\x04\x00')), 'mp3')
  assert.equal(sniffAudioFormat(Buffer.from('#!AMR\nabc')), 'amr')
  assert.equal(sniffAudioFormat(Buffer.from('\x02#!SILK_V3abc')), 'silk')

  const wavBuf = Buffer.from('RIFF\x00\x00\x00\x00WAVEfmt ')
  const pass = await transcodeAudio({ inputBuffer: wavBuf, targetFormat: 'wav' })
  assert.equal(pass.ok, true)
  assert.equal(pass.degraded, false)

  const silkDegrade = await transcodeAudio({ inputBuffer: Buffer.from('#!SILK_V3data'), targetFormat: 'wav', ffmpegPath: '/usr/bin/true' })
  assert.equal(silkDegrade.ok, false)
  assert.equal(silkDegrade.degraded, true)
  assert.equal(silkDegrade.fallbackReason, 'unsupported-silk')

  const missingFfmpeg = await transcodeAudio({
    inputBuffer: Buffer.from('#!AMR\ndata'),
    targetFormat: 'wav',
    ffmpegPath: '',
    probeFfmpeg: () => ({ found: false, path: '' }),
  })
  assert.equal(missingFfmpeg.ok, false)
  assert.equal(missingFfmpeg.degraded, true)
  assert.equal(missingFfmpeg.fallbackReason, 'missing-ffmpeg')

  const tmp = mkdtempSync(join(tmpdir(), 'kith-aud-'))
  try {
    let seenArgs = null
    const okOut = await transcodeAudio({
      inputBuffer: Buffer.from('#!AMR\ndata'),
      targetFormat: 'ogg',
      ffmpegPath: '/opt/mock/ffmpeg',
      baseTempDir: tmp,
      execFileImpl: async (_bin, args) => {
        seenArgs = args
        const outPath = args[args.length - 1]
        const { writeFileSync } = await import('node:fs')
        writeFileSync(outPath, Buffer.from('OggS\x00\x02\x00\x00OpusHeadmock'))
        return {}
      },
    })
    assert.equal(okOut.ok, true)
    assert.equal(okOut.mime, 'audio/ogg')
    assert.ok(Array.isArray(seenArgs) && seenArgs.includes('libopus'))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('web-routes 隔离 Webhook Fail-Closed 与非 QQ 私聊审批文本及平台 QR 路由', async () => {
  const registeredRoutes = []
  let cfg = { enabled: true, security: { panelRemoteAccess: false }, platforms: { qq: { enabled: true }, mockhook: { enabled: true } } }
  const qr = createQrSessionManager()
  const dangerReplies = []
  const hubMessages = []
  const tmp = mkdtempSync(join(tmpdir(), 'kith-wiring-'))

  try {
    const wiring = createHostChannels({
      ctx: {},
      getConfig: () => cfg,
      logger: noopLog,
      log: noopLog,
      getHub: () => ({
        onMessage: async (m) => { hubMessages.push(m) },
        onPoke: async () => {},
        onNotice: async () => {},
        onDelivered: () => {},
        canReplayDelivery: () => false,
      }),
      getMods: () => null,
      getDangerGuard: () => ({
        handleReply: (chatId, userId, text) => {
          if (text === '确认') { dangerReplies.push({ chatId, userId, text }); return true }
          return false
        },
      }),
      getApprovalRelay: () => null,
      qr,
      dataDir: (...parts) => join(tmp, ...parts),
      getFfmpegPath: () => '/mock/ffmpeg',
    })

    // 1. 验证非 QQ 平台（如飞书）msg.text 优先走私聊危险/审批拦截，普通文本照常入 hub
    const fakeCh = wiring.channels.get('telegram')
    assert.ok(fakeCh)
    // 通过 wiring.channels.list() 直接验证任一非 QQ 事件
    const tgTransport = /** @type {{ on: Function }} */ (fakeCh)
    let emitTest = null
    // 借用一个极简测试适配器或直接触发 listener（这里挂一个临时 mock 通道验证）
    const mockEmitCbs = []
    wiring.channels.add({
      platform: 'mockhook',
      label: 'MockHook',
      caps: {},
      start() {},
      stop() {},
      ready: () => true,
      send: async () => null,
      on(fn) { mockEmitCbs.push(fn); return () => {} },
      qrAction: async (action, body) => ({ ok: true, action, body }),
    })
    emitTest = mockEmitCbs[0]
    emitTest({
      type: 'message',
      msg: { chatId: 'mockhook:private:u1', userId: 'mockhook:u1', kind: 'private', text: '确认', raw: {} },
    })
    emitTest({
      type: 'message',
      msg: { chatId: 'mockhook:private:u1', userId: 'mockhook:u1', kind: 'private', text: '普通消息', raw: {} },
    })
    await new Promise((r) => setTimeout(r, 20))
    assert.deepEqual(dangerReplies, [{ chatId: 'mockhook:private:u1', userId: 'mockhook:u1', text: '确认' }])
    assert.equal(hubMessages.length, 1)
    assert.equal(hubMessages[0].text, '普通消息')

    // 2. 验证 web-routes 的隔离 /webhook/<platform> 与 /platforms/<id>/qr/*
    /** @type {Map<string, (req: Record<string, unknown>) => Promise<Record<string, unknown>>>} */
    const hooks = new Map()
    hooks.set('mockhook', async ({ method, query: q, bodyText }) => {
      if (method === 'GET' && q.echostr) return { status: 200, contentType: 'text/plain; charset=utf-8', body: q.echostr }
      if (bodyText !== 'signed-ok') return { status: 401, body: { ok: false, message: 'bad sig' } }
      return { status: 200, body: { ok: true, received: true } }
    })

    let modsFallbackCalled = 0
    const webMount = createWebMount({
      ctx: {
        effect: (fn) => fn(),
        webServer: { register: (r) => registeredRoutes.push(r) },
      },
      prefix: '/kith/api',
      getConfig: () => cfg,
      log: noopLog,
      getMods: () => ({ handle: () => { modsFallbackCalled += 1; return undefined } }),
      getWebhookHandler: (p) => hooks.get(p) || null,
      getChannel: (p) => wiring.channels.get(p),
      getRouteDeps: () => ({
        logger: noopLog,
        log: noopLog,
        getConfig: () => cfg,
        setConfig: (n) => n,
        getMind: () => null,
        trashDir: tmp,
        knowledge: {},
        hub: {},
        qq: {},
        onebot: {},
        channels: wiring.channels,
        mods: {},
        bridge: {},
        dataDir: (...p) => join(tmp, ...p),
        ensureDir: () => tmp,
        listPersonas: () => [],
        listWebdavBackups: async () => [],
        downloadWebdavBackup: async () => ({}),
      }),
    })
    webMount.mount()
    const prefixRoute = registeredRoutes.find((r) => r.kind === 'prefix' && r.path === '/kith/api')
    assert.ok(prefixRoute)

    const invoke = async (url, { method = 'GET', headers = {}, body = '' } = {}) => {
      const res = {
        statusCode: 0,
        headers: {},
        body: '',
        setHeader(k, v) { this.headers[k.toLowerCase()] = v },
        end(b) { this.body = b },
      }
      const chunks = body ? [Buffer.from(body)] : []
      const req = {
        url,
        method,
        headers: { host: '127.0.0.1:18480', ...headers },
        socket: { remoteAddress: '127.0.0.1' },
        async *[Symbol.asyncIterator]() { for (const c of chunks) yield c },
      }
      await prefixRoute.handler(req, res)
      return res
    }

    // 外部反代无回环 + 任意 Host 可打合法 webhook（支持 echostr text/plain）
    const resEcho = { statusCode: 0, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v }, end(b) { this.body = b } }
    await prefixRoute.handler({
      url: '/kith/api/webhook/mockhook?echostr=challenge_123',
      method: 'GET',
      headers: { host: 'bot.example.com' },
      socket: { remoteAddress: '203.0.113.10' },
      async *[Symbol.asyncIterator]() {},
    }, resEcho)
    assert.equal(resEcho.statusCode, 200)
    assert.equal(resEcho.body, 'challenge_123')

    // 验签失败返回 401，绝不穿透到模块
    const badSig = await invoke('/kith/api/webhook/mockhook', { method: 'POST', body: 'tampered' })
    assert.equal(badSig.statusCode, 401)
    assert.equal(modsFallbackCalled, 0)

    // 未注册/非法路径/平台关闭一律 Fail-Closed 404
    assert.equal((await invoke('/kith/api/webhook/unregistered', { method: 'POST', body: 'x' })).statusCode, 404)
    assert.equal((await invoke('/kith/api/webhook/mockhook/extra', { method: 'POST', body: 'x' })).statusCode, 404)
    assert.equal((await invoke('/kith/api/webhook/mockhook', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' }, body: 'signed-ok' })).statusCode, 403)
    cfg.platforms.mockhook.enabled = false
    assert.equal((await invoke('/kith/api/webhook/mockhook', { method: 'POST', body: 'signed-ok' })).statusCode, 404)
    assert.equal(modsFallbackCalled, 0)

    // 平台 QR 面板路由强制 POST-only 且走本机/CSRF 闸
    assert.equal((await invoke('/kith/api/platforms/mockhook/qr/start', { method: 'GET' })).statusCode, 405)
    const qrOk = await invoke('/kith/api/platforms/mockhook/qr/start', { method: 'POST', body: '{"foo":"bar"}' })
    assert.equal(qrOk.statusCode, 200)
    assert.equal(JSON.parse(String(qrOk.body)).action, 'start')

    qr.dispose()
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
