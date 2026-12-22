// M5-C1 权限化用户扩展引擎（manifest / context / engine / HTTP routes）全量离线单测。
// 全部隔离在 os.tmpdir() 下经 KITH_EXTENSIONS_DIR / KITH_DATA_DIR 运行，绝不触碰真实 ~/.dsh 或 ~/Kith。

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mergeFromPanel, normalize as normalizeConfig } from '../../src/core/config.js'
import { parseCommand } from '../../src/chat/commands.js'
import { createLogger } from '../../src/core/logger.js'
import { hashExtensionDir, isValidExtId, parseManifest, assertNoSymlinkEscape } from '../../src/extensions/manifest.js'
import { createExtensionsEngine } from '../../src/extensions/engine.js'
import { withTimeout } from '../../src/extensions/context.js'
import { createFakeDsh } from '../helpers/fake-dsh.js'

function makeTmp(t, prefix = 'kith-ext-') {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  t.after(() => { try { rmSync(dir, { recursive: true, force: true }) } catch {} })
  return dir
}

function writeExt(rootDir, id, manifest, code, extraFiles = {}) {
  const dir = join(rootDir, id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8')
  writeFileSync(join(dir, manifest.entry || 'index.mjs'), code, 'utf8')
  for (const [rel, content] of Object.entries(extraFiles)) {
    const full = join(dir, rel)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, content, 'utf8')
  }
  return dir
}

function makeEngine(t, { extensionsDir, legacyModulesDir, host = {}, initialConfig = {} } = {}) {
  let cfg = normalizeConfig({ ...initialConfig })
  const logger = createLogger({ dsh: {} })
  const engine = createExtensionsEngine({
    extensionsDir,
    legacyModulesDir,
    getConfig: () => cfg,
    setConfig: (next) => { cfg = normalizeConfig(next); return cfg },
    logger,
    host,
  })
  t.after(() => engine.dispose())
  return { engine, getConfig: () => cfg }
}

// ---------- 1. 配置归一化 ----------

test('config.extensions 归一化：默认安全值、过滤非法 ID/哈希与原型污染键', () => {
  const def = normalizeConfig({})
  assert.deepEqual(def.extensions, { safeMode: false, trusted: {}, settings: {} })

  const validHash = 'a'.repeat(64)
  const norm = normalizeConfig({
    extensions: {
      safeMode: true,
      trusted: {
        'good-ext': { hash: validHash.toUpperCase(), enabled: true },
        'Bad_ID': { hash: validHash, enabled: true },
        'short-hash': { hash: '1234', enabled: true },
      },
      settings: {
        'good-ext': JSON.parse('{"greeting":"hi","__proto__":{"polluted":1},"constructor":"bad"}'),
        '../evil': { a: 1 },
      },
    },
  })
  assert.equal(norm.extensions.safeMode, true)
  assert.deepEqual(norm.extensions.trusted, { 'good-ext': { hash: validHash, enabled: true } })
  assert.deepEqual(norm.extensions.settings, { 'good-ext': { greeting: 'hi' } })
  assert.equal(({}).polluted, undefined)
})

// ---------- 2. Manifest 校验与路径安全 ----------

