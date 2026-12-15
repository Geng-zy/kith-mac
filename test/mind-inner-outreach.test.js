// M2-B2 接缝单测：
// 1. Task 0 边界收紧（onEncoded 空 window 推导 threadScope；recentFlirts 旧时间戳群聊 fail-closed）
// 2. Task 1 独处念头与梦境接入 Schema v5 inner_journal + 独处回忆情绪唤起 + 三层隐私隔离
// 3. Task 2 shareable 计划穿透、contextFor 精简念头与未分享梦境、reach_owner 四级具体由头与 markShared
// 4. Task 3 resolveOwnerAbsence 清除 outreach 失落、连续未回指数退避、missOwner 防连环刷屏、motivation.proactiveSocial 参数
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMind, paramOf } from '../src/mind/index.js'
import { createMindAdapter } from '../src/mind-adapter/index.js'

const H = 3_600_000
const MIN = 60_000
const T0 = Date.UTC(2026, 11, 15, 6, 0, 0) // 上海 14:00

const OWNER = 'qq:1'
const FRIEND = 'qq:2'
const WIN_OWNER = 'qq:private:1'
const WIN_FRIEND = 'qq:private:2'
const WIN_GROUP = 'qq:group:9'

const CHAT_OWNER = { chatId: 'private:1', kind: 'private', userId: '1' }
const CHAT_FRIEND = { chatId: 'private:2', kind: 'private', userId: '2' }
const CHAT_GROUP = { chatId: 'group:9', kind: 'group', groupId: '9' }

function makeMind(t, { random = () => 0.1, model } = {}) {
  let clock = T0
  const m = createMind({
    memoryDb: true,
    ownerId: OWNER,
    now: () => clock,
    random,
    model,
  })
  t.after(() => m.close())
  return {
    m,
    now: () => clock,
    setNow: (v) => { clock = v },
    advance: (ms) => { clock += ms },
  }
}

