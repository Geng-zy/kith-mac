import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createMind } from '../../src/mind/index.js'
import { createMindAdapter } from '../../src/mind-adapter/index.js'

const silentLog = { info() {}, warn() {}, debug() {}, error() {} }

describe('心智工作记忆视觉召回与严格窗口隐私隔离', () => {
  it('同窗口召回【之前看过的图/视频】，按关键词优先且限 3 条，无视觉记忆时零输出', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kith-wm-vis-'))
    const nowAt = 1_730_000_000_000
    const mind = createMind({ dir, log: silentLog, now: () => nowAt })
    try {
      mind.setOwner('qq:owner1', '管理员')
      mind.notePerson('qq:1001', { name: '小美' })
      mind.notePerson('qq:2002', { name: '阿强' })

      // 管理员私聊中的私密图片记忆
      mind.visual.add({
        window: 'qq:private:owner1',
        who: 'qq:owner1',
        mediaKind: 'image',
        summary: '管理员的银行卡账单和家庭住址截图',
        tags: ['账单', '住址'],
        at: nowAt - 10 * 60_000,
      })

      // 好友小美私聊里的 4 条视觉记忆（含图片、短视频、空间配图）
      mind.visual.add({
        window: 'qq:private:1001',
        who: 'qq:1001',
        mediaKind: 'image',
        summary: '一只橘猫趴在窗台打盹',
        tags: ['橘猫', '窗台'],
        at: nowAt - 3 * 86_400_000,
      })
      mind.visual.add({
        window: 'qq:private:1001',
        who: 'qq:1001',
        mediaKind: 'video',
        summary: '公园里小狗接飞盘的短视频',
        tags: ['小狗', '飞盘'],
        at: nowAt - 2 * 3600_000,
      })
      mind.visual.add({
        window: 'qq:private:1001',
        who: 'qq:1001',
        mediaKind: 'qzone_image',
        summary: '海边日落和一盘海鲜大餐',
        tags: ['海边', '海鲜'],
        at: nowAt - 30 * 60_000,
      })
      mind.visual.add({
        window: 'qq:private:1001',
        who: 'qq:1001',
        mediaKind: 'image',
        summary: '桌上的抹茶拿铁和书本',
        tags: ['抹茶', '咖啡'],
        at: nowAt - 2 * 60_000,
      })

      // 1) 同窗口按关键词检索：橘猫排最前，总计最多 3 条，包含相对时间与媒体类型
      const wmFriend = await mind.memory.workingMemory({
        window: 'qq:private:1001',
        cue: '你记得我之前发的橘猫吗',
        people: ['qq:1001'],
      })
      assert.match(wmFriend.text, /【之前看过的图\/视频】/)
      assert.match(wmFriend.text, /橘猫趴在窗台打盹/)
      assert.match(wmFriend.text, /3天前 小美的图片：一只橘猫趴在窗台打盹/)
      assert.match(wmFriend.text, /刚刚 小美的图片：桌上的抹茶拿铁和书本/)
      assert.match(wmFriend.text, /30分钟前 小美的空间配图：海边日落和一盘海鲜大餐/)
      const visualBlock = wmFriend.text.split('【之前看过的图/视频】\n')[1].split('\n【')[0]
      assert.equal(visualBlock.split('\n').filter((l) => l.startsWith('- ')).length, 3, '最多注入 3 条视觉记忆')
      // 严禁泄露管理员私聊图片
      assert.equal(wmFriend.text.includes('银行卡'), false)
      assert.equal(wmFriend.text.includes('家庭住址'), false)

      // 2) 群聊严格隔离：哪怕提问含精确关键词，也不能泄露管理员或小美的私聊视觉记忆
      const wmGroup = await mind.memory.workingMemory({
        window: 'qq:group:999',
        cue: '银行卡 住址 橘猫 海鲜',
        people: ['qq:1001', 'qq:2002'],
      })
      assert.equal(wmGroup.text.includes('【之前看过的图/视频】'), false, '无视觉记忆的群窗口应零额外输出')
      assert.equal(wmGroup.text.includes('银行卡'), false)
      assert.equal(wmGroup.text.includes('橘猫'), false)

      // 3) 他人私聊严格隔离：阿强私聊看不到小美和管理员的视觉记忆
      const wmOther = await mind.memory.workingMemory({
        window: 'qq:private:2002',
        cue: '银行卡 橘猫 海鲜',
        people: ['qq:2002'],
      })
      assert.equal(wmOther.text.includes('【之前看过的图/视频】'), false)
      assert.equal(wmOther.text.includes('银行卡'), false)
      assert.equal(wmOther.text.includes('海鲜'), false)
    } finally {
      mind.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('mind-adapter 的 visualCountToday、recordVisual 与 resetMemory 端到端闭环', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kith-adapter-vis-'))
    const nowAt = 1_730_000_000_000
    const adapter = createMindAdapter({
      dir,
      getConfig: () => ({ enabled: true, debug: false, ownerQQ: '10000', ownerName: '管理员', mind: { visualMemoryDailyCap: 30 } }),
      log: silentLog,
      now: () => nowAt,
    })
    try {
      assert.equal(adapter.visualCountToday(), 0)
      adapter.perceive({ chatId: 'private:20001', kind: 'private', userId: '20001', nickname: '小花', text: '[图片]', messageId: 'm-101' })
      const added = adapter.recordVisual({
        chatId: 'private:20001',
        userId: '20001',
        mediaKind: 'image',
        summary: '阳台盛开的向日葵',
        tags: ['向日葵', '阳台'],
        messageId: 'm-101',
      })
      assert.ok(added)
      assert.equal(added.window, 'qq:private:20001')
      assert.ok(added.perceptionId && added.perceptionId > 0)
      assert.equal(adapter.visualCountToday(), 1)

      // 设「不再记他」后既阻止新写入，也对已存在记录在 workingMemory 中屏蔽
      adapter.mind.visual.add({
        window: 'qq:group:777',
        who: 'qq:30001',
        mediaKind: 'image',
        summary: '被屏蔽用户的旧群聊图片',
        tags: ['旧图'],
        at: nowAt - 60_000,
      })
      const stopRes = adapter.forgetPerson('qq:30001', 'stop')
      assert.equal(stopRes.ok, true)
      const blocked = adapter.recordVisual({
        chatId: 'private:30001',
        userId: '30001',
        mediaKind: 'image',
        summary: '不应记下',
        tags: ['忽略'],
      })
      assert.equal(blocked, null)
      const wmMasked = await adapter.mind.memory.workingMemory({ window: 'qq:group:777', cue: '旧图' })
      assert.equal(wmMasked.text.includes('被屏蔽用户的旧群聊图片'), false)

      // 彻底忘掉一个人时同步清理 visual_memories
      adapter.forgetPerson('qq:30001', 'delete')
      assert.deepEqual(adapter.mind.visual.recent({ window: 'qq:group:777', limit: 10 }), [])
      assert.equal(adapter.visualCountToday(), 1)

      // resetMemory 清空视觉记忆
      adapter.resetMemory()
      assert.equal(adapter.visualCountToday(), 0)
    } finally {
      adapter.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