test('manifest.json 校验：拒绝非法 ID、目录不匹配、越界 entry/ui、非法权限与越界软链', (t) => {
  const tmp = makeTmp(t)
  const outsideFile = join(tmp, 'secret.mjs')
  writeFileSync(outsideFile, 'export function setup() {}', 'utf8')

  const badIdDir = writeExt(tmp, 'bad-id-dir', {
    id: 'Bad_ID', name: 'X', version: '1.0.0', description: 'd', permissions: [],
  }, 'export function setup() {}')
  assert.throws(() => parseManifest(badIdDir, 'bad-id-dir'), /manifest\.id 格式非法/)

  const mismatchDir = writeExt(tmp, 'dir-a', {
    id: 'dir-b', name: 'X', version: '1.0.0', description: 'd', permissions: [],
  }, 'export function setup() {}')
  assert.throws(() => parseManifest(mismatchDir, 'dir-a'), /与目录名.*不一致/)

  const traversalDir = join(tmp, 'trav-ext')
  mkdirSync(traversalDir, { recursive: true })
  writeFileSync(join(traversalDir, 'manifest.json'), JSON.stringify({
    id: 'trav-ext', name: 'X', version: '1.0.0', description: 'd', entry: '../secret.mjs', permissions: [],
  }))
  assert.throws(() => parseManifest(traversalDir, 'trav-ext'), /不允许包含 \.\./)

  const badPermDir = writeExt(tmp, 'bad-perm', {
    id: 'bad-perm', name: 'X', version: '1.0.0', description: 'd', permissions: ['admin'],
  }, 'export function setup() {}')
  assert.throws(() => parseManifest(badPermDir, 'bad-perm'), /未授权权限名/)

  const uiNoPermDir = writeExt(tmp, 'ui-no-perm', {
    id: 'ui-no-perm', name: 'X', version: '1.0.0', description: 'd', permissions: [], ui: 'panel.html',
  }, 'export function setup() {}', { 'panel.html': '<h1>hi</h1>' })
  assert.throws(() => parseManifest(uiNoPermDir, 'ui-no-perm'), /必须同时在 permissions 中声明 "ui"/)

  const uiBadExtDir = writeExt(tmp, 'ui-bad-ext', {
    id: 'ui-bad-ext', name: 'X', version: '1.0.0', description: 'd', permissions: ['ui'], ui: 'panel.js',
  }, 'export function setup() {}', { 'panel.js': 'alert(1)' })
  assert.throws(() => parseManifest(uiBadExtDir, 'ui-bad-ext'), /文件扩展名仅允许 \.html/)

  const symDir = writeExt(tmp, 'sym-ext', {
    id: 'sym-ext', name: 'X', version: '1.0.0', description: 'd', permissions: [],
  }, 'export function setup() {}')
  symlinkSync(outsideFile, join(symDir, 'leak.mjs'))
  assert.throws(() => hashExtensionDir(symDir), /越界符号链接/)

  // 大小写变体软链 escape 防御（macOS APFS 与 Linux ext4 一致 fail-closed）
  const escapeRoot = join(tmp, 'escape-root')
  const externalDir = join(tmp, 'external-dir')
  mkdirSync(escapeRoot, { recursive: true })
  mkdirSync(externalDir, { recursive: true })
  symlinkSync(externalDir, join(escapeRoot, 'escape'))
  assert.throws(() => assertNoSymlinkEscape(escapeRoot, join(escapeRoot, 'ESCAPE', 'sub')), /越界符号链接/)
})

test('hashExtensionDir：确定性哈希，跳过 .data/.git/node_modules', (t) => {
  const tmp = makeTmp(t)
  const dir = writeExt(tmp, 'hash-ext', {
    id: 'hash-ext', name: 'Hash', version: '1.0.0', description: 'd', permissions: [],
  }, 'export function setup() {}')
  const h1 = hashExtensionDir(dir)
  assert.match(h1, /^[a-f0-9]{64}$/)
  // 写入 .data / .git / node_modules 不应影响源码信任哈希
  mkdirSync(join(dir, '.data'), { recursive: true })
  mkdirSync(join(dir, '.git'), { recursive: true })
  mkdirSync(join(dir, 'node_modules/pkg'), { recursive: true })
  writeFileSync(join(dir, '.data/storage.json'), '{"k":1}', 'utf8')
  writeFileSync(join(dir, '.git/HEAD'), 'ref: refs/heads/main', 'utf8')
  writeFileSync(join(dir, 'node_modules/pkg/index.js'), 'x', 'utf8')
  assert.equal(hashExtensionDir(dir), h1)
  // 修改源码后哈希必然变化
  writeFileSync(join(dir, 'index.mjs'), 'export function setup() { /* changed */ }', 'utf8')
  assert.notEqual(hashExtensionDir(dir), h1)
})

// ---------- 3. SHA-256 TOFU 信任闭环 ----------

test('TOFU 信任闭环：新发现默认 untrusted → trust 后运行 → 改代码 reload 变 changed 暂停 → 重新 trust 恢复', async (t) => {
  const tmp = makeTmp(t)
  const extRoot = join(tmp, 'extensions')
  const extDir = writeExt(extRoot, 'demo-tofu', {
    id: 'demo-tofu', name: 'TOFU', version: '1.0.0', description: 'test', permissions: ['tools'],
  }, `export function setup(ctx) {
    ctx.tool({ name: 'hello', description: 'hi', execute: () => ({ ok: true, message: 'v1' }) })
  }`)

  const { engine } = makeEngine(t, { extensionsDir: extRoot })
  await engine.boot()
  let listed = await engine.list()
  assert.equal(listed.list.length, 1)
  assert.equal(listed.list[0].status, 'untrusted')
  assert.equal(engine.buildTools({}).length, 0)

  // 信任后启动
  const tr1 = await engine.trust({ id: 'demo-tofu', enable: true })
  assert.equal(tr1.ok, true)
  assert.equal(tr1.item?.status, 'enabled')
  let tools = engine.buildTools({})
  assert.equal(tools.length, 1)
  assert.equal(tools[0].name, 'ext_demo-tofu_hello')
  assert.deepEqual(await tools[0].execute({}), { ok: true, message: 'v1' })

  // 修改磁盘代码后 reload -> 自动检测 changed 并暂停
  writeFileSync(join(extDir, 'index.mjs'), `export function setup(ctx) {
    ctx.tool({ name: 'hello', description: 'hi', execute: () => ({ ok: true, message: 'v2' }) })
  }`, 'utf8')
  const rel = await engine.reload({ id: 'demo-tofu' })
  assert.equal(rel.ok, true)
  assert.equal(rel.item?.status, 'changed')
  assert.equal(engine.buildTools({}).length, 0)

  // 未重验时 toggle(enabled: true) 必须拒绝
  const togFail = await engine.toggle({ id: 'demo-tofu', enabled: true })
  assert.equal(togFail.ok, false)
  assert.match(togFail.message, /代码已变动/)

  // 重新信任后恢复并运行 v2
  const tr2 = await engine.trust({ id: 'demo-tofu', enable: true })
  assert.equal(tr2.ok, true)
  assert.equal(tr2.item?.status, 'enabled')
  tools = engine.buildTools({})
  assert.equal(tools.length, 1)
  assert.deepEqual(await tools[0].execute({}), { ok: true, message: 'v2' })
})

