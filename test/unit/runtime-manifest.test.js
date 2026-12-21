// 运行时单一真相源（src/core/runtime-manifest.js）完整性与依赖漂移防护单测。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import {
  APPLIO_COMMIT,
  APPLIO_REPO,
  CN_PYPI,
  CN_PYTHON,
  EDGE_TTS_PACKAGE,
  IMAGEGEN_BASE_PACKAGES,
  IMAGEGEN_MFLUX_VERSION,
  IMAGEGEN_MODELSCOPE_PACKAGE,
  MANAGED_BINARIES,
  MIND_TOP_PACKAGES,
  PY_VERSION,
  RUNTIME_MANIFEST,
  RUNTIME_VENVS_BY_ID,
  RUNTIME_VENV_SPECS,
  SAFE_CACHE_DIRS,
  SHARED_ALIGNED_PACKAGES,
  SONG_APPLIO_EXTRAS,
  SONG_SEPARATOR_PACKAGES,
  UPSTREAM_ISOLATION_CONFLICTS,
  UV_VERSION,
  UV_WHEELS,
  getRuntimeVenvSpec,
  legacyRuntimeRoot,
  sharedRuntimeRoot,
} from '../../src/core/runtime-manifest.js'
import * as pyMod from '../../src/core/python.js'
import * as stackMod from '../../src/song/stack.js'
import * as repoMod from '../../src/song/repo.js'
import * as sepEnvMod from '../../src/song/separator-env.js'
import * as toolsManagedMod from '../../src/core/tools-managed.js'
import { createLocalImage } from '../../src/features/local-image.js'
import { installEdge } from '../../src/voice/edge.js'
import { normalize } from '../../src/core/config.js'

const ROOT = resolve(import.meta.dirname, '..', '..')
const LOCAL_REQ_PATH = join(ROOT, 'src', 'mind-adapter', 'local-requirements.txt')
const EXACT_PIN_RE = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[A-Za-z0-9._,-]+\])?==([0-9][A-Za-z0-9._+-]*)$/

/** 解析 pip requirements 文件为归一化包名 -> 精确版本号 Map。 */
function parseRequirementsFile(filePath) {
  const map = new Map()
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/)
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '').trim()
    if (!line) continue
    const m = EXACT_PIN_RE.exec(line)
    assert.ok(m, `local-requirements.txt 存在未精确 == 锁定的条目：${line}`)
    map.set(m[1].toLowerCase().replace(/_/g, '-'), m[2])
  }
  return map
}

/** 从精确包声明提取归一化包名与版本号。 */
function parsePinnedPackage(spec) {
  const m = EXACT_PIN_RE.exec(spec)
  assert.ok(m, `受管顶层包必须使用精确 == 锁定，发现：${spec}`)
  return { name: m[1].toLowerCase().replace(/_/g, '-'), version: m[2] }
}

test('共享底座常量与 5 套托管 venv 规格完整且 ID 唯一', () => {
  assert.equal(PY_VERSION, '3.13.18', '本批保持 Python 3.13.18，不升 3.14')
  assert.equal(UV_VERSION, '0.13.7', 'uv 保持固定 0.13.7')
  assert.equal(RUNTIME_MANIFEST.pythonVersion, '3.13.18')
  assert.equal(RUNTIME_MANIFEST.uvVersion, '0.13.7')

  assert.equal(RUNTIME_VENV_SPECS.length, 5)
  const expectedIds = ['mind', 'imagegen', 'song-separator', 'song-applio', 'voice-edge']
  const ids = RUNTIME_VENV_SPECS.map((v) => v.id)
  assert.deepEqual(ids, expectedIds)
  assert.equal(new Set(ids).size, 5, '5 套 venv ID 必须唯一')

  const fakeHome = '/Users/kith-test'
  assert.equal(sharedRuntimeRoot(fakeHome), join(fakeHome, 'Kith', 'runtime'))
  assert.equal(legacyRuntimeRoot(fakeHome), join(fakeHome, 'Kith', 'mind'))
  assert.equal(MANAGED_BINARIES.uv.defaultPath(fakeHome), join(fakeHome, 'Kith', 'runtime', 'bin', 'uv'))
  const expectedPaths = {
    mind: join(fakeHome, 'Kith', 'mind', 'env'),
    imagegen: join(fakeHome, 'Kith', 'imagegen', 'env'),
    'song-separator': join(fakeHome, 'Kith', 'rvc', 'env'),
    'song-applio': join(fakeHome, 'Kith', 'rvc', 'Applio', '.venv'),
    'voice-edge': join(fakeHome, 'Kith', 'pyenv'),
  }

  for (const spec of RUNTIME_VENV_SPECS) {
    assert.equal(getRuntimeVenvSpec(spec.id), spec)
    assert.equal(RUNTIME_VENVS_BY_ID[spec.id], spec)
    assert.equal(spec.pythonVersion, '3.13.18')
    assert.ok(spec.label.length >= 4, `${spec.id} 缺少 label`)
    assert.ok(spec.description.length >= 8, `${spec.id} 缺少 description`)
    assert.ok(spec.isolationReason.length >= 12, `${spec.id} 缺少 isolationReason`)
    assert.equal(spec.defaultPath(fakeHome), expectedPaths[spec.id], `${spec.id} 默认路径不符`)
    assert.ok(spec.packages.length >= 1, `${spec.id} 至少声明 1 个受管包`)
    for (const pkg of spec.packages) parsePinnedPackage(pkg)
    for (const optPkg of Object.values(spec.optionalPackages)) parsePinnedPackage(optPkg)
  }

  // Applio 固定 commit 校验
  const applioSpec = getRuntimeVenvSpec('song-applio')
  assert.equal(applioSpec.upstreamCommit, '6f69726b140c615c8cc6831a7db8b7c5e48ba8af')
  assert.match(applioSpec.upstreamCommit || '', /^[0-9a-f]{40}$/)

  // imagegen 必须精确锁定 modelscope
  const imgSpec = getRuntimeVenvSpec('imagegen')
  assert.equal(imgSpec.optionalPackages.modelscope, IMAGEGEN_MODELSCOPE_PACKAGE)
  assert.match(IMAGEGEN_MODELSCOPE_PACKAGE, /^modelscope==\d+\.\d+\.\d+$/)
})

