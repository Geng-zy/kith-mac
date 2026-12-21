import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, utimesSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

// core/logger 与 builtin-feature-api（scopeCoreForFeature / deepMerge）单测。
// logger：所有出站文案与调试信息都从这里过，脱敏、按天落盘、环形缓冲、保留天数清理都不能错。
// module-code：模块源码改写 + 作用域隔离是「模块拿不到内核控制面」的唯一保证（三审 #177）。

const dataDir = mkdtempSync(join(tmpdir(), 'kith-core-'))
process.env.KITH_DATA_DIR = dataDir

const { createLogger } = await import('../src/core/logger.js')
const { scopeCoreForFeature, deepMerge } = await import('../src/host/builtin-feature-api.js')

// ---------------- logger ----------------

test('logger：按天落盘、环形缓冲只留最近 500 条、监听器能收到每一条', () => {
  const seen = []
  const log = createLogger({ dsh: null })
  const off = log.onEntry((e) => seen.push(e))
  const child = log.child('测试区')
  child.info('第一句', { a: 1 })
  child.warn('第二句')
  child.debug('第三句')

  const recent = log.recent()
  assert.equal(recent.length, 3)
  assert.deepEqual(recent.map((e) => e.level), ['info', 'warn', 'debug'])
  assert.equal(recent[0].area, '测试区')
  assert.equal(recent[0].text, '第一句 {"a":1}', '非字符串参数按 JSON 拼进来')
  assert.equal(seen.length, 3, '监听器每条都收到')

  const files = readdirSync(join(dataDir, 'logs')).filter((n) => n.startsWith('kith-'))
  assert.equal(files.length, 1, '同一天只写一个文件')
  const line = readFileSync(join(dataDir, 'logs', files[0]), 'utf8').trim().split('\n').at(-1)
  assert.match(line, /\[debug\] \[测试区\] 第三句$/, '落盘格式：日期 时间 [级别] [区域] 正文')

  for (let i = 0; i < 620; i += 1) child.info('填充 ' + i)
  // 用大于环容量的 limit 取，才能看出环本身有没有裁剪（默认 limit=500 会把「没裁剪」也盖住）
  assert.equal(log.recent(9999).length, 500, '环形缓冲上限 500（多出来的真的被丢掉了）')
  assert.equal(log.recent(9999)[0].text, '填充 120', '留的是最近 500 条：3 条开头 + 620 条填充，最早应剩「填充 120」')
  assert.equal(log.recent(10).length, 10)
  assert.ok(log.recent()[499].text.includes('填充 619'), '留下的是最新的')

  off()
  child.info('关掉监听之后')
  assert.equal(seen.length, 623, '退订后不再收到')
})

test('logger：按级别与区域筛选', () => {
  const log = createLogger({ dsh: null })
  log.child('A').debug('a-debug')
  log.child('A').error('a-error')
  log.child('B').info('b-info')

  assert.deepEqual(log.recent(50, { area: 'A' }).map((e) => e.text), ['a-debug', 'a-error'])
  assert.deepEqual(log.recent(50, { level: 'warn' }).map((e) => e.text), ['a-error'], 'warn 及以上才留下')
  assert.deepEqual(log.recent(50, { level: 'error' }).map((e) => e.text), ['a-error'])
  assert.deepEqual(log.recent(50, { area: 'B', level: 'error' }), [])
})

test('logger：文本先脱敏，密钥不会落盘', () => {
  const log = createLogger({ dsh: null })
  log.child('脱敏').info('token=sk-abcdefghijklmnopqrstuvwxyz012345')
  const text = log.recent().at(-1).text
  assert.ok(!text.includes('sk-abcdefghijklmnopqrstuvwxyz012345'), `不该出现原始密钥：${text}`)
  assert.ok(text.includes('token='), '保留字段名，方便排查')
})

test('logger：超过保留天数的日志文件会被清掉', () => {
  const dir = join(dataDir, 'logs')
  mkdirSync(dir, { recursive: true })
  const old = join(dir, 'kith-2000-01-01.log')
  writeFileSync(old, 'old', 'utf8')
  const past = new Date('2000-01-02T00:00:00Z')
  utimesSync(old, past, past)

  const log = createLogger({ dsh: null, retainDays: 14 })
  log.child('清理').info('触发一次写入，顺带清理')
  assert.ok(!readdirSync(dir).includes('kith-2000-01-01.log'), '过期文件应被删除')
})

test('logger：同时转发给 DSH 的 logger，但 debug 不转', () => {
  const sent = []
  const dsh = { logger: { info: (...a) => sent.push(['info', ...a]), warn: (...a) => sent.push(['warn', ...a]), error: (...a) => sent.push(['error', ...a]) } }
  const log = createLogger({ dsh })
  log.child('转发').info('i')
  log.child('转发').warn('w')
  log.child('转发').error('e')
  log.child('转发').debug('d')
  assert.deepEqual(sent.map((x) => x[0]), ['info', 'warn', 'error'])
  assert.equal(sent[0][1], 'kith[转发]: i')
})

