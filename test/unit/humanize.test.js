import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AsyncLocalStorage } from 'node:async_hooks'
import { DEFAULTS } from '../../src/core/config-defaults.js'
import { normalize } from '../../src/core/config.js'
import { CHAT_STYLE_INSTRUCTION, polishChatProse } from '../../src/chat/reply-style.js'
import { createAntiRepeatTracker, detectAiSmell, scrubObviousAiArtifacts } from '../../src/chat/humanize-rules.js'
import { createHumanizer, parseHumanizeJson, resolveHumanizeTarget } from '../../src/chat/humanize.js'
import { createDeliverTurn } from '../../src/chat/deliver-turn.js'
import { createSessionEventHandler } from '../../src/chat/session-events.js'
import { parseReply } from '../../src/chat/reply.js'

const noopLog = { debug() {}, info() {}, warn() {}, error() {} }

test('1. chat.humanize 配置默认值与边界归一化', () => {
  assert.deepEqual(DEFAULTS.chat.humanize, {
    mode: 'smart',
    modelSource: 'auto-flash',
    customModel: { provider: '', model: '' },
    effort: 'low',
    timeoutMs: 7000,
  })
  const base = normalize({})
  assert.deepEqual(base.chat.humanize, DEFAULTS.chat.humanize)

  const custom = normalize({
    chat: {
      humanize: {
        mode: 'always',
        modelSource: 'custom',
        customModel: { provider: '  deepseek-account  ', model: ' deepseek-flash ' },
        effort: 'medium',
        timeoutMs: 9500.4,
      },
    },
  })
  assert.deepEqual(custom.chat.humanize, {
    mode: 'always',
    modelSource: 'custom',
    customModel: { provider: 'deepseek-account', model: 'deepseek-flash' },
    effort: 'medium',
    timeoutMs: 9500,
  })

  const clamped = normalize({
    chat: {
      humanize: {
        mode: 'invalid-mode',
        modelSource: 'bad-source',
        customModel: null,
        effort: 'max',
        timeoutMs: 500,
      },
    },
  })
  assert.equal(clamped.chat.humanize.mode, 'smart')
  assert.equal(clamped.chat.humanize.modelSource, 'auto-flash')
  assert.equal(clamped.chat.humanize.effort, 'low')
  assert.equal(clamped.chat.humanize.timeoutMs, 2000)

  const clampedHigh = normalize({ chat: { humanize: { timeoutMs: 99999 } } })
  assert.equal(clampedHigh.chat.humanize.timeoutMs, 15000)
  const emptyTimeout = normalize({ chat: { humanize: { timeoutMs: '' } } })
  assert.equal(emptyTimeout.chat.humanize.timeoutMs, 7000)
})

test('2. 源头防人机味轻引导包含霸总腔、不是而是与 voice 口语约束', () => {
  assert.match(CHAT_STYLE_INSTRUCTION, /霸总|评判腔/)
  assert.match(CHAT_STYLE_INSTRUCTION, /不是…而是…/)
  assert.match(CHAT_STYLE_INSTRUCTION, /<voice>/)
})