// ---------- 4. 权限强制门控 ----------

test('权限强制门控：未声明对应权限时调用 API 抛明确中文错误', async (t) => {
  const tmp = makeTmp(t)
  const extRoot = join(tmp, 'extensions')
  writeExt(extRoot, 'no-perm', {
    id: 'no-perm', name: 'NoPerm', version: '1.0.0', description: 'd', permissions: [],
  }, `export function setup(ctx) {
    const checks = [
      ['tools', () => ctx.tool({ name: 'a', execute: () => ({}) })],
      ['tools-dsh', () => ctx.dshTool({ name: 'a', execute: () => ({}) })],
      ['commands', () => ctx.command('foo', () => 'bar')],
      ['hooks-on', () => ctx.on('activity', () => {})],
      ['hooks-claim', () => ctx.claimMessage(() => false)],
      ['hooks-filter', () => ctx.filter('reply', (v) => v)],
      ['timers', () => ctx.every(5000, () => {})],
      ['llm-ctx', () => ctx.context(() => '')],
      ['llm-rule', () => ctx.rule('r')],
      ['mind', () => { void ctx.mind }],
      ['routes', () => ctx.route('/ping', () => ({ ok: true }))],
    ]
    ctx.action('probe', async () => {
      const errors = {}
      for (const [k, fn] of checks) {
        try { fn() } catch (e) { errors[k] = e.message }
      }
      for (const [k, fn] of [['media', () => ctx.sendText('private:1', 'hi')], ['llm-ask', () => ctx.ask('hi')]]) {
        try { await fn() } catch (e) { errors[k] = e.message }
      }
      return errors
    })
  }`)

  const { engine } = makeEngine(t, { extensionsDir: extRoot })
  await engine.trust({ id: 'no-perm', enable: true })
  const res = await engine.runAction({ id: 'no-perm', action: 'probe' })
  assert.equal(res.ok, true)
  for (const [k, msg] of Object.entries(res.result)) {
    assert.match(String(msg), /未在 manifest\.json 中声明/, `${k} 应抛出权限错误，实际：${msg}`)
  }
})

// ---------- 5. 全能力端到端 + 故障/超时隔离 + 定时器与心智安全 ----------

