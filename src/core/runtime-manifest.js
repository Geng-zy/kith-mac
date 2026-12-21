// @ts-check
// 运行时单一真相源（Single Source of Truth）：
// 集中声明共享 Python/uv 底座、托管二进制、跨环境公共包强对齐表、上游冲突隔离说明、
// 5 套托管 venv 完整规格以及安全缓存目录白名单（供 M4-A2 迁移与 M4-B 空间治理直接复用）。

import { homedir } from 'node:os'
import { join } from 'node:path'

/** 共享 Python 与 uv 底座默认根目录（~/Kith/runtime）。 @param {string} [home] */
export const sharedRuntimeRoot = (home = homedir()) => join(home, 'Kith', 'runtime')
/** 历史共享底座根目录（~/Kith/mind，供一次性零软链搬迁使用）。 @param {string} [home] */
export const legacyRuntimeRoot = (home = homedir()) => join(home, 'Kith', 'mind')

/** 给定翻唱根目录，返回其受管的两套 venv 路径（人声分离 env 与 Applio/.venv）。 @param {string} root */
export const songVenvDirsForRoot = (root) => (root ? [join(root, 'env'), join(root, 'Applio', '.venv')] : [])

/** 共用 Python 版本（Apple Silicon macOS 实测通过全部 5 套环境；不升 3.14）。 */
export const PY_VERSION = '3.13.18'
/** 共用 uv 固定版本（与 UV_WHEELS 校验和严格绑定）。 */
export const UV_VERSION = '0.13.7'

/** 国内镜像源（PyPI 与 python-build-standalone）。 */
export const CN_PYPI = 'https://mirrors.aliyun.com/pypi/simple'
export const CN_PYTHON = 'https://registry.npmmirror.com/-/binary/python-build-standalone'

/**
 * uv 0.13.7 macOS 官方 wheel 路径与 SHA-256 校验值（取自 PyPI）。
 * @type {Readonly<Record<'arm64' | 'x64', Readonly<{ wheel: string, sha256: string }>>>}
 */
export const UV_WHEELS = Object.freeze({
  arm64: Object.freeze({ wheel: 'packages/40/a5/8756c38ace102fa13fd4e653e8bc40e1f65924f1c0a0d23350339dac97e5/uv-0.13.7-py3-none-macosx_11_0_arm64.whl', sha256: 'f91a229093163eefca89ea1b220a221d64c3beade05d03519a6584d1797a5a5f' }),
  x64: Object.freeze({ wheel: 'packages/3d/5b/e0379e7b172659420b1ec99a8e8229830aa85ea59684847c80b1c959a056/uv-0.13.7-py3-none-macosx_10_12_x86_64.whl', sha256: 'fd04bf01ba5f2829f4f94ca8f0c24a743f21e73d75045613ed6fc2fd66fc7bda' }),
})

/** 翻唱 RVC 推理引擎 Applio 固定上游版本（3.7.1 正式版提交）。 */
export const APPLIO_REPO = 'https://github.com/IAHispano/Applio.git'
export const APPLIO_COMMIT = '6f69726b140c615c8cc6831a7db8b7c5e48ba8af'

/** 托管外部二进制元信息（uv、Apple Silicon FFmpeg、Rubber Band CLI）。 */
export const MANAGED_BINARIES = Object.freeze({
  uv: Object.freeze({
    id: /** @type {'uv'} */ ('uv'),
    label: 'uv 包管理器',
    version: UV_VERSION,
    wheels: UV_WHEELS,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(sharedRuntimeRoot(home), 'bin', 'uv'),
  }),
  ffmpeg: Object.freeze({
    id: /** @type {'ffmpeg'} */ ('ffmpeg'),
    label: 'FFmpeg（Apple Silicon）',
    version: 'latest-arm64-snapshot',
    downloadUrl: 'https://ffmpeg.martin-riedl.de/redirect/latest/macos/arm64/snapshot/ffmpeg.zip',
    checksumUrl: 'https://ffmpeg.martin-riedl.de/redirect/latest/macos/arm64/snapshot/ffmpeg.zip.sha256',
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'bin', 'ffmpeg'),
  }),
  rubberband: Object.freeze({
    id: /** @type {'rubberband'} */ ('rubberband'),
    label: 'Rubber Band CLI',
    version: '4.0.0',
    url: 'https://breakfastquay.com/files/releases/rubberband-4.0.0-gpl-executable-macos.tar.bz2',
    sha256: '0dc91509a31a94c1144436cc20e6f1d165bdab39fe125f9be7d46139921b733f',
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'rvc', 'bin', 'rubberband'),
  }),
})

