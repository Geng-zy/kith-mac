import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, createHmac } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createChannels } from '../src/channels/index.js'
import { getPlatformCatalog, getPlatformMeta } from '../src/channels/registry.js'
import { createWeComAdapter } from '../src/channels/wecom/index.js'
import { createWeChatClawBotAdapter } from '../src/channels/wechat-clawbot/index.js'
import { createBridgeAdapter } from '../src/channels/bridge/index.js'
import { encryptWecomAes } from '../src/channels/shared/webhook-crypto.js'
import { createQrSessionManager } from '../src/core/qr.js'
import { scopeQrForModule } from '../src/core/qr.js'
import { normalize, publicConfig } from '../src/core/config.js'
import { redact } from '../src/core/redact.js'
import { registerConfigSecrets } from '../src/host/config-reactions.js'

const noopLog = { info() {}, warn() {}, debug() {}, error() {}, child() { return this } }
const noopCheckPublicUrl = async () => {}

test('企业微信适配器：GET echostr 核验、AES 解密、POST XML 收发、去重白名单与密钥脱敏', async () => {
  const aesKey = Buffer.alloc(32, 0x33).toString('base64').replace(/=+$/, '')
  const cfg = normalize({
    enabled: true,
    platforms: {
      wecom: {
        enabled: true,
        mode: 'webhook',
        corpId: 'ww_corp_1',
        agentId: '1000002',
        secret: 'wc_secret_abc',
        token: 'wc_tok_123',
        encodingAesKey: aesKey,
        allow: { private: ['zhangsan'], groups: ['wr_grp_1'] },
      },
    },
  })
  registerConfigSecrets(cfg)
  const pub = publicConfig(cfg)
  assert.equal(pub.platforms.wecom.secret, '')
  assert.equal(pub.platforms.wecom.secretSet, true)
  assert.equal(pub.platforms.wecom.encodingAesKey, '')
  assert.equal(pub.platforms.wecom.encodingAesKeySet, true)

  const hooks = {}
  const sent = []
  const adapter = createWeComAdapter({
    getConfig: () => cfg,
    log: noopLog,
    now: () => 1_700_000_000_000,
    checkPublicUrl: noopCheckPublicUrl,
    registerWebhook: (p, fn) => { hooks[p] = fn; return () => delete hooks[p] },
    fetchImpl: async (url, init) => {
      const u = String(url)
      if (u.includes('/gettoken')) {
        return new Response(JSON.stringify({ errcode: 0, access_token: 'wc_acc_tok', expires_in: 7200 }), { status: 200 })
      }
      if (u.includes('/media/upload')) {
        return new Response(JSON.stringify({ errcode: 0, media_id: 'med_1' }), { status: 200 })
      }
      sent.push({ url: u, body: JSON.parse(String(init?.body || '{}')) })
      return new Response(JSON.stringify({ errcode: 0, msgid: 'wc_msg_1' }), { status: 200 })
    },
  })

  const events = []
  adapter.on((e) => events.push(e))
  await adapter.start()
  assert.equal(adapter.ready(), true)

  // GET echostr 验证成功 & 错误签名 / 过期时间戳 fail-closed
  const echostrCipher = encryptWecomAes({ encodingAesKey: aesKey, plainText: 'echo_ok_999', receiveId: 'ww_corp_1' })
  const sigEcho = createHash('sha1').update(['wc_tok_123', '1700000000', 'nonce1', echostrCipher].sort().join('')).digest('hex')
  const echoRes = await hooks.wecom({
    method: 'GET',
    query: { msg_signature: sigEcho, timestamp: '1700000000', nonce: 'nonce1', echostr: echostrCipher },
    rawBody: Buffer.alloc(0),
    bodyText: '',
  })
  assert.equal(echoRes.status, 200)
  assert.equal(echoRes.contentType, 'text/plain; charset=utf-8')
  assert.equal(echoRes.body, 'echo_ok_999')

  const badEcho = await hooks.wecom({
    method: 'GET',
    query: { msg_signature: 'bad', timestamp: '1700000000', nonce: 'nonce1', echostr: echostrCipher },
    rawBody: Buffer.alloc(0),
    bodyText: '',
  })
  assert.equal(badEcho.status, 401)

  const staleEcho = await hooks.wecom({
    method: 'GET',
    query: { msg_signature: sigEcho, timestamp: '1700', nonce: 'nonce1', echostr: echostrCipher },
    rawBody: Buffer.alloc(0),
    bodyText: '',
  })
  assert.equal(staleEcho.status, 401)

  // POST 加密 XML 消息（含重复投递、白名单阻断与无 ReDoS 线性抽取）
  const postXml = (id, user, text) => {
    const inner = `<xml><FromUserName><![CDATA[${user}]]></FromUserName><MsgType><![CDATA[text]]></MsgType><Content><![CDATA[${text}]]></Content><MsgId>${id}</MsgId></xml>`
    const enc = encryptWecomAes({ encodingAesKey: aesKey, plainText: inner, receiveId: 'ww_corp_1' })
    const sig = createHash('sha1').update(['wc_tok_123', '1700000000', 'n2', enc].sort().join('')).digest('hex')
    const body = `<xml><Encrypt><![CDATA[${enc}]]></Encrypt></xml>`
    return { sig, body }
  }

  const p1 = postXml('m_wc_1', 'zhangsan', '你好企微')
  const r1 = await hooks.wecom({ method: 'POST', query: { msg_signature: p1.sig, timestamp: '1700000000', nonce: 'n2' }, bodyText: p1.body, rawBody: Buffer.from(p1.body) })
  assert.equal(r1.body, 'success')
  await hooks.wecom({ method: 'POST', query: { msg_signature: p1.sig, timestamp: '1700000000', nonce: 'n2' }, bodyText: p1.body, rawBody: Buffer.from(p1.body) })

  const pDeny = postXml('m_wc_2', 'outsider', '非法用户')
  await hooks.wecom({ method: 'POST', query: { msg_signature: pDeny.sig, timestamp: '1700000000', nonce: 'n2' }, bodyText: pDeny.body, rawBody: Buffer.from(pDeny.body) })

  // ReDoS 防护：畸形 100KB 空白无闭合标签快速拒绝
  const dosStart = Date.now()
  const dosRes = await hooks.wecom({
    method: 'POST',
    query: { msg_signature: p1.sig, timestamp: '1700000000', nonce: 'n2' },
    bodyText: '<xml><Encrypt>' + ' '.repeat(100_000),
    rawBody: Buffer.alloc(100),
  })
  assert.equal(dosRes.status, 401)
  assert.ok(Date.now() - dosStart < 500, '畸形 XML 抽取必须线性完成，不能阻塞事件循环')

  // ws 模式下禁止 webhook 入口激活
  cfg.platforms.wecom.mode = 'ws'
  const wsModeWh = await hooks.wecom({ method: 'POST', query: { msg_signature: p1.sig, timestamp: '1700000000', nonce: 'n2' }, bodyText: p1.body, rawBody: Buffer.from(p1.body) })
  assert.equal(wsModeWh.status, 404)
  cfg.platforms.wecom.mode = 'webhook'

  await new Promise((r) => setTimeout(r, 20))
  const msgs = events.filter((e) => e.type === 'message').map((e) => e.msg)
  assert.equal(msgs.length, 1)
  assert.equal(msgs[0].chatId, 'wecom:private:zhangsan')
  assert.equal(msgs[0].text, '你好企微')

  await adapter.send('wecom:private:zhangsan', [{ type: 'image', data: { file: 'base64://' + Buffer.from([1, 2]).toString('base64') } }, { type: 'text', data: { text: '回复图文' } }])
  assert.equal(sent.length, 2)
  assert.equal(sent[0].body.msgtype, 'image')
  assert.equal(sent[1].body.text.content, '回复图文')
  adapter.dispose()
})

