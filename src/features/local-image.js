// @ts-check
// Kith 管理的 MLX 生图：多模型预设、多下载源（auto / hf-mirror / ModelScope / HF）、truststore SSL 修复、LoRA 与参考图能力降级。
// 旧 Qwen Studio 留下的模型和 Python 可分别复用。

import { spawn } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, statSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, release, tmpdir, totalmem } from 'node:os'
import { join } from 'node:path'
import { randomInt } from 'node:crypto'
// 注：mflux==0.22.0 强制要求 huggingface-hub<2.0,>=1.1.6，而心智小模型 local-requirements.txt 锁定 huggingface-hub==2.4.0，
// 两者存在真实 PyPI 版本冲突故保持 venv 隔离，但共用 ~/Kith/cache/uv 与 ~/Kith/cache/hf 消除重复缓存。
import { CN_PYPI, PY_VERSION, sharedHfHome, sharedUv, sharedUvCacheDir, shouldUseCnMirror, terminateChild, uvBaseEnv } from '../core/python.js'
import { mimeOf } from '../core/image-info.js'
import {
  LEGACY_QWEN_PRESET_ID,
  TRUSTSTORE_STRICT_PREAMBLE,
  buildDownloadPlan,
  buildMfluxGenerateArgs,
  formatLocalImageError,
  getPresetById,
  presetTotalBytes,
  publicBaseModelList,
  publicPresetList,
  resolveLocalModel,
  safeModelSlug,
  splitLoraPathEntries,
  validateLoraPaths,
} from './local-image-presets.js'

const MFLUX = '0.22.0'
const PILLOW = '12.3.0'
const MLX = '0.32.4'
const TRUSTSTORE = '0.10.5'
const COMPLETE_MARKER = '.kith-model.json'
const MAX_OUTPUT_BYTES = 256 * 1024
const MFLUX_BIN_MARKS = [
  'mflux-generate-z-image-turbo',
  'mflux-generate-qwen-2.1-edit',
  'mflux-generate-flux2',
  'mflux-generate',
]

const supportedMac = process.platform === 'darwin' && process.arch === 'arm64' && Number(release().split('.')[0]) >= 25
const supportMessage = '内置本地生图需要 Apple 芯片和 macOS 26 或更新版本。'
const needsInstall = '请先在「生图 → 本地部署」安装或修复环境。'

/**
 * 以 `spawn` 数组参数执行子进程（禁止 shell 拼接），保留系统代理环境变量并限制输出缓冲。
 * @param {string} command
 * @param {string[]} args
 * @param {{ env?: Record<string, string | undefined>, signal?: AbortSignal, timeout?: number }} [opts]
 * @returns {Promise<string>}
 */
function run(command, args, { env, signal, timeout = 20 * 60_000 } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return }
    /** @type {Record<string, string>} */
    const mergedEnv = {}
    for (const [k, v] of Object.entries({ ...process.env, ...env })) {
      if (v !== undefined) mergedEnv[k] = v
    }
    const child = spawn(command, args, { env: mergedEnv, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    /** @param {string} cur @param {unknown} chunk */
    const append = (cur, chunk) => {
      const next = cur + String(chunk)
      return next.length > MAX_OUTPUT_BYTES ? next.slice(-MAX_OUTPUT_BYTES) : next
    }
    child.stdout?.on('data', (d) => { stdout = append(stdout, d) })
    child.stderr?.on('data', (d) => { stderr = append(stderr, d) })

    let settled = false
    let timedOut = false
    const onAbort = () => {
      terminateChild(child)
      if (!settled) {
        settled = true
        clearTimeout(timer)
        reject(signal?.reason || new Error('已取消'))
      }
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => {
      timedOut = true
      terminateChild(child)
    }, timeout)
    timer.unref?.()

    const cleanup = () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
    child.on('error', (err) => {
      if (settled) return
      settled = true
      cleanup()
      reject(err)
    })
    child.on('close', (code, sig) => {
      if (settled) return
      settled = true
      cleanup()
      if (signal?.aborted) { reject(signal.reason); return }
      if (timedOut) { reject(new Error(`执行超时（${Math.round(timeout / 1000)}s）`)); return }
      if (code === 0) { resolve(stdout); return }
      const detail = stderr.trim().split(/\r?\n/).slice(-4).join(' ').slice(-400)
        || stdout.trim().split(/\r?\n/).slice(-2).join(' ').slice(-400)
        || String(code ?? sig ?? '进程失败')
      reject(new Error(detail))
    })
  })
}

