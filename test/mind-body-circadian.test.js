// M2-C1 接缝单测：
// 1. Task 0 边界收紧（ownerOnly 计划不流入非 reach_owner offer；offers.js 24h 日志新鲜度窗口）
// 2. Task 1 拟人作息节律（周末顺延 weekendShiftHours、午后小憩 napEnabled 且不触发整夜 sleep、非管理员活跃对话短 stayUp、自然醒/被叫醒与时段氛围）
// 3. Task 2 拟人自主饮食（按时段+人格口味生成具体饮食并写入记忆与 mind.journal，保留手动/投喂优先级）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMind, paramOf } from '../src/mind/index.js'
import { createMindAdapter } from '../src/mind-adapter/index.js'

const H = 3_600_000
const MIN = 60_000
const OWNER = 'qq:1'
const FRIEND = 'qq:2'
const WIN_OWNER = 'qq:private:1'

// 2026-11-10 是周二，上海 08:00（UTC 00:00）
const TUE_0800 = Date.UTC(2026, 10, 10, 0, 0, 0)
// 2026-11-13 是周五，上海 08:00（UTC 00:00）
const FRI_0800 = Date.UTC(2026, 10, 13, 0, 0, 0)
// 2026-11-14 是周六，上海 08:00（UTC 00:00）
const SAT_0800 = Date.UTC(2026, 10, 14, 0, 0, 0)

function makeMind(t, { at = TUE_0800, random = () => 0.5, settings = {}, model } = {}) {
  let clock = at
  const m = createMind({ memoryDb: true, ownerId: OWNER, now: () => clock, random, model })
  if (Object.keys(settings).length) m.updateSettings(settings)
  t.after(() => m.close())
  return {
    m,
    now: () => clock,
    setNow: (v) => { clock = v },
    advance: (ms) => { clock += ms },
  }
}

function makeAdapter(t, { at = TUE_0800, random = () => 0.5, ask, localModel, deliver = () => true } = {}) {
  let clock = at
  const sent = []
  const a = createMindAdapter({
    memoryDb: true,
    getConfig: () => ({ ownerQQ: '1', freedom: false }),
    now: () => clock,
    random,
    localModel,
    reachOut: async (o) => {
      sent.push(o)
      return deliver(o)
    },
    ask: ask || (async () => '{"episodes":[]}'),
  })
  a.mind.updateSettings({ 'motivation.quietHours': '' })
  t.after(() => a.close())
  return {
    a,
    sent,
    now: () => clock,
    setNow: (v) => { clock = v },
    advance: (ms) => { clock += ms },
  }
}

// =========================================================================
// Task 0: M2-B2 复核边界收紧
// =========================================================================

