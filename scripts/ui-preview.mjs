// 面板预览：不起宿主、不连 QQ，直接用 client/client.js 的真实组件渲染工作台。
//
// 为什么要有它：Mini 上的界面只能在真机手动看；Air 上 DSH Desktop 的窗口又没法被 Playwright 驱动。
// 这个预览把「真组件 + 假数据 + 假宿主 primitives」拼起来，于是 28 个页面、加载/错误/空态、
// 深浅色、窄屏都能在 CI 里被截图和断言。
//
// 用法：
//   node scripts/ui-preview.mjs [--port 0] [--react <dir>]
// 依赖：React 18 UMD（npm i --no-save react@18 react-dom@18，或用 --react 指到已有目录）。
//
// 查询参数：
//   page=overview              页面 id（见 client/src/lib/navData.tsx 的 TABS）
//   state=live|empty           数据：真机快照 / 空数据
//   mode=normal|loading|error  正常 / 强制骨架屏 / 强制错误块
//   theme=light|dark           主题（深色用 body[data-ds-dark-theme]）
//   w=1280                     视口宽度（窄屏走容器查询；由截图脚本设置视口）
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const REACT_DIR = process.argv.includes('--react')
  ? process.argv[process.argv.indexOf('--react') + 1]
  : [join(ROOT, 'node_modules'), '/tmp/pw/node_modules'].find((d) => existsSync(join(d, 'react', 'umd')))

// 缺 React UMD 时直接失败：以前这里会照常起服务，/vendor/react.development.js 回一段注释，
// 浏览器端只看到「React is not defined」白页，查起来像面板的 bug（2026-11-28 CI 首次真跑就是这么红的；审查 H1）。
const reactUmd = REACT_DIR ? join(REACT_DIR, 'react', 'umd', 'react.development.js') : ''
if (!REACT_DIR || !existsSync(reactUmd)) {
  console.error(`缺 React 18 UMD：${REACT_DIR ? reactUmd : '没找到 node_modules 或 /tmp/pw/node_modules'}`)
  console.error('装一下再跑：npm i --no-save react@18 react-dom@18，或用 --react <目录> 指到已有安装。')
  process.exit(2)
}

function fixtures() {
  try { return JSON.parse(readFileSync(join(ROOT, 'docs/ui-baseline/api-fixtures.json'), 'utf8')) } catch { return {} }
}

function snapshot() {
  try {
    const snap = JSON.parse(readFileSync(join(ROOT, 'docs/ui-baseline/state.live.json'), 'utf8'))
    if (snap && Array.isArray(snap.modules) && !snap.modules.some((m) => m && m.id === 'bili')) {
      snap.modules = [...snap.modules, { id: 'bili', name: 'Bilibili', running: 'builtin', tab: 'bili' }]
    }
    if (snap && snap.config && !snap.config.bili) {
      snap.config.bili = {
        enabled: true,
        ownerOnly: false,
        allowGroups: true,
        shareThrottleSec: 60,
        groupQueueLimit: 1,
        includeDanmaku: true,
        includeComments: true,
        includeSubtitles: true,
        visualUnderstand: true,
        galleryMaxEntries: 48,
        pollPausedNotice: true,
      }
    }
    return snap
  } catch { return null }
}

/**
 * 空数据：拿真机快照的**形状**，把列表与计数清零。
 * 直接手写一份假数据会缺字段（页面会崩），所以只做「同样的键、空的值」。
 */
