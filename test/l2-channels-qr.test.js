import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  CAPS,
  FeatureUnavailableError,
  L2_CAPS,
  createChannels,
} from '../src/channels/index.js'
import { getPlatformCatalog, getPlatformMeta } from '../src/channels/registry.js'
import { createQqAdapter } from '../src/channels/qq/adapter.js'
import { createTelegramAdapter } from '../src/channels/telegram/index.js'
import { createQrSessionManager } from '../src/core/qr.js'
import { scopeCoreForModule } from '../src/core/module-code.js'
import { createModuleApi } from '../src/core/module-api.js'
import { createModuleState } from '../src/core/module-state.js'
import { isPrivilegedQqTool } from '../src/chat/privileged-tools.js'
import { moduleOfTool } from '../src/core/usage-pricing.js'
import imagegenModule from '../src/modules/imagegen/index.js'
import songModule from '../src/modules/song/index.js'
import groupAdminModule from '../src/channels/qq/features/group-admin/index.js'
import { defineTool } from '../src/tools/tools.js'

const log = { info() {}, warn() {}, debug() {}, error() {}, child() { return this } }

test('core.qr 通过 scopeCoreForModule 实现跨模块隔离与 credential 脱敏，dispose 只清理本模块会话', async () => {
  const qr = createQrSessionManager()
  const hub = { deliver: async () => {}, sendText: async () => {} }
  const biliCore = scopeCoreForModule({ hub, qr, getConfig: () => ({}) }, 'bili')
  const otherCore = scopeCoreForModule({ hub, qr, getConfig: () => ({}) }, 'other')

  let callbackCred = null
  const sBili = biliCore.qr.create({
    url: 'https://passport.bilibili.com/qr/1',
    pollFn: async () => ({ status: 'confirmed', credential: { SESSDATA: 'sec-token-123' } }),
    onConfirmed: (res) => { callbackCred = res.credential },
  })
  assert.equal(sBili.provider, 'bili')
  assert.equal('credential' in sBili, false)

  const polled = await biliCore.qr.poll(sBili.id)
  assert.equal(polled.status, 'confirmed')
  assert.equal(polled.hasCredential, true)
  assert.equal('credential' in polled, false, '轮询返回值绝不能泄露 credential 明文')
  assert.deepEqual(callbackCred, { SESSDATA: 'sec-token-123' })

  const sOther = otherCore.qr.create({ url: 'https://example.com/other' })
  // 跨模块即使传入已有 id 也会被剥离重新生成，且无法抢占或触发另一模块的会话与定时器
  const sBiliWithCollision = biliCore.qr.create({ id: sOther.id, url: 'https://passport.bilibili.com/qr/2' })
  assert.notEqual(sBiliWithCollision.id, sOther.id)
  assert.match(sBiliWithCollision.qrDataUrl, /^data:image\/svg\+xml;base64,/)
  assert.throws(() => qr.create({ id: sOther.id, provider: 'other', url: 'https://dup' }), /已存在/)

  assert.throws(() => biliCore.qr.create({ provider: 'other', url: 'https://evil' }), /无权使用/)
  await assert.rejects(() => biliCore.qr.poll(sOther.id), /无权访问/)
  assert.throws(() => biliCore.qr.cancel(sOther.id), /无权访问/)
  assert.equal(biliCore.qr.get(sOther.id), null)
  assert.deepEqual(biliCore.qr.list().map((s) => s.id), [sBili.id, sBiliWithCollision.id])

  biliCore.qr.dispose()
  assert.equal(otherCore.qr.get(sOther.id)?.status, 'pending')
  qr.dispose()
})