function makeAdapter(t, { reply = '念头：今天风好舒服\n打算：无\n深想：否', ask, deliver = () => true, random = () => 0.1 } = {}) {
  let clock = T0
  const sent = []
  let replyCount = 0
  const a = createMindAdapter({
    memoryDb: true,
    getConfig: () => ({ ownerQQ: '1', freedom: false }),
    now: () => clock,
    random,
    localModel: {
      chat: async () => {
        replyCount++
        return typeof reply === 'function' ? reply(replyCount) : reply
      },
      status: () => ({ configured: true }),
      idleCheck() {},
      stop() {},
      check: () => ({ ok: true }),
    },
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
// Task 0: M2-B1 边界收紧回归
// =========================================================================

test('Task 0.1：onEncoded 在空 window 回落 manual:owner / manual:private 时正确推导 owner_private / person_private', async (t) => {
  const { m } = makeMind(t, {
    model: async ({ scene }) => {
      if (scene !== 'record') return '{}'
      return JSON.stringify({
        episodes: [],
        threads: [
          { who: OWNER, topic: '下周体检报告', detail: '周五拿结果', status: 'open', checkAfterHours: 24 },
          { who: FRIEND, topic: '准备考驾照科目三', detail: '下周二路考', status: 'open', checkAfterHours: 24 },
        ],
      })
    },
  })

  // 直接写入空 window 的感知行以模拟无窗口回落场景
  m._store.prep('INSERT INTO perception (at, window, who, dir, text, msg_id, json) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(T0 - 20 * MIN, '', OWNER, 'in', '我下周去拿体检报告', 'e1', '{}')
  m._store.prep('INSERT INTO perception (at, window, who, dir, text, msg_id, json) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(T0 - 19 * MIN, '', FRIEND, 'in', '我下周二考科目三', 'e2', '{}')

  await m.memory.encodeWindow('', { force: true })

  const ownerThreads = m.threads.list({ personId: OWNER })
  assert.equal(ownerThreads.length, 1)
  assert.equal(ownerThreads[0].window, 'manual:owner')
  assert.equal(ownerThreads[0].scope, 'owner_private', '空窗口的管理员线索不得落入 group')

  const friendThreads = m.threads.list({ personId: FRIEND })
  assert.equal(friendThreads.length, 1)
  assert.equal(friendThreads[0].window, 'manual:private')
  assert.equal(friendThreads[0].scope, 'person_private', '空窗口的好友线索不得落入 group')
})

test('Task 0.2：recentFlirts 对无作用域旧纯数字时间戳在群聊与他窗保持 fail-closed，仅私聊模式计数', (t) => {
  const { m } = makeMind(t)
  m.savePerson({
    id: FRIEND,
    name: '小北',
    aliases: [],
    firstSeen: T0,
    lastSeen: T0,
    rel: { closeness: 0.4, liking: 0.5, respect: 0.5, trust: 0.5, flirts: [T0 - 3000, T0 - 2000, T0 - 1000] },
    tom: { likes: [], habits: [], mood: null, note: '', knowledge: [] },
  })

  assert.match(m.relations.describe([FRIEND], { window: WIN_FRIEND }), /老撩你、纠缠你/, '本人私聊可见')
  assert.match(m.relations.describe([FRIEND], { window: WIN_OWNER }), /老撩你、纠缠你/, '管理员私聊检视可见')
  assert.doesNotMatch(m.relations.describe([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/, '群聊必须 fail-closed')
  assert.doesNotMatch(m.relations.prompt([FRIEND], { window: WIN_GROUP }), /老撩你、纠缠你/, '群聊 prompt 必须 fail-closed')
  assert.doesNotMatch(m.relations.describe([FRIEND], { window: 'qq:private:3' }), /老撩你、纠缠你/, '第三方私聊必须 fail-closed')
  assert.doesNotMatch(m.relations.describe([FRIEND], { window: WIN_FRIEND, privateDetails: false }), /老撩你、纠缠你/)
})

// =========================================================================
// Task 1: 独处念头、回忆唤起情绪与梦境写入 mind.journal（严守三层隔离）
// =========================================================================

test('Task 1.1：独处非重复念头写入 mind.journal（新鲜公开标 shareable，自省/私密标 private，重复不写）', async (t) => {
  const replies = [
    '念头：突然想到一个很有意思的冷笑话，云朵长得像棉花糖\n感受：好笑 0.5\n打算：无\n深想：否',
    '念头：突然想到一个很有意思的冷笑话，云朵长得像棉花糖\n感受：好笑 0.5\n打算：无\n深想：否',
    '念头：我是不是太烦人了，有点自责\n感受：自责 0.6\n打算：无\n深想：否',
  ]
  let idx = 0
  const { m } = makeMind(t)
  m.inner.connect({ local: { chat: async () => replies[idx++] } })

  const s1 = await m.inner.step()
  assert.equal(s1.visibility, 'shareable')
  assert.equal(s1.ownerOnly, false)

  const s2 = await m.inner.step()
  assert.equal(s2.repeated, true)

  const s3 = await m.inner.step()
  assert.equal(s3.visibility, 'private')

  const entries = m.journal.recent({ kind: 'thought', limit: 10 })
  assert.equal(entries.length, 2, '重复念头不写入 inner_journal')
  const pub = entries.find((e) => e.text.includes('棉花糖'))
  const priv = entries.find((e) => e.text.includes('自责'))
  assert.equal(pub?.visibility, 'shareable')
  assert.equal(priv?.visibility, 'private')
})

test('Task 1.1b：深想（deep.js）同步写入 mind.journal 并区分可分享/私密计划', async (t) => {
  const { m } = makeMind(t)
  m.inner.connect({
    local: { chat: async () => '念头：突然想到周末一起看展览的安排\n深想：是' },
    ask: async () => JSON.stringify({
      thought: '想清楚了，周末去美术馆看展一定很有意思',
      feel: { n: '期待', i: 0.5 },
      want: '找管理员聊聊周末去美术馆看展',
    }),
  })
  const st = await m.inner.step()
  assert.equal(st.visibility, 'shareable')
  const journalEntries = m.journal.recent({ kind: 'thought', limit: 5 })
  assert.equal(journalEntries.length, 1)
  assert.match(journalEntries[0].text, /美术馆看展/)
  assert.equal(journalEntries[0].visibility, 'shareable')
  assert.equal(journalEntries[0].meta?.deep, true)
  const want = m.motivation.state().wants.find((w) => w.text.includes('美术馆看展'))
  assert.equal(want?.internal, true)
  assert.equal(want?.shareable, true, '非隐私且适合沟通的深想计划应标为 shareable')
})

test('Task 1.2：独处 memory.recall 命中带情绪往事时温和触发 emotion.rekindle，并在 30 分钟内防刷屏', async (t) => {
  let stepNo = 0
  const { m, advance } = makeMind(t)
  m.perceive({ window: WIN_GROUP, who: FRIEND, name: '小北', text: '大家一起去樱花公园野餐真开心', at: T0 - 5 * MIN, addressed: true })
  m.memory.insert({
    at: T0 - 2 * H,
    window: WIN_GROUP,
    gist: '大家一起去樱花公园野餐真开心，气氛特别暖',
    kind: 'event',
    importance: 0.8,
    emotion: { name: '感动', intensity: 0.9, valence: 0.7 },
    about: FRIEND,
  })
  m.inner.connect({
    local: {
      chat: async () => {
        stepNo++
        return stepNo === 1
          ? '念头：刚刚路过公园突然想起野餐那天\n打算：无\n深想：否'
          : '念头：顺便看看今天天气怎么样\n打算：无\n深想：否'
      },
    },
  })

  await m.inner.step()
  const recallHist1 = m.emotion.history(20).filter((e) => e.source === 'recall' && e.name === '感动')
  assert.equal(recallHist1.length, 1, '独处回忆应温和唤起带情绪往事')
  assert.ok(recallHist1[0].i > 0 && recallHist1[0].i <= 0.3, `应为低强度情绪余韵，实际 ${recallHist1[0].i}`)

  // 5 分钟后再走一步：同一条记忆不应在 30 分钟内重复刷屏 rekindle
  advance(5 * MIN)
  await m.inner.step()
  const recallHist2 = m.emotion.history(20).filter((e) => e.source === 'recall' && e.name === '感动')
  assert.equal(recallHist2.length, 1, '30 分钟内同一回忆不重复触发 rekindle')
})

test('Task 1.3：梦境碎片按来源隐私分级写入 mind.journal（公开/仅管理员/跨人私密严格隔离）', async (t) => {
  // (a) 仅公开群聊来源 → visibility='shareable' 且无 ownerOnly
  {
    const { m } = makeMind(t, {
      random: () => 0.01,
      model: async ({ scene }) => scene === 'dream' ? '梦见一群橘猫在广场开演唱会。\n情绪强度=0.9' : '{}',
    })
    m.memory.insert({ at: T0 - H, window: WIN_GROUP, gist: '群里聊了橘猫和音乐节', kind: 'event', importance: 0.6 })
    const res = await m.sleeper.dream()
    assert.equal(res.remembered, true)
    const dreams = m.journal.unshared({ kind: 'dream' })
    assert.equal(dreams.length, 1)
    assert.equal(dreams[0].visibility, 'shareable')
    assert.equal(Boolean(dreams[0].meta?.ownerOnly), false)
    assert.equal(dreams[0].sourceRef, String(res.id))
  }

  // (b) 含管理员私密来源 → visibility='shareable' + meta.ownerOnly=true（群聊/他人私聊 0 泄露）
  {
    const { a } = makeAdapter(t, {
      random: () => 0.01,
      ask: async ({ scene }) => scene === 'dream' ? '梦见和管理员在海边藏秘密贝壳。\n情绪强度=0.9' : '{"episodes":[]}',
    })
    a.mind.memory.insert({
      at: T0 - H,
      window: WIN_OWNER,
      gist: '管理员私聊说想去海边散心',
      kind: 'event',
      importance: 0.7,
      extra: { secret: true },
    })
    const res = await a.mind.sleeper.dream()
    assert.equal(res.remembered, true)
    const dreams = a.mind.journal.unshared({ kind: 'dream' })
    assert.equal(dreams.length, 1)
    assert.equal(dreams[0].meta?.ownerOnly, true)

    const ownerCtx = a.contextFor({ chat: CHAT_OWNER })
    const groupCtx = a.contextFor({ chat: CHAT_GROUP })
    const friendCtx = a.contextFor({ chat: CHAT_FRIEND })
    assert.match(ownerCtx, /秘密贝壳/, '管理员私聊应可看到仅管理员可见的梦境')
    assert.doesNotMatch(groupCtx, /秘密贝壳/, '群聊绝对不能泄露管理员私密来源梦境')
    assert.doesNotMatch(friendCtx, /秘密贝壳/, '他人私聊绝对不能泄露管理员私密来源梦境')
  }

  // (c) 含非管理员好友私聊来源 → visibility='private'（不进 unshared，任何其他窗口 0 泄露）
  {
    const { a } = makeAdapter(t, {
      random: () => 0.01,
      ask: async ({ scene }) => scene === 'dream' ? '梦见小北偷偷告诉我他的密码箱。\n情绪强度=0.9' : '{"episodes":[]}',
    })
    a.mind.memory.insert({
      at: T0 - H,
      window: WIN_FRIEND,
      gist: '小北私聊跟我讲了他的心事',
      kind: 'event',
      importance: 0.7,
    })
    const res = await a.mind.sleeper.dream()
    assert.equal(res.remembered, true)
    assert.equal(a.mind.journal.unshared({ kind: 'dream' }).length, 0, '跨人私密梦境不得进入 unshared')
    const allDreams = a.mind.journal.recent({ kind: 'dream' })
    assert.equal(allDreams[0]?.visibility, 'private')
    assert.doesNotMatch(a.contextFor({ chat: CHAT_OWNER }), /密码箱/)
    assert.doesNotMatch(a.contextFor({ chat: CHAT_GROUP }), /密码箱/)
  }

  // (d) 传递血缘来源（derivedFrom 指向好友私聊记忆）→ 依然 fail-closed 为 private，严防跨窗泄露
  {
    const { m } = makeMind(t, {
      random: () => 0.01,
      model: async ({ scene }) => scene === 'dream' ? '梦见小北那把秘密吉他。\n情绪强度=0.9' : '{}',
    })
    const privId = m.memory.insert({
      at: T0 - 10 * 24 * H,
      window: WIN_FRIEND,
      gist: '小北私聊说自己偷偷练了一把秘密吉他',
      kind: 'event',
      importance: 0.7,
    })
    m.memory.insert({
      at: T0 - H,
      window: '',
      gist: '小北平时很喜欢练吉他',
      kind: 'semantic',
      importance: 0.7,
      extra: { derivedFrom: [privId] },
    })
    const res = await m.sleeper.dream()
    assert.equal(res.remembered, true)
    assert.equal(m.journal.unshared({ kind: 'dream' }).length, 0, '传递来源涉跨人私聊的梦境不得进入 unshared')
    assert.equal(m.journal.recent({ kind: 'dream' })[0]?.visibility, 'private')
  }

  // (e) 没记住的梦（remembered === false）不写入 inner_journal
  {
    const { m } = makeMind(t, {
      random: () => 0.99,
      model: async ({ scene }) => scene === 'dream' ? '模糊的云雾。\n情绪强度=0.1' : '{}',
    })
    m.memory.insert({ at: T0 - H, window: WIN_GROUP, gist: '群里聊天气', kind: 'event' })
    const res = await m.sleeper.dream()
    assert.equal(res.remembered, false)
    assert.equal(m.journal.recent({ kind: 'dream' }).length, 0)
  }
})

// =========================================================================
// Task 2: shareable 计划穿透、contextFor 升级、reach_owner 四级具体由头
// =========================================================================

test('Task 2.1：motivation.want 支持 shareable: true 穿透 act() 与 prompt()，未标 shareable 的 internal 计划仍拦截', async (t) => {
  const { m } = makeMind(t)
  let received = null
  m.motivation.offer({
    id: 'chat_topic',
    label: '聊话题',
    keywords: ['聊'],
    run: async ({ wants }) => {
      received = wants
      return { ok: true }
    },
  })

  m.motivation.want('聊一下私密心事', { strength: 0.8, internal: true })
  m.motivation.want('聊聊昨晚想到的科幻点子', { strength: 0.8, internal: true, shareable: true })

  const promptText = m.motivation.prompt({ owner: true })
  assert.match(promptText, /科幻点子/)
  assert.doesNotMatch(promptText, /私密心事/)

  await m.motivation.act('chat_topic')
  assert.deepEqual(received, ['聊聊昨晚想到的科幻点子'])
})

test('Task 2.2：reach_owner 按四级优先级挑选具体由头（shareable 计划 > 未分享 journal + markShared > 到期生活线索 > 心情时段文案）', async (t) => {
  // 优先级 1：内心活动生成的 shareable 计划穿透到 reach_owner
  {
    const { a, sent } = makeAdapter(t, {
      reply: '念头：刚才想到一款超有意思的独立游戏\n感受：兴奋 0.5\n打算：想找管理员聊聊这款独立游戏\n深想：否',
    })
    a.mind.journal.add({ kind: 'dream', text: '梦见去月球喝咖啡', visibility: 'shareable', at: T0 - H })
    await a.mind.inner.step()
    const res = await a.runAction('reach_owner')
    assert.equal(res.ok, true)
    assert.equal(sent.length, 1)
    assert.match(sent[0].note, /聊聊这款独立游戏/, '优先级 1 应使用具体可分享计划')
    // 优先级 1 使用了计划，未消耗未分享的梦境
    assert.equal(a.mind.journal.unshared({ kind: 'dream' }).length, 1)
  }

  // 优先级 2：无具体计划（即使有 missOwner 泛化文案）时优先选未分享梦境/日志，发出成功后自动 markShared，失败不标
  {
    let shouldDeliver = false
    const { a, sent } = makeAdapter(t, { deliver: () => shouldDeliver })
    a.mind.motivation.want('想管理员了，想找他说说话', { strength: 0.8, action: 'reach_owner' })
    const entry = a.mind.journal.add({ kind: 'dream', text: '梦见在云端骑鲸鱼看日出', visibility: 'shareable', at: T0 - H })

    const failed = await a.runAction('reach_owner')
    assert.equal(failed.ok, false)
    assert.equal(a.mind.journal.unshared({ kind: 'dream' }).length, 1, '发送未成功时不得 markShared')

    shouldDeliver = true
    const ok = await a.runAction('reach_owner')
    assert.equal(ok.ok, true)
    assert.match(sent.at(-1).note, /云端骑鲸鱼看日出/)
    assert.equal(a.mind.journal.unshared({ kind: 'dream' }).length, 0, '发送成功后必须自动 markShared')
    const after = a.mind.journal.recent({ kind: 'dream' }).find((e) => e.id === entry.id)
    assert.ok(after?.sharedAt != null)
  }

  // 优先级 3：无具体计划且无未分享日志时，选管理员名下到期的 life_thread 并关心进展
  {
    const { a, sent } = makeAdapter(t)
    const th = a.mind.threads.upsert({
      personId: OWNER,
      topic: '周五架构评审',
      detail: '重构存储层方案',
      status: 'open',
      scope: 'owner_private',
      window: WIN_OWNER,
      nextCheckAt: T0 - 10 * MIN,
    })
    const res = await a.runAction('reach_owner')
    assert.equal(res.ok, true)
    assert.match(sent[0].note, /周五架构评审/)
    assert.match(sent[0].note, /重构存储层方案/)
    const updated = a.mind.threads.list({ personId: OWNER }).find((x) => x.id === th.id)
    assert.equal(updated?.lastAskedAt, T0)
  }

  // 优先级 4：均无具体由头时，按当前心情与时段生成自然想念文案（不再硬写干巴巴的「想他了」）
  {
    const { a, sent } = makeAdapter(t)
    a.mind.emotion.feel([{ name: '快乐', intensity: 0.8, why: '听了好听的歌' }], { source: 'test' })
    const res = await a.runAction('reach_owner')
    assert.equal(res.ok, true)
    assert.doesNotMatch(sent[0].note, /由头：想他了。/)
    assert.match(sent[0].note, /下午闲下来了|心情挺不错/)
  }
})

test('Task 2.3：contextFor 注入精简 lastThought 与未分享梦境且严格三层隔离', async (t) => {
  // 公开可分享念头 → 管理员与群聊/好友均可看到精简念头背景
  {
    const { a, advance } = makeAdapter(t, {
      reply: '念头：突然想试试把橘子烤热了吃是什么味道\n感受：好奇 0.5\n打算：无\n深想：否',
    })
    await a.mind.inner.step()
    assert.match(a.contextFor({ chat: CHAT_OWNER }), /你刚才独自在想：突然想试试把橘子烤热了吃/)
    assert.match(a.contextFor({ chat: CHAT_GROUP }), /你刚才独自在想：突然想试试把橘子烤热了吃/)
    assert.match(a.contextFor({ chat: CHAT_FRIEND }), /你刚才独自在想：突然想试试把橘子烤热了吃/)
    assert.doesNotMatch(a.contextFor({ chat: CHAT_GROUP, publicOnly: true }), /橘子烤热/)

    // 超过 30 分钟不再注入
    advance(35 * MIN)
    assert.doesNotMatch(a.contextFor({ chat: CHAT_OWNER }), /橘子烤热/)
  }

  // 涉及管理员的念头（ownerOnly）与自省私密念头（private）→ 仅管理员私聊可见，非管理员聊天 0 泄露
  {
    const replies = [
      '念头：管理员刚才发的消息让我忍不住笑了一下\n感受：好笑 0.4\n打算：无\n深想：否',
      '念头：刚才有点自责，怕自己话说重了\n感受：自责 0.6\n打算：无\n深想：否',
    ]
    let i = 0
    const { a } = makeAdapter(t, { reply: () => replies[i++] })

    await a.mind.inner.step()
    assert.match(a.contextFor({ chat: CHAT_OWNER }), /忍不住笑了一下/)
    assert.doesNotMatch(a.contextFor({ chat: CHAT_GROUP }), /忍不住笑了一下/, 'ownerOnly 念头不得泄漏进群聊')
    assert.doesNotMatch(a.contextFor({ chat: CHAT_FRIEND }), /忍不住笑了一下/, 'ownerOnly 念头不得泄漏进好友私聊')

    await a.mind.inner.step()
    assert.match(a.contextFor({ chat: CHAT_OWNER }), /怕自己话说重了/, '管理员私聊允许私密念头')
    assert.doesNotMatch(a.contextFor({ chat: CHAT_GROUP }), /怕自己话说重了/, '私密念头严禁泄漏进群聊')
    assert.doesNotMatch(a.contextFor({ chat: CHAT_FRIEND }), /怕自己话说重了/, '私密念头严禁泄漏进好友私聊')
  }

  // 源自非管理员好友私聊的念头（即使小模型未写依据编号）→ 标为 crossPersonPrivate，任何其他窗口包括管理员私聊均 0 泄露
  {
    const { a } = makeAdapter(t, {
      reply: '念头：刚才小北说他下周要去偷偷相亲，真让人意外\n感受：惊讶 0.4\n打算：无\n深想：否',
    })
    a.mind.perceive({ window: WIN_FRIEND, who: FRIEND, name: '小北', text: '我下周要去偷偷相亲，别跟别人说', at: T0 - 2 * MIN })
    const st = await a.mind.inner.step()
    assert.equal(st.visibility, 'private')
    assert.equal(st.crossPersonPrivate, true)
    assert.doesNotMatch(a.contextFor({ chat: CHAT_OWNER }), /偷偷相亲/, '跨人私聊衍生的念头不得泄露进管理员私聊')
    assert.doesNotMatch(a.contextFor({ chat: CHAT_GROUP }), /偷偷相亲/, '跨人私聊衍生的念头不得泄露进群聊')
  }

  // 未分享公开梦境（10h 内）在管理员与群聊温和提示，超过 10h 或已分享后不再注入；system 会话不注入
  {
    const { a, advance } = makeAdapter(t)
    const d = a.mind.journal.add({ kind: 'dream', text: '梦见书架上的书全都飞起来唱歌', visibility: 'shareable', at: T0 - 2 * H })
    assert.match(a.contextFor({ chat: CHAT_OWNER }), /还记得的梦：梦见书架上的书全都飞起来唱歌/)
    assert.match(a.contextFor({ chat: CHAT_GROUP }), /还记得的梦：梦见书架上的书全都飞起来唱歌/)
    assert.doesNotMatch(a.contextFor({ chat: { chatId: 'system:tophub', kind: 'system' } }), /书架上的书/)

    a.mind.journal.markShared(d.id)
    assert.doesNotMatch(a.contextFor({ chat: CHAT_OWNER }), /书架上的书/, 'markShared 后不再提示')

    a.mind.journal.add({ kind: 'dream', text: '梦见去沙漠冲浪', visibility: 'shareable', at: T0 - 2 * H })
    advance(9 * H) // 距做梦 11h > 10h
    assert.doesNotMatch(a.contextFor({ chat: CHAT_OWNER }), /沙漠冲浪/, '超过 10 小时的旧梦不再注入')
  }
})

// =========================================================================
// Task 3: resolveOwnerAbsence 清除 outreach 失落、指数退避、missOwner 与参数
// =========================================================================

test('Task 3.1：管理员回复后同步清除 attachment 与 outreach 失落并重置连续未回计数；补录旧消息不误清', async (t) => {
  const { a, setNow } = makeAdapter(t)
  a.mind.updateSettings({ 'motivation.dailyOutreachCap': 0, 'motivation.outreachWaitHours': 4 })

  // 主动找管理员但一直未回 → 超过 4h 记为失落且 consecutiveMisses=1
  assert.equal((await a.reachOwner('分享一个好玩的段子')).ok, true)
  setNow(T0 + 5 * H)
  await a.innerTick()
  assert.ok(a.mind.emotion.state().active.some((e) => e.source === 'outreach' && e.name === '失落'))
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 1)

  // 同时挂一个 attachment 思念
  a.mind.emotion.feel([{ name: '思念', intensity: 0.6, target: OWNER, why: '好久没聊' }], { source: 'attachment' })

  // 补录一条早于本次未回时间的历史旧消息 → 不应误清失落与 consecutiveMisses
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '旧消息', recovered: true, time: (T0 + H) / 1000, messageId: 'old-1' })
  assert.ok(a.mind.emotion.state().active.some((e) => e.source === 'outreach' && e.name === '失落'))
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 1)

  // 管理员此刻真实回复 → 同时清除 attachment 与 outreach 失落，并清零 consecutiveMisses
  setNow(T0 + 6 * H)
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '刚忙完回来啦', messageId: 'live-1' })
  assert.equal(a.mind.emotion.state().active.some((e) => e.source === 'attachment'), false)
  assert.equal(a.mind.emotion.state().active.some((e) => e.source === 'outreach' && e.name === '失落'), false, '管理员回复后必须清除 outreach 失落')
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 0, '管理员回复后重置连续未回计数')
})