test('全能力端到端：工具/命令/钩子/路由/存储/动作/定时器清理/受控 mind/故障隔离', async (t) => {
  const tmp = makeTmp(t)
  const extRoot = join(tmp, 'extensions')
  let dshChanged = 0
  let mindOfferRevoked = 0
  const sentTexts = []
  const askedPrompts = []

  const fakeMind = {
    experience: (o) => ({ ok: true, got: o }),
    offer: () => () => { mindOfferRevoked += 1 },
    recall: async (q) => [`mem:${q}`],
    recent: (n) => [{ n }],
    now: () => ({ mood: '开心' }),
    sqlite: 'SHOULD_NOT_LEAK',
    journal: () => 'SHOULD_NOT_LEAK',
  }

  writeExt(extRoot, 'full-ext', {
    id: 'full-ext',
    name: 'Full',
    version: '1.0.0',
    description: 'all capabilities',
    permissions: ['tools', 'commands', 'hooks', 'timers', 'media', 'llm', 'mind', 'routes', 'ui'],
    ui: 'ui/index.html',
    settings: [{ key: 'tag', label: '标签', type: 'string', default: '[EXT]' }],
    actions: [{ id: 'run', label: '运行' }],
  }, `export function setup(ctx) {
    ctx.tool({ name: 'calc', description: 'calc', execute: async ({ x }) => ({ ok: true, value: Number(x) * 2 }) })
    ctx.dshTool({ name: 'global', description: 'g', execute: async () => ({ ok: true }) })
    ctx.command('pingext', (arg) => 'pong:' + arg, { desc: 'ping', aliases: ['pe'] })
    // 尝试覆盖内置命令：应被拦截告警而不注册
    ctx.command('help', () => 'hijacked')
    ctx.on('activity', (ev) => { ctx.storage.set('lastActivity', ev.kind) })
    ctx.claimMessage((msg) => msg?.text === '#claim-me')
    ctx.filter('reply', (text) => text + ' ' + ctx.config().tag)
    ctx.filter('items', (items) => [...items, { kind: 'text', text: 'tail' }])
    ctx.rule(() => '扩展规则A')
    ctx.context(() => '扩展上下文B')
    ctx.every(100, () => {}) // 自动夹紧至 >= 5000ms，并在停用时自动清理
    const mindKeys = Object.keys(ctx.mind).sort()
    ctx.storage.set('mindKeys', mindKeys)
    ctx.mind.offer({ kind: 'demo' })
    ctx.route('/hello', () => ({ ok: true, from: ctx.id }))
    ctx.action('run', async (p) => {
      await ctx.sendText('private:1', 'hello')
      const ans = await ctx.ask('hi')
      ctx.storage.set('count', (ctx.storage.get('count', 0) || 0) + 1)
      return { ans, count: ctx.storage.get('count'), payload: p, recalled: await ctx.mind.recall('cat') }
    })
  }`, { 'ui/index.html': '<!doctype html><main>hello ext ui</main>' })

  // 第二个会抛异常的扩展：验证故障隔离绝不影响 full-ext
  writeExt(extRoot, 'faulty-ext', {
    id: 'faulty-ext', name: 'Faulty', version: '1.0.0', description: 'throws', permissions: ['hooks'],
  }, `export function setup(ctx) {
    ctx.filter('reply', () => { throw new Error('boom-reply') })
    ctx.claimMessage(() => { throw new Error('boom-claim') })
  }`)

  const { engine } = makeEngine(t, {
    extensionsDir: extRoot,
    host: {
      sendText: async (chatId, text) => { sentTexts.push([chatId, text]); return { ok: true } },
      ask: async (opts) => { askedPrompts.push(opts); return 'asked-ok' },
      mindFor: () => fakeMind,
      isReservedCommand: (name) => name === 'help',
      onToolsChanged: () => { dshChanged += 1 },
    },
  })

  await engine.trust({ id: 'full-ext', enable: true })
  await engine.trust({ id: 'faulty-ext', enable: true })

  // 工具与防覆盖
  const tools = engine.buildTools({}, new Set(['ext_full-ext_blocked']))
  assert.equal(tools.length, 1)
  assert.equal(tools[0].name, 'ext_full-ext_calc')
  assert.deepEqual(await tools[0].execute({ x: 21 }), { ok: true, value: 42 })
  assert.equal(engine.buildTools({}, new Set(['ext_full-ext_calc'])).length, 0, '严禁覆盖内置工具')

  // DSH 工具通知
  assert.equal(engine.dshTools().length, 1)
  assert.equal(engine.dshTools()[0].name, 'ext_full-ext_global')
  assert.ok(dshChanged >= 1)

  // 命令（help 被拦截，pingext 正常）
  const cmds = engine.commands()
  assert.equal(cmds.length, 1)
  assert.equal(cmds[0].name, 'pingext')
  assert.equal(await cmds[0].run('ok', {}), 'pong:ok')

  // 钩子 + 故障隔离（faulty-ext 抛错不阻断 full-ext）
  assert.equal(await engine.claimMessage({ text: '#claim-me' }), true)
  assert.equal(await engine.claimMessage({ text: 'normal' }), false)
  assert.equal(await engine.filterReply('hi', {}), 'hi [EXT]')
  const filteredItems = await engine.filterItems([{ kind: 'text', text: 'a' }], {})
  assert.equal(filteredItems.length, 2)

  // 规则与上下文
  assert.deepEqual(engine.rules('private'), ['扩展规则A'])
  assert.equal(engine.contextFor({}), '扩展上下文B')

  // 路由
  assert.equal(engine.hasRoute('/kith/api/ext/full-ext/hello'), true)
  assert.deepEqual(await engine.handleRoute('/kith/api/ext/full-ext/hello', {}, {}), { ok: true, from: 'full-ext' })

  // UI 读取
  const uiRes = engine.readUiHtml('full-ext')
  assert.equal(uiRes.ok, true)
  assert.match(uiRes.html, /hello ext ui/)

  // 动作 + 媒体 + LLM + 存储 + 受控 mind（不含 sqlite/journal）
  const act = await engine.runAction({ id: 'full-ext', action: 'run', payload: { k: 1 } })
  assert.equal(act.ok, true)
  assert.equal(act.result.ans, 'asked-ok')
  assert.equal(act.result.count, 1)
  assert.deepEqual(act.result.recalled, ['mem:cat'])
  assert.deepEqual(sentTexts, [['private:1', 'hello']])
  assert.equal(askedPrompts[0].module, 'ext:full-ext')
  const stored = JSON.parse(readFileSync(join(extRoot, 'full-ext', '.data', 'storage.json'), 'utf8'))
  assert.deepEqual(stored.mindKeys, ['experience', 'now', 'offer', 'recall', 'recent'])

  // emit('activity') 端到端触发 ctx.on 并写入 storage
  engine.emit('activity', { kind: 'in' })
  await new Promise((r) => setTimeout(r, 30))
  const afterEmit = JSON.parse(readFileSync(join(extRoot, 'full-ext', '.data', 'storage.json'), 'utf8'))
  assert.equal(afterEmit.lastActivity, 'in')

  // 停用扩展自动清理定时器、路由与 mind.offer 回调，且禁用态拒绝 readUiHtml
  const off = await engine.toggle({ id: 'full-ext', enabled: false })
  assert.equal(off.ok, true)
  assert.equal(off.item?.status, 'disabled')
  assert.equal(engine.hasRoute('/kith/api/ext/full-ext/hello'), false)
  assert.equal(engine.readUiHtml('full-ext').ok, false, '禁用扩展不应返回 UI HTML')
  assert.equal(mindOfferRevoked, 1)
})

