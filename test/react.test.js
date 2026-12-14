// 主动贴表情的闸：#216 review 提的两点——默认不许改变现有用户、试运行/总开关必须拦得住。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHub } from '../src/chat/hub.js'
import { normalize } from '../src/core/config.js'

const ON = { stickers: { enabled: true, react: true, reactChance: 1, reactMaxPerHour: 10 } }

function setup(t, patch = {}, { failure = false, reactPause } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'kith-react-'))
  const old = process.env.KITH_DATA_DIR
  process.env.KITH_DATA_DIR = dir
  const calls = []
  const logs = []
  const delays = []
  const cfg = normalize({ enabled: true, dryRun: false, workspaceDir: dir, ...patch })
  const hub = createHub({
    dsh: {},
    getConfig: () => cfg,
    log: Object.fromEntries(['info', 'warn', 'debug', 'error'].map((k) => [k, (...v) => logs.push(v.join(' '))])),
    reactPause: reactPause || (async (ms) => { delays.push(ms) }),
    onebot: {
      async call(action, params) {
        calls.push({ action, params })
        if (failure) throw new Error('网关炸了')
        return {}
      },
    },
  })
  t.after(() => {
    hub.dispose()
    if (old === undefined) delete process.env.KITH_DATA_DIR
    else process.env.KITH_DATA_DIR = old
    rmSync(dir, { recursive: true, force: true })
  })
  return { hub, cfg, logs, delays, reacts: () => calls.filter((c) => c.action === 'set_msg_emoji_like') }
}

const msg = { chatId: 'private:1', messageId: '1001' }

test('默认配置开启主动贴表情，并走拟人阅读停顿与语境过滤（关闭后不贴）', async (t) => {
  const s = setup(t)
  assert.equal(s.cfg.stickers.react, true)
  assert.equal(s.cfg.stickers.reactChance, 0.12)
  const off = setup(t, { stickers: { enabled: true, react: false, reactChance: 1 } })
  await off.hub.maybeReact(msg)
  assert.equal(off.reacts().length, 0)
})

test('概率也不从 autoChance 取值，默认是独立的 0.12', async (t) => {
  const s = setup(t, { stickers: { enabled: true, autoChance: 0.35 } })
  assert.equal(s.cfg.stickers.reactChance, 0.12)
})

test('打开开关后按自己的概率贴一次', async (t) => {
  const s = setup(t, ON)
  await s.hub.maybeReact(msg)
  const calls = s.reacts()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].params.message_id, '1001')
  assert.equal(calls[0].params.set, true)
  assert.ok(String(calls[0].params.emoji_id).length <= 3)
})

test('试运行开着：只记一笔，不往 QQ 上真贴', async (t) => {
  const s = setup(t, { ...ON, dryRun: true })
  await s.hub.maybeReact(msg)
  assert.equal(s.reacts().length, 0)
  assert.ok(s.logs.some((l) => l.includes('试运行')), s.logs.join('\n'))
})

test('总开关关掉：什么都不做', async (t) => {
  const s = setup(t, { ...ON, enabled: false })
  await s.hub.maybeReact(msg)
  assert.equal(s.reacts().length, 0)
})

test('概率设成 0 就不贴', async (t) => {
  const s = setup(t, { stickers: { enabled: true, react: true, reactChance: 0 } })
  await s.hub.maybeReact(msg)
  assert.equal(s.reacts().length, 0)
})

test('每小时上限之内只贴这么多次', async (t) => {
  const s = setup(t, { stickers: { enabled: true, react: true, reactChance: 1, reactMaxPerHour: 1 } })
  await s.hub.maybeReact(msg)
  await s.hub.maybeReact(msg)
  await s.hub.maybeReact(msg)
  assert.equal(s.reacts().length, 1)
})

test('上限是 0 就一次都不贴', async (t) => {
  const s = setup(t, { stickers: { enabled: true, react: true, reactChance: 1, reactMaxPerHour: 0 } })
  await s.hub.maybeReact(msg)
  assert.equal(s.reacts().length, 0)
})