test('Task 0.1：涉管理员或源自管理员私密回忆的计划标为 ownerOnly，仅透传 reach_owner，不流入外部模块 offer', async (t) => {
  const { m } = makeMind(t)
  let artWants = null
  let ownerWants = null
  m.motivation.offer({
    id: 'art',
    label: '画画',
    keywords: ['画'],
    run: async ({ wants }) => {
      artWants = wants
      return { ok: true }
    },
  })
  m.motivation.offer({
    id: 'reach_owner',
    label: '找管理员说话',
    keywords: ['管理员'],
    run: async ({ wants }) => {
      ownerWants = wants
      return { ok: true }
    },
  })

  // (a) 内心活动产出涉及管理员且包含「画」字的找管理员计划 → shareable=true 且 ownerOnly=true
  m.inner.connect({
    local: { chat: async () => '念头：突然想起画画的新想法\n打算：想找管理员聊聊画画的事\n深想：否' },
  })
  await m.inner.step()
  const ownerChatWant = m.motivation.state().wants.find((w) => w.text.includes('找管理员聊聊画画'))
  assert.equal(ownerChatWant?.shareable, true)
  assert.equal(ownerChatWant?.ownerOnly, true)

  // (b) 外部模块 offer（art）即使关键词命中「画」，也不得收到 ownerOnly 计划；普通公开计划正常收到
  m.motivation.want('画一张秋天的落叶插画', { strength: 0.7, internal: true, shareable: true })
  await m.motivation.act('art')
  assert.deepEqual(artWants, ['画一张秋天的落叶插画'], '外部模块 offer 不得收到 ownerOnly 计划')

  // (c) reach_owner 正常收到 ownerOnly 计划
  await m.motivation.act('reach_owner')
  assert.deepEqual(ownerWants, ['想找管理员聊聊画画的事'])

  // (d) 源自管理员私密回忆的非找管理员计划（hitRecalledOwner）不得标为 shareable，且不得流入外部 offer
  const { m: m2 } = makeMind(t)
  let artWants2 = null
  m2.motivation.offer({
    id: 'art',
    label: '画画',
    keywords: ['画'],
    run: async ({ wants }) => {
      artWants2 = wants
      return { ok: true }
    },
  })
  m2.perceive({ window: WIN_OWNER, who: OWNER, name: '管理员', text: '我私下最喜欢看紫色极光海边小屋', at: TUE_0800 - 5 * MIN })
  m2.memory.insert({
    at: TUE_0800 - 2 * H,
    window: WIN_OWNER,
    gist: '管理员私聊说自己最喜欢紫色极光海边小屋',
    kind: 'event',
    importance: 0.8,
  })
  m2.inner.connect({
    local: { chat: async () => '念头：突然想到海边极光\n打算：画一幅紫色极光海边小屋的画\n深想：否' },
  })
  await m2.inner.step()
  const recalledWant = m2.motivation.state().wants.find((w) => w.text.includes('紫色极光海边小屋'))
  assert.ok(recalledWant, '计划已记录为内部打算')
  assert.equal(Boolean(recalledWant.shareable), false, '源自管理员私密回忆的非找管理员计划不得标为 shareable')
  await m2.motivation.act('art')
  assert.deepEqual(artWants2, [], '源自管理员私密回忆的计划不得透传给外部模块 offer')
})

test('Task 0.2：reach_owner 读取未分享日志限定 24 小时新鲜度窗口，过滤过期旧日志', async (t) => {
  const { a, sent } = makeAdapter(t, { at: TUE_0800 + 6 * H }) // 14:00
  // 写入一条 30 小时前的过期未分享日志
  a.mind.journal.add({
    kind: 'dream',
    text: '梦见三十小时前的古老风车',
    visibility: 'shareable',
    at: TUE_0800 + 6 * H - 30 * H,
  })

  const res1 = await a.runAction('reach_owner')
  assert.equal(res1.ok, true)
  assert.equal(sent.length, 1)
  assert.doesNotMatch(sent[0].note, /古老风车/, '超过 24 小时的过期未分享日志不得冒出来分享')

  // 写入一条 6 小时内的新鲜未分享日志 → 应被正常挑选并标记已分享
  const { a: a2, sent: sent2 } = makeAdapter(t, { at: TUE_0800 + 6 * H })
  a2.mind.journal.add({
    kind: 'dream',
    text: '梦见清晨在云海里划船',
    visibility: 'shareable',
    at: TUE_0800 + 6 * H - 6 * H,
  })
  const res2 = await a2.runAction('reach_owner')
  assert.equal(res2.ok, true)
  assert.match(sent2[0].note, /云海里划船/, '24 小时内的新鲜日志应正常分享')
})

// =========================================================================
// Task 1: 拟人作息节律（周末顺延 / 午后小憩 / 活跃群聊短 stayUp / 时段氛围与自然醒）
// =========================================================================

