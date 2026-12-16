import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createVisualMemoryRecorder, parseVisualSummary } from '../../src/chat/visual-memory.js'

const silentLog = { debug() {}, warn() {}, info() {}, error() {} }
const BIG_B64 = Buffer.alloc(4096, 65).toString('base64')
const TINY_B64 = Buffer.alloc(200, 65).toString('base64')

function makeRecorder(overrides = {}) {
  /** @type {Array<Record<string, unknown>>} */
  const saved = []
  /** @type {Array<Record<string, unknown>>} */
  const askCalls = []
  let todayCount = overrides.todayCount ?? 0
  const cfg = overrides.cfg || { debug: false, dryRun: false, mind: { visualMemoryDailyCap: 30 } }
  const mind = overrides.mind !== undefined ? overrides.mind : {
    visualCountToday: () => todayCount,
    recordVisual: (arg) => {
      saved.push(arg)
      todayCount++
      return arg
    },
  }
  const recorder = createVisualMemoryRecorder({
    dsh: { get: () => undefined },
    getConfig: () => cfg,
    getMind: () => mind,
    log: silentLog,
    canUnderstandFn: overrides.canUnderstandFn || (async () => true),
    askModelFn: overrides.askModelFn || (async (_dsh, opts) => {
      askCalls.push(opts)
      return '{"summary":"一只橘猫趴在窗台晒太阳","tags":["橘猫","窗台","晒太阳"]}'
    }),
    now: overrides.now || (() => 1_700_000_000_000),
  })
  return { recorder, saved, askCalls, getTodayCount: () => todayCount }
}

describe('后台视觉记忆沉淀 (visual-memory)', () => {
  it('parseVisualSummary 兼容标准 JSON、围栏 JSON 与纯文本降级', () => {
    assert.deepEqual(
      parseVisualSummary('{"summary":"桌上有两杯冰美式","tags":["咖啡","冰美式","咖啡"]}'),
      { summary: '桌上有两杯冰美式', tags: ['咖啡', '冰美式'] },
    )
    assert.deepEqual(
      parseVisualSummary('```json\n{"summary":"海边日落","tags":["海边","日落"]}\n```'),
      { summary: '海边日落', tags: ['海边', '日落'] },
    )
    assert.deepEqual(
      parseVisualSummary('傍晚街道上的霓虹灯招牌'),
      { summary: '傍晚街道上的霓虹灯招牌', tags: [] },
    )
    assert.equal(parseVisualSummary('   '), null)
  })

  it('过滤表情包、过小图片与短期重复 URL，避免白白消耗每日额度', async () => {
    const { recorder, saved, askCalls } = makeRecorder()

    // 表情包跳过
    assert.equal(await recorder.recordTurnAsync({
      chatId: 'private:100', userId: '100', mediaKind: 'image',
      images: [{ data: BIG_B64, mediaType: 'image/png', isSticker: true, bytes: 4096 }],
    }), false)

    // 过小图标跳过
    assert.equal(await recorder.recordTurnAsync({
      chatId: 'private:100', userId: '100', mediaKind: 'image',
      images: [{ data: TINY_B64, mediaType: 'image/png', bytes: 200 }],
    }), false)

    assert.equal(askCalls.length, 0)
    assert.equal(saved.length, 0)

    // 正常照片首次写入成功
    assert.equal(await recorder.recordTurnAsync({
      chatId: 'private:100', userId: '100', messageId: 'm1', mediaKind: 'image',
      images: [{ data: BIG_B64, mediaType: 'image/jpeg', url: 'https://img.example.com/cat.jpg', bytes: 4096 }],
    }), true)
    assert.equal(saved.length, 1)
    assert.equal(saved[0].mediaKind, 'image')
    assert.equal(saved[0].summary, '一只橘猫趴在窗台晒太阳')
    assert.deepEqual(saved[0].tags, ['橘猫', '窗台', '晒太阳'])

    // 短期内重复 URL 自动去重
    assert.equal(await recorder.recordTurnAsync({
      chatId: 'private:100', userId: '100', messageId: 'm2', mediaKind: 'image',
      images: [{ data: BIG_B64, mediaType: 'image/jpeg', url: 'https://img.example.com/cat.jpg', bytes: 4096 }],
    }), false)
    assert.equal(saved.length, 1)
  })

  it('多图连发在单轮合并为 1 条视觉记忆，且严格遵守 visualMemoryDailyCap 每日上限与 0 关闭开关', async () => {
    // 0 关闭后台写入
    const disabled = makeRecorder({ cfg: { mind: { visualMemoryDailyCap: 0 } } })
    assert.equal(await disabled.recorder.recordTurnAsync({
      chatId: 'private:100', userId: '100', mediaKind: 'image',
      images: [{ data: BIG_B64, mediaType: 'image/jpeg', bytes: 4096 }],
    }), false)
    assert.equal(disabled.askCalls.length, 0)

    // 单轮 5 张照片合并为 1 条（最多传 3 张给视觉模型），且每日上限 1 条并发不超额
    const capped = makeRecorder({
      cfg: { mind: { visualMemoryDailyCap: 1 } },
      askModelFn: async (_dsh, opts) => {
        await new Promise((r) => setTimeout(r, 15))
        return `{"summary":"共看了${opts.images.length}张风景照","tags":["风景","旅行"]}`
      },
    })
    const fivePhotos = Array.from({ length: 5 }, (_, i) => ({
      data: BIG_B64, mediaType: 'image/jpeg', url: `https://img.example.com/p${i}.jpg`, bytes: 4096,
    }))
    const [r1, r2] = await Promise.all([
      capped.recorder.recordTurnAsync({ chatId: 'private:100', userId: '100', mediaKind: 'image', images: fivePhotos }),
      capped.recorder.recordTurnAsync({ chatId: 'group:200', userId: '101', mediaKind: 'image', images: [{ data: BIG_B64, mediaType: 'image/jpeg', url: 'https://img.example.com/g1.jpg', bytes: 4096 }] }),
    ])
    assert.equal(r1, true)
    assert.equal(r2, false, '达到每日上限 1 条后并发请求不得超额写入')
    assert.equal(capped.saved.length, 1)
    assert.equal(capped.saved[0].summary, '共看了3张风景照')
  })

  it('understandImages 支持 QQ 空间动态配图理解并写入作用域隔离的 qzone_image 记忆', async () => {
    const { recorder, saved } = makeRecorder()
    const res = await recorder.understandImages({
      images: [{ data: BIG_B64, mediaType: 'image/jpeg', url: 'https://qzone.example.com/1.jpg' }],
      context: '小红发的空间说说：今天去吃火锅啦',
      window: 'private:20001',
      who: '20001',
      mediaKind: 'qzone_image',
      recordVisual: true,
    })
    assert.equal(res.ok, true)
    assert.equal(res.saved, true)
    assert.equal(saved.length, 1)
    assert.equal(saved[0].window, 'private:20001')
    assert.equal(saved[0].mediaKind, 'qzone_image')

    // 无视觉模型时优雅降级返回 ok: false
    const noVision = makeRecorder({ canUnderstandFn: async () => false })
    const res2 = await noVision.recorder.understandImages({
      images: [{ data: BIG_B64, mediaType: 'image/jpeg' }],
      window: 'private:20001',
    })
    assert.equal(res2.ok, false)
    assert.equal(noVision.saved.length, 0)
  })
})
