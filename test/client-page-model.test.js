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
const buildPageModel = (input) => panel.buildPageModel({ ...input, tabContent: TAB_CONTENT, tabKeys: TAB_KEYS, extPage: 'ExtPage' })

const tabs = [
  { id: 'overview', group: 'home' },
  { id: 'mind', group: 'mind' },
  { id: 'mindsettings', group: 'mind' },
]

test('自定义面板挂到它声明的页面，未声明的进「系统与扩展」组', () => {
  const mods = [
    { id: 'panel-on-now', name: '挂在她现在', tab: 'mind', running: 'user', panel: true, settings: [] },
    { id: 'panel-alone', name: '独立面板', description: '独立面板的描述', running: 'user', panel: true, settings: [{ label: '开关' }] },
    { id: 'off-one', name: '关着的', tab: 'mind', running: 'off', panel: true, settings: [] },
  ]
  const m = buildPageModel({ mods, tabs, tab: 'overview', draft: {}, cfg: {}, dirty: false })
  assert.deepEqual([...m.embeddedModules.mind].map((x) => x.id), ['panel-on-now'], '声明了 mind 且开着的面板挂到 mind')
  assert.deepEqual([...m.extTabs].map((t) => t.id), ['ext:panel-alone'], '没声明页面的进系统与扩展组')
  assert.equal(m.extTabs[0].label, '独立面板')
  assert.equal(m.extTabs[0].group, 'system')
  assert.match(m.extTabs[0].search, /独立面板的描述/, '搜索文本拼 description')
  assert.match(m.extTabs[0].search, /开关/, '也拼 settings 的 label')
  assert.ok(![...m.groups].some((g) => [...g.pages].some((p) => p.id === 'off-one')), '关着的模块不出现在导航里')
})

test('内置扩展面板：running=builtin 且有 panel 才算；user 模块要有 settings 或 panel', () => {
  const mods = [
    { id: 'b1', name: 'builtin 有面板', running: 'builtin', panel: true },
    { id: 'b2', name: 'builtin 没面板', running: 'builtin' },
    { id: 'u1', name: 'user 有设置', running: 'user', settings: [{ label: 'x' }] },
    { id: 'u2', name: 'user 什么都没有', running: 'user', builtin: true },
  ]
  const m = buildPageModel({ mods, tabs, tab: 'overview', draft: {}, cfg: {}, dirty: false })
  const ids = [...m.extTabs].map((t) => t.id)
  assert.deepEqual(ids.sort(), ['ext:b1', 'ext:u1'], 'b2 与 u2 不该出现')
})

test('当前页与正文组件：内置页用 TAB_CONTENT，扩展页用 ExtPage，about 在系统分组且支持独立回退解析', () => {
  const mods = [{ id: 'solo', name: '独立', running: 'user', panel: true, settings: [] }]
  const builtin = buildPageModel({ mods, tabs, tab: 'mindsettings', draft: {}, cfg: {}, dirty: false })
  assert.equal(builtin.current.id, 'mindsettings')
  assert.equal(builtin.group.id, 'mind')
  assert.equal(builtin.body, 'MindSettings', '内置页正文来自 TAB_CONTENT')

  const about = buildPageModel({ mods, tabs, tab: 'about', draft: {}, cfg: {}, dirty: false })
  assert.equal(about.current.id, 'about')
  assert.equal(about.group.id, 'system')
  assert.equal(about.body, 'About', 'about 页独立解析')

  const visibleWithAbout = panel.visibleTabs({ modules: [], config: {} })
  const systemGroup = panel.buildPageModel({
    mods: [],
    tabs: visibleWithAbout,
    tab: 'about',
    draft: {},
    cfg: {},
    dirty: false,
  }).groups.find((g) => g.id === 'system')
  assert.equal(systemGroup.pages.at(-1).id, 'about', '系统分组末尾包含 about 导航项')

  const legacy = buildPageModel({ mods, tabs, tab: 'now', draft: {}, cfg: {}, dirty: false })
  assert.equal(legacy.current.id, 'mind', '旧路由 now 自动映射到合并页 mind')

  const ext = buildPageModel({ mods, tabs, tab: 'ext:solo', draft: {}, cfg: {}, dirty: false })
  assert.equal(ext.current.id, 'ext:solo')
  assert.equal(ext.current.ext, 'solo')
  assert.equal(ext.body, 'ExtPage', '扩展页正文是 ExtPage')

  const fallback = buildPageModel({ mods, tabs, tab: '没有这一页', draft: {}, cfg: {}, dirty: false })
  assert.equal(fallback.current.id, 'overview', '认不出的页签回落到第一页')
})

test('脏标记：只认本页关心的键；扩展页比整块 ext；没有改动时一律 false', () => {
  const mods = [{ id: 'solo', name: '独立', tab: 'now', running: 'user', panel: true, settings: [] }]
  const cfg = { enabled: true, mind: { a: 1 }, ext: { solo: { x: 1 }, other: { y: 2 } } }
  const clean = buildPageModel({ mods, tabs, tab: 'overview', draft: cfg, cfg, dirty: false })
  assert.equal(clean.tabDirty('overview'), false, '没有 dirty 时永远是 false')
  assert.equal(clean.tabDirty('ext:solo'), false)

  const dirtyDraft = { enabled: false, mind: { a: 1 }, ext: { solo: { x: 9 }, other: { y: 2 } } }
  const dirty = buildPageModel({ mods, tabs, tab: 'overview', draft: dirtyDraft, cfg, dirty: true })
  assert.equal(dirty.tabDirty('overview'), true, 'enabled 变了 → overview 脏')
  assert.equal(dirty.tabDirty('mindsettings'), false, 'mind 没变 → mindsettings 不脏')
  assert.equal(dirty.tabDirty('ext:solo'), true, '扩展自己的 ext 变了 → 那个扩展页脏')
  assert.equal(dirty.tabDirty('ext:other'), false)
})

test('动态平台接入模型：未保存新平台不污染侧栏，仅已接入平台进平台分组', () => {
  const unaddedCfg = { platforms: { qq: { enabled: true }, feishu: { enabled: false }, wecom: { enabled: false } } }
  assert.equal(panel.isPlatformAdded(unaddedCfg, null, 'qq'), true)
  assert.equal(panel.isPlatformAdded(unaddedCfg, null, 'feishu'), false)

  const dynTabs = panel.visibleTabs({ modules: [], config: unaddedCfg })
  const pendingModel = panel.buildPageModel({
    mods: [],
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