test('Task 1.1：新增作息参数 body.weekendShiftHours 与 body.napEnabled 默认值及边界完整', () => {
  const shift = paramOf('body.weekendShiftHours')
  assert.ok(shift, 'body.weekendShiftHours 必须存在')
  assert.equal(shift.group, 'body')
  assert.equal(shift.def, 1)
  assert.equal(shift.min, 0)
  assert.equal(shift.max, 3)
  assert.equal(shift.step, 0.5)

  const nap = paramOf('body.napEnabled')
  assert.ok(nap, 'body.napEnabled 必须存在')
  assert.equal(nap.group, 'body')
  assert.equal(nap.def, true)
})

test('Task 1.2：周末作息顺延 weekendShiftHours（周五深夜/周六/周日生效，工作日与倒时差机制不受影响）', (t) => {
  // 同样从早上 08:00 开始醒着，到 23:20（上海）：周二已到生物钟高困意，周五晚衔接周六顺延 1 小时则显著没那么困
  const tue = makeMind(t, { at: TUE_0800, settings: { 'body.hunger': false, 'body.weekendShiftHours': 1 } })
  const fri = makeMind(t, { at: FRI_0800, settings: { 'body.hunger': false, 'body.weekendShiftHours': 1 } })
  const friOff = makeMind(t, { at: FRI_0800, settings: { 'body.hunger': false, 'body.weekendShiftHours': 0 } })

  // 推进 15.2 小时到 23:12（上海）：工作日此时已跨入入睡区间附近，周末顺延 1h 则还没那么困
  tue.setNow(TUE_0800 + 15.2 * H)
  fri.setNow(FRI_0800 + 15.2 * H)
  friOff.setNow(FRI_0800 + 15.2 * H)

  const tueSleepiness = tue.m.body.state().sleepiness
  const friSleepiness = fri.m.body.state().sleepiness
  const friOffSleepiness = friOff.m.body.state().sleepiness
  assert.ok(friSleepiness < tueSleepiness - 0.03, `周五深夜应因周末顺延没那么困：fri=${friSleepiness}, tue=${tueSleepiness}`)
  assert.ok(Math.abs(friOffSleepiness - tueSleepiness) < 1e-6, 'weekendShiftHours=0 时周末与工作日完全一致')

  // 用略高的 sleepThreshold 验证「周五深夜 23:48 还不睡，顺延 1h 到 00:48 才睡」
  const tueNight = makeMind(t, { at: TUE_0800, settings: { 'body.hunger': false, 'body.weekendShiftHours': 1, 'body.sleepThreshold': 0.72 } })
  const friNight = makeMind(t, { at: FRI_0800, settings: { 'body.hunger': false, 'body.weekendShiftHours': 1, 'body.sleepThreshold': 0.72 } })
  tueNight.setNow(TUE_0800 + 15.8 * H) // 周二 23:48
  friNight.setNow(FRI_0800 + 15.8 * H) // 周五 23:48
  assert.deepEqual(tueNight.m.body.tick().events.map((e) => e.kind), ['slept'], '周二 23:48 正常入睡')
  assert.deepEqual(friNight.m.body.tick().events, [], '周五深夜 23:48 顺延 1 小时，尚未入睡')
  friNight.setNow(FRI_0800 + 16.8 * H) // 周六 00:48
  assert.deepEqual(friNight.m.body.tick().events.map((e) => e.kind), ['slept'], '周六 00:48 自然入睡')

  // 原有 jetLag 倒时差字段不受周末顺延污染
  assert.equal(friNight.m.body.state().shift, 0, '周末顺延不得篡改跨时区 jetLag 的 shift 值')
  friNight.m.updateSettings({ 'identity.timezone': 'Asia/Tokyo' })
  assert.equal(friNight.m.body.state().shift, 1, '跨时区倒时差机制照常生效')
})