/**
 * 跨环境公共包强对齐表：与 `src/mind-adapter/local-requirements.txt` 保持精确一致，
 * 在 macOS APFS + 共享 `~/Kith/cache/uv` 下触发 uv clonefile 零拷贝省空间。
 */
export const SHARED_ALIGNED_PACKAGES = Object.freeze({
  anyio: '4.16.0',
  filelock: '4.2.9',
  fsspec: '2026.9.0',
  mlx: '0.32.4',
  'mlx-metal': '0.32.4',
  numpy: '2.5.4',
  packaging: '26.3',
  protobuf: '7.36.2',
  pyyaml: '6.0.3',
  regex: '2026.11.9',
  safetensors: '0.8.0',
  sentencepiece: '0.2.3',
  tokenizers: '0.23.3',
  tqdm: '4.70.1',
  truststore: '0.10.5',
  'typing-extensions': '4.16.0',
})

/** @typedef {keyof typeof SHARED_ALIGNED_PACKAGES} SharedAlignedKey */
/** @param {SharedAlignedKey} name */
const pinAligned = (name) => `${name}==${SHARED_ALIGNED_PACKAGES[name]}`

const MIND_ALIGNED_KEYS = Object.freeze(/** @type {SharedAlignedKey[]} */ (Object.keys(SHARED_ALIGNED_PACKAGES)))
const IMAGEGEN_ALIGNED_KEYS = Object.freeze(/** @type {const} */ ([
  'mlx', 'mlx-metal', 'truststore', 'numpy', 'safetensors', 'tokenizers',
  'tqdm', 'filelock', 'fsspec', 'anyio', 'pyyaml', 'regex', 'sentencepiece', 'protobuf', 'packaging',
]))

/**
 * 明确记录两处上游 PyPI 硬版本冲突，作为保留独立 venv 隔离的事实依据。
 * @type {readonly import('../../types/kith-core.d.ts').UpstreamIsolationConflict[]}
 */
export const UPSTREAM_ISOLATION_CONFLICTS = Object.freeze([
  Object.freeze({
    package: 'huggingface-hub',
    envs: Object.freeze(/** @type {const} */ (['mind', 'imagegen'])),
    constraints: Object.freeze({
      mind: 'huggingface-hub==2.4.0（local-requirements.txt 与 mlx-lm==0.32.2 锁定）',
      imagegen: 'huggingface-hub<2.0,>=1.1.6（mflux==0.22.0 上游元数据强制约束）',
    }),
    reason: 'mflux==0.22.0 拒绝 huggingface-hub>=2.0，而心智小模型锁定 2.4.0，必须保持 venv 隔离；通过共用 ~/Kith/cache/uv 与强对齐 MLX/基础包实现 APFS clonefile 零重复占用。',
  }),
  Object.freeze({
    package: 'torch',
    envs: Object.freeze(/** @type {const} */ (['song-applio', 'song-separator'])),
    constraints: Object.freeze({
      'song-applio': 'torch==2.11（Applio 3.7.1 上游 requirements.txt 锁定）',
      'song-separator': 'torch<3,>=2.13（audio-separator[cpu]==0.48.0 在 darwin/arm64 强制要求）',
    }),
    reason: 'audio-separator==0.48.0 在 Apple Silicon 上要求 torch>=2.13，与 Applio 3.7.1 的 torch 2.11 无法共存；强行合并会降级到 audio-separator 0.45 导致 BS-RoFormer Leap Xe 分离失败。',
  }),
])

/** 各托管环境顶层精确锁定包常量。 */
export const IMAGEGEN_MFLUX_VERSION = '0.22.0'
export const IMAGEGEN_PILLOW_VERSION = '12.3.0'
/** 核查 PyPI 实测兼容 Python 3.13 + mflux==0.22.0 的稳定纯 Python wheel（含 modelscope.hub.snapshot_download）。 */
export const IMAGEGEN_MODELSCOPE_VERSION = '1.40.3'
export const IMAGEGEN_MODELSCOPE_PACKAGE = `modelscope==${IMAGEGEN_MODELSCOPE_VERSION}`

