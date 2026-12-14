// 第四阶段：本地小模型、内心活动（念头、感受和打算、重复就放空、越想越难受交给深想）、
// 动机（基本需要、具体想要、时间动机理论、犯懒、从结果里学）、主动找人、申请权限。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { createMind } from '../src/mind/index.js'
import { createMindAdapter } from '../src/mind-adapter/index.js'
import { createLocalModel } from '../src/mind/local/runner.js'
import { parseThought, overlap } from '../src/mind/inner/index.js'

const H = 3600000
const T0 = Date.UTC(2026, 10, 10, 6, 0) // 上海 14:00

// ---------- 本地小模型 ----------

test('本地小模型：没设或文件不对就说清楚原因；设好了要用时才启动，回答去掉思考过程，闲置太久自动停', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'local-'))
  try {
    let py = ''
    let model = ''
    let idle = 30
    let blocked
    const spawned = []
    let up = false
    const fakeSpawn = (cmd, args) => {
      const p = new EventEmitter()
      p.stderr = new EventEmitter()
      p.kill = () => { up = false; p.emit('exit', 0) }
      spawned.push([cmd, args])
      setTimeout(() => { up = true }, 5)
      return p
    }
    const fetch = async (url, init) => {
      if (!up) throw new Error('连不上')
      if (url.endsWith('/v1/models')) return { ok: true, json: async () => ({}) }
      const body = JSON.parse(init.body)
      assert.equal(body.messages[0].content, '你好')
      if (blocked) await blocked
      return { ok: true, json: async () => ({ choices: [{ message: { content: '<think>想一想</think>今天有点无聊' } }] }) }
    }
    let t = T0
    const m = createLocalModel({ python: () => py, modelDir: () => model, spawn: fakeSpawn, fetch, now: () => t, idleMinutes: () => idle })
    assert.match(m.status().reason, /没设/)
    assert.equal(await m.chat([{ role: 'user', content: '你好' }]), null)
    py = join(dir, 'python'); writeFileSync(py, '')
    model = join(dir, 'model'); mkdirSync(model)
    assert.match(m.check().reason, /config\.json/)
    writeFileSync(join(model, 'config.json'), '{}')
    writeFileSync(join(model, 'model.safetensors'), '')
    assert.equal(m.status().configured, true)
    assert.equal(spawned.length, 0, '没用之前不启动')
    assert.equal(await m.chat([{ role: 'user', content: '你好' }]), '今天有点无聊')
    assert.equal(spawned.length, 1)
    assert.deepEqual(spawned[0][1].slice(0, 3), ['-m', 'mlx_lm', 'server'])
    assert.ok(spawned[0][1].includes('{"enable_thinking":false}'), '关掉思考模式')
    idle = 5
    let release
    blocked = new Promise((resolve) => { release = resolve })
    const request = m.chat([{ role: 'user', content: '你好' }])
    t += 6 * 60000
    m.idleCheck()
    assert.equal(m.status().running, true, '推理中不算闲置')
    release()
    await request
    t += 6 * 60000
    m.idleCheck()
    assert.equal(m.status().running, false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('本地小模型不会向占用端口的服务发送私聊内容，启动失败也会正常返回', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'local-occupied-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const python = join(dir, 'python')
  writeFileSync(python, '')
  writeFileSync(join(dir, 'config.json'), '{}')
  writeFileSync(join(dir, 'model.safetensors'), '')
  let occupied = true
  let posted = 0
  let spawned = 0
  const local = createLocalModel({
    python: () => python, modelDir: () => dir,
    fetch: async (url) => {
      if (url.endsWith('/chat/completions')) posted++
      return { ok: occupied }
    },
    spawn: () => {
      spawned++
      const child = new EventEmitter()
      queueMicrotask(() => child.emit('error', new Error('不能执行 Python')))
      return child
    },
  })
  assert.equal(await local.chat([{ role: 'user', content: '测试材料' }]), null)
  assert.match(local.status().lastError, /端口.*占用/)
  assert.equal(spawned, 0)
  assert.equal(posted, 0)
  occupied = false
  assert.equal(await local.ensure(), false)
  assert.match(local.status().lastError, /不能执行 Python/)
})

test('解析一步念头：四行格式；没写格式也取第一句；认不出的情绪不要', () => {
  const p = parseThought('念头：刚才群里在聊抽卡，好想也抽一发\n感受：期待 0.6\n打算：逛热榜看看抽卡消息\n深想：否')
  assert.deepEqual(p, { thought: '刚才群里在聊抽卡，好想也抽一发', feel: { name: '期待', intensity: 0.6 }, plan: '逛热榜看看抽卡消息', deep: false })
  assert.equal(parseThought('就是有点困').thought, '就是有点困')
  assert.equal(parseThought('念头：嗯\n感受：叽里咕噜 0.5').feel, null)
  assert.equal(parseThought('念头：嗯\n打算：无').plan, '')
  assert.ok(overlap('今天好无聊啊', '今天好无聊呀') > 0.7)
})

// ---------- 动机 ----------

function mind(at = T0, random = () => 0.5) {
  let t = at
  const m = createMind({ memoryDb: true, now: () => t, ownerId: 'qq:1', random })
  return { m, set: (v) => { t = v }, get: () => t }
}

test('基本需要：没人理的时候陪伴的需要慢慢涨，一整天就满了；聊天满足它', () => {
  const { m, set } = mind()
  const c0 = m.motivation.state().needs.find((n) => n.id === 'companion').deficit
  set(T0 + 24 * H)
  assert.equal(m.motivation.state().needs.find((n) => n.id === 'companion').deficit, 1)
  m.motivation.satisfy('companion', 0.6)
  assert.ok(Math.abs(m.motivation.state().needs.find((n) => n.id === 'companion').deficit - 0.4) < 1e-9)
  assert.ok(c0 < 0.5)
})

test('做还是不做：无聊了就去刷；累坏了就犯懒；做过了冷却一会儿；几件事里动力大的赢', async () => {
  const { m, set } = mind()
  const ran = []
  m.motivation.offer({ id: 'browse', label: '逛热榜', needs: { fun: 1 }, effort: 0.15, delayHours: 0.05, cooldownMinutes: 60, run: async () => { ran.push('browse'); return { ok: true, outcome: 0.9 } } })
  m.motivation.offer({ id: 'write', label: '写日记', needs: { recognition: 1 }, effort: 0.6, delayHours: 2, run: async () => { ran.push('write'); return { ok: true } } })
  m.motivation.offer({ id: 'off', label: '做不了的', needs: { fun: 2 }, available: () => '没打开', run: async () => ({ ok: true }) })
  set(T0 + 8 * H) // 闲了八个小时，新鲜和乐趣缺得厉害
  const fresh = { body: { energy: 0.9, sleepiness: 0.3, hunger: 0 }, mood: { v: 0.1 } }
  assert.equal(m.motivation.choose(fresh).id, 'browse', '动力最大、能做的那件')
  assert.equal(m.motivation.motives(fresh).find((x) => x.id === 'off').why, '没打开')
  assert.equal(m.motivation.choose({ body: { energy: 0.02, sleepiness: 0.3, hunger: 0 }, mood: { v: -0.5 } }), null, '累坏了心情又差：犯懒')
  await m.motivation.act('browse')
  assert.deepEqual(ran, ['browse'])
  assert.notEqual(m.motivation.choose(fresh)?.id, 'browse', '刚做过，冷却中')
})

test('几件动力接近的事之间会临时改主意', () => {
  let t = T0
  const m = createMind({ memoryDb: true, now: () => t, ownerId: 'qq:1', random: () => 0.99 })
  m.updateSettings({ 'motivation.pickTemperature': 1 })
  m.motivation.offer({ id: 'a', label: '逛热榜', needs: { fun: 1 }, effort: 0.1, delayHours: 0.1, run: async () => ({ ok: true }) })
  m.motivation.offer({ id: 'b', label: '看视频', needs: { fun: 1 }, effort: 0.1, delayHours: 0.1, run: async () => ({ ok: true }) })
  t = T0 + 8 * H
  assert.equal(m.motivation.choose({ body: { energy: 0.9, sleepiness: 0.2, hunger: 0 }, mood: { v: 0.1 } }, { soft: true }).id, 'b')
})

test('动机提示只给最近做过的事和还想做的事，不列执行日志', async () => {
  const { m } = mind()
  m.motivation.offer({ id: 'x', label: '逛热榜', needs: { fun: 1 }, record: true, run: async () => ({ ok: true, summary: '看完了' }) })
  await m.motivation.act('x')
  m.motivation.want('还想逛逛', { strength: 0.8 })
  const text = m.motivation.prompt({ owner: true })
  assert.match(text, /逛热榜/)
  assert.match(text, /看完了/)
  assert.match(text, /还想逛逛/)
  assert.doesNotMatch(text, /motive|log|outcome/)
})

test('从结果里学：比预想的开心下次更想做，没做成就没那么想了；过后才知道的结果也能学', async () => {
  const { m } = mind()
  let outcome = { ok: true, outcome: 1 }
  m.motivation.offer({ id: 'x', label: 'x', needs: { fun: 1 }, payoff: 0.5, cooldownMinutes: 0, run: async () => outcome })
  await m.motivation.act('x')
  const after = m.motivation.state().learned.x.expect
  assert.ok(Math.abs(after - 0.6) < 1e-9, '0.5 + 0.2 ×（1 − 0.5）')
  outcome = { ok: false }
  await m.motivation.act('x')
  assert.ok(m.motivation.state().learned.x.expect < after)
  assert.ok(m.motivation.state().learned.x.success < 0.8)
  m.motivation.feedback('x', 1)
  assert.ok(m.motivation.state().learned.x.expect > 0.5)
})

test('自主翻唱：旧版未选出歌的记录可短期重试，确认成功后才用完整冷却', async () => {
  const { m, set } = mind()
  const min = 60000
  const state = m._store.get('motivation')
  state.learned.song = { lastAt: T0 - 10 * min, runs: 1, expect: 0.6, success: 0.64 }
  state.log.push({ at: T0 - 9 * min, id: 'song', ok: false, summary: '这次没有选出歌' })
  m._store.set('motivation', state)
  let result = { ok: false, summary: '这次没有选出歌' }
  m.motivation.offer({
    id: 'song', label: '翻唱', cooldownMinutes: 720, keywords: ['唱歌'],
    retryMinutes: ({ summary }) => summary === '这次没有选出歌' ? 15 : 0,
    run: async () => result,
  })
  const want = m.motivation.want('想唱歌')
  assert.match(m.motivation.motives()[0].why, /未开始/)
  set(T0 + 6 * min)
  assert.equal(m.motivation.motives()[0].cooling, false)
  await m.motivation.act('song')
  assert.equal(m.motivation.state().learned.song.success, 0.64)
  assert.equal(m.motivation.state().wants[0].id, want.id)
  set(T0 + 21 * min)
  assert.equal(m.motivation.motives()[0].cooling, false)
  result = { ok: true, summary: '翻唱已送达' }
  await m.motivation.act('song')
  set(T0 + 60 * min)
  assert.equal(m.motivation.motives()[0].cooling, true)
  assert.equal(m.motivation.state().wants.length, 0)
})

test('后台预算临时不足不会记成失败，也不阻止同一天恢复后再做', async () => {
  const { m } = mind()
  m.updateSettings({ 'models.backgroundTokensDaily': 0 })
  let result = { ok: false, deferred: true, budgetEstimate: 2000 }
  m.motivation.offer({ id: 'tour', label: '逛热榜', keywords: ['热榜'], run: async () => result })
  m.motivation.want('去逛热榜', { strength: 1 })
  await m.motivation.act('tour')
  assert.match(m.motivation.motives()[0].why, /等待后台模型预算/)
  assert.equal(m.motivation.state().log.length, 0)
  m.updateSettings({ 'models.backgroundTokensDaily': 10000 })
  assert.equal(m.motivation.choose()?.id, 'tour')
  result = { ok: true }
  assert.equal((await m.motivation.act('tour')).ok, true)
})

test('具体想要：很像的不重复记，会加强；对上某件事就算它的动力；做到了就消失；一周没动静就淡了', async () => {
  const { m, set } = mind()
  m.motivation.offer({ id: 'browse', label: '逛热榜', needs: { fun: 0.1 }, keywords: ['热榜'], cooldownMinutes: 0, run: async () => ({ ok: true }) })
  const w = m.motivation.want('想去热榜看抽卡消息')
  assert.equal(m.motivation.want('想去热榜看抽卡消息').id, w.id)
  const st = { body: { energy: 1, sleepiness: 0.2, hunger: 0 }, mood: { v: 0 } }
  assert.deepEqual(m.motivation.motives(st)[0].wants, ['想去热榜看抽卡消息'])
  await m.motivation.act('browse')
  assert.equal(m.motivation.state().wants.length, 0, '做到了')
  m.motivation.want('想把那首歌唱好', { strength: 0.3 })
  set(T0 + 30 * 24 * H)
  assert.equal(m.motivation.state().wants.length, 0, '一个月没动静，淡了')
})

// ---------- 内心活动 ----------

function innerMind({ reply, ask, random = () => 0.5 } = {}) {
  const { m, set, get } = mind(T0, random)
  const calls = []
  m.inner.connect({
    local: { chat: async (msgs) => { calls.push(msgs); return typeof reply === 'function' ? reply(calls.length) : reply } },
    ask: ask || null,
  })
  return { m, set, get, calls }
}

test('想一步：材料里有身体、心情和刚才的事（标明是谁说的）；念头只进内心日记，不进记忆；感受和打算留下', async () => {
  const { m, calls } = innerMind({ reply: '念头：管理员刚才说要加班，他会不会很累\n感受：心疼 0.6\n打算：想找管理员说话，问问他吃饭没\n深想：否' })
  m.perceive({ window: 'qq:private:1', who: 'qq:1', name: '管理员', text: '今天要加班到很晚', at: T0 - 600000 })
  const before = m.memory.list().length
  const st = await m.inner.step()
  assert.equal(st.thought, '管理员刚才说要加班，他会不会很累')
  const prompt = calls[0][1].content
  assert.match(prompt, /【身体】/)
  assert.match(prompt, /私聊里（qq:private:1） 管理员说：今天要加班到很晚/)
  assert.equal(m.memory.list().length, before, '小模型的念头不进记忆')
  assert.ok(m.emotion.state().active.some((e) => e.name === '心疼'))
  const w = m.motivation.state().wants[0]
  assert.equal(w.action, '', '独立核心保留原话，由注册动作判断归属')
  assert.equal(m.inner.diary()[0].thought, st.thought)
})

test('本地念头和深想都拿到当前时区、多个会话及完整的近期管理员来信计数', async (t) => {
  const deep = []
  const { m, set, calls } = innerMind({
    reply: (n) => n === 1 ? '念头：他是不是没回我\n深想：是' : '念头：想到明天的事',
    ask: async (args) => { deep.push(args); return '{"thought":"已经聊过了，想点别的吧。"}' },
  })
  t.after(() => m.close())
  const at = Date.UTC(2026, 10, 13, 18, 30)
  set(at)
  for (let i = 0; i < 16; i++) {
    m.perceive({ window: 'qq:private:1', who: 'qq:1', text: `私聊第 ${i + 1} 条`, at: at - 300_000 + i * 1000 })
  }
  m.perceive({ window: 'wechat:private:pal', who: 'wechat:pal', name: '好友', text: '好友的近况', at: at - 200_000 })
  for (let i = 0; i < 30; i++) {
    m.perceive({ window: 'qq:group:7', who: 'qq:2', name: '群友', text: `群聊第 ${i + 1} 条`, at: at - 100_000 + i * 1000, addressed: i === 29 })
  }
  m.perceive({ window: 'qq:group:7', who: 'qq:2', text: '未来的记录', at: at + 60_000 })
  await m.inner.step()
  assert.equal(deep.length, 1)
  await m.inner.step()
  for (const input of [calls[0][1].content, deep[0].text, calls[1][1].content]) {
    assert.match(input, /【当前时间】2026年11月14日 周六 02:30（Asia\/Shanghai，24 小时制）/)
    assert.match(input, /共收到管理员 16 条消息，最新一条在 11-14 02:25/)
    assert.match(input, /私聊里（qq:private:1） 管理员说：私聊第 16 条/)
    assert.match(input, /私聊里（wechat:private:pal） 好友说：好友的近况/)
    assert.match(input, /群里（qq:group:7） 群友说：群聊第 30 条/)
    assert.doesNotMatch(input, /群聊第 20 条|未来的记录/)
  }
  assert.match(calls[1][1].content, /已经聊过了，想点别的吧/)
  assert.doesNotMatch(calls[1][1].content, /他是不是没回我/)
})

test('主动念头保留较早的管理员互动和大量短消息，群里旁听仍可按会话查看', async (t) => {
  const { m, calls } = innerMind({ reply: '念头：想起刚才约好的事' })
  t.after(() => m.close())
  m.perceive({ window: 'qq:private:1', who: 'qq:1', text: '约好明天一起听歌', at: T0 - 45 * 60000 })
  for (let i = 0; i < 48; i++) {
    m.perceive({ window: 'qq:private:2', who: 'qq:2', text: `短消息-${i + 1}。`, at: T0 - 60_000 + i })
  }
  m.perceive({ window: 'qq:group:7', who: 'qq:3', text: '无关群聊旁听', at: T0 - 5000 })
  m.perceive({ window: 'qq:group:7', who: 'qq:3', text: '直接问她的事情', msgId: 'ask', at: T0 - 4000 })
  m.noteAddressed('qq:group:7', 'ask')
  m.said({ window: 'qq:group:7', text: '她在群里的回答', at: T0 - 3000 })
  await m.inner.step()
  const prompt = calls[0][1].content
  assert.match(prompt, /约好明天一起听歌/)
  assert.equal((prompt.match(/短消息-\d+。/g) || []).length, 48)
  assert.match(prompt, /直接问她的事情/)
  assert.match(prompt, /她在群里的回答/)
  assert.doesNotMatch(prompt, /无关群聊旁听/)
  assert.ok(m.history('qq:group:7').some((row) => row.text === '无关群聊旁听'))
})

test('从内心近况长出的打算参与动力，但行动接口只得到允许传递的打算文字', async (t) => {
  const { m } = innerMind({ reply: '念头：刚才听到一件事\n打算：画出私聊里的事情\n深想：是',
    ask: async () => '{"thought":"想画一画","want":"画下私聊里的另一个细节"}' })
  t.after(() => m.close())
  let input
  m.motivation.offer({ id: 'draw', label: '画画', keywords: ['画'], run: async ({ wants }) => { input = wants; return { ok: true } } })
  await m.inner.step()
  m.motivation.want('画一片云')
  assert.equal(m.motivation.motives()[0].wants.length, 3)
  await m.motivation.act('draw')
  assert.deepEqual(input, ['画一片云'])
})

test('想不出新东西：连着重复就放空，无聊感上升，不再产生感受', async () => {
  const { m } = innerMind({ reply: '念头：好无聊啊什么都不想干\n感受：无聊 0.5' })
  await m.inner.step()
  const b1 = m.inner.boredom()
  const st = await m.inner.step()
  assert.equal(st.repeated, true)
  assert.ok(m.inner.boredom() > b1)
})

test('越想越难受：交给 DeepSeek 深想一次；想明白的「我觉得」记成看法，别的不记', async () => {
  const lines = ['念头：大家好像都不太理我\n感受：失落 0.4', '念头：可能我太烦了\n感受：难过 0.5', '念头：我是不是做错了什么\n感受：自责 0.7']
  const asked = []
  const { m } = innerMind({
    reply: (n) => lines[n - 1],
    ask: async (o) => { asked.push(o.scene); return '{"thought":"他只是在加班，不是不理我","feel":{"n":"安心","i":0.5,"reg":"reappraise"},"belief":"我觉得他忙的时候不回消息不代表不在乎","want":""}' },
  })
  await m.inner.step()
  await m.inner.step()
  const st = await m.inner.step()
  assert.deepEqual(asked, ['deep'])
  assert.equal(st.deep.reason, '越想越难受')
  assert.ok(m.memory.list({ kind: 'belief' }).some((x) => x.gist.startsWith('我觉得他忙的时候')))
  assert.ok(m.emotion.state().active.some((e) => e.name === '安心'))
  assert.ok(m.emotion.state().active.filter((e) => e.source === 'thought').every((e) => e.intensity < 0.06))
})

test('群里的普通纠正只产生轻微情绪，既有的满足仍进入念头材料', async (t) => {
  let source
  const { m, calls } = innerMind({
    reply: '念头：把游戏时长看串了\n感受：失落 0.8\n依据：1\n深想：是',
    ask: async (request) => { source = request.scene; return '{}' },
  })
  t.after(() => m.close())
  m.perceive({ window: 'qq:group:7', who: 'qq:3', text: '笨蛋鱼你看错了', at: T0 - 1000, addressed: true })
  m.emotion.feel([{ name: '满足', intensity: 0.4, why: '吃饱了' }], { source: 'body' })
  m.emotion.feel([{ name: '委屈', intensity: 0.8, why: '旧联想' }], { source: 'thought' })
  const st = await m.inner.step()
  assert.equal(st.evidence, 1)
  assert.equal(st.feel.intensity, 0.25)
  assert.equal(source, undefined)
  assert.match(calls[0][1].content, /刚经历过的感受.*满足/)
  assert.doesNotMatch(calls[0][1].content, /旧联想/)
})

test('没有新依据时，换个说法不会再次把低落写进情绪', async (t) => {
  const replies = ['念头：没收到管理员消息，他不会不在线吧\n感受：孤独 0.8', '念头：刚才看着窗口，心里空落落的\n感受：委屈 0.8']
  const { m, calls, set } = innerMind({ reply: (n) => replies[n - 1] })
  t.after(() => m.close())
  const first = await m.inner.step()
  assert.equal(first.feel.intensity, 0.18)
  set(T0 + 60000)
  await m.inner.step()
  assert.equal(m.emotion.history().filter((x) => x.source === 'thought').length, 1)
  assert.doesNotMatch(calls[1][1].content, /他不会不在线吧/)
})

test('没装本地小模型：用聊天模型想（受预算限制）；关掉这个选项就不想', async () => {
  const { m } = innerMind({ reply: null, ask: async (o) => (o.scene === 'think' ? '念头：下午好安静' : '') })
  assert.equal((await m.inner.step()).by, 'model')
  m.updateSettings({ 'attention.thinkWithoutLocal': false })
  assert.equal(await m.inner.step(), null)
})

// ---------- 对接层：想、做、发呆；主动找你；权限 ----------

function adapter({ random = () => 0.1, reply = '念头：有点想他\n感受：思念 0.5\n打算：想找管理员说话\n深想：否', deliver = () => true } = {}) {
  let t = T0
  const sent = []
  const a = createMindAdapter({
    memoryDb: true, getConfig: () => ({ ownerQQ: '1', freedom: false }), now: () => t, random,
    localModel: { chat: async () => reply, status: () => ({ configured: true }), idleCheck() {}, stop() {}, check: () => ({ ok: true }) },
    reachOut: async (o) => { sent.push(o); return deliver(o) },
    ask: async () => '{}',
  })
  return { a, sent, set: (v) => { t = v }, get: () => t }
}

test('闲着时：按走神比例想一步，想找管理员的念头够强就去找；找了你没回之前不再追着发', async () => {
  const { a, sent, set } = adapter()
  a.mind.updateSettings({ 'motivation.pickTemperature': 0 })
  set(T0 + 20 * H) // 一整天没人理
  const r = await a.innerTick()
  assert.ok(r.thought, '想了一步')
  await new Promise((x) => setTimeout(x, 10))
  assert.equal(sent.length, 1)
  assert.equal(sent[0].chatId, 'private:1')
  assert.match(sent[0].note, /你想主动找管理员说话/)
  assert.match(sent[0].note, /不要编/)
  assert.equal(a.mind._store.get('outreach').pending !== null, true)
  set(T0 + 20.5 * H)
  a.mind._store.set('inner.clock', { nextAt: 0, lastAt: 0 })
  await a.innerTick()
  await new Promise((x) => setTimeout(x, 10))
  assert.equal(sent.length, 1, '上次的还没回，不追着发')
})

test('后台只生成一个念头，聊天开始后慢结果不能写入情绪、日记或行动', async (testContext) => {
  let t = T0
  let calls = 0
  let finish
  const a = createMindAdapter({ memoryDb: true, now: () => t, random: () => 0, getConfig: () => ({ ownerQQ: '1' }),
    localModel: { status: () => ({ configured: true }), chat: () => { calls++; return new Promise((resolve) => { finish = resolve }) }, stop() {} },
  })
  testContext.after(() => a.close())
  a.mind.updateSettings({ 'attention.thoughtGapMinutes': 0.5 })
  const pending = a.innerTick()
  await new Promise((resolve) => setImmediate(resolve))
  t += 30000
  assert.equal(await a.innerTick(), null)
  assert.equal(calls, 1)
  a.perceive({ kind: 'private', chatId: 'private:1', userId: '1', text: '在吗', messageId: 'm' })
  finish('念头：我想找管理员。\n感受：快乐 1\n打算：找管理员\n深想：否')
  assert.equal(await pending, null)
  assert.deepEqual(a.mind.inner.diary(), [])
  assert.deepEqual(a.mind.emotion.state().active, [])
  assert.deepEqual(a.mind.motivation.state().wants, [])
})

test('你回了她开心、下次更愿意找你；一直不回她有点失落', async () => {
  const { a, set } = adapter()
  await a.reachOwner('想他了')
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', nickname: '管理员', text: '在呢', messageId: 'r1' })
  assert.equal(a.mind._store.get('outreach').pending, null)
  assert.ok(a.mind.emotion.state().active.some((e) => e.name === '快乐' && e.why === '找他，他回了'))
  set(T0 + 3 * H)
  await a.reachOwner('又想他了')
  set(T0 + 8 * H)
  await a.innerTick()
  assert.ok(a.mind.emotion.state().active.some((e) => e.name === '失落' && e.why === '找他，他没回'))
})

test('主动联系未收到投递确认时不等待回复，失败的权限通知可以重新申请', async (t) => {
  let delivered = false
  const { a } = adapter({ deliver: () => delivered })
  t.after(() => a.close())
  assert.equal((await a.reachOwner('想聊两句')).ok, false)
  assert.equal(a.mind._store.get('outreach')?.pending, undefined)
  assert.equal((await a.requestPermission('signature', '改签名', '想记录心情')).ok, false)
  assert.deepEqual(a.mind._store.get('grants').requests, [])
  delivered = true
  assert.equal((await a.requestPermission('signature', '改签名', '想记录心情')).ok, true)
  assert.equal(a.mind._store.get('outreach').count, 1)
})

test('给管理员画画不等于找管理员聊天；虚拟投喂会清除已经满足的吃饭念头', async (t) => {
  const { a } = adapter({ reply: '念头：想画点好看的\n打算：给管理员画一幅画\n深想：否' })
  t.after(() => a.close())
  await a.mind.inner.step()
  const meal = a.mind.motivation.want('先点份热乎乎的外卖')
  const chat = a.mind.motivation.want('找管理员说话')
  const oldSong = a.mind.motivation.want('给管理员翻唱一首歌', { action: 'reach_owner' })
  a.mind.motivation.offer({ id: 'cover', label: '翻唱', keywords: ['翻唱'], run: async () => ({ ok: true }) })
  const get = (id) => a.mind.motivation.motives().find((x) => x.id === id)
  assert.deepEqual(get('reach_owner').wantIds, [chat.id])
  assert.deepEqual(get('cover').wantIds, [oldSong.id])
  assert.deepEqual(get('eat').wantIds, [meal.id])
  a.mind.updateSettings({ 'body.feedOnlyByOwner': true })
  assert.match((await a.runAction('eat')).summary, /等管理员投喂/)
  a.feed('奶茶', '1', 'private:1')
  assert.deepEqual(get('eat').wantIds, [])
  assert.deepEqual(get('reach_owner').wantIds, [chat.id])
})

test('动作执行时复查可用性，预算耗尽推迟到第二天并保留念头', async (t) => {
  const { a, set } = adapter()
  t.after(() => a.close())
  let blocked = true
  let attempts = 0
  a.mind.motivation.offer({ id: 'fixture', label: '写短文', keywords: ['短文'], available: () => blocked ? '等待条件' : true, run: async () => {
    attempts++
    throw Object.assign(new Error('今天的后台模型预算已用完'), { code: 'BUDGET' })
  } })
  a.mind.motivation.want('写一篇短文')
  assert.equal((await a.runAction('fixture')).summary, '等待条件')
  assert.equal(attempts, 0)
  blocked = false
  assert.equal((await a.runAction('fixture')).deferred, true)
  assert.equal(a.mind.motivation.state().learned.fixture.runs, 0)
  const motive = () => a.mind.motivation.motives().find((x) => x.id === 'fixture')
  assert.match(motive().why, /次日/)
  assert.equal(motive().wants.length, 1)
  set(T0 + 24 * H)
  assert.equal(motive().cooling, false)
})

test('勿扰时段和每天上限是你的要求，她遵守', async () => {
  const { a, set } = adapter()
  a.mind.updateSettings({ 'motivation.quietHours': '13:00-15:00' })
  assert.equal((await a.reachOwner('想他')).summary, '勿扰时段')
  a.mind.updateSettings({ 'motivation.quietHours': '', 'motivation.dailyOutreachCap': 1 })
  assert.equal((await a.reachOwner('想他')).ok, true)
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '嗯', messageId: 'r2' })
  set(T0 + 2 * H)
  assert.equal((await a.reachOwner('想他')).summary, '今天找够了')
})