test('Task 1.3：午后偶发小憩（12:30–16:30 疲惫时触发、20–45 分钟自然醒、每日一次、不触发整夜 mind.sleep() 与整夜情绪大幅柔化）', async (t) => {
  let askCalls = 0
  const { a, setNow } = makeAdapter(t, {
    at: TUE_0800,
    random: () => 0.4, // 20 + 0.4 * 25 = 30 分钟
    ask: async () => {
      askCalls++
      return '{"episodes":[]}'
    },
  })
  a.mind.updateSettings({ 'body.hunger': false, 'body.napEnabled': true })

  // 先挂一条负面情绪（模拟白天有点难过）和一条「困」情绪
  a.mind.emotion.feel([
    { name: '难过', intensity: 0.7, why: '上午碰见烦心事', importance: 0.6 },
    { name: '困', intensity: 0.4, why: '有点困了', importance: 0.2 },
  ], { source: 'body' })

  // 推进到下午 14:00，并消耗精力使 energy < 0.35
  setNow(TUE_0800 + 6 * H) // 上海 14:00
  a.mind.body.spend(0.6)
  const beforeNap = a.mind.body.state({ persist: false })
  assert.ok(beforeNap.energy < 0.35, `应低于午睡疲劳阈值，实际 ${beforeNap.energy}`)

  const sleepEvents = await a.bodyTick()
  assert.equal(sleepEvents.length, 1)
  assert.equal(sleepEvents[0].kind, 'slept')
  assert.equal(sleepEvents[0].nap, true)
  assert.equal(a.mind.body.state({ persist: false }).asleep, true)
  assert.equal(a.mind.body.state({ persist: false }).nap, true)

  // 15 分钟后仍在小憩中
  setNow(TUE_0800 + 6 * H + 15 * MIN)
  assert.deepEqual(await a.bodyTick(), [])
  assert.equal(a.mind.body.state({ persist: false }).asleep, true)

  // 推进到 35 分钟后（越过 30 分钟目标）自然醒
  const sadBeforeWake = a.mind.emotion.state().active.find((e) => e.name === '难过')?.intensity || 0
  setNow(TUE_0800 + 6 * H + 35 * MIN)
  const wakeEvents = await a.bodyTick()
  const woke = wakeEvents.find((e) => e.kind === 'woke')
  assert.ok(woke, '应自然醒来')
  assert.equal(woke.nap, true)
  assert.equal(woke.wokenUp, false)
  assert.ok(woke.hours >= 20 / 60 - 1e-6 && woke.hours <= 45 / 60 + 1e-6, `午睡时长应在 20–45 分钟，实际 ${woke.hours * 60} 分钟`)
  assert.equal(a.mind.body.state({ persist: false }).asleep, false)
  assert.ok(a.mind.body.state({ persist: false }).energy > beforeNap.energy, '午睡后精力应有所恢复')

  // 午睡醒来：清除「困」，但不触发整夜 mind.sleep() 记忆整合，也不大幅柔化「难过」
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(askCalls, 0, '午睡醒来不得触发整夜 mind.sleep() 睡眠记忆整合')
  assert.equal(a.mind.emotion.state().active.some((e) => e.name === '困'), false, '午睡醒来应清除「困」情绪')
  const sadAfterWake = a.mind.emotion.state().active.find((e) => e.name === '难过')?.intensity || 0
  assert.ok(sadAfterWake > sadBeforeWake * 0.85, `午睡不得触发整夜大幅情绪柔化：before=${sadBeforeWake}, after=${sadAfterWake}`)

  // 当日再次疲惫时不再二次午睡（每日最多一次）
  setNow(TUE_0800 + 7.5 * H) // 15:30
  a.mind.body.spend(0.7)
  const secondEvents = await a.bodyTick()
  assert.equal(secondEvents.some((e) => e.kind === 'slept'), false, '同一天最多午睡一次')

  // 关闭 body.napEnabled 时不触发午睡；活跃聊天期（stayUp）也不午睡
  const { m: mOff, setNow: setOff } = makeMind(t, { at: TUE_0800, settings: { 'body.hunger': false, 'body.napEnabled': false } })
  setOff(TUE_0800 + 6 * H)
  mOff.body.spend(0.7)
  assert.deepEqual(mOff.body.tick().events, [], 'napEnabled=false 时不午睡')

  const { m: mChat, setNow: setChat } = makeMind(t, { at: TUE_0800, settings: { 'body.hunger': false, 'body.napEnabled': true } })
  setChat(TUE_0800 + 6 * H)
  mChat.body.spend(0.7)
  mChat.body.noteActiveChat()
  assert.deepEqual(mChat.body.tick().events, [], '聊天活跃期不突然午睡')

  // 若在午睡结束后先调用 state() 再调用 tick()，醒来时长仍精确落在 20–45 分钟内
  const { m: mLag, setNow: setLag } = makeMind(t, { at: TUE_0800, random: () => 0.4, settings: { 'body.hunger': false, 'body.napEnabled': true } })
  setLag(TUE_0800 + 6 * H)
  mLag.body.spend(0.7)
  mLag.body.tick()
  setLag(TUE_0800 + 6 * H + 90 * MIN) // 越过 30 分钟目标 1 小时
  mLag.body.state() // 先持久化状态
  const [lateWoke] = mLag.body.tick().events
  assert.equal(lateWoke?.kind, 'woke')
  assert.equal(lateWoke?.nap, true)
  assert.ok(lateWoke.hours <= 45 / 60 + 1e-6, `即使先调 state()，午睡时长也不得膨胀超 45 分钟，实际 ${lateWoke.hours * 60} 分钟`)
})

