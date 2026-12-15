import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paramOf } from '../src/mind/index.js'
import { createMindAdapter } from '../src/mind-adapter/index.js'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
const HOUR = 3_600_000
const DAY = 86_400_000

const OWNER = 'qq:1'
const FRIEND = 'qq:2'
const WIN_OWNER = 'qq:private:1'
const WIN_FRIEND = 'qq:private:2'
const WIN_GROUP = 'qq:group:9'
const WIN_GROUP_B = 'qq:group:8'

function makeAdapter(t, { answer = '{"episodes":[]}', cfg = {} } = {}) {
  let clock = T0
  const asks = []
  const a = createMindAdapter({
    memoryDb: true,
    getConfig: () => ({ ownerQQ: '1', ...cfg }),
    now: () => clock,
    random: () => 0.5,
    ask: async (req) => {
      asks.push(req)
      return typeof answer === 'function' ? answer(req) : answer
    },
  })
  a.mind.updateSettings({ 'identity.age': 18, 'identity.timezone': 'Asia/Shanghai' })
  t.after(() => a.close())
  return {
    a,
    m: a.mind,
    asks,
    now: () => clock,
    setNow: (v) => { clock = v },
    advance: (ms) => { clock += ms },
  }
}

// =========================================================================
// Task 1: 解封睡眠联想图谱（links）与 Top-2 clear 记忆 detail
// =========================================================================

test('Task 1：聊天 beforeTurn / compactRecall 正常触发 links 联想图谱召回，且遵守会话隐私边界', async (t) => {
  const { a, m } = makeAdapter(t)
  const mem = m.memory

  const epA = mem.insert({ at: T0 - HOUR, window: WIN_GROUP, gist: '上周去樱花公园野餐很开心', detail: '带了草莓三明治和抹茶蛋糕', kind: 'event', importance: 0.9 })
  const epB = mem.insert({ at: T0 - 2 * HOUR, window: WIN_GROUP, gist: '遇到一只粘人的三花猫蹭书包', detail: '三花猫一直蹭书包', kind: 'event', importance: 0.85 })
  const epOwnerSecret = mem.insert({ at: T0 - 2 * HOUR, window: WIN_OWNER, gist: '管理员私聊说其实不想去公园', kind: 'event', importance: 0.9 })
  const link = m._store.prep('INSERT INTO links (a, b, kind, weight) VALUES (?, ?, ?, ?)')
  link.run(epA, epB, 'followup', 0.9)
  link.run(epA, epOwnerSecret, 'similar', 0.95)

  const groupChat = { chatId: 'group:9', kind: 'group', groupId: '9' }
  await a.beforeTurn(groupChat, '樱花公园野餐', ['2'])
  const ctx = a.contextFor({ chat: groupChat })

  // 即使 beforeTurn 走 compactRecall，也应通过 links 联想到同群的 epB
  assert.match(ctx, /樱花公园野餐/)
  assert.match(ctx, /由此想到.*三花猫/)
  // 同时严格遵守隐私：管理员私聊记忆绝不通过联想漏入群聊
  assert.doesNotMatch(ctx, /其实不想去公园/)
})

