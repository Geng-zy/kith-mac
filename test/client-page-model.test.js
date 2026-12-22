import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { mergeFromPanel, normalize, publicConfig } from '../src/core/config.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const bundle = readFileSync(join(ROOT, 'client/client.js'), 'utf8')

let loader
runInNewContext(bundle, {
  window: { innerWidth: 1200, __ModuleLoader__: { load: (v) => { loader = v } } },
})
const React = {
  Component: class {},
  Fragment: 'fragment',
  createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
  useRef: (init) => ({ current: init }),
  useEffect() {},
  useCallback: (fn) => fn,
  useMemo: (fn) => fn(),
}
const primitives = { Button: 'dsh-button', Switch: 'dsh-switch', Toast: 'dsh-toast', writeClipboard: async () => {}, isDarwinDesktop: () => false }
const panel = loader.factory((name) => (name === 'react' ? React : primitives)).__panelTest

const TAB_KEYS = { overview: ['enabled'], mindsettings: ['mind'] }
const TAB_CONTENT = { overview: 'Overview', mind: 'MindHub', mindsettings: 'MindSettings', extensions: 'ExtensionsHub', about: 'About' }
const buildPageModel = (input) => panel.buildPageModel({ ...input, tabContent: TAB_CONTENT, tabKeys: TAB_KEYS })

const tabs = [
  { id: 'overview', group: 'home' },
  { id: 'mind', group: 'mind' },
  { id: 'mindsettings', group: 'mind' },
  { id: 'extensions', group: 'system' },
]

test('当前页与正文组件：内置页用 TAB_CONTENT，about 在系统分组且支持独立回退解析，旧路由平滑兼容', () => {
  const builtin = buildPageModel({ tabs, tab: 'mindsettings', draft: {}, cfg: {}, dirty: false })
  assert.equal(builtin.current.id, 'mindsettings')
  assert.equal(builtin.group.id, 'mind')
  assert.equal(builtin.body, 'MindSettings', '内置页正文来自 TAB_CONTENT')

  const about = buildPageModel({ tabs, tab: 'about', draft: {}, cfg: {}, dirty: false })
  assert.equal(about.current.id, 'about')
  assert.equal(about.group.id, 'system')
  assert.equal(about.body, 'About', 'about 页独立解析')

  const visibleWithAbout = panel.visibleTabs({ modules: [], config: {} })
  const systemGroup = panel.buildPageModel({
    tabs: visibleWithAbout,
    tab: 'about',
    draft: {},
    cfg: {},
    dirty: false,
  }).groups.find((g) => g.id === 'system')
  assert.equal(systemGroup.pages.at(-1).id, 'about', '系统分组末尾包含 about 导航项')
  const extNav = systemGroup.pages.find((p) => p.id === 'extensions')
  assert.equal(extNav?.label, '扩展')
  assert.equal(extNav?.search, '扩展 插件 自定义 安全模式 新建 导入 信任 工具 命令 钩子 定时')

  const legacyNow = buildPageModel({ tabs, tab: 'now', draft: {}, cfg: {}, dirty: false })
  assert.equal(legacyNow.current.id, 'mind', '旧路由 now 自动映射到合并页 mind')

  const legacyMods = buildPageModel({ tabs, tab: 'modules', draft: {}, cfg: {}, dirty: false })
  assert.equal(legacyMods.current.id, 'extensions', '旧路由 modules 平滑映射到扩展页')
  assert.equal(legacyMods.body, 'ExtensionsHub')

  const fallback = buildPageModel({ tabs, tab: '没有这一页', draft: {}, cfg: {}, dirty: false })
  assert.equal(fallback.current.id, 'overview', '认不出的页签回落到第一页')
})

test('脏标记：只认本页关心的键；没有改动时一律 false', () => {
  const cfg = { enabled: true, mind: { a: 1 } }
  const clean = buildPageModel({ tabs, tab: 'overview', draft: cfg, cfg, dirty: false })
  assert.equal(clean.tabDirty('overview'), false, '没有 dirty 时永远是 false')
  assert.equal(clean.tabDirty('extensions'), false)

  const dirtyDraft = { enabled: false, mind: { a: 1 } }
  const dirty = buildPageModel({ tabs, tab: 'overview', draft: dirtyDraft, cfg, dirty: true })
  assert.equal(dirty.tabDirty('overview'), true, 'enabled 变了 → overview 脏')
  assert.equal(dirty.tabDirty('mindsettings'), false, 'mind 没变 → mindsettings 不脏')
  assert.equal(dirty.tabDirty('extensions'), false)
})