test('没有消息编号（自己发的、系统消息）不贴', async (t) => {
  const s = setup(t, ON)
  await s.hub.maybeReact({ chatId: 'private:1', messageId: '0' })
  await s.hub.maybeReact({ chatId: 'private:1' })
  assert.equal(s.reacts().length, 0)
})

test('网关出错不影响主流程', async (t) => {
  const s = setup(t, ON, { failure: true })
  await s.hub.maybeReact(msg) // 不该抛出来
  assert.equal(s.reacts().length, 1)
  assert.ok(s.logs.some((l) => l.includes('贴表情失败')), s.logs.join('\n'))
})

// 心智核心在时：想不想贴、贴哪种由她（下面用假的 reactWish 看中枢是不是照她的意思办）
function withMind(t, wish) {
  const s = setup(t, ON)
  const said = [], calls = [], delays = []
  const hub = createHub({
    dsh: {},
    getConfig: () => s.cfg,
    log: { info() {}, warn() {}, debug() {}, error() {} },
    reactPause: async (ms) => { delays.push(ms) },
    onebot: { async call(action, params) { calls.push({ action, params }); return {} } },
    mind: { reactWish: () => wish, said: (o) => { said.push(o); return true } },
  })
  t.after(() => hub.dispose())
  return { hub, said, delays, reacts: () => calls.filter((c) => c.action === 'set_msg_emoji_like') }
}

test('心智核心：她不想贴（睡着 / 讨厌 / 生 ta 气）就不贴', async (t) => {
  const s = withMind(t, { scale: 0, pool: [], why: '睡着了' })
  await s.hub.maybeReact({ ...msg, userId: '2', text: '哈哈哈' })
  assert.equal(s.reacts().length, 0)
})

test('心智核心：贴她挑的那种，并记进她做过的事（附带 1200–3500ms 拟人阅读停顿）', async (t) => {
  const s = withMind(t, { scale: 1, pool: ['爱心'], why: '心情不错' })
  await s.hub.maybeReact({ ...msg, userId: '2', nickname: '小明', text: '今天好累' })
  assert.equal(s.delays.length, 1)
  assert.ok(s.delays[0] >= 1200 && s.delays[0] <= 3500, `reading delay=${s.delays[0]}`)
  assert.equal(s.reacts().length, 1)
  assert.equal(s.reacts()[0].params.emoji_id, '66')
  assert.equal(s.said.length, 1)
  assert.match(s.said[0].message, /给小明刚才那条消息贴了个「爱心」/)
  assert.equal(s.said[0].kind, 'reaction')
})

test('语境感知：负面/抱怨屏蔽微笑、玫瑰、呲牙、调皮，求助/严肃问题直接不贴', async (t) => {
  // 1) 即使心智给了违和笑脸池，负面抱怨时也全部过滤且宁可不贴
  const sBad = withMind(t, { scale: 1, pool: ['微笑', '玫瑰', '呲牙', '调皮'], why: '开心' })
  await sBad.hub.maybeReact({ ...msg, userId: '2', text: '今天又加班被老板骂了，烦死了' })
  assert.equal(sBad.reacts().length, 0, '负面抱怨绝不能贴微笑/玫瑰/呲牙/调皮')

  // 2) 无心智时，抱怨消息只允许安抚/共情表情，不贴笑脸
  const sComplain = setup(t, ON)
  await sComplain.hub.maybeReact({ ...msg, userId: '2', text: '今天又被坑了，好烦死' })
  assert.equal(sComplain.reacts().length, 1)
  assert.ok(!['14', '63', '13', '12'].includes(String(sComplain.reacts()[0].params.emoji_id)), '不得贴微笑(14)/玫瑰(63)/呲牙(13)/调皮(12)')

  // 3) 求助 / 报错 / 严肃提问 / 重大负面：气氛不合适，直接不贴
  const sHelp = setup(t, ON)
  for (const text of ['服务报错崩溃了怎么办，急', '帮我看看这个 bug 怎么修', '为什么我的接口一直超时？', '家里有人生病住院了']) {
    await sHelp.hub.maybeReact({ ...msg, messageId: String(Math.random()), userId: '2', text })
  }
  assert.equal(sHelp.reacts().length, 0, '求助/报错/严肃问题/重大负面不应贴表情')
})

