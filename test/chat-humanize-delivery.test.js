// M1-C 拟人发送节奏、群聊保媒体、私聊引用、投递期插话中断与场景化短语音的接缝测试。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bubbleDelay, parseReply } from '../src/chat/reply.js'
import { createDeliverTurn } from '../src/chat/deliver-turn.js'
import { createVoiceSender } from '../src/chat/send-voice.js'
import { createAttentionQueue } from '../src/chat/attention.js'
import { createSessionEventHandler } from '../src/chat/session-events.js'
import { createHubRuntime } from '../src/chat/hub-runtime.js'

function makeDeliverHarness(opts = {}) {
  const outputScope = new AsyncLocalStorage()
  const failStore = new AsyncLocalStorage()
  const sent = []
  const pauses = []
  const recorded = []
  const turnSendLocks = new Map()
  const deliverCancels = opts.deliverCancels || new Map()
  const groupRefs = opts.groupRefs || new Map()
  const cfg = {
    enabled: true,
    dryRun: false,
    chat: { thinkingGuard: false },
    voice: { enabled: true, autoMaxChars: 30, autoChance: 0, ...(opts.voice || {}) },
    stickers: { enabled: true, autoChance: 0, ...(opts.stickers || {}) },
  }
  const deliverTurn = createDeliverTurn({
    audienceRevision: () => 'rev1',
    blockSessionPrivacy: () => {},
    bubbleDelay: (next) => bubbleDelay(next, () => 0.5),
    capOutboundText: (items) => items,
    chatInfo: (chatId) => {
      const [kind, id] = String(chatId).split(':')
      return { kind: kind || 'private', id: id || '1', platform: 'qq' }
    },
    cleanOutboundSegments: (segs) => segs,
    cleanOutboundText: (t) => String(t ?? ''),
    cleaningFor: () => ({}),
    dataDir: () => tmpdir(),
    failStore,
    getConfig: () => cfg,
    groupKey: (id) => id,
    groupRefs,
    guardReply: (t) => String(t ?? ''),
    isDisposed: () => false,
    localImageBlocked: () => false,
    log: { info() {}, warn() {}, debug() {} },
    mood: () => ({ voice: 1, sticker: 1, delay: 1 }),
    outputScope,
    parseReply,
    pause: opts.pause || (async (ms) => { pauses.push(ms) }),
    polishChatProse: (t) => t,
    sendImage: async (chatId, src, replyId, userId) => {
      const scope = outputScope.getStore()
      sent.push({ kind: 'image', chatId, value: src, replyId, userId })
      scope?.delivered.push({ kind: 'image', value: src })
      return true
    },
    sendSticker: async (chatId, query, replyId, userId) => {
      const scope = outputScope.getStore()
      sent.push({ kind: 'sticker', chatId, value: query, replyId, userId })
      scope?.delivered.push({ kind: 'sticker', value: query })
      return true
    },
    sendText: async (chatId, text, replyId, _missed, userId) => {
      const scope = outputScope.getStore()
      sent.push({ kind: 'text', chatId, value: text, replyId, userId })
      scope?.delivered.push({ kind: 'text', value: text })
      return true
    },
    sendVoice: async (chatId, text, replyId, userId) => {
      const scope = outputScope.getStore()
      sent.push({ kind: 'voice', chatId, value: text, replyId, userId })
      scope?.delivered.push({ kind: 'voice', value: text })
      return true
    },
    silenceTurn: () => {},
    stickers: {
      pickForReply: opts.pickForReply || (() => null),
      match: (q) => (q ? { md5: 'm1', name: String(q) } : null),
    },
    turnSendLocks,
    deliverCancels,
    workspaceDirOf: () => tmpdir(),
    getMind: () => opts.mind || null,
    recordReply: (chatId, delivered) => { recorded.push({ chatId, delivered: delivered.slice() }) },
    pokeBack: async (chatId) => {
      sent.push({ kind: 'poke', chatId })
      return true
    },
    random: opts.random || (() => 0.1),
  })
  const deliver = (chatId, text, deliverOpts = {}) => outputScope.run(
    { chatId, delivered: [], queued: 0, simulated: 0, blocked: false, allowPromptEcho: false },
    () => deliverTurn(chatId, text, deliverOpts),
  )
  return { deliver, sent, pauses, recorded, turnSendLocks, deliverCancels, groupRefs }
}