test('L2 能力矩阵保留原有 15 项 CAPS 并扩展 features / can / require 与 FeatureUnavailableError', () => {
  assert.equal(Object.keys(CAPS).length, 15)
  for (const key of ['text', 'reply', 'images', 'quote', 'markdown', 'qrLogin', 'audioNative', 'threads']) {
    assert.ok(L2_CAPS[key], `L2_CAPS 缺少 ${key}`)
  }

  const channels = createChannels({ getMeta: getPlatformMeta })
  channels.add(createQqAdapter({ getConfig: () => ({ snowluma: {}, platforms: { qq: {} } }), log }))
  channels.add(createTelegramAdapter({ getConfig: () => ({ platforms: { telegram: {} } }), log }))

  const qqFeat = channels.features('qq:group:100')
  assert.equal(qqFeat?.platform, 'qq')
  assert.equal(qqFeat?.caps.text, true)
  assert.equal(qqFeat?.caps.audioNative, true)
  assert.equal(qqFeat?.caps.voice, true)

  const tgFeat = channels.features('telegram:private:200')
  assert.equal(tgFeat?.platform, 'telegram')
  assert.equal(tgFeat?.caps.text, true)
  assert.equal(tgFeat?.caps.markdown, true)
  assert.equal(tgFeat?.caps.threads, true)
  assert.equal(tgFeat?.caps.voice, false)

  assert.equal(channels.can('telegram:private:200', 'markdown'), true)
  assert.equal(channels.can('telegram:private:200', 'voice'), false)
  assert.doesNotThrow(() => channels.require('qq:group:100', 'groupAdmin'))
  assert.throws(
    () => channels.require('telegram:private:200', 'voice', '需要语音条能力'),
    (err) => err instanceof FeatureUnavailableError
      && err.platform === 'telegram'
      && err.capability === 'voice'
      && err.reason === '需要语音条能力',
  )

  const catalog = getPlatformCatalog()
  assert.equal(catalog.some((c) => c.id === 'qq' && c.navTarget === 'connect'), true)
  assert.equal(catalog.some((c) => c.id === 'telegram' && c.authType === 'bot-token'), true)
})

