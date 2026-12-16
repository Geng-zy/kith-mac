import { test } from 'node:test'
import assert from 'node:assert/strict'
import { noticeText, typingEvent } from '../src/channels/qq/notices.js'
import { createRecallCache } from '../src/chat/recall-cache.js'
import { createNotifyEvents } from '../src/chat/notify-events.js'
import { createAttentionQueue } from '../src/chat/attention.js'
import { normalize } from '../src/core/config.js'

test('chat.recallReaction 配置默认值与归一化', () => {
  const def = normalize({})
  assert.equal(def.chat.recallReaction, 'tactful')
  assert.equal(normalize({ chat: { recallReaction: 'ignore' } }).chat.recallReaction, 'ignore')
  assert.equal(normalize({ chat: { recallReaction: 'invalid' } }).chat.recallReaction, 'tactful')
})

test('notices.js：撤回透传 messageId/operatorId/userId/groupId，input_status 解析 typingEvent', () => {
  const gRecall = noticeText(
    { post_type: 'notice', notice_type: 'group_recall', group_id: 99, user_id: 100, operator_id: 200, message_id: 7788 },
    { botQQ: '1', name: (q) => `U${q}` },
  )
  assert.equal(gRecall.kind, 'recall')
  assert.equal(gRecall.messageId, '7788')
  assert.equal(gRecall.operatorId, '200')
  assert.equal(gRecall.userId, '100')
  assert.equal(gRecall.groupId, '99')

  const fRecall = noticeText(
    { post_type: 'notice', notice_type: 'friend_recall', user_id: 100, message_id: 9900 },
    { botQQ: '1' },
  )
  assert.equal(fRecall.kind, 'recall')
  assert.equal(fRecall.messageId, '9900')
  assert.equal(fRecall.userId, '100')
  assert.equal(fRecall.groupId, '')

  const t1 = typingEvent({ post_type: 'notice', notice_type: 'notify', sub_type: 'input_status', user_id: 555, event_type: 1, status_text: '对方正在输入...' }, { botQQ: '1' })
  assert.equal(t1.chatId, 'private:555')
  assert.equal(t1.kind, 'private')
  assert.equal(t1.userId, '555')
  assert.equal(t1.active, true)

  const t0 = typingEvent({ post_type: 'notice', notice_type: 'notify', sub_type: 'input_status', user_id: 555, event_type: 0, status_text: '' }, { botQQ: '1' })
  assert.equal(t0.active, false)

  const tTextOnly = typingEvent({ post_type: 'notice', notice_type: 'notify', sub_type: 'input_status', user_id: 555, status_text: '对方正在输入...' }, { botQQ: '1' })
  assert.equal(tTextOnly.active, true)

  const tSelf = typingEvent({ post_type: 'notice', notice_type: 'notify', sub_type: 'input_status', user_id: 1, event_type: 1 }, { botQQ: '1' })
  assert.equal(tSelf, null)
})

test('recallCache：纯内存 TTL、容量上限与严格跨会话隔离', () => {
  let now = 1000
  const cache = createRecallCache({ ttlMs: 10_000, maxPerChat: 2, maxTotal: 3, now: () => now })

  cache.remember('private:100', 'm1', { userId: '100', nickname: '小甲', text: '私聊秘密' })
  cache.remember('group:100', 'm1', { userId: '100', nickname: '小甲', text: '群里消息' })

  // 严格按私聊/群聊作用域隔离，绝不跨会话泄露
  assert.equal(cache.get('private:100', 'm1')?.text, '私聊秘密')
  assert.equal(cache.get('qq:private:100', 'm1')?.text, '私聊秘密')
  assert.equal(cache.get('group:100', 'm1')?.text, '群里消息')
  assert.equal(cache.get('private:200', 'm1'), null)

  // 单会话上限淘汰最旧
  cache.remember('private:100', 'm2', { userId: '100', nickname: '小甲', text: '第二条' })
  cache.remember('private:100', 'm3', { userId: '100', nickname: '小甲', text: '第三条' })
  assert.equal(cache.get('private:100', 'm1'), null, '超出单会话上限的旧条应淘汰')
  assert.equal(cache.get('private:100', 'm3')?.text, '第三条')

  // 全局上限（maxTotal=3）
  assert.ok(cache.size() <= 3)

  // 重复 remember 同一 (chatId, mid) 刷新后，旧队列占位不得误删新条目
  cache.remember('private:100', 'm2', { userId: '100', nickname: '小甲', text: '刷新后的第二条' })
  cache.remember('private:300', 'm4', { userId: '300', nickname: '小丙', text: '新会话消息' })
  assert.equal(cache.get('private:100', 'm2')?.text, '刷新后的第二条', '刷新后的条目不应被旧队列项误淘汰')

  // TTL 过期后不可命中
  now += 15_000
  assert.equal(cache.get('private:100', 'm3'), null)
  assert.equal(cache.get('private:100', 'm2'), null)
  assert.equal(cache.get('group:100', 'm1'), null)
})

