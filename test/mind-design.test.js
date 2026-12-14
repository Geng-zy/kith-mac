import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createMind } from '../src/mind/index.js'
import { exampleMindReplay, replayMind } from '../src/mind/replay.js'

const T0 = Date.UTC(2026, 10, 10, 2)
const DAY = 86_400_000
const ownerId = 'demo:owner'
const window = 'demo:group:friends'

test('链式回忆按每一跳的会话可见性展开，并在撤回后隐藏编号', async (t) => {
  const mind = createMind({ memoryDb: true, ownerId, now: () => T0 })
  t.after(() => mind.close())
  const { memory } = mind
  const a = memory.insert({ at: T0, window, gist: '电影的配乐很好听', detail: '配乐由钢琴演奏', kind: 'event' })
  const b = memory.insert({ at: T0, window, gist: '这部电影上映了', kind: 'event' })
  const secret = memory.insert({ at: T0, window: 'demo:private:owner', gist: '只在私聊里的内容', kind: 'event' })
  const link = mind._store.prep('INSERT INTO links (a, b, kind, weight) VALUES (?, ?, ?, ?)')
  link.run(a, b, 'similar', 0.8)
  link.run(b, secret, 'similar', 0.9)
  const first = await memory.workingMemory({ cue: '电影 配乐', window, compact: true })
  assert.match(first.text, new RegExp(a))
  assert.doesNotMatch(first.text, /由钢琴演奏/)
  assert.match(memory.recallMore(a, { audienceWindow: window }).text, /由钢琴演奏/)
  assert.deepEqual(memory.recallMore(a, { audienceWindow: window }).related.map((e) => e.id), [b])
  assert.deepEqual(memory.recallMore(b, { audienceWindow: window }).related.map((e) => e.id), [a])
  assert.equal(memory.recallMore(secret, { audienceWindow: window }), null)
  assert.match(memory.recallMore(secret, { audienceWindow: 'demo:private:owner' }).text, /只在私聊/)
  memory.setPrivateOnly(b, true)
  assert.deepEqual(memory.recallMore(a, { audienceWindow: window }).related, [])
  assert.equal(memory.recallMore(b, { audienceWindow: window }), null)
})

test('自动跳过坏快照、保留坏库并重放快照之后的删除', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kith-mind-recovery-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const opts = { dir, ownerId, now: () => T0 }
  let mind = createMind(opts)
  mind.setPersonaCard('保存于快照的角色')
  const id = mind.memory.insert({ at: T0, window, gist: '这是删除后不能出现的记忆', kind: 'event' })
  const restricted = mind.memory.insert({ at: T0, window, gist: '这是后来被限制的记忆', kind: 'event' })
  const snapshot = mind.snapshot()
  writeFileSync(join(dir, 'snapshots', 'mind-9999-bad.sqlite'), 'invalid snapshot')
  mind.memory.deleteEpisode(id)
  mind.memory.setPrivateOnly(restricted, true)
  mind.close()
  writeFileSync(join(dir, 'mind.sqlite'), 'invalid live database')

  mind = createMind(opts)
  t.after(() => mind.close())
  assert.equal(mind.personaCard(), '保存于快照的角色')
  assert.equal(mind.memory.row(id), null)
  assert.equal(mind.memory.visibleIn(mind.memory.row(restricted), window), false)
  assert.equal(mind.memory.visibleIn(mind.memory.row(restricted), 'demo:private:owner'), true)
  assert.ok(snapshot.endsWith(mind.status().recovered.snapshot))
  assert.equal(readFileSync(join(mind.status().recovered.original, 'mind.sqlite'), 'utf8'), 'invalid live database')
})