test('申请权限：私聊问你，带编号；只有你本人在私聊里说「同意 #N」才算，群里替你说、别人说都不算；能收回', async () => {
  const { a, sent } = adapter()
  const r = await a.requestPermission('qqSignature', '自己改 QQ 签名', '想写点心情')
  assert.match(r.message, /#1/)
  assert.match(sent[0].note, /同意 #1/)
  assert.equal(a.granted('qqSignature'), false)
  a.perceive({ chatId: 'group:9', kind: 'group', userId: '1', text: '同意 #1', messageId: 'g1' })
  a.perceive({ chatId: 'private:2', kind: 'private', userId: '2', text: '同意 #1', messageId: 'p2' })
  assert.equal(a.granted('qqSignature'), false)
  assert.match((await a.requestPermission('qqSignature', '自己改 QQ 签名', '想写点心情')).message, /已经问过了/)
  a.perceive({ chatId: 'private:1', kind: 'private', userId: '1', text: '好，同意 #1', messageId: 'p1' })
  assert.equal(a.granted('qqSignature'), true)
  assert.equal(a.moduleApi('profile').granted('qqSignature'), true)
  a.revoke('qqSignature')
  assert.equal(a.granted('qqSignature'), false)
  await a.requestPermission('x', '用某个工具', '想试试')
  assert.equal(a.decide(2, false).granted, false, '面板里不批')
})

test('睡着、刚聊完、正在做事时不走神；内心活动可以关掉', async () => {
  const { a, set } = adapter()
  a.mind.body.sleepNow()
  assert.equal(await a.innerTick(), null)
  a.wakeUp('1')
  a.noteTurn('private:1', ['1'])
  assert.equal(await a.innerTick(), null, '刚聊完')
  set(T0 + 10 * 60000)
  a.mind.updateSettings({ 'attention.inner': false })
  assert.equal(await a.innerTick(), null)
})

test('真正做完的自主行动会留一条简短经历', async () => {
  const { a } = adapter()
  a.moduleApi('demo').offer({ id: 'browse', label: '逛热榜', run: async () => ({ ok: true, summary: '看完了几条' }) })
  const r = await a.runAction('demo:browse')
  assert.equal(r.ok, true)
  const entries = a.mind.memory.list({ q: '看完了几条' })
  assert.ok(entries.some((x) => x.gist.includes('逛热榜')), '行动结果进入记忆')
})

test('模块交给她的事：按动力去做；模块停了就撤掉', async () => {
  const { a, set } = adapter({ reply: '念头：好无聊\n打算：无' })
  let n = 0
  const off = a.moduleApi('tophub').offer({ id: 'browse', label: '逛热榜', needs: { fun: 1 }, effort: 0.1, run: async () => { n++; return { ok: true, outcome: 0.8 } } })
  a.mind.updateSettings({ 'motivation.dailyOutreachCap': 0, 'motivation.quietHours': '00:00-23:59', 'motivation.pickTemperature': 0 }) // 不让「找管理员」抢，固定取最高分
  set(T0 + 10 * H)
  await a.innerTick()
  await new Promise((x) => setTimeout(x, 10))
  assert.equal(n, 1)
  assert.ok(a.mind.motivation.state().actions.some((x) => x.id === 'tophub:browse'))
  off()
  assert.ok(!a.mind.motivation.state().actions.some((x) => x.id === 'tophub:browse'))
})