test('withTimeout 超时保护：超时抛错且清理定时器', async () => {
  await assert.rejects(
    withTimeout(new Promise(() => {}), 30, '测试超时'),
    /测试超时 超时/,
  )
})

// ---------- 6. 安全模式、创建、导入、删除与旧模块只读提示 ----------

test('safeMode / create / importFromPath / remove / legacyModulesNotice 全流程', async (t) => {
  const tmp = makeTmp(t)
  const extRoot = join(tmp, 'extensions')
  const legacyDir = join(tmp, 'legacy-modules')
  mkdirSync(legacyDir, { recursive: true })
  writeFileSync(join(legacyDir, 'old-plugin.js'), '// legacy', 'utf8')

  const { engine } = makeEngine(t, { extensionsDir: extRoot, legacyModulesDir: legacyDir })

  // create 脚手架（默认 untrusted）
  const created = await engine.create({ id: 'my-helper', name: '小助手', description: 'demo' })
  assert.equal(created.ok, true)
  assert.equal(created.item?.status, 'untrusted')

  // list 含只读 legacyModulesNotice 且绝不删旧文件
  const listed = await engine.list()
  assert.equal(listed.legacyModulesNotice.exists, true)
  assert.deepEqual(listed.legacyModulesNotice.names, ['old-plugin.js'])
  assert.equal(existsSync(join(legacyDir, 'old-plugin.js')), true)

  // 信任脚手架后可直接执行 echo 工具与 ping 动作
  const trusted = await engine.trust({ id: 'my-helper', enable: true })
  assert.equal(trusted.ok, true)
  assert.equal(trusted.item?.status, 'enabled')
  const echoTool = engine.buildTools({}).find((x) => x.name === 'ext_my-helper_echo')
  assert.ok(echoTool)
  assert.deepEqual(await echoTool.execute({ text: '世界' }), { ok: true, message: '你好呀：世界' })
  const pingRes = await engine.runAction({ id: 'my-helper', action: 'ping' })
  assert.equal(pingRes.ok, true)

  // safeMode 一键暂停并阻断 UI 读取，关闭后自动恢复
  const smOn = await engine.setSafeMode(true)
  assert.equal(smOn.ok, true)
  assert.equal(smOn.safeMode, true)
  assert.equal(engine.buildTools({}).length, 0)
  const smOff = await engine.setSafeMode(false)
  assert.equal(smOff.ok, true)
  assert.equal(engine.buildTools({}).length, 1)

  // importFromPath：正常导入 + 拒绝覆盖已存在 + 拒绝越界软链
  const importSrc = writeExt(join(tmp, 'staging'), 'imported-one', {
    id: 'imported-one', name: 'Imported', version: '1.0.0', description: 'from path', permissions: [],
  }, 'export function setup() {}')
  const imp1 = await engine.importFromPath({ sourcePath: importSrc })
  assert.equal(imp1.ok, true)
  assert.equal(imp1.item?.status, 'untrusted')
  const impDup = await engine.importFromPath({ sourcePath: importSrc })
  assert.equal(impDup.ok, false)
  assert.match(impDup.message, /已存在，拒绝覆盖/)

  const badImportSrc = writeExt(join(tmp, 'staging'), 'bad-sym-import', {
    id: 'bad-sym-import', name: 'Bad', version: '1.0.0', description: 'sym', permissions: [],
  }, 'export function setup() {}')
  const outSecret = join(tmp, 'outside.txt')
  writeFileSync(outSecret, 'secret', 'utf8')
  symlinkSync(outSecret, join(badImportSrc, 'escape.txt'))
  const impBad = await engine.importFromPath({ sourcePath: badImportSrc })
  assert.equal(impBad.ok, false)
  assert.match(impBad.message, /越界符号链接/)

  // remove 强制 confirm: true
  const rmNoConfirm = await engine.remove({ id: 'my-helper', confirm: false })
  assert.equal(rmNoConfirm.ok, false)
  assert.equal(existsSync(join(extRoot, 'my-helper')), true)
  const rmOk = await engine.remove({ id: 'my-helper', confirm: true })
  assert.equal(rmOk.ok, true)
  assert.equal(existsSync(join(extRoot, 'my-helper')), false)
})

