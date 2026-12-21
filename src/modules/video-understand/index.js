// 内置模块：可复用视频理解（字幕直读 → 音轨 ASR → FFmpeg 抽帧 VLM）。
// 通过 api.use('video-understand') 暴露 understand / extractFrames 给生视频自检及后续平台模块复用。

import { createVideoUnderstandPipeline } from './pipeline.js'
import { extractFrames, parseSubtitleText } from './frames.js'

export { createVideoUnderstandPipeline, extractFrames, parseSubtitleText }

export default {
  id: 'video-understand',
  name: '视频理解',
  version: '1.0.0',
  tab: 'video',
  description: '三级渐进视频理解管线（字幕 → ASR → 抽帧 VLM），带内容哈希缓存与成本护栏',
  /** @param {import('../../../types/kith-features.d.ts').FeatureApi} api */
  setup(api) {
    const pipeline = createVideoUnderstandPipeline({
      cacheFile: api.dataDir('video-understand-cache.json'),
      getConfig: () => api.config(),
      ffmpegPath: () => api.core.media?.ffmpegPath?.() || '',
      ask: (opts) => api.ask(opts),
      log: api.log,
    })

    /** @type {{ access: 'panel' }} */
    const panelOnly = { access: 'panel' }

    api.route?.('/video/understand/status', async () => ({
      ok: true,
      ffmpegReady: Boolean(api.core.media?.ffmpegPath?.()),
      ...pipeline.stats(),
    }), panelOnly)

    api.route?.('/video/understand/cache/clear', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '清除缓存要用 POST 请求' }
      const { cleared } = pipeline.clearCache()
      return { ok: true, cleared, ...pipeline.stats(), message: `已清空 ${cleared} 条视频理解缓存` }
    }, panelOnly)

    return {
      understand: pipeline.understand,
      extractFrames: pipeline.extractFrames,
      clearCache: pipeline.clearCache,
      stats: pipeline.stats,
    }
  },
}