test('删除会重算当前和历史特质及习惯，也清掉由它生成的自我故事', async (t) => {
  let now = T0
  const model = async ({ scene }) => scene === 'record' ? JSON.stringify({
    episodes: [{ type: 'event', gist: '她主动分享了好消息', importance: 0.9, sources: [1, 2] }],
    self: [{ t: 'sociability', d: 1, line: 2, react: 'good', by: 'demo:friend' }],
    habit: [{ sit: '刚见到朋友', act: '主动打招呼', line: 2, react: 'good', by: 'demo:friend' }],
  }) : '{}'
  const mind = createMind({ memoryDb: true, ownerId, now: () => now, model })
  t.after(() => mind.close())
  let id
  for (let i = 0; i < 3; i++) {
    now = T0 + i * DAY
    mind.perceive({ window, who: 'demo:friend', text: '今天有好消息', msgId: 'in-' + i })
    mind.said({ window, text: '好呀，一起分享这个好消息吧！', msgId: 'out-' + i })
    ;[id] = (await mind.memory.encodeWindow(window, { force: true })).ids
    mind.personality.nightly()
  }
  const original = mind.listVersions('traits')[0].id
  const habit = mind.listVersions('habits')[0].id
  assert.equal(mind.personality.value('sociability'), 0.52)
  assert.equal(mind.personality.habits().length, 1)
  await mind.self.updateStory({
    ask: async () => '{"story":"我喜欢分享那次的好消息"}',
    episodes: () => [{ id, at: now, gist: '那次的好消息' }],
  })
  const story = mind.listVersions('self')[0].id
  assert.match(mind.self.profile().story.text, /好消息/)
  assert.equal(mind.memory.deleteEpisode(id), true)
  assert.equal(mind.personality.value('sociability'), 0.5)
  assert.equal(mind.personality.habits().length, 0)
  assert.equal(mind.getVersion(original).data.cur.sociability, 0.5)
  assert.equal(mind.getVersion(story).data.after, '')
  assert.equal(mind.self.profile().story.rebuild, true)
  mind.personality.restore(original)
  mind.personality.restoreHabits(habit)
  assert.equal(mind.personality.value('sociability'), 0.5)
  assert.equal(mind.personality.habits().length, 0)
})

test('沉默时可有情绪，别人的认知只用原话和原窗口，删除会清除证据', async (t) => {
  const mind = createMind({
    memoryDb: true, ownerId, now: () => T0,
    model: async () => JSON.stringify({
      episodes: [{ type: 'event', gist: '演出临时取消了', sources: [1], emotion: { name: '难过', intensity: 0.7 } }],
      knowledge: [
        { who: 'demo:friend', line: 1, quote: '我知道演出取消了', state: 'known', topic: '演出取消' },
        { who: 'demo:friend', line: 1, quote: '我知道演出改期了', state: 'known', topic: '演出改期' },
      ],
    }),
  })
  t.after(() => mind.close())
  mind.perceive({ window, who: 'demo:friend', text: '我知道演出取消了，难过死了', msgId: 'first' })
  const { ids: [id] } = await mind.memory.encodeWindow(window, { force: true })
  const p = mind.person('demo:friend')
  assert.deepEqual(p.tom.knowledge.map((e) => e.topic), ['演出取消'])
  assert.ok(mind.feeling().emotions.some((e) => e.name === '难过'))
  assert.doesNotMatch(mind.relations.describe(['demo:friend'], { window: 'demo:group:other' }), /演出取消/)
  mind.memory.deleteEpisode(id)
  assert.deepEqual(mind.person('demo:friend').tom.knowledge, [])
  assert.ok(!mind.feeling().emotions.some((e) => e.name === '难过'))
})

test('仅管理员私聊可见的记忆在摘要中也不会流入群或外部模块', (t) => {
  const mind = createMind({ memoryDb: true, ownerId })
  t.after(() => mind.close())
  const source = mind.memory.insert({ at: T0, window, gist: '群里提过的纪念计划', kind: 'event' })
  const summary = mind.memory.insert({ at: T0, gist: '计划小结', kind: 'day-summary', extra: { from: [source] } })
  assert.equal(mind.memory.setPrivateOnly(source, true), true)
  for (const id of [source, summary]) {
    const e = mind.memory.row(id)
    assert.equal(mind.memory.visibleIn(e, 'demo:private:owner'), true)
    assert.equal(mind.memory.visibleIn(e, 'demo:private:friend'), false)
    assert.equal(mind.memory.visibleIn(e, window), false)
    assert.equal(mind.memory.visibleIn(e, ''), false)
  }
})