/**
 * 检查某个内置预设目录的下载完整度与剩余字节（单次 stat；非精确校验预设结合 COMPLETE_MARKER 或字节容差防截断误判）。
 * @param {string} dir
 * @param {import('./local-image-presets.js').LocalImagePreset} preset
 * @param {typeof statSync} statFn
 */
function inspectPresetDir(dir, preset, statFn) {
  const entries = Object.entries(preset.files)
  const totalBytes = presetTotalBytes(preset)
  let presentBytes = 0
  /** @type {string[]} */
  const missingFiles = []

  if (preset.exactSizeMatch) {
    for (const [file, size] of entries) {
      const st = statFn(join(dir, file), { throwIfNoEntry: false })
      if (st?.isFile() && st.size === size) presentBytes += size
      else missingFiles.push(file)
    }
    const complete = presentBytes === totalBytes
    return { complete, presentBytes, totalBytes, remainingBytes: complete ? 0 : Math.max(0, totalBytes - presentBytes), missingFiles }
  }

  const hasMarker = Boolean(statFn(join(dir, COMPLETE_MARKER), { throwIfNoEntry: false })?.isFile())
  const requiredSet = new Set(preset.requiredFiles)
  let requiredReady = 0
  for (const [file, expectedSize] of entries) {
    const st = statFn(join(dir, file), { throwIfNoEntry: false })
    if (!st?.isFile() || st.size <= 0) {
      missingFiles.push(file)
      continue
    }
    const tol = Math.max(4096, Math.round(expectedSize * 0.01))
    const sizeOk = Math.abs(st.size - expectedSize) <= tol
    presentBytes += Math.min(st.size, expectedSize)
    if (sizeOk || hasMarker) {
      if (requiredSet.has(file)) requiredReady++
    } else {
      missingFiles.push(file)
    }
  }
  const complete = requiredReady === requiredSet.size
  return { complete, presentBytes, totalBytes, remainingBytes: complete ? 0 : Math.max(0, totalBytes - presentBytes), missingFiles }
}

/** @param {string} dir @param {typeof statSync} statFn */
function hasNonEmptyDir(dir, statFn) {
  if (!dir) return false
  const st = statFn(dir, { throwIfNoEntry: false })
  if (!st?.isDirectory()) return false
  try {
    return readdirSync(dir).some((name) => !name.startsWith('.'))
  } catch {
    return false
  }
}

/** @param {string} binDir */
function hasMfluxBin(binDir) {
  return MFLUX_BIN_MARKS.some((name) => existsSync(join(binDir, name)))
}

/**
 * @param {{
 *   root?: string,
 *   legacy?: string,
 *   supported?: boolean,
 *   log?: { debug?: (...a: unknown[]) => void, info?: (...a: unknown[]) => void, warn?: (...a: unknown[]) => void },
 *   getConfig?: () => { imageGen?: Record<string, unknown>, song?: { pypiMirror?: string } },
 *   runImpl?: typeof run,
 *   uv?: typeof sharedUv,
 *   mirror?: () => string,
 *   cnCheck?: (mode: string) => Promise<boolean>,
 *   statImpl?: typeof statSync,
 * }} [opts]
 */