function emptyState() {
  const live = snapshot()
  if (live) {
    const clone = JSON.parse(JSON.stringify(live))
    clone.channels = []
    clone.stats = {}
    clone.sessions = {}
    clone.onebot = { ...clone.onebot, state: 'idle', endpoint: { wsUrl: '', httpUrl: '' }, login: null, problem: '' }
    clone.voice = { ...clone.voice, edgeInstalled: false, custom: {} }
    if (clone.mind) clone.mind = { ...clone.mind, groups: [], diary: [], thoughts: [] }
    if (clone.voice) clone.voice = { ...clone.voice, edgeInstalled: false, custom: {} }
    if (clone.config) clone.config = { ...clone.config, enabled: false, botQQ: '', snowluma: {}, platforms: {} }
    return clone
  }
  return {
    ok: true, version: '0.0.0-preview', apiVersion: 1,
    config: { enabled: false, dryRun: true, debug: false, setupDone: true, platforms: {}, model: {}, imageGen: { provider: 'openai' }, voice: { engine: 'auto' }, stickers: {}, song: {}, diary: {}, group: {}, local: {}, browser: {}, security: {}, ext: {}, chatModels: {} },
    channels: [], modules: [], stats: {}, sessions: {}, onebot: { state: 'idle' }, voice: { edgeInstalled: false }, mind: { ready: true, groups: [] },
  }
}