test('跨环境公共对齐包与 local-requirements.txt 严格一致，且显式记录两处上游硬冲突', () => {
  const localReqs = parseRequirementsFile(LOCAL_REQ_PATH)
  const alignedEntries = Object.entries(SHARED_ALIGNED_PACKAGES)
  assert.ok(alignedEntries.length >= 10, '公共对齐包应覆盖 mlx/mlx-metal/truststore/numpy/safetensors/tokenizers/tqdm 等共享包')

  for (const [pkg, ver] of alignedEntries) {
    const norm = pkg.toLowerCase().replace(/_/g, '-')
    assert.equal(localReqs.get(norm), ver, `公共对齐包 ${pkg}==${ver} 与 local-requirements.txt 不一致`)
  }

  // 核对 MIND_TOP_PACKAGES 的每一项（含非公共包 mlx-lm / transformers / huggingface-hub）均与 local-requirements.txt 一致
  for (const specPkg of MIND_TOP_PACKAGES) {
    const parsed = parsePinnedPackage(specPkg)
    assert.equal(localReqs.get(parsed.name), parsed.version, `mind 顶层包 ${specPkg} 与 local-requirements.txt 不一致`)
  }

  // 验证每个 venv 声明的 alignedSharedPackages 均真实存在于 spec.packages 且版本号零漂移（杜绝虚报）
  for (const spec of RUNTIME_VENV_SPECS) {
    const pkgMap = new Map(spec.packages.map((p) => {
      const parsed = parsePinnedPackage(p)
      return [parsed.name, parsed.version]
    }))
    for (const sharedName of spec.alignedSharedPackages) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(SHARED_ALIGNED_PACKAGES, sharedName),
        `${spec.id} 引用了未在 SHARED_ALIGNED_PACKAGES 声明的公共包：${sharedName}`,
      )
      assert.equal(
        pkgMap.get(sharedName),
        SHARED_ALIGNED_PACKAGES[sharedName],
        `${spec.id} 声明的公共对齐包 ${sharedName} 必须实际出现在 spec.packages 中且版本零漂移`,
      )
    }
  }

  // 确认 imagegen 实际向 uv pip install 传入核心对齐包（利用 APFS clonefile 零拷贝）
  for (const mustAlign of ['mlx', 'mlx-metal', 'truststore', 'numpy', 'safetensors', 'tokenizers', 'tqdm']) {
    assert.ok(
      IMAGEGEN_BASE_PACKAGES.includes(`${mustAlign}==${SHARED_ALIGNED_PACKAGES[mustAlign]}`),
      `imagegen 应包含强对齐公共包 ${mustAlign}==${SHARED_ALIGNED_PACKAGES[mustAlign]}`,
    )
  }

  // 两处上游硬冲突显式文档化
  const conflictPkgs = UPSTREAM_ISOLATION_CONFLICTS.map((c) => c.package)
  assert.deepEqual(conflictPkgs, ['huggingface-hub', 'torch'])
  assert.deepEqual([...UPSTREAM_ISOLATION_CONFLICTS[0].envs], ['mind', 'imagegen'])
  assert.deepEqual([...UPSTREAM_ISOLATION_CONFLICTS[1].envs], ['song-applio', 'song-separator'])
})

