import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cardText, convertMessageEvent, xmlCardText } from '../src/channels/qq/convert.js'
import { createGroupContext } from '../src/chat/group-context.js'
import { quoteInline } from '../src/chat/quote-format.js'

test('JSON 卡片解析：B 站视频（标题/UP/链接）、网易云与 QQ 音乐（歌名/歌手）、multimsg 摘要', () => {
  // B 站 miniapp_01 detail_1 卡片
  const biliMini = JSON.stringify({
    app: 'com.tencent.miniapp_01',
    prompt: '[QQ小程序] 哔哩哔哩',
    meta: {
      detail_1: {
        appid: '1109937557',
        title: '哔哩哔哩',
        desc: '十分钟搞懂 Node 24 原生特性',
        host: { nick: '技术UP小张' },
        qqdocurl: 'https://b23.tv/BV1xx411c7mD',
      },
    },
  })
  const biliText = cardText(biliMini)
  assert.match(biliText, /B站|哔哩哔哩/)
  assert.match(biliText, /十分钟搞懂 Node 24 原生特性/)
  assert.match(biliText, /技术UP小张/)
  assert.match(biliText, /https:\/\/b23\.tv\/BV1xx411c7mD/)

  // B 站 structmsg news 卡片
  const biliNews = JSON.stringify({
    app: 'com.tencent.structmsg',
    meta: {
      news: {
        tag: '哔哩哔哩',
        title: '深夜猫猫做饭合集',
        desc: 'UP主：橘猫大厨',
        jumpUrl: 'https://www.bilibili.com/video/BV1ab411c7xy',
      },
    },
  })
  const biliNewsText = cardText(biliNews)
  assert.match(biliNewsText, /深夜猫猫做饭合集/)
  assert.match(biliNewsText, /橘猫大厨/)
  assert.match(biliNewsText, /bilibili\.com\/video\/BV1ab411c7xy/)

  // 网易云音乐卡片
  const netease = JSON.stringify({
    app: 'com.tencent.structmsg',
    meta: {
      music: {
        tag: '网易云音乐',
        title: '晴天',
        desc: '周杰伦',
        jumpUrl: 'https://music.163.com/song?id=186016',
      },
    },
  })
  const neteaseText = cardText(netease)
  assert.match(neteaseText, /网易云音乐/)
  assert.match(neteaseText, /晴天/)
  assert.match(neteaseText, /周杰伦/)

  // QQ 音乐卡片
  const qqMusic = JSON.stringify({
    app: 'com.tencent.structmsg',
    meta: {
      music: {
        tag: 'QQ音乐',
        title: '稻香',
        desc: '周杰伦',
        jumpUrl: 'https://y.qq.com/n/ryqq/songDetail/003aAYrm3GE0Ac',
      },
    },
  })
  const qqMusicText = cardText(qqMusic)
  assert.match(qqMusicText, /QQ音乐/)
  assert.match(qqMusicText, /稻香/)
  assert.match(qqMusicText, /周杰伦/)

  // B 站视频标题包含“网易云音乐”时不应被误判为音乐卡片
  const biliAboutMusic = JSON.stringify({
    app: 'com.tencent.miniapp_01',
    prompt: '[QQ小程序] 哔哩哔哩',
    meta: {
      detail_1: {
        appid: '1109937557',
        title: '哔哩哔哩',
        desc: '网易云音乐年度听歌报告吐槽',
        host: { nick: '乐评UP' },
        qqdocurl: 'https://b23.tv/BV1music999',
      },
    },
  })
  const biliMusicText = cardText(biliAboutMusic)
  assert.match(biliMusicText, /^\[B站视频：/)
  assert.match(biliMusicText, /网易云音乐年度听歌报告吐槽/)

  // 超长卡片字段截断保护
  const hugeCard = JSON.stringify({
    app: 'com.tencent.structmsg',
    meta: {
      news: {
        tag: '哔哩哔哩',
        title: '超长标题'.repeat(200),
        desc: '超长简介'.repeat(200),
        jumpUrl: 'https://www.bilibili.com/video/' + 'a'.repeat(500),
      },
    },
  })
  assert.ok(cardText(hugeCard).length < 600, '超长卡片输出应有长度上限')
})

test('XML 卡片解析：提取 brief/title/summary，空内容才退回 [卡片消息]，且抗超长/恶意嵌套输入', () => {
  const xml1 = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><msg serviceID="1" brief="[分享]周末徒步路线攻略"><item layout="2"><title>周末徒步路线攻略</title><summary>全长 8 公里，适合新手 &amp; 亲子</summary></item><source name="小红书"/></msg>`
  const t1 = xmlCardText(xml1)
  assert.match(t1, /周末徒步路线攻略/)
  assert.match(t1, /全长 8 公里，适合新手 & 亲子/)
  assert.match(t1, /小红书/)

  const xmlBriefOnly = `<msg brief="[群公告] 今晚八点开会" />`
  assert.match(xmlCardText(xmlBriefOnly), /今晚八点开会/)

  const xmlEmpty = `<msg serviceID="1"><item></item></msg>`
  assert.equal(xmlCardText(xmlEmpty), '[卡片消息]')

  // convertMessageEvent 集成 XML 段
  const parsed = convertMessageEvent({
    message_type: 'private',
    user_id: 100,
    message: [{ type: 'xml', data: { data: xml1 } }],
  }, '9')
  assert.match(parsed.text, /周末徒步路线攻略/)

  // 防 ReDoS / 超长恶意输入必须在极短时间内线性完成
  const evilXml = '<msg brief="' + 'a'.repeat(50_000) + '<title>' + '<'.repeat(50_000)
  const t0 = Date.now()
  const evilOut = xmlCardText(evilXml)
  const elapsed = Date.now() - t0
  assert.ok(elapsed < 200, `XML 解析必须线性完成，耗时 ${elapsed}ms`)
  assert.ok(evilOut.length <= 400)
})

test('群聊旧引用补查：引用超过最近 20 条 fresh 窗口的旧消息时，回退 quotedInfo（含合并转发摘要）并兜底 groupBuf', async () => {
  const groupBuf = new Map()
  const entries = []
  const baseT = Date.now() - 60_000
  // 构造 25 条未喂给模型的新消息：前 5 条会被切进 dropped（不在最近 20 条 fresh 窗口内）
  for (let i = 1; i <= 25; i++) {
    entries.push({
      contextEntryId: `c-${i}`,
      t: baseT + i * 1000,
      uid: `u${i}`,
      nick: `群友${i}`,
      text: i === 2 ? '[合并转发]' : `第 ${i} 条群消息`,
      observedText: i === 2 ? '[合并转发]' : `第 ${i} 条群消息`,
      at: false,
      mid: String(1000 + i),
      direct: false,
      images: [],
      stickers: [],
      forwards: i === 2 ? ['fwd-dropped-2'] : undefined,
      voicePromise: null,
      voiceText: '',
    })
  }
  // 第 26 条（在 fresh 内）引用了一条远古消息（mid=500，不在 groupBuf 也不在 fresh），以及第 27 条引用了 dropped 里的第 2 条（mid=1002，模拟 get_msg 失败走 groupBuf 兜底）
  entries.push({
    contextEntryId: 'c-26',
    t: baseT + 26_000,
    uid: 'u99',
    nick: '管理员',
    text: '我同意你当时发的那段记录',
    observedText: '我同意你当时发的那段记录',
    at: true,
    mid: '1026',
    direct: true,
    replyId: '500',
    images: [],
    stickers: [],
    voicePromise: null,
    voiceText: '',
  })
  entries.push({
    contextEntryId: 'c-27',
    t: baseT + 27_000,
    uid: 'u98',
    nick: '老朋友',
    text: '你前面说的第2条我也有印象',
    observedText: '你前面说的第2条我也有印象',
    at: false,
    mid: '1027',
    direct: false,
    replyId: '1002',
    images: [],
    stickers: [],
    voicePromise: null,
    voiceText: '',
  })
  // 还有一条已 fed 的 older 消息也带 replyId（此前未补查）
  entries.unshift({
    contextEntryId: 'c-0',
    t: baseT - 5000,
    uid: 'u0',
    nick: '先驱',
    text: '呼应更早之前',
    observedText: '呼应更早之前',
    at: false,
    fed: true,
    mid: '900',
    direct: false,
    replyId: '400',
    images: [],
    stickers: [],
    voicePromise: null,
    voiceText: '',
  })
  groupBuf.set('group:666', entries)

  const quoteCalls = []
  const { groupPrompt } = createGroupContext({
    IMAGE_SOURCE_PREFIX: '[图源]',
    MAX_MESSAGE_IMAGES: 8,
    animatedNote: () => '',
    canSeeFor: async () => true,
    engagedHint: () => '',
    groupBuf,
    groupEngagedRun: new Map(),
    groupKey: (c) => c,
    groupName: async () => '旧引用群',
    groupRefs: new Map(),
    imagesOf: async () => [],
    indentBody: (b) => String(b),
    inlineLabel: (n) => String(n),
    log: { debug() {} },
    pickAutoReply: () => null,
    quoteImages: async () => [],
    quoteInline,
    quoteWho: (q) => String(q.who),
    quotedInfo: async (replyId) => {
      quoteCalls.push(String(replyId))
      if (String(replyId) === '500') {
        return {
          ok: true,
          isBot: false,
          uid: 'u77',
          who: '阿强',
          text: '[合并转发 2 条：阿强：周日去爬山 / 小美：我带零食]',
          images: [],
          stickers: [],
          records: 0,
          time: 1700000000,
        }
      }
      if (String(replyId) === '400') {
        return {
          ok: true,
          isBot: false,
          uid: 'u66',
          who: '旧人',
          text: '四百号旧消息内容',
          images: [],
          stickers: [],
          records: 0,
          time: 1699999000,
        }
      }
      // 模拟 get_msg 拉取 1002 失败
      return { ok: false, who: '', uid: '', text: '', images: [], stickers: [], records: 0, isBot: false, time: 0 }
    },
    sameNameNote: () => '',
    senderLabel: () => '群友',
    pending: new Map(),
    expandForward: async (_chatId, forwards) => ({
      text: `[合并转发：展开的旧记录 ${forwards[0]}]`,
      images: [],
      stickers: [],
    }),
  })

  const prompt = await groupPrompt({ chatId: 'group:666', groupId: '666' }, 'must', [])
  // 1) 超出 fresh 窗口的远古引用（500）经 quotedInfo 补查出发送者与合并转发摘要
  assert.match(prompt.text, /阿强\(u77\)/)
  assert.match(prompt.text, /周日去爬山/)
  // 2) get_msg 失败但仍在 groupBuf dropped 里的旧合并转发（1002）应兜底命中本地缓冲并懒展开
  assert.match(prompt.text, /群友2\(u2\)/)
  assert.match(prompt.text, /展开的旧记录 fwd-dropped-2/)
  // 3) older 窗口里未补查的引用（400）也能补查可见
  assert.match(prompt.text, /四百号旧消息内容/)
  assert.ok(quoteCalls.includes('500'))
  assert.ok(quoteCalls.includes('400'))
})