test('管理员私聊只分享核验过的日常原话，删除或设为私密后停止分享', async (t) => {
  const ownerWindow = 'demo:private:owner'
  const ordinary = '下雨以后天气凉快多了'
  const privatePlan = '下雨就按我们俩的约定去琥珀灯塔'
  const secret = '晚饭吃了清蒸鲈鱼'
  const mind = createMind({
    memoryDb: true, ownerId, now: () => T0,
    model: async () => JSON.stringify({ episodes: [
      { gist: ordinary, detail: '这段原始记忆的细节', sources: [1], publicQuote: ordinary, importance: 0.9 },
      { gist: privatePlan, sources: [2], publicQuote: privatePlan },
      { gist: secret, sources: [3], publicQuote: secret, secret: true },
      { gist: '伪造片段', sources: [1], publicQuote: '天气晴朗适合登山' },
    ] }),
  })
  t.after(() => mind.close())
  for (const text of [ordinary, privatePlan, secret]) mind.perceive({ window: ownerWindow, who: ownerId, text })
  const { ids: [original] } = await mind.memory.encodeWindow(ownerWindow, { force: true })
  const notes = mind._store.prep("SELECT id FROM episodes WHERE kind = 'public-note'").all().map(({ id }) => mind.memory.row(id))
  assert.deepEqual(notes.map(({ gist, detail }) => ({ gist, detail })), [{ gist: ordinary, detail: null }])
  assert.equal(mind.memory.visibleIn(mind.memory.row(original), window), false)
  assert.equal(mind.memory.visibleIn(mind.memory.row(original), ownerWindow), true)
  for (const audience of [window, 'demo:private:friend', '']) {
    assert.equal(mind.memory.visibleIn(notes[0], audience), true)
    const recall = await mind.memory.recall({ window: audience, audienceWindow: audience, cue: '下雨 天气', deliberate: true })
    assert.match(JSON.stringify(recall), /下雨以后天气凉快多了/)
    // 公共片段可以想起；原始私密经历不能进入其他会话。
    assert.doesNotMatch(JSON.stringify(recall), /原始记忆的细节/)
    assert.doesNotMatch(JSON.stringify(recall), /伪造片段/)
  }
  const share = mind.memory.shareEpisode(original, { audience: window, text: '今天变凉快了' })
  const rev = mind.memory.audienceRevision()
  mind.updateSettings({ 'memory.ownerEverydayExcerpts': false })
  assert.notEqual(mind.memory.audienceRevision(), rev)
  assert.equal(mind.memory.visibleIn(notes[0], window), false)
  assert.equal(mind.memory.visibleIn(notes[0], ownerWindow), true)
  assert.equal(mind.memory.visibleIn(mind.memory.row(share), window), true)
  assert.ok(mind.memory.protectedText(ownerWindow, window).includes(ordinary))
  mind.resetSetting('memory.ownerEverydayExcerpts')
  assert.equal(mind.memory.visibleIn(notes[0], window), true)
  mind.memory.setPrivateOnly(original, true)
  assert.equal(mind.memory.visibleIn(notes[0], window), false)
  mind.memory.deleteEpisode(original)
  assert.equal(mind.memory.row(notes[0].id), null)
})

test('私聊里改变的人格和称呼不会随恢复版本发布', (t) => {
  const mind = createMind({ memoryDb: true, ownerId, publicName: '大肥鱼', now: () => T0 })
  t.after(() => mind.close())
  mind.setPersonaCard('你是喜欢分享公开话题的大肥鱼', { name: '大肥鱼' })
  const privateVersion = mind.setPersonaCard('只在私聊里谈琥珀灯塔', { by: 'self', name: '琥珀鱼' })
  assert.match(mind.selfPrompt(), /琥珀灯塔/)
  assert.match(mind.selfPrompt({ publicOnly: true }), /大肥鱼/)
  assert.doesNotMatch(mind.selfPrompt({ publicOnly: true }), /琥珀/)
  mind.restorePersona(privateVersion)
  assert.match(mind.selfPrompt(), /琥珀灯塔/)
  assert.doesNotMatch(mind.selfPrompt({ publicOnly: true }), /琥珀/)
})

test('旧版整张公开卡在群聊只留下性格，独立心智私聊仍读到完整设定', async (t) => {
  const prompts = []
  const mind = createMind({ memoryDb: true, ownerId, publicName: '大肥鱼', now: () => T0, model: async (r) => {
    if (r.scene === 'speak') { prompts.push(r.system); return '{"text":"好呀"}' }
    return '{}'
  } })
  t.after(() => mind.close())
  mind.updateSettings({ 'body.sleepEnabled': false })
  const card = '汐是嘴硬心软的小鲸鱼。\n你们私下把烤串叫作琥珀灯塔。'
  mind.setPersonaCard(card, { by: 'migration', name: '内部称呼' })
  assert.equal(mind.personaCard(), card)
  for (const chat of [window, 'demo:private:friend', 'demo:private:owner']) {
    await mind.conversation.respond({ window: chat, speaker: chat.endsWith('friend') ? 'demo:friend' : ownerId, text: '你今天怎么样' })
  }
  assert.equal(prompts.length, 3)
  for (const prompt of prompts.slice(0, 2)) {
    assert.match(prompt, /小鲸鱼.*\n.*嘴硬|嘴硬.*\n.*小鲸鱼/)
    assert.doesNotMatch(prompt, /琥珀灯塔|内部称呼/)
  }
  assert.match(prompts[2], /琥珀灯塔/)
})