test('安全缓存目录白名单仅包含可重建缓存/临时下载目录，绝不误收权重或 venv 目录', () => {
  const ids = SAFE_CACHE_DIRS.map((d) => d.id)
  assert.equal(new Set(ids).size, ids.length, '缓存目录 ID 必须唯一')
  for (const mustHave of ['uv-cache', 'hf-cache', 'mind-downloads', 'rvc-cache']) {
    assert.ok(ids.includes(mustHave), `安全缓存白名单缺少 ${mustHave}`)
  }

  const fakeHome = '/Users/kith-test'
  const forbiddenSegments = new Set(['models', 'env', '.venv', 'pyenv', 'python', 'bin', 'separator-models'])
  for (const entry of SAFE_CACHE_DIRS) {
    assert.equal(entry.safeToClear, true)
    const p = entry.defaultPath(fakeHome)
    assert.ok(p.startsWith(join(fakeHome, 'Kith') + '/'), `${entry.id} 必须位于 ~/Kith/ 下`)
    const segs = p.slice(join(fakeHome, 'Kith').length + 1).split('/')
    for (const s of segs) {
      assert.equal(forbiddenSegments.has(s), false, `安全缓存白名单禁止包含关键数据目录段：${p}`)
    }
  }
})

test('全仓消费模块（python / tools-managed / local-image / stack / repo / separator-env / edge）与 runtime-manifest 零漂移', async (t) => {
  // 1) python.js 与 runtime-manifest 一致（默认共享底座指向 ~/Kith/runtime）
  assert.equal(pyMod.PY_VERSION, PY_VERSION)
  assert.equal(pyMod.UV_VERSION, UV_VERSION)
  assert.equal(pyMod.CN_PYPI, CN_PYPI)
  assert.equal(pyMod.CN_PYTHON, CN_PYTHON)
  assert.equal(pyMod.uvSources('arm64')[0].sha256, UV_WHEELS.arm64.sha256)
  assert.equal(pyMod.uvSources('x64')[0].sha256, UV_WHEELS.x64.sha256)
  const prevPyRoot = process.env.KITH_PYTHON_ROOT
  delete process.env.KITH_PYTHON_ROOT
  try {
    assert.equal(pyMod.sharedRoot(), sharedRuntimeRoot())
    assert.equal(pyMod.sharedPythonDir(), join(sharedRuntimeRoot(), 'python'))
    assert.equal(pyMod.sharedUvDir(), join(sharedRuntimeRoot(), 'bin'))
  } finally {
    if (prevPyRoot === undefined) delete process.env.KITH_PYTHON_ROOT
    else process.env.KITH_PYTHON_ROOT = prevPyRoot
  }

  // 2) tools-managed.js 与 separator-env.js 二进制元数据一致
  assert.equal(toolsManagedMod.DEFAULT_APPLE_SILICON_FFMPEG_URL, MANAGED_BINARIES.ffmpeg.downloadUrl)
  assert.equal(toolsManagedMod.DEFAULT_APPLE_SILICON_FFMPEG_SHA256_URL, MANAGED_BINARIES.ffmpeg.checksumUrl)
  assert.equal(sepEnvMod.RUBBERBAND_MAC.url, MANAGED_BINARIES.rubberband.url)
  assert.equal(sepEnvMod.RUBBERBAND_MAC.sha256, MANAGED_BINARIES.rubberband.sha256)

  // 3) song/stack.js & song/repo.js 零漂移
  assert.deepEqual(stackMod.MAC_STACK.applioExtras, [...SONG_APPLIO_EXTRAS])
  assert.deepEqual(stackMod.MAC_STACK.separator, [...SONG_SEPARATOR_PACKAGES])
  assert.equal(stackMod.MAC_STACK.edgeTts, EDGE_TTS_PACKAGE)
  assert.equal(repoMod.APPLIO_REPO, APPLIO_REPO)
  assert.equal(repoMod.APPLIO_COMMIT, APPLIO_COMMIT)

  // 4) 源码静态防回退：local-image.js 不硬编码版本常量，edge.js 不再耦合 song/stack.js
  const localImgSrc = readFileSync(join(ROOT, 'src', 'features', 'local-image.js'), 'utf8')
  assert.match(localImgSrc, /from '\.\.\/core\/runtime-manifest\.js'/)
  assert.doesNotMatch(localImgSrc, /const (MFLUX|PILLOW|MLX|TRUSTSTORE)\s*=/)
  assert.doesNotMatch(localImgSrc, /pipInstall\([^)]*['"]modelscope['"]/)

  const edgeSrc = readFileSync(join(ROOT, 'src', 'voice', 'edge.js'), 'utf8')
  assert.match(edgeSrc, /runtime-manifest\.js/)
  assert.equal(edgeSrc.includes('song/stack.js'), false, 'voice/edge.js 应从 runtime-manifest 读取 edge-tts，消除跨模块依赖')

  // 5) 行为验证：installEdge 传给 uv 的是精确锁定的 EDGE_TTS_PACKAGE 与 PY_VERSION
  const work = mkdtempSync(join(tmpdir(), 'kith-manifest-drift-'))
  t.after(() => rmSync(work, { recursive: true, force: true }))
  const edgeCalls = []
  const edgeRes = await installEdge(undefined, {
    root: join(work, 'rvc'),
    pyenvDir: join(work, 'pyenv'),
    uvImpl: async () => 'test-uv',
    cn: false,
    run: async (cmd, args) => {
      edgeCalls.push({ cmd, args })
      if (args[0] === 'venv') {
        mkdirSync(join(work, 'pyenv', 'bin'), { recursive: true })
        writeFileSync(join(work, 'pyenv', 'bin', 'python'), '')
      }
      return { code: 0, out: '', err: '' }
    },
  })
  assert.equal(edgeRes.ok, true)
  assert.ok(edgeCalls[0].args.includes(PY_VERSION))
  assert.ok(edgeCalls[1].args.includes(EDGE_TTS_PACKAGE))

  // 6) 行为验证：local-image.js 传给 uv 的是精确锁定的 IMAGEGEN_BASE_PACKAGES 与 IMAGEGEN_MODELSCOPE_PACKAGE
  const imgRoot = join(work, 'imagegen')
  const imgCalls = []
  let hasMs = false
  const imgBackend = createLocalImage({
    root: imgRoot,
    legacy: join(work, 'legacy'),
    supported: true,
    getConfig: () => normalize({ imageGen: { provider: 'local', localModelPreset: 'z-image-turbo-4bit', downloadSource: 'modelscope' } }),
    cnCheck: async () => false,
    uv: async () => 'test-uv',
    runImpl: async (cmd, args) => {
      imgCalls.push({ cmd, args })
      if (args[0] === 'venv') {
        const py = join(imgRoot, 'env', 'bin', 'python')
        mkdirSync(dirname(py), { recursive: true })
        writeFileSync(py, '')
      }
      if (args[0] === 'pip') {
        if (args.includes(IMAGEGEN_MODELSCOPE_PACKAGE)) hasMs = true
      }
      if (args[0] === '-c' && args[1]?.includes('import modelscope') && !args[1]?.includes('snapshot_download') && !hasMs) {
        throw new Error('No module named modelscope')
      }
      if (args[0] === '-c' && args[1]?.includes('snapshot_download')) {
        throw new Error('stop-after-pip-check')
      }
      return ''
    },
  })
  t.after(imgBackend.dispose)
  await imgBackend.install()

  const basePip = imgCalls.find((c) => c.cmd === 'test-uv' && c.args[0] === 'pip' && c.args.includes(`mflux==${IMAGEGEN_MFLUX_VERSION}`))
  assert.ok(basePip, 'local-image 应安装 manifest 声明的 mflux')
  for (const pkg of IMAGEGEN_BASE_PACKAGES) {
    assert.ok(basePip.args.includes(pkg), `local-image pip 参数缺少对齐包：${pkg}`)
  }
  const msPip = imgCalls.find((c) => c.cmd === 'test-uv' && c.args[0] === 'pip' && c.args.includes(IMAGEGEN_MODELSCOPE_PACKAGE))
  assert.ok(msPip, `local-image 应精确安装 ${IMAGEGEN_MODELSCOPE_PACKAGE}`)
})

test('package.json 保持零运行时 dependencies，package-lock.json 存在且包含双平台 dev 绑定', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, 'package.json 必须保持零运行时 dependencies')

  const lockPath = join(ROOT, 'package-lock.json')
  assert.equal(existsSync(lockPath), true, 'package-lock.json 必须存在并提交')
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  assert.equal(lock.name, pkg.name)
  assert.equal(lock.version, pkg.version)
  assert.equal(Object.keys(lock.packages?.['']?.dependencies || {}).length, 0, 'lockfile 根包不得包含运行时 dependencies')

  const pkgKeys = Object.keys(lock.packages || {})
  for (const requiredBinding of [
    '@swc/core-darwin-arm64',
    '@swc/core-linux-x64-gnu',
    '@esbuild/darwin-arm64',
    '@esbuild/linux-x64',
    '@oxlint/binding-darwin-arm64',
    '@oxlint/binding-linux-x64-gnu',
  ]) {
    assert.ok(
      pkgKeys.some((k) => k.endsWith(`node_modules/${requiredBinding}`)),
      `package-lock.json 缺少跨平台绑定 ${requiredBinding}，可能导致 CI npm ci 失败`,
    )
  }
})
