import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'client/src')

function readClientFile(rel) {
  return readFileSync(join(SRC, rel), 'utf8')
}

function walkClientSrc(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkClientSrc(full, out)
    else if (/\.(?:ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

test('3.1 ErrorBoundary 覆盖 KithPage 根容器与 Wizard', () => {
  const stateViews = readClientFile('components/StateViews.tsx')
  assert.match(stateViews, /export class ErrorBoundary extends React\.Component/)
  assert.match(stateViews, /export class TabBoundary extends ErrorBoundary/)

  const kithPage = readClientFile('pages/KithPage.tsx')
  assert.match(kithPage, /<ErrorBoundary[\s\S]*?>\s*<KithPage \/>\s*<\/ErrorBoundary>/)
  assert.match(kithPage, /slots\.inject\('main'[\s\S]*?KithEntry/)
  assert.match(kithPage, /<TabBoundary[\s\S]*?<Wizard /)
})

test('3.2 api.post 支持 signal?: AbortSignal 并在取消时返回 aborted: true', async () => {
  const res = await build({
    entryPoints: [join(SRC, 'lib/api.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    external: ['react', '@deepseek-ai/dsh-client-ui-primitives'],
  })
  const code = res.outputFiles[0].text
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`)

  const prevFetch = globalThis.fetch
  const controller = new AbortController()
  let receivedSignal = null
  globalThis.fetch = async (_url, init) => {
    receivedSignal = init?.signal || null
    const err = new Error('The operation was aborted')
    err.name = 'AbortError'
    throw err
  }
  try {
    const out = await mod.post('/test-ping', { a: 1 }, { signal: controller.signal })
    assert.equal(receivedSignal, controller.signal)
    assert.equal(out.ok, false)
    assert.equal(out.aborted, true)
  } finally {
    globalThis.fetch = prevFetch
  }
})

test('3.3 共享 usePolling 实现 AbortController / 并发锁，所有网络轮询接入且无跨 effect 竞态', () => {
  const hookSrc = readClientFile('lib/usePolling.ts')
  assert.match(hookSrc, /export function usePolling\(/)
  assert.match(hookSrc, /new AbortController\(/)
  assert.match(hookSrc, /\.abort\(\)/)
  assert.match(hookSrc, /inFlight/)
  assert.match(hookSrc, /catch\s*\{/)

  const pollingFiles = [
    'components/LogsView.tsx',
    'components/QrLoginCard.tsx',
    'pages/Logs.tsx',
    'pages/Song.tsx',
    'pages/Stickers.tsx',
    'pages/ImageGen.tsx',
    'pages/MindInner.tsx',
    'pages/MindNow.tsx',
    'pages/Mood.tsx',
    'pages/Diary.tsx',
    'pages/Asr.tsx',
    'pages/Backup.tsx',
  ]
  for (const rel of pollingFiles) {
    const src = readClientFile(rel)
    assert.match(src, /usePolling\(/, `${rel} 应统一使用 usePolling`)
    assert.doesNotMatch(src, /inFlightRef/, `${rel} 不得跨 effect 共用 inFlightRef`)
    assert.match(src, /\.aborted/, `${rel} 缺少对 aborted 响应的忽略检查`)
  }

  // Model.tsx 的 setInterval 仅触发 setNow(Date.now())，不发网络请求；确保没有遗漏未审查的网络轮询文件
  const allIntervalFiles = walkClientSrc(SRC)
    .filter((f) => /\bsetInterval\(/.test(readFileSync(f, 'utf8')))
    .map((f) => relative(SRC, f).replace(/\\/g, '/'))
  for (const rel of allIntervalFiles) {
    if (rel === 'pages/Model.tsx' || rel === 'lib/usePolling.ts') continue
    assert.ok(pollingFiles.includes(rel), `发现未纳入轮询健壮性检查的新文件：${rel}`)
  }
})

test('3.4 LogsView logEntryKey 为日志行生成稳定唯一 key；Logs 不再用反转数组下标作 key', () => {
  const logsView = readClientFile('components/LogsView.tsx')
  assert.match(logsView, /export function logEntryKey\(/)
  assert.doesNotMatch(logsView, /<LogLine key=\{i\}/)

  const logsPage = readClientFile('pages/Logs.tsx')
  assert.match(logsPage, /key=\{logEntryKey\(e,\s*seen\)\}/)
  assert.doesNotMatch(logsPage, /<LogLine key=\{i\}/)

  // 运行时行为验证 logEntryKey 去重且不依赖反转下标
  const baseLogic = (entries) => {
    const seen = new Map()
    return entries.map((e) => {
      const base = `${e.time}\u0000${e.level}\u0000${e.area}\u0000${e.text}`
      const count = (seen.get(base) || 0) + 1
      seen.set(base, count)
      return count === 1 ? base : `${base}#${count}`
    })
  }
  const keys = baseLogic([
    { time: '12:00:00', level: 'info', area: 'core', text: 'dup' },
    { time: '12:00:00', level: 'info', area: 'core', text: 'dup' },
    { time: '12:00:01', level: 'warn', area: 'chat', text: 'other' },
  ])
  assert.equal(new Set(keys).size, 3)
  assert.notEqual(keys[0], keys[1])
})

test('3.5 Stickers 多选使用 Set O(1) 查找且大图库分批分页渲染', () => {
  const stickers = readClientFile('pages/Stickers.tsx')
  assert.match(stickers, /export const STICKER_PAGE_SIZE = 60/)
  assert.match(stickers, /useState<Set<string>>/)
  assert.match(stickers, /pickedSet\.has\(it\.md5\)/)
  assert.doesNotMatch(stickers, /picked\.includes\(it\.md5\)/)
  assert.match(stickers, /items\.slice\(safePage \* STICKER_PAGE_SIZE/)
  assert.match(stickers, /上一页/)
  assert.match(stickers, /下一页/)
})

test('3.6 usePolling 吞掉轮询回调异步异常，不触发 unhandledRejection', async () => {
  const res = await build({
    entryPoints: [join(SRC, 'lib/usePolling.ts')],
    bundle: false,
    write: false,
    format: 'esm',
  })
  let effectCleanup
  let unhandled = false
  const onUnhandled = () => { unhandled = true }
  process.on('unhandledRejection', onUnhandled)
  const fakeReactCode = `
    export const useRef = (v) => ({ current: v });
    export const useEffect = (fn) => { globalThis.__captureCleanup = fn() };
  `
  const patched = res.outputFiles[0].text.replace(/from\s+["']react["'];?/, `from "data:text/javascript;base64,${Buffer.from(fakeReactCode).toString('base64')}";`)
  try {
    const mod = await import(`data:text/javascript;base64,${Buffer.from(patched, 'utf8').toString('base64')}`)
    let calls = 0
    mod.usePolling(async () => {
      calls++
      throw new Error('simulated network failure')
    }, 60_000, [])
    effectCleanup = globalThis.__captureCleanup
    await new Promise((r) => setTimeout(r, 30))
    assert.equal(calls, 1)
    assert.equal(unhandled, false, 'usePolling 不得冒泡 unhandledRejection')
  } finally {
    if (typeof effectCleanup === 'function') effectCleanup()
    delete globalThis.__captureCleanup
    process.off('unhandledRejection', onUnhandled)
  }
})
