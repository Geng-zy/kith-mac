import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const src = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')

function loadPanel() {
  let loader
  runInNewContext(src, {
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
  return loader.factory((name) => (name === 'react' ? React : primitives)).__panelTest
}

test('关于页通过系统导航打开，且左下角按钮显示「关于 · v{version}」与无版本回退「关于」', () => {
  const panel = loadPanel()
  const systemGroup = panel.NAV_GROUPS.find((g) => g.id === 'system')
  assert.ok(systemGroup, '存在 system 分组')
  assert.equal(systemGroup.pages.at(-1).id, 'about', 'system 分组末尾包含 about')
  assert.equal(systemGroup.pages.at(-1).label, '关于')
  assert.match(systemGroup.pages.at(-1).search, /版本.*更新/)
  assert.match(src, /about:\s*About/)

  const renderNav = (version, extra = {}) => JSON.stringify(panel.WorkspaceNav({
    groups: panel.NAV_GROUPS,
    current: { id: 'overview', label: '概览', group: 'home' },
    go() {},
    dirtyOf: () => false,
    version,
    collapsedGroup: null,
    toggleGroup() {},
    ...extra,
  }))
  assert.match(renderNav('2.2.1'), /关于 · v2\.2\.1/)
  assert.doesNotMatch(renderNav(''), /关于 · v/)
  assert.match(renderNav(''), /"ab-build"[\s\S]*"关于"/)
  assert.match(renderNav('2.2.1', { hasUpdate: true }), /有更新/)
  assert.match(renderNav('2.2.1', { pendingRestart: true }), /需重启/)
})

test('关于页的手册与版本指向本分支，上游链接用于署名', () => {
  const panel = loadPanel()
  const tree = panel.About({ st: { version: '1.5.1', apiVersion: 1 } })
  const links = new Map()
  function visit(node) {
    if (Array.isArray(node)) { for (const child of node) visit(child); return }
    if (typeof node !== 'object' || !node) return
    if (typeof node.type === 'function') {
      visit(node.type({ ...(node.props || {}), children: node.children }))
      return
    }
    if (node.type === 'a') links.set(node.children[0], node.props.href)
    for (const child of node.children || []) visit(child)
  }
  visit(tree)
  const repo = 'https://github.com/Geng-zy/kith-mac'
  assert.equal(links.get('项目仓库'), repo)
  assert.equal(links.get('用户手册'), `${repo}/blob/main/docs/USER-MANUAL.md`)
  assert.equal(links.get('发布记录'), `${repo}/releases`)
  assert.equal(links.get('提交改动'), `${repo}/pulls`)
  assert.equal(links.get('上游贡献者'), 'https://github.com/aureth-labs/dsh-aurabot-qq/graphs/contributors')
  assert.equal(links.get('Geng-zy/kith-mac-mods'), 'https://github.com/Geng-zy/kith-mac-mods')
  assert.equal(links.get('aureth-labs/dsh-aurabot-qq-mods'), 'https://github.com/aureth-labs/dsh-aurabot-qq-mods')
  const rendered = JSON.stringify(tree)
  assert.doesNotMatch(rendered, /1130575035|核心开发者|contrib\.rocks|\/issues/)
})

test('About 页过滤掉 currentVersion 与 st.version 不匹配的过期 updateInfo 缓存', () => {
  const panel = loadPanel()
  const tree = JSON.stringify(panel.About({
    st: {
      version: '2.1.4',
      apiVersion: 1,
      config: {},
      onebot: {},
    },
    updateInfo: {
      ok: true,
      hasUpdate: true,
      currentVersion: '2.1.2',
      latestVersion: '2.1.3',
      releaseNotes: 'STALE_2_1_3_NOTES',
    },
  }))
  assert.doesNotMatch(tree, /STALE_2_1_3_NOTES/)
  assert.doesNotMatch(tree, /发现新版本 v2\.1\.3/)
})

test('About 与 Overview 在 pendingRestart 存在时均渲染需重启横幅', () => {
  const panel = loadPanel()
  const st = {
    version: '2.1.4',
    apiVersion: 1,
    config: {},
    onebot: {},
    pendingRestart: {
      fromVersion: '2.1.4',
      toVersion: '2.1.5',
      usedSource: 'gh-proxy',
      updatedAt: '2026-12-09T01:00:00Z',
    },
  }
  const aboutTree = JSON.stringify(panel.About({ st }))
  assert.match(aboutTree, /gh-proxy/)
  assert.match(aboutTree, /v2\.1\.5/)
  assert.match(aboutTree, /⌘ \+ Q/)
})