test('微信 ClawBot 适配器：core.qr 扫码、0o600 凭据隔离、无 FFmpeg 语音降级、失效暂停与登出清理', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-wx-test-'))
  try {
    const cfg = normalize({
      enabled: true,
      platforms: {
        'wechat-clawbot': {
          enabled: true,
          apiBase: 'https://ilinkai.weixin.qq.com',
          botType: '3',
          allow: { private: ['wx_user_1'], groups: [] },
        },
      },
    })
    const qrRoot = createQrSessionManager()
    let qrPollStep = 0
    let updatesCount = 0
    const sentMsgs = []

    const adapter = createWeChatClawBotAdapter({
      getConfig: () => cfg,
      log: noopLog,
      checkPublicUrl: noopCheckPublicUrl,
      dataDir: (plat, ...parts) => join(dir, plat, ...parts),
      qrFor: (plat) => scopeQrForModule(qrRoot, plat),
      getFfmpegPath: () => '',
      transcodeAudioImpl: async () => ({ ok: false, degraded: true, sourceFormat: 'silk', targetFormat: 'wav', fallbackReason: 'unsupported-silk', message: '无 FFmpeg/SILK 转码器' }),
      fetchImpl: async (url, init) => {
        const u = String(url)
        if (u.includes('get_bot_qrcode')) {
          return new Response(JSON.stringify({ qrcode: 'qr_1', qrcode_img_content: 'https://weixin.qq.com/x/qr_1' }), { status: 200 })
        }
        if (u.includes('get_qrcode_status')) {
          qrPollStep += 1
          if (qrPollStep === 1) return new Response(JSON.stringify({ status: 'wait' }), { status: 200 })
          if (qrPollStep === 2) return new Response(JSON.stringify({ status: 'scaned' }), { status: 200 })
          return new Response(JSON.stringify({ status: 'confirmed', bot_token: 'wx_secret_token_999', ilink_bot_id: 'bot_wx_1', ilink_user_id: 'u_owner' }), { status: 200 })
        }
        if (u.includes('getupdates')) {
          updatesCount += 1
          if (updatesCount === 1) {
            return new Response(JSON.stringify({
              get_updates_buf: 'cursor_1',
              msgs: [{
                msg_id: 'wx_m1',
                from_user_id: 'wx_user_1',
                message_type: 1,
                context_token: 'ctx_tok_abc',
                item_list: [
                  { type: 1, text_item: { text: '在吗小鱼' } },
                  { type: 3, voice_item: { data: Buffer.from('#!SILK_V3fake').toString('base64') } },
                ],
              }],
            }), { status: 200 })
          }
          if (updatesCount === 2) {
            return new Response(JSON.stringify({ errcode: -14 }), { status: 200 })
          }
          return new Response(JSON.stringify({ msgs: [] }), { status: 200 })
        }
        if (u.includes('sendmessage')) {
          sentMsgs.push(JSON.parse(String(init?.body || '{}')))
          return new Response(JSON.stringify({ msg_id: 'wx_out_1' }), { status: 200 })
        }
        return new Response('{}', { status: 404 })
      },
    })

    const events = []
    adapter.on((e) => events.push(e))

    // 1. QR 登录完整状态机 & 脱敏
    const qrAction = /** @type {(a: string, b?: Record<string, unknown>) => Promise<Record<string, unknown>>} */ (adapter.qrAction)
    const startRes = await qrAction('start')
    assert.equal(startRes.ok, true)
    const sid = String(startRes.session.id)
    assert.match(String(startRes.session.qrDataUrl || ''), /^data:image\/svg\+xml;base64,/)

    assert.equal((await qrAction('poll', { id: sid })).session.status, 'pending')
    assert.equal((await qrAction('poll', { id: sid })).session.status, 'scanned')
    const conf = await qrAction('poll', { id: sid })
    assert.equal(conf.session.status, 'confirmed')
    assert.equal(conf.session.hasCredential, true)
    assert.equal('credential' in conf.session, false)
    assert.equal(JSON.stringify(conf).includes('wx_secret_token_999'), false, '轮询返回值绝不能含明文 botToken')
    assert.equal(redact('token wx_secret_token_999').includes('wx_secret_token_999'), false)

    // 校验 0o600 落盘
    const authFile = join(dir, 'wechat-clawbot', 'clawbot-auth.json')
    assert.equal(existsSync(authFile), true)
    assert.equal(statSync(authFile).mode & 0o777, 0o600)

    // 2. 等待长轮询收到语音降级消息并因 errcode -14 自动 paused
    await new Promise((r) => setTimeout(r, 35))
    const msgs = events.filter((e) => e.type === 'message').map((e) => e.msg)
    assert.equal(msgs.length, 1)
    assert.match(msgs[0].text, /在吗小鱼/)
    assert.match(msgs[0].text, /收到一段语音/)
    assert.equal(msgs[0].files.length, 1)
    assert.equal(adapter.state(), 'paused')

    // 3. 发送消息携带 context_token
    await adapter.send('wechat-clawbot:private:wx_user_1', [{ type: 'text', data: { text: '收到你的语音提示啦' } }])
    assert.equal(sentMsgs[0].msg.context_token, 'ctx_tok_abc')

    // 4. 登出删除 0o600 凭据文件
    await qrAction('logout')
    assert.equal(existsSync(authFile), false)
    assert.equal(adapter.ready(), false)

    qrRoot.dispose()
    adapter.dispose()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('通用 Bridge 适配器：WS 双向、HMAC-SHA256 防重放 Webhook、出站 POST 与 8 平台目录校验', async () => {
  let clock = 1_700_000_000_000
  const cfg = normalize({
    enabled: true,
    platforms: {
      bridge: {
        enabled: true,
        mode: 'ws',
        wsUrl: 'wss://bridge.local/ws',
        httpPostUrl: 'http://127.0.0.1:9001/send',
        accessToken: 'br_tok_secret_111',
        webhookSecret: 'br_wh_secret_222',
        allow: { private: ['u1'], groups: ['g1'] },
      },
    },
  })
  registerConfigSecrets(cfg)
  assert.equal(publicConfig(cfg).platforms.bridge.accessToken, '')
  assert.equal(publicConfig(cfg).platforms.bridge.accessTokenSet, true)
  assert.equal(publicConfig(cfg).platforms.bridge.webhookSecret, '')
  assert.equal(publicConfig(cfg).platforms.bridge.webhookSecretSet, true)

  const wsList = []
  const hooks = {}
  const httpPosted = []
  const adapter = createBridgeAdapter({
    getConfig: () => cfg,
    log: noopLog,
    now: () => clock,
    checkPublicUrl: noopCheckPublicUrl,
    registerWebhook: (p, fn) => { hooks[p] = fn; return () => delete hooks[p] },
    wsFactory: (u, opts) => {
      const ws = {
        url: u, headers: opts.headers, sent: [], readyState: 0, closed: false,
        onopen: null, onmessage: null, onclose: null, onerror: null,
        send(d) { this.sent.push(d) }, close() { this.closed = true; this.readyState = 3 },
      }
      wsList.push(ws)
      return ws
    },
    fetchImpl: async (url, init) => {
      httpPosted.push({ url: String(url), headers: init?.headers, body: JSON.parse(String(init?.body || '{}')) })
      return new Response(JSON.stringify({ messageId: 'br_http_1' }), { status: 200 })
    },
  })

  const events = []
  adapter.on((e) => events.push(e))
  await adapter.start()
  await new Promise((r) => setTimeout(r, 15))
  assert.ok(wsList[0], 'Bridge 应已发起 WS 连接')
  wsList[0].readyState = 1
  wsList[0].onopen?.({})
  assert.equal(adapter.ready(), true)
  assert.equal(wsList[0].headers.authorization, 'Bearer br_tok_secret_111')

  // WS 入站 & 出站
  wsList[0].onmessage?.({ data: JSON.stringify({ eventId: 'e1', messageId: 'm1', chatType: 'private', userId: 'u1', peerId: 'u1', text: 'hi bridge' }) })
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(events.find((e) => e.type === 'message')?.msg.text, 'hi bridge')
  await adapter.send('bridge:private:u1', [{ type: 'text', data: { text: 'pong ws' } }])
  assert.equal(JSON.parse(wsList[0].sent[0]).text, 'pong ws')

  // Webhook HMAC-SHA256 与防重放时间窗
  cfg.platforms.bridge.mode = 'webhook'
  const tsSec = Math.floor(clock / 1000)
  const payload = JSON.stringify({ eventId: 'e2', messageId: 'm2', chatType: 'group', groupId: 'g1', userId: 'u1', text: 'hook msg' })
  const sigHex = createHmac('sha256', 'br_wh_secret_222').update(`${tsSec}.${payload}`).digest('hex')
  const okWh = await hooks.bridge({
    method: 'POST',
    headers: { 'x-bridge-timestamp': String(tsSec), 'x-bridge-signature': `sha256=${sigHex}` },
    bodyText: payload,
    rawBody: Buffer.from(payload),
  })
  assert.equal(okWh.status, 200)

  const expiredWh = await hooks.bridge({
    method: 'POST',
    headers: { 'x-bridge-timestamp': String(tsSec - 600), 'x-bridge-signature': `sha256=${sigHex}` },
    bodyText: payload,
    rawBody: Buffer.from(payload),
  })
  assert.equal(expiredWh.status, 401)

  await adapter.send('bridge:group:g1', [{ type: 'text', data: { text: 'post bridge' } }])
  assert.equal(httpPosted[0].body.chatType, 'group')

  // 全 8 平台目录完整核对
  const chMgr = createChannels({ getMeta: getPlatformMeta })
  chMgr.add(adapter)
  assert.equal(chMgr.can('bridge:group:g1', 'threads'), true)
  const ids = getPlatformCatalog().map((p) => p.id)
  for (const expectedId of ['qq', 'telegram', 'feishu', 'qqbot', 'dingtalk', 'wecom', 'wechat-clawbot', 'bridge']) {
    assert.equal(ids.includes(expectedId), true, `平台注册表缺少 ${expectedId}`)
  }
  adapter.dispose()
})