test('Task 1.4：热闹群聊/好友私聊触发较短 stayUp 防秒睡，管理员保持完整 stayUpMinutes', (t) => {
  const { a, setNow } = makeAdapter(t, { at: TUE_0800 })
  a.mind.updateSettings({ 'body.hunger': false, 'body.stayUpMinutes': 20 })

  // 深夜 23:48：群里有人聊得热火朝天 → noteTurn 记下 activeChatAt，给予 10 分钟缓冲防秒睡
  setNow(TUE_0800 + 15.8 * H)
  a.noteTurn('group:9', ['2'])
  assert.deepEqual(a.mind.body.tick().events, [], '群聊刚活跃过，不应秒睡')

  // 8 分钟后仍在 10 分钟防断片缓冲内
  setNow(TUE_0800 + 15.8 * H + 8 * MIN)
  assert.deepEqual(a.mind.body.tick().events, [], '8 分钟内仍保持群聊活跃缓冲')

  // 11 分钟后超出非管理员短缓冲（10 分钟），自然去睡
  setNow(TUE_0800 + 15.8 * H + 11 * MIN)
  assert.deepEqual(a.mind.body.tick().events.map((e) => e.kind), ['slept'], '超过非管理员短缓冲后自然入睡')

  // 对比管理员：15 分钟后仍在 20 分钟 stayUpMinutes 内
  const { a: aOwner, setNow: setOwnerNow } = makeAdapter(t, { at: TUE_0800 })
  aOwner.mind.updateSettings({ 'body.hunger': false, 'body.stayUpMinutes': 20 })
  setOwnerNow(TUE_0800 + 15.8 * H)
  aOwner.noteTurn('private:1', ['1'])
  setOwnerNow(TUE_0800 + 15.8 * H + 15 * MIN)
  assert.deepEqual(aOwner.mind.body.tick().events, [], '管理员在 20 分钟 stayUpMinutes 内仍熬着')
})