test('Task 1：正常聊天召回对 Top-2 clear 直接命中记忆保留 detail 并保留 [id]，第 3 条保持精简 gist', async (t) => {
  const { a, m } = makeAdapter(t)
  const mem = m.memory

  const id1 = mem.insert({ at: T0 - 10 * 60_000, window: WIN_OWNER, gist: '周末露营计划第一件装备', detail: '详细细节甲：买了轻量化防雨天幕', kind: 'event', importance: 0.95 })
  const id2 = mem.insert({ at: T0 - 20 * 60_000, window: WIN_OWNER, gist: '周末露营计划第二件装备', detail: '详细细节乙：带了手冲磨豆机和炉头', kind: 'event', importance: 0.9 })
  const id3 = mem.insert({ at: T0 - 30 * 60_000, window: WIN_OWNER, gist: '周末露营计划第三件装备', detail: '详细细节丙：备用睡袋和头灯清单', kind: 'event', importance: 0.4 })

  const ownerChat = { chatId: 'private:1', kind: 'private', userId: '1' }
  await a.beforeTurn(ownerChat, '周末露营计划 装备', ['1'])
  const ctx = a.contextFor({ chat: ownerChat })

  // 全部三条都命中且带有 [id] 供 mind_recall_more 按需展开
  assert.ok(ctx.includes(`[${id1}]`))
  assert.ok(ctx.includes(`[${id2}]`))
  assert.ok(ctx.includes(`[${id3}]`))

  // Top-2 clear 直接命中保留 detail，第 3 条保持精简 gist 不展开 detail
  const detailHits = ['详细细节甲', '详细细节乙', '详细细节丙'].filter((d) => ctx.includes(d))
  assert.equal(detailHits.length, 2, `应恰好保留 Top-2 条 clear 记忆的 detail，实际命中：${detailHits.join(',')}`)
  assert.ok(ctx.includes('详细细节甲') && ctx.includes('详细细节乙'))
  assert.equal(ctx.includes('详细细节丙'), false)
})

// =========================================================================
// Task 2: life_threads 编码提取、自动完结、到期主动关心、三层隔离与冷却
// =========================================================================

test('Task 2：memory.proactiveFollowup 参数默认开启且有元数据定义', () => {
  const param = paramOf('memory.proactiveFollowup')
  assert.ok(param)
  assert.equal(param.group, 'memory')
  assert.equal(param.def, true)
})

test('Task 2：encodeBatch 自动提取 life_threads（校验发言者与三层作用域）并在有结果后自动 resolve', async (t) => {
  let mode = 'open'
  const { m, asks, advance } = makeAdapter(t, {
    answer: (req) => {
      if (req.scene !== 'record') return '{}'
      if (mode === 'open') {
        return JSON.stringify({
          episodes: [{ type: 'event', gist: '管理员说明天下午要研究生复试', importance: 0.8, who: [OWNER], about: OWNER, speaker: OWNER, sources: [1] }],
          threads: [
            { who: OWNER, topic: '研究生复试', detail: '明天下午三点线上面试', status: 'open', checkAfterHours: 24 },
            // 伪造一个没在本段发过言的人，必须被忽略
            { who: FRIEND, topic: '伪造线索', detail: '不应写入', status: 'open', checkAfterHours: 12 },
          ],
        })
      }
      return JSON.stringify({
        episodes: [],
        threads: [{ who: OWNER, topic: '研究生复试', detail: '复试顺利通过啦', status: 'done' }],
      })
    },
  })

  m.perceive({ window: WIN_OWNER, who: OWNER, text: '我明天下午三点研究生复试，有点紧张', msgId: 'th-1', at: T0 })
  await m.memory.encodeWindow(WIN_OWNER, { force: true })

  // encodeExtra 包含 threads 提示
  const recAsk = asks.find((x) => x.scene === 'record')
  assert.match(recAsk.system, /"threads"/)

  const openThreads = m.threads.list({ personId: OWNER, status: 'open' })
  assert.equal(openThreads.length, 1)
  assert.equal(openThreads[0].topic, '研究生复试')
  assert.equal(openThreads[0].detail, '明天下午三点线上面试')
  assert.equal(openThreads[0].scope, 'owner_private')
  assert.equal(openThreads[0].window, WIN_OWNER)
  assert.equal(openThreads[0].nextCheckAt, T0 + 24 * HOUR)
  // 未发言者的伪造线索不得写入
  assert.equal(m.threads.list({ personId: FRIEND }).length, 0)

  // 第二段对话提到已有结果（即使 episodes 为空，仅返回 threads 也应被接受并 resolve）
  advance(25 * HOUR)
  mode = 'done'
  m.perceive({ window: WIN_OWNER, who: OWNER, text: '复试顺利通过啦！', msgId: 'th-2', at: T0 + 25 * HOUR })
  await m.memory.encodeWindow(WIN_OWNER, { force: true })

  assert.equal(m.threads.list({ personId: OWNER, status: 'open' }).length, 0)
  const doneThreads = m.threads.list({ personId: OWNER, status: 'done' })
  assert.equal(doneThreads.length, 1)
  assert.equal(doneThreads[0].detail, '复试顺利通过啦')
})