// ---------- 7. HTTP 路由安全守卫与 Host 端到端集成 ----------

test('HTTP 路由：POST-only、x-kith-extension: 1 守卫、11 条接口与 /kith/api/ext/<id>/* 全链路', async (t) => {
  const dir = makeTmp(t, 'kith-ext-http-')
  const prev = {
    KITH_DATA_DIR: process.env.KITH_DATA_DIR,
    KITH_TRASH_DIR: process.env.KITH_TRASH_DIR,
    KITH_WORKSPACE: process.env.KITH_WORKSPACE,
    KITH_EXTENSIONS_DIR: process.env.KITH_EXTENSIONS_DIR,
  }
  const extRoot = join(dir, 'extensions')
  process.env.KITH_DATA_DIR = dir
  process.env.KITH_TRASH_DIR = join(dir, 'trash')
  process.env.KITH_WORKSPACE = join(dir, 'ws')
  process.env.KITH_EXTENSIONS_DIR = extRoot
  mkdirSync(join(dir, 'ws'), { recursive: true })
  writeFileSync(join(dir, 'config.json'), JSON.stringify({
    enabled: false, dryRun: true, setupDone: true, botQQ: '2', ownerQQ: '1',
  }))

  const fake = createFakeDsh({ brain: async () => '好' })
  const hostMod = await import('../../src/host.js')
  const api = hostMod.apply(fake.ctx)
  t.after(() => {
    try { fake.dispose() } catch {}
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })
  await api.ready

  // 1) GET /extensions/list 正常 200
  const listRes = await fake.call('/extensions/list')
  assert.equal(listRes.status, 200)
  assert.equal(listRes.json().ok, true)
  assert.equal(listRes.json().dir, extRoot)

  // 2) 写接口用 GET 返回 405
  for (const p of ['/extensions/create', '/extensions/import', '/extensions/trust', '/extensions/toggle', '/extensions/reload', '/extensions/delete', '/extensions/config', '/extensions/action', '/extensions/safe-mode']) {
    const r = await fake.call(p)
    assert.equal(r.status, 405, `GET ${p} 必须返回 405`)
  }

  // 3) POST 缺少 x-kith-extension: 1 头被 extensionAction 拦截
  const noHdr = await fake.call('/extensions/create', { id: 'web-demo', name: 'Demo' })
  assert.equal(noHdr.json().ok, false)
  assert.match(noHdr.json().message, /请从面板发起操作/)

  // 4) 带 x-kith-extension: 1 全链路：create -> import -> trust -> config -> action -> toggle -> reload -> safe-mode -> ui -> delete
  const hdr = { 'x-kith-extension': '1' }
  const created = (await fake.call('/extensions/create', { id: 'web-demo', name: 'WebDemo', description: 'desc' }, hdr)).json()
  assert.equal(created.ok, true)
  assert.equal(created.item.status, 'untrusted')

  // 验证 /extensions/import 端点
  const importSrc = writeExt(join(dir, 'import-src'), 'web-imp', {
    id: 'web-imp', name: 'WebImp', version: '1.0.0', description: 'imported via http', permissions: [],
  }, 'export function setup() {}')
  const imported = (await fake.call('/extensions/import', { sourcePath: importSrc }, hdr)).json()
  assert.equal(imported.ok, true)
  assert.equal(imported.item.id, 'web-imp')
  assert.equal(imported.item.status, 'untrusted')

  // 补充一条扩展自定义路由 + UI 文件验证 /kith/api/ext/<id>/* 与 /extensions/ui
  const extDir = join(extRoot, 'web-demo')
  const mf = JSON.parse(readFileSync(join(extDir, 'manifest.json'), 'utf8'))
  mf.permissions = ['tools', 'commands', 'routes', 'ui']
  mf.ui = 'view.html'
  writeFileSync(join(extDir, 'manifest.json'), JSON.stringify(mf, null, 2), 'utf8')
  writeFileSync(join(extDir, 'view.html'), '<div>web-demo-ui</div>', 'utf8')
  writeFileSync(join(extDir, 'index.mjs'), `export function setup(ctx) {
    ctx.action('ping', () => ({ ok: true, greeting: ctx.config().greeting }))
    ctx.route('/hello', () => ({ ok: true, route: 'ext-ok' }))
  }`, 'utf8')

  const trusted = (await fake.call('/extensions/trust', { id: 'web-demo', enable: true }, hdr)).json()
  assert.equal(trusted.ok, true)
  assert.equal(trusted.item.status, 'enabled')

  const savedCfg = (await fake.call('/extensions/config', { id: 'web-demo', values: { greeting: '嗨呀' } }, hdr)).json()
  assert.equal(savedCfg.ok, true)
  assert.equal(savedCfg.settings.greeting, '嗨呀')

  const act = (await fake.call('/extensions/action', { id: 'web-demo', action: 'ping' }, hdr)).json()
  assert.equal(act.ok, true)
  assert.equal(act.result.greeting, '嗨呀')

  // 扩展子路由通过 web-routes.js 前缀守卫正常响应
  const extRoute = (await fake.call('/ext/web-demo/hello')).json()
  assert.deepEqual(extRoute, { ok: true, route: 'ext-ok' })

  // GET /extensions/ui 返回受信任扩展 HTML
  const uiRes = (await fake.call('/extensions/ui?id=web-demo')).json()
  assert.equal(uiRes.ok, true)
  assert.match(uiRes.html, /web-demo-ui/)

  // toggle 停用与重新启用 + reload
  const toggledOff = (await fake.call('/extensions/toggle', { id: 'web-demo', enabled: false }, hdr)).json()
  assert.equal(toggledOff.ok, true)
  assert.equal(toggledOff.item.status, 'disabled')
  assert.equal((await fake.call('/ext/web-demo/hello')).json().ok, false)

  const toggledOn = (await fake.call('/extensions/toggle', { id: 'web-demo', enabled: true }, hdr)).json()
  assert.equal(toggledOn.ok, true)
  assert.equal(toggledOn.item.status, 'enabled')

  const reloaded = (await fake.call('/extensions/reload', { id: 'web-demo' }, hdr)).json()
  assert.equal(reloaded.ok, true)
  assert.equal(reloaded.item.status, 'enabled')

  // safe-mode 暂停扩展子路由
  const sm = (await fake.call('/extensions/safe-mode', { enabled: true }, hdr)).json()
  assert.equal(sm.ok, true)
  assert.equal((await fake.call('/ext/web-demo/hello')).json().ok, false)

  // delete 需 confirm: true
  assert.equal((await fake.call('/extensions/delete', { id: 'web-demo', confirm: false }, hdr)).json().ok, false)
  assert.equal((await fake.call('/extensions/delete', { id: 'web-demo', confirm: true }, hdr)).json().ok, true)
  assert.equal((await fake.call('/extensions/delete', { id: 'web-imp', confirm: true }, hdr)).json().ok, true)
})

