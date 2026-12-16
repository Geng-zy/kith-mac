import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { extractQzoneImageUrls, mapDetail, mapFeeds } from '../../src/channels/qq/qzone-parse.js'
import { createQzoneSocial } from '../../src/channels/qq/features/qzone-social/social.js'

const silentLog = { debug() {}, info() {}, warn() {}, error() {} }

describe('QQ 空间好友动态图文感知', () => {
  it('extractQzoneImageUrls 兼容 pic/pics 与 HTML img 标签、过滤表情装饰图并限最多 2 张', () => {
    const urls = extractQzoneImageUrls({
      pic: [
        { url3: 'https://photocdn.example.com/a.jpg' },
        { smallurl: '//photocdn.example.com/b.jpg?x=1&amp;y=2' },
        { url1: 'https://photocdn.example.com/c.jpg' },
      ],
      html: '<img src="https://qzonestyle.gtimg.cn/qzone/em/e100.gif"><img src="https://photocdn.example.com/d.jpg">',
    }, 2)
    assert.deepEqual(urls, [
      'https://photocdn.example.com/a.jpg',
      'https://photocdn.example.com/b.jpg?x=1&y=2',
    ])

    const fromHtml = extractQzoneImageUrls({
      html: '<IMG src="https://qzonestyle.gtimg.cn/qzone/em/e1.gif"><IMG src="https://qzonestyle.gtimg.cn/spacer.gif" data-src="//img.example.com/photo1.png"><img src="http://img.example.com/photo2.jpg">',
    }, 2)
    assert.deepEqual(fromHtml, [
      'https://img.example.com/photo1.png',
      'http://img.example.com/photo2.jpg',
    ])
    assert.deepEqual(extractQzoneImageUrls({ images: ['https://img.example.com/a.jpg'] }, 0), [])
    assert.deepEqual(extractQzoneImageUrls({ html: '<img src="https://qzonestyle.gtimg.cn/qzone/em/e100.gif">' }, 2), [])

    const detail = mapDetail({
      tid: 't1',
      content: '周末爬山',
      pic: [{ url2: 'https://img.example.com/mountain.jpg' }],
      commentlist: [],
    })
    assert.deepEqual(detail.images, ['https://img.example.com/mountain.jpg'])

    const feeds = mapFeeds({
      data: {
        data: [{
          uin: 22222,
          nickname: '小红',
          abstime: Math.floor(Date.now() / 1000) - 60,
          appid: 311,
          key: 'k1',
          html: '<p>喝奶茶</p><img src="https://img.example.com/tea.jpg">',
        }],
      },
    })
    assert.deepEqual(feeds.feeds[0].images, ['https://img.example.com/tea.jpg'])
  })

  it('browseFriends 看懂配图后把画面描述注入评论提示，并写入严格好友作用域的 qzone_image 记忆', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'kith-qzone-vis-'))
    const prevDir = process.env.KITH_DATA_DIR
    process.env.KITH_DATA_DIR = tmp
    try {
      const nowSec = Math.floor(Date.now() / 1000) - 120
      /** @type {string[]} */
      const prompts = []
      /** @type {Array<Record<string, unknown>>} */
      const visionCalls = []
      /** @type {Array<Record<string, unknown>>} */
      const commented = []

      const social = createQzoneSocial({
        getConfig: () => ({
          enabled: true,
          dryRun: false,
          debug: false,
          botQQ: '10001',
          ownerQQ: '99999',
          qzoneSocial: { enabled: true, replyOwn: false, commentFriends: true, like: false, friendChance: 1, ownerChance: 1, maxPerDay: 5 },
        }),
        onebot: {
          call: async (action, params) => {
            if (action === 'get_qzone_feeds') {
              return {
                feeds: [{
                  uin: 22222,
                  nickname: '小红',
                  time: nowSec,
                  appid: 311,
                  key: 'tid-photo-1',
                  html: '今天打卡新店 <img src="https://img.example.com/cake1.jpg"><img src="https://img.example.com/cake2.jpg"><img src="https://img.example.com/cake3.jpg">',
                }],
              }
            }
            if (action === 'get_qzone_msg_detail') {
              return { tid: 'tid-photo-1', content: '今天打卡新店', comments: [], is_private: false }
            }
            if (action === 'comment_qzone') {
              commented.push(params)
              return { ok: true }
            }
            return null
          },
        },
        fetchImageBytes: async (url) => ({ data: 'ZmFrZS1qcGc=', mediaType: 'image/jpeg', url }),
        hub: {
          selfId: '10001',
          understandImages: async (args) => {
            visionCalls.push(args)
            return { ok: true, summary: '一盘草莓奶油蛋糕和两杯拿铁咖啡', tags: ['草莓蛋糕', '拿铁'], saved: true }
          },
          runSystemTurn: async (_id, _label, prompt) => {
            prompts.push(prompt)
            return '这盘草莓蛋糕看起来超诱人！'
          },
        },
        log: silentLog,
      })

      const res = await social.run({ force: true, scope: 'friends' })
      assert.equal(res.ok, true)
      assert.equal(res.comments, 1)
      assert.equal(visionCalls.length, 1)
      assert.equal(visionCalls[0].images.length, 2, '单条动态最多取 2 张配图')
      assert.equal(visionCalls[0].chatId, 'private:22222')
      assert.equal(visionCalls[0].mediaKind, 'qzone_image')
      assert.equal(visionCalls[0].recordVisual, true)
      assert.match(prompts[0], /配图画面：一盘草莓奶油蛋糕和两杯拿铁咖啡/)
      assert.equal(commented.length, 1)
    } finally {
      if (prevDir === undefined) delete process.env.KITH_DATA_DIR
      else process.env.KITH_DATA_DIR = prevDir
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('SSRF 内网配图地址或无视觉模型时优雅回退为原「（配了图）」文案', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'kith-qzone-ssrf-'))
    const prevDir = process.env.KITH_DATA_DIR
    process.env.KITH_DATA_DIR = tmp
    try {
      const nowSec = Math.floor(Date.now() / 1000) - 60
      /** @type {string[]} */
      const prompts = []
      let visionCalled = false

      const social = createQzoneSocial({
        getConfig: () => ({
          enabled: true,
          dryRun: false,
          debug: false,
          botQQ: '10001',
          ownerQQ: '99999',
          qzoneSocial: { enabled: true, replyOwn: false, commentFriends: true, like: false, friendChance: 1, ownerChance: 1, maxPerDay: 5 },
        }),
        onebot: {
          call: async (action) => {
            if (action === 'get_qzone_feeds') {
              return {
                feeds: [{
                  uin: 33333,
                  nickname: '小蓝',
                  time: nowSec,
                  appid: 311,
                  key: 'tid-ssrf-1',
                  html: '看图 <img src="http://127.0.0.1/internal.png">',
                }],
              }
            }
            if (action === 'get_qzone_msg_detail') {
              return { tid: 'tid-ssrf-1', content: '看图', comments: [], is_private: false }
            }
            if (action === 'comment_qzone') return { ok: true }
            return null
          },
        },
        hub: {
          selfId: '10001',
          understandImages: async () => {
            visionCalled = true
            return { ok: true, summary: '不应被调用', tags: [] }
          },
          runSystemTurn: async (_id, _label, prompt) => {
            prompts.push(prompt)
            return '看起来不错呀'
          },
        },
        log: silentLog,
      })

      const res = await social.run({ force: true, scope: 'friends' })
      assert.equal(res.ok, true)
      assert.equal(visionCalled, false, '内网 SSRF 配图地址必须被 fetchGuarded 拦截')
      assert.match(prompts[0], /（配了图）/, '拦截或失败后应优雅回退为原（配了图）文案')
    } finally {
      if (prevDir === undefined) delete process.env.KITH_DATA_DIR
      else process.env.KITH_DATA_DIR = prevDir
      rmSync(tmp, { recursive: true, force: true })
    }
  })
})