test('Task 2：到期 life_threads 无需关键词即可进入工作记忆与 contextFor，且严格三层隐私隔离、支持开关与问后冷却', async (t) => {
  const { a, m, advance } = makeAdapter(t)
  m.notePerson(FRIEND, { name: '小北' })

  // 写入 3 条不同作用域的到期线索
  m.threads.upsert({
    personId: OWNER,
    topic: '管理员体检报告',
    detail: '周五下午出结果',
    scope: 'owner_private',
    window: WIN_OWNER,
    nextCheckAt: T0 + 12 * HOUR,
  })
  m.threads.upsert({
    personId: FRIEND,
    topic: '小北私聊科目三考试',
    detail: '周六早上考路考',
    scope: 'person_private',
    window: WIN_FRIEND,
    nextCheckAt: T0 + 12 * HOUR,
  })
  m.threads.upsert({
    personId: FRIEND,
    topic: '群9周末排位上分',
    detail: '冲击钻石段位',
    scope: 'group',
    window: WIN_GROUP,
    nextCheckAt: T0 + 12 * HOUR,
  })

  // 1) 未到期前不注入
  const beforeDue = await m.memory.workingMemory({ cue: '早安', window: WIN_OWNER, people: [OWNER] })
  assert.doesNotMatch(beforeDue.text, /管理员体检报告/)

  // 推进 13 小时使三条线索均到期
  advance(13 * HOUR)

  // 2) 管理员私聊：无需提「体检」关键词，仅发「早安」即可主动注入到期线索，且上下文引导允许自然顺口关心
  const ownerChat = { chatId: 'private:1', kind: 'private', userId: '1' }
  await a.beforeTurn(ownerChat, '早安', ['1'])
  const ownerCtx = a.contextFor({ chat: ownerChat })
  assert.match(ownerCtx, /管理员体检报告/)
  assert.match(ownerCtx, /顺口自然关心一句进展/)
  assert.doesNotMatch(ownerCtx, /只有这轮聊到才自然提/)

  // 3) 严格三层隐私隔离：
  // 3a) 群聊 9（管理员与小北都在场）：只能看到群 9 的线索，管理员私聊线索与小北私聊线索严格 0 泄露
  const groupChat = { chatId: 'group:9', kind: 'group', groupId: '9' }
  await a.beforeTurn(groupChat, '大家好', ['1', '2'])
  const groupCtx = a.contextFor({ chat: groupChat })
  assert.match(groupCtx, /群9周末排位上分/)
  assert.doesNotMatch(groupCtx, /管理员体检报告/, '管理员私聊线索绝不可漏入群聊')
  assert.doesNotMatch(groupCtx, /小北私聊科目三考试/, '好友私聊线索绝不可漏入群聊')

  // 3b) 另一个群 8：看不到群 9 的线索，也看不到任何私聊线索
  const groupB = { chatId: 'group:8', kind: 'group', groupId: '8' }
  await a.beforeTurn(groupB, '在吗', ['2'])
  const groupBCtx = a.contextFor({ chat: groupB })
  assert.doesNotMatch(groupBCtx, /群9周末排位上分|小北私聊科目三考试|管理员体检报告/)

  // 3c) 好友私聊：能看到好友私聊线索，绝不泄露管理员私聊线索，也不混入群内线索
  const friendChat = { chatId: 'private:2', kind: 'private', userId: '2' }
  await a.beforeTurn(friendChat, '在干嘛呢', ['2'])
  const friendCtx = a.contextFor({ chat: friendChat })
  assert.match(friendCtx, /小北私聊科目三考试/)
  assert.doesNotMatch(friendCtx, /管理员体检报告/)
  assert.doesNotMatch(friendCtx, /群9周末排位上分/, '群内线索不得混入私聊窗口')

  // 3d) 管理员在群聊 9 产生的群线索仅在群聊 9 出现，不混入管理员私聊或其他群
  m.threads.upsert({
    personId: OWNER,
    topic: '群9组织桌游局',
    detail: '周日下午两局',
    scope: 'group',
    window: WIN_GROUP,
    nextCheckAt: T0 + 12 * HOUR,
  })
  assert.match((await m.memory.workingMemory({ cue: '哈喽', window: WIN_GROUP, people: [OWNER] })).text, /群9组织桌游局/)
  assert.doesNotMatch((await m.memory.workingMemory({ cue: '早安', window: WIN_OWNER, people: [OWNER] })).text, /群9组织桌游局/)
  assert.doesNotMatch((await m.memory.workingMemory({ cue: '哈喽', window: WIN_GROUP_B, people: [OWNER] })).text, /群9组织桌游局/)

  // 3e) 大量无关用户的到期线索不会挤占（饿死）当前聊天对象的到期线索
  for (let i = 0; i < 35; i++) {
    m.threads.upsert({
      personId: `qq:900${i}`,
      topic: `无关用户线索${i}`,
      scope: 'person_private',
      window: `qq:private:900${i}`,
      nextCheckAt: T0 + i * 1000,
    })
  }
  assert.match((await m.memory.workingMemory({ cue: '早安', window: WIN_OWNER, people: [OWNER] })).text, /管理员体检报告/)

  // 4) proactiveFollowup: false 时彻底关闭主动关心
  m.updateSettings({ 'memory.proactiveFollowup': false })
  const disabledWm = await m.memory.workingMemory({ cue: '早安', window: WIN_OWNER, people: [OWNER] })
  assert.doesNotMatch(disabledWm.text, /管理员体检报告/)
  m.updateSettings({ 'memory.proactiveFollowup': true })

  // 5) noteSaid 问过后自动 markAsked 并推迟 48 小时 + 24h 冷却，连续下一轮不重复追问
  m.perceive({ window: WIN_OWNER, who: OWNER, text: '早安', msgId: 'o-1', at: T0 + 13 * HOUR })
  await m.memory.workingMemory({ cue: '早安', window: WIN_OWNER, people: [OWNER] })
  // 无关回复不触发 markAsked
  m.said({ window: WIN_OWNER, text: '早安呀，今天天气不错。', msgId: 's-1', at: T0 + 13 * HOUR + 1000 })
  assert.equal(m.threads.list({ personId: OWNER }).find((x) => x.topic === '管理员体检报告')?.lastAskedAt, null)
  // 自然关心到该主题 → 自动 markAsked 推迟下次检查
  m.said({ window: WIN_OWNER, text: '早安呀，对了你的体检报告结果出来了吗？', msgId: 's-2', at: T0 + 13 * HOUR + 2000 })
  const afterAsked = m.threads.list({ personId: OWNER }).find((x) => x.topic === '管理员体检报告')
  assert.ok(afterAsked?.lastAskedAt != null, '问过后应记录 lastAskedAt')
  assert.ok((afterAsked?.nextCheckAt ?? 0) >= T0 + 13 * HOUR + 48 * HOUR, '问过后应推迟下次提醒约 48 小时')

  // 紧接着下一轮 & 24 小时内都不再重复注入
  const nextTurn = await m.memory.workingMemory({ cue: '中午吃啥', window: WIN_OWNER, people: [OWNER] })
  assert.doesNotMatch(nextTurn.text, /管理员体检报告/)
  advance(20 * HOUR)
  const withinCooldown = await m.memory.workingMemory({ cue: '下午好', window: WIN_OWNER, people: [OWNER] })
  assert.doesNotMatch(withinCooldown.text, /管理员体检报告/)
})