test('Task 1.5：body.prompt 区分自然醒与被叫醒，并融入克制的清晨/午后/深夜时段氛围（不报数值）', (t) => {
  // (a) 自然醒 vs 被叫醒：自然醒迷糊时间短且文案偏轻，被叫醒迷糊时间更长且明显发懵
  const nat = makeMind(t, { at: TUE_0800, settings: { 'body.hunger': false, 'body.groggyMinutes': 20 } })
  nat.setNow(TUE_0800 + 15.8 * H) // 23:48 入睡
  nat.m.body.tick()
  nat.setNow(TUE_0800 + 24 * H) // 08:00 自然醒
  nat.m.body.tick()
  const natPrompt = nat.m.body.prompt()
  assert.equal(nat.m.body.state().groggy, true)
  assert.match(natPrompt, /自然醒|刚起床|刚醒/)
  assert.doesNotMatch(natPrompt, /被叫醒|发懵/)
  // 自然醒 12 分钟后已清醒
  nat.setNow(TUE_0800 + 24 * H + 12 * MIN)
  assert.equal(nat.m.body.state().groggy, false, '自然醒迷糊持续更短')

  const woken = makeMind(t, { at: TUE_0800, settings: { 'body.hunger': false, 'body.groggyMinutes': 20 } })
  woken.m.body.sleepNow()
  woken.setNow(TUE_0800 + 3 * H)
  woken.m.body.wake(OWNER)
  const wokenPrompt = woken.m.body.prompt()
  assert.match(wokenPrompt, /被叫醒|发懵/)
  // 被叫醒 12 分钟后仍迷糊（完整 20 分钟）
  woken.setNow(TUE_0800 + 3 * H + 12 * MIN)
  assert.equal(woken.m.body.state().groggy, true, '被叫醒迷糊持续完整 groggyMinutes')

  // (b) 时段氛围：清晨微清爽 / 午后略慵懒 / 深夜偏安静松弛，且克制不报数值
  const { m, setNow } = makeMind(t, { at: TUE_0800, settings: { 'body.hunger': false } })
  const baseView = { energy: 0.65, sleepiness: 0.3, hunger: 0, groggy: false, shift: 0, asleep: false, sleepAt: 0, pressure: 0.3, lastMeal: null, lastSleep: null }
  setNow(TUE_0800) // 08:00 清晨
  const morning = m.body.prompt(baseView)
  assert.match(morning, /清晨.*清爽/)
  assert.doesNotMatch(morning, /\d|精力|困意/)

  setNow(TUE_0800 + 6.5 * H) // 14:30 午后
  const afternoon = m.body.prompt(baseView)
  assert.match(afternoon, /午后.*慵懒/)
  assert.doesNotMatch(afternoon, /\d|精力|困意/)

  setNow(TUE_0800 + 15.5 * H) // 23:30 深夜
  const night = m.body.prompt(baseView)
  assert.match(night, /夜深|深夜/)
  assert.match(night, /安静|松弛/)
  assert.doesNotMatch(night, /\d|精力|困意/)
})

// =========================================================================
// Task 2: 拟人自主饮食（时段食谱 + 人格口味 + 记忆与 journal + 手动/投喂优先级）
// =========================================================================

