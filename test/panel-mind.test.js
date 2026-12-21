// 面板的心智核心页面：心智设置按参数表生成（每项有默认值、依据、说明，高级项可收起），记忆页显示原始记录对照。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { GROUPS, PARAMS, defaults } from '../src/mind/params.js'

function setupPanel({ globals = {}, onEffect = () => {} } = {}) {
  const source = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')
  let loader
  new Script(source).runInNewContext({
    window: { innerWidth: 1200, __ModuleLoader__: { load: (value) => { loader = value } } },
    ...globals,
  })
  let hook = 0
  const slots = []
  const React = {
    Component: class {}, Fragment: 'fragment',
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: (initial) => {
      const i = hook++
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial
      return [slots[i], (value) => { slots[i] = typeof value === 'function' ? value(slots[i]) : value }]
    },
    useRef: (initial) => {
      const i = hook++
      if (!(i in slots)) slots[i] = { current: initial }
      return slots[i]
    },
    useEffect: onEffect, useCallback: (fn) => fn, useMemo: (fn) => fn(),
  }
  const primitives = { Button: 'dsh-button', Switch: 'dsh-switch', Toast: 'dsh-toast', writeClipboard: async () => {}, isDarwinDesktop: () => false }
  const panel = loader.factory((name) => name === 'react' ? React : primitives).__panelTest
  const render = (component, props) => { hook = 0; return component(props) }
  return { panel, slots, render }
}

/** 树里所有某种组件的元素。 */
function findAll(node, type, out = []) {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) { for (const x of node) findAll(x, type, out); return out }
  if (node.type === type) out.push(node)
  for (const c of node.children || []) findAll(c, type, out)
  return out
}
const textOf = (node) => (node == null ? '' : typeof node !== 'object' ? String(node) : Array.isArray(node) ? node.map(textOf).join('') : (node.children || []).map(textOf).join(''))

test('点击当前侧栏分组只切换展开状态，收起后子页退出 Tab 导航', () => {
  const { panel, render } = setupPanel()
  const groups = [
    { id: 'home', label: '概览', pages: [{ id: 'overview', label: '概览' }] },
    { id: 'qq', label: 'QQ 会话', pages: [{ id: 'connect', label: '连接' }, { id: 'access', label: '白名单与权限' }] },
  ]
  const calls = []
  const props = {
    groups, current: { id: 'access', group: 'qq' },
    go: (id) => calls.push(['go', id]), toggleGroup: (id) => calls.push(['toggle', id]), dirtyOf: () => false,
  }
  for (const expanded of [true, false]) {
    const tree = render(panel.WorkspaceNav, { ...props, collapsedGroup: expanded ? null : 'qq' })
    const qq = findAll(tree, 'button').find((b) => textOf(b) === 'QQ 会话')
    assert.equal(qq.props['aria-expanded'], expanded)
    assert.equal(qq.props['aria-current'], 'true')
    qq.props.onClick()
    const nav = render(panel.PageNav, findAll(tree, panel.PageNav)[0].props)
    assert.equal(nav.children[0].props.inert, expanded ? undefined : 'inert')
    assert.equal(findAll(nav, 'button').find((b) => b.props['aria-current'] === 'page').children[0], '白名单与权限')
  }
  const tree = render(panel.WorkspaceNav, props)
  findAll(tree, 'button').find((b) => textOf(b) === '概览').props.onClick()
  assert.deepEqual(calls, [['toggle', 'qq'], ['toggle', 'qq'], ['go', 'overview']])
})

test('概览以运行状态为标题，显示保存的聊天和生图配置', () => {
  const { panel, render } = setupPanel()
  const st = {
    config: { enabled: true, model: { model: 'chat-test', vision: 'off' }, voice: { asr: true }, imageGen: { enabled: true, provider: 'codex', codex: { model: 'image-test' } } },
    onebot: { state: 'connected' }, mood: { label: '平平常常', value: 57 },
    sessions: { 'private:1': {}, 'group:2': {}, 'system:diary': {} },
    modules: [{ id: 'voice', running: true }, { id: 'imagegen', running: true }],
  }
  const overview = () => textOf(render(panel.Overview, { st, toast() {}, go() {}, connection: { cls: 'ok', text: 'QQ 已连接' } }))
  assert.match(overview(), /QQ 已连接.*正式模式.*聊天模型chat-test.*生图配置Codex · image-test/)
  assert.match(overview(), /语音转写成文字/)
  assert.match(overview(), /消息接收能力2 个会话/)
  assert.match(overview(), /合并转发展开文字和图片视频显示消息提示/)
  assert.doesNotMatch(overview(), /平平常常|57 \/ 100/)
  st.config.imageGen.enabled = false
  assert.match(overview(), /生图配置未启用/)
})