test('deliverTurn：群聊超过 3 条时合并相邻文本气泡并保留末尾表情和戳一戳', async () => {
  const h = makeDeliverHarness()
  await h.deliver('group:555', '第一句|||第二句|||第三句|||<sticker:开心><poke>')
  assert.equal(h.sent.length, 3, '群聊仍保持最多 3 条')
  assert.deepEqual(h.sent.map((x) => x.kind), ['text', 'sticker', 'poke'])
  assert.equal(h.sent[0].value, '第一句\n第二句\n第三句')
  assert.equal(h.sent[1].value, '开心')
})

test('deliverTurn：微反应气泡 220–450ms 快连发，语音气泡前按文本长度估算 1500–4500ms 录音停顿', async () => {
  const h = makeDeliverHarness()
  await h.deliver('private:1', '等我一下|||？|||<voice>晚安啦做个好梦哦明天见</voice>')
  assert.equal(h.sent.length, 3)
  assert.equal(h.pauses.length, 2)
  assert.ok(h.pauses[0] >= 220 && h.pauses[0] <= 450, `微反应停顿应在 220–450ms，实际 ${h.pauses[0]}`)
  assert.ok(h.pauses[1] >= 1500 && h.pauses[1] <= 4500, `语音录音停顿应在 1500–4500ms，实际 ${h.pauses[1]}`)
})

test('deliverTurn：私聊透传 replyId 且不带 @；群聊单人最新条不机械叠加 @', async () => {
  const h = makeDeliverHarness()
  // 1) 私聊直接透传 replyId
  await h.deliver('private:10', '收到这条啦', { replyId: '9001' })
  assert.equal(h.sent[0].replyId, '9001')
  assert.equal(h.sent[0].userId, undefined, '私聊不该带 @')

  // 2) 私聊连发多条后通过 <reply:1> 引用较早那条
  h.groupRefs.set('private:10', { 1: { mid: '8001', mention: false }, 2: { mid: '8002', mention: false } })
  await h.deliver('private:10', '<reply:1>先回你前面那条')
  assert.equal(h.sent[1].replyId, '8001')
  assert.equal(h.sent[1].userId, undefined)

  // 3) 群聊单人且目标紧邻最新一条（mention: false）→ 只引用不叠加 @
  await h.deliver('group:556', '好呀', { autoReply: { mid: '7001', uid: '779', mention: false } })
  assert.equal(h.sent[2].replyId, '7001')
  assert.equal(h.sent[2].userId, undefined)

  // 4) 群聊非最新一条（mention: true）→ 保留引用与 @
  await h.deliver('group:556', '收到前面那条', { autoReply: { mid: '7000', uid: '779', mention: true } })
  assert.equal(h.sent[3].replyId, '7000')
  assert.equal(h.sent[3].userId, '779')
})

test('deliverTurn：含表情混合轮次可只把短文本气泡转为语音，保留其余文字/表情气泡', async () => {
  // 1) 短文本 + 表情包混合轮次
  const h1 = makeDeliverHarness({ voice: { enabled: true, autoMaxChars: 30, autoChance: 1 }, random: () => 0.1 })
  await h1.deliver('private:1', '晚安啦好梦|||<sticker:卖萌>')
  assert.deepEqual(h1.sent.map((x) => x.kind), ['voice', 'sticker'])
  assert.equal(h1.sent[0].value, '晚安啦好梦')

  // 2) 长文本 + 短文本混合轮次：只把符合长度的短气泡转语音，长文本保留文字
  const h2 = makeDeliverHarness({ voice: { enabled: true, autoMaxChars: 20, autoChance: 1 }, random: () => 0.1 })
  await h2.deliver('private:1', '这是一段超过二十个字阈值所以应该保持文字形态发出的详细说明内容|||晚安啦')
  assert.deepEqual(h2.sent.map((x) => x.kind), ['text', 'voice'])
  assert.equal(h2.sent[1].value, '晚安啦')
})