test('动态平台接入模型：未保存新平台不污染侧栏，仅已接入平台进平台分组', () => {
  const unaddedCfg = { platforms: { qq: { enabled: true }, feishu: { enabled: false }, wecom: { enabled: false } } }
  assert.equal(panel.isPlatformAdded(unaddedCfg, null, 'qq'), true)
  assert.equal(panel.isPlatformAdded(unaddedCfg, null, 'feishu'), false)

  const dynTabs = panel.visibleTabs({ modules: [], config: unaddedCfg })
  const pendingModel = panel.buildPageModel({
    tabs: dynTabs,
    tab: 'platform:feishu',
    draft: unaddedCfg,
    cfg: unaddedCfg,
    dirty: false,
  })
  assert.equal(pendingModel.current.id, 'platform:feishu', '正在添加的平台能打开独立配置页')
  assert.equal(typeof pendingModel.body, 'function', '对应配置页组件可渲染')
  const sidebarPlatformIds = [...pendingModel.groups.find((g) => g.id === 'platforms').pages].map((p) => p.id)
  assert.deepEqual(sidebarPlatformIds, ['platforms', 'platform:qq'], '取消或保存前侧栏只保留已接入平台')
})

test('移除平台真清空：buildClearedPlatformSavePatch 经 mergeFromPanel 后不留残余密钥且从侧栏消失', () => {
  const populated = normalize({
    enabled: true,
    botQQ: '123456',
    platforms: {
      qq: { enabled: true, wsUrl: 'ws://127.0.0.1:3001', wsToken: 'tok_qq', httpToken: 'http_qq', botQQ: '123456' },
      telegram: { enabled: true, token: '123:tg_sec' },
      feishu: { enabled: true, appId: 'cli_1', appSecret: 'fs_sec', encryptKey: 'fs_enc', verificationToken: 'fs_vtok' },
      qqbot: { enabled: true, appId: 'qb_1', clientSecret: 'qb_sec' },
      dingtalk: { enabled: true, clientId: 'dt_1', clientSecret: 'dt_sec' },
      wecom: { enabled: true, corpId: 'ww_1', secret: 'wc_sec', token: 'wc_tok', encodingAesKey: 'wc_aes' },
      'wechat-clawbot': { enabled: true, botToken: 'wx_tok' },
      bridge: { enabled: true, wsUrl: 'wss://b.test/ws', accessToken: 'br_acc', webhookSecret: 'br_wh' },
    },
  })

  let cur = populated
  for (const pid of ['qq', 'telegram', 'feishu', 'qqbot', 'dingtalk', 'wecom', 'wechat-clawbot', 'bridge']) {
    const pubBefore = publicConfig(cur)
    assert.equal(panel.isPlatformAdded(pubBefore, null, pid), true, `${pid} 移除前应判定为已接入`)
    const patch = panel.buildClearedPlatformSavePatch(pubBefore, pid)
    cur = normalize(mergeFromPanel(cur, patch))
    const pubAfter = publicConfig(cur)
    assert.equal(panel.isPlatformAdded(pubAfter, null, pid), false, `${pid} 移除保存后不得留存密钥或重新复活`)
  }
})

test('M5-A2 前端契约：FIND_SECTIONS.group 注册 qq-humanize，state.live.json 同步默认配置，Group.tsx 零内联样式且懒拉取 /models', () => {
  const groupSections = panel.FIND_SECTIONS.group || []
  const replyIdx = groupSections.findIndex(([id]) => id === 'qq-reply-output')
  const humanizeIdx = groupSections.findIndex(([id]) => id === 'qq-humanize')
  assert.ok(replyIdx >= 0, 'group 分区应包含 qq-reply-output')
  assert.equal(humanizeIdx, replyIdx + 1, 'qq-humanize 应紧跟 qq-reply-output')
  assert.equal(groupSections[humanizeIdx][1], '发前去人机味自检')
  assert.match(groupSections[humanizeIdx][2], /去人机味.*DeepSeek Flash.*思考等级/)

  const live = JSON.parse(readFileSync(join(ROOT, 'docs/ui-baseline/state.live.json'), 'utf8'))
  assert.deepEqual(live.config.chat.humanize, normalize({}).chat.humanize)

  const groupSrc = readFileSync(join(ROOT, 'client/src/pages/Group.tsx'), 'utf8')
  assert.doesNotMatch(groupSrc, /style=\{\{/, 'Group.tsx 不得使用内联 style={{}}')
  assert.match(groupSrc, /fold="qq-humanize"\s+title="发前去人机味自检"/)
  assert.match(groupSrc, /（DSH 里没找到）/)
  assert.match(groupSrc, /let cancelled = false/)
})
