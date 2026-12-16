import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { convertMessageEvent } from '../../src/channels/qq/convert.js'
import {
  extractVideoKeyframesFromUrl,
  parseFfmpegDuration,
  pickKeyframeTimestamps,
} from '../../src/core/video-frames.js'
import { createOnMessageHandler } from '../../src/chat/on-message.js'
import { createGroupContext } from '../../src/chat/group-context.js'

const silentLog = { info() {}, warn() {}, debug() {}, error() {} }

describe('QQ 短视频解析与 FFmpeg 关键帧提取', () => {
  it('convertMessageEvent 解析 video 段到 msg.videos 并保留 [视频] 占位', () => {
    const msg = convertMessageEvent({
      message_type: 'private',
      user_id: 12345,
      message_id: 9001,
      sender: { nickname: '小王' },
      message: [
        { type: 'text', data: { text: '快看这个 ' } },
        { type: 'video', data: { url: 'https://cdn.example.com/clip.mp4', file: 'abc.mp4', name: 'clip.mp4' } },
      ],
    }, '99999')
    assert.equal(msg.text, '快看这个 [视频]')
    assert.deepEqual(msg.videos, [{ url: 'https://cdn.example.com/clip.mp4', file: 'abc.mp4', name: 'clip.mp4' }])

    // 兼容 d.url 缺失但 d.file 本身是 http(s) URL 的场景
    const msg2 = convertMessageEvent({
      message_type: 'group',
      group_id: 888,
      user_id: 12345,
      message_id: 9002,
      sender: { nickname: '小王' },
      message: [{ type: 'video', data: { file: 'https://cdn.example.com/v2.mp4' } }],
    }, '99999')
    assert.equal(msg2.text, '[视频]')
    assert.equal(msg2.videos.length, 1)
    assert.equal(msg2.videos[0].url, 'https://cdn.example.com/v2.mp4')
  })

  it('parseFfmpegDuration 与 pickKeyframeTimestamps 正确选取 2–3 关键帧时间点', () => {
    assert.equal(parseFfmpegDuration('  Duration: 00:00:10.50, start: 0.000000'), 10.5)
    assert.equal(parseFfmpegDuration('no duration header'), 0)
    assert.deepEqual(pickKeyframeTimestamps(10, 3), [1.5, 5, 8.5])
    assert.deepEqual(pickKeyframeTimestamps(2, 3), [0.44, 1.44])
    assert.deepEqual(pickKeyframeTimestamps(0.8, 3), [0.2])
  })

  it('extractVideoKeyframesFromUrl 抽取 3 帧关键帧并在 finally 清理临时目录', async () => {
    let seenWorkDir = ''
    const fakeJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9])
    const res = await extractVideoKeyframesFromUrl('https://cdn.example.com/demo.mp4', {
      ffmpeg: '/usr/local/bin/ffmpeg',
      fetchFn: async () => new Response(Buffer.from('fake-mp4-bytes'), { status: 200 }),
      runBin: async (_bin, args) => {
        if (args.includes('-i') && !args.includes('-frames:v')) {
          return { code: 1, stdout: Buffer.alloc(0), stderr: 'Duration: 00:00:12.00, bitrate: 500 kb/s' }
        }
        const outPath = args[args.length - 1]
        seenWorkDir = dirname(outPath)
        writeFileSync(outPath, fakeJpg)
        return { code: 0, stdout: Buffer.alloc(0), stderr: '' }
      },
    })
    assert.equal(res.ok, true)
    assert.equal(res.frames.length, 3)
    assert.equal(res.frames[0].mediaType, 'image/jpeg')
    assert.equal(res.frames[0].data, fakeJpg.toString('base64'))
    assert.ok(seenWorkDir)
    assert.equal(existsSync(seenWorkDir), false, '临时目录必须在 finally 中彻底删除')
  })

  it('无 FFmpeg / SSRF 内网地址 / 视频超体积 / 超时均优雅降级且不抛异常', async () => {
    let fetchCalled = false
    const noFf = await extractVideoKeyframesFromUrl('https://cdn.example.com/a.mp4', {
      findFfmpegFn: () => '',
      fetchFn: async () => { fetchCalled = true; return new Response('x') },
    })
    assert.equal(noFf.ok, false)
    assert.equal(noFf.reason, 'no-ffmpeg')
    assert.equal(fetchCalled, false, '无 FFmpeg 时不应下载视频')

    // 真实 fetchGuarded 拦截私网/回环 URL 与非 http(s) 协议
    const ssrf1 = await extractVideoKeyframesFromUrl('http://127.0.0.1/secret.mp4', { ffmpeg: '/usr/bin/ffmpeg' })
    assert.equal(ssrf1.ok, false)
    assert.equal(ssrf1.reason, 'ssrf-blocked')

    const ssrf2 = await extractVideoKeyframesFromUrl('http://192.168.1.5/lan.mp4', { ffmpeg: '/usr/bin/ffmpeg' })
    assert.equal(ssrf2.ok, false)
    assert.equal(ssrf2.reason, 'ssrf-blocked')

    const badProto = await extractVideoKeyframesFromUrl('file:///etc/passwd', { ffmpeg: '/usr/bin/ffmpeg' })
    assert.equal(badProto.ok, false)
    assert.equal(badProto.reason, 'invalid-url')

    // 体积超限
    const tooBig = await extractVideoKeyframesFromUrl('https://cdn.example.com/huge.mp4', {
      ffmpeg: '/usr/bin/ffmpeg',
      maxBytes: 2048,
      fetchFn: async () => new Response(Buffer.alloc(4096, 1), { status: 200 }),
    })
    assert.equal(tooBig.ok, false)
    assert.equal(tooBig.reason, 'too-large')

    // FFmpeg 超时
    const timedOut = await extractVideoKeyframesFromUrl('https://cdn.example.com/slow.mp4', {
      ffmpeg: '/usr/bin/ffmpeg',
      fetchFn: async () => new Response(Buffer.from('mp4'), { status: 200 }),
      runBin: async () => ({ code: -1, stdout: Buffer.alloc(0), stderr: '', timedOut: true }),
    })
    assert.equal(timedOut.ok, false)
    assert.equal(timedOut.reason, 'timeout')
  })

  it('onMessage 将抽出的视频关键帧附带给当轮模型并标注短视频抽帧说明', async () => {
    /** @type {Array<{ content: Array<Record<string, unknown>> }>} */
    const enqueued = []
    /** @type {Array<Record<string, unknown>>} */
    const recordedVisual = []
    const handler = createOnMessageHandler({
      LEGACY_PLATFORM: 'qq',
      addGroupImages: async () => {},
      animatedNote: () => '',
      bump: () => {},
      canSeeFor: async () => true,
      channelOf: () => ({ forward: async () => ({ lines: [], images: [], stickers: [] }) }),
      checkAllowed: () => ({ allowed: true }),
      decideGroupReply: () => ({ reply: true, mode: 'must' }),
      enqueue: (_chat, content) => { enqueued.push({ content }) },
      forwardBody: () => '',
      getConfig: () => ({ enabled: true, botQQ: '999', voice: {}, chat: {} }),
      groupBuf: new Map(),
      groupEngaged: new Map(),
      groupEngagedRun: new Map(),
      groupInterjects: new Map(),
      groupKey: (id) => id,
      groupMusts: new Map(),
      groupSaid: new Map(),
      imagesOf: async () => [],
      indentBody: (t) => t,
      inlineLabel: (n) => n,
      isOwner: () => false,
      log: silentLog,
      logChat: () => {},
      maybeReact: () => {},
      mood: () => ({ chatty: 1 }),
      normChat: (id) => id,
      ownerAuthorizationRevision: () => '1',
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
      senderLabel: () => '好友',
      sentIds: new Set(),
      sleep: async () => {},
      stickerStash: { remember: () => 0 },
      stickers: { collect: async () => ({ ok: false }) },
      titleFilter: { shouldIgnore: async () => false },
      lastPrivateAt: new Map(),
      topicRelevance: () => 0,
      transcribe: async () => '',
      videoFramesOf: async () => ({
        frames: [
          { data: 'ZmFrZTE=', mediaType: 'image/jpeg', timestampSec: 1.5 },
          { data: 'ZmFrZTI=', mediaType: 'image/jpeg', timestampSec: 4.5 },
        ],
      }),
      recordVisualTurn: (arg) => { recordedVisual.push(arg) },
      wantsVoice: () => false,
      getMind: () => null,
      getSelfId: () => '999',
      setSelfId: () => {},
      setLastChat: () => {},
      setLastOwner: () => {},
      isDisposed: () => false,
    })

    await handler({
      chatId: 'private:1001',
      kind: 'private',
      userId: '1001',
      nickname: '小明',
      messageId: 'm-vid-1',
      text: '[视频]',
      images: [],
      stickers: [],
      records: [],
      videos: [{ url: 'https://cdn.example.com/dog.mp4', file: 'dog.mp4', name: 'dog.mp4' }],
      files: [],
    })

    assert.equal(enqueued.length, 1)
    const imgBlocks = enqueued[0].content.filter((c) => c.type === 'image')
    const txtBlocks = enqueued[0].content.filter((c) => c.type === 'text')
    assert.equal(imgBlocks.length, 2)
    assert.equal(imgBlocks[0].name, 'qq-video-m-vid-1-1')
    assert.ok(txtBlocks.some((b) => String(b.text).includes('短视频抽帧画面')))
    assert.equal(recordedVisual.length, 1)
    assert.equal(recordedVisual[0].mediaKind, 'video')
  })

  it('群聊先发独立 [视频] 再 @bot 追问时，groupPrompt 自动补抽关键帧且不污染 groupBuf 原文', async () => {
    const groupBuf = new Map()
    const videoEntry = {
      t: Date.now() - 5000,
      uid: '1001',
      nick: '小明',
      text: '[视频]',
      observedText: '[视频]',
      at: false,
      mid: 'm-gvid-1',
      direct: false,
      images: [],
      stickers: [],
      videos: [{ url: 'https://cdn.example.com/cat.mp4', file: 'cat.mp4', name: 'cat.mp4' }],
    }
    const askEntry = {
      t: Date.now(),
      uid: '1001',
      nick: '小明',
      text: '@你 看看上面那个视频',
      observedText: '@你 看看上面那个视频',
      at: true,
      mid: 'm-gvid-2',
      direct: true,
      images: [],
      stickers: [],
    }
    groupBuf.set('group:888', [videoEntry, askEntry])

    /** @type {Array<Record<string, unknown>>} */
    const recorded = []
    const { groupPrompt } = createGroupContext({
      IMAGE_SOURCE_PREFIX: '【图片来源】',
      MAX_MESSAGE_IMAGES: 8,
      animatedNote: () => '',
      canSeeFor: async () => true,
      engagedHint: () => '',
      groupBuf,
      groupEngagedRun: new Map(),
      groupKey: (id) => id,
      groupName: async () => '测试群',
      groupRefs: new Map(),
      imagesOf: async () => [],
      videoFramesOf: async () => ({
        frames: [
          { data: 'ZnJhbWUx', mediaType: 'image/jpeg', timestampSec: 1 },
          { data: 'ZnJhbWUy', mediaType: 'image/jpeg', timestampSec: 4 },
        ],
      }),
      recordVisualTurn: (arg) => recorded.push(arg),
      indentBody: (t) => String(t),
      inlineLabel: (n) => String(n),
      log: silentLog,
      pickAutoReply: () => null,
      quoteImages: async () => [],
      quoteInline: () => '',
      quoteWho: () => '',
      quotedInfo: async () => null,
      sameNameNote: () => '',
      senderLabel: () => '群友',
      pending: new Map(),
    })

    const gp = await groupPrompt({ chatId: 'group:888', kind: 'group', groupId: '888' }, 'must', [])
    const imgBlocks = gp.images.filter((b) => b.type === 'image')
    const capBlocks = gp.images.filter((b) => b.type === 'text')
    assert.equal(imgBlocks.length, 2)
    assert.ok(capBlocks.some((b) => String(b.text).includes('短视频抽帧画面')))
    assert.equal(videoEntry.text, '[视频]', '不应永久污染 groupBuf 原文')
    assert.equal(recorded.length, 1)
    assert.equal(recorded[0].mediaKind, 'video')
  })
})