test('Task 2.1：自主饮食按早饭/午饭/下午茶/晚饭/夜宵产出具体食物，写入记忆与 mind.journal（告别千篇一律）', async (t) => {
  const cases = [
    { offsetH: 0, label: '早饭' }, // 08:00
    { offsetH: 4, label: '午饭' }, // 12:00
    { offsetH: 7.5, label: '下午茶' }, // 15:30
    { offsetH: 10.5, label: '晚饭' }, // 18:30
    { offsetH: 14.5, label: '夜宵' }, // 22:30
  ]

  // (a) 通过 eat offer 覆盖全部 5 个时段（通过时钟自然积累饥饿，不直接摸内部 _store）
  for (const { offsetH, label } of cases) {
    const targetAt = TUE_0800 + offsetH * H
    const { a, setNow } = makeAdapter(t, { at: targetAt - 3 * H })
    setNow(targetAt) // 3 小时自然积累饥饿至 0.8 >= 0.45
    const res = await a.runAction('eat')
    assert.equal(res.ok, true, `${label} eat offer 应成功`)
    assert.match(res.summary, new RegExp(`^${label}自己吃了.+`), `${label} 摘要应包含时段与具体食物，实际：${res.summary}`)
    assert.doesNotMatch(res.summary, /吃了点东西/, '不得再输出泛化「吃了点东西」')

    const mealFood = a.mind.body.state({ persist: false }).lastMeal?.food || ''
    assert.ok(mealFood.length >= 2, `${label} lastMeal.food 应记录具体食物，实际：${mealFood}`)

    const memHit = a.mind.memory.list().find((m) => m.gist.includes(mealFood))
    assert.ok(memHit, `${label} 应写入具体食物记忆`)
    assert.match(memHit.gist, new RegExp(`^${label}自己吃了`))
    assert.doesNotMatch(memHit.gist, /饿了，自己吃了点东西/)

    const journalMeals = a.mind.journal.unshared({ kind: 'meal' })
    assert.equal(journalMeals.length, 1, `${label} 应写入 mind.journal (kind='meal')`)
    assert.equal(journalMeals[0].visibility, 'shareable')
    assert.match(journalMeals[0].text, new RegExp(`^${label}自己吃了`))
    assert.ok(journalMeals[0].text.includes(mealFood))
  }

  // (a2) 同一适配器连续两顿同餐段自主进食时，自动避开上一顿刚吃过的同一道食物
  {
    const day1Lunch = TUE_0800 + 4 * H // 12:00
    const { a, setNow } = makeAdapter(t, { at: day1Lunch - 3 * H, random: () => 0.0 })
    setNow(day1Lunch)
    const r1 = await a.runAction('eat')
    const food1 = a.mind.body.state({ persist: false }).lastMeal?.food || ''
    setNow(day1Lunch + 24 * H) // 次日 12:00
    const r2 = await a.runAction('eat')
    const food2 = a.mind.body.state({ persist: false }).lastMeal?.food || ''
    assert.equal(r1.ok, true)
    assert.equal(r2.ok, true)
    assert.notEqual(food2, food1, '连续两顿同餐段自主进食应避免机械重复上一顿食物')
  }

  // (b) 通过 bodyTick() 自主触发 ev.kind === 'ate'（午饭饭点 11:54）同样产出具体食物并写入 journal
  {
    const { a, setNow } = makeAdapter(t, { at: TUE_0800 })
    setNow(TUE_0800 + 3.9 * H) // 上海 11:54，午饭饭点
    const events = await a.bodyTick()
    assert.ok(events.some((e) => e.kind === 'ate'), '饭点高饥饿应由 bodyTick 自动触发进食')
    const food = a.mind.body.state({ persist: false }).lastMeal?.food || ''
    assert.ok(food.length >= 2, `bodyTick 自主进食应回填具体食物，实际：${food}`)
    assert.ok(a.mind.memory.list().some((m) => m.gist === `午饭自己吃了${food}`))
    const jr = a.mind.journal.unshared({ kind: 'meal' })
    assert.equal(jr.length, 1)
    assert.equal(jr[0].text, `午饭自己吃了${food}`)
  }
})

