// 安装清单：从 core/runtime-manifest.js 单一真相源读取翻唱与语音包规格，避免跨模块硬编码。
// 供 song/studio（安装链）与 song/separator-env（判断环境完整度）共用，避免循环依赖。

import { EDGE_TTS_PACKAGE, SONG_APPLIO_EXTRAS, SONG_SEPARATOR_PACKAGES } from '../core/runtime-manifest.js'

export const MAC_STACK = {
  applioExtras: [...SONG_APPLIO_EXTRAS],
  // librosa 1.0 不再带 audioread，而 audio-separator 0.48 还在直接 import 它，所以显式补装
  separator: [...SONG_SEPARATOR_PACKAGES],
  // 向后兼容导出（单一真相源已归位至 src/core/runtime-manifest.js）
  edgeTts: EDGE_TTS_PACKAGE,
}

/** Applio/.venv 运行时不需要的 WebUI / 监控 / 实时采集包（仅 RVC 离线推理不需要它们）。 */
export const APPLIO_PRUNED_PACKAGES = new Set([
  'gradio',
  'gradio-client',
  'tensorboard',
  'pypresence',
  'uvicorn',
  'fastapi',
  'sounddevice',
  'webrtcvad-wheels',
])

/**
 * 过滤 Applio `requirements.txt`，移除 WebUI / TensorBoard / Discord RPC 等非推理依赖以瘦身 `.venv`。
 * @param {string} raw
 * @returns {string}
 */
export function filterApplioRequirements(raw) {
  const lines = String(raw || '').split(/\r?\n/)
  const out = []
  let skippingContinuation = false
  for (const line of lines) {
    if (skippingContinuation) {
      skippingContinuation = /\\\s*$/.test(line)
      continue
    }
    const code = line.replace(/#.*$/, '').trim()
    if (!code) {
      out.push(line)
      continue
    }
    const pkg = code.split(/[\s[=<>~!@;]/, 1)[0].toLowerCase().replace(/_/g, '-')
    if (APPLIO_PRUNED_PACKAGES.has(pkg)) {
      skippingContinuation = /\\\s*$/.test(line)
      continue
    }
    out.push(line)
  }
  return out.join('\n')
}