// ---------------- builtin-feature-api：scopeCoreForFeature ----------------

function mkCore() {
  const calls = []
  const hub = {
    chatOfSession: (id) => 'chat-' + id,
    sendText: (...a) => { calls.push(a); return 'ok' },
    get level() { return 3 },
    set level(v) { calls.push(['set', v]) },
    someValue: 42,
    runSubagentTurn: () => { throw new Error('内置能力不该直接拿到这个') },
    subagentFor: (id) => (name) => `ran:${id}:${name}`,
  }
  const core = {
    hub,
    bridge: { ping: () => 'pong' },
    modules: { secret: true },
    features: { secret: true },
    mindFor: () => ({}),
    setConfig: () => 'no',
    getConfig: () => ({ nested: { deep: 1 } }),
  }
  return { core, calls }
}

test('scopeCoreForFeature：hub 转发可用，但原始委派入口不下发', () => {
  const { core, calls } = mkCore()
  const scoped = scopeCoreForFeature(core, 'm1')
  assert.equal(scoped.hub.chatOfSession('9'), 'chat-9')
  assert.equal(scoped.hub.sendText('a', 'b'), 'ok')
  assert.deepEqual(calls[0], ['a', 'b'], 'this 绑在原始 hub 上')
  assert.equal(scoped.hub.level, 3, '取值器透传')
  assert.equal(scoped.hub.someValue, 42)
  assert.equal(scoped.hub.subagentFor, undefined, '原始委派入口必须拿不到')
  assert.equal(typeof scoped.hub.runSubagentTurn, 'function')
  assert.notEqual(scoped.hub.runSubagentTurn, core.hub.runSubagentTurn, '拿到的不是原始函数')
})

test('scopeCoreForFeature：补一个固定能力 id 的 runSubagentTurn', () => {
  const { core } = mkCore()
  const scoped = scopeCoreForFeature(core, 'm1')
  const fn = Object.getOwnPropertyDescriptor(scoped.hub, 'runSubagentTurn').value
  assert.equal(fn('name', 'title', 'prompt'), 'ran:m1:name')
})

test('scopeCoreForFeature：控制面属性被藏掉，原型链也摸不回去', () => {
  const { core } = mkCore()
  const scoped = scopeCoreForFeature(core, 'm1')
  assert.equal(scoped.modules, undefined)
  assert.equal(scoped.features, undefined)
  assert.equal(scoped.mindFor, undefined)
  assert.equal(scoped.setConfig, undefined)
  assert.ok(!Object.keys(scoped).includes('modules'), 'ownKeys 里也不该出现')
  assert.equal('modules' in scoped, false)
  assert.equal('features' in scoped, false)
  assert.equal(Object.getPrototypeOf(scoped), null, 'getPrototypeOf 掐成 null')
  assert.equal(scoped.bridge.ping(), 'pong', '其余属性照常转发')
})

test('scopeCoreForFeature：getConfig 给只读快照，改副本不影响内核', () => {
  const { core } = mkCore()
  const scoped = scopeCoreForFeature(core, 'm1')
  const snap = scoped.getConfig()
  assert.deepEqual(snap, { nested: { deep: 1 } })
  snap.nested.deep = 999
  assert.equal(core.getConfig().nested.deep, 1, '快照被改也不影响原对象')
})

test('scopeCoreForFeature：没有 hub 时返回空对象（内置能力不会拿到半成品）', () => {
  assert.deepEqual(scopeCoreForFeature({}, 'm1'), {})
  assert.deepEqual(scopeCoreForFeature(null, 'm1'), {})
})

// ---------------- builtin-feature-api：deepMerge ----------------

test('deepMerge：对象递归合并、数组整体替换、危险键被忽略', () => {
  const merged = deepMerge({ a: 1, nested: { x: 1, y: 2 }, arr: [1, 2] }, { nested: { y: 3 }, arr: [9], b: 2 })
  assert.deepEqual(merged, { a: 1, nested: { x: 1, y: 3 }, arr: [9], b: 2 })

  const proto = deepMerge({ safe: 1 }, JSON.parse('{"__proto__":{"polluted":true},"constructor":{"x":1},"prototype":{"y":1}}'))
  assert.deepEqual(proto, { safe: 1 }, '__proto__ / constructor / prototype 都不能被写进来')
  assert.equal({}.polluted, undefined, '全局原型没被污染')

  assert.deepEqual(deepMerge({ a: 1 }, undefined), { a: 1 }, 'over 为 undefined 时返回 base')
  assert.equal(deepMerge({ a: 1 }, 5), 5, 'over 不是对象时直接覆盖')
})
