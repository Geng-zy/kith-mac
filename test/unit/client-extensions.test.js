// M5-C2 扩展前端纯逻辑辅助与沙箱安全契约单测。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Script } from 'node:vm'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..')

function loadPanelTest() {
  const source = readFileSync(join(ROOT, 'client/client.js'), 'utf8')
  let loader
  new Script(source).runInNewContext({
    window: { innerWidth: 1200, __ModuleLoader__: { load: (v) => { loader = v } } },
  })
  let hook = 0
  const slots = []
  const React = {
    Component: class {},
    Fragment: 'fragment',
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: (initial) => {
      const i = hook++
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial
      return [slots[i], (v) => { slots[i] = typeof v === 'function' ? v(slots[i]) : v }]
    },
    useRef: (initial) => {
      const i = hook++
      if (!(i in slots)) slots[i] = { current: initial }
      return slots[i]
    },
    useEffect: () => {},
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
  }
  const primitives = { Button: 'dsh-button', Switch: 'dsh-switch', Toast: 'dsh-toast', writeClipboard: async () => {}, isDarwinDesktop: () => true }
  return loader.factory((name) => (name === 'react' ? React : primitives)).__panelTest
}

test('extensions 纯逻辑辅助：ID 校验、状态映射、9 项权限标签、配置合并与校验', () => {
  const panel = loadPanelTest()

  assert.equal(panel.validateExtensionId('weather-card'), '')
  assert.equal(panel.validateExtensionId('a1'), '')
  assert.match(panel.validateExtensionId(''), /请输入扩展 ID/)
  assert.match(panel.validateExtensionId('Bad_ID'), /小写字母/)
  assert.match(panel.validateExtensionId('constructor'), /保留关键字/)
  assert.match(panel.validateExtensionId('prototype'), /保留关键字/)

  assert.deepEqual({ ...panel.extensionStatusMeta('enabled') }, { label: '已启用', tone: 'ok' })
  assert.deepEqual({ ...panel.extensionStatusMeta('disabled') }, { label: '已停用', tone: 'dim' })
  assert.deepEqual({ ...panel.extensionStatusMeta('untrusted') }, { label: '待信任', tone: 'warn' })
  assert.deepEqual({ ...panel.extensionStatusMeta('changed') }, { label: '代码已变更需重验', tone: 'warn' })
  assert.deepEqual({ ...panel.extensionStatusMeta('safe-mode') }, { label: '安全模式已暂停', tone: 'dim' })
  assert.deepEqual({ ...panel.extensionStatusMeta('error') }, { label: '运行报错', tone: 'err' })

  assert.equal(panel.EXTENSION_PERMISSIONS.length, 9)
  assert.equal(panel.permissionMeta('tools').label, 'AI 工具')
  assert.equal(panel.permissionMeta('ui').label, '沙箱页面')

  const fields = [
    { key: 'city', label: '城市', type: 'string', default: '北京' },
    { key: 'limit', label: '条数', type: 'number', default: 5 },
    { key: 'notify', label: '提醒', type: 'boolean', default: true },
    { key: 'unit', label: '单位', type: 'select', default: 'c', options: [{ value: 'c', label: '摄氏' }, { value: 'f', label: '华氏' }] },
  ]
  assert.deepEqual({ ...panel.mergeExtensionSettings(fields, { city: '上海' }) }, { city: '上海', limit: 5, notify: true, unit: 'c' })
  const badNum = panel.validateExtensionSettings(fields, { city: '上海', limit: 'abc', notify: false, unit: 'c' })
  assert.equal(badNum.ok, false)
  const blankNum = panel.validateExtensionSettings(fields, { city: '上海', limit: '   ', notify: false, unit: 'c' })
  assert.equal(blankNum.ok, false)
  const badSel = panel.validateExtensionSettings(fields, { city: '上海', limit: 3, notify: false, unit: 'k' })
  assert.equal(badSel.ok, false)
  const good = panel.validateExtensionSettings(fields, { city: '上海', limit: '8', notify: false, unit: 'f' })
  assert.equal(good.ok, true)
  assert.deepEqual({ ...good.values }, { city: '上海', limit: 8, notify: false, unit: 'f' })

  assert.equal(panel.formatActionResult({ ok: true, message: '执行成功' }), '执行成功')
  assert.equal(panel.formatActionResult(null), '执行完成')
})

test('Extensions.tsx 安全与导航契约：沙箱 iframe 严禁 allow-same-origin、零内联 style、全局搜索词完整', () => {
  const src = readFileSync(join(ROOT, 'client/src/pages/Extensions.tsx'), 'utf8')
  assert.match(src, /sandbox="allow-scripts"/, '扩展沙箱 iframe 必须显式限定 sandbox="allow-scripts"')
  assert.doesNotMatch(src, /allow-same-origin/, '扩展沙箱 iframe 严禁携带 allow-same-origin')
  assert.doesNotMatch(src, /allow-top-navigation/, '扩展沙箱 iframe 严禁携带 allow-top-navigation')
  assert.doesNotMatch(src, /\bstyle=\{\{/, 'Extensions.tsx 严禁出现内联 style={{}}')
  assert.match(src, /postExtension</, '扩展写接口必须经 postExtension 附带 x-kith-extension: 1')

  const panel = loadPanelTest()
  const extTab = panel.TABS.find((t) => t.id === 'extensions')
  for (const kw of ['扩展', '安全模式', '新建', '导入', '信任', '工具', '命令', '钩子', '定时']) {
    assert.ok((extTab?.search || '').includes(kw), `extensions 导航搜索缺少关键词：${kw}`)
  }
  assert.deepEqual(
    [...panel.FIND_SECTIONS.extensions].map(([id]) => id),
    ['ext-overview', 'ext-installed', 'ext-guide'],
  )
})
