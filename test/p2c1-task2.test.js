// P2-C1 Task 2 回归测试：默认配置收紧、死键清理、ownerId 兼容、工具 Schema 去重与兼容分发、voice 跨平台内置化、UI 收口。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { DEFAULTS, normalize } from '../src/core/config.js'
import { checkAllowed, isOwner } from '../src/core/access.js'
import { isAllowedInbound } from '../src/channels/shared/adapter-helpers.js'
import { moduleLabel, moduleOfTool } from '../src/core/usage-pricing.js'
import { TOOL_ALIASES, resolveToolName } from '../src/core/tools.js'
import { BUILTINS } from '../src/modules/index.js'
import { QQ_FEATURES } from '../src/channels/qq/features/index.js'
import { createImageGen } from '../src/features/imagegen.js'
import { registerModuleRoutes } from '../src/features/module-routes.js'

test('默认配置收紧且死键已移除（含 approvalNotify / webdav / chat.secretary 归一化）', () => {
  assert.equal(DEFAULTS.diary.enabled, false)
  assert.equal(DEFAULTS.qzoneSocial.enabled, false)
  assert.equal(DEFAULTS.voice.autoChance, 0.10)
  assert.equal(DEFAULTS.voice.autoMaxChars, 65)
  assert.equal(DEFAULTS.stickers.caption, true)
  assert.equal(DEFAULTS.stickers.react, true)
  assert.equal(DEFAULTS.stickers.reactChance, 0.12)
  assert.equal(DEFAULTS.stickers.autoChance, 0.12)
  assert.equal(DEFAULTS.merge.waitSec, 3)
  assert.equal(DEFAULTS.merge.maxSec, 9)
  assert.equal(DEFAULTS.chat.seedHistory, true)
  assert.equal(DEFAULTS.chat.compaction.triggerRatio, 0.55)
  assert.equal(DEFAULTS.group.mustMaxPerHour, 20)
  assert.equal(DEFAULTS.backup.remote.keep, 10)
  assert.equal('communityMigrated' in DEFAULTS, false)
})

test('M1-D 心智拟人推荐默认参数与可调范围核对', async () => {
  const { paramOf } = await import('../src/mind/params.js')
  const cap = paramOf('motivation.dailyOutreachCap')
  assert.equal(cap?.def, 2)
  assert.equal(cap?.min, 0)
  assert.equal(cap?.max, 10)
  assert.equal(cap?.step, 1)
  assert.equal(paramOf('motivation.outreachWaitHours')?.def, 4)
  assert.equal(paramOf('relations.ignoreDisliked')?.def, 0.75)
  assert.equal(paramOf('emotion.sleepSoften')?.def, 0.45)
  assert.equal(paramOf('emotion.appraiseAmbient')?.def, true)
  assert.equal(paramOf('models.effort.privacy')?.def, 'low')
})

test('默认配置归一化（续：死键与新字段校验）', () => {
  assert.equal('approvalNotify' in DEFAULTS, false)
  assert.equal('intervalMin' in DEFAULTS.qzoneSocial, false)
  assert.equal('keepChatlogSet' in DEFAULTS.memory, false)

  const d = normalize({
    communityMigrated: { a: true },
    approvalNotify: false,
    qzoneSocial: { intervalMin: 15 },
    memory: { keepChatlogDays: 5, keepChatlogSet: true },
    backup: { remote: { provider: 'webdav', webdav: { url: 'https://dav.example/dav', username: 'u', password: 'p', configOnly: true } } },
    chat: { secretary: { enabled: true, provider: 'openai', model: 'gpt-4o-mini', maxRecent: 999, groups: { 100: { enabled: false, provider: 'p', model: 'm' } } } },
    imageGen: { codex: { model: 'gpt-image-1.5' } },
  })
  assert.equal('communityMigrated' in d, false)
  assert.equal('approvalNotify' in d, false)
  assert.equal(d.notice.approval, false)
  assert.equal('intervalMin' in d.qzoneSocial, false)
  assert.deepEqual(Object.keys(d.memory), ['keepChatlogDays'])
  assert.equal(d.backup.remote.keep, 10)
  assert.equal(d.backup.remote.provider, 'webdav')
  assert.deepEqual(d.backup.remote.webdav, { url: 'https://dav.example/dav', username: 'u', password: 'p', configOnly: true })
  assert.equal(normalize({ backup: { remote: { webdav: { url: 'ftp://bad.example' } } } }).backup.remote.webdav.url, '')
  assert.equal(d.chat.secretary.enabled, true)
  assert.equal(d.chat.secretary.maxRecent, 100)
  assert.deepEqual(d.chat.secretary.groups['100'], { enabled: false, provider: 'p', model: 'm' })
  assert.equal(d.imageGen.codex.model, 'gpt-image-1.5')
  assert.equal(normalize({ imageGen: { codex: { model: 'gpt-image-2' } } }).imageGen.codex.model, 'gpt-image-2')
})