test('工作台侧栏精简为 5 大功能组 + 概览，平台按接入状态动态挂载，外部模块不占核心页', () => {
  const { panel } = setupPanel()
  const modules = ['voice', 'imagegen', 'diary', 'song', 'stickers', 'video', 'bili'].map((id) => ({ id, running: 'builtin' }))
  const visible = panel.visibleTabs({ modules, config: { platforms: { qq: { enabled: true } } } })
  const tabGroups = () => new Map(panel.visibleTabs({ modules, config: { platforms: { qq: { enabled: true } } } }).map(({ id, group }) => [id, group]))
  const groups = tabGroups()
  assert.deepEqual([...panel.NAV_GROUPS.map((g) => g.id)], ['home', 'mind', 'platforms', 'qq', 'media', 'system'])
  assert.equal(panel.TABS.length, 18, '静态侧栏精确为 概览 + 17 项功能（含系统分组末尾的关于）')
  assert.equal(groups.get('mind'), 'mind')
  assert.equal(groups.get('memory'), 'mind')
  assert.equal(groups.get('people'), 'mind')
  assert.equal(groups.get('selfmind'), 'mind')
  assert.equal(groups.get('mindsettings'), 'mind')
  assert.equal(groups.get('audio'), 'media')
  assert.equal(groups.get('visual'), 'media')
  assert.equal(groups.get('bili'), 'media')
  assert.equal(groups.get('platform:qq'), 'platforms')
  assert.equal(groups.has('diary'), false, 'diary 已并入统一 QQ 平台页，不再单列在会话下')
  assert.equal(groups.has('platform:feishu'), false, '未添加的平台默认不占用左侧栏')
  assert.equal(groups.get('runtime'), 'system')
  assert.equal(groups.get('extensions'), 'system')
  assert.equal(groups.get('about'), 'system', 'about 位于系统分组末尾，便于直接点击')
  assert.equal(panel.NAV_GROUPS.find((g) => g.id === 'system').pages.at(-1).id, 'about')
  assert.ok(visible.length === 19, '静态 18 项 + 已接入 QQ 1 项')
  for (const id of ['pet', 'douyin', 'heybox']) assert.equal(groups.has(id), false)
  modules.push({ id: 'pet', running: 'user' }, { id: 'douyin', running: null }, { id: 'heybox', running: 'user' })
  for (const id of ['pet', 'douyin', 'heybox']) assert.equal(tabGroups().has(id), false, `${id} 已经是外部模块，核心不再有页面`)
  assert.equal(new Set(panel.TABS.map((t) => t.id)).size, panel.TABS.length)
  for (const tab of panel.TABS) assert.equal(typeof panel.TAB_CONTENT[tab.id], 'function', tab.id)
})

test('白名单与权限页可单独选择哪些 QQ 会话有生图权限', () => {
  const { panel, slots, render } = setupPanel()
  slots[0] = { private: { 33: '白名单好友' }, groups: { 33: '白名单群' } }
  const allowed = { private: ['11', '22', '33'], groups: ['33', '44'] }
  let draft = { ownerQQ: '11', botQQ: '22', allow: allowed, drawAllow: { private: ['33'], groups: [] } }
  const props = () => ({ st: { config: { allow: allowed }, modules: [] }, draft, setDraft: (update) => { draft = update(draft) } })
  const show = () => render(panel.DrawChatPermissions, props())
  const chips = () => findAll(show(), 'button')
  assert.equal(findAll(render(panel.TAB_CONTENT.access, props()), panel.DrawChatPermissions).length, 1)
  const imageProps = { ...props(), draft: { ...draft, imageGen: { provider: 'local' } } }
  assert.equal(findAll(render(panel.TAB_CONTENT.imagegen, imageProps), panel.DrawChatPermissions).length, 0)
  const [card] = findAll(show(), panel.Card)
  const folded = render(panel.Card, card.props)
  assert.equal(folded.type, 'details')
  assert.equal(folded.props.id, 'ab-section-qq-draw-allow')
  assert.equal(folded.props.open, undefined)
  assert.equal(folded.children[0].type, 'summary')
  assert.equal(card.props.title, '生图白名单')
  assert.match(card.props.desc, /管理员有权限画图/)
  assert.deepEqual(chips().map(textOf), ['白名单好友33', '白名单群33', '群44'])
  assert.deepEqual(chips().map((button) => button.props['aria-pressed']), [true, false, false])
  chips()[1].props.onClick()
  chips()[0].props.onClick()
  assert.deepEqual(chips().map((button) => button.props['aria-pressed']), [false, true, false])
  assert.equal(JSON.stringify(draft.allow), JSON.stringify(allowed))
  assert.deepEqual([...draft.platforms.qq.drawAllow.private], [])
  assert.deepEqual([...draft.platforms.qq.drawAllow.groups], ['33'])
})

