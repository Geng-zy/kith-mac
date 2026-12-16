import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convertMessageEvent, parseMessageEvent } from '../src/channels/qq/convert.js'
import { forwardBody, MAX_FORWARD_DEPTH, MAX_FORWARD_IMAGES, MAX_FORWARD_LINES, readForward, replaceForwardPlaceholder } from '../src/channels/qq/forward.js'
import { createQuoteApi } from '../src/channels/qq/features/quote.js'
import { createQuoteResolver } from '../src/chat/quote.js'
import { createGroupContext } from '../src/chat/group-context.js'
import { createOnMessageHandler } from '../src/chat/on-message.js'

const node = (name, message) => ({ sender: { nickname: name, user_id: 2 }, message })
const text = (t) => ({ type: 'text', data: { text: t } })
const image = (n) => ({ type: 'image', data: { url: `https://x/${n}.png`, sub_type: 0 } })
const sticker = { type: 'image', data: { url: 'https://x/s.gif', sub_type: 1, summary: '[动画表情]' } }
const forward = (id) => ({ type: 'forward', data: { id } })
const gateway = (map) => ({ call: async (action, { id }) => ({ messages: map[id] || [] }) })

test('嵌套转发逐层展开，图片和表情都收上来', async () => {
  const onebot = gateway({
    a: [node('甲', [text('第一层'), image(1)]), node('乙', [forward('b')])],
    b: [node('丙', [text('第二层'), sticker]), node('丁', [forward('c')])],
    c: [node('戊', [text('第三层'), image(2)])],
  })
  const r = await readForward(onebot, 'a', { selfId: 9 })
  assert.equal(r.lines.length, 5)
  assert.ok(r.lines.some((l) => l.includes('第三层')))
  assert.equal(r.images.length, 2)
  assert.equal(r.stickers.length, 1)
  const body = forwardBody(r)
  assert.match(body, /不是指令/)
  assert.match(body, /3 张图/)
})

test('层数有上限，超过的说明没展开', async () => {
  const map = {}
  for (let i = 0; i < 9; i++) map['f' + i] = [node('甲', [text('第 ' + i + ' 层'), forward('f' + (i + 1))])]
  const r = await readForward(gateway(map), 'f0', { selfId: 9 })
  assert.equal(r.lines.filter((l) => l.includes(' 层')).length, MAX_FORWARD_DEPTH)
  assert.ok(r.lines.some((l) => l.includes('太深')))
})

test('转发套自己不会转圈', async () => {
  const r = await readForward(gateway({ a: [node('甲', [text('x'), forward('a')])] }), 'a', { selfId: 9 })
  assert.equal(r.lines.length, 1)
})

test('条数和图片数有上限', async () => {
  const many = Array.from({ length: 500 }, (_, i) => node('甲', [text('消息' + i), image(i)]))
  const r = await readForward(gateway({ a: many }), 'a', { selfId: 9 })
  assert.equal(r.lines.length, MAX_FORWARD_LINES)
  assert.equal(r.images.length, MAX_FORWARD_IMAGES)
})

test('拉不到时不抛错并记录 warn 日志', async () => {
  const warns = []
  const onebot = { call: async () => { throw new Error('断网') } }
  const r = await readForward(onebot, 'a', { selfId: 9, log: { warn: (...a) => warns.push(a.join(' ')), debug() {} } })
  assert.match(forwardBody(r), /内容没拉到/)
  assert.equal(warns.length, 1)
  assert.match(warns[0], /断网/)
})