test('sendVoice：剥离出的 <face>/emoji 补发为文字前有自然停顿，不再 0 延迟瞬发', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-voice-delay-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const wav = join(dir, 'v.wav')
  writeFileSync(wav, Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(64)]))

  const events = []
  const pauses = []
  const sendVoice = createVoiceSender({
    cleanOutboundText: (s) => String(s ?? ''),
    cleaningFor: () => ({}),
    channelOf: () => ({ caps: { voice: true } }),
    getConfig: () => ({ enabled: true, dryRun: false, voice: { emojiSeparate: true } }),
    audienceRevision: () => 'r1',
    outputScope: new AsyncLocalStorage(),
    mind: null,
    tts: { speak: async () => ({ engine: 'test', file: wav }) },
    sendText: async (_chatId, text) => { events.push({ kind: 'text', text }); return true },
    sendSegments: async () => { events.push({ kind: 'record' }); return true },
    log: { warn() {}, debug() {} },
    failStore: new AsyncLocalStorage(),
    definiteFailure: () => false,
    pause: async (ms) => { pauses.push(ms); events.push({ kind: 'pause', ms }) },
    random: () => 0.5,
  })

  const ok = await sendVoice('private:1', '晚安啦<face:呲牙>😁')
  assert.equal(ok, true)
  assert.equal(pauses.length, 1)
  assert.ok(pauses[0] >= 350 && pauses[0] <= 800, `补发停顿应在 350–800ms，实际 ${pauses[0]}`)
  assert.deepEqual(events.map((e) => e.kind), ['record', 'pause', 'text'])
})