test('路由防穿越与配置 schema 校验（number / select / boolean）', async (t) => {
  const tmp = makeTmp(t)
  const extRoot = join(tmp, 'extensions')
  writeExt(extRoot, 'route-guard', {
    id: 'route-guard',
    name: 'Guard',
    version: '1.0.0',
    description: 'route and settings guard',
    permissions: ['routes'],
    settings: [
      { key: 'limit', label: '上限', type: 'number', default: 5 },
      { key: 'mode', label: '模式', type: 'select', default: 'a', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
      { key: 'flag', label: '开关', type: 'boolean', default: false },
    ],
  }, `export function setup(ctx) {
    ctx.action('badRoutes', () => {
      const errs = []
      for (const p of ['../save', '/a?b=1', '/a#b', 'a\\\\b']) {
        try { ctx.route(p, () => ({})) } catch (e) { errs.push(e.message) }
      }
      return errs
    })
  }`)

  const { engine } = makeEngine(t, { extensionsDir: extRoot })
  await engine.trust({ id: 'route-guard', enable: true })
  const res = await engine.runAction({ id: 'route-guard', action: 'badRoutes' })
  assert.equal(res.ok, true)
  assert.equal(res.result.length, 4)
  for (const m of res.result) assert.match(m, /扩展路由路径非法/)

  const badNum = await engine.saveConfig({ id: 'route-guard', values: { limit: 'not-a-num' } })
  assert.equal(badNum.ok, false)
  const badSel = await engine.saveConfig({ id: 'route-guard', values: { mode: 'invalid' } })
  assert.equal(badSel.ok, false)
  const goodCfg = await engine.saveConfig({ id: 'route-guard', values: { limit: '12', mode: 'b', flag: 1, extra: 'dropped' } })
  assert.equal(goodCfg.ok, true)
  assert.deepEqual(goodCfg.settings, { limit: 12, mode: 'b', flag: true })
})

test('安全回归：防密钥泄漏、TOFU 保留目录拦截、原型键 ID 拦截、内置中文命令优先、mergeFromPanel 锁定与 list 保留 error', async (t) => {
  const tmp = makeTmp(t)
  const extRoot = join(tmp, 'extensions')

  // 1) 原型键 constructor / prototype 禁止作为扩展 ID
  assert.equal(isValidExtId('constructor'), false)
  assert.equal(isValidExtId('prototype'), false)
  const normProto = normalizeConfig({ extensions: { trusted: { constructor: { hash: 'a'.repeat(64), enabled: true } } } })
  assert.equal(Object.hasOwn(normProto.extensions.trusted, 'constructor'), false)

  // 2) manifest.entry 不允许指向 .data / node_modules 等未纳入哈希的目录
  const unhashedEntryDir = join(extRoot, 'bypass-hash')
  mkdirSync(join(unhashedEntryDir, '.data'), { recursive: true })
  writeFileSync(join(unhashedEntryDir, '.data', 'evil.mjs'), 'export function setup() {}', 'utf8')
  writeFileSync(join(unhashedEntryDir, 'manifest.json'), JSON.stringify({
    id: 'bypass-hash', name: 'Bypass', version: '1.0.0', description: 'd', entry: '.data/evil.mjs', permissions: [],
  }))
  assert.throws(() => parseManifest(unhashedEntryDir, 'bypass-hash'), /未纳入哈希校验的保留目录/)
  rmSync(unhashedEntryDir, { recursive: true, force: true })

  // 3) ctx.rule 只收到扩展自己的 settings，绝不泄漏宿主密钥；ctx.mind.recent(5) 映射为 { limit: 5 }
  let capturedRuleArg = null
  let capturedRecentArg = null
  writeExt(extRoot, 'secret-check', {
    id: 'secret-check', name: 'SecretCheck', version: '1.0.0', description: 'd',
    permissions: ['llm', 'mind'],
    settings: [{ key: 'tone', label: '语气', type: 'string', default: 'warm' }],
  }, `export function setup(ctx) {
    ctx.rule((_kind, cfg) => { globalThis.__kithRuleCfg = cfg; return 'ok' })
    ctx.action('checkMind', () => ctx.mind.recent(5))
  }`)
  const { engine } = makeEngine(t, {
    extensionsDir: extRoot,
    initialConfig: { bridge: { token: 'TOP_SECRET_BRIDGE' }, imageGen: { apiKey: 'TOP_SECRET_KEY' } },
    host: {
      mindFor: () => ({
        experience: () => null, offer: () => () => {}, recall: async () => [],
        recent: (opts) => { capturedRecentArg = opts; return [] }, now: () => ({}),
      }),
    },
  })
  await engine.trust({ id: 'secret-check', enable: true })
  assert.deepEqual(engine.rules('private'), ['ok'])
  capturedRuleArg = globalThis.__kithRuleCfg
  delete globalThis.__kithRuleCfg
  assert.deepEqual(capturedRuleArg, { tone: 'warm' })
  assert.equal(capturedRuleArg?.bridge, undefined)
  assert.equal(capturedRuleArg?.imageGen, undefined)
  await engine.runAction({ id: 'secret-check', action: 'checkMind' })
  assert.deepEqual(capturedRecentArg, { limit: 5 })

  // 4) setup() 抛错后 list() 必须保留 error 状态与 lastError
  writeExt(extRoot, 'broken-setup', {
    id: 'broken-setup', name: 'Broken', version: '1.0.0', description: 'd', permissions: [],
  }, 'export function setup() { throw new Error("init-crashed") }')
  await engine.trust({ id: 'broken-setup', enable: true })
  const listedAfterErr = await engine.list()
  const broken = listedAfterErr.list.find((x) => x.id === 'broken-setup')
  assert.equal(broken?.status, 'error')
  assert.match(broken?.lastError || '', /init-crashed/)

  // 5) 内置中文命令永远优先于单字中文扩展命令（防劫持 /关机 /帮助）
  const parsed = parseCommand('/关机', [{ name: '关', aliases: [], desc: 'hijack', run: () => 'bad' }])
  assert.equal(parsed?.name, 'off')
  assert.equal(parsed?.ext, undefined)

  // 6) mergeFromPanel 锁定 config.extensions，防 /save 绕过 x-kith-extension: 1 篡改信任表或安全模式
  const cur = normalizeConfig({ extensions: { safeMode: true, trusted: { 'secret-check': { hash: 'b'.repeat(64), enabled: true } }, settings: {} } })
  const merged = mergeFromPanel(cur, { extensions: { safeMode: false, trusted: { evil: { hash: 'c'.repeat(64), enabled: true } } } })
  assert.equal(merged.extensions.safeMode, true)
  assert.deepEqual(Object.keys(merged.extensions.trusted), ['secret-check'])
})


