import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULTS, normalize } from '../../src/core/config.js'
import { createMind } from '../../src/mind/index.js'

const silentLog = { info() {}, warn() {}, debug() {}, error() {} }

function makeMind(nowFn = () => 1_700_000_000_000) {
  const dir = mkdtempSync(join(tmpdir(), 'kith-visual-store-'))
  const mind = createMind({ dir, log: silentLog, now: nowFn })
  return {
    mind,
    cleanup() {
      mind.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

describe('mind.visualMemoryDailyCap 配置与 mind.visual 存储查询', () => {
  it('默认 mind.visualMemoryDailyCap 为 30，支持 0..200 整数夹紧', () => {
    assert.equal(DEFAULTS.mind.visualMemoryDailyCap, 30)
    assert.equal(normalize({}).mind.visualMemoryDailyCap, 30)
    assert.equal(normalize({ mind: { visualMemoryDailyCap: 0 } }).mind.visualMemoryDailyCap, 0)
    assert.equal(normalize({ mind: { visualMemoryDailyCap: -10 } }).mind.visualMemoryDailyCap, 0)
    assert.equal(normalize({ mind: { visualMemoryDailyCap: 999 } }).mind.visualMemoryDailyCap, 200)
    assert.equal(normalize({ mind: { visualMemoryDailyCap: 42.6 } }).mind.visualMemoryDailyCap, 43)
    assert.equal(normalize({ mind: { visualMemoryDailyCap: 'not-a-num' } }).mind.visualMemoryDailyCap, 30)
  })

  it('visual.countSince 按时间边界精确统计每日写入条数', () => {
    const { mind, cleanup } = makeMind()
    try {
      const dayStart = 1_700_000_000_000
      mind.visual.add({ window: 'private:100', who: '100', mediaKind: 'image', summary: '昨天的海边照片', tags: ['海边'], at: dayStart - 1 })
      mind.visual.add({ window: 'private:100', who: '100', mediaKind: 'image', summary: '今天的猫咪照片', tags: ['猫'], at: dayStart })
      mind.visual.add({ window: 'group:200', who: '101', mediaKind: 'video', summary: '群里发的滑板短视频', tags: ['滑板'], at: dayStart + 5000 })
      assert.equal(mind.visual.countSince(dayStart), 2)
      assert.equal(mind.visual.countSince(dayStart + 1), 1)
      assert.equal(mind.visual.countSince(dayStart + 6000), 0)
      assert.equal(mind.visual.countSince(Number.NaN), 0)
    } finally {
      cleanup()
    }
  })

  it('visual.searchForWindow 严格限定当前 window 且优先命中标签与正文关键词', () => {
    const { mind, cleanup } = makeMind()
    try {
      const t0 = 1_700_000_000_000
      mind.visual.add({ window: 'private:owner', who: 'owner', mediaKind: 'image', summary: '管理员的体检报告和家庭住址', tags: ['体检', '隐私'], at: t0 + 500 })
      mind.visual.add({ window: 'private:friendA', who: 'friendA', mediaKind: 'image', summary: '一只橘猫趴在键盘上睡觉', tags: ['橘猫', '键盘'], at: t0 + 100 })
      mind.visual.add({ window: 'private:friendA', who: 'friendA', mediaKind: 'image', summary: '晚上煮了一碗牛肉面', tags: ['牛肉面', '夜宵'], at: t0 + 200 })
      mind.visual.add({ window: 'private:friendA', who: 'friendA', mediaKind: 'video', summary: '阳台夕阳和晚霞的延时视频', tags: ['夕阳', '晚霞'], at: t0 + 300 })
      mind.visual.add({ window: 'group:999', who: 'friendB', mediaKind: 'image', summary: '群里的游戏结算截图', tags: ['游戏'], at: t0 + 400 })

      // 严格不跨窗：群聊和好友私聊都绝不能查到管理员私聊的视觉记忆
      const groupHits = mind.visual.searchForWindow('group:999', ['体检', '隐私', '橘猫'], 5)
      assert.equal(groupHits.length, 1)
      assert.equal(groupHits[0].window, 'group:999')
      assert.equal(groupHits.some((r) => r.summary.includes('体检')), false)

      // 空 window 直接返回空数组
      assert.deepEqual(mind.visual.searchForWindow('', ['橘猫'], 5), [])

      // 关键词命中排在最前（即使橘猫比夕阳更早）
      const friendHits = mind.visual.searchForWindow('private:friendA', ['橘猫', '睡觉'], 2)
      assert.equal(friendHits.length, 2)
      assert.match(friendHits[0].summary, /橘猫/)
      assert.match(friendHits[1].summary, /夕阳/) // 未命中项按最近补齐

      // matchOnly 只返回关键词命中的条目
      const onlyMatched = mind.visual.searchForWindow('private:friendA', ['牛肉面'], 3, { matchOnly: true })
      assert.equal(onlyMatched.length, 1)
      assert.match(onlyMatched[0].summary, /牛肉面/)
      assert.deepEqual(mind.visual.searchForWindow('private:friendA', ['不存在的词'], 3, { matchOnly: true }), [])
    } finally {
      cleanup()
    }
  })

  it('mind.resetMemory 清空 visual_memories 且 perceptionIdFor 可关联感知记录', () => {
    const { mind, cleanup } = makeMind()
    try {
      const ok = mind.perceive({ window: 'private:100', who: '100', text: '[图片]', msgId: 'm-vis-1', at: 1_700_000_100_000 })
      assert.equal(ok, true)
      const pid = mind.perceptionIdFor('private:100', 'm-vis-1')
      assert.equal(typeof pid, 'number')
      assert.ok(pid && pid > 0)
      assert.equal(mind.perceptionIdFor('private:100', 'missing'), null)

      mind.visual.add({ perceptionId: pid, window: 'private:100', who: '100', mediaKind: 'image', summary: '书桌上的咖啡杯', tags: ['咖啡'], at: 1_700_000_100_000 })
      assert.equal(mind.visual.forPerception(pid).length, 1)
      assert.equal(mind.visual.countSince(0), 1)

      mind.resetMemory({ preservePersona: true, preserveSettings: true })
      assert.equal(mind.visual.countSince(0), 0)
      assert.deepEqual(mind.visual.recent({ window: 'private:100', limit: 10 }), [])
    } finally {
      cleanup()
    }
  })
})