test('onNotice 撤回感知：tactful 命中注入轻提示且原文不落盘、未命中轻提示、ignore 完全忽略', async () => {
  let recallReaction = 'tactful'
  const logs = []
  const noticesFor = new Map()
  const recallCache = createRecallCache({ ttlMs: 60_000 })

  const { onNotice } = createNotifyEvents({
    getConfig: () => ({
      ownerQQ: '100',
      allow: { private: ['100'], groups: ['888'] },
      chat: { recallReaction },
    }),
    channels: {
      get: () => ({
        label: 'QQ',
        member: async () => ({ nickname: '小明' }),
        noticeText: (n, ctx) => noticeText(n.raw, { botQQ: '1', ...ctx }),
      }),
    },
    logChat: (chatId, who, text) => logs.push({ chatId, who, text }),
    noticesFor,
    sentIds: new Set(),
    isDisposed: () => false,
    hooks: null,
    titleFilter: { shouldIgnore: async () => false },
    channelOf: () => null,
    lastPoker: new Map(),
    pokeAt: new Map(),
    log: { info() {} },
    onMessage: async () => {},
    recallCache,
  })

  // 1) tactful 命中原文
  recallCache.remember('private:100', '5001', { userId: '100', nickname: '小明', text: '我刚才把名字打错成小明明了' })
  await onNotice({
    platform: 'qq',
    groupId: '',
    userId: '100',
    people: ['100'],
    raw: { post_type: 'notice', notice_type: 'friend_recall', user_id: 100, message_id: 5001 },
  })
  assert.equal(noticesFor.get('private:100')?.length, 1)
  assert.match(noticesFor.get('private:100')[0], /小明明/)
  assert.match(noticesFor.get('private:100')[0], /体面装作没看见/)
  // 撤回原文绝不落盘到 logChat
  assert.equal(logs.length, 1)
  assert.ok(!logs[0].text.includes('小明明'), '撤回原文不应写入持久化 chatlog')

  // 2) tactful 未命中原文（或跨会话）
  recallCache.remember('group:888', '5002', { userId: '100', nickname: '小明', text: '群里的话不该漏给私聊' })
  await onNotice({
    platform: 'qq',
    groupId: '',
    userId: '100',
    people: ['100'],
    raw: { post_type: 'notice', notice_type: 'friend_recall', user_id: 100, message_id: 5002 },
  })
  assert.equal(noticesFor.get('private:100')?.length, 2)
  assert.ok(!noticesFor.get('private:100')[1].includes('群里的话'), '严格作用域隔离，不能跨会话命中')
  assert.match(noticesFor.get('private:100')[1], /对方撤回了一条消息/)

  // 3) ignore 模式完全忽略
  recallReaction = 'ignore'
  const beforeLogs = logs.length
  const beforeNotes = noticesFor.get('private:100').length
  recallCache.remember('private:100', '5003', { userId: '100', nickname: '小明', text: '被忽略的撤回' })
  await onNotice({
    platform: 'qq',
    groupId: '',
    userId: '100',
    people: ['100'],
    raw: { post_type: 'notice', notice_type: 'friend_recall', user_id: 100, message_id: 5003 },
  })
  assert.equal(logs.length, beforeLogs, 'ignore 模式不记流水')
  assert.equal(noticesFor.get('private:100').length, beforeNotes, 'ignore 模式不注入提示')
})

