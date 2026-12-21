// 插件里所有用 Python 的功能（心智核心的本地小模型、本地生图、翻唱、语音组件……）共用同一份 Python 和同一个 uv，
// 统一放在独立共享底座目录：~/Kith/runtime/python、~/Kith/runtime/bin/uv。每个功能各自建自己的 venv（互不影响）。
// 独立底座不隶属任何单一业务模块（卸载或重装任一功能都不影响共用 Python 与 uv）。
// 全程用 uv 官方做法：UV_PYTHON_INSTALL_DIR / UV_PYTHON_BIN_DIR 都指进来，只用 uv 自己装的 Python，
// 不往 ~/.local/share/uv、~/.local/bin、~/.cache/uv 放任何东西。

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync, readFileSync, rmSync, copyFileSync, chmodSync } from 'node:fs'
import { join, basename, dirname, resolve as resolvePath, sep } from 'node:path'
import { homedir } from 'node:os'
import { createHash } from 'node:crypto'
import { readZip } from './zip.js'
import { CN_PYPI, CN_PYTHON, PY_VERSION, UV_VERSION, UV_WHEELS, sharedRuntimeRoot } from './runtime-manifest.js'
import { ensureRuntimeMigrated } from './runtime-migrate.js'

export { CN_PYPI, CN_PYTHON, PY_VERSION, UV_VERSION }

/** 共用 Python 和 uv 所在的独立底座目录（默认 ~/Kith/runtime）。测试可以用 KITH_PYTHON_ROOT 改。 */
export const sharedRoot = () => process.env.KITH_PYTHON_ROOT || sharedRuntimeRoot()
export const sharedPythonDir = () => join(sharedRoot(), 'python')
export const sharedUvDir = () => join(sharedRoot(), 'bin')
/** 共用缓存根目录（uv wheel 缓存 + Hugging Face 模型缓存），默认 ~/Kith/cache。 */
export const sharedCacheRoot = () => process.env.KITH_CACHE_ROOT || (process.env.KITH_PYTHON_ROOT ? join(process.env.KITH_PYTHON_ROOT, 'cache') : join(homedir(), 'Kith', 'cache'))
export const sharedUvCacheDir = () => process.env.KITH_UV_CACHE_DIR || join(sharedCacheRoot(), 'uv')
export const sharedHfHome = () => process.env.KITH_HF_HOME || join(sharedCacheRoot(), 'hf')

/**
 * 先发 SIGTERM 优雅停止子进程（或进程组），超过宽限期仍未退出再发 SIGKILL，杜绝孤儿占端口。
 * @param {import('node:child_process').ChildProcess | null | undefined} child
 * @param {{ graceMs?: number, group?: boolean }} [opts]
 */
export function terminateChild(child, { graceMs = 3000, group = false } = {}) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  let done = false
  /** @type {ReturnType<typeof setTimeout> | null} */
  let killTimer = null
  const clear = () => {
    if (done) return
    done = true
    if (killTimer) { clearTimeout(killTimer); killTimer = null }
  }
  child.once('exit', clear)
  child.once('close', clear)
  /** @param {'SIGTERM' | 'SIGKILL'} sig */
  const send = (sig) => {
    if (done) return
    if (group && child.pid) {
      try { process.kill(-child.pid, sig); return } catch {}
    }
    try { child.kill(sig) } catch {}
  }
  send('SIGTERM')
  if (graceMs > 0) {
    killTimer = setTimeout(() => { killTimer = null; send('SIGKILL') }, graceMs)
    killTimer.unref?.()
  }
}

/** 跑一个命令（给本文件里装 uv 用）。 @param {string} cmd @param {string[]} args @param {{ env?: Record<string, string | undefined>, log?: { debug?: (...a: unknown[]) => void }, timeoutMs?: number }} [opts] @returns {Promise<string>} */
function run(cmd, args, { env, log, timeoutMs = 30 * 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: { ...process.env, ...env } })
    let tail = ''
    /** @param {unknown} buf */
    const feed = (buf) => { tail = (tail + String(buf)).slice(-4000) }
    child.stdout.on('data', feed)
    child.stderr.on('data', feed)
    let timedOut = false
    const timer = setTimeout(() => { timedOut = true; terminateChild(child) }, timeoutMs)
    timer.unref?.()
    child.on('error', (e) => { clearTimeout(timer); reject(e) })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (timedOut) { reject(new Error(`${basename(cmd)} 超时（${Math.round(timeoutMs / 1000)}s）`)); return }
      if (code === 0) resolve(tail)
      else {
        log?.debug?.(`${basename(cmd)} 失败（code ${code}）：${tail.slice(-800)}`)
        reject(new Error(`${basename(cmd)} 退出码 ${code}：${tail.trim().split(/\r?\n/).slice(-2).join(' ').slice(0, 300)}`))
      }
    })
  })
}

