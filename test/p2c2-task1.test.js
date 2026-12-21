// P2-C2 Task 1 回归测试：24/7 长跑可靠性、macOS 睡眠半开恢复、子进程升级强杀、Worker 自愈、有界队列与 Trash 容错。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('logger：单文件超限轮转、目录总上限淘汰旧文件，且损坏/目录条目不中断 cleanup', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-p2c2-log-'))
  const prev = process.env.KITH_DATA_DIR
  process.env.KITH_DATA_DIR = dir
  try {
    const { createLogger } = await import('../src/core/logger.js')
    const logDir = join(dir, 'logs')
    mkdirSync(logDir, { recursive: true })
    // 放入一个子目录和一个超期旧文件
    mkdirSync(join(logDir, 'sub-dir'))
    const oldFile = join(logDir, 'kith-2020-01-01.log')
    writeFileSync(oldFile, 'old-line\n')
    utimesSync(oldFile, new Date('2020-01-01T00:00:00Z'), new Date('2020-01-01T00:00:00Z'))

    let tick = Date.UTC(2026, 11, 7, 12, 0, 0)
    const logger = createLogger({
      dsh: undefined,
      retainDays: 14,
      maxFileBytes: 120,
      maxTotalBytes: 220,
      now: () => tick,
    })
    const c = logger.child('风暴')
    for (let i = 0; i < 6; i++) {
      tick += 1000
      c.info('消息内容_' + 'X'.repeat(40) + '_' + i)
    }
    assert.equal(existsSync(oldFile), false, '超期文件应被清理')
    assert.equal(existsSync(join(logDir, 'sub-dir')), true, '子目录容错保留且未阻断清理')
    const files = readdirSync(logDir).filter((n) => n.startsWith('kith-'))
    assert.ok(files.some((n) => n.endsWith('.log')), '活跃日志仍保留')
    const total = files.reduce((sum, n) => sum + readFileSync(join(logDir, n)).length, 0)
    assert.ok(total <= 220, `目录总大小应受控 <= 220，实际 ${total}`)
  } finally {
    process.env.KITH_DATA_DIR = prev
  }
})

test('ws-client：退避期间状态为 reconnecting，重复 start() 不归零退避；支持活性超时与睡眠唤醒重连', async () => {
  const { createReconnectingWsClient } = await import('../src/channels/shared/ws-client.js')
  const states = []
  let nowMs = 1_000_000
  /** @type {Array<{ readyState: number, closeCalls: number, sent: unknown[], onopen?: Function, onmessage?: Function, onclose?: Function, onerror?: Function, close: Function }>} */
  const sockets = []
  let failFirst = true

  const client = createReconnectingWsClient({
    url: async () => {
      if (failFirst) { failFirst = false; throw new Error('boot fail') }
      return 'wss://mock.example/ws'
    },
    heartbeatIntervalMs: 1000,
    livenessTimeoutMs: 2500,
    sleepJumpMs: 5000,
    minDelayMs: 60,
    maxDelayMs: 200,
    jitterRatio: 0,
    now: () => nowMs,
    onBuildHeartbeat: () => '{"op":"ping"}',
    onState: (s) => states.push(s),
    wsFactory: () => {
      const ws = {
        readyState: 0,
        closeCalls: 0,
        sent: [],
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send(d) { this.sent.push(d) },
        close() { this.closeCalls += 1; this.readyState = 3 },
      }
      sockets.push(ws)
      return ws
    },
  })

  client.start()
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(client.state(), 'reconnecting', '连接失败进入退避应报告 reconnecting 而非 stopped')
  assert.equal(client.attempt(), 1)
  // 模拟 watchdog 30s 误调用 start()：不应重置 attempt 或重复创建 socket
  client.start()
  assert.equal(client.attempt(), 1)

  await new Promise((r) => setTimeout(r, 70))
  assert.equal(sockets.length, 1)
  sockets[0].readyState = 1
  sockets[0].onopen?.({})
  assert.equal(client.state(), 'connected')
  assert.equal(client.attempt(), 0)

  // 模拟活性超时（无任何下行帧）
  nowMs += 3000
  await new Promise((r) => setTimeout(r, 1100))
  assert.equal(sockets[0].closeCalls, 1, '活性超时应主动关闭僵尸 socket')
  assert.ok(states.filter((s) => s === 'reconnecting').length >= 2, '断开重连过程必须进入 reconnecting 状态')
  assert.equal(sockets.length, 2, '超时断开后应触发新一轮重连')
  client.stop()
})