test('私聊多气泡投递期插话：优雅中止尚未发出的旧气泡、保留已发记录并立刻进入下一轮（不等 35 秒）', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-interrupt-'))
  const oldDataDir = process.env.KITH_DATA_DIR
  process.env.KITH_DATA_DIR = dir
  t.after(() => {
    runtime.dispose()
    if (oldDataDir === undefined) delete process.env.KITH_DATA_DIR
    else process.env.KITH_DATA_DIR = oldDataDir
    rmSync(dir, { recursive: true, force: true })
  })

  const cfg = {
    enabled: true,
    dryRun: false,
    debug: false,
    merge: { enabled: false, waitSec: 0, maxSec: 0, groupWaitSec: 0, groupMaxSec: 0 },
    chat: { thinkingGuard: false },
    voice: { enabled: false, autoMaxChars: 80, autoChance: 0 },
    stickers: { enabled: false, autoChance: 0 },
  }
  const runtime = createHubRuntime({
    dsh: {},
    getConfig: () => cfg,
    log: { info() {}, warn() {}, debug() {} },
    channels: undefined,
    onebot: { async call() { return {} }, start() {}, stop() {}, restart() {}, state: 'stopped' },
    outbox: false,
    getMind: () => null,
  })

  const sent = []
  const recorded = []
  const pushed = []
  /** @type {{ promise: Promise<void>, resolve: () => void }} */
  const bubble1Sent = Promise.withResolvers()
  /** @type {{ promise: Promise<void>, resolve: () => void }} */
  const nextTurnStarted = Promise.withResolvers()

  const deliverTurn = createDeliverTurn({
    audienceRevision: () => 'rev1',
    blockSessionPrivacy: () => {},
    bubbleDelay: () => 10_000, // 若不被中断，剩余气泡会等待 30 秒
    capOutboundText: (items) => items,
    chatInfo: () => ({ kind: 'private', id: '42', platform: 'qq' }),
    cleanOutboundSegments: (segs) => segs,
    cleanOutboundText: (s) => String(s ?? ''),
    cleaningFor: () => ({}),
    dataDir: () => dir,
    failStore: runtime.failStore,
    getConfig: () => cfg,
    groupKey: (id) => id,
    groupRefs: runtime.groupRefs,
    guardReply: (s) => String(s ?? ''),
    isDisposed: runtime.isDisposed,
    localImageBlocked: () => false,
    log: { info() {}, warn() {}, debug() {} },
    mood: () => ({ voice: 1, sticker: 1, delay: 1 }),
    outputScope: runtime.outputScope,
    parseReply,
    pause: runtime.pause,
    polishChatProse: (s) => s,
    sendImage: async () => true,
    sendSticker: async () => true,
    sendText: async (chatId, value) => {
      const scope = runtime.outputScope.getStore()
      sent.push({ chatId, value })
      scope?.delivered.push({ kind: 'text', value })
      if (sent.length === 1) bubble1Sent.resolve()
      return true
    },
    sendVoice: async () => true,
    silenceTurn: () => {},
    stickers: { pickForReply: () => null, match: () => null },
    turnSendLocks: runtime.turnSendLocks,
    deliverCancels: runtime.deliverCancels,
    workspaceDirOf: () => dir,
    getMind: () => null,
    recordReply: (chatId, delivered) => { recorded.push({ chatId, delivered: delivered.slice() }) },
    pokeBack: async () => false,
  })

  const deliver = (chatId, text, opts = {}) => runtime.outputScope.run(
    { chatId, delivered: [], queued: 0, simulated: 0, blocked: false, allowPromptEcho: false },
    () => deliverTurn(chatId, text, opts),
  )

  const { enqueue, flush } = createAttentionQueue({
    MAX_MESSAGE_IMAGES: 8,
    RANK: { engaged: 1, interject: 2, must: 3 },
    askModel: async () => '',
    attentionBlocked: () => false,
    attentionPriority: () => 2,
    attentionQueue: runtime.attentionQueue,
    attentionRetryTimers: runtime.attentionRetryTimers,
    bump: runtime.bump,
    busy: runtime.busy,
    defaultModel: () => null,
    dsh: {},
    flushing: runtime.flushing,
    getConfig: () => cfg,
    getMind: () => null,
    groupBuf: runtime.groupBuf,
    groupEngagedRun: runtime.groupEngagedRun,
    groupInterjects: runtime.groupInterjects,
    groupKey: (id) => id,
    groupMusts: runtime.groupMusts,
    groupPrompt: async () => ({ text: '', query: '', observations: [], speakers: [], images: [] }),
    groupRefs: runtime.groupRefs,
    isBusy: (id) => runtime.busy.has(id),
    interruptDelivery: runtime.interruptDelivery,
    isDisposed: runtime.isDisposed,
    isOwner: () => true,
    isSessionBackoff: () => false,
    lastSpeaker: runtime.lastSpeaker,
    log: { info() {}, debug() {}, error() {} },
    pending: runtime.pending,
    pushToSession: async (chat, content) => {
      pushed.push({ chatId: chat.chatId, text: content[0]?.text || '' })
      nextTurnStarted.resolve()
    },
    release: runtime.release,
    running: runtime.running,
    secretaryLogs: runtime.secretaryLogs,
    secretaryStats: runtime.secretaryStats,
    secretaryStatsFile: runtime.secretaryStatsFile,
    stickerStash: runtime.stickerStash,
    targetModel: () => null,
    turnEpochs: runtime.turnEpochs,
    writeJson: () => {},
  })

  runtime.bindHooks({
    stopTyping() {},
    clearRunning: (id) => runtime.running.delete(id),
    rememberFinished() {},
    flush,
    drainAttention() {},
    closeSubsystems() {},
  })

  const chatId = 'private:42'
  runtime.sessionToChat.set('s1', chatId)
  const st = { lastTurn: -1, text: '', senders: new Set(['42']), runToken: 1 }
  runtime.turnState.set('s1', st)
  runtime.busy.set(chatId, Date.now())
  runtime.running.set(chatId, 1)
  runtime.turnEpochs.set(chatId, { token: 1, st })

  const onEvent = createSessionEventHandler({
    sessionKey: (id) => String(id || ''),
    sessionToChat: runtime.sessionToChat,
    chatOfSession: () => chatId,
    turnState: runtime.turnState,
    running: runtime.running,
    turnCurrent: () => true,
    markRunning: () => 1,
    accountUsage: () => 0,
    sessionTarget: runtime.sessionTarget,
    reasoningOf: () => '',
    assistantReplyText: (m) => (m?.content || []).map((b) => b.text).join(''),
    cleaningFor: () => ({}),
    blockSessionPrivacy: () => {},
    log: { info() {}, warn() {}, debug() {} },
    getConfig: () => cfg,
    getMind: () => null,
    noteUsage: () => {},
    takeInterim: () => null,
    extractReply: (s) => String(s ?? ''),
    guardReply: (s) => String(s ?? ''),
    chainSend: runtime.chainSend,
    deliver,
    map: () => ({ chats: { [chatId]: { sessionId: 's1', mode: 'live', privacyRevision: { live: 'rev1' } } } }),
    audienceRevision: () => 'rev1',
    release: runtime.release,
    rememberFinished: () => {},
    slowNoticeSent: runtime.slowNoticeSent,
    clearSlowNotices: runtime.clearSlowNotices,
    clearRunning: (id) => runtime.running.delete(id),
    stopTyping: () => {},
    rescueFromThinking: () => '',
    isSilence: () => false,
    requestReplyRewrite: () => {},
    completedTurn: (d) => d?.reason?.kind === 'completed',
    redact: (s) => s,
    recoverReply: () => false,
    debugWaiters: runtime.debugWaiters,
    turnSessionCurrent: () => true,
    outputSources: runtime.outputSources,
    turnEpochs: runtime.turnEpochs,
    sendChain: runtime.sendChain,
  })

  // 1) 触发 turn/end：清空 running，开始发 4 条气泡（每条之间原本要停 10 秒）
  onEvent({ id: 's1' }, { type: 'turn/start', data: { turn: 1 } })
  onEvent({ id: 's1' }, { type: 'assistant/message', data: { turn: 1, message: { content: [{ type: 'text', text: '旧气泡1|||旧气泡2|||旧气泡3|||旧气泡4' }] } } })
  onEvent({ id: 's1' }, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })

  // 2) 等第 1 条气泡发出，进入第 1→2 条停顿期
  await Promise.race([
    bubble1Sent.promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('第 1 条气泡未在预期时间内发出')), 2000)),
  ])
  assert.equal(runtime.running.has(chatId), false, 'turn/end 已清 running')
  assert.equal(runtime.busy.has(chatId), true, '多气泡投递期间仍占着 busy')

  // 3) 投递中途用户发来新插话：应在极短时间内中止旧气泡并进入下一轮，而非等 35 秒
  const startedAt = Date.now()
  enqueue({ chatId, kind: 'private' }, [{ type: 'text', text: '【私聊】用户：等等我换个问题' }], '42', false, 'must', { observedText: '等等我换个问题', messageId: 'm200' })
  await Promise.race([
    nextTurnStarted.promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('私聊投递期插话卡死，未及时进入下一轮')), 2000)),
  ])
  const elapsed = Date.now() - startedAt

  assert.ok(elapsed < 1000, `应在 1 秒内切入下一轮，实际 ${elapsed}ms`)
  assert.deepEqual(sent.map((x) => x.value), ['旧气泡1'], '尚未发出的旧气泡 2/3/4 应被优雅中止')
  assert.equal(recorded.length, 1, '已发出的旧气泡 1 必须保留记录')
  assert.deepEqual(recorded[0].delivered, [{ kind: 'text', value: '旧气泡1' }])
  assert.equal(runtime.turnSendLocks.has(chatId), false, '旧投递锁应已正确释放')
  assert.equal(pushed.length, 1)
  assert.match(pushed[0].text, /等等我换个问题/)
})