test('onTyping 防抢话：私聊等待窗口内顺延触发，但受单轮总顺延硬上限约束', async () => {
  const pending = new Map()
  const flushed = []
  const queue = createAttentionQueue({
    MAX_MESSAGE_IMAGES: 8,
    RANK: { engaged: 1, interject: 2, must: 3 },
    askModel: async () => '',
    attentionBlocked: () => false,
    attentionPriority: () => 0,
    attentionQueue: new Map(),
    attentionRetryTimers: new Map(),
    bump: () => {},
    busy: new Map(),
    defaultModel: () => null,
    dsh: /** @type {any} */ ({}),
    flushing: new Set(),
    getConfig: () => ({ merge: { enabled: true, waitSec: 0.08, maxSec: 0.5, groupWaitSec: 0.2, groupMaxSec: 1 } }),
    getMind: () => null,
    groupBuf: new Map(),
    groupEngagedRun: new Map(),
    groupInterjects: new Map(),
    groupKey: (c) => c,
    groupMusts: new Map(),
    groupPrompt: async () => ({ text: '', query: '', observations: [], speakers: [], images: [] }),
    groupRefs: new Map(),
    isBusy: () => false,
    isDisposed: () => false,
    isOwner: () => false,
    isSessionBackoff: () => false,
    lastSpeaker: new Map(),
    log: { info() {}, debug() {}, error() {} },
    pending,
    pushToSession: async (chat) => { flushed.push({ chatId: chat.chatId, at: Date.now() }) },
    release: () => {},
    running: new Map(),
    secretaryLogs: new Map(),
    secretaryStats: {},
    secretaryStatsFile: '',
    stickerStash: { hint: () => '' },
    targetModel: () => null,
    turnEpochs: new Map(),
    writeJson: () => {},
    typingExtendMs: 60,
    typingMaxExtendMs: 120,
  })

  const start = Date.now()
  queue.enqueue({ chatId: 'private:77', kind: 'private' }, [{ type: 'text', text: '第一句' }], '77', false, 'must')

  // 40ms 后收到正在输入，应该顺延
  await new Promise((r) => setTimeout(r, 40))
  assert.equal(queue.onTyping({ chatId: 'private:77', kind: 'private', userId: '77', active: true }), true)
  // 停止输入事件不应顺延
  assert.equal(queue.onTyping({ chatId: 'private:77', kind: 'private', userId: '77', active: false }), false)
  // 群聊事件不应顺延私聊
  assert.equal(queue.onTyping({ chatId: 'group:77', kind: 'group', userId: '77', active: true }), false)

  // 连续发多次 typing，达到 120ms 硬上限后不再顺延，确保不会永远卡死不回
  await new Promise((r) => setTimeout(r, 50))
  queue.onTyping({ chatId: 'private:77', kind: 'private', userId: '77', active: true })
  await new Promise((r) => setTimeout(r, 50))
  queue.onTyping({ chatId: 'private:77', kind: 'private', userId: '77', active: true })
  await new Promise((r) => setTimeout(r, 50))
  const capped = queue.onTyping({ chatId: 'private:77', kind: 'private', userId: '77', active: true })
  assert.equal(capped, false, '达到单轮总顺延上限后必须停止顺延')

  // 等待触发完成
  await new Promise((r) => setTimeout(r, 120))
  assert.equal(flushed.length, 1, '最终必须正常触发回复')
  const elapsed = flushed[0].at - start
  assert.ok(elapsed >= 130, `顺延后应晚于原始 80ms 窗口触发，实际 ${elapsed}ms`)
  assert.ok(elapsed < 400, `受总顺延上限约束，不能无限拖延，实际 ${elapsed}ms`)
})