export const IMAGEGEN_BASE_PACKAGES = Object.freeze([
  `mflux==${IMAGEGEN_MFLUX_VERSION}`,
  `Pillow==${IMAGEGEN_PILLOW_VERSION}`,
  ...IMAGEGEN_ALIGNED_KEYS.map(pinAligned),
])

/** librosa 1.0 不再带 audioread，而 audio-separator 0.48 仍直接 import 它，显式补装并精确锁定。 */
export const SONG_SEPARATOR_PACKAGES = Object.freeze([
  'audio-separator[cpu]==0.48.0',
  'librosa==1.0.0',
  'audioread==3.1.0',
  'imageio-ffmpeg==0.8.1',
])

export const SONG_APPLIO_EXTRAS = Object.freeze(['python-ffmpeg==2.0.12'])

export const EDGE_TTS_VERSION = '7.3.1'
export const EDGE_TTS_PACKAGE = `edge-tts==${EDGE_TTS_VERSION}`

export const MIND_TOP_PACKAGES = Object.freeze([
  'mlx-lm==0.32.2',
  'transformers==5.22.2',
  'huggingface-hub==2.4.0',
  ...MIND_ALIGNED_KEYS.map(pinAligned),
])

/**
 * 5 套受管 Python venv 完整声明规格（单一真相源）。
 * `alignedSharedPackages` 严格反映实际纳入该 venv `packages` 的强对齐公共包，杜绝虚报。
 * @type {readonly import('../../types/kith-core.d.ts').RuntimeVenvSpec[]}
 */
export const RUNTIME_VENV_SPECS = Object.freeze([
  Object.freeze({
    id: /** @type {'mind'} */ ('mind'),
    label: '心智本地小模型（MLX-LM）',
    description: '运行本地 Qwen3.5-9B 4-bit 内心活动推理与权重转换',
    pythonVersion: PY_VERSION,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'mind', 'env'),
    packages: MIND_TOP_PACKAGES,
    optionalPackages: Object.freeze({}),
    alignedSharedPackages: MIND_ALIGNED_KEYS,
    requirementsFile: 'src/mind-adapter/local-requirements.txt',
    isolationReason: '锁定 huggingface-hub==2.4.0 与 transformers==5.22.2，与 imagegen 的 mflux==0.22.0（huggingface-hub<2.0）存在上游硬冲突；共享 ~/Kith/cache/uv 与强对齐公共包利用 APFS clonefile 零拷贝。',
  }),
  Object.freeze({
    id: /** @type {'imagegen'} */ ('imagegen'),
    label: '本地生图（MFLUX）',
    description: 'Apple Silicon 本地 MLX 图像生成与多源权重下载（HF / hf-mirror / ModelScope）',
    pythonVersion: PY_VERSION,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'imagegen', 'env'),
    packages: IMAGEGEN_BASE_PACKAGES,
    optionalPackages: Object.freeze({ modelscope: IMAGEGEN_MODELSCOPE_PACKAGE }),
    alignedSharedPackages: IMAGEGEN_ALIGNED_KEYS,
    isolationReason: 'mflux==0.22.0 强制要求 huggingface-hub<2.0,>=1.1.6，与 mind 锁定的 huggingface-hub==2.4.0 存在上游硬冲突；其余 15 个 MLX/基础包强对齐至 SHARED_ALIGNED_PACKAGES 复用 APFS clonefile。',
  }),
  Object.freeze({
    id: /** @type {'song-separator'} */ ('song-separator'),
    label: '翻唱人声分离（audio-separator）',
    description: 'BS-RoFormer Leap Xe 人声分离与去混响 / 伴唱 / 男女声增强分离',
    pythonVersion: PY_VERSION,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'rvc', 'env'),
    packages: SONG_SEPARATOR_PACKAGES,
    optionalPackages: Object.freeze({}),
    alignedSharedPackages: Object.freeze([]),
    isolationReason: 'audio-separator[cpu]==0.48.0 在 Apple Silicon 上要求 torch>=2.13，与 Applio 3.7.1 锁定的 torch 2.11 存在上游硬冲突。',
  }),
  Object.freeze({
    id: /** @type {'song-applio'} */ ('song-applio'),
    label: '翻唱换声推理（Applio RVC）',
    description: '固定版本 Applio 3.7.1 RVC 换声、RMVPE 音高提取与 DSP 翻唱管线',
    pythonVersion: PY_VERSION,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'rvc', 'Applio', '.venv'),
    packages: SONG_APPLIO_EXTRAS,
    optionalPackages: Object.freeze({}),
    alignedSharedPackages: Object.freeze([]),
    upstreamRepo: APPLIO_REPO,
    upstreamCommit: APPLIO_COMMIT,
    requirementsFile: 'Applio/requirements.txt (trimmed via filterApplioRequirements)',
    isolationReason: '锁定 Applio 3.7.1（torch 2.11）上游依赖并与 song-separator（torch>=2.13）隔离；按需裁剪 WebUI/监控包瘦身 .venv。',
  }),
  Object.freeze({
    id: /** @type {'voice-edge'} */ ('voice-edge'),
    label: '语音合成（edge-tts）',
    description: '轻量独立 edge-tts 语音合成环境，解耦翻唱 RVC 重型依赖',
    pythonVersion: PY_VERSION,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'pyenv'),
    packages: Object.freeze([EDGE_TTS_PACKAGE]),
    optionalPackages: Object.freeze({}),
    alignedSharedPackages: Object.freeze([]),
    isolationReason: '零 PyTorch / MLX 依赖的极轻量语音环境，避免仅用语音时拉取 GB 级重型依赖；若已有含 edge_tts 的 Applio/.venv 则自动复用。',
  }),
])

