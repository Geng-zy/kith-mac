import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMind } from '../src/mind/index.js'
import { createMindAdapter } from '../src/mind-adapter/index.js'

const T0 = Date.UTC(2026, 11, 15, 10, 0, 0)
const HOUR = 3_600_000
const DAY = 86_400_000

const OWNER = 'qq:1'
const FRIEND = 'qq:2'
const OTHER = 'qq:3'
const WIN_OWNER = 'qq:private:1'
const WIN_FRIEND = 'qq:private:2'
const WIN_OTHER = 'qq:private:3'
const WIN_GROUP = 'qq:group:9'
const WIN_GROUP_B = 'qq:group:8'

const rowsOf = (who, at = T0) => [
  { id: 1, at, who, dir: 'in', text: '测试消息' },
  { id: 2, at: at + 1000, who: 'self', dir: 'out', text: '测试回复' },
]

function makeMind(t) {
  let clock = T0
  const m = createMind({
    memoryDb: true,
    ownerId: OWNER,
    now: () => clock,
    random: () => 0.5,
  })
  m.updateSettings({ 'identity.age': 18 })
  t.after(() => m.close())
  return {
    m,
    now: () => clock,
    setNow: (v) => { clock = v },
    advance: (ms) => { clock += ms },
  }
}

function makeAdapter(t, { cfg = {} } = {}) {
  let clock = T0
  const a = createMindAdapter({
    memoryDb: true,
    getConfig: () => ({ ownerQQ: '1', ...cfg }),
    now: () => clock,
    random: () => 0.5,
    ask: async () => '{"episodes":[]}',
  })
  a.mind.updateSettings({ 'identity.age': 18 })
  t.after(() => a.close())
  return {
    a,
    now: () => clock,
    setNow: (v) => { clock = v },
    advance: (ms) => { clock += ms },
  }
}

// =========================================================================
// Task 1: shared_lore 持久化、来源 scope、ownerFields 锁定、事务原子回滚
// =========================================================================

test('Task 1：observe 为 7 类关系明细打上来源 window/scope 并同步写入 shared_lore', (t) => {
  const { m } = makeMind(t)

  // 1) 管理员私聊 → owner_private
  m.relations.observe({
    rel: [{
      who: OWNER,
      call: '阿耿',
      callMe: '小鱼干',
      joke: '半夜吃面',
      limit: '别熬夜不睡',
      moment: '一起看初雪',
      knot: '忘记回早安',
      conflict: '说好早睡又通宵',
      likes: '手冲咖啡',
      habit: '晚睡',
      mood: '在写代码',
    }],
  }, { window: WIN_OWNER, rows: rowsOf(OWNER, T0) })

  const ownerLore = m.lore.list({ personId: OWNER })
  assert.equal(ownerLore.length, 7)
  assert.ok(ownerLore.every((x) => x.scope === 'owner_private' && x.window === WIN_OWNER))
  assert.deepEqual(
    Object.fromEntries(ownerLore.map((x) => [x.kind, x.text])),
    {
      call: '阿耿',
      callMe: '小鱼干',
      topic: '半夜吃面',
      limit: '别熬夜不睡',
      moment: '一起看初雪',
      knot: '忘记回早安',
      conflict: '说好早睡又通宵',
    },
  )
  const ownerRel = m.relations.get(OWNER)
  assert.equal(ownerRel.rel.topics[0].scope, 'owner_private')
  assert.equal(ownerRel.rel.topics[0].window, WIN_OWNER)
  assert.equal(ownerRel.rel.limits[0].scope, 'owner_private')
  assert.equal(ownerRel.rel.knots[0].scope, 'owner_private')

  // 2) 非管理员私聊 → person_private
  m.relations.observe({
    rel: [{
      who: FRIEND,
      call: '小北北',
      callMe: '小鱼儿',
      joke: '私聊暗号',
      limit: '私聊雷区别提考试',
      moment: '私聊互诉心事',
      knot: '私聊闹的小别扭',
      conflict: '私聊回慢了',
      likes: '偷偷收集手办',
      habit: '凌晨两点才睡',
      mood: '私下有点焦虑',
    }],
  }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + 1000) })

  const friendPrivateLore = m.lore.list({ personId: FRIEND, scopes: ['person_private'] })
  assert.equal(friendPrivateLore.length, 7)
  assert.ok(friendPrivateLore.every((x) => x.window === WIN_FRIEND))

  // 3) 群聊 → group
  m.relations.observe({
    rel: [{
      who: FRIEND,
      call: '北哥',
      callMe: '鱼鱼',
      joke: '群里鸽子王',
      limit: '群里别剧透番剧',
      moment: '群里一起打副本',
      knot: '群里抢楼没抢过',
      conflict: '群里互相吐槽',
      likes: '打音游',
      habit: '爱发哈哈哈哈',
      mood: '在群里摸鱼',
    }],
  }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 2000) })

  const friendGroupLore = m.lore.list({ personId: FRIEND, scopes: ['group'] })
  assert.equal(friendGroupLore.length, 7)
  assert.ok(friendGroupLore.every((x) => x.window === WIN_GROUP))
})