test('createModuleApi 向扩展暴露 api.features / api.can / api.require 且保持 API_VERSION=1', () => {
  const channels = createChannels({ getMeta: getPlatformMeta })
  channels.add(createTelegramAdapter({ getConfig: () => ({ platforms: { telegram: {} } }), log }))

  const state = createModuleState()
  const rec = {
    def: { id: 'probe', api: 1, name: 'probe', defaults: {} },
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
  state.live.set('probe', rec)

  const { makeApi } = createModuleApi({
    state,
    isDisposed: () => false,
    logger: log,
    getConfig: () => ({ ext: {} }),
    setConfig: () => {},
    version: '1.7.50',
    API_VERSION: 1,
    BUILTIN_DIR: '.',
    core: {
      channels,
      hub: {
        deliver: async () => {},
        sendText: async () => {},
        sendImage: async () => {},
        sendSegments: async () => {},
        sendFile: async () => {},
        sendVoiceFile: async () => {},
        runSystemTurn: async () => {},
      },
      ask: async () => '',
      onebot: { call: async () => null },
    },
    ctx: {},
    lib: () => null,
    defineTool,
    routesAtRoot: () => false,
    emit: () => {},
    cleanup: () => {},
  })

  const api = makeApi('probe', 'user', rec)
  assert.equal(api.apiVersion, 1)
  assert.equal(api.features('telegram:private:1')?.platform, 'telegram')
  assert.equal(api.can('telegram:private:1', 'markdown'), true)
  assert.equal(api.can('telegram:private:1', 'poke'), false)
  assert.throws(() => api.require('telegram:private:1', 'poke'), (err) => err?.name === 'FeatureUnavailableError')
})

test('跨平台标准化工具别名（draw_image / song_cover / group_admin）与能力降级', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-l2-tools-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))

  assert.equal(isPrivilegedQqTool('group_admin'), true)
  assert.equal(moduleOfTool('draw_image'), '生图')
  assert.equal(moduleOfTool('song_cover'), '翻唱')

  const channels = createChannels({ getMeta: getPlatformMeta })
  channels.add(createTelegramAdapter({ getConfig: () => ({ platforms: { telegram: {} } }), log }))
  channels.add({
    platform: 'noimg',
    start() {},
    stop() {},
    send: async () => ({}),
    on: () => () => {},
    ready: () => true,
    caps: { images: false },
  })

  // 1) song_cover + qq_song_cover 在无 voice 平台返回清晰降级提示
  const songBuilders = []
  songModule.setup({
    config: () => ({ song: { enabled: true, ownerOnly: false }, ownerQQ: '1' }),
    dataDir: (...p) => join(dir, ...p),
    log,
    can: (ref, cap) => channels.can(ref, cap),
    require: (ref, cap, reason) => channels.require(ref, cap, reason),
    use: () => null,
    route() {},
    command() {},
    rule() {},
    tool: (fn) => { songBuilders.push(fn) },
    core: { hub: { sendText: async () => {}, turnSendersAllOwner: () => true }, channels },
  })
  const tgSongTools = songBuilders.flatMap((b) => b({ chat: { chatId: 'telegram:private:10', kind: 'private', userId: '10' }, sessionId: 's' }))
  const songCover = tgSongTools.find((tl) => tl.name === 'song_cover')
  assert.ok(songCover)
  assert.equal(tgSongTools.some((tl) => tl.name === 'qq_song_cover'), false)
  const songFail = await songCover.execute({ song: '稻香' })
  assert.equal(songFail.ok, false)
  assert.match(songFail.message, /不支持.*语音条/)

  // 2) draw_image 在无 images 能力平台降级（使用不依赖本机 MFLUX 模型的 OpenAI 就绪配置）
  const drawBuilders = []
  imagegenModule.setup({
    config: () => ({
      enabled: true,
      ownerQQ: '1',
      imageGen: { enabled: true, provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1', apiKey: 'test-key' },
    }),
    dataDir: (...p) => join(dir, ...p),
    log,
    dsh: {},
    lazy: () => ({}),
    can: (ref, cap) => channels.can(ref, cap),
    require: (ref, cap, reason) => channels.require(ref, cap, reason),
    route() {},
    rule() {},
    tool: (fn) => { drawBuilders.push(fn) },
    core: { hub: { turnSendersAllOwner: () => true }, channels },
  })
  const noImgTools = drawBuilders.flatMap((b) => b({ chat: { chatId: 'noimg:private:1', kind: 'private', userId: '1' }, sessionId: 's' }))
  const drawTool = noImgTools.find((tl) => tl.name === 'draw_image')
  assert.ok(drawTool)
  assert.equal(noImgTools.some((tl) => tl.name === 'qq_draw_image'), false)
  const drawFail = await drawTool.execute({ prompt: '海浪' })
  assert.equal(drawFail.ok, false)
  assert.match(drawFail.message, /不支持.*图片/)

  // 3) group_admin + qq_group_admin 双别名均挂载
  const adminBuilders = []
  groupAdminModule.setup({
    core: {
      hub: { turnHasOwner: () => true, groupName: async () => 'g' },
      onebot: { call: async () => ({}) },
      channels,
      groupRoles: { peek: () => '', canManage: () => true, label: () => '群主', get: async () => 'owner' },
    },
    require: (ref, cap, reason) => channels.require(ref, cap, reason),
    on() {},
    isOwner: () => true,
    config: () => ({ allow: { groups: [] }, ownerQQ: '1' }),
    reply: async () => {},
    log,
    context() {},
    rule() {},
    tool: (fn) => { adminBuilders.push(fn) },
    route() {},
  })
  const gaTools = adminBuilders.flatMap((b) => b({ chat: { kind: 'group', chatId: 'qq:group:1', groupId: '1' }, level: 'full', sessionId: 's' }))
  assert.ok(gaTools.some((tl) => tl.name === 'group_admin'))
  assert.equal(gaTools.some((tl) => tl.name === 'qq_group_admin'), false)
})

test('Platforms.tsx 源码消除平台硬编码判断并包含统一 QR 登录组件与 L2 能力矩阵', () => {
  const src = readFileSync(new URL('../client/src/pages/Platforms.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /p\.platform\s*===\s*['"](qq|telegram)['"]/)
  assert.match(src, /QrLoginCard/)
  assert.match(src, /L2 能力矩阵/)
})