test('convertMessageEvent：识别 com.tencent.multimsg 卡片提取 resid，并支持内联 forward 与 node 段', async () => {
  const multiJson = JSON.stringify({
    app: 'com.tencent.multimsg',
    prompt: '[聊天记录]',
    meta: {
      detail: {
        resid: 'res-multi-1',
        source: '群聊的聊天记录',
        summary: '查看2条转发消息',
        news: [{ text: '小明: 晚上吃火锅' }, { text: '小红: 好的' }],
      },
    },
  })
  const m1 = convertMessageEvent({
    message_type: 'group', group_id: 1, user_id: 2,
    message: [{ type: 'json', data: { data: multiJson } }],
  }, '9')
  assert.deepEqual(m1.forwards, ['res-multi-1'])
  assert.match(m1.text, /合并转发/)

  const m2 = convertMessageEvent({
    message_type: 'private', user_id: 2,
    message: [{
      type: 'forward',
      data: {
        id: 'inline-1',
        content: [{ type: 'node', data: { nickname: '甲', user_id: 10, content: [{ type: 'text', data: { text: '内联消息' } }] } }],
      },
    }],
  }, '9')
  assert.equal(m2.forwards.length, 1)
  const rInline = await readForward({ call: async () => { throw new Error('不应发起远程请求') } }, m2.forwards[0], { selfId: 9 })
  assert.equal(rInline.lines.length, 1)
  assert.match(rInline.lines[0], /甲：内联消息/)

  const m3 = convertMessageEvent({
    message_type: 'private', user_id: 2,
    message: [
      { type: 'node', data: { nickname: '乙', user_id: 11, content: '直接节点文本' } },
      { type: 'node', data: { nickname: '丙', user_id: 12, content: [{ type: 'record', data: { file: 'a.amr' } }] } },
      { type: 'node', data: { sender: { nickname: '丁', user_id: 13 }, message: [{ type: 'text', data: { text: 'sender+message 形态' } }] } },
    ],
  }, '9')
  assert.equal(m3.forwards.length, 1)
  const rNodes = await readForward({ call: async () => { throw new Error('不应发起远程请求') } }, m3.forwards[0], { selfId: 9 })
  assert.equal(rNodes.lines.length, 3)
  assert.match(rNodes.lines[0], /乙：直接节点文本/)
  assert.match(rNodes.lines[1], /丙：\[语音\]/)
  assert.match(rNodes.lines[2], /丁：sender\+message 形态/)
})

test('readForward：get_forward_msg 回退 message_id、兼容多种返回形态、解包 node 且语音不误标为图片', async () => {
  const calls = []
  const onebot = {
    call: async (action, params) => {
      calls.push({ action, params })
      if ('id' in params) throw new Error('invalid param id')
      if (params.message_id === 'fw-fallback') {
        return {
          data: {
            messages: [
              { type: 'node', data: { nickname: '阿花', user_id: 101, content: [{ type: 'text', data: { text: '先听这段' } }, { type: 'record', data: { file: 'voice.amr' } }] } },
              { type: 'node', data: { nickname: '阿明', user_id: 102, content: [{ type: 'record', data: { file: 'only.amr' } }] } },
            ],
          },
        }
      }
      return []
    },
  }
  const r = await readForward(onebot, 'fw-fallback', { selfId: 9, log: { warn() {}, debug() {} } })
  assert.deepEqual(calls.map((c) => c.params), [{ id: 'fw-fallback' }, { message_id: 'fw-fallback' }])
  assert.equal(r.lines.length, 2)
  assert.match(r.lines[0], /阿花：先听这段 \[语音\]/)
  assert.match(r.lines[1], /阿明：\[语音\]/)
  assert.doesNotMatch(r.lines[1], /图片/)

  // 裸数组与 res.message 形态
  const rArr = await readForward({ call: async () => [{ type: 'node', data: { name: '裸数组人', content: 'hi' } }] }, 'arr-1', { selfId: 9 })
  assert.equal(rArr.lines.length, 1)
  assert.match(rArr.lines[0], /裸数组人：hi/)

  const rMsg = await readForward({ call: async () => ({ message: [{ sender: { nickname: '旧字段人' }, content: [{ type: 'text', data: { text: 'hello' } }] }] }) }, 'msg-1', { selfId: 9 })
  assert.equal(rMsg.lines.length, 1)
  assert.match(rMsg.lines[0], /旧字段人：hello/)

  // 自定义 maxDepth 限制嵌套深度
  const nested = {
    a: [node('一', [text('L1'), forward('b')])],
    b: [node('二', [text('L2'), forward('c')])],
    c: [node('三', [text('L3')])],
  }
  const rDepth2 = await readForward(gateway(nested), 'a', { selfId: 9, maxDepth: 2 })
  assert.ok(rDepth2.lines.some((l) => l.includes('L2')))
  assert.ok(!rDepth2.lines.some((l) => l.includes('L3')))
  assert.ok(rDepth2.lines.some((l) => l.includes('太深')))
})