const PAGE_HTML = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>Kith 面板预览</title>
<style>
html,body{margin:0;height:100%;background:var(--ab-bg,#fff)}#root{height:100%}
/* 模拟真实 DeepSeek Harness design-platform.css + Button.module.css（权重 (0,1,0)） */
:root{--dsw-alias-button-primary-fill:#0f766e;--dsw-alias-label-primary-foreground:#ffffff}
body[data-ds-dark-theme]{--dsw-alias-button-primary-fill:#14b8a6;--dsw-alias-label-primary-foreground:#042f2e}
.primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);border-color:var(--dsw-alias-button-primary-fill)}
.ab-root button[data-variant]{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:0 12px;border-radius:9px;border:1px solid var(--ab-line-2);background:var(--ab-card-2);color:var(--ab-text);font:600 12.5px/1 inherit;cursor:pointer;white-space:nowrap;transition:background .12s,border-color .12s,transform .1s}
.ab-root button[data-variant][data-size="sm"],.ab-confirm-sheet button[data-variant][data-size="sm"]{min-height:28px;padding:0 10px;border-radius:8px;font-size:12px}
.ab-root button[data-variant="primary"],.ab-confirm-sheet button[data-variant="primary"]{background:var(--ab-sea);border-color:var(--ab-sea);color:var(--ab-on-accent)}
.ab-root button[data-variant="ghost"]{background:transparent;border-color:transparent;color:var(--ab-sub)}
.ab-root button[data-variant="ghost"]:hover{background:var(--ab-hover);color:var(--ab-text)}
.ab-root button[data-variant="outline"],.ab-confirm-sheet button[data-variant="outline"]{background:var(--ab-card);border-color:var(--ab-line-2);color:var(--ab-text)}
.ab-root button[data-variant]:disabled{opacity:.5;cursor:not-allowed}
.ab-root button[role="switch"]{position:relative;display:inline-flex;align-items:center;flex:none;width:36px;height:20px;padding:0;border-radius:999px;border:1px solid var(--ab-line-2);background:var(--ab-line-2);cursor:pointer;transition:background .16s,border-color .16s}
.ab-root button[role="switch"]::after{content:"";position:absolute;left:2px;top:50%;width:14px;height:14px;border-radius:50%;background:var(--ab-on-dark,#fff);box-shadow:0 1px 2px rgba(0,0,0,.28);transform:translateY(-50%);transition:transform .16s}
.ab-root button[role="switch"][aria-checked="true"]{background:var(--ab-sea);border-color:var(--ab-sea)}
.ab-root button[role="switch"][aria-checked="true"]::after{transform:translate(16px,-50%)}
.ab-root button[role="switch"]:disabled{opacity:.5;cursor:not-allowed}
</style>
<script src="/vendor/react.development.js"></script>
<script src="/vendor/react-dom.development.js"></script>
<script>
// 宿主 primitives：形状与真宿主一致（Button/Switch/Toast），可点、可被 Playwright 选中。
const primitives = {
  Button: ({ variant = 'ghost', disabled, onClick, children, className, ...rest }) =>
    React.createElement('button', { type: 'button', 'data-variant': variant, className: [variant === 'primary' ? 'primary' : '', className].filter(Boolean).join(' ') || undefined, disabled, onClick, ...rest }, children),
  Switch: ({ checked, onChange, label, disabled }) =>
    React.createElement('button', { type: 'button', role: 'switch', 'aria-checked': String(!!checked), 'aria-label': label || '开关', disabled, onClick: () => onChange && onChange(!checked) }),
  Toast: ({ text, tone }) => React.createElement('div', { role: 'status', 'data-tone': tone || 'info', className: 'ab-toast' }, text),
  writeClipboard: async () => {},
  isDarwinDesktop: () => true,
}
// 模块加载器：客户端 bundle 只调 load({id, factory})，宿主负责把 react/primitives 传进 factory。
window.__ModuleLoader__ = {
  load: (def) => {
    window.__PANEL__ = def.factory((name) => {
      if (name === 'react') return React
      if (String(name).includes('primitives')) return primitives
      return {}
    })
  },
}
</script>
<script src="/client.js"></script>
</head><body><div id="root"></div><div id="overlay"></div>
<script>
const q = new URLSearchParams(location.search)
const page = q.get('page') || 'overview'
const state = q.get('state') || 'live'
const mode = q.get('mode') || 'normal'
if ((q.get('theme') || 'light') === 'dark') document.body.setAttribute('data-ds-dark-theme', '')

const JSON_OK = (v) => ({ ok: true, status: 200, json: async () => v, text: async () => JSON.stringify(v) })
window.__realFetch = window.fetch.bind(window)
window.fetch = async (url, init) => {
  const path = String(url).replace(/^.*\\/kith\\/api/, '')
  if (mode === 'loading') { await new Promise((r) => setTimeout(r, 3600000)); return JSON_OK({ ok: true }) }
  if (mode === 'error') return { ok: false, status: 500, json: async () => ({ ok: false, message: '预览：这一块故意失败（用来看错误态）' }), text: async () => '' }
  const live = window.__PREVIEW_STATE__ || {}
  const fixtures = window.__PREVIEW_FIXTURES__ || {}
  if (path === '/mind/settings/save' || path === '/mind/settings/reset') {
    const emptyMind = state === 'empty'
    if (emptyMind) return JSON_OK({ ok: true, values: {}, saved: {} })
    const base = window.__PREVIEW_MIND_SETTINGS__ || (fixtures['/mind/settings'] ? JSON.parse(JSON.stringify(fixtures['/mind/settings'])) : { values: {}, saved: {}, params: [] })
    let body = {}
    if (init && init.body) { try { body = JSON.parse(String(init.body)) || {} } catch {} }
    const forbidden = new Set(['__proto__', 'constructor', 'prototype'])
    const allowed = new Set((base.params || []).map((p) => p && p.key).filter(Boolean))
    const canKey = (k) => typeof k === 'string' && !forbidden.has(k) && (!allowed.size || allowed.has(k))
    if (path === '/mind/settings/save' && body.patch && typeof body.patch === 'object') {
      base.values = base.values || {}
      base.saved = base.saved || {}
      for (const [k, v] of Object.entries(body.patch)) {
        if (canKey(k)) { base.values[k] = v; base.saved[k] = v }
      }
    } else if (path === '/mind/settings/reset' && canKey(body.key)) {
      const def = ((base.params || []).find((p) => p.key === body.key) || {}).def
      if (base.values) base.values[body.key] = def
      if (base.saved) delete base.saved[body.key]
    }
    window.__PREVIEW_MIND_SETTINGS__ = base
    return JSON_OK({ ok: true, values: base.values || {}, saved: base.saved || {} })
  }
  if (path.startsWith('/runtime/overview')) {
    const baseOv = window.__PREVIEW_RUNTIME_OVERVIEW__
      || (state === 'empty' ? window.__PREVIEW_EMPTY_API__['/runtime/overview'] : fixtures['/runtime/overview'])
    return JSON_OK(JSON.parse(JSON.stringify(baseOv || { ok: true })))
  }
  if (path === '/runtime/cache/clear') {
    const hdr = init && init.headers ? (init.headers['x-kith-runtime'] || init.headers['X-Kith-Runtime']) : ''
    if (hdr !== '1') return JSON_OK({ ok: false, message: '请从面板发起操作', cleared: [], freedBytes: 0 })
    let body = {}
    if (init && init.body) { try { body = JSON.parse(String(init.body)) || {} } catch {} }
    const target = typeof body.target === 'string' ? body.target : 'all'
    const cur = window.__PREVIEW_RUNTIME_OVERVIEW__ || JSON.parse(JSON.stringify(fixtures['/runtime/overview'] || { caches: [] }))
    const cleared = []
    let freedBytes = 0
    for (const c of cur.caches || []) {
      if (target === 'all' || c.id === target) {
        if (c.bytes > 0) { cleared.push({ id: c.id, path: c.path, freedBytes: c.bytes }); freedBytes += c.bytes; c.bytes = 0 }
      }
    }
    cur.totalBytes = Math.max(0, (cur.totalBytes || 0) - freedBytes)
    window.__PREVIEW_RUNTIME_OVERVIEW__ = cur
    return JSON_OK({ ok: true, message: freedBytes > 0 ? '缓存清理完成' : '缓存目录已是空的', cleared, freedBytes })
  }
  if (path === '/runtime/env/uninstall') {
    const hdr = init && init.headers ? (init.headers['x-kith-runtime'] || init.headers['X-Kith-Runtime']) : ''
    if (hdr !== '1') return JSON_OK({ ok: false, message: '请从面板发起操作' })
    let body = {}
    if (init && init.body) { try { body = JSON.parse(String(init.body)) || {} } catch {} }
    if (body.confirm !== true) return JSON_OK({ ok: false, message: '请先二次确认（confirm: true）后再卸载运行环境' })
    const cur = window.__PREVIEW_RUNTIME_OVERVIEW__ || JSON.parse(JSON.stringify(fixtures['/runtime/overview'] || { venvs: [] }))
    const hit = (cur.venvs || []).find((v) => v.id === body.id)
    if (!hit) return JSON_OK({ ok: false, message: '未知的受管运行环境' })
    const freedBytes = hit.bytes || 0
    hit.exists = false; hit.healthy = false; hit.bytes = 0
    cur.totalBytes = Math.max(0, (cur.totalBytes || 0) - freedBytes)
    window.__PREVIEW_RUNTIME_OVERVIEW__ = cur
    return JSON_OK({ ok: true, id: hit.id, removedPath: hit.path, freedBytes, message: '已卸载 ' + hit.label + '（模型权重与用户数据已完整保留）' })
  }
  if (path.startsWith('/extensions/list')) {
    const baseExt = window.__PREVIEW_EXTENSIONS__
      || (state === 'empty' ? window.__PREVIEW_EMPTY_API__['/extensions/list'] : fixtures['/extensions/list'])
    return JSON_OK(JSON.parse(JSON.stringify(baseExt || { ok: true, dir: '/Users/kith/Kith/extensions', safeMode: false, list: [], legacyModulesNotice: { exists: false, dir: '', count: 0, names: [] } })))
  }
  if (path.startsWith('/extensions/ui')) {
    const id = new URLSearchParams(path.split('?')[1] || '').get('id') || ''
    const uiFix = fixtures['/extensions/ui'] || {}
    if (uiFix && uiFix[id]) return JSON_OK({ ok: true, id, html: uiFix[id] })
    return JSON_OK({ ok: true, id, html: '<!doctype html><meta charset="utf-8"><body style="font-family:system-ui;padding:16px"><h3>扩展沙箱预览</h3><p>ID: ' + id + '</p></body>' })
  }
  if (path.startsWith('/extensions/')) {
    const hdr = init && init.headers ? (init.headers['x-kith-extension'] || init.headers['X-Kith-Extension']) : ''
    if (hdr !== '1') return JSON_OK({ ok: false, message: '请从面板发起操作' })
    let body = {}
    if (init && init.body) { try { body = JSON.parse(String(init.body)) || {} } catch {} }
    const cur = window.__PREVIEW_EXTENSIONS__
      || JSON.parse(JSON.stringify((state === 'empty' ? window.__PREVIEW_EMPTY_API__['/extensions/list'] : fixtures['/extensions/list']) || { ok: true, dir: '/Users/kith/Kith/extensions', safeMode: false, list: [], legacyModulesNotice: { exists: false, dir: '', count: 0, names: [] } }))
    const list = cur.list || (cur.list = [])
    if (path === '/extensions/safe-mode') {
      cur.safeMode = Boolean(body.enabled)
      for (const it of list) {
        if (cur.safeMode) it.status = 'safe-mode'
        else if (!it.trustedHash) it.status = 'untrusted'
        else if (it.trustedHash !== it.hash) it.status = 'changed'
        else it.status = it.enabled ? 'enabled' : 'disabled'
      }
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, safeMode: cur.safeMode, list, message: cur.safeMode ? '已开启扩展安全模式' : '已关闭扩展安全模式' })
    }
    if (path === '/extensions/reload') {
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, list, message: body.id ? '已重载扩展 ' + body.id : '已重新扫描扩展目录' })
    }
    if (path === '/extensions/create') {
      const id = String(body.id || '').trim()
      const item = { id, dir: cur.dir + '/' + id, status: 'untrusted', manifest: { id, name: String(body.name || id), version: '0.1.0', description: String(body.description || '自定义 Kith 扩展'), entry: 'index.mjs', permissions: ['tools', 'commands'], settings: [{ key: 'greeting', label: '招呼语', type: 'string', default: '你好呀' }], actions: [{ id: 'ping', label: '测试动作' }] }, hash: 'a'.repeat(64), trustedHash: '', enabled: false, lastError: '', startedAt: 0, settings: { greeting: '你好呀' }, hasUi: false }
      list.unshift(item)
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, item, message: '已创建扩展脚手架「' + id + '」（待信任启用）' })
    }
    if (path === '/extensions/import') {
      const id = 'imported-demo'
      const item = { id, dir: cur.dir + '/' + id, status: 'untrusted', manifest: { id, name: '本地导入示例', version: '1.0.0', description: '从 ' + String(body.sourcePath || '') + ' 导入', entry: 'index.mjs', permissions: ['tools'], settings: [], actions: [] }, hash: 'b'.repeat(64), trustedHash: '', enabled: false, lastError: '', startedAt: 0, settings: {}, hasUi: false }
      list.unshift(item)
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, item, message: '已导入扩展「' + id + '」（待信任启用）' })
    }
    if (path === '/extensions/trust') {
      const hit = list.find((x) => x.id === body.id)
      if (hit) { hit.status = 'enabled'; hit.enabled = true; hit.trustedHash = hit.hash; hit.lastError = '' }
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, item: hit || null, message: '已信任并启用扩展「' + body.id + '」' })
    }
    if (path === '/extensions/toggle') {
      const hit = list.find((x) => x.id === body.id)
      if (hit) { hit.enabled = Boolean(body.enabled); hit.status = hit.enabled ? 'enabled' : 'disabled' }
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, item: hit || null, message: body.enabled ? '已启用' : '已停用' })
    }
    if (path === '/extensions/config') {
      const hit = list.find((x) => x.id === body.id)
      if (hit && body.values && typeof body.values === 'object') hit.settings = { ...(hit.settings || {}), ...body.values }
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, settings: hit?.settings || {}, message: '已保存扩展配置' })
    }
    if (path === '/extensions/action') {
      return JSON_OK({ ok: true, result: { ok: true, message: '动作 ' + String(body.action || '') + ' 执行成功' } })
    }
    if (path === '/extensions/delete') {
      if (body.confirm !== true) return JSON_OK({ ok: false, message: '删除扩展需要显式确认（confirm: true）' })
      cur.list = list.filter((x) => x.id !== body.id)
      window.__PREVIEW_EXTENSIONS__ = cur
      return JSON_OK({ ok: true, message: '已删除扩展「' + body.id + '」' })
    }
  }
  if (fixtures[path.split('?')[0]]) return JSON_OK(state === 'empty' ? window.__PREVIEW_EMPTY_API__[path.split('?')[0]] || fixtures[path.split('?')[0]] : fixtures[path.split('?')[0]])
  if (path.startsWith('/persona/get')) {
    const id = new URLSearchParams(path.split('?')[1] || '').get('id') || 'default'
    const meta = (live.personas || []).find((x) => x.id === id) || (live.personas || [])[0] || { id, name: '大肥鱼', tags: ['仿真', '真人感', '甜美', '粘人'] }
    return JSON_OK({
      ok: true,
      persona: {
        id: meta.id,
        name: meta.name || '大肥鱼',
        nickname: meta.nickname || '',
        tags: meta.tags || ['仿真', '真人感', '甜美', '粘人'],
        body: '你是「' + (meta.name || '大肥鱼') + '」，一个真实存在的人，正在用手机 QQ 和对面聊天。\\n\\n【打字习惯】\\n- 短句、口语，像发 QQ 一样自然。\\n\\n【性格底色】\\n- 温柔体贴，偶尔俏皮，有自己的生活节奏。',
      },
    })
  }
  if (path.startsWith('/mind/people/graph')) {
    if (state === 'empty') return JSON_OK({ ok: true, self: '大肥鱼', people: [], edges: [] })
    const raw = (fixtures['/mind/people'] && fixtures['/mind/people'].list) || []
    const people = raw.slice(0, 24).map((p) => ({
      id: p.id, name: p.name, owner: Boolean(p.owner),
      closeness: Number(p.rel?.closeness ?? 0.5), typeLabel: p.typeLabel, noMemory: Boolean(p.noMemory),
    }))
    const edges = people.length > 1 ? people.slice(1, 5).map((p, i) => ({ a: people[0].id, b: p.id, n: Math.max(1, 6 - i) })) : []
    return JSON_OK({ ok: true, self: '大肥鱼', people, edges })
  }
  if (path.startsWith('/state')) return JSON_OK(live)
  if (path.startsWith('/usage')) {
    const z = { runs: 0, totalTokens: 0, cost: 0, cacheHitRate: 0 }
    return JSON_OK({ ok: true, ranges: { today: z, yesterday: z, 7: z, 30: z }, currency: '元' })
  }
  if (path.startsWith('/logs')) return JSON_OK({ ok: true, entries: state === 'empty' ? [] : [{ at: Date.now(), level: 'info', area: 'core', msg: '预览日志：插件已加载' }] })
  if (path.startsWith('/mind/settings')) return JSON_OK(state === 'empty' ? { ok: true, groups: [] } : { ok: true, groups: [] })
  if (path.startsWith('/image/gallery')) return JSON_OK({ ok: true, items: [], total: 0, dir: '' })
  if (path === '/save') {
    let body = {}
    if (init && init.body) { try { body = JSON.parse(String(init.body)) || {} } catch {} }
    const nextCfg = JSON.parse(JSON.stringify(live.config || {}))
    if (body && typeof body === 'object') {
      if (body.platforms && typeof body.platforms === 'object') nextCfg.platforms = { ...(nextCfg.platforms || {}), ...body.platforms }
      if ('enabled' in body) nextCfg.enabled = Boolean(body.enabled)
      if ('debug' in body) nextCfg.debug = Boolean(body.debug)
      if ('dryRun' in body) nextCfg.dryRun = Boolean(body.dryRun)
      if ('botQQ' in body) nextCfg.botQQ = String(body.botQQ || '')
      if (body.snowluma && typeof body.snowluma === 'object') nextCfg.snowluma = { ...(nextCfg.snowluma || {}), ...body.snowluma }
      if (body.imageGen && typeof body.imageGen === 'object') nextCfg.imageGen = { ...(nextCfg.imageGen || {}), ...body.imageGen }
    }
    live.config = nextCfg
    window.__PREVIEW_STATE__ = live
    return JSON_OK({ ...live, ok: true, config: nextCfg, message: '预览已更新' })
  }
  if (path.startsWith('/platforms/') && path.includes('/qr/')) {
    const action = path.split('/').pop()
    if (action === 'logout') return JSON_OK({ ok: true, loggedIn: false })
    if (action === 'cancel') return JSON_OK({ ok: true, session: { id: 'qr-prev', provider: 'wechat-clawbot', url: '', status: 'cancelled', message: '已取消扫码' } })
    return JSON_OK({
      ok: true,
      loggedIn: false,
      session: { id: 'qr-prev', provider: 'wechat-clawbot', url: 'https://ilinkai.weixin.qq.com/qr/demo', status: 'pending', message: '等待微信扫码确认' },
    })
  }
  return JSON_OK({ ok: true, list: [], entries: [], items: [] })
}