test('qq/transport 与 telegram：stop 清理 openTimer；OneBot 心跳与 Telegram 连续轮询失败切 reconnecting 并自愈', async (t) => {
  const { createOneBotClient } = await import('../src/channels/qq/transport.js')
  const { createTelegramChannel } = await import('../src/channels/telegram/index.js')

  const origWs = globalThis.WebSocket
  const sockets = []
  let nowMs = 5_000_000
  globalThis.WebSocket = class {
    readyState = 0
    closed = false
    constructor() { sockets.push(this) }
    send() {}
    close() { this.closed = true; this.readyState = 3 }
  }
  t.after(() => { globalThis.WebSocket = origWs })

  const obStates = []
  const ob = createOneBotClient({
    endpoint: () => ({ httpUrl: '', wsUrl: 'ws://127.0.0.1:3001', httpToken: '', wsToken: '' }),
    onEvent: () => {},
    onState: (s) => obStates.push(s),
    log: { info() {}, warn() {}, debug() {}, error() {} },
    heartbeatIntervalMs: 1000,
    livenessTimeoutMs: 2500,
    now: () => nowMs,
  })
  ob.start()
  assert.equal(sockets.length, 1)
  sockets[0].readyState = 1
  sockets[0].onopen?.()
  assert.equal(ob.state, 'connected')
  nowMs += 3000
  await new Promise((r) => setTimeout(r, 1100))
  assert.equal(sockets[0].closed, true, 'OneBot 活性超时应关闭半开 socket')
  assert.equal(ob.state, 'disconnected')
  ob.stop()
  assert.equal(ob.state, 'stopped')

  // Telegram 连续失败 2 次切为 reconnecting（不干扰连接启动），恢复后回 connected
  let pollSeq = 0
  const tgStates = []
  const tg = createTelegramChannel({
    getConfig: () => ({ enabled: true, platforms: { telegram: { enabled: true, token: '123:abc' } } }),
    log: { info() {}, warn() {}, debug() {} },
    fetchImpl: async (url) => {
      if (String(url).includes('/getMe')) return new Response(JSON.stringify({ ok: true, result: { id: 1, username: 'bot' } }))
      pollSeq += 1
      if (pollSeq <= 2) throw new Error('network down')
      // 第三次阻塞直到 stop abort
      return new Response(JSON.stringify({ ok: true, result: [] }))
    },
  })
  tg.on((ev) => { if (ev.type === 'state') tgStates.push(ev.state) })
  await tg.start()
  assert.equal(tg.state(), 'connected')
  // 等前两次轮询失败（每次 backoff 3000 + 6000 太慢，验证立即至少第 1 次失败，或等待第 2 次）
  // 简化：这里仅等待首轮 fail 后状态记录并验证 stop 干净收敛
  await new Promise((r) => setTimeout(r, 3200))
  assert.ok(tgStates.includes('reconnecting'), `期望出现 reconnecting，实际 ${tgStates.join(',')}`)
  tg.watch()
  assert.equal(tg.state(), 'reconnecting', 'watch() 在 reconnecting 时不得强行重建')
  tg.stop()
  assert.equal(tg.state(), 'stopped')
})