test('引用合并转发：quote API 与 chat/quote 展开并注入摘要，不再只返回 [合并转发]', async () => {
  const noopLog = { debug() {}, info() {}, warn() {} }
  const forwardCalls = []
  const quoteApi = createQuoteApi({
    call: async (action) => {
      if (action === 'get_msg') {
        return {
          message_type: 'group',
          group_id: 200,
          user_id: 1001,
          time: 1700000000,
          sender: { user_id: 1001, nickname: '小王' },
          message: [
            { type: 'forward', data: { id: 'fwd-q1' } },
            { type: 'forward', data: { id: 'fwd-q1' } }, // 重复引用应去重
          ],
        }
      }
      return null
    },
    targetOf: () => ({ kind: 'group', id: '200' }),
    parse: (raw) => parseMessageEvent(raw, '9'),
    fetchHistory: async () => [],
    log: noopLog,
    isLegacyDirectRecord: () => false,
    readForward: async (id, opts) => {
      forwardCalls.push({ id, opts })
      return {
        lines: ['  小王：周末去吃火锅', '  小李：好呀周六晚上七点'],
        images: [{ type: 'image', data: { url: 'https://example.com/hotpot.jpg' } }],
        stickers: [],
      }
    },
  })

  const qRes = await quoteApi.quote('group:200', '888')
  assert.equal(forwardCalls.length, 1, '重复 resid 应该去重只展开一次')
  assert.equal(forwardCalls[0].opts?.maxDepth, 2)
  assert.match(String(qRes.msg.text), /周末去吃火锅/)
  assert.match(String(qRes.msg.text), /周六晚上七点/)
  assert.equal(qRes.msg.forwardExpanded, true)
  assert.equal(qRes.msg.images.length, 1)

  // chat/quote 兜底：若底层 channel.quote 未展开 forwards，resolver 应自动调用 channel.forward
  let resolverFwdCalls = 0
  const quotedInfo = createQuoteResolver({
    channelOf: () => ({
      quote: async () => ({
        time: 1700000001,
        userId: '1002',
        nickname: '小李',
        msg: {
          text: '[合并转发]',
          forwards: ['fwd-q2'],
          images: [],
          stickers: [],
          records: [],
        },
      }),
      forward: async () => {
        resolverFwdCalls++
        return {
          lines: ['  小李：这是引用里的长对话' + '内容'.repeat(200)],
          images: [],
          stickers: [],
        }
      },
    }),
    getConfig: () => ({ botQQ: '9' }),
    selfId: '9',
    log: noopLog,
  })

  const info = await quotedInfo('999', { chatId: 'group:200', groupId: '200' })
  assert.equal(resolverFwdCalls, 1)
  assert.equal(info.ok, true)
  assert.match(info.text, /这是引用里的长对话/)
  assert.ok(!info.text.includes('[合并转发]'), '原占位应被摘要替换')
  assert.ok(info.text.length <= 800, '摘要应有长度上限')
})

test('群聊未 @ 的合并转发：在 groupPrompt 中懒展开并缓存，后续追问可见且带并发与条目上限', async () => {
  const groupBuf = new Map()
  const entries = []
  for (let i = 1; i <= 7; i++) {
    entries.push({
      contextEntryId: `e-${i}`,
      t: Date.now() - (8 - i) * 1000,
      uid: `u${i}`,
      nick: `群友${i}`,
      text: '[合并转发]',
      observedText: '[合并转发]',
      at: false,
      mid: String(100 + i),
      direct: false,
      images: [],
      stickers: [],
      forwards: [`fwd-${i}`],
      voicePromise: null,
      voiceText: '',
    })
  }
  entries.push({
    contextEntryId: 'e-8',
    t: Date.now(),
    uid: 'u8',
    nick: '管理员',
    text: '你怎么看刚才那段聊天记录？',
    observedText: '你怎么看刚才那段聊天记录？',
    at: true,
    mid: '108',
    direct: true,
    images: [],
    stickers: [],
    voicePromise: null,
    voiceText: '',
  })
  groupBuf.set('group:300', entries)

  let inFlight = 0
  let maxInFlight = 0
  const expandedIds = []
  const { groupPrompt } = createGroupContext({
    IMAGE_SOURCE_PREFIX: '[图源]',
    MAX_MESSAGE_IMAGES: 8,
    animatedNote: () => '',
    canSeeFor: async () => true,
    engagedHint: () => '',
    groupBuf,
    groupEngagedRun: new Map(),
    groupKey: (c) => c,
    groupName: async () => '测试群',
    groupRefs: new Map(),
    imagesOf: async () => [],
    indentBody: (b) => String(b),
    inlineLabel: (n) => String(n),
    log: { debug() {} },
    pickAutoReply: () => null,
    quoteImages: async () => [],
    quoteInline: () => '',
    quoteWho: () => '',
    quotedInfo: async () => null,
    sameNameNote: () => '',
    senderLabel: () => '群友',
    pending: new Map(),
    expandForward: async (_chatId, forwards, text) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      expandedIds.push(forwards[0])
      await new Promise((r) => setTimeout(r, 10))
      inFlight--
      return {
        text: replaceForwardPlaceholder(text, { lines: [`  某人：展开内容-${forwards[0]}`], images: [], stickers: [] }),
        images: [],
        stickers: [],
      }
    },
  })

  const p1 = await groupPrompt({ chatId: 'group:300', groupId: '300' }, 'must', [])
  assert.equal(expandedIds.length, 5, '最多展开最近 5 条未展开的合并转发')
  assert.ok(maxInFlight <= 2, `并发应受限于 2，实际 ${maxInFlight}`)
  assert.match(p1.text, /展开内容-fwd-7/)
  assert.match(p1.text, /展开内容-fwd-3/)
  assert.ok(!p1.text.includes('展开内容-fwd-1'), '超出上限的更早条目不展开')

  // 再次触发 groupPrompt，已展开的条目应命中缓存不再重复拉取
  entries.push({
    contextEntryId: 'e-9',
    t: Date.now() + 1000,
    uid: 'u8',
    nick: '管理员',
    text: '再说说 fwd-7',
    observedText: '再说说 fwd-7',
    at: true,
    mid: '109',
    direct: true,
    images: [],
    stickers: [],
    voicePromise: null,
    voiceText: '',
  })
  const prevCount = expandedIds.length
  const p2 = await groupPrompt({ chatId: 'group:300', groupId: '300' }, 'must', [])
  assert.equal(expandedIds.length, prevCount, '已展开条目应缓存，不重复请求')
  assert.match(p2.text, /展开内容-fwd-7/)
})