/**
 * 每个功能跑 uv 时都带上的环境变量：Python 装在共用目录、连快捷方式也不往 ~/.local/bin 放、只用 uv 自己装的 Python。
 * @param {{ cache?: string, cn?: boolean, downloads?: 'automatic'|'manual'|'never' }} [o]
 */
export function uvBaseEnv({ cache = sharedUvCacheDir(), cn = false, downloads } = {}) {
  return {
    UV_CACHE_DIR: cache,
    UV_HTTP_TIMEOUT: '300',
    UV_HTTP_RETRIES: '6',
    UV_PYTHON_INSTALL_DIR: sharedPythonDir(),
    UV_PYTHON_BIN_DIR: join(sharedPythonDir(), 'bin'),
    UV_PYTHON_PREFERENCE: 'only-managed', // 不拿 Homebrew / 系统的 Python（那些一升级环境就坏）
    ...(downloads ? { UV_PYTHON_DOWNLOADS: downloads } : {}),
    ...(cn ? { UV_PYTHON_INSTALL_MIRROR: CN_PYTHON } : {}),
  }
}

/** 共用的 uv：没有就下载固定版本放进共用目录（带校验；自动经 ensurePinnedUv 触发一次性底座迁移）。 @param {{ note?: (s: string) => void, log?: { debug?: (...a: unknown[]) => void, info?: (msg: string) => void, warn?: (...a: unknown[]) => void }, download?: (url: string, dest: string) => Promise<void> }} [o] */
export function sharedUv(o = {}) {
  return ensurePinnedUv(sharedUvDir(), o)
}

/** 自动模式下判断要不要用国内镜像：官方源 4 秒内连不上或者很慢就用。 @param {string} mode @param {typeof fetch} [fetchImpl] */
export async function shouldUseCnMirror(mode, fetchImpl = fetch) {
  if (mode === 'cn' || mode === 'tuna') return true
  if (mode === 'off') return false
  /** @param {string} url */
  const probe = async (url) => {
    const t = Date.now()
    try {
      const r = await fetchImpl(url, { method: 'HEAD', signal: AbortSignal.timeout(4000) })
      return r.status < 500 ? Date.now() - t : Infinity
    } catch { 
      return Infinity
     }
  }
  const times = await Promise.all([probe('https://pypi.org/simple/pip/'), probe('https://huggingface.co/'), probe('https://github.com/')])
  return times.some((t) => t > 2500)
}

// uv 的下载源：来自 runtime-manifest.js 固定的 uv 0.13.7 官方 wheel（先走国内镜像，再退回官方源）。
/** 这台 Mac 能用的 uv 下载源（按顺序试）；没有对应的安装包时返回空数组。 @param {string} [arch] */
export function uvSources(arch = process.arch) {
  const hit = arch === 'arm64' || arch === 'x64' ? UV_WHEELS[arch] : null
  if (!hit) return []
  const { wheel, sha256 } = hit
  return [{ url: `https://mirrors.aliyun.com/pypi/${wheel}`, sha256 }, { url: `https://files.pythonhosted.org/${wheel}`, sha256 }]
}
export const UV_SOURCES = uvSources()

/** 电脑上已经装好的 uv：PATH、Homebrew、官方安装脚本的位置（从程序坞打开的 DSH，PATH 里通常没有 Homebrew）。找不到返回 ''。 @param {{ log?: { debug?: (...a: unknown[]) => void } }} [opts] */
export async function findSystemUv({ log } = {}) {
  const cands = ['uv', '/opt/homebrew/bin/uv', '/usr/local/bin/uv', join(homedir(), '.local', 'bin', 'uv'), join(homedir(), '.cargo', 'bin', 'uv')]
  for (const c of cands) {
    if (c !== 'uv' && !existsSync(c)) continue
    try {
      await run(c, ['--version'], { log, timeoutMs: 15_000 })
      return c
    } catch {}
  }
  return ''
}