test('createAttentionQueue：私聊连发多条时编号并写入 refs，供 <reply:编号> 引用较早消息', async () => {
  const pushed = []
  const groupRefs = new Map()
  const pending = new Map()
  const busy = new Map()
  const q = createAttentionQueue({
    MAX_MESSAGE_IMAGES: 8,
    RANK: { engaged: 1, interject: 2, must: 3 },
    askModel: async () => '',
    attentionBlocked: () => false,
    attentionPriority: () => 2,
    attentionQueue: new Map(),
    attentionRetryTimers: new Map(),
    bump: () => {},
    busy,
    defaultModel: () => null,
    dsh: {},
    flushing: new Set(),
    getConfig: () => ({ merge: { enabled: true, waitSec: 5, maxSec: 10, groupWaitSec: 5, groupMaxSec: 10 } }),
    getMind: () => null,
    groupBuf: new Map(),
    groupEngagedRun: new Map(),
    groupInterjects: new Map(),
    groupKey: (id) => id,
    groupMusts: new Map(),
    groupPrompt: async () => ({ text: '', query: '', observations: [], speakers: [], images: [] }),
    groupRefs,
    isBusy: () => false,
    isDisposed: () => false,
    isOwner: () => true,
    isSessionBackoff: () => false,
    lastSpeaker: new Map(),
    log: { info() {}, debug() {}, error() {} },
    pending,
    pushToSession: async (_chat, content) => { pushed.push(content[0]?.text || '') },
    release: () => {},
    running: new Map(),
    secretaryLogs: new Map(),
    secretaryStats: {},
    secretaryStatsFile: '',
    stickerStash: { hint: () => '' },
    targetModel: () => null,
    turnEpochs: new Map(),
    writeJson: () => {},
  })

  q.enqueue({ chatId: 'private:9', kind: 'private' }, [{ type: 'text', text: '【私聊】小明(9)：第一条问天气' }], '9', false, 'must', { observedText: '第一条问天气', messageId: 'm101' })
  q.enqueue({ chatId: 'private:9', kind: 'private' }, [{ type: 'text', text: '【私聊】小明(9)：第二条问午饭' }], '9', false, 'must', { observedText: '第二条问午饭', messageId: 'm102' })
  await q.flush('private:9')

  assert.equal(pushed.length, 1)
  assert.match(pushed[0], /\[1\] 【私聊】小明\(9\)：第一条问天气/)
  assert.match(pushed[0], /\[2\] 【私聊】小明\(9\)：第二条问午饭/)
  assert.match(pushed[0], /<reply:编号>/)
  assert.equal(groupRefs.get('private:9')?.[1]?.mid, 'm101')
  assert.equal(groupRefs.get('private:9')?.[2]?.mid, 'm102')

  // 下一轮私聊无 messageId 时，旧引用编号表应被清空而非残留旧轮次
  q.enqueue({ chatId: 'private:9', kind: 'private' }, [{ type: 'text', text: '【私聊】小明(9)：无编号系统消息' }], '9', false, 'must', { observedText: '无编号系统消息' })
  await q.flush('private:9')
  assert.deepEqual(groupRefs.get('private:9'), {}, '无有效 messageId 的新一轮私聊不得残留旧轮次的引用编号')
})