const renderPanel = () => {
  const mod = window.__PANEL__
  const { TABS } = mod.__panelTest
  const meta = TABS.find((t) => t.id === page) || (page ? { id: page, label: page } : TABS[0])
  document.title = 'Kith · ' + meta.label
  // 工作台按 localStorage 记住的页签打开；预览用它直接落到指定页
  try { localStorage.setItem('kith.tab', meta.id) } catch (e) {}
  const App = mod.KithPage || mod.default
  ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App))
  // 模拟宿主的 shell.overlay 座位：Toast 由它渲染，面板自己那份就不再画
  const Toaster = mod.__panelTest.Toaster
  if (Toaster) ReactDOM.createRoot(document.getElementById('overlay')).render(React.createElement(Toaster))
}
const boot = async () => {
  if (mode === 'loading') { try { sessionStorage.removeItem('kith.recent-state.v1') } catch (e) {} }
  window.__PREVIEW_STATE__ = await (await window.__realFetch('/state.json?state=' + state)).json()
  window.__PREVIEW_FIXTURES__ = await (await window.__realFetch('/fixtures.json')).json()
  // 空态：这几个接口给「同样的键、空的值」，页面才会落进教学空态而不是报错
  window.__PREVIEW_EMPTY_API__ = {
    '/mind/settings': { ok: true, groups: [] },
    '/mind/people': { ok: true, list: [], forgotten: [] },
    '/mind/inner': { ok: true, diary: [], wants: [], actions: [], motives: [] },
    '/mind/now': { ok: true, body: {}, mood: {}, emotions: [], motivations: [] },
    '/knowledge/list': { ok: true, list: [] },
    '/diary/history': { ok: true, list: [] },
    '/logs': { ok: true, entries: [] },
    '/bili/shots': { ok: true, items: [], total: 0, page: 1, pageSize: 12, totalPages: 1 },
    '/bili/status': { ok: true, active: false, videoUnderstandReady: false, account: { loggedIn: false, paused: false, pauseReason: '', pausedAt: 0, mid: '', uname: '', hasBuvid: false, updatedAt: 0 }, shotsCount: 0, maxEntries: 48, throttleSec: 60, queueLimit: 1 },
    '/runtime/overview': {
      ok: true,
      scannedAt: 1767240000000,
      totalBytes: 0,
      sharedBase: {
        runtimeRoot: '/Users/kith/Kith/runtime',
        legacyPending: false,
        uv: { installed: false, version: '0.13.7', path: '/Users/kith/Kith/runtime/bin/uv', bytes: 0 },
        python: { installed: false, version: '3.13.18', path: '/Users/kith/Kith/runtime/python', bytes: 0 },
        ffmpeg: { ready: false, source: 'missing', path: '/Users/kith/Kith/bin/ffmpeg', bytes: 0, repairRoute: '/local/ffmpeg/install' },
        rubberband: { ready: false, source: 'missing', path: '/Users/kith/Kith/rvc/bin/rubberband', bytes: 0, version: '4.0.0' },
      },
      venvs: [],
      models: [],
      caches: [],
    },
    '/extensions/list': {
      ok: true,
      dir: '/Users/kith/Kith/extensions',
      safeMode: false,
      list: [],
      legacyModulesNotice: { exists: false, dir: '/Users/kith/.dsh/plugins-data/kith/modules', count: 0, names: [] },
    },
  }
  renderPanel()
}
boot()
</script></body></html>`

const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  const send = (body, type) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body) }
  if (url.pathname.startsWith('/vendor/')) {
    const file = url.pathname.slice('/vendor/'.length)
    const full = join(REACT_DIR || '/nonexistent', 'react', 'umd', file)
    const fullDom = join(REACT_DIR || '/nonexistent', 'react-dom', 'umd', file)
    const p = existsSync(full) ? full : fullDom
    if (existsSync(p) && statSync(p).isFile()) return send(readFileSync(p, 'utf8'), 'text/javascript; charset=utf-8')
    return send('/* 缺 React UMD：npm i --no-save react@18 react-dom@18，或用 --react <dir> */', 'text/javascript')
  }
  if (url.pathname === '/client.js') return send(readFileSync(join(ROOT, 'client/client.js'), 'utf8'), 'text/javascript; charset=utf-8')
  if (url.pathname === '/fixtures.json') return send(JSON.stringify(fixtures()), 'application/json; charset=utf-8')
  if (url.pathname === '/state.json') {
    const live = url.searchParams.get('state') === 'empty' ? emptyState() : (snapshot() || emptyState())
    return send(JSON.stringify(live), 'application/json; charset=utf-8')
  }
  if (url.pathname === '/kith/api/avatar') {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#2a6856"/><stop offset="100%" stop-color="#14322b"/></linearGradient></defs><rect width="128" height="128" rx="64" fill="url(#g)"/><ellipse cx="64" cy="70" rx="34" ry="24" fill="#d9efe6"/><circle cx="76" cy="64" r="4" fill="#14322b"/><path d="M24 70 L36 60 L36 80 Z" fill="#b7dfd0"/><path d="M58 46 Q66 34 74 46" stroke="#d9efe6" stroke-width="5" stroke-linecap="round" fill="none"/></svg>'
    return send(svg, 'image/svg+xml; charset=utf-8')
  }
  if (url.pathname.startsWith('/kith/api/sticker/image') || url.pathname.startsWith('/kith/api/image/') || url.pathname.startsWith('/kith/api/bili/shot')) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="16" fill="#edf4f0"/><circle cx="48" cy="48" r="24" fill="#327260" opacity=".2"/><circle cx="40" cy="44" r="3" fill="#234e41"/><circle cx="56" cy="44" r="3" fill="#234e41"/><path d="M40 55 Q48 63 56 55" stroke="#234e41" stroke-width="3" stroke-linecap="round" fill="none"/></svg>'
    return send(svg, 'image/svg+xml; charset=utf-8')
  }
  return send(PAGE_HTML, 'text/html; charset=utf-8')
})

const portArg = process.argv.includes('--port') ? Number(process.argv[process.argv.indexOf('--port') + 1]) : 0
server.listen(portArg, '127.0.0.1', () => {
  console.log(`Kith 面板预览：http://127.0.0.1:${server.address().port}/?page=overview`)
})