test('心智设置：按分类显示，搜索可跨分类，默认值和依据可展开', () => {
  const { panel, slots, render } = setupPanel()
  slots[0] = { ok: true, groups: GROUPS, params: PARAMS, values: defaults(), saved: { 'memory.reconsolidation': 0.2 } }
  slots[1] = false
  const renderRows = () => findAll(render(panel.MindSettings, { toast() {} }), panel.Row)
  let rows = renderRows()
  assert.deepEqual(rows.map((r) => r.props.label), PARAMS.filter((p) => p.group === 'identity' && !p.advanced).map((p) => p.label))
  for (const r of rows) assert.match(textOf(r.props.details), /默认：.*依据：/)
  assert.match(textOf(rows.find((r) => r.props.label === '年龄').props.details), /只有你能改/)
  const ctlOf = (label) => rows.find((r) => r.props.label === label).children[0]
  assert.equal(ctlOf('时区').props.number, false)
  slots[2] = 'attention'
  rows = renderRows()
  assert.equal(ctlOf('单一注意力').type, panel.Switch)
  slots[2] = 'memory'
  rows = renderRows()
  assert.equal(ctlOf('记忆改写程度').type, panel.MindInput)
  assert.equal(ctlOf('记忆改写程度').props.number, true)
  // 改过的那项有「恢复默认」
  assert.match(textOf(rows.find((r) => r.props.label === '记忆改写程度')), /恢复默认/)
  assert.doesNotMatch(textOf(rows.find((r) => r.props.label === '记性')), /恢复默认/)
  slots[2] = 'identity'
  slots[3] = '记忆改写程度'
  assert.deepEqual(renderRows().map((r) => r.props.label), ['记忆改写程度'])
  // 已去重的 5 项记忆/向量参数不再在心智参数中重复渲染
  slots[1] = true
  for (const dedupedLabel of ['跨会话使用你们私聊的日常片段', '向量模型', '精排模型']) {
    slots[3] = dedupedLabel
    assert.ok(!renderRows().some((r) => r.props.label === dedupedLabel), `已收口到「记忆与知识」的「${dedupedLabel}」不应在心智参数重复显示`)
  }
  slots[1] = false
  slots[3] = '精排最多等多久'
  assert.equal(renderRows().length, 0)
  slots[1] = true
  assert.deepEqual(renderRows().map((r) => r.props.label), ['精排最多等多久'])
  // 心智参数的本地分组也不再重复渲染 MindLocalModel
  slots[3] = ''
  slots[2] = 'local'
  assert.equal(findAll(render(panel.MindSettings, { toast() {} }), panel.MindLocalModel).length, 0)
})

test('心智设置：心智核心没起来时说明原因', () => {
  const { panel, slots, render } = setupPanel()
  slots[0] = { ok: false, message: '心智核心没起来，看日志里的原因' }
  assert.match(JSON.stringify(render(panel.MindSettings, { toast() {} })), /心智核心没起来/)
})

test('记忆页：显示清楚程度和种类；改写过的给你看原来记的', () => {
  const { panel, slots, render } = setupPanel()
  slots[0] = { ok: true, status: { counts: { perception: 12, memory: { live: 2, archived: 1 } } }, usage: { tokens: 34567 }, sleep: null, dreams: [{ at: 1, text: '梦见在海里', remembered: true }], pending: 1 }
  slots[1] = [{ id: 'a', at: Date.UTC(2026, 10, 9), gist: '甲好像周一喝了奶茶', kind: 'event', level: 'vague', original: { gist: '甲周一喝奶茶' }, emotion: { name: '开心' } }]
  const tree = render(panel.MindMemory, { toast() {} })
  const text = textOf(tree)
  assert.match(text, /甲好像周一喝了奶茶/)
  assert.match(text, /原来记的：甲周一喝奶茶/)
  assert.match(text, /只记得大概/)
  assert.match(text, /34\.6K/)
  assert.match(text, /梦见在海里/)
  assert.match(text, /1 个聊天有还没记下的新消息/)
})