test('Task 1：edit 手动编辑同步维护 shared_lore（pinned=true），observe 尊重 ownerFields 不覆盖 lore', (t) => {
  const { m } = makeMind(t)

  // 手动编辑写入 shared_lore 且置顶
  m.relations.edit(FRIEND, {
    call: '手工称呼',
    callMe: '手工叫我',
    topics: ['手工老梗'],
    limits: ['手工雷区'],
    moments: ['手工瞬间'],
    knots: ['手工心结'],
    conflict: '手工摩擦',
  })

  const afterEdit = m.lore.list({ personId: FRIEND })
  assert.equal(afterEdit.length, 7)
  assert.ok(afterEdit.every((x) => x.pinned === true))
  assert.equal(afterEdit.find((x) => x.kind === 'call')?.text, '手工称呼')
  assert.equal(afterEdit.find((x) => x.kind === 'conflict')?.text, '手工摩擦')

  // observe 尝试改写已锁定字段：people 和 shared_lore 都不应被污染
  m.relations.observe({
    rel: [{
      who: FRIEND,
      call: '自动覆盖称呼',
      callMe: '自动覆盖叫我',
      joke: '自动老梗',
      limit: '自动雷区',
      moment: '自动瞬间',
      knot: '自动心结',
      conflict: '自动摩擦',
    }],
  }, { window: WIN_GROUP, rows: rowsOf(FRIEND) })

  const afterObs = m.lore.list({ personId: FRIEND })
  assert.equal(afterObs.length, 7)
  assert.equal(afterObs.some((x) => x.text.startsWith('自动')), false)

  // 清空手工项：同步从 shared_lore 移除，并交还自动整理
  m.relations.edit(FRIEND, { call: '', conflict: '', topics: [] })
  assert.equal(m.lore.list({ personId: FRIEND, kind: 'call' }).length, 0)
  assert.equal(m.lore.list({ personId: FRIEND, kind: 'conflict' }).length, 0)
  assert.equal(m.lore.list({ personId: FRIEND, kind: 'topic' }).length, 0)
})

test('Task 1：observe 与 edit 的 people 和 shared_lore 写操作处于同一事务，外层异常时原子回滚', (t) => {
  const { m } = makeMind(t)
  const store = m._store

  assert.throws(() => {
    store.tx(() => {
      m.relations.observe({
        rel: [{
          who: FRIEND,
          call: '回滚称呼',
          joke: '回滚老梗',
          conflict: '回滚摩擦',
        }],
      }, { window: WIN_GROUP, rows: rowsOf(FRIEND) })
      assert.equal(m.lore.list({ personId: FRIEND }).length, 3)
      throw new Error('rollback observe')
    })
  }, /rollback observe/)

  assert.equal(m.person(FRIEND), null)
  assert.equal(m.lore.list({ personId: FRIEND }).length, 0)

  assert.throws(() => {
    store.tx(() => {
      m.relations.edit(FRIEND, { call: '手工回滚', topics: ['手工回滚梗'] })
      assert.equal(m.lore.list({ personId: FRIEND }).length, 2)
      throw new Error('rollback edit')
    })
  }, /rollback edit/)

  assert.equal(m.person(FRIEND), null)
  assert.equal(m.lore.list({ personId: FRIEND }).length, 0)
})

// =========================================================================
// Task 2: 三层公私分寸呈现（管理员私密 / 好友私聊 / 群聊）& describe/prompt 对齐
// =========================================================================