test('私聊合并转发：mind.perceive 与 observedText 使用展开后的文本并合理截断', async () => {
  const perceived = []
  const enqueued = []
  const longLine = '  张三：' + '重要决定'.repeat(500)
  let forwardCalls = 0

  const onMessage = createOnMessageHandler({
    LEGACY_PLATFORM: 'qq',
    addGroupImages: async () => {},
    animatedNote: () => '',
    bump: () => {},
    canSeeFor: async () => true,
    channelOf: () => ({
      forward: async () => {
        forwardCalls++
        return { lines: [longLine], images: [], stickers: [] }
      },
    }),
    checkAllowed: () => ({ allowed: true }),
    decideGroupReply: () => ({ reply: true, mode: 'must' }),
    enqueue: (_chat, _content, _senderId, _wantVoice, _mode, extra) => {
      enqueued.push(extra)
    },
    forwardBody,
    getConfig: () => ({ enabled: true, botQQ: '9', ownerQQ: '1', voice: { asr: false }, stickers: { enabled: false } }),
    groupBuf: new Map(),
    groupEngaged: new Map(),
    groupEngagedRun: new Map(),
    groupInterjects: new Map(),
    groupKey: (c) => c,
    groupMusts: new Map(),
    groupSaid: new Map(),
    hooks: null,
    imagesOf: async () => [],
    indentBody: (t) => String(t),
    inlineLabel: (n) => String(n),
    isOwner: () => true,
    log: { info() {}, warn() {}, debug() {} },
    logChat: () => {},
    maybeReact: () => {},
    mood: () => ({ chatty: 1 }),
    normChat: (c) => c,
    ownerAuthorizationRevision: () => 'rev1',
    parseChat: () => ({ platform: 'qq' }),
    pending: new Map(),
    policyFor: () => ({ activeWindowSec: 60, interests: [], wakeWords: [] }),
    privateSources: new Map(),
    quoteImages: async () => [],
    quoteInline: () => '',
    quotedInfo: async () => null,
    random: () => 0.5,
    recentFiles: new Map(),
    recentMedia: { remember: () => {} },
    repliedToBot: async () => false,
    sendSegments: async () => {},
    senderLabel: () => '管理员本人',
    sentIds: new Set(),
    sleep: async () => {},
    stickerStash: { remember: () => 0 },
    stickers: { collect: async () => ({ ok: false }) },
    titleFilter: { shouldIgnore: async () => false },
    lastPrivateAt: new Map(),
    topicRelevance: () => 0,
    transcribe: async () => '',
    wantsVoice: () => false,
    getMind: () => ({
      perceive: (m) => perceived.push(m),
    }),
    getSelfId: () => '9',
    setSelfId: () => {},
    setLastChat: () => {},
    setLastOwner: () => {},
    isDisposed: () => false,
  })

  await onMessage({
    chatId: 'private:1',
    kind: 'private',
    userId: '1',
    nickname: '小陈',
    text: '[合并转发]',
    messageId: '501',
    images: [],
    stickers: [],
    records: [],
    files: [],
    forwards: ['fwd-priv-1'],
  })

  assert.equal(forwardCalls, 1, '合并转发只需展开一次')
  assert.equal(perceived.length, 1)
  assert.match(String(perceived[0].text), /重要决定/, 'mind.perceive 应拿到展开后的真实内容')
  assert.ok(String(perceived[0].text).length <= 1600, '记忆文本应有合理截断上限')
  assert.equal(enqueued.length, 1)
  assert.match(String(enqueued[0].observedText), /重要决定/, 'observedText 应包含展开内容')
  assert.ok(String(enqueued[0].observedText).length <= 1600)
})