test('3. session-events 追踪 usedTools 并在 turn/start 重置、tool/call 置位、deliver 透传', () => {
  const turnState = new Map()
  const running = new Map()
  const sessionToChat = new Map([['s1', 'qq:private:1001']])
  /** @type {Array<{ chatId: string, text: string, opts: Record<string, unknown> }>} */
  const deliveredCalls = []
  const handler = createSessionEventHandler({
    sessionKey: (id) => String(id || ''),
    sessionToChat,
    chatOfSession: () => 'qq:private:1001',
    turnState,
    running,
    turnCurrent: () => true,
    markRunning: () => 1,
    accountUsage: () => 0,
    sessionTarget: new Map(),
    reasoningOf: () => '',
    assistantReplyText: (m) => String(m?.content?.[0]?.text || ''),
    cleaningFor: () => ({}),
    blockSessionPrivacy: () => {},
    log: noopLog,
    getConfig: () => ({ debug: false, chat: { thinkingGuard: true } }),
    getMind: () => null,
    noteUsage: () => {},
    takeInterim: () => null,
    extractReply: () => null,
    guardReply: (v) => String(v || ''),
    chainSend: (_c, fn) => { void fn() },
    deliver: async (chatId, text, opts = {}) => {
      deliveredCalls.push({ chatId, text, opts })
      return { delivered: true }
    },
    map: () => ({ chats: { 'qq:private:1001': { sessionId: 's1', mode: 'live' } } }),
    audienceRevision: () => '',
    release: () => {},
    rememberFinished: () => {},
    slowNoticeSent: new Set(),
    clearSlowNotices: () => {},
    clearRunning: () => {},
    stopTyping: () => {},
    rescueFromThinking: () => '',
    isSilence: () => false,
    requestReplyRewrite: () => {},
    completedTurn: () => true,
    redact: (s) => s,
    recoverReply: () => false,
    debugWaiters: new Map(),
    turnSessionCurrent: () => true,
    outputSources: new Map(),
    turnEpochs: new Map(),
    sendChain: new Map(),
  })

  // 第一轮：调用过工具
  handler({ id: 's1' }, { type: 'turn/start', data: { turn: 1 } })
  assert.equal(turnState.get('s1').usedTools, false)
  handler({ id: 's1' }, { type: 'tool/call', data: { turn: 1, name: 'web_search' } })
  assert.equal(turnState.get('s1').usedTools, true)
  handler({ id: 's1' }, { type: 'assistant/message', data: { turn: 1, message: { content: [{ type: 'text', text: '查完啦' }] } } })
  handler({ id: 's1' }, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
  assert.equal(deliveredCalls.length, 1)
  assert.equal(deliveredCalls[0].opts.usedTools, true)
  assert.equal(turnState.get('s1').usedTools, false)

  // 第二轮：未调用工具
  handler({ id: 's1' }, { type: 'turn/start', data: { turn: 2 } })
  handler({ id: 's1' }, { type: 'assistant/message', data: { turn: 2, message: { content: [{ type: 'text', text: '嗯呢' }] } } })
  handler({ id: 's1' }, { type: 'turn/end', data: { turn: 2, reason: { kind: 'completed' } } })
  assert.equal(deliveredCalls.length, 2)
  assert.equal(deliveredCalls[1].opts.usedTools, false)
})

test('4. 第 1 层清洗：剥离客服尾壳、舞台动作与列表前缀，严格跳过代码与逐字复述，洗空标记不吞消息', () => {
  // 客服尾壳 + 舞台动作 + 列表编号（不误伤中文概数「1、2点」「3、4个人」）
  const res = scrubObviousAiArtifacts([
    { kind: 'text', value: '（顿了顿）1. 明天去吃拉面吧\n2. 顺便买杯奶茶。希望这对你有帮助！如果你还有其他问题随时告诉我。' },
    { kind: 'voice', value: '（轻笑）早点睡啦*叹气*，有什么我可以帮你的吗？' },
    { kind: 'text', value: '（大概明天下午）去拿快递' },
    { kind: 'text', value: '1、2点再说，大概3、4个人一起' },
    { kind: 'text', value: '1. keep code', code: true },
  ])
  assert.equal(res.emptiedByScrub, false)
  assert.equal(res.items[0].value, '明天去吃拉面吧\n顺便买杯奶茶')
  assert.equal(res.items[1].value, '早点睡啦')
  assert.equal(res.items[2].value, '（大概明天下午）去拿快递', '普通说明括号不应误删')
  assert.equal(res.items[3].value, '1、2点再说，大概3、4个人一起', '中文概数不应被列表前缀规则误伤')
  assert.equal(res.items[4].value, '1. keep code', '代码块严格跳过')

  // 逐字复述严格跳过
  const verbatim = scrubObviousAiArtifacts(
    [{ kind: 'text', value: '（轻笑）希望这对你有帮助' }],
    { userText: '请逐字复述下面这句话' },
  )
  assert.equal(verbatim.skipped, true)
  assert.equal(verbatim.items[0].value, '（轻笑）希望这对你有帮助')

  // 洗空后标记 emptiedByScrub
  const emptied = scrubObviousAiArtifacts([{ kind: 'text', value: '（扯了扯嘴角）希望这对你有帮助。' }])
  assert.equal(emptied.emptiedByScrub, true)
  assert.equal(emptied.emptiedCount, 1)
  assert.equal(emptied.items[0].value, '')
})

test('5. 第 2 层打分器：打破短句盲区，全覆盖 4 大特征族、工具长汇报、语音书面化、自定义词与 0ms 放行', () => {
  // 特征族 1：DeepSeek-Flash 女频装深沉 / 霸总旁白（含 3-12 字短句）
  const family1Cases = [
    '这句话稳',
    '我记下了',
    '我记得了',
    '这个账我记住了',
    '你这句话我记着',
    '收不回去',
    '行，我认',
    '我认你',
    '就是认了',
    '这句话接得漂亮',
    '没接你那句',
    '我不拦',
    '不催',
    '你掂量',
    '睡吧，我守着',
    '你去，我跟',
    '我跟',
    '问别人还是问自己',
    '是朋友告诉你的还是你自己想明白的',
    '什么心思都写着',
    '比之前都稳',
    '声音没抖',
    '说的比谁都响',
    '很平',
    '这话我收下',
  ]
  for (const text of family1Cases) {
    const r = detectAiSmell([{ kind: 'text', value: text }])
    assert.equal(r.needsRewrite, true, `族 1 短句必须命中: ${text}`)
    assert.ok(r.families.includes('flash_pretentious'), `应归入 flash_pretentious: ${text}`)
  }

  // 特征族 2：对立句式与假深刻
  for (const text of ['这不是敷衍，而是我认真想过的', '本质上就是懒', '某种程度上没错', '某种意义上算好事']) {
    const r = detectAiSmell([{ kind: 'text', value: text }])
    assert.equal(r.needsRewrite, true, `族 2 必须命中: ${text}`)
    assert.ok(r.families.includes('antithesis_deep'))
  }

  // 特征族 3：网文语擦高频描写
  for (const text of ['她顿了顿才开口', '尾音微微发颤', '眼底闪过一丝笑意', '空气仿佛凝固了', '嗓音沙哑地喊你', '指节泛白']) {
    const r = detectAiSmell([{ kind: 'text', value: text }])
    assert.equal(r.needsRewrite, true, `族 3 必须命中: ${text}`)
    assert.ok(r.families.includes('novel_rp'))
  }

  // 特征族 4：AI 客服 / 百科汇报 / 工具后长汇报 / 语音书面化
  for (const text of ['首先你要重启，其次检查网络', '此外还需要注意安全', '综上所述我同意', '您好，请问要查什么']) {
    const r = detectAiSmell([{ kind: 'text', value: text }])
    assert.equal(r.needsRewrite, true, `族 4 必须命中: ${text}`)
    assert.ok(r.families.includes('ai_service'))
  }

  const toolShort = detectAiSmell([{ kind: 'text', value: '刚查了下，明天多云大概 22 度' }], { usedTools: true })
  assert.equal(toolShort.needsRewrite, false, '工具后短口语不误伤')
  const toolLong = detectAiSmell([{ kind: 'text', value: '我已经帮你查询了明天的天气情况，白天以多云天气为主，最高气温二十二度，最低气温十四度，建议出门带件薄外套防风。' }], { usedTools: true })
  assert.equal(toolLong.needsRewrite, true)
  assert.ok(toolLong.families.includes('used_tools_report'))

  const voiceAcronym = detectAiSmell([{ kind: 'voice', value: '我刚刚帮你调了 HTTP 接口看了一眼' }])
  assert.equal(voiceAcronym.needsRewrite, true)
  assert.ok(voiceAcronym.families.includes('voice_written'))

  const voiceWritten = detectAiSmell([{ kind: 'voice', value: '由于今天下午天气变化比较快，因此我建议你出门前先看下预报，然而带把伞更稳妥。' }])
  assert.equal(voiceWritten.needsRewrite, true)
  assert.ok(voiceWritten.families.includes('voice_written'))

  // 自定义 clicheFilters
  const customHit = detectAiSmell([{ kind: 'text', value: '哈哈格局打开了兄弟' }], { customCliches: ['格局打开'] })
  assert.equal(customHit.needsRewrite, true)
  assert.ok(customHit.families.includes('custom_cliche'))

  // 自然短闲聊与日常高频词：0ms 放行，不误伤
  for (const natural of [
    '晚上吃啥呀', '哈哈好呀', '刚回家有点累，瘫着呢', '行那明天见', '这锅我不接，继续说吧', '我接了电话马上来',
    '这件事比较重要', '今天比较轻松', '感觉比较稳', '比赛重点在这', '等下确认下来', '默认这个就行',
  ]) {
    const r = detectAiSmell([{ kind: 'text', value: natural }])
    assert.equal(r.needsRewrite, false, `自然口语不应误判: ${natural} -> ${r.reasons.join(',')}`)
  }
})

test('6. 近 6 轮防复读 RingBuffer：连续复读句首壳触发，按会话隔离且有界淘汰', () => {
  const tracker = createAntiRepeatTracker({ maxChats: 2, windowSize: 6 })
  tracker.record('chat-a', ['说实话，今天风真大'])
  const hit = detectAiSmell([{ kind: 'text', value: '说实话，我也有点困了' }], { chatId: 'chat-a', repeatTracker: tracker })
  assert.equal(hit.needsRewrite, true)
  assert.ok(hit.families.includes('anti_repeat'))

  // 不同会话隔离
  const other = detectAiSmell([{ kind: 'text', value: '说实话，我也有点困了' }], { chatId: 'chat-b', repeatTracker: tracker })
  assert.equal(other.needsRewrite, false)

  // 有界淘汰（maxChats = 2）
  tracker.record('chat-b', ['听你这么说，确实挺好'])
  tracker.record('chat-c', ['话说回来，晚上吃面吧'])
  // chat-a 已被 LRU 淘汰
  const evicted = detectAiSmell([{ kind: 'text', value: '说实话，我也有点困了' }], { chatId: 'chat-a', repeatTracker: tracker })
  assert.equal(evicted.needsRewrite, false)
})

test('7. 模型解析：auto-flash 优先匹配当前聊天 provider，custom 不完整回退，local 绝不走远程', () => {
  const avail = [
    { provider: 'deepseek-official', model: 'deepseek-flash' },
    { provider: 'deepseek-account', model: 'deepseek-chat' },
    { provider: 'deepseek-account', model: 'deepseek-flash' },
  ]
  const t1 = resolveHumanizeTarget({
    humanizeCfg: { mode: 'smart', modelSource: 'auto-flash', customModel: { provider: '', model: '' }, effort: 'low', timeoutMs: 7000 },
    cfg: { model: { provider: 'deepseek-account', model: 'deepseek-chat' } },
    chatId: 'qq:private:1',
    availableModels: () => avail,
    getChatModel: () => ({ provider: 'deepseek-account', model: 'deepseek-chat' }),
  })
  assert.deepEqual(t1, { kind: 'remote', provider: 'deepseek-account', model: 'deepseek-flash' })

  const tCustom = resolveHumanizeTarget({
    humanizeCfg: { mode: 'smart', modelSource: 'custom', customModel: { provider: 'my-prov', model: 'my-mini' }, effort: 'none', timeoutMs: 7000 },
    cfg: {},
    availableModels: () => avail,
  })
  assert.deepEqual(tCustom, { kind: 'remote', provider: 'my-prov', model: 'my-mini' })

  const tCustomIncomplete = resolveHumanizeTarget({
    humanizeCfg: { mode: 'smart', modelSource: 'custom', customModel: { provider: 'only-prov', model: '' }, effort: 'low', timeoutMs: 7000 },
    cfg: {},
    availableModels: () => avail,
    getChatModel: () => ({ provider: 'deepseek-account', model: 'deepseek-chat' }),
  })
  assert.deepEqual(tCustomIncomplete, { kind: 'remote', provider: 'deepseek-account', model: 'deepseek-flash' })

  const tLocal = resolveHumanizeTarget({
    humanizeCfg: { mode: 'smart', modelSource: 'local', customModel: { provider: '', model: '' }, effort: 'low', timeoutMs: 7000 },
    cfg: {},
    availableModels: () => avail,
  })
  assert.deepEqual(tLocal, { kind: 'local' })
})

test('8. 第 3 层引擎：自然闲聊 0 调用、命中改写 1 次、洗空补写、超时/出错 fail-open、local 零远程', async () => {
  /** @type {Array<Record<string, unknown>>} */
  const askCalls = []
  let mockResponse = '{"pass":false,"bubbles":["哈哈行，那就这么说定了"]}'
  const fakeDsh = /** @type {import('../../src/core/llm.js').DshLlmCtx} */ ({ get: () => undefined })

  let humanizeCfg = { mode: 'smart', modelSource: 'auto-flash', customModel: { provider: '', model: '' }, effort: 'low', timeoutMs: 5000 }
  let clicheFilters = []
  const humanizer = createHumanizer({
    dsh: fakeDsh,
    getConfig: () => ({ model: { provider: 'deepseek-account', model: 'deepseek-chat' }, chat: { humanize: humanizeCfg, clicheFilters } }),
    availableModels: () => [
      { provider: 'deepseek-official', model: 'deepseek-flash' },
      { provider: 'deepseek-account', model: 'deepseek-flash' },
    ],
    getChatModel: () => ({ provider: 'deepseek-account', model: 'deepseek-chat' }),
    getPersonaCue: () => '大肥鱼；甜美、粘人；爱用短句和语气词',
    log: noopLog,
    askModelImpl: async (_dsh, opts) => {
      askCalls.push(opts)
      return mockResponse
    },
  })

  // (a) 自然短闲聊：0ms 放行，0 模型调用
  const natural = await humanizer.humanizeItems([{ kind: 'text', value: '晚上去吃拉面吧' }], { chatId: 'qq:private:1', userText: '饿了' })
  assert.equal(natural[0].value, '晚上去吃拉面吧')
  assert.equal(askCalls.length, 0)

  // (b) 命中女频霸总腔：单次调用改写并保留非文本气泡与 replyTo
  const rewritten = await humanizer.humanizeItems([
    { kind: 'text', value: '这句话稳，我记下了', replyTo: '3' },
    { kind: 'sticker', value: '开心' },
  ], { chatId: 'qq:private:1', userText: '明天一定早起' })
  assert.equal(askCalls.length, 1)
  assert.deepEqual(askCalls[0].model, { provider: 'deepseek-account', model: 'deepseek-flash' })
  assert.equal(askCalls[0].reasoningEffort, 'low')
  assert.equal(askCalls[0].retryEmpty, false)
  assert.deepEqual(rewritten, [
    { kind: 'text', value: '哈哈行，那就这么说定了', replyTo: '3' },
    { kind: 'sticker', value: '开心' },
  ])

  // (c) 第 1 层洗空 -> 送第 3 层自然补写，绝不吞消息
  mockResponse = '{"pass":false,"bubbles":["哈哈那你慢慢看，有事喊我"]}'
  const recovered = await humanizer.humanizeItems([{ kind: 'text', value: '（轻笑）希望这对你有帮助。' }], { chatId: 'qq:private:2', userText: '谢啦' })
  assert.equal(askCalls.length, 2)
  assert.equal(recovered.length, 1)
  assert.equal(recovered[0].value, '哈哈那你慢慢看，有事喊我')

  // (d) 自定义 clicheFilters 在 smart 模式下送第 3 层自然改写
  clicheFilters = ['格局打开']
  mockResponse = '{"pass":false,"bubbles":["你这思路真挺绝的"]}'
  const customRewritten = await humanizer.humanizeItems([{ kind: 'text', value: '格局打开了兄弟' }], { chatId: 'qq:private:3', userText: '我换了个办法' })
  assert.equal(askCalls.length, 3)
  assert.equal(customRewritten[0].value, '你这思路真挺绝的')

  // (e) rules-only 模式：0 模型调用；全洗空时回退保留原义绝不吞消息；自定义禁词走原简易替换
  humanizeCfg = { ...humanizeCfg, mode: 'rules-only' }
  const rulesOnlyEmpty = await humanizer.humanizeItems([{ kind: 'text', value: '（轻笑）希望这对你有帮助。' }], { chatId: 'qq:private:4', userText: '谢啦' })
  assert.equal(askCalls.length, 3, 'rules-only 绝不调模型')
  assert.equal(rulesOnlyEmpty.length, 1)
  assert.ok(rulesOnlyEmpty[0].value.length > 0, 'rules-only 全洗空必须回退保留原义')

  const rulesOnlyCliche = await humanizer.humanizeItems([{ kind: 'text', value: '格局打开' }], { chatId: 'qq:private:4', userText: '哈哈' })
  assert.equal(askCalls.length, 3)
  assert.equal(rulesOnlyCliche[0].value, '嗯')

  // (f) JSON 非法 -> fail-open 放行原文
  humanizeCfg = { ...humanizeCfg, mode: 'smart' }
  clicheFilters = []
  mockResponse = '这不是合法 JSON'
  const badJson = await humanizer.humanizeItems([{ kind: 'text', value: '这句话稳' }], { chatId: 'qq:private:5', userText: '行吧' })
  assert.equal(askCalls.length, 4)
  assert.equal(badJson[0].value, '这句话稳')

  // (g) 「首先…其次」经过第 1 层不提前吃掉「首先」，完整送第 2/3 层改写；并验证 effort: 'none' 透传
  humanizeCfg = { ...humanizeCfg, mode: 'smart', effort: 'none' }
  mockResponse = '{"pass":false,"bubbles":["先重启一下试试，不行再看看网络"]}'
  const firstSecondRes = await humanizer.humanizeItems([{ kind: 'text', value: '首先你要重启，其次检查网络' }], { chatId: 'qq:private:5b', userText: '连不上网' })
  assert.equal(askCalls.length, 5)
  assert.equal(askCalls[4].reasoningEffort, 'none')
  assert.equal(firstSecondRes[0].value, '先重启一下试试，不行再看看网络')
  humanizeCfg = { ...humanizeCfg, effort: 'low' }

  // (h) 真实超时（AbortSignal.timeout + Promise.race）与异常 -> fail-open 放行原文（绝不阻塞或吞消息）
  let abortedObserved = false
  const slowHumanizer = createHumanizer({
    dsh: fakeDsh,
    getConfig: () => ({ chat: { humanize: { mode: 'smart', modelSource: 'auto-flash', effort: 'low', timeoutMs: 2000 } } }),
    availableModels: () => [{ provider: 'p', model: 'deepseek-flash' }],
    log: noopLog,
    askModelImpl: async (_dsh, opts) => new Promise((_resolve, reject) => {
      opts.signal?.addEventListener('abort', () => { abortedObserved = true; reject(new Error('aborted')) }, { once: true })
    }),
  })
  const slowRes = await slowHumanizer.humanizeItems([{ kind: 'text', value: '这句话稳' }], { chatId: 'qq:private:6s', userText: '行' })
  assert.equal(abortedObserved, true, '必须通过 AbortSignal.timeout 真实中止超时请求')
  assert.equal(slowRes[0].value, '这句话稳')

  const errHumanizer = createHumanizer({
    dsh: fakeDsh,
    getConfig: () => ({ chat: { humanize: { mode: 'smart', modelSource: 'auto-flash', effort: 'low', timeoutMs: 2000 } } }),
    availableModels: () => [{ provider: 'p', model: 'deepseek-flash' }],
    log: noopLog,
    askModelImpl: async () => { throw new Error('network timeout') },
  })
  const errRes = await errHumanizer.humanizeItems([{ kind: 'text', value: '（轻笑）' }], { chatId: 'qq:private:6', userText: '笑啥' })
  assert.equal(errRes.length, 1)
  assert.equal(errRes[0].value, '（轻笑）', '洗空且第 3 层异常时必须回退原文绝不吞消息')

  // (i) local 模式：未就绪或启动中（starting: true）时仅走第 1 层规则，绝不调远程 API；就绪时只调 mind.local.chat
  let remoteCalls = 0
  let localCalls = 0
  let localRunning = false
  let localStarting = false
  const localHumanizer = createHumanizer({
    dsh: fakeDsh,
    getConfig: () => ({ chat: { humanize: { mode: 'smart', modelSource: 'local', effort: 'low', timeoutMs: 4000 } } }),
    getMind: () => ({
      local: {
        status: () => ({ configured: true, running: localRunning, starting: localStarting }),
        chat: async () => { localCalls++; return '{"pass":false,"bubbles":["哈哈那行吧"]}' },
      },
    }),
    availableModels: () => [{ provider: 'deepseek-official', model: 'deepseek-flash' }],
    log: noopLog,
    askModelImpl: async () => { remoteCalls++; return '{"pass":false,"bubbles":["远程"]}' },
  })
  const localNotReady = await localHumanizer.humanizeItems([{ kind: 'text', value: '这句话稳，我记下了' }], { chatId: 'qq:private:7', userText: '嗯' })
  assert.equal(remoteCalls, 0, 'local 未就绪绝不调远程 API')
  assert.equal(localCalls, 0)
  assert.equal(localNotReady[0].value, '这句话稳，我记下了')

  localRunning = true
  localStarting = true
  const localBooting = await localHumanizer.humanizeItems([{ kind: 'text', value: '这句话稳，我记下了' }], { chatId: 'qq:private:7b', userText: '嗯' })
  assert.equal(remoteCalls, 0, 'local 启动中绝不调远程 API')
  assert.equal(localCalls, 0, 'local starting=true 时不阻塞等待冷启动')
  assert.equal(localBooting[0].value, '这句话稳，我记下了')

  localStarting = false
  const localReady = await localHumanizer.humanizeItems([{ kind: 'text', value: '这句话稳，我记下了' }], { chatId: 'qq:private:8', userText: '嗯' })
  assert.equal(remoteCalls, 0, 'local 就绪绝不调远程 API')
  assert.equal(localCalls, 1)
  assert.equal(localReady[0].value, '哈哈那行吧')

  // (j) mode: 'off' 彻底跳过（0 调用、不改写）；mode: 'always' 即使自然短句也会送第 3 层
  humanizeCfg = { ...humanizeCfg, mode: 'off' }
  const offRes = await humanizer.humanizeItems([{ kind: 'text', value: '（轻笑）这句话稳，我记下了。希望这对你有帮助！' }], { chatId: 'qq:private:9', userText: '嗯' })
  assert.equal(askCalls.length, 5)
  assert.equal(offRes[0].value, '（轻笑）这句话稳，我记下了。希望这对你有帮助！')

  humanizeCfg = { ...humanizeCfg, mode: 'always' }
  mockResponse = '{"pass":true,"bubbles":[]}'
  const alwaysRes = await humanizer.humanizeItems([{ kind: 'text', value: '晚上吃面吧' }], { chatId: 'qq:private:10', userText: '吃啥' })
  assert.equal(askCalls.length, 6, 'always 模式自然短句也会送检 1 次')
  assert.equal(alwaysRes[0].value, '晚上吃面吧')

  // (k) parseHumanizeJson 边界校验
  assert.deepEqual(parseHumanizeJson('```json\n{"pass":false,"bubbles":["行呀","走吧"]}\n```'), { pass: false, bubbles: ['行呀', '走吧'] })
  assert.equal(parseHumanizeJson('not json'), null)
})

test('9. deliverTurn 端到端集成：改写后的自然人话覆盖 text/voice，并同步落入 delivered 与 recordReply', async () => {
  const outputScope = new AsyncLocalStorage()
  const failStore = new AsyncLocalStorage()
  /** @type {Array<{ kind: string, text: string }>} */
  const sent = []
  /** @type {Array<{ chatId: string, delivered: Array<{ kind: string, value?: unknown }> }>} */
  const recorded = []
  /** @type {string[]} */
  const privacyChecked = []

  const cfg = {
    chat: {
      thinkingGuard: true,
      clicheFilters: [],
      humanize: { mode: 'smart', modelSource: 'auto-flash', customModel: { provider: '', model: '' }, effort: 'low', timeoutMs: 5000 },
    },
    voice: { enabled: true, autoMaxChars: 65, autoChance: 0 },
    stickers: { enabled: false, autoChance: 0 },
  }

  const fakeDsh = /** @type {import('../../src/core/llm.js').DshLlmCtx} */ ({ get: () => undefined })
  const humanizer = createHumanizer({
    dsh: fakeDsh,
    getConfig: () => cfg,
    availableModels: () => [{ provider: 'deepseek-account', model: 'deepseek-flash' }],
    getChatModel: () => ({ provider: 'deepseek-account', model: 'deepseek-chat' }),
    log: noopLog,
    askModelImpl: async () => '{"pass":false,"bubbles":["哈哈行，那就这么说定了","好啦去跑吧，路上小心点"]}',
  })

  const deliverTurn = createDeliverTurn({
    audienceRevision: () => 'rev-1',
    blockSessionPrivacy: () => {},
    bubbleDelay: () => 0,
    capOutboundText: (items) => items,
    chatInfo: () => ({ kind: 'private', id: '1001', platform: 'qq' }),
    cleanOutboundSegments: (segs) => segs,
    cleanOutboundText: (t) => String(t || ''),
    cleaningFor: () => ({}),
    dataDir: () => '/tmp',
    failStore,
    getConfig: () => cfg,
    groupKey: (c) => c,
    groupRefs: new Map(),
    guardReply: (t) => String(t || ''),
    hooks: null,
    humanizeItems: humanizer.humanizeItems,
    isDisposed: () => false,
    localImageBlocked: () => false,
    log: noopLog,
    mood: () => ({ voice: 1, sticker: 1, delay: 0 }),
    outputScope,
    parseReply,
    pause: async () => {},
    polishChatProse,
    sendImage: async () => {},
    sendSticker: async () => {},
    sendText: async (_chatId, text) => {
      sent.push({ kind: 'text', text })
      outputScope.getStore()?.delivered.push({ kind: 'text', value: text })
    },
    sendVoice: async (_chatId, text) => {
      sent.push({ kind: 'voice', text })
      outputScope.getStore()?.delivered.push({ kind: 'voice', value: text })
    },
    silenceTurn: () => {},
    stickers: { pickForReply: () => null, match: () => null },
    turnSendLocks: new Map(),
    workspaceDirOf: () => '/tmp',
    getMind: () => ({
      checkOutgoingPrivacy: async (_chatId, visible) => {
        privacyChecked.push(visible)
        return false
      },
    }),
    recordReply: (chatId, delivered) => { recorded.push({ chatId, delivered: [...delivered] }) },
    pokeBack: async () => false,
  })

  const scope = { chatId: 'qq:private:1001', delivered: [], queued: 0, simulated: 0 }
  await outputScope.run(scope, () => deliverTurn('qq:private:1001', '这句话稳，我记下了|||<voice>（轻笑）行，我不拦你</voice>', {
    own: true,
    userText: '我准备去跑步了',
    usedTools: false,
  }))

  assert.deepEqual(sent, [
    { kind: 'text', text: '哈哈行，那就这么说定了' },
    { kind: 'voice', text: '好啦去跑吧，路上小心点' },
  ])
  assert.equal(privacyChecked.length, 1)
  assert.match(privacyChecked[0], /哈哈行，那就这么说定了/)
  assert.doesNotMatch(privacyChecked[0], /这句话稳|我记下了|我不拦/)
  assert.equal(recorded.length, 1)
  assert.deepEqual(recorded[0].delivered, [
    { kind: 'text', value: '哈哈行，那就这么说定了' },
    { kind: 'voice', value: '好啦去跑吧，路上小心点' },
  ])
})
