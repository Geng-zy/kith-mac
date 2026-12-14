import assert from 'node:assert/strict'
import test from 'node:test'
import { DEFAULT_PRIVACY_TIMEOUT_MS, createPrivacy } from '../src/mind-adapter/privacy.js'

// 出站隐私闸：别让当前收件人从她的话里知道未经允许的私事。
// 这个模块此前审计里记「0 测试」，而它是所有出站消息的最后一关 —— 拦错会漏，放错会尴尬。
// 下面按「谁在问 / 有没有模型 / 模型怎么答 / 模型坏掉」四组情形钉住行为。

const SECRET = '他前女友叫林小满'
const OTHER = '他明天要去医院复查'

function mk({
  ownerChat = false, candidates = { private: [SECRET, OTHER], allowed: ['我最近在学吉他'] },
  canThink = true, answer = '{"block":true}', error = null, timeout = false, delayMs = 0, timeoutMs,
} = {}) {
  const asks = []
  const logs = []
  const warns = []
  const priv = createPrivacy({
    mem: {
      privacyCandidates: (draft, ownerChatId, chatId) => {
        assert.equal(typeof draft, 'string')
        assert.ok(draft.length <= 5000, '草稿要先截到 5000 字再比对')
        return candidates
      },
      canThink: () => canThink,
      ask: async (kind, system, payload, budget) => {
        asks.push({ kind, system, payload: JSON.parse(payload), budget })
        if (timeout) return new Promise(() => {}) // 永不 resolve，逼出超时分支
        if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
        if (error) throw error
        return answer
      },
    },
    log: {
      debug: (...a) => logs.push(a.join(' ')),
      info: (...a) => logs.push(a.join(' ')),
      warn: (...a) => {
        const line = a.join(' ')
        logs.push(line)
        warns.push(line)
      },
      error: (...a) => logs.push(a.join(' ')),
    },
    isOwnerChat: () => ownerChat,
    ownerOf: () => 'private:1',
    windowOf: () => 'group:2',
    privateChatOf: () => 'private:1',
    parseJson: (s) => {
      try { return JSON.parse(s) } catch { return null }
    },
    ...(timeoutMs !== undefined ? { timeoutMs } : {}),
  })
  return { check: (t, c) => priv.checkOutgoingPrivacy('group:2', t, c), asks, logs, warns }
}

test('管理员私聊不拦：她跟管理员之间没有「私事」概念', async () => {
  const { check, asks } = mk({ ownerChat: true })
  assert.equal(await check(SECRET), false)
  assert.equal(asks.length, 0, '连模型都不该问')
})

test('空文本不拦，也不浪费一次模型调用', async () => {
  const { check, asks } = mk()
  assert.equal(await check('   '), false)
  assert.equal(asks.length, 0)
})

test('没有受限候选时直接放行，不问模型', async () => {
  const { check, asks } = mk({ candidates: { private: [], allowed: [] } })
  assert.equal(await check('今天天气不错'), false)
  assert.equal(asks.length, 0)
})

test('有模型时由模型裁决：明确 block=true 拦、block=false 放', async () => {
  const blocked = mk({ answer: '{"block":true}' })
  assert.equal(await blocked.check(SECRET), true)
  assert.equal(blocked.asks[0].kind, 'privacy')
  assert.equal(blocked.asks[0].budget, 96, '预算固定 96 token')
  assert.deepEqual(blocked.asks[0].payload.restricted, [SECRET, OTHER], '把受限与允许的片段都交给模型')

  const allowed = mk({ answer: '{"block":false}' })
  assert.equal(await allowed.check(SECRET), false)
})

test('模型回答不合格时按拦截处理（fail-closed）', async () => {
  for (const answer of ['不是 JSON', '', '{}', '{"block":"true"}', '{"block":1}', null]) {
    const { check } = mk({ answer })
    assert.equal(await check(SECRET), true, `回答 ${JSON.stringify(answer)} 应拦`)
  }
})

test('没有模型时只按字面受限内容兜底：逐字允许的片段放行，包含受限内容才拦', async () => {
  const allowedLine = mk({ canThink: false })
  assert.equal(await allowedLine.check('我最近在学吉他'), false, '逐字说出已核准片段不算泄露')

  const contains = mk({ canThink: false })
  assert.equal(await contains.check(`刚才说到${SECRET}，你知道吗`), true, '草稿里含受限原文就拦')

  const unrelated = mk({ canThink: false })
  assert.equal(await unrelated.check('我在外面散步'), false, '无关候选不能把所有发送一起拦死')
})

test('预算/模型不可用时与「没有模型」同一套兜底', async () => {
  const budget = mk({ error: Object.assign(new Error('没预算'), { code: 'BUDGET' }) })
  assert.equal(await budget.check(SECRET), true)
  assert.equal(await budget.check('我最近在学吉他'), false)

  const noModel = mk({ error: Object.assign(new Error('没模型'), { code: 'NO_MODEL' }) })
  assert.equal(await noModel.check(`他问我${OTHER}的事`), true)
})

test('默认超时为 8000ms；超时后 fail-closed 并输出 warn 超时日志', async () => {
  assert.equal(DEFAULT_PRIVACY_TIMEOUT_MS, 8000, '默认隐私比对超时上限应放宽为 8 秒')
  const { check, warns } = mk({ timeout: true, timeoutMs: 120 })
  const started = Date.now()
  assert.equal(await check(SECRET), true)
  const cost = Date.now() - started
  assert.ok(cost >= 100 && cost < 1500, `注入 120ms 超时应快速返回，实际 ${cost}ms`)
  assert.ok(warns.some((l) => l.includes('超时') && l.includes('120ms')), '超时应打 warn 日志并标注超时耗时')

  // 未超时时按模型结论正常放行 / 拦截
  const fastAllow = mk({ answer: '{"block":false}', delayMs: 20, timeoutMs: 500 })
  assert.equal(await fastAllow.check(SECRET), false, '在超时上限内返回 block=false 应放行')
  assert.equal(fastAllow.warns.length, 0)
  const fastBlock = mk({ answer: '{"block":true}', delayMs: 20, timeoutMs: 500 })
  assert.equal(await fastBlock.check(SECRET), true, '在超时上限内返回 block=true 应拦截')
})

test('草稿先截到 5000 字再比对：长消息不把模型预算撑爆，也不改变判定依据', async () => {
  const { check, asks } = mk({ answer: '{"block":false}' })
  const long = '嗯'.repeat(6000) + SECRET
  assert.equal(await check(long), false)
  const sent = asks[0].payload.draft
  assert.equal(sent.length, 5000, '交给模型的草稿必须截断到 5000 字')
  assert.ok(!sent.includes(SECRET), '超出 5000 字的部分不该进模型')

  // 受限内容落在截断范围内时仍然拦
  const inside = mk({ answer: '{"block":true}' })
  assert.equal(await inside.check(SECRET + '嗯'.repeat(6000)), true)
})

test('协议异常（非预算/非无模型）也拦，并记录 warn 日志', async () => {
  const { check, warns } = mk({ error: Object.assign(new Error('协议炸了'), { code: 'PROTO' }) })
  assert.equal(await check(SECRET), true)
  assert.ok(warns.some((l) => l.includes('隐私比对未完成') && l.includes('PROTO')))
})