test('她现在：身体状态条、心情、此刻的感受（带对象）；三种投喂方法都写在页面上', () => {
  const { panel, slots, render } = setupPanel()
  slots[0] = {
    ok: true, now: '2026年11月10日 周二 10:00', ownerQQ: '1', hunger: true, feedOnlyByOwner: false,
    body: { energy: 0.4, sleepiness: 0.3, hunger: 0.7, asleep: false, groggy: false, shift: 0, lastMeal: { at: Date.now() - 3600000, food: '奶茶', by: 'qq:1' }, lastSleep: { hours: 7.5, quality: 0.94, wokenBy: '' } },
    mood: { v: 0.3, a: 0.1, label: '心情不错' },
    emotions: [{ name: '感激', intensity: 0.5, target: 'qq:1', targetName: '管理员', why: '想起：给我吃了奶茶', source: 'recall', hidden: false, at: Date.now() }],
    history: [],
  }
  slots[1] = ''
  const tree = render(panel.MindNow, { toast() {} })
  const text = textOf(tree)
  assert.equal(textOf(findAll(tree, 'h1')[0]), '她现在')
  assert.match(text, /心情不错/)
  assert.match(text, /有些感激/)
  assert.match(text, /对管理员/)
  assert.match(text, /回忆唤起/)
  assert.match(text, /\/投喂 食物名/)
  assert.match(text, /在 QQ 里直接说/)
  assert.match(text, /点「投喂」/)
  assert.match(text, /你喂的：奶茶/)
  assert.match(findAll(tree, panel.Card).find((c) => c.props.title === '投喂').props.desc, /不涉及任何付款/)
  const meters = findAll(tree, panel.Meter).map((m) => m.props.label)
  assert.deepEqual(meters, ['精力', '困意', '饥饿'])
})

test('内心：内心日记（标出深想和放空）、想要的、能做的事和动力、主动找你、等你批的权限、本地小模型状态', () => {
  const { panel, slots, render } = setupPanel()
  slots[0] = {
    ok: true, boredom: 0.6,
    diary: [
      { at: Date.now(), thought: '好想他', feel: { name: '思念' }, plan: '想找管理员说话', by: 'local' },
      { at: Date.now() - 60000, thought: '他是不是不理我了', by: 'local', deep: { reason: '涉及管理员和你们的关系', thought: '他只是在忙' } },
      { at: Date.now() - 120000, thought: '好无聊', by: 'deepseek', repeated: true },
    ],
    journal: [
      { id: 'j1', at: Date.now() - 30000, kind: 'bili', text: '在 B 站刷到猫猫做饭视频', visibility: 'shareable', sharedAt: null },
      { id: 'j2', at: Date.now() - 90000, kind: 'dream', text: '梦见和管理员去海边', visibility: 'shareable', sharedAt: Date.now() - 10000, meta: { ownerOnly: true } },
      { id: 'j3', at: Date.now() - 150000, kind: 'thought', text: '有点自责', visibility: 'private', sharedAt: null },
    ],
    threads: [
      { id: 'th1', personId: 'qq:1', personName: '管理员', topic: '周五架构评审', detail: '重构存储层方案', status: 'open', scope: 'owner_private', window: 'qq:private:1', createdAt: Date.now() - 3600000, updatedAt: Date.now() - 1800000, nextCheckAt: Date.now() + 3600000 },
    ],
    motivation: { wants: [{ id: 'w1', text: '想找管理员说话', at: Date.now() }], needs: [{ id: 'companion', name: '陪伴和归属', deficit: 0.8, strength: 0.5 }], learned: { 'tophub:browse': { runs: 3, expect: 0.7 } }, log: [{ at: Date.now(), label: '读热榜', ok: true, summary: '看了 2 条热榜' }] },
    motives: [{ id: 'tophub:browse', label: '读热榜', motive: 0.62, available: true, why: '', wants: [] }, { id: 'diary:write', label: '写空间日记', motive: 0.1, available: false, why: '今天写够了', wants: [] }],
    outreach: { pending: { reason: '想他了' }, log: [{ at: Date.now(), reason: '想他了', kind: 'miss' }] },
    socialOutreach: { enabled: true, todayCount: 1, dailyCap: 1 },
    grants: { requests: [{ n: 1, key: 'qqSignature', what: '自己改 QQ 签名', why: '想写点心情', at: Date.now(), status: 'pending' }], granted: { qqAvatar: { at: 1 } } },
    local: { configured: false, reason: '没设本地小模型（Python 和模型文件夹）', running: false, lastError: '' },
    usage: { tokens: 42000 },
  }
  slots[1] = ''
  const tree = render(panel.MindInner, { toast() {} })
  const text = textOf(tree)
  const cards = findAll(tree, panel.Card)
  for (const [fold, title] of [['mind-journal', '内心日记（最近 3 条）'], ['mind-life-journal', '生活日志（最近 3 条）'], ['mind-threads', '持续关心的近况（1 项）'], ['mind-wants', '她想要的（1 项）']]) {
    const card = cards.find((c) => c.props.fold === fold)
    assert.ok(card, title)
    const details = render(panel.Card, { ...card.props, children: card.children })
    assert.equal(details.type, 'details')
    assert.equal(details.props.open, undefined)
    assert.equal(textOf(findAll(details, 'summary')[0]), title)
  }
  for (const s of ['好想他', '深想（涉及管理员和你们的关系）：他只是在忙', '在重复，放空了', '在 B 站刷到猫猫做饭视频', 'B 站', '可分享', '已分享', '仅管理员', '私密', '周五架构评审', '重构存储层方案', '放下', '熟人冷场破冰：已开启（今日 1 / 1 次）', '想找管理员说话', '动力 0.62', '满意度 70%', '今天写够了', '刚找过你，还在等你回：想他了', '自己改 QQ 签名', '因为：想写点心情', 'qqAvatar ✕']) assert.ok(text.includes(s), '缺：' + s)
  assert.ok(findAll(tree, panel.Meter).some((m) => m.props.label === '陪伴和归属'))
  assert.equal(findAll(tree, panel.MindLocalModel).length, 0, '内心页不再重复渲染本地小模型卡片，改为跳转链接')
  assert.match(text, /安全与本地运行 → 本地小模型/)
  const missing = setupPanel()
  missing.slots[0] = { ok: true, local: { configured: false, reason: '没设本地小模型' } }
  const missingTree = missing.render(missing.panel.MindLocalModel, { toast() {}, usage: { tokens: 42000 } })
  assert.match(textOf(missingTree), /没设本地小模型/)
  assert.match(textOf(missingTree), /42K token/)
  assert.match(textOf(missingTree), /一键下载安装/)
  missing.slots[0] = { ok: true, local: { configured: true, running: true, modelDir: '/local/model', python: '/local/python' } }
  const ready = textOf(missing.render(missing.panel.MindLocalModel, { toast() {}, usage: { tokens: 42000 } }))
  assert.match(ready, /已就绪/)
  assert.match(ready, /\/local\/model/)
  assert.match(ready, /\/local\/python/)
  assert.match(ready, /检查与修复/)
})

