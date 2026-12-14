// 群聊图片入队这条路的直接测试。
// 线上故障：hub 漏传 pending → addGroupImages 第一行 `pending.get(...)` 抛
// `Cannot read properties of undefined (reading 'get')`，整条群消息被丢掉。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGroupContext } from '../src/chat/group-context.js'

function makeCtx({ images = [], animated = false, senderLabel = () => '管理员本人' } = {}) {
  const pending = new Map()
  const groupBuf = new Map()
  const groupRefs = new Map()
  const ctx = createGroupContext({
    IMAGE_SOURCE_PREFIX: '【下一张图的来源】',
    MAX_MESSAGE_IMAGES: 4,
    animatedNote: () => (animated ? '这是一张动图' : ''),
    canSeeFor: async () => true,
    engagedHint: () => '',
    groupBuf,
    groupEngagedRun: new Map(),
    groupKey: (id) => String(id),
    groupName: async () => '测试群',
    groupRefs,
    imagesOf: async () => images,
    indentBody: (s) => s,
    inlineLabel: (s) => s,
    log: { debug() {}, info() {}, warn() {} },
    pickAutoReply: () => null,
    quoteImages: async () => [],
    quoteInline: (s) => s,
    quoteWho: () => '',
    quotedInfo: async () => null,
    sameNameNote: () => '',
    senderLabel,
    pending,
  })
  return { ctx, pending, groupBuf, groupRefs }
}

test('addGroupImages：把图放进这个聊天的待发队列，并标记录 mediaPending', async () => {
  const img = { data: Buffer.from('x'), mediaType: 'image/png' }
  const { ctx, pending } = makeCtx({ images: [img] })
  const p = { chat: { chatId: 'group:1', kind: 'group' }, images: [] }
  pending.set('group:1', p)
  const entry = {}
  await ctx.addGroupImages({ chatId: 'group:1', messageId: 'm1' }, entry)
  assert.equal(p.images.length, 1)
  assert.equal(p.images[0].type, 'image')
  assert.equal(entry.mediaPending, true)
})

test('addGroupImages：这个聊天没有待发队列时安静返回（不抛）', async () => {
  const { ctx } = makeCtx({ images: [{ data: Buffer.from('x'), mediaType: 'image/png' }] })
  await assert.doesNotReject(() => ctx.addGroupImages({ chatId: 'group:none', messageId: 'm1' }, null))
})

test('addGroupImages：已经到上限就不再塞图', async () => {
  const img = { data: Buffer.from('x'), mediaType: 'image/png' }
  const { ctx, pending } = makeCtx({ images: [img] })
  const p = { chat: { chatId: 'group:2', kind: 'group' }, images: [{}, {}, {}, {}] }
  pending.set('group:2', p)
  await ctx.addGroupImages({ chatId: 'group:2', messageId: 'm2' }, {})
  assert.equal(p.images.length, 4, '上限 4，不能再加')
})

test('groupPrompt：ownerCall 或 mustReply 场景不含 [沉默] 矛盾提示，普通群友呼叫仍保留 [沉默]', async () => {
  const senderLabel = (_chatId, uid) => (uid === '10001' ? '管理员本人' : '普通群友')
  const { ctx, groupBuf } = makeCtx({ senderLabel })
  const chat = { chatId: 'group:9', kind: 'group', groupId: '9' }

  // 1) 管理员直接叫她：禁止注入 [沉默] 提示
  groupBuf.set('group:9', [{ mid: '1', uid: '10001', nick: '阿耿', text: '帮我看看这个', direct: true, at: true, t: Date.now() }])
  const ownerPrompt = await ctx.groupPrompt(chat, 'must', [], 0)
  assert.doesNotMatch(ownerPrompt.text, /\[沉默\]/, 'ownerCall 场景不能再注入 [沉默] 提示')

  // 2) 非管理员普通群呼唤：保留 [沉默] 选项
  groupBuf.set('group:9', [{ mid: '2', uid: '20002', nick: '群友', text: '在吗', direct: true, at: true, t: Date.now() }])
  const memberPrompt = await ctx.groupPrompt(chat, 'must', [], 0)
  assert.match(memberPrompt.text, /\[沉默\]/, '普通群友呼叫仍保留 [沉默] 选项')

  // 3) 显式 mustReply 时也不注入 [沉默]
  groupBuf.set('group:9', [{ mid: '3', uid: '20002', nick: '群友', text: '收到请回', direct: true, at: true, t: Date.now() }])
  const mustPrompt = await ctx.groupPrompt(chat, 'must', [], 0, { mustReply: true })
  assert.doesNotMatch(mustPrompt.text, /\[沉默\]/, 'mustReply 为真时不得注入 [沉默] 提示')
})