test('M1-D Task 0 回归：含代码块回复不把同轮短文字转语音；整轮转语音保留 replyTo；recoverReply 尊重 interrupted', async () => {
  // 1) 含代码块回复：同轮短文本不触发 voice.autoChance
  const hCode = makeDeliverHarness({ voice: { enabled: true, autoMaxChars: 50, autoChance: 1 }, random: () => 0.05 })
  await hCode.deliver('private:1', '看下这段|||\n```js\nconsole.log(1)\n```')
  assert.deepEqual(hCode.sent.map((x) => x.kind), ['text', 'text'], '含代码块的轮次不得把同轮短文字概率转语音')

  // 2) 整轮纯短文本合并转语音（autoChance / wantVoice）保留首个显式 <reply:N> 指向
  const hQuote = makeDeliverHarness({ voice: { enabled: true, autoMaxChars: 50, autoChance: 1 }, random: () => 0.05 })
  hQuote.groupRefs.set('private:1', { 1: { mid: 'm-quote-1', mention: false } })
  await hQuote.deliver('private:1', '<reply:1>好呀|||晚安啦')
  assert.deepEqual(hQuote.sent.map((x) => x.kind), ['voice'])
  assert.equal(hQuote.sent[0].replyId, 'm-quote-1', '整轮短文本合并转语音应保留显式 replyTo 指向')

  const hWant = makeDeliverHarness({ voice: { enabled: true, autoMaxChars: 10, autoChance: 0 } })
  hWant.groupRefs.set('private:1', { 2: { mid: 'm-quote-2', mention: false } })
  await hWant.deliver('private:1', '<reply:2>好的用语音告诉你', { wantVoice: true })
  assert.deepEqual(hWant.sent.map((x) => x.kind), ['voice'])
  assert.equal(hWant.sent[0].replyId, 'm-quote-2', 'wantVoice 兜底转语音也应保留显式 replyTo 指向')

  // 3) recoverReply 期间被私聊新插话打断（interrupted === true）时不再发出过时兜底回复
  const { createTurnState } = await import('../src/chat/turn-state.js')
  const turnEpochs = new Map([['private:1', { token: 7, interrupted: false }]])
  const delivered = []
  let resolveAsk
  const askPending = new Promise((r) => { resolveAsk = r })
  const ts = createTurnState({
    BUSY_MAX_MS: 60_000,
    CHAT_STYLE_INSTRUCTION: '自然短句',
    MARKER_INSTRUCTION: '',
    SOURCE_KIND: 'kith',
    archiveQuietly: () => {},
    askModel: async () => { await askPending; return '过时的兜底回复' },
    audienceRevision: () => 'rev1',
    busy: new Map(),
    checkAllowed: () => ({ allowed: true }),
    createSession: async () => 's2',
    debugWaiters: new Map(),
    deliver: async (_id, text) => { delivered.push(text) },
    dsh: {},
    encodeForHandoff: () => {},
    getConfig: () => ({ enabled: true, debug: false }),
    getMind: () => null,
    guardReply: (s) => String(s ?? ''),
    isMuted: () => false,
    isSilence: () => false,
    levelFor: () => 'full',
    log: { debug() {}, warn() {} },
    map: () => ({ chats: { 'private:1': { sessionId: 's1', mode: 'live', privacyRevision: { live: 'rev1' } } } }),
    mounted: new Map(),
    randomUUID: () => 'u1',
    release: () => {},
    running: new Map(),
    runningTimers: new Map(),
    sessionKey: (id) => String(id || ''),
    sessionToChat: new Map(),
    sourcesFor: () => ({ system: new Map(), memory: [], userText: '' }),
    stopTyping: () => {},
    turnEpochs,
    turnMaxMs: () => 0,
    turnSeq: 0,
    withPromptCapture: (_s, fn) => fn(),
    isDisposed: () => false,
  })
  const st = { retry: { chat: { chatId: 'private:1', kind: 'private' }, persona: '人设', text: '在吗' } }
  assert.equal(ts.recoverReply('private:1', 's1', st, 7), true)
  turnEpochs.get('private:1').interrupted = true
  resolveAsk()
  await new Promise((r) => setTimeout(r, 20))
  assert.deepEqual(delivered, [], '兜底期间被私聊新插话打断后不得发出过时兜底回复')
})