test('Task 2 层1：管理员私密层仅在管理员私聊可见，群聊与任何他人私聊严格 0 泄露', async (t) => {
  const { a } = makeAdapter(t)
  const { mind } = a

  // 给管理员写入全套私密关系信息
  mind.relations.observe({
    rel: [{
      who: OWNER,
      call: '小管理员秘密昵称',
      callMe: '专属小鱼宝贝',
      joke: '管理员私密暗号',
      limit: '管理员私密雷区',
      moment: '管理员专属瞬间',
      knot: '管理员私密心结',
      conflict: '管理员私密小别扭',
      likes: '管理员私密喜好',
      habit: '管理员私密习惯',
      mood: '管理员私密近况',
    }],
  }, { window: WIN_OWNER, rows: rowsOf(OWNER, T0) })
  mind.relations.edit(OWNER, { note: '管理员私密备注' })

  const ownerSecrets = [
    '小管理员秘密昵称', '专属小鱼宝贝', '管理员私密暗号', '管理员私密雷区',
    '管理员专属瞬间', '管理员私密心结', '管理员私密小别扭',
    '管理员私密喜好', '管理员私密习惯', '管理员私密近况', '管理员私密备注',
  ]

  // 1) 管理员私聊：describe、prompt、contextFor 全部可见
  const ownerPrompt = mind.relations.prompt([OWNER], { nameOf: () => '阿耿', window: WIN_OWNER })
  const ownerDesc = mind.relations.describe([OWNER], { nameOf: () => '阿耿', window: WIN_OWNER })
  const ownerCtx = a.contextFor({ chat: { chatId: 'private:1', kind: 'private', userId: '1' } })
  for (const secret of ownerSecrets) {
    assert.ok(ownerPrompt.includes(secret), `管理员私聊 prompt 应含 ${secret}`)
    assert.ok(ownerDesc.includes(secret), `管理员私聊 describe 应含 ${secret}`)
    assert.ok(ownerCtx.includes(secret), `管理员私聊 contextFor 应含 ${secret}`)
  }

  // 2) 群聊（即使管理员在群里发了言）：0 泄露
  const groupChat = { chatId: 'group:9', kind: 'group', groupId: '9' }
  await a.beforeTurn(groupChat, '大家好', ['1', '2'])
  const groupPrompt = mind.relations.prompt([OWNER], { nameOf: () => '管理员', window: WIN_GROUP })
  const groupDesc = mind.relations.describe([OWNER], { nameOf: () => '管理员', window: WIN_GROUP })
  const groupCtx = a.contextFor({ chat: groupChat })
  for (const secret of ownerSecrets) {
    assert.equal(groupPrompt.includes(secret), false, `群聊 prompt 不得泄露 ${secret}`)
    assert.equal(groupDesc.includes(secret), false, `群聊 describe 不得泄露 ${secret}`)
    assert.equal(groupCtx.includes(secret), false, `群聊 contextFor 不得泄露 ${secret}`)
  }

  // 3) 好友私聊：0 泄露（即使强行把 OWNER 传进 prompt/describe）
  const friendPrompt = mind.relations.prompt([OWNER], { nameOf: () => '管理员', window: WIN_FRIEND })
  const friendDesc = mind.relations.describe([OWNER], { nameOf: () => '管理员', window: WIN_FRIEND })
  const friendCtx = a.contextFor({ chat: { chatId: 'private:2', kind: 'private', userId: '2' } })
  for (const secret of ownerSecrets) {
    assert.equal(friendPrompt.includes(secret), false, `他人私聊 prompt 不得泄露 ${secret}`)
    assert.equal(friendDesc.includes(secret), false, `他人私聊 describe 不得泄露 ${secret}`)
    assert.equal(friendCtx.includes(secret), false, `他人私聊 contextFor 不得泄露 ${secret}`)
  }
})