test('Task 2.2：自主饮食结合 mind.self.profile() 人格口味，并支持热启动本地模型润色与异常回退', async (t) => {
  // (a) 人格爱好偏好「嗜辣/川菜」在午饭时段优先命中辛辣口味菜品
  {
    const targetAt = TUE_0800 + 4 * H // 12:00 午饭
    const { a, setNow } = makeAdapter(t, { at: targetAt - 3 * H, random: () => 0.0 })
    a.mind.self.change({ what: 'hobbies', content: '平时特别喜欢吃辣、川菜和麻辣烫', why: '测试口味偏好' }, { by: 'owner' })
    setNow(targetAt)
    const res = await a.runAction('eat')
    assert.equal(res.ok, true)
    assert.match(res.summary, /麻辣|川味|红油|酸辣|宫保|水煮|辣/, `应匹配人格偏好的辣味午饭，实际：${res.summary}`)
  }

  // (b) 人格爱好偏好「抹茶/甜点」在下午茶时段命中甜点茶饮
  {
    const targetAt = TUE_0800 + 7.5 * H // 15:30 下午茶
    const { a, setNow } = makeAdapter(t, { at: targetAt - 3 * H, random: () => 0.0 })
    a.mind.self.change({ what: 'hobbies', content: '最爱吃抹茶甜品和草莓蛋糕', why: '测试甜点偏好' }, { by: 'owner' })
    setNow(targetAt)
    const res = await a.runAction('eat')
    assert.equal(res.ok, true)
    assert.match(res.summary, /抹茶|草莓|蛋糕|布丁|铜锣烧|烤布蕾|华夫饼/, `应匹配甜点下午茶，实际：${res.summary}`)
  }

  // (c) 已预热本地模型返回合法短菜名时采用润色结果；报错或返回非菜名时无缝回退食谱池
  {
    const targetAt = TUE_0800 + 14.5 * H // 22:30 夜宵
    const { a, setNow } = makeAdapter(t, {
      at: targetAt - 3 * H,
      localModel: {
        status: () => ({ configured: true, running: true }),
        chat: async () => '桂花酒酿小圆子',
        idleCheck() {},
        stop() {},
      },
    })
    setNow(targetAt)
    const res = await a.runAction('eat')
    assert.equal(res.summary, '夜宵自己吃了桂花酒酿小圆子')
  }

  {
    const targetAt = TUE_0800 + 4 * H // 12:00 午饭
    const { a, setNow } = makeAdapter(t, {
      at: targetAt - 3 * H,
      localModel: {
        status: () => ({ configured: true, running: true }),
        chat: async () => { throw new Error('local model down') },
        idleCheck() {},
        stop() {},
      },
    })
    setNow(targetAt)
    const res = await a.runAction('eat')
    assert.equal(res.ok, true)
    assert.match(res.summary, /^午饭自己吃了.+/, '本地模型失败时必须无缝回退时段食谱池')
  }
})

test('Task 2.3：保留管理员投喂 feed(food, owner) 与手动传入 food 的最高优先级', async (t) => {
  // (a) 管理员投喂直接记录原食物名，不被自主食谱池覆盖
  const { a } = makeAdapter(t, { at: TUE_0800 + 4 * H })
  const fed = a.feed('热乎乎的章鱼小丸子', '1', 'private:1')
  assert.equal(fed.ok, true)
  assert.equal(a.mind.body.state({ persist: false }).lastMeal?.food, '热乎乎的章鱼小丸子')
  assert.ok(a.mind.memory.list().some((m) => m.gist === '管理员给我吃了热乎乎的章鱼小丸子'))

  // (b) 显式传入 food 到 handleBodyEvent({ kind: 'ate', food }) 时严格保留传入食物名
  const { createBody } = await import('../src/mind-adapter/body.js')
  const { m } = makeMind(t, { at: TUE_0800 + 10.5 * H }) // 18:30 晚饭
  const bodyAdapter = createBody({
    mind: m, mem: m.memory, opts: {}, log: { info() {}, warn() {}, debug() {} },
    now: () => TUE_0800 + 10.5 * H, isClosed: () => false, windowOf: (x) => String(x),
    deliveryChat: (x) => x, parseChat: () => null, checkPromises: async () => {},
    dailySnapshot: () => {}, missOwner: () => {},
  })
  const meal = await bodyAdapter.handleBodyEvent({ kind: 'ate', at: TUE_0800 + 10.5 * H, food: '手擀油泼面', by: 'self' })
  assert.equal(meal?.food, '手擀油泼面')
  assert.ok(m.memory.list().some((e) => e.gist === '晚饭自己吃了手擀油泼面'))
  assert.equal(m.journal.unshared({ kind: 'meal' })[0]?.text, '晚饭自己吃了手擀油泼面')
})