test('非 QQ 平台主字段为 ownerId 并兼容旧 ownerQQ；allow/access 统一识别', () => {
  for (const p of ['telegram', 'feishu', 'qqbot', 'dingtalk', 'wecom', 'wechat-clawbot', 'bridge']) {
    assert.equal('ownerId' in DEFAULTS.platforms[p], true)
    assert.equal('ownerQQ' in DEFAULTS.platforms[p], false)
  }
  const fromOwnerId = normalize({ platforms: { telegram: { enabled: true, ownerId: 'tg_admin' } } })
  assert.equal(fromOwnerId.platforms.telegram.ownerId, 'tg_admin')
  assert.equal(isOwner(fromOwnerId, 'tg_admin', 'telegram:private:tg_admin'), true)
  assert.equal(checkAllowed(fromOwnerId, { chatId: 'telegram:private:tg_admin', kind: 'private', userId: 'tg_admin' }).allowed, true)
  assert.equal(isAllowedInbound({ cfg: fromOwnerId.platforms.telegram, platform: 'telegram', kind: 'private', userId: 'tg_admin' }), true)

  const fromLegacy = normalize({ platforms: { feishu: { enabled: true, ownerQQ: 'ou_legacy' } } })
  assert.equal(fromLegacy.platforms.feishu.ownerId, 'ou_legacy')
  assert.equal(isAllowedInbound({ cfg: fromLegacy.platforms.feishu, platform: 'feishu', kind: 'private', userId: 'ou_legacy' }), true)
})

test('usage-pricing 补充后台模块中文标签与 generate_video 工具归属', () => {
  assert.equal(moduleLabel('system:chat-secretary'), '群聊秘书（后台）')
  assert.equal(moduleLabel('system:image-recovery'), '图片纠偏（后台）')
  assert.equal(moduleLabel('system:input-rejection-notice'), '内容审核提示（后台）')
  assert.equal(moduleOfTool('generate_video'), '生视频')
  assert.equal(moduleOfTool('qq_generate_video'), '生视频')
})

test('voice 提升为 BUILTINS 跨平台模块并脱离 QQ_FEATURES', () => {
  const voiceBuiltin = BUILTINS.find((m) => m.id === 'voice')
  assert.ok(voiceBuiltin, 'BUILTINS 应包含 voice')
  assert.equal(voiceBuiltin.platforms, undefined)
  assert.equal(QQ_FEATURES.some((m) => m.id === 'voice'), false)
  assert.equal(existsSync(new URL('../src/channels/qq/features/voice/index.js', import.meta.url)), false)
})