/**
 * 准备 uv（装 Python 和各种包的工具），所有功能共用：
 * binDir/uv 已经有了就用它；没有就下载固定版本（uvSources，带校验）放进去，这样每台 Mac 装出来的都一样；
 * 下载不成才退回电脑上已经装好的 uv。都没有就抛错。
 * @param {string} binDir 放 uv 的文件夹（一般是 sharedUvDir()）
 * @param {object} [o]
 * @param {(s: string) => void} [o.note] 进度说明
 * @param {{ debug?: (...a: unknown[]) => void }} [o.log] 日志
 * @param {(url: string, dest: string) => Promise<void>} [o.download] 下载一个文件（默认用系统自带的 curl）
 */
export async function ensurePinnedUv(binDir, { note = () => {}, log, download } = {}) {
  if (process.env.KITH_UV) return process.env.KITH_UV
  if (resolvePath(binDir) === resolvePath(sharedUvDir())) {
    ensureRuntimeMigrated({ log })
  }
  const local = join(binDir, 'uv')
  if (existsSync(local)) return local
  const work = join(dirname(binDir), 'downloads-uv')
  const zip = join(work, 'uv.zip')
  const tmp = join(work, 'uv')
  const get = download || (async (/** @type {string} */ url, /** @type {string} */ dest) => {
    mkdirSync(dirname(dest), { recursive: true })
    rmSync(dest, { force: true })
    await run('curl', ['-fL', '--retry', '3', '--max-time', '300', '-o', dest, url], { log, timeoutMs: 360_000 })
  })
  /** @type {unknown} */
  let lastError = null
  const sources = uvSources()
  if (sources.length) note('  下载 uv（固定版本）')
  try {
    for (const src of sources) {
      try {
        await get(src.url, zip)
        if (!existsSync(zip) || !statSync(zip).size) throw new Error('没下载下来')
        if (createHash('sha256').update(readFileSync(zip)).digest('hex') !== src.sha256) throw new Error('下载的文件校验对不上')
        rmSync(tmp, { recursive: true, force: true })
        extractZip(readFileSync(zip), tmp)
        const exe = findFile(tmp, 'uv')
        if (!exe) throw new Error('里面没找到 uv')
        mkdirSync(binDir, { recursive: true })
        copyFileSync(exe, local)
        chmodSync(local, 0o755)
        return local
      } catch (error) {
        lastError = error
        const msg = error instanceof Error ? error.message : String(error)
        note(`  从 ${new URL(src.url).host} 下 uv 没成功（${msg.slice(0, 80)}），换一个源`)
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
  const sys = await findSystemUv({ log })
  if (sys) { note(`  改用电脑上已经装好的 uv：${sys}`); return sys }
  if (!sources.length) throw new Error(`没有适合这台电脑（${process.platform}-${process.arch}）的 uv 安装包，请先自己装好 uv（https://docs.astral.sh/uv/）`)
  throw new Error('uv 下载失败：' + (lastError instanceof Error ? lastError.message : String(lastError || '')))
}
/**
 * 把 zip 解到目录里（不靠外部工具）。拒绝跳出目标目录的路径；
 * bin/ 里的文件和没有扩展名的程序（uv、ffmpeg 等）加上可执行权限。
 * @param {Buffer} buf
 * @param {string} dir
 */
export function extractZip(buf, dir) {
  const root = resolvePath(dir)
  mkdirSync(root, { recursive: true })
  for (const f of readZip(buf)) {
    const dest = resolvePath(root, f.name.replace(/\\/g, '/'))
    if (dest !== root && !dest.startsWith(root + sep)) throw new Error(`压缩包里有越界路径：${f.name}`)
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, f.data)
    if ((/(^|\/)(bin|scripts)\//i.test(f.name) || !/\.[a-z0-9]{1,5}$/i.test(basename(f.name)))) {
      try { chmodSync(dest, 0o755) } catch {}
    }
  }
}

/** 在目录里（含子目录）找一个文件名。 @param {string} dir @param {string} name */
export function findFile(dir, name) {
  const stack = [dir]
  while (stack.length) {
    const d = stack.pop()
    if (!d) continue
    let names
    try { names = readdirSync(d, { withFileTypes: true }) } catch { continue }
    for (const e of names) {
      const full = join(d, e.name)
      if (e.isDirectory()) stack.push(full)
      else if (e.name.toLowerCase() === name) return full
    }
  }
  return ''
}