test('Task 3.2：连续未回触发指数退避（4h → 8h/当天停发 → 16h → 24h 上限），管理员回复后解除；dailyOutreachCap 持续生效', async (t) => {
  const { a, setNow } = makeAdapter(t)
  // 关闭日上限以便专注验证指数退避与 consecutiveMisses>=2 当天停发
  a.mind.updateSettings({ 'motivation.dailyOutreachCap': 0, 'motivation.outreachWaitHours': 4 })

  // 第 1 次主动找人（08:00 上海），5 小时未回 → miss #1（13:00），冷却 4h（至 17:00）
  const base = Date.UTC(2026, 11, 15, 0, 0, 0) // 上海 08:00
  setNow(base)
  assert.equal((await a.reachOwner('早安问候')).ok, true)

  setNow(base + 5 * H) // 上海 13:00
  await a.innerTick()
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 1)

  // 冷却期（+2h，未满 4h）内被拒
  setNow(base + 7 * H) // 上海 15:00
  const blocked1 = await a.reachOwner('还在忙吗')
  assert.equal(blocked1.ok, false)
  assert.match(blocked1.summary, /缓一缓/)

  // 过完 4h 冷却（+4.5h = 17:30）允许发第 2 次
  setNow(base + 9.5 * H) // 上海 17:30
  assert.equal((await a.reachOwner('下午茶时间')).ok, true)

  // 再过 4.5h 未回（22:00）→ miss #2，当天彻底停止重复催发
  setNow(base + 14 * H) // 上海 22:00
  await a.innerTick()
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 2)
  const blockedSameDay = await a.reachOwner('晚安')
  assert.equal(blockedSameDay.ok, false)
  assert.match(blockedSameDay.summary, /今天先不再打扰/)

  // missOwner 在 consecutiveMisses>=2 时也不再堆砌 reach_owner 打算
  a.mind.relations.touch(OWNER, base - 48 * H)
  const missedItems = a.missOwner()
  assert.ok(missedItems && missedItems.some((x) => x.name === '思念'))
  assert.equal(a.mind.motivation.state().wants.some((w) => w.action === 'reach_owner'), false, '连续 2 次未回时 missOwner 不再堆砌 reach_owner 打算')

  // 次日清晨（+5h = 次日 03:00，距 miss #2 仅 5h < 8h）仍处于 8h 指数退避冷却期
  setNow(base + 19 * H)
  const blockedNextDayEarly = await a.reachOwner('凌晨试探')
  assert.equal(blockedNextDayEarly.ok, false)
  assert.match(blockedNextDayEarly.summary, /缓一缓/)

  // 距 miss #2 满 8.5h 后可再次尝试（miss #3 → 冷却拉长到 16h）
  setNow(base + 22.5 * H)
  assert.equal((await a.reachOwner('第二天问候')).ok, true)
  setNow(base + 27 * H)
  await a.innerTick()
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 3)

  // 距 miss #3 仅 12h < 16h → 仍退避
  setNow(base + 39 * H)
  assert.equal((await a.reachOwner('12h 试探')).ok, false)

  // 距 miss #3 满 16.5h → 可发第 4 次；再未回 → miss #4，上限封顶 24h
  setNow(base + 43.5 * H)
  assert.equal((await a.reachOwner('16.5h 问候')).ok, true)
  setNow(base + 48 * H)
  await a.innerTick()
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 4)

  // 23h < 24h 被拒，24.5h（且跨天）允许
  setNow(base + 71 * H)
  assert.equal((await a.reachOwner('23h 试探')).ok, false)
  setNow(base + 72.5 * H)
  assert.equal((await a.reachOwner('24.5h 问候')).ok, true)

  // 管理员回复后重置退避计数，并验证 dailyOutreachCap 默认值 2 严格生效
  setNow(base + 73 * H)
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '我回来啦', messageId: 'back-1' })
  assert.equal(a.mind._store.get('outreach').consecutiveMisses, 0)

  a.mind.updateSettings({ 'motivation.dailyOutreachCap': 2 })
  setNow(base + 74 * H) // 当天已有 1 次（72.5h），再发 1 次达到上限 2
  assert.equal((await a.reachOwner('回来太好了')).ok, true)
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '嗯嗯', messageId: 'back-2' })
  setNow(base + 75 * H)
  const capped = await a.reachOwner('再发一次')
  assert.equal(capped.ok, false)
  assert.equal(capped.summary, '今天找够了')
})

test('Task 3.3：motivation.proactiveSocial 参数默认关闭且元数据完整', () => {
  const param = paramOf('motivation.proactiveSocial')
  assert.ok(param, 'motivation.proactiveSocial 必须存在于 PARAMS')
  assert.equal(param.group, 'motivation')
  assert.equal(param.def, false)
  assert.match(param.hint, /熟人群聊|好友私聊/)
})