test('本地模型检查显示最终结果，启动回执和临时查询失败不会卡住进度', async () => {
  const effects = []
  const timers = []
  const local = { configured: true }
  const results = [
    { ok: true, message: '正在检查本地环境，只会下载安装缺少的部分。' },
    new Error('短暂掉线'),
    { running: false, ok: true, local, message: '现有模型和 Python 环境可以直接使用，无需下载。' },
  ]
  const { panel, slots, render } = setupPanel({
    globals: {
      fetch: async () => {
        const next = results.shift()
        if (next instanceof Error) throw next
        return { json: async () => next }
      },
      setTimeout: (fn) => timers.push(fn), clearTimeout() {},
    },
    onEffect: (fn) => effects.push(fn),
  })
  slots[0] = { running: false, local }
  const show = () => { effects.length = 0; return render(panel.MindLocalModel, { toast() {} }) }
  const install = findAll(show(), panel.Btn).find((b) => textOf(b) === '检查与修复')
  await install.props.onClick()
  // 点击处理器异步提交，等请求落到 React 状态。
  await new Promise(setImmediate)
  const progress = findAll(show(), panel.Row).find((row) => row.props.label === '安装进度')
  assert.match(textOf(progress), /正在检查本地环境…/)
  effects[1]()
  await timers.shift()()
  assert.equal(slots[0].running, true)
  await timers.shift()()
  const done = textOf(show())
  assert.match(done, /无需下载/)
  assert.doesNotMatch(done, /正在检查/)
  assert.equal(timers.length, 0)
})

test('关系页：每个人的关系类型、亲近 / 喜欢 / 信任，称呼和印象；展开看老梗、别碰、心结；对群的了解', () => {
  const { panel, slots, render } = setupPanel()
  const rel = { closeness: 0.7, liking: 0.8, respect: 0.5, trust: 0.6, intimacy: 0, commitment: 0, passion: 0, debt: 1, call: '阿二', callMe: '鱼鱼', topics: [{ text: '鸽子王' }], limits: [{ text: '别提前任' }], moments: [], knots: [{ text: '放鸽子' }], flirts: [], n: 5, lastContact: Date.now() }
  slots[0] = { ok: true, exclusive: true, list: [{ id: 'qq:2', name: '甲', aliases: ['老甲'], typeLabel: '好朋友', owner: false, rel, tom: { likes: [{ text: '猫' }], habits: [], mood: null, note: '爱开玩笑' } }], groups: [{ id: '9', name: '测试群', style: ['爱互怼'], rules: ['不许刷屏'] }] }
  slots[2] = 'qq:2'
  const tree = render(panel.MindPeople, { toast() {} })
  const text = textOf(tree)
  assert.match(text, /好朋友QQ 2/)
  assert.deepEqual(findAll(tree, 'dt').slice(0, 4).map(textOf), ['亲近', '喜欢', '尊重', '信任'])
  assert.deepEqual(findAll(tree, 'dd').slice(0, 4).map(textOf), ['70', '80', '50', '60'])
  assert.match(text, /人情 · 她欠 1/)
  assert.match(text, /她叫对方「阿二」/)
  assert.match(text, /爱开玩笑/)
  assert.match(text, /老梗鸽子王/)
  assert.match(text, /别碰别提前任/)
  assert.match(text, /没解开的结放鸽子/)
  assert.match(text, /爱互怼；规矩：不许刷屏/)
  assert.match(findAll(tree, panel.Card)[0].props.desc, /「专一」已开启/)
  slots[0] = { ...slots[0], passionEnabled: true, list: [{ ...slots[0].list[0], owner: true, rel: { ...rel, passionChange: { at: Date.now(), delta: -0.06 } } }] }
  const ownerTree = render(panel.MindPeople, { toast() {} })
  assert.match(textOf(ownerTree), /激情0/)
  assert.match(textOf(ownerTree), /最近一段变化 -6 分/)
})