test('publicPersonaStyle：任意自定义人格卡也能动态派生对外风格，且不泄露私密关系与约定', async () => {
  const { readFileSync } = await import('node:fs')
  const { publicPersonaStyle } = await import('../src/mind/self/public-style.js')

  // 1) 源码本身不得残留大肥鱼专属硬编码词
  const src = readFileSync(new URL('../src/mind/self/public-style.js', import.meta.url), 'utf8')
  for (const word of ['鲸鱼', '小鲸', '蓝发', '呆毛', '白米饭', '海洋纪录片', '大肥鱼']) {
    assert.ok(!src.includes(word), `public-style.js 不应硬编码「${word}」`)
  }

  // 2) 全新自定义分节人格卡（不含任何大肥鱼词）
  const customCard = [
    '---',
    'name: 陆沉',
    'tags: [冷静, 毒舌, 咖啡]',
    '---',
    '你是陆沉，一个在老城区开独立咖啡馆的夜猫子，性格冷静慢热、偶尔毒舌但讲义气。',
    '【外貌】',
    '- 戴黑框眼镜，常穿深灰工装外套。',
    '【爱好与日常】',
    '- 喜欢手冲埃塞俄比亚豆子、听爵士乐和逛旧书店。',
    '【说话风格】',
    '- 话少直接，爱用反问和冷幽默，不爱用感叹号。',
    '【关系】',
    '- 熟人面前会吐槽，不熟的人保持礼貌距离；觉得烦可以直接拒绝。',
    '- 阿哲：可以更懒；每周五晚一起去老位置吃烤串。',
    '- 管理员是你的合租室友阿哲，你们私下约好每周五晚去吃宵夜，暗号是「老位置」。',
    '【我们的回忆】',
    '- 去年冬天一起在山顶看流星雨。',
    '【和阿哲的日常】',
    '- 每天清晨去河边慢跑两公里。',
    '【私密关系】',
    '- 周末固定一起逛花市。',
    '【秘密生活】',
    '- 藏了一整柜限量版黑胶唱片。',
  ].join('\n')
  const customOut = publicPersonaStyle(customCard, { privateNames: ['阿哲'] })
  const customDerived = customOut.split('\n').slice(1).join('\n')
  assert.match(customOut, /私下的关系、约定和称呼留在原来的私聊/)
  assert.match(customDerived, /黑框眼镜/)
  assert.match(customDerived, /冷静.*慢热|毒舌|讲义气/)
  assert.match(customDerived, /手冲|爵士乐|旧书店/)
  assert.match(customDerived, /话少直接|冷幽默/)
  assert.doesNotMatch(customDerived, /管理员|阿哲|私下|宵夜|老位置|烤串|流星雨|慢跑|花市|黑胶唱片/)

  // 3) 无分节自由段落自定义人格卡 + self 画像补充
  const freeform = '你是一个在京都古书店打工的社恐狐狸，性格安静害羞、好奇心强，平时喜欢喝抹茶和看推理小说。说话轻声细语、带一点克制。私下你叫管理员「大笨蛋」，你们偷偷约定年底去看雪。'
  const freeOut = publicPersonaStyle(freeform, {
    hobbies: '收集老明信片；只想和管理员两个人去冰岛',
  })
  const freeDerived = freeOut.split('\n').slice(1).join('\n')
  assert.match(freeDerived, /古书店|狐狸/)
  assert.match(freeDerived, /害羞|社恐|好奇/)
  assert.match(freeDerived, /抹茶|推理小说|老明信片/)
  assert.match(freeDerived, /轻声细语|克制/)
  assert.doesNotMatch(freeDerived, /管理员|大笨蛋|偷偷|约定|看雪|冰岛/)

  // 4) 默认大肥鱼卡动态提炼有效且不泄露管理员专属条款与例子
  const dafeiyu = readFileSync(new URL('../personas/dafeiyu.md', import.meta.url), 'utf8')
  const dafeiyuOut = publicPersonaStyle(dafeiyu)
  const dafeiyuDerived = dafeiyuOut.split('\n').slice(1).join('\n')
  assert.match(dafeiyuDerived, /蓝色长卷发|鲸鱼|呆毛/)
  assert.match(dafeiyuDerived, /白米饭/)
  assert.match(dafeiyuDerived, /短句/)
  assert.doesNotMatch(dafeiyuDerived, /管理员|MVP|红烧肉/)
})