test('Task 2 层2：好友私聊完整可见该好友专属明细，群聊仅见本群/公开明细且 0 泄露好友私聊秘密', async (t) => {
  const { a } = makeAdapter(t)
  const { mind } = a
  mind.notePerson(FRIEND, { name: '小北' })
  mind.notePerson(OTHER, { name: '小乙' })

  // 先在群 9 产生公开/群内关系信息
  mind.relations.observe({
    rel: [{
      who: FRIEND,
      call: '北哥',
      callMe: '群里叫鱼鱼',
      joke: '群9鸽子王',
      limit: '群9别剧透',
      moment: '群9首杀副本',
      knot: '群9抢楼输了',
      conflict: '群9拌嘴',
      likes: '群9聊音游',
      habit: '群9爱发表情包',
      mood: '群9摸鱼中',
    }],
  }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0) })

  // 在另一个群 8 产生跨群信息（不应串到群 9）
  mind.relations.observe({
    rel: [{
      who: FRIEND,
      joke: '群8专属梗',
      limit: '群8专属雷区',
    }],
  }, { window: WIN_GROUP_B, rows: rowsOf(FRIEND, T0 + 500) })

  // 再在好友私聊产生私密信息（覆盖标量 call/callMe/conflict/mood）
  mind.relations.observe({
    rel: [{
      who: FRIEND,
      call: '私聊小北北',
      callMe: '私聊小鱼干',
      joke: '私聊专属秘密梗',
      limit: '私聊别提失恋',
      moment: '私聊通宵谈心',
      knot: '私聊没回消息',
      conflict: '私聊小别扭',
      likes: '私聊坦白喜欢写诗',
      habit: '私聊爱凌晨听歌',
      mood: '私聊诉苦很难过',
    }],
  }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + 1000) })
  mind.relations.edit(FRIEND, { note: '管理员备注_不进群聊' })

  // 给另一个好友 OTHER 写私密信息（不应混进 FRIEND 的私聊）
  mind.relations.observe({
    rel: [{
      who: OTHER,
      call: '乙乙秘密名',
      joke: '小乙的秘密梗',
      limit: '小乙的雷区',
    }],
  }, { window: WIN_OTHER, rows: rowsOf(OTHER, T0 + 1500) })

  const friendPrivateItems = [
    '私聊小北北', '私聊小鱼干', '私聊专属秘密梗', '私聊别提失恋',
    '私聊通宵谈心', '私聊没回消息', '私聊小别扭',
    '私聊坦白喜欢写诗', '私聊爱凌晨听歌', '私聊诉苦很难过', '管理员备注_不进群聊',
  ]

  // 1) 在好友自己的私聊窗口（private:2）：完整可见她和该好友的全部专属明细（通过 adapter.contextFor + prompt + describe）
  const friendChat = { chatId: 'private:2', kind: 'private', userId: '2' }
  const friendCtx = a.contextFor({ chat: friendChat })
  const friendDesc = mind.relations.describe([FRIEND], { nameOf: () => '小北', window: WIN_FRIEND })
  for (const item of friendPrivateItems) {
    assert.ok(friendCtx.includes(item), `好友私聊 contextFor 应含 ${item}`)
    assert.ok(friendDesc.includes(item), `好友私聊 describe 应含 ${item}`)
  }
  // 绝不混入其他人的私密内容（即使把 OTHER 传进 FRIEND 的私聊窗口）
  const crossFriendPrompt = mind.relations.prompt([FRIEND, OTHER], { nameOf: (id) => id, window: WIN_FRIEND })
  assert.equal(crossFriendPrompt.includes('小乙的秘密梗'), false)
  assert.equal(crossFriendPrompt.includes('乙乙秘密名'), false)

  // 2) 在群聊窗口（group:9）：可见群 9 产生的互称/老梗/雷区/瞬间/心结/矛盾/喜好/习惯/情绪，且 0 泄露私聊秘密与跨群秘密
  const groupChat = { chatId: 'group:9', kind: 'group', groupId: '9' }
  await a.beforeTurn(groupChat, '哈哈哈哈', ['2'])
  const groupCtx = a.contextFor({ chat: groupChat })
  const groupDesc = mind.relations.describe([FRIEND], { nameOf: () => '小北', window: WIN_GROUP })

  for (const pub of ['北哥', '群里叫鱼鱼', '群9鸽子王', '群9别剧透', '群9首杀副本', '群9抢楼输了', '群9拌嘴', '群9聊音游', '群9爱发表情包']) {
    assert.ok(groupCtx.includes(pub), `群聊 contextFor 应含群内条目 ${pub}`)
    assert.ok(groupDesc.includes(pub), `群聊 describe 应含群内条目 ${pub}`)
  }
  for (const priv of friendPrivateItems) {
    assert.equal(groupCtx.includes(priv), false, `群聊 contextFor 不得泄露私聊条目 ${priv}`)
    assert.equal(groupDesc.includes(priv), false, `群聊 describe 不得泄露私聊条目 ${priv}`)
  }
  assert.equal(groupCtx.includes('群8专属梗'), false, '不同群聊的老梗不得跨群泄露')
  assert.equal(groupDesc.includes('群8专属雷区'), false, '不同群聊的雷区不得跨群泄露')

  // 3) 显式传入 privateDetails: false 仍强制隐藏全部明细（向后兼容）
  const mutedPrompt = mind.relations.prompt([FRIEND], { nameOf: () => '小北', window: WIN_FRIEND, privateDetails: false })
  const mutedDesc = mind.relations.describe([FRIEND], { nameOf: () => '小北', window: WIN_FRIEND, privateDetails: false })
  for (const item of ['私聊小北北', '私聊专属秘密梗', '私聊别提失恋', '私聊小别扭']) {
    assert.equal(mutedPrompt.includes(item), false)
    assert.equal(mutedDesc.includes(item), false)
  }
})

// =========================================================================
// Task 3: 4 个历史 Bug 回归
// =========================================================================