test('人格与自我页：19 项特质分组显示本来和现在、推断依据；没确认时提示确认；习惯、她写下的、故事、各种版本、她看到的「她是谁」', () => {
  const { panel, slots, render } = setupPanel()
  const traits = ['sociability', 'assertiveness'].map((id, i) => ({ id, group: 'E', label: ['爱社交', '果断敢说'][i], base: 0.5, cur: i ? 0.62 : 0.5, shadow: null, band: i ? 5 : 4, baseBand: 4, text: i ? '不同意就直说' : '看情况', evidence: [] }))
  slots[0] = {
    ok: true,
    identity: { name: '小鱼', nickname: '' },
    profile: { values: '讲义气', hobbies: '唱歌', looks: '', goals: [{ text: '想更爱说话' }], story: { text: '我是这样长大的', chapters: [{ at: Date.now(), title: '第一次唱歌' }] } },
    personality: { confirmed: false, inferred: { why: { sociability: '话不多' } }, shadowMode: false, traits, habits: [{ id: 'h1', sit: '被开玩笑', act: '反怼回去', active: true, count: 4 }], alerts: [{ at: Date.now(), text: '「果断敢说」连着 3 步往高走', read: false }] },
    versions: { persona: [{ id: 2, at: Date.now(), by: 'self', reason: '她自己改的：想通了', data: { chars: 100 } }, { id: 1, at: Date.now(), by: 'migration', reason: '迁移', data: { chars: 90 } }], self: [{ id: 3, at: Date.now(), by: 'self', reason: '她自己改的：更顺口', data: { what: 'name', before: '大鱼', after: '小鱼' } }], traits: [] },
    prompt: '你是小鱼。',
  }
  slots[1] = { sociability: 0.5, assertiveness: 0.5 }
  const tree = render(panel.MindSelf, { toast() {} })
  const text = textOf(tree)
  assert.match(text, /连着 3 步往高走/)
  assert.match(text, /确认这就是她/)
  assert.match(text, /是从人格卡推出来的/)
  const rows = findAll(tree, panel.Row)
  const soc = rows.find((r) => r.props.label === '爱社交')
  assert.match(soc.props.hint, /依据：话不多/)
  assert.match(rows.find((r) => r.props.label === '果断敢说').props.hint, /从第 4 档变到第 5 档/)
  assert.match(text, /现在 62/)
  assert.match(text, /被开玩笑时，反怼回去/)
  assert.match(rows.find((r) => r.props.label === '想变成的样子').props.hint, /想更爱说话/)
  assert.match(text, /我是这样长大的/)
  assert.match(text, /第一次唱歌/)
  assert.match(text, /她自己 · 100 字/)
  assert.match(text, /「大鱼」→ 「小鱼」/)
  assert.match(text, /你是小鱼。/)
})

test('全部 19 条旧路由 ID 100% 兼容跳转到对应合并页与子页签', () => {
  const { panel } = setupPanel()
  const cases = [
    ['now', 'mind', 'now'],
    ['inner', 'mind', 'inner'],
    ['mood', 'memory', 'memory'],
    ['knowledge', 'memory', 'knowledge'],
    ['persona', 'people', undefined],
    ['character', 'selfmind', undefined],
    ['voice', 'audio', 'tts'],
    ['asr', 'audio', 'asr'],
    ['song', 'audio', 'song'],
    ['imagegen', 'visual', 'imagegen'],
    ['video', 'visual', 'video'],
    ['stickers', 'visual', 'stickers'],
    ['security', 'runtime', 'security'],
    ['browser', 'runtime', 'security'],
    ['local', 'runtime', 'local'],
    ['modules', 'extensions', 'installed'],
    ['market', 'extensions', 'market'],
    ['connect', 'platform:qq', 'connect'],
    ['diary', 'platform:qq', 'diary'],
  ]
  for (const [oldId, expectedTab, expectedSubTab] of cases) {
    const out = panel.normalizeTabRoute(oldId)
    assert.equal(out.id, expectedTab, `${oldId} 应跳转到 ${expectedTab}`)
    assert.equal(out.target?.subTab, expectedSubTab, `${oldId} 的 subTab 应为 ${expectedSubTab}`)
  }
  assert.equal(panel.normalizeTabRoute('browser').target?.section, 'security-browser')
  assert.equal(panel.normalizeTabRoute('about').id, 'about')
  assert.equal(panel.normalizeTabRoute('runtime', { subTab: 'localModel' }).target?.subTab, 'localModel')
})