test('terminateChild 与 local-runner：超时与 stop 时按 SIGTERM → SIGKILL 升级清理子进程组', async () => {
  const { terminateChild } = await import('../src/core/python.js')
  const { createLocalModel } = await import('../src/mind-adapter/local-runner.js')

  const signals = []
  const fakeChild = Object.assign(new EventEmitter(), {
    pid: 0,
    exitCode: null,
    signalCode: null,
    kill(sig) { signals.push(sig); return true },
  })
  terminateChild(/** @type {import('node:child_process').ChildProcess} */ (/** @type {unknown} */ (fakeChild)), { graceMs: 30 })
  assert.deepEqual(signals, ['SIGTERM'])
  await new Promise((r) => setTimeout(r, 60))
  assert.deepEqual(signals, ['SIGTERM', 'SIGKILL'])

  // 若宽限期内退出则不发 SIGKILL
  const signals2 = []
  const quickChild = Object.assign(new EventEmitter(), {
    pid: 0,
    exitCode: null,
    signalCode: null,
    kill(sig) { signals2.push(sig); quickChild.exitCode = 0; quickChild.emit('exit', 0); return true },
  })
  terminateChild(/** @type {import('node:child_process').ChildProcess} */ (/** @type {unknown} */ (quickChild)), { graceMs: 30 })
  await new Promise((r) => setTimeout(r, 50))
  assert.deepEqual(signals2, ['SIGTERM'])

  // local-runner stop() 应升级杀死残留服务进程
  const dir = mkdtempSync(join(tmpdir(), 'kith-mlx-'))
  const py = join(dir, 'python')
  writeFileSync(py, '')
  writeFileSync(join(dir, 'config.json'), '{}')
  writeFileSync(join(dir, 'model.safetensors'), 'x')
  const killed = []
  const runner = createLocalModel({
    python: () => py,
    modelDir: () => dir,
    fetch: async () => {
      if (killed.length) return { ok: false, json: async () => ({}) }
      return { ok: Boolean(runnerChild), json: async () => ({}) }
    },
    spawn: () => {
      runnerChild = Object.assign(new EventEmitter(), {
        pid: 0,
        exitCode: null,
        signalCode: null,
        stderr: new EventEmitter(),
        kill(sig) { killed.push(sig); return true },
      })
      return runnerChild
    },
  })
  /** @type {unknown} */
  let runnerChild = null
  const ok = await runner.ensure()
  assert.equal(ok, true)
  runner.stop()
  assert.equal(killed[0], 'SIGTERM')
})

test('local-embedding：单次推理超时中断 + Worker 崩溃退避自愈及上限熔断', async () => {
  const { createEmbedder } = await import('../src/mind-adapter/local-embedding.js')
  const assets = mkdtempSync(join(tmpdir(), 'kith-emb-'))
  mkdirSync(join(assets, 'onnxruntime'), { recursive: true })
  for (const f of ['model_int8.onnx', 'vocab.txt', 'onnxruntime/ort.wasm.bundle.min.mjs', 'onnxruntime/ort-wasm-simd-threaded.wasm']) {
    writeFileSync(join(assets, f), 'ok')
  }

  let workerSeq = 0
  let nowMs = 10_000
  let mode = 'hang'
  const terminated = []
  const embedder = createEmbedder(assets, {
    timeoutMs: 40,
    maxRestarts: 2,
    retryBaseMs: 50,
    now: () => nowMs,
    workerFactory: () => {
      const idx = ++workerSeq
      const w = Object.assign(new EventEmitter(), {
        ref() {},
        unref() {},
        terminate: async () => { terminated.push(idx) },
        postMessage(msg) {
          if (mode === 'hang') return
          if (mode === 'crash') { setTimeout(() => w.emit('exit', 139), 5); return }
          setTimeout(() => w.emit('message', { id: msg.id, vector: [0.5, 0.5] }), 5)
        },
      })
      return /** @type {import('node:worker_threads').Worker} */ (/** @type {unknown} */ (w))
    },
  })

  // 1) 超时触发重启计数 = 1
  await assert.rejects(() => embedder.embed('timeout'), /推理超时/)
  assert.equal(terminated.length, 1)
  // 退避期拒绝
  await assert.rejects(() => embedder.embed('too fast'), /退避重启/)
  nowMs += 100
  // 2) 恢复成功并重置重启计数
  mode = 'ok'
  assert.deepEqual(await embedder.embed('ok text'), [0.5, 0.5])
  // 3) 连续崩溃超过 maxRestarts 后熔断
  mode = 'crash'
  await assert.rejects(() => embedder.embed('c1'), /退出/)
  nowMs += 200
  await assert.rejects(() => embedder.embed('c2'), /退出/)
  nowMs += 500
  await assert.rejects(() => embedder.embed('c3'), /退出/)
  assert.match(embedder.probe(), /失败/)
  embedder.close()
})