test('门禁顺序：睡着/拒答/群聊不回时绝不触发 maybeReact', async () => {
  const { createOnMessageHandler } = await import('../src/chat/on-message.js')
  const reacted = []
  const makeHandler = ({ groupReply = true, mindAllow = true } = {}) => createOnMessageHandler({
    LEGACY_PLATFORM: 'qq',
    addGroupImages: async () => {},
    animatedNote: () => '',
    bump: () => {},
    canSeeFor: async () => true,
    channelOf: () => ({ forward: async () => ({ lines: [], images: [], stickers: [] }) }),
    checkAllowed: () => ({ allowed: true }),
    decideGroupReply: () => ({ reply: groupReply, mode: groupReply ? 'must' : 'none', reason: groupReply ? 'ok' : '不回' }),
    enqueue: () => {},
    forwardBody: () => '',
    getConfig: () => ({ enabled: true, botQQ: '999', ownerQQ: '1', group: {}, voice: {}, stickers: { collect: false } }),
    groupBuf: new Map(),
    groupEngaged: new Map(),
    groupEngagedRun: new Map(),
    groupInterjects: new Map(),
    groupKey: (id) => id,
    groupMusts: new Map(),
    groupSaid: new Map(),
    imagesOf: async () => [],
    indentBody: (s) => s,
    inlineLabel: (s) => s,
    isMuted: () => false,
    isOwner: () => false,
    log: { info() {}, warn() {}, debug() {} },
    logChat: () => {},
    maybeReact: (m) => { reacted.push(m.messageId) },
    mood: () => ({ chatty: 1 }),
    normChat: (id) => id,
    ownerAuthorizationRevision: () => '',
    parseChat: () => ({ platform: 'qq' }),
    pending: new Map(),
    policyFor: () => ({ activeWindowSec: 300, interests: [], wakeWords: [] }),
    privateSources: new Map(),
    quoteImages: async () => [],
    quoteInline: () => '',
    quotedInfo: async () => null,
    random: () => 0.5,
    recentFiles: new Map(),
    recentMedia: { remember: () => {} },
    repliedToBot: async () => false,
    sendSegments: async () => {},
    senderLabel: () => '群友',
    sentIds: new Set(),
    sleep: async () => {},
    stickerStash: { remember: () => 0 },
    stickers: { collect: async () => ({ ok: false }) },
    titleFilter: { shouldIgnore: async () => false },
    lastPrivateAt: new Map(),
    topicRelevance: () => 0,
    transcribe: async () => '',
    wantsVoice: () => false,
    getMind: () => ({ gate: () => ({ reply: mindAllow, reason: mindAllow ? '' : '睡着了' }) }),
    getSelfId: () => '999',
    setSelfId: () => {},
    setLastChat: () => {},
    setLastOwner: () => {},
    isDisposed: () => false,
  })

  const baseMsg = { chatId: 'group:100', kind: 'group', groupId: '100', userId: '2', nickname: '小甲', text: '哈哈哈', wakeText: '哈哈哈', images: [], stickers: [], records: [], files: [] }
  await makeHandler({ groupReply: false, mindAllow: true })({ ...baseMsg, messageId: 'm-group-block' })
  await makeHandler({ groupReply: true, mindAllow: false })({ ...baseMsg, messageId: 'm-mind-sleep' })
  await makeHandler({ groupReply: true, mindAllow: true })({ ...baseMsg, messageId: 'm-pass' })
  assert.deepEqual(reacted, ['m-pass'], '仅在群聊与心智门禁全部通过后才触发贴表情')
})