test('合并容器页：分段页签可按 jump.subTab 切换，且仅在安全与本地运行渲染唯一 MindLocalModel', () => {
  const { panel, render } = setupPanel()
  const baseProps = {
    st: {
      version: '2.2.0',
      config: { enabled: true, model: {}, voice: {}, imageGen: {}, video: {}, local: {}, security: {} },
      onebot: {},
      modules: [
        { id: 'voice', running: 'builtin' },
        { id: 'song', running: 'builtin' },
        { id: 'imagegen', running: 'builtin' },
        { id: 'video', running: 'builtin' },
        { id: 'stickers', running: 'builtin' },
      ],
    },
    draft: { enabled: true, model: {}, voice: {}, imageGen: {}, video: {}, local: {}, security: {} },
    setDraft() {},
    toast() {},
    reload() {},
    go() {},
  }
  const rt = render(panel.RuntimeHub, { ...baseProps, jump: { subTab: 'localModel' } })
  const hubTabs = findAll(rt, panel.HubTabs)[0]
  assert.ok(hubTabs, 'RuntimeHub 渲染 HubTabs')
  assert.deepEqual([...hubTabs.props.tabs.map((t) => t.id)], ['security', 'localModel', 'local', 'env'])
  const renderedHub = render(panel.HubTabs, hubTabs.props)
  const tabButtons = findAll(renderedHub, 'button').filter((b) => b.props.role === 'tab')
  assert.equal(tabButtons.length, 4)
  assert.equal(tabButtons[1].props['aria-selected'], true, 'jump.subTab=localModel 时选中本地小模型页签')
  assert.equal(findAll(renderedHub, panel.MindLocalModel).length, 1, 'RuntimeHub 唯一承载 MindLocalModel')

  const audioAllOff = render(panel.AudioHub, {
    ...baseProps,
    st: { ...baseProps.st, modules: [] },
  })
  const audioHubProps = findAll(audioAllOff, panel.HubTabs)[0].props
  assert.equal(audioHubProps.tabs.length, 0)
  assert.match(audioHubProps.emptyTitle || '', /语音与翻唱模块均未启用/)
})

test('visibleSectionsFor 按 Hub 激活 subTab 精确过滤分区，有效分区 <= 1 时 SectionNav 自动隐藏', () => {
  const { panel, render } = setupPanel()
  const allMods = ['voice', 'song', 'imagegen', 'video', 'stickers', 'group-admin'].map((id) => ({ id, running: 'builtin' }))
  const st = { modules: allMods }
  const idsOf = (pageId, subTab) => [...panel.visibleSectionsFor(pageId, st, subTab)].map(([id]) => id)

  // runtime Hub
  assert.deepEqual(idsOf('runtime', 'security'), ['security-remote', 'security-download', 'security-web', 'security-browser'])
  assert.deepEqual(idsOf('runtime', 'localModel'), ['mind-local-model'])
  assert.deepEqual(idsOf('runtime', 'local'), ['local-ffmpeg', 'local-interface'])
  assert.deepEqual(idsOf('runtime', 'env'), ['runtime-base', 'runtime-venvs', 'runtime-caches'])
  // 不传 subTab（用于全局搜索）返回所有已启用分区
  assert.equal(idsOf('runtime').length, 10)

  // mind Hub
  assert.deepEqual(idsOf('mind', 'now'), ['mind-feelings'])
  assert.deepEqual(idsOf('mind', 'inner'), ['mind-journal', 'mind-life-journal', 'mind-threads', 'mind-wants', 'mind-actions', 'mind-outreach', 'mind-grants'])

  // mindsettings 全局搜索包含 M2 新增关键词
  const mindSettingsNav = panel.TABS.find((t) => t.id === 'mindsettings')
  for (const kw of ['周末', '午睡', '小憩', '作息', '主动关心', '生活线索', '每日上限', '破冰', '熟人', 'B站', '自主']) {
    assert.ok((mindSettingsNav?.search || '').includes(kw), 'mindsettings 搜索缺少关键词：' + kw)
  }

  // memory Hub
  assert.deepEqual(idsOf('memory', 'memory'), ['memory-entries', 'memory-privacy', 'memory-vectors', 'memory-visual', 'memory-chat-log', 'memory-dreams'])
  assert.deepEqual(idsOf('memory', 'knowledge'), ['knowledge-files'])

  // audio Hub
  assert.deepEqual(idsOf('audio', 'tts'), ['voice-rvc'])
  assert.deepEqual(idsOf('audio', 'asr'), [])
  assert.deepEqual(idsOf('audio', 'song'), ['song-effects', 'song-netease'])

  // visual Hub
  assert.deepEqual(idsOf('visual', 'imagegen'), ['image-fallbacks', 'image-appearance', 'image-library'])
  assert.deepEqual(idsOf('visual', 'video'), ['video-backend', 'video-understand'])
  assert.deepEqual(idsOf('visual', 'stickers'), [])

  // extensions Hub
  assert.deepEqual(idsOf('extensions', 'installed'), ['modules-simulate', 'modules-create'])
  assert.deepEqual(idsOf('extensions', 'market'), [])

  // SectionNav：分区数 <= 1 时返回 null（隐藏），>= 2 时渲染锚点栏
  assert.equal(render(panel.SectionNav, { pageId: 'runtime', go() {}, sections: panel.visibleSectionsFor('runtime', st, 'localModel') }), null)
  assert.equal(render(panel.SectionNav, { pageId: 'mind', go() {}, sections: panel.visibleSectionsFor('mind', st, 'now') }), null)
  assert.equal(render(panel.SectionNav, { pageId: 'extensions', go() {}, sections: panel.visibleSectionsFor('extensions', st, 'market') }), null)
  const localNav = render(panel.SectionNav, { pageId: 'runtime', go() {}, sections: panel.visibleSectionsFor('runtime', st, 'local'), subTab: 'local' })
  assert.ok(localNav && localNav.type === 'nav', 'runtime/local 有 2 个分区时渲染 SectionNav')
  assert.equal(findAll(localNav, 'button').length, 2)
  const envNav = render(panel.SectionNav, { pageId: 'runtime', go() {}, sections: panel.visibleSectionsFor('runtime', st, 'env'), subTab: 'env' })
  assert.ok(envNav && envNav.type === 'nav', 'runtime/env 有 3 个分区时渲染 SectionNav')
  assert.equal(findAll(envNav, 'button').length, 3)
})