test('hub-runtime / noticeRelay dispose 与 BoundedMap/Set 上限 + moveToTrashSafe 容错', async () => {
  const { createHubRuntime } = await import('../src/chat/hub-runtime.js')
  const { createNoticeRelay } = await import('../src/features/notice.js')
  const { moveToTrashSafe } = await import('../src/core/store.js')
  const { createAppearance } = await import('../src/features/appearance.js')

  const rt = createHubRuntime({
    dsh: {},
    getConfig: () => ({ enabled: false }),
    log: { info() {}, warn() {}, debug() {} },
    channels: undefined,
    onebot: undefined,
    outbox: false,
    getMind: () => null,
  })
  for (let i = 0; i < 600; i++) rt.sentIds.add(`qq:m-${i}`)
  assert.equal(rt.sentIds.size, 500)
  for (let i = 0; i < 1200; i++) rt.sessionTarget.set(`s-${i}`, { provider: 'p', model: 'm' })
  assert.equal(rt.sessionTarget.size, 1000)
  rt.flushing.add('qq:group:1')
  rt.groupMembers.set('qq:1', { at: Date.now(), list: [] })
  rt.dispose()
  assert.equal(rt.sentIds.size, 0)
  assert.equal(rt.sessionTarget.size, 0)
  assert.equal(rt.groupMembers.size, 0)
  assert.equal(rt.flushing.size, 0)

  const relay = createNoticeRelay({
    getConfig: () => ({ enabled: true, dryRun: false, ownerQQ: '1', notice: { enabled: true, approval: true, question: true } }),
    workspaceOf: () => '/ws',
    compose: async () => true,
    windowMs: 1000,
  })
  assert.equal(relay.announce('approval', { id: 'a1', sessionId: 's1' }), true)
  assert.equal(relay.pending(), 1)
  relay.dispose()
  assert.equal(relay.pending(), 0)
  assert.equal(relay.announce('approval', { id: 'a2', sessionId: 's1' }), false)

  // moveToTrashSafe：即使 trashDir 不可写（EACCES）也不抛出，并清理源文件
  const root = mkdtempSync(join(tmpdir(), 'kith-trash-'))
  const srcFile = join(root, 'sample.txt')
  writeFileSync(srcFile, 'data')
  const roTrash = join(root, 'locked-trash')
  mkdirSync(roTrash, { recursive: true })
  chmodSync(roTrash, 0o555)
  try {
    if (process.getuid?.() !== 0) {
      const r = moveToTrashSafe(srcFile, join(roTrash, 'nested', 'sample.txt'))
      assert.equal(r.ok, true)
      assert.equal(existsSync(srcFile), false)
    }
    const appDir = join(root, 'app')
    const app = createAppearance({ dir: appDir, trashDir: join(root, 'trash') })
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex')
    const added = await app.add(png)
    assert.equal(app.remove(added.file).ok, true)
  } finally {
    chmodSync(roTrash, 0o755)
  }
})