export function createLocalImage({
  root = join(homedir(), 'Kith', 'imagegen'),
  legacy = join(homedir(), '.dsh', 'qwen-studio'),
  supported = supportedMac,
  log,
  getConfig,
  runImpl = run,
  uv = sharedUv,
  mirror = () => 'auto',
  cnCheck = shouldUseCnMirror,
  statImpl = statSync,
} = {}) {
  const envDir = join(root, 'env')
  const envBinDir = join(envDir, 'bin')
  const managedPython = join(envBinDir, 'python')
  const legacyBinDir = join(legacy, 'venv', 'bin')
  const legacyPython = join(legacyBinDir, 'python')
  const hfEnv = { HF_HOME: sharedHfHome(), HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_DISABLE_IMPLICIT_TOKEN: '1' }
  const offline = { ...hfEnv, HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1' }
  const lifetime = new AbortController()
  /** @type {{ running: boolean, step: string, message: string, ok: boolean | null }} */
  let job = { running: false, step: '', message: '', ok: null }
  /** @type {Promise<unknown>} */
  let queue = Promise.resolve()
  let pending = 0
  const invalidPython = new Set()

  const readImageGenCfg = () => {
    const cfg = getConfig?.()
    return cfg && typeof cfg === 'object' && cfg.imageGen && typeof cfg.imageGen === 'object' ? cfg.imageGen : {}
  }

  /** @param {import('./local-image-presets.js').LocalImagePreset} preset */
  function presetLocation(preset) {
    const localDir = join(root, 'models', preset.dirName)
    const localInfo = inspectPresetDir(localDir, preset, statImpl)
    if (localInfo.complete) {
      return { model: localDir, reusedModel: false, targetDir: localDir, ...localInfo }
    }
    if (preset.id === LEGACY_QWEN_PRESET_ID) {
      const legacyDir = join(legacy, 'models', preset.dirName)
      const legacyInfo = inspectPresetDir(legacyDir, preset, statImpl)
      if (legacyInfo.complete) {
        return { model: legacyDir, reusedModel: true, targetDir: localDir, ...legacyInfo }
      }
    }
    return { model: '', reusedModel: false, targetDir: localDir, ...localInfo }
  }

  /** @param {string} id */
  function isPresetInstalled(id) {
    const preset = getPresetById(id)
    return preset ? Boolean(presetLocation(preset).model) : false
  }

  function resolveCurrent() {
    const ig = readImageGenCfg()
    const qwenPreset = /** @type {import('./local-image-presets.js').LocalImagePreset} */ (getPresetById(LEGACY_QWEN_PRESET_ID))
    const hasLegacyQwen = Boolean(presetLocation(qwenPreset).model)
    const resolved = resolveLocalModel(ig, { hasLegacyQwen, hasPresetWeights: isPresetInstalled })

    let model = ''
    let reusedModel = false
    let targetDir = ''
    let modelBytes = 0
    let remainingBytes = 0
    /** @type {string[]} */
    let missingFiles = []

    if (resolved.preset) {
      const loc = presetLocation(resolved.preset)
      model = loc.model
      reusedModel = loc.reusedModel
      targetDir = loc.targetDir
      modelBytes = loc.totalBytes
      remainingBytes = loc.remainingBytes
      missingFiles = loc.missingFiles
    } else if (resolved.custom) {
      if (resolved.custom.source === 'local') {
        targetDir = resolved.custom.model
        if (targetDir && hasNonEmptyDir(targetDir, statImpl)) model = targetDir
      } else if (resolved.custom.model) {
        targetDir = join(root, 'models', safeModelSlug(resolved.custom.source, resolved.custom.model))
        const marker = statImpl(join(targetDir, COMPLETE_MARKER), { throwIfNoEntry: false })
        if (marker?.isFile() && hasNonEmptyDir(targetDir, statImpl)) model = targetDir
      }
    }
    return { ig, resolved, model, reusedModel, targetDir, modelBytes, remainingBytes, missingFiles }
  }

  function findPython() {
    /** @type {Array<[string, string]>} */
    const candidates = [[managedPython, envBinDir], [legacyPython, legacyBinDir]]
    return candidates.find(([py, binDir]) => !invalidPython.has(py) && existsSync(py) && hasMfluxBin(binDir))?.[0] || ''
  }

  const loraStatFn = statImpl === statSync ? lstatSync : statImpl

  function status() {
    const { ig, resolved, model, reusedModel, modelBytes, remainingBytes } = resolveCurrent()
    const python = findPython()
    const loraCheck = validateLoraPaths(ig.loraPaths, { statFn: loraStatFn })
    const configuredLoras = splitLoraPathEntries(ig.loraPaths)
    return {
      supported,
      ready: Boolean(supported && model && python),
      running: job.running,
      step: job.step,
      message: job.message,
      ok: job.ok,
      model,
      python,
      reusedModel,
      reusedPython: python === legacyPython,
      modelBytes,
      remainingBytes,
      memoryGiB: Math.round(totalmem() / 1024 ** 3),
      pending,
      presets: publicPresetList(isPresetInstalled),
      activePreset: resolved.activePreset,
      activeModelLabel: resolved.label,
      activeBaseModel: resolved.spec.id,
      supportsEdit: resolved.supportsEdit,
      recommendedSteps: resolved.recommendedSteps,
      downloadSource: resolved.downloadSource,
      legacyFallback: resolved.legacyFallback,
      baseModels: publicBaseModelList(),
      loraCount: configuredLoras.length,
      loraValid: loraCheck.ok,
    }
  }

  async function install() {
    if (!supported) return { ok: false, message: supportMessage }
    if (job.running || pending) return { ok: false, message: '正在部署或生图，请等当前任务完成。' }
    job = { running: true, step: '检查已有环境', message: '', ok: null }
    const signal = lifetime.signal
    const current = resolveCurrent()
    const { resolved } = current

    /** @param {string} python */
    const probe = async (python) => {
      if (!existsSync(python)) return false
      try {
        const code = `${TRUSTSTORE_STRICT_PREAMBLE}from importlib.metadata import version; assert version('mflux') == '${MFLUX}'; ${resolved.spec.entry}`
        await runImpl(python, ['-c', code, '--help'], { env: offline, signal, timeout: 45_000 })
        invalidPython.delete(python)
        return true
      } catch {
        signal.throwIfAborted()
        invalidPython.add(python)
        return false
      }
    }

    try {
      const found = status()
      const cn = await cnCheck(mirror()).catch(() => false)
      /** @type {string | null} */
      let uvTool = null
      const ensureUvTool = async () => {
        if (!uvTool) {
          uvTool = await uv({ log })
          signal.throwIfAborted()
        }
        return uvTool
      }

      /** @param {string} python @param {string[]} packages */
      const pipInstall = async (python, packages) => {
        const tool = await ensureUvTool()
        /** @param {boolean} useMirror */
        const attempt = async (useMirror) => {
          const env = uvBaseEnv({ cache: sharedUvCacheDir(), cn: useMirror })
          const index = useMirror ? ['--default-index', CN_PYPI] : []
          if (!existsSync(python)) await runImpl(tool, ['venv', '--allow-existing', '--python', PY_VERSION, envDir], { env, signal })
          await runImpl(tool, ['pip', 'install', '--python', python, ...packages, ...index], { env, signal, timeout: 45 * 60_000 })
        }
        try { await attempt(cn) } catch (error) {
          if (!cn || signal.aborted) throw error
          job.step = '镜像安装失败，改用官方源'
          await attempt(false)
        }
      }

      let python = managedPython
      if (!(await probe(python))) {
        if (await probe(legacyPython)) python = legacyPython
        else {
          job.step = '安装 Python、MLX、MFLUX 与 truststore'
          await mkdir(root, { recursive: true })
          await pipInstall(python, [`mflux==${MFLUX}`, `Pillow==${PILLOW}`, `mlx==${MLX}`, `truststore==${TRUSTSTORE}`])
          if (!(await probe(python))) throw new Error('MFLUX 安装完成，但无法运行，请查看日志。')
        }
      }

      // 使用 install 启动时快照的 current，避免安装途中修改配置导致目录与仓库错配
      const modelReady = resolved.preset
        ? inspectPresetDir(current.targetDir, resolved.preset, statImpl).complete || Boolean(current.model)
        : Boolean(current.model)
      if (!modelReady) {
        if (resolved.custom?.source === 'local') {
          if (!resolved.custom.model) throw new Error('请先填写合法的本地模型目录绝对路径（不得含 .. 或控制字符）。')
          throw new Error(`找不到本地模型目录或目录为空：${resolved.custom.model}`)
        }
        if (resolved.custom && !resolved.custom.model) {
          throw new Error('请先填写合法的仓库 ID（格式如 owner/repo）。')
        }
        const plan = buildDownloadPlan({
          downloadSource: resolved.downloadSource,
          cn,
          preset: resolved.preset,
          custom: resolved.custom,
          baseHfEnv: hfEnv,
        })
        if (plan.note) {
          log?.info?.(plan.note)
          job.step = plan.note
        }
        await mkdir(current.targetDir, { recursive: true })

        if (plan.backend === 'modelscope') {
          // 魔搭下载器按需装入托管 venv（绝不改动 legacyPython 所属的外部目录）
          let hasMs = false
          try {
            await runImpl(python, ['-c', 'import modelscope'], { env: offline, signal, timeout: 20_000 })
            hasMs = true
          } catch {
            signal.throwIfAborted()
          }
          if (!hasMs) {
            job.step = '安装魔搭社区下载组件'
            if (python === legacyPython) {
              await mkdir(root, { recursive: true })
              await pipInstall(managedPython, [`mflux==${MFLUX}`, `Pillow==${PILLOW}`, `mlx==${MLX}`, `truststore==${TRUSTSTORE}`, 'modelscope'])
              if (!(await probe(managedPython))) throw new Error('托管 Python 环境未能就绪，无法运行魔搭下载组件。')
              python = managedPython
            } else {
              await pipInstall(python, ['modelscope'])
            }
          }
          job.step = `从魔搭社区下载 ${resolved.label} 权重`
          const msCode = `${TRUSTSTORE_STRICT_PREAMBLE}import sys; from modelscope.hub.snapshot_download import snapshot_download; snapshot_download(model_id=sys.argv[1], local_dir=sys.argv[2], ignore_file_pattern=['*.png', '*.jpg', '.DS_Store'])`
          await runImpl(python, ['-c', msCode, plan.repo, current.targetDir], {
            env: plan.env,
            signal,
            timeout: 12 * 60 * 60_000,
          })
        } else {
          const sourceLabel = plan.env.HF_ENDPOINT?.includes('hf-mirror.com') ? 'hf-mirror 镜像' : 'Hugging Face'
          job.step = `从 ${sourceLabel} 下载 ${resolved.label} 权重`
          if (resolved.preset) {
            const latestCheck = inspectPresetDir(current.targetDir, resolved.preset, statImpl)
            const missing = latestCheck.missingFiles.length ? latestCheck.missingFiles : Object.keys(resolved.preset.files)
            const hfCode = `${TRUSTSTORE_STRICT_PREAMBLE}import sys; from huggingface_hub import snapshot_download; snapshot_download(repo_id=sys.argv[1], revision=sys.argv[2], local_dir=sys.argv[3], allow_patterns=sys.argv[4:], max_workers=2, token=False)`
            await runImpl(python, ['-c', hfCode, plan.repo, plan.revision, current.targetDir, ...missing], {
              env: plan.env,
              signal,
              timeout: 12 * 60 * 60_000,
            })
          } else {
            const hfCustomCode = `${TRUSTSTORE_STRICT_PREAMBLE}import sys; from huggingface_hub import snapshot_download; snapshot_download(repo_id=sys.argv[1], local_dir=sys.argv[2], ignore_patterns=['*.png', '*.jpg', '.DS_Store'], max_workers=2, token=False)`
            await runImpl(python, ['-c', hfCustomCode, plan.repo, current.targetDir], {
              env: plan.env,
              signal,
              timeout: 12 * 60 * 60_000,
            })
          }
        }

        if (resolved.preset) {
          const requiredPresent = resolved.preset.requiredFiles.every((file) => {
            const st = statImpl(join(current.targetDir, file), { throwIfNoEntry: false })
            return Boolean(st?.isFile() && st.size > 0)
          })
          if (!requiredPresent) throw new Error('权重未下载完整，重新部署会补齐缺少的文件。')
          if (resolved.preset.exactSizeMatch && !inspectPresetDir(current.targetDir, resolved.preset, statImpl).complete) {
            throw new Error('权重未下载完整，重新部署会补齐缺少的文件。')
          }
        } else if (!hasNonEmptyDir(current.targetDir, statImpl)) {
          throw new Error('自定义模型未下载到有效文件，请确认仓库 ID 是否正确。')
        }
        await writeFile(join(current.targetDir, COMPLETE_MARKER), JSON.stringify({
          source: plan.backend,
          repo: plan.repo,
          revision: plan.revision || '',
          completedAt: Date.now(),
        }))
      }

      job.ok = true
      job.message = found.ready ? '已有环境和模型检查通过，无需重新下载。' : `${resolved.label} 已就绪，可以试画。`
    } catch (error) {
      job.ok = false
      job.message = `部署失败：${formatLocalImageError(error)}`
      if (!signal.aborted) log?.warn?.(job.message)
    } finally {
      job.running = false
      job.step = ''
    }
    return { ok: job.ok, message: job.message }
  }

  /** @param {string} prompt @param {{ size?: string, image?: Buffer | null, redraw?: boolean, steps?: number, signal?: AbortSignal }} [opt] */
  function generate(prompt, { size = '1024x1024', image, redraw = false, steps, signal } = {}) {
    const cancel = signal ? AbortSignal.any([signal, lifetime.signal]) : lifetime.signal
    if (job.running) return Promise.reject(new Error('本地生图正在部署，请等部署完成。'))
    if (pending >= 4) return Promise.reject(new Error('本地生图队列已满，请稍后再试。'))
    pending++
    const next = queue.then(async () => {
      cancel.throwIfAborted()
      const current = resolveCurrent()
      const python = findPython()
      if (!supported || !current.model || !python) throw new Error(supported ? needsInstall : supportMessage)
      const loraCheck = validateLoraPaths(current.ig.loraPaths, { statFn: loraStatFn })
      if (!loraCheck.ok) throw new Error(loraCheck.error || 'LoRA 文件校验失败')

      const [w, h] = size.split('x').map(Number)
      const factor = 1024 / Math.max(1024, w, h)
      /** @param {number} n */
      const fit = (n) => Math.max(256, Math.round(n * factor / 32) * 32)
      const dir = await mkdtemp(join(tmpdir(), 'kith-local-image-'))
      try {
        const output = join(dir, 'result.png')
        let refPath = ''
        if (image) {
          if (current.resolved.supportsEdit) {
            refPath = join(dir, 'reference')
            await writeFile(refPath, image)
          } else {
            // 仍传入非空标记让 buildMfluxGenerateArgs 感知并标记 degradedEdit，但不必写入临时参考文件
            refPath = join(dir, 'reference')
          }
        }
        const explicitSteps = steps != null && Number(steps) > 0
          ? Number(steps)
          : (Number(current.ig.localSteps) > 0 ? Number(current.ig.localSteps) : 0)
        const built = buildMfluxGenerateArgs({
          spec: current.resolved.spec,
          modelArg: current.model,
          prompt,
          width: fit(w),
          height: fit(h),
          steps: explicitSteps,
          seed: randomInt(2 ** 31),
          output,
          referencePath: refPath,
          redraw,
          loraPaths: loraCheck.paths,
          loraScale: Number(current.ig.loraScale ?? 1),
        })
        if (built.degradedEdit) {
          log?.debug?.(`本地生图模型 ${current.resolved.label} 不支持参考图改画，已自动降级为纯文生图`)
        }
        cancel.throwIfAborted()
        await runImpl(python, built.args, { env: offline, signal: cancel })
        cancel.throwIfAborted()
        const buf = await readFile(output)
        if (mimeOf(buf) !== 'image/png') throw new Error('本地模型没有返回有效的 PNG。')
        return buf
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    }).finally(() => { pending-- })
    queue = next.catch(() => {})
    return next
  }

  return { status, install, generate, dispose: () => lifetime.abort() }
}