test('Bug 1：untie=true 解开最新心结而非最旧；untie=字符串按文本精准解开；同步清理 shared_lore 并写入和好瞬间', (t) => {
  const { m } = makeMind(t)

  m.relations.observe({ rel: [{ who: FRIEND, knot: '旧心结：上次忘带礼物' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0) })
  m.relations.observe({ rel: [{ who: FRIEND, knot: '新心结：今天爽约了' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + HOUR) })
  assert.deepEqual(m.relations.get(FRIEND).rel.knots.map((k) => k.text), ['旧心结：上次忘带礼物', '新心结：今天爽约了'])
  assert.equal(m.lore.list({ personId: FRIEND, kind: 'knot' }).length, 2)

  // untie: true → 解开最新心结（pop），保留旧心结
  m.relations.observe({ rel: [{ who: FRIEND, untie: true }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 2 * HOUR) })
  const afterPop = m.relations.get(FRIEND).rel
  assert.deepEqual(afterPop.knots.map((k) => k.text), ['旧心结：上次忘带礼物'])
  assert.equal(afterPop.moments.at(-1)?.text, '和好：新心结：今天爽约了')
  assert.deepEqual(m.lore.list({ personId: FRIEND, kind: 'knot' }).map((x) => x.text), ['旧心结：上次忘带礼物'])
  assert.ok(m.lore.list({ personId: FRIEND, kind: 'moment' }).some((x) => x.text === '和好：新心结：今天爽约了'))

  // 再加一条新心结，测试按文本匹配解开较旧的心结
  m.relations.observe({ rel: [{ who: FRIEND, knot: '最新心结：嘴硬不道歉' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 3 * HOUR) })
  m.relations.observe({ rel: [{ who: FRIEND, untie: '忘带礼物' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 4 * HOUR) })
  const afterNamed = m.relations.get(FRIEND).rel
  assert.deepEqual(afterNamed.knots.map((k) => k.text), ['最新心结：嘴硬不道歉'])
  assert.equal(afterNamed.moments.at(-1)?.text, '和好：旧心结：上次忘带礼物')
  assert.deepEqual(m.lore.list({ personId: FRIEND, kind: 'knot' }).map((x) => x.text), ['最新心结：嘴硬不道歉'])

  // 不存在的文本不误删现有心结
  m.relations.observe({ rel: [{ who: FRIEND, untie: '完全无关的事' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 5 * HOUR) })
  assert.deepEqual(m.relations.get(FRIEND).rel.knots.map((k) => k.text), ['最新心结：嘴硬不道歉'])
})

test('Bug 2：flirts 警告在 14 天后读时/渲染时自动过期，无需新 flirt 触发裁剪', (t) => {
  const { m, advance } = makeMind(t)

  for (let i = 0; i < 3; i++) {
    m.relations.observe({ rel: [{ who: FRIEND, flirt: true }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + i * HOUR) })
  }
  assert.equal(m.relations.get(FRIEND).rel.flirts.length, 3)
  assert.match(m.relations.describe([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/)
  assert.match(m.relations.prompt([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/)

  // 推进 15 天且没有任何新的 flirt 写入
  advance(15 * DAY)
  assert.equal(m.relations.get(FRIEND).rel.flirts.length, 0)
  assert.doesNotMatch(m.relations.describe([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/)
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/)
})

test('Bug 3：打通 conflict 与 dominance（encodeAsk / observe / ownerFields / describe / prompt）', (t) => {
  const { m } = makeMind(t)

  const ask = m.relations.encodeAsk(WIN_GROUP)
  assert.match(ask, /"dominance"/)
  assert.match(ask, /"conflict"/)

  // 多次正向 dominance 累积到 >= 0.35，并写入 conflict
  for (let i = 0; i < 5; i++) {
    m.relations.observe({
      rel: [{ who: FRIEND, d: { dominance: 1 }, conflict: '抢着点菜意见不合' }],
    }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + i * HOUR) })
  }
  const high = m.relations.get(FRIEND).rel
  assert.ok(high.dominance >= 0.35, `dominance 应 >= 0.35，实际 ${high.dominance}`)
  assert.equal(high.conflict, '抢着点菜意见不合')
  assert.ok(m.lore.list({ personId: FRIEND, kind: 'conflict' }).some((x) => x.text === '抢着点菜意见不合'))

  const descHigh = m.relations.describe([FRIEND], { window: WIN_GROUP })
  const promptHigh = m.relations.prompt([FRIEND], { window: WIN_GROUP })
  assert.match(descHigh, /主导/)
  assert.match(promptHigh, /主导/)
  assert.match(descHigh, /抢着点菜意见不合/)
  assert.match(promptHigh, /抢着点菜意见不合/)

  // 另一人负向 dominance <= -0.35
  for (let i = 0; i < 5; i++) {
    m.relations.observe({
      rel: [{ who: OTHER, d: { dominance: -1 } }],
    }, { window: WIN_GROUP, rows: rowsOf(OTHER, T0 + i * HOUR) })
  }
  assert.ok(m.relations.get(OTHER).rel.dominance <= -0.35)
  assert.match(m.relations.describe([OTHER], { window: WIN_GROUP }), /迁就/)
  assert.match(m.relations.prompt([OTHER], { window: WIN_GROUP }), /迁就/)

  // ownerFields 锁定 conflict 与 dominance
  m.relations.edit(FRIEND, { conflict: '手工锁定摩擦', dominance: 0.5 })
  m.relations.observe({
    rel: [{ who: FRIEND, d: { dominance: -1 }, conflict: '尝试覆盖摩擦' }],
  }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 10 * HOUR) })
  assert.equal(m.relations.get(FRIEND).rel.conflict, '手工锁定摩擦')
  assert.equal(m.relations.get(FRIEND).rel.dominance, 0.5)
})

test('Bug 4：敌对/失信/心结/纠缠轮次不再无条件 +0.01 closeness，仅正常非敌对互动自然累积', (t) => {
  const { m } = makeMind(t)

  const c0 = m.relations.get(FRIEND).rel.closeness
  // 1) 敌对 like < 0
  m.relations.observe({ rel: [{ who: FRIEND, d: { like: -0.5 } }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0) })
  assert.equal(m.relations.get(FRIEND).rel.closeness, c0, 'like < 0 不应涨 closeness')

  // 2) 失信 trust < 0
  m.relations.observe({ rel: [{ who: FRIEND, d: { trust: -0.5 } }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 1000) })
  assert.equal(m.relations.get(FRIEND).rel.closeness, c0, 'trust < 0 不应涨 closeness')

  // 3) 结下心结 knot
  m.relations.observe({ rel: [{ who: FRIEND, knot: '乱开玩笑' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 2000) })
  assert.equal(m.relations.get(FRIEND).rel.closeness, c0, '产生心结不应涨 closeness')

  // 4) 撩人纠缠 flirt
  m.relations.observe({ rel: [{ who: FRIEND, flirt: true }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 3000) })
  assert.equal(m.relations.get(FRIEND).rel.closeness, c0, 'flirt 轮次不应涨 closeness')

  // 5) 正常非敌对互动 → 正常累积 +0.01
  m.relations.observe({ rel: [{ who: FRIEND, d: { like: 0.2 } }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 4000) })
  assert.ok(Math.abs(m.relations.get(FRIEND).rel.closeness - (c0 + 0.01)) < 1e-9, '正常互动应 +0.01 closeness')
})

test('审查回归：历史无 scope/window 条目 fail-closed 不向群聊泄露；群聊 untie 不洗白私聊心结；conflict 跨作用域更新/清除不串染', (t) => {
  const { m } = makeMind(t)

  // 1) 模拟 M2-A2 之前历史 people 记录（无 scope、无 window）：仅在本人私聊可见，群聊 fail-closed 不泄露
  m.savePerson({
    id: FRIEND,
    name: '小北',
    aliases: [],
    firstSeen: T0,
    lastSeen: T0,
    rel: {
      closeness: 0.5,
      liking: 0.6,
      respect: 0.5,
      trust: 0.6,
      call: '历史私聊称呼',
      topics: [{ text: '历史未知来源老梗', at: T0 }],
      limits: [{ text: '历史未知来源雷区', at: T0 }],
      knots: [{ text: '历史私聊心结', at: T0 }],
    },
    tom: {
      likes: [{ text: '历史私聊喜好', at: T0 }],
      habits: [],
      mood: { text: '历史私聊心情', at: T0 },
      note: '',
      knowledge: [],
    },
  })
  const legacyInPrivate = m.relations.prompt([FRIEND], { nameOf: () => '小北', window: WIN_FRIEND })
  const legacyInGroup = m.relations.prompt([FRIEND], { nameOf: () => '小北', window: WIN_GROUP })
  for (const s of ['历史私聊称呼', '历史未知来源老梗', '历史未知来源雷区', '历史私聊心结', '历史私聊喜好', '历史私聊心情']) {
    assert.ok(legacyInPrivate.includes(s), `好友私聊应保留历史条目 ${s}`)
    assert.equal(legacyInGroup.includes(s), false, `群聊应对历史无作用域条目 fail-closed，不得泄露 ${s}`)
  }

  // 2) 群聊 untie 不得越权解开或洗白私聊心结到群聊和好瞬间
  m.relations.observe({ rel: [{ who: FRIEND, knot: '私聊专属心结' }] }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + HOUR) })
  m.relations.observe({ rel: [{ who: FRIEND, untie: true }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 2 * HOUR) })
  assert.ok(m.relations.get(FRIEND).rel.knots.some((k) => k.text === '私聊专属心结'), '群聊 untie 不得解开私聊心结')
  assert.equal(m.relations.prompt([FRIEND], { window: WIN_GROUP }).includes('私聊专属心结'), false)
  // 在好友私聊中解开私聊心结 → 和好瞬间保持 person_private，不漏进群聊
  m.relations.observe({ rel: [{ who: FRIEND, untie: '私聊专属心结' }] }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + 3 * HOUR) })
  assert.equal(m.relations.get(FRIEND).rel.knots.some((k) => k.text === '私聊专属心结'), false)
  assert.ok(m.relations.prompt([FRIEND], { window: WIN_FRIEND }).includes('和好：私聊专属心结'))
  assert.equal(m.relations.prompt([FRIEND], { window: WIN_GROUP }).includes('和好：私聊专属心结'), false)

  // 3) conflict 跨作用域更新/清除：群内更新 A→B 后清除不复活旧 A，且清除群内矛盾不误删私聊矛盾
  m.relations.observe({ rel: [{ who: FRIEND, conflict: '群矛盾A' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 4 * HOUR) })
  m.relations.observe({ rel: [{ who: FRIEND, conflict: '群矛盾B' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 5 * HOUR) })
  m.relations.observe({ rel: [{ who: FRIEND, conflict: '私聊矛盾C' }] }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + 6 * HOUR) })
  // 群聊里化解群矛盾：群矛盾B清除、群矛盾A早已替换不复活，但私聊矛盾C在私聊中完好保留
  m.relations.observe({ rel: [{ who: FRIEND, conflict: '' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 7 * HOUR) })
  assert.equal(m.relations.prompt([FRIEND], { window: WIN_GROUP }).includes('群矛盾A'), false)
  assert.equal(m.relations.prompt([FRIEND], { window: WIN_GROUP }).includes('群矛盾B'), false)
  assert.equal(m.relations.prompt([FRIEND], { window: WIN_GROUP }).includes('私聊矛盾C'), false)
  assert.ok(m.relations.prompt([FRIEND], { window: WIN_FRIEND }).includes('私聊矛盾C'))
})

// =========================================================================
// M2-B1 Task 0: M2-A2 复核发现的 3 处边界问题回归
// =========================================================================

test('Task 0.1：flirts 附带来源作用域，mode=none 与群聊不泄露私聊撩人计数，兼容旧时间戳', (t) => {
  const { m } = makeMind(t)

  // 1) 私聊发生 3 次 flirt → 在私聊可见，在群聊与 privateDetails: false 严格不可见
  for (let i = 0; i < 3; i++) {
    m.relations.observe({ rel: [{ who: FRIEND, flirt: true }] }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + i * HOUR) })
  }
  assert.match(m.relations.prompt([FRIEND], { window: WIN_FRIEND }), /老撩你、纠缠你/)
  assert.match(m.relations.describe([FRIEND], { window: WIN_FRIEND }), /老撩你、纠缠你/)
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/, '私聊撩人计数不得泄露到群聊')
  assert.doesNotMatch(m.relations.describe([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/)
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: WIN_FRIEND, privateDetails: false }), /老撩你、纠缠你/, 'mode=none 不输出 flirts 提示')
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: WIN_OTHER }), /老撩你、纠缠你/, '他人私聊窗口不得输出 flirts 提示')

  // 2) 群 9 发生 3 次 flirt → 群 9 可见，群 8 不可见
  for (let i = 0; i < 3; i++) {
    m.relations.observe({ rel: [{ who: OTHER, flirt: true }] }, { window: WIN_GROUP, rows: rowsOf(OTHER, T0 + i * HOUR) })
  }
  assert.match(m.relations.prompt([OTHER], { window: WIN_GROUP }), /老撩你、纠缠你/)
  assert.doesNotMatch(m.relations.prompt([OTHER], { window: WIN_GROUP_B }), /老撩你、纠缠你/)

  // 3) 兼容旧格式纯数字时间戳：仅私聊模式可计，群聊与 mode=none 保持 fail-closed 隐藏
  m.savePerson({
    id: 'qq:9',
    name: '旧格式',
    aliases: [],
    firstSeen: T0,
    lastSeen: T0,
    rel: { closeness: 0.2, liking: 0.3, respect: 0.5, trust: 0.5, flirts: [T0, T0 + 1000, T0 + 2000] },
    tom: { likes: [], habits: [], mood: null, note: '', knowledge: [] },
  })
  assert.match(m.relations.describe(['qq:9'], { window: 'qq:private:9' }), /老撩你、纠缠你/)
  assert.match(m.relations.describe(['qq:9'], { window: WIN_OWNER }), /老撩你、纠缠你/)
  assert.doesNotMatch(m.relations.describe(['qq:9'], { window: WIN_GROUP }), /老撩你、纠缠你/, '群聊对无作用域旧数字时间戳必须 fail-closed')
  assert.doesNotMatch(m.relations.describe(['qq:9'], { window: 'qq:private:9', privateDetails: false }), /老撩你、纠缠你/)
})