test('RuntimeEnv 纯逻辑辅助与导航搜索词契约', () => {
  const { panel } = setupPanel()
  assert.equal(panel.formatDiskBytes(0), '0 B')
  assert.equal(panel.formatDiskBytes(-5), '0 B')
  assert.equal(panel.formatDiskBytes(512), '512 B')
  assert.equal(panel.formatDiskBytes(1536), '1.5 KB')
  assert.equal(panel.formatDiskBytes(12.4 * 1024 * 1024), '12.4 MB')
  assert.equal(panel.formatDiskBytes(5.62 * 1024 * 1024 * 1024), '5.62 GB')

  assert.equal(panel.summarizePackages([]), '独立环境（按项目需求清单托管）')
  assert.equal(panel.summarizePackages(['a==1', 'b==2']), 'a==1 · b==2')
  assert.equal(panel.summarizePackages(['a==1', 'b==2', 'c==3', 'd==4', 'e==5']), 'a==1 · b==2 · c==3 · d==4 等共 5 项')

  assert.deepEqual({ ...panel.venvStatusMeta({ exists: true, healthy: true, busy: true }) }, { label: '运行中', tone: 'warn' })
  assert.deepEqual({ ...panel.venvStatusMeta({ exists: false, healthy: false, busy: false }) }, { label: '未安装', tone: 'dim' })
  assert.deepEqual({ ...panel.venvStatusMeta({ exists: true, healthy: true, busy: false }) }, { label: '已就绪', tone: 'ok' })
  assert.deepEqual({ ...panel.venvStatusMeta({ exists: true, healthy: false, busy: false }) }, { label: '异常', tone: 'err' })
  assert.equal(panel.binarySourceLabel('managed'), 'Kith 托管')
  assert.equal(panel.binarySourceLabel('homebrew'), 'Homebrew')
  assert.equal(panel.binarySourceLabel('missing'), '未检测到')
  assert.equal(panel.totalCacheBytes([
    { id: 'uv-cache', label: 'uv', description: '', path: '/a', exists: true, bytes: 100 },
    { id: 'hf-cache', label: 'hf', description: '', path: '/b', exists: false, bytes: 999 },
  ]), 100)

  const runtimeTab = panel.TABS.find((t) => t.id === 'runtime')
  for (const kw of ['运行环境', '磁盘', '缓存', '清理', '卸载', 'uv', 'venv']) {
    assert.ok((runtimeTab?.search || '').includes(kw), 'runtime 搜索缺少关键词：' + kw)
  }
  assert.deepEqual([...panel.availableSubTabsFor('runtime', { modules: [] })], ['security', 'localModel', 'local', 'env'])
  assert.equal(panel.sectionSubTabFor('runtime', 'runtime-base'), 'env')
  assert.equal(panel.sectionSubTabFor('runtime', 'runtime-venvs'), 'env')
  assert.equal(panel.sectionSubTabFor('runtime', 'runtime-caches'), 'env')
})
