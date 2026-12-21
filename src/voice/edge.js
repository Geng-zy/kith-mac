// edge-tts：私有 Python 环境（uv + 固定版本）与调用。
// 从 voice/tts.js 抽出来：那边是「六后端 + 兜底 + 后处理」的编排，这边是 edge 这一个后端的环境与调用，
// 两者寿命不同（环境一次装好、调用天天用），混在一个文件里时改环境要读整份合成器。
//
// 完全解耦 ~/Kith/rvc/：优先检测并复用已有 Applio/.venv 或轻量 ~/Kith/pyenv，统一下载缓存至 ~/Kith/cache/uv。

import { existsSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

// edge-tts 的轻量独立 Python 环境，「安装语音组件」且未在 Applio/.venv 找到 edge_tts 时创建
export const PYENV_DIR = process.env.KITH_PYENV || join(homedir(), 'Kith', 'pyenv')
const activePyenvDir = () => process.env.KITH_PYENV || PYENV_DIR
const defaultRvcRoot = () => process.env.KITH_RVC_ROOT || join(homedir(), 'Kith', 'rvc')

/**
 * 检查某个 Python 虚拟环境目录中是否已安装 `edge_tts` 包。
 * @param {string} envDir
 */
export function hasEdgeTtsIn(envDir) {
  const exe = join(envDir, 'bin', 'python')
  if (!existsSync(exe)) return false
  try {
    return readdirSync(join(envDir, 'lib')).some((v) => v.startsWith('python') && existsSync(join(envDir, 'lib', v, 'site-packages', 'edge_tts')))
  } catch {
    return false
  }
}

/**
 * 按顺序探测可用的 edge-tts Python：轻量 `~/Kith/pyenv` 优先，其次已有 `Applio/.venv`。
 * @param {{ pyenvDir?: string, rvcRoot?: string }} [opts]
 * @returns {{ python: string, source: 'pyenv' | 'applio' } | null}
 */
export function resolveEdgePython({ pyenvDir = activePyenvDir(), rvcRoot = defaultRvcRoot() } = {}) {
  if (hasEdgeTtsIn(pyenvDir)) return { python: join(pyenvDir, 'bin', 'python'), source: 'pyenv' }
  const applioVenv = rvcRoot ? join(rvcRoot, 'Applio', '.venv') : ''
  if (applioVenv && hasEdgeTtsIn(applioVenv)) return { python: join(applioVenv, 'bin', 'python'), source: 'applio' }
  return null
}

/** @param {{ pyenvDir?: string, rvcRoot?: string }} [opts] */
export function edgeInstalled(opts = {}) {
  return resolveEdgePython(opts) !== null
}

let edgeInstalling = false

/** 返回 edge-tts 进程内安装状态（供运行环境盘点与卸载守卫读取）。 */
export function edgeInstallStatus() {
  return { installing: edgeInstalling }
}

/**
 * 「安装语音组件」：若现有 Applio/.venv 已含 edge-tts 则直接复用；否则在轻量 ~/Kith/pyenv 安装固定版本 edge-tts。
 * @typedef {{ code: number | null, out: string, err: string }} EdgeRunResult
 * @typedef {(cmd: string, args: string[], opts?: { timeoutMs?: number, env?: Record<string, string | undefined> }) => Promise<EdgeRunResult>} EdgeRunner
 * @param {{ info?: (msg: string) => void, warn?: (...a: unknown[]) => void, debug?: (...a: unknown[]) => void }} [log]
 * @param {{ root?: string, pyenvDir?: string, run?: EdgeRunner, uvImpl?: (o?: Record<string, unknown>) => Promise<string>, cn?: boolean }} [o]
 */
export async function installEdge(log, { root = '', pyenvDir = activePyenvDir(), run, uvImpl, cn: cnOpt } = {}) {
  if (!run) throw new Error('installEdge 缺少 run')
  if (edgeInstalling) return { ok: false, message: '语音组件正在安装中，请稍候' }
  const exec = run
  const rvcRoot = root || defaultRvcRoot()
  const existing = resolveEdgePython({ pyenvDir, rvcRoot })
  if (existing) {
    return {
      ok: true,
      message: existing.source === 'applio' ? '已复用翻唱环境中的 edge-tts，无需重复安装' : '语音组件已就绪',
    }
  }
  edgeInstalling = true
  try {
    const { EDGE_TTS_PACKAGE, PY_VERSION } = await import('../core/runtime-manifest.js')
    const { sharedUv, sharedUvCacheDir, shouldUseCnMirror, uvBaseEnv, CN_PYPI } = await import('../core/python.js')
    let uv
    try {
      uv = await (uvImpl || sharedUv)({ note: (/** @type {string} */ s) => log?.info?.(s.trim()), log })
    } catch (error) {
      return { ok: false, message: '准备安装工具 uv 失败：' + (error instanceof Error ? error.message : String(error)) }
    }
    const cn = typeof cnOpt === 'boolean' ? cnOpt : await shouldUseCnMirror('auto')
    const cache = sharedUvCacheDir()
    const env = uvBaseEnv({ cache, cn })
    const targetPy = join(pyenvDir, 'bin', 'python')
    if (!existsSync(targetPy)) {
      log?.info?.(`用 uv 准备 Python ${PY_VERSION}`)
      const r = await exec(uv, ['venv', '-q', pyenvDir, '--python', PY_VERSION], { timeoutMs: 600000, env })
      if (r.code !== 0) return { ok: false, message: '准备 Python 失败：' + r.err.slice(-300) }
    }
    log?.info?.(`正在安装 ${EDGE_TTS_PACKAGE} …`)
    const pip = (/** @type {boolean} */ mirror) => exec(uv, ['pip', 'install', '-q', '--python', targetPy, EDGE_TTS_PACKAGE, ...(mirror ? ['--default-index', CN_PYPI] : [])], { timeoutMs: 300000, env })
    let r = await pip(cn)
    if (r.code !== 0 && !cn) r = await pip(true) // 官方源不行再试一次国内镜像
    if (r.code !== 0) return { ok: false, message: '安装 edge-tts 失败：' + r.err.slice(-300) }
    // 清理历史孤立缓存目录（旧版放 ~/Kith/rvc/uv-cache-voice）
    if (rvcRoot) try { rmSync(join(rvcRoot, 'uv-cache-voice'), { recursive: true, force: true }) } catch {}
    return { ok: true, message: '语音组件装好了' }
  } finally {
    edgeInstalling = false
  }
}

/**
 * @param {string} text
 * @param {string} voice
 * @param {string | undefined} rate
 * @param {string | undefined} pitch
 * @param {{ run: EdgeRunner, outDir: () => string, pyenvDir?: string, rvcRoot?: string }} opts
 */
export async function edgeSynth(text, voice, rate, pitch, { run, outDir, pyenvDir, rvcRoot }) {
  const file = join(outDir(), `${randomUUID()}.mp3`)
  // 文字走 stdin 的临时文件，避免命令行里的引号 / 编码问题
  const txt = join(outDir(), `${randomUUID()}.txt`)
  writeFileSync(txt, text, 'utf8')
  const args = ['-I', '-m', 'edge_tts', '--voice', voice, '--file', txt, '--write-media', file]
  if (rate && rate !== '+0%') args.push(`--rate=${rate}`)
  if (pitch && pitch !== '+0Hz') args.push(`--pitch=${pitch}`)
  const py = resolveEdgePython({ pyenvDir, rvcRoot })?.python || join(pyenvDir || activePyenvDir(), 'bin', 'python')
  let r
  try {
    r = await run(py, args, { timeoutMs: 60000 })
  } finally {
    try { unlinkSync(txt) } catch {}
  }
  if (r.code !== 0 || !existsSync(file) || statSync(file).size < 500) {
    throw new Error('edge-tts 失败：' + (r.err || r.out).slice(-200))
  }
  return file
}