test('工具 Schema 去重（无 qq_* 重复定义）且 /modules/tool 兼容 qq_* 分发', async () => {
  assert.equal(TOOL_ALIASES.qq_draw_image, 'draw_image')
  assert.equal(resolveToolName('qq_song_cover'), 'song_cover')
  assert.equal(resolveToolName('qq_generate_video'), 'generate_video')
  assert.equal(resolveToolName('qq_group_admin'), 'group_admin')
  assert.equal(resolveToolName('draw_image'), 'draw_image')

  /** @type {Map<string, (req: unknown) => Promise<unknown>>} */
  const routes = new Map()
  let calledWith = null
  registerModuleRoutes({
    route: (path, fn) => routes.set(path, fn),
    readBody: async () => ({ name: 'qq_draw_image', args: { prompt: 'sea' } }),
    query: () => ({}),
    getConfig: () => /** @type {import('../types/kith-core.d.ts').ConfigObject} */ (normalize({ ownerQQ: '10001', allow: { private: ['10001'], groups: [] } })),
    mods: {
      dir: () => '/tmp',
      status: () => [],
      promptFor: () => '',
      sync: async () => {},
      reload: async () => null,
      create: () => ({ ok: true }),
      fork: () => ({ ok: true }),
      commands: () => [],
      claim: async () => false,
      panelSource: () => null,
      buildTools: () => [{
        name: 'draw_image',
        description: 'canonical tool',
        parameters: {},
        execute: async (args) => { calledWith = args; return { ok: true, message: 'done' } },
      }],
    },
    community: {
      list: async () => ({}),
      progress: () => ({}),
      install: async () => ({}),
      remove: async () => ({}),
    },
    hub: {
      capture: async (fn) => ({ result: await fn(), sent: [] }),
      sendText: async () => {},
      deliver: async () => [],
      simulateTurn: () => {},
    },
    parseCommand: () => null,
    send: () => {},
    openFolder: () => ({}),
    root: '.',
    apiVersion: 1,
  })
  const handler = routes.get('/modules/tool')
  assert.ok(handler)
  const out = /** @type {{ ok: boolean, result?: { ok?: boolean, message?: string } }} */ (await handler({}, {}))
  assert.equal(out.ok, true)
  assert.deepEqual(calledWith, { prompt: 'sea' })
})

test('imagegen 本地模式在未开启时不放行；旧 local 字段与 video.provider=local 平滑兼容', async () => {
  const gen = createImageGen({
    getConfig: () => ({ imageGen: { enabled: false, provider: 'local' } }),
    log: { info() {}, warn() {}, debug() {} },
    localImage: { status: () => ({ ready: true }), generate: async () => Buffer.from([]) },
  })
  assert.equal(gen.enabled(), false)
  assert.equal(gen.localReady(), false)
  await assert.rejects(() => gen.generate('fish'), /生图还没开启/)

  const legacy = normalize({
    local: { tts: true, image: true, song: true, asr: true, video: true, videoTimeoutMin: 30, hashes: { tts: 'a'.repeat(64) }, ffmpegPath: '/opt/bin/ffmpeg' },
    video: { provider: 'local' },
  })
  assert.deepEqual(legacy.local, { ffmpegPath: '/opt/bin/ffmpeg' })
  assert.equal(legacy.video.provider, 'minimax')

  const winFolder = normalize({ diary: { rich: { folder: 'D:\\pics' }, archive: { folder: 'C:/archive' } } })
  assert.equal(winFolder.diary.rich.folder, '')
  assert.equal(winFolder.diary.archive.folder, '')
})

test('UI 收口：Browser 已合并到 Security、FormKit secret 含防自动填充属性、最后 5 处 QQ 硬编码已清理', () => {
  assert.equal(existsSync(new URL('../client/src/pages/Browser.tsx', import.meta.url)), false)
  const tabContent = readFileSync(new URL('../client/src/lib/tabContent.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(tabContent, /browser:\s*Browser/)
  assert.doesNotMatch(tabContent, /browser:\s*\[\s*['"]browser['"]\s*\]/)
  assert.match(tabContent, /security:\s*\[\s*['"]security['"],\s*['"]browser['"]\s*\]/)
  const built = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')
  assert.doesNotMatch(built, /id:\s*["']browser["'],\s*label:\s*["']浏览器["']/)

  const formKit = readFileSync(new URL('../client/src/components/FormKit.tsx', import.meta.url), 'utf8')
  assert.match(formKit, /name=\{path\}/)
  assert.match(formKit, /autoComplete="new-password"/)

  const security = readFileSync(new URL('../client/src/pages/Security.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(security, /取联动密钥、取联动密钥/)
  assert.match(security, /browser\.useDshSidebar/)

  const kithPage = readFileSync(new URL('../client/src/pages/KithPage.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(kithPage, /isPlatformAdded\(cfg,\s*st,\s*'qq'\)/)

  const overview = readFileSync(new URL('../client/src/pages/Overview.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(overview, /QQ 网关未就绪/)
  assert.doesNotMatch(overview, /不会发到 QQ/)

  const navigation = readFileSync(new URL('../client/src/components/Navigation.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(navigation, /正常发送 QQ 回复/)
})