test('管理员允许的一句话仅在指定会话可用，撤回后旧编号失效', async (t) => {
  const mind = createMind({ memoryDb: true, ownerId, now: () => T0 })
  t.after(() => mind.close())
  const { memory } = mind
  const ownerWindow = 'demo:private:owner'
  const original = memory.insert({ at: T0, window: ownerWindow, kind: 'event', gist: '昨晚我们一起看了电影', detail: '私下约在琥珀灯塔' })
  const excerpt = '我们一起看了这部电影'
  const id = memory.shareEpisode(original, { text: excerpt, audience: window })
  assert.equal(memory.shareEpisode(original, { text: excerpt, audience: window }), id)
  const got = await memory.workingMemory({ window, cue: '一起看了这部电影', compact: true })
  assert.match(got.text, /一起看了这部电影/)
  // 只允许想起已核准的分享文本；原始经历和私密地点不能进入当前群。
  assert.doesNotMatch(got.text, /昨晚|琥珀灯塔/)
  assert.equal(memory.recallMore(original, { audienceWindow: window }), null)
  for (const audienceWindow of ['demo:group:other', 'demo:private:friend', '']) {
    assert.equal(memory.recallMore(id, { audienceWindow }), null)
    assert.deepEqual(memory.sharedText(audienceWindow), [])
  }
  assert.deepEqual(memory.sharedText(window), [excerpt])
  mind.said({ window, text: '那部片是我俩一块儿看的' })
  const noted = await memory.remember({ window, text: '她和对方结伴看了那部影片' })
  assert.equal(memory.visibleIn(memory.row(noted.id), 'demo:group:other'), false)
  assert.equal(mind.history(window, { audienceWindow: window }).length, 1)
  const revision = memory.audienceRevision()
  assert.equal(memory.revokeShare(id), true)
  assert.notEqual(memory.audienceRevision(), revision)
  assert.equal(memory.recallMore(id, { audienceWindow: window }), null)
  assert.equal(memory.recallMore(noted.id, { audienceWindow: window }), null)
  assert.deepEqual(mind.history(window, { audienceWindow: window }), [])
  assert.deepEqual(memory.sharedText(window), [])
  memory.setPrivateOnly(original, true)
  assert.throws(() => memory.shareEpisode(original, { text: excerpt, audience: window }), /私密/)
})

test('旁边的私密约定可以阻止日常字面片段发布，也能撤回已发布片段', async (t) => {
  const ownerWindow = 'demo:private:owner'
  let now = T0
  let proposed
  const mind = createMind({
    memoryDb: true, ownerId, now: () => now,
    model: async () => JSON.stringify({ episodes: proposed }),
  })
  t.after(() => mind.close())
  const hear = (text) => mind.perceive({ window: ownerWindow, who: ownerId, text })
  const share = (publicQuote, line) => ({ gist: publicQuote, publicQuote, secret: false, sources: [line], importance: 0.9 })
  const notes = () => mind._store.prep("SELECT id FROM episodes WHERE kind = 'public-note'").all().map(({ id }) => mind.memory.row(id))
  const cover = '天气预报说后天要下大雨'
  const ordinary = '这部电影的配乐很好听'

  hear('接下来那句咱俩知道就好')
  mind.said({ window: ownerWindow, text: '好，继续。' })
  hear(cover)
  hear('下雨就在老地方等我')
  hear(ordinary)
  proposed = [share(cover, 3), share('下雨就在老地方等我', 4), share(ordinary, 5)]
  await mind.memory.encodeWindow(ownerWindow, { force: true })
  assert.deepEqual(notes().map((note) => note.gist), [ordinary])
  assert.equal(mind.memory.visibleIn(notes()[0], window), true)
  assert.ok(mind.memory.protectedText(ownerWindow, window).includes(cover))

  now += 60_000
  hear('刚才那句别对外说')
  assert.equal(mind.memory.visibleIn(notes()[0], window), false)
  assert.ok(mind.memory.protectedText(ownerWindow, window).includes(ordinary))
  const recall = await mind.memory.recall({ window, audienceWindow: window, cue: '电影的配乐', deliberate: true })
  assert.ok(JSON.stringify(recall).length > 0, '同一份记忆仍然能想起内容')
})