test('Task 0.2：已清空的 conflict 不会从 shared_lore 复活', (t) => {
  const { m } = makeMind(t)

  // 先在群 9 写一个矛盾，再在私聊写一个矛盾，再在私聊清空
  m.relations.observe({ rel: [{ who: FRIEND, conflict: '群9旧矛盾' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0) })
  m.relations.observe({ rel: [{ who: FRIEND, conflict: '私聊新矛盾' }] }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + HOUR) })
  // 在群 9 清空群矛盾后，群 9 不可见；在私聊清空私聊矛盾后，r.conflict=''，群 9 与私聊都不应复活旧矛盾
  m.relations.observe({ rel: [{ who: FRIEND, conflict: '' }] }, { window: WIN_FRIEND, rows: rowsOf(FRIEND, T0 + 2 * HOUR) })
  assert.equal(m.relations.get(FRIEND).rel.conflict, '')
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: WIN_FRIEND }), /私聊新矛盾|群9旧矛盾/)
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: WIN_GROUP }), /私聊新矛盾|群9旧矛盾/)
})

test('Task 0.3：observe 更新 call/callMe 清理同作用域旧 lore；同老梗在新群出现时补写新群 lore 且新群可见', (t) => {
  const { m } = makeMind(t)

  // 1) 同群更新 call / callMe 不堆积旧称呼
  m.relations.observe({ rel: [{ who: FRIEND, call: '旧叫法', callMe: '旧叫我' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0) })
  m.relations.observe({ rel: [{ who: FRIEND, call: '新叫法', callMe: '新叫我' }] }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + HOUR) })
  assert.deepEqual(m.lore.list({ personId: FRIEND, kind: 'call', window: WIN_GROUP }).map((x) => x.text), ['新叫法'])
  assert.deepEqual(m.lore.list({ personId: FRIEND, kind: 'callMe', window: WIN_GROUP }).map((x) => x.text), ['新叫我'])

  // 2) 同老梗/雷区/瞬间先在群 9 出现，后在新群 8 再次出现 → 补写群 8 lore，且群 8 可见
  m.relations.observe({
    rel: [{ who: FRIEND, joke: '共通老梗', limit: '共通雷区', moment: '共通瞬间' }],
  }, { window: WIN_GROUP, rows: rowsOf(FRIEND, T0 + 2 * HOUR) })
  m.relations.observe({
    rel: [{ who: FRIEND, joke: '共通老梗', limit: '共通雷区', moment: '共通瞬间' }],
  }, { window: WIN_GROUP_B, rows: rowsOf(FRIEND, T0 + 3 * HOUR) })

  assert.equal(m.lore.list({ personId: FRIEND, kind: 'topic', window: WIN_GROUP }).length, 1)
  assert.equal(m.lore.list({ personId: FRIEND, kind: 'topic', window: WIN_GROUP_B }).length, 1)
  assert.equal(m.lore.list({ personId: FRIEND, kind: 'limit', window: WIN_GROUP_B }).length, 1)
  assert.equal(m.lore.list({ personId: FRIEND, kind: 'moment', window: WIN_GROUP_B }).length, 1)

  const inGroupB = m.relations.prompt([FRIEND], { window: WIN_GROUP_B })
  assert.match(inGroupB, /共通老梗/)
  assert.match(inGroupB, /共通雷区/)
  assert.match(inGroupB, /共通瞬间/)
  // 第三个未出现过的群仍不可见
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: 'qq:group:777' }), /共通老梗/)

  // 3) 历史仅带私聊 window（无 scope）的条目在新群再次出现时，正常升级并对该新群可见
  m.savePerson({
    id: OTHER,
    name: '旧私聊来源',
    aliases: [],
    firstSeen: T0,
    lastSeen: T0,
    rel: { closeness: 0.4, liking: 0.6, respect: 0.5, trust: 0.5, topics: [{ text: '旧私聊老梗', at: T0, window: WIN_OTHER }] },
    tom: { likes: [], habits: [], mood: null, note: '', knowledge: [] },
  })
  m.relations.observe({ rel: [{ who: OTHER, joke: '旧私聊老梗' }] }, { window: WIN_GROUP_B, rows: rowsOf(OTHER, T0 + 4 * HOUR) })
  assert.match(m.relations.prompt([OTHER], { window: WIN_GROUP_B }), /旧私聊老梗/)
  assert.equal(m.lore.list({ personId: OTHER, kind: 'topic', window: WIN_GROUP_B }).length, 1)
})