/** @type {Readonly<Record<import('../../types/kith-core.d.ts').RuntimeVenvId, import('../../types/kith-core.d.ts').RuntimeVenvSpec>>} */
export const RUNTIME_VENVS_BY_ID = Object.freeze(
  /** @type {Record<import('../../types/kith-core.d.ts').RuntimeVenvId, import('../../types/kith-core.d.ts').RuntimeVenvSpec>} */ (
    Object.fromEntries(RUNTIME_VENV_SPECS.map((spec) => [spec.id, spec]))
  ),
)

/** @param {import('../../types/kith-core.d.ts').RuntimeVenvId} id */
export function getRuntimeVenvSpec(id) {
  return RUNTIME_VENVS_BY_ID[id]
}

/**
 * 安全缓存目录白名单元数据（仅含可安全重建的缓存/临时下载目录，绝不包含权重、venv 或数据库；供 M4-B 直接复用）。
 * @type {readonly import('../../types/kith-core.d.ts').SafeCacheDirSpec[]}
 */
export const SAFE_CACHE_DIRS = Object.freeze([
  Object.freeze({
    id: 'uv-cache',
    label: 'uv wheel 与包缓存',
    description: '全部托管 Python 环境共用的 uv 缓存目录（清理后仅在下次安装/修复时重新拉取）',
    safeToClear: true,
    envVar: 'KITH_UV_CACHE_DIR',
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'cache', 'uv'),
  }),
  Object.freeze({
    id: 'hf-cache',
    label: 'Hugging Face 下载缓存',
    description: 'Hugging Face Hub 共享缓存目录（不影响已落盘到 models/ 的模型权重）',
    safeToClear: true,
    envVar: 'KITH_HF_HOME',
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'cache', 'hf'),
  }),
  Object.freeze({
    id: 'mind-downloads',
    label: '心智模型临时下载目录',
    description: '本地小模型转 4 位前的临时官方原版权重下载目录',
    safeToClear: true,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'mind', 'downloads'),
  }),
  Object.freeze({
    id: 'rvc-cache',
    label: '翻唱运行时缓存',
    description: '翻唱管线生成的 matplotlib 配置与临时缓存目录',
    safeToClear: true,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'rvc', 'cache'),
  }),
  Object.freeze({
    id: 'rvc-downloads',
    label: '翻唱安装临时下载目录',
    description: '翻唱一键安装过程中的临时归档与裁剪清单目录',
    safeToClear: true,
    /** @param {string} [home] */
    defaultPath: (home = homedir()) => join(home, 'Kith', 'rvc', 'downloads'),
  }),
])

/** 聚合导出完整运行时清单对象，供诊断与自动化门禁统一读取。 */
export const RUNTIME_MANIFEST = Object.freeze({
  pythonVersion: PY_VERSION, uvVersion: UV_VERSION,
  mirrors: Object.freeze({ pypi: CN_PYPI, python: CN_PYTHON }),
  binaries: MANAGED_BINARIES, sharedAlignedPackages: SHARED_ALIGNED_PACKAGES,
  upstreamIsolationConflicts: UPSTREAM_ISOLATION_CONFLICTS,
  venvs: RUNTIME_VENV_SPECS, safeCacheDirs: SAFE_CACHE_DIRS,
})