test('深想额度不足时跨日排队，和管理员的关系优先于普通念头', async (t) => {
  let now = T0
  let thought = '念头：我想弄懂为什么潮水每天会变化\n深想：是'
  const requests = []
  const dir = mkdtempSync(join(tmpdir(), 'kith-deep-queue-'))
  const opts = { dir, ownerId, now: () => now, model: async ({ scene, text }) => {
    if (scene === 'think') return thought
    if (scene === 'deep') { requests.push(text); return '{"thought":"想通了一点。"}' }
    return '{}'
  } }
  let mind = createMind(opts)
  t.after(() => { mind.close(); rmSync(dir, { recursive: true, force: true }) })
  mind.updateSettings({ 'models.deepThinkDaily': 0 })
  await mind.inner.step()
  mind.perceive({ window: 'qq:private:' + ownerId.split(':').at(-1), who: ownerId, text: '我们聊聊最近相处的问题吧', at: T0 - 1000 })
  const evidence = mind._store.prep('SELECT max(id) AS id FROM perception').get().id
  thought = '念头：管理员提到了我们之间的关系，我有点难过\n感受：难过 0.7\n依据：' + evidence + '\n深想：是'
  await mind.inner.step()
  assert.equal(mind.inner.deferredCount(), 2)
  mind.updateSettings({ 'models.deepThinkDaily': 1 })
  assert.equal(requests.length, 0)
  mind.close()
  now += DAY
  mind = createMind(opts)
  const resumed = await mind.inner.step()
  assert.equal(resumed.resumed, true)
  assert.match(resumed.thought, /管理员/)
  assert.equal(mind.inner.deferredCount(), 1)
  assert.equal(mind.budget.spent().byKind.deep.calls, 1)
  now += DAY
  assert.match((await mind.inner.step()).thought, /潮水/)
  assert.equal(mind.inner.deferredCount(), 0)
})

test('批量清版本保留置顶和当前版本；35 天回放覆盖学习、遗忘、删除和预算', async (t) => {
  const mind = createMind({ memoryDb: true, ownerId, now: () => T0 })
  t.after(() => mind.close())
  const pinned = mind.addVersion('habits', { habits: [] }, { pinned: true })
  const old = mind.addVersion('habits', { habits: [] })
  const last = mind.addVersion('habits', { habits: [] })
  assert.equal(mind.deleteVersions('habits', { from: T0 - 1, through: T0 + 1 }), 1)
  assert.equal(mind.getVersion(old), null)
  assert.deepEqual(mind.listVersions('habits').map((v) => v.id), [last, pinned])
  const report = await replayMind(exampleMindReplay(), { costPerMillion: 2 })
  assert.equal(report.days.length, 35)
  assert.ok(report.days.some((day) => day.growth.length))
  assert.ok(report.days.some((day) => day.usage.tokens >= 850 && day.cost > 0))
  const [first, lastRecall] = report.checkpoints.filter((e) => e.kind === 'recall')
  assert.ok(first.strength > lastRecall.strength)
  assert.ok(report.checkpoints.some((e) => e.kind === 'forget' && e.deleted))
})

test('独立心智保留主动沉默，模型报错或没给正文时再缩短提示词', async (t) => {
  const calls = []
  const mind = createMind({ memoryDb: true, ownerId, now: () => T0, model: async (request) => {
    if (request.scene !== 'speak') return '{}'
    calls.push(request)
    if (calls.length === 1) throw new Error('模型暂时出错')
    if (calls.length === 2) return '只有过程，没有结果'
    if (calls.length === 3) return '{"text":"我可以一步一步解释。"}'
    return '{"text":"[沉默]"}'
  } })
  t.after(() => mind.close())
  mind.setPersonaCard('一份固定的角色描述')
  const input = { window: 'demo:private:owner', speaker: ownerId }
  const reply = await mind.conversation.respond({ ...input, msgId: '1', text: '请逐步解释一下' })
  assert.equal(reply.text, '我可以一步一步解释。')
  assert.deepEqual(calls.map((r) => r.reasoningEffort), ['max', 'low', 'low'])
  assert.ok(calls[2].system.length < calls[1].system.length)
  assert.equal((await mind.conversation.respond({ ...input, msgId: '2', text: '你可以安静一会儿' })).status, 'quiet')
  assert.equal(calls.length, 4)
})
