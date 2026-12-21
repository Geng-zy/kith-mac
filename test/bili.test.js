import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { encodeQrSvgDataUrl } from '../src/core/qr-svg.js'

import { createQrSessionManager } from '../src/core/qr.js'
import { createFeatureApi, scopeCoreForFeature } from '../src/host/builtin-feature-api.js'
import { DEFAULTS } from '../src/core/config-defaults.js'
import { normalize } from '../src/core/config-normalize.js'
import { moduleOfTool } from '../src/core/usage-pricing.js'
import { redact } from '../src/core/redact.js'

import { createBiliAuth, parseSetCookieHeaders } from '../src/modules/bili/auth.js'
import {
  assertAllowedBiliUrl,
  createBiliClient,
  formatDurationSec,
  getMixinKey,
  isAllowedBiliHost,
  parseBiliTarget,
  parseDanmakuXml,
  signWbiParams,
} from '../src/modules/bili/client.js'
import { SAFE_SHOT_FILE_RE, createBiliGallery } from '../src/modules/bili/gallery.js'
import { createBiliShareCoordinator, formatShareSummary } from '../src/modules/bili/share.js'
import biliModule from '../src/modules/bili/index.js'

const noopLog = { info() {}, warn() {}, debug() {}, error() {}, child() { return this } }
const noopCheckPublicUrl = async () => {}

/**
 * Helper to create an isolated temporary directory cleaned up after callback.
 * @template T
 * @param {(dir: string) => Promise<T> | T} fn
 */
async function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'kith-bili-test-'))
  try {
    return await fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('parseSetCookieHeaders 正确解析多个 Set-Cookie 键值', () => {
  const headers = new Headers()
  headers.append('set-cookie', 'SESSDATA=secret_sess_123; Path=/; HttpOnly')
  headers.append('set-cookie', 'bili_jct=csrf_token_abc; Path=/; SameSite=Lax')
  headers.append('set-cookie', 'DedeUserID=123456; Domain=.bilibili.com')
  const jar = parseSetCookieHeaders(headers)
  assert.equal(jar.SESSDATA, 'secret_sess_123')
  assert.equal(jar.bili_jct, 'csrf_token_abc')
  assert.equal(jar.DedeUserID, '123456')
})

test('bili/auth 扫码状态流转、core.qr 凭据脱敏、0o600 落盘与自动暂停恢复', async () => {
  await withTempDir(async (dir) => {
    const authFile = join(dir, 'nested', 'bili-auth.json')
    let clock = 1_700_000_000_000
    /** @type {string[]} */
    const pausedNotices = []
    let pollStep = 0

    const mockFetch = async (url) => {
      const u = String(url)
      if (u.includes('/x/frontend/finger/spi')) {
        return new Response(JSON.stringify({ code: 0, data: { b_3: 'buvid3-xyz', b_4: 'buvid4-uvw' } }), { status: 200 })
      }
      if (u.includes('/qrcode/generate')) {
        return new Response(
          JSON.stringify({ code: 0, data: { url: 'https://passport.bilibili.com/h5-app/passport/login/scan?key=k1', qrcode_key: 'qrkey-1' } }),
          { status: 200 },
        )
      }
      if (u.includes('/qrcode/poll')) {
        pollStep += 1
        if (pollStep === 1) return new Response(JSON.stringify({ code: 0, data: { code: 86101, message: '未扫码' } }), { status: 200 })
        if (pollStep === 2) return new Response(JSON.stringify({ code: 0, data: { code: 86090, message: '已扫码未确认' } }), { status: 200 })
        if (pollStep === 3) {
          const headers = new Headers()
          headers.append('set-cookie', 'SESSDATA=bili_sess_topsecret_999; Path=/; HttpOnly')
          headers.append('set-cookie', 'bili_jct=bili_jct_secret_888; Path=/')
          headers.append('set-cookie', 'DedeUserID=987654; Path=/')
          return new Response(JSON.stringify({ code: 0, data: { code: 0, refresh_token: 'ref_secret_777', url: 'https://www.bilibili.com' } }), { status: 200, headers })
        }
        return new Response(JSON.stringify({ code: 0, data: { code: 86038, message: '已失效' } }), { status: 200 })
      }
      if (u.includes('/x/web-interface/nav')) {
        return new Response(JSON.stringify({ code: 0, data: { isLogin: true, mid: 987654, uname: '测试UP主' } }), { status: 200 })
      }
      return new Response('{}', { status: 404 })
    }

    const qrRoot = createQrSessionManager({ now: () => clock })
    const core = scopeCoreForFeature({ hub: {}, qr: qrRoot, getConfig: () => ({}) }, 'bili')
    const auth = createBiliAuth({
      authFile,
      fetchImpl: /** @type {typeof globalThis.fetch} */ (mockFetch),
      checkPublicUrl: noopCheckPublicUrl,
      now: () => clock,
      onPaused: (reason) => { pausedNotices.push(reason) },
      log: noopLog,
    })

    const session = await auth.startQrLogin({ qrManager: core.qr })
    assert.equal(session.provider, 'bili')
    assert.equal(session.status, 'pending')
    assert.match(String(session.qrDataUrl || ''), /^data:image\/svg\+xml;base64,/)
    const svgXml = Buffer.from(String(session.qrDataUrl).split(',')[1], 'base64').toString('utf8')
    assert.match(svgXml, /<svg[^>]+shape-rendering="crispEdges"/)

    const s1 = await core.qr.poll(session.id)
    assert.equal(s1.status, 'pending')
    const s2 = await core.qr.poll(session.id)
    assert.equal(s2.status, 'scanned')
    const s3 = await core.qr.poll(session.id)
    assert.equal(s3.status, 'confirmed')
    assert.equal(s3.hasCredential, true)
    assert.equal('credential' in s3, false, 'QR 快照绝不能泄露明文凭据')
    assert.equal(JSON.stringify(s3).includes('bili_sess_topsecret_999'), false)

    assert.equal(auth.isLoggedIn(), true)
    assert.equal(auth.publicStatus().uname, '测试UP主')
    assert.equal(auth.publicStatus().mid, '987654')
    assert.equal(auth.getCsrfToken(), 'bili_jct_secret_888')
    assert.match(auth.cookieHeader(), /SESSDATA=bili_sess_topsecret_999/)
    assert.match(auth.cookieHeader(), /buvid3=buvid3-xyz/)
    assert.equal(redact('token=bili_sess_topsecret_999').includes('bili_sess_topsecret_999'), false)

    const mode = statSync(authFile).mode & 0o777
    assert.equal(mode, 0o600, 'bili-auth.json 必须以 0o600 权限落盘')

    // -101 / -412 自动暂停与 30 分钟通知节流（暂停期间不带失效 SESSDATA）
    assert.equal(auth.handleApiCode(-101, '账号未登录'), true)
    assert.equal(auth.isPaused(), true)
    assert.equal(auth.cookieHeader().includes('SESSDATA='), false)
    assert.equal(pausedNotices.length, 1)
    assert.match(pausedNotices[0], /-101/)

    clock += 60_000
    assert.equal(auth.handleApiCode(-412, '风控'), true)
    assert.equal(pausedNotices.length, 1, '30 分钟内重复触发不应刷屏通知')

    auth.resume()
    assert.equal(auth.isPaused(), false)
    assert.match(auth.cookieHeader(), /SESSDATA=bili_sess_topsecret_999/)

    // 过期状态测试
    const expSession = await auth.startQrLogin({ qrManager: core.qr })
    const sExp = await core.qr.poll(expSession.id)
    assert.equal(sExp.status, 'expired')

    // 退出登录清理凭据文件但保留非敏感 buvid 标识（如有）
    const out = auth.logout()
    assert.equal(out.loggedIn, false)
    assert.equal(existsSync(authFile), false)
    qrRoot.dispose()
  })
})

test('bili/client 域名白名单、SSRF 拦截、短链安全跳转、WBI 签名、弹幕解析与接口解析', async () => {
  assert.equal(isAllowedBiliHost('www.bilibili.com'), true)
  assert.equal(isAllowedBiliHost('api.bilibili.com'), true)
  assert.equal(isAllowedBiliHost('b23.tv'), true)
  assert.equal(isAllowedBiliHost('i0.hdslb.com'), true)
  assert.equal(isAllowedBiliHost('evil-bilibili.com'), false)
  assert.equal(isAllowedBiliHost('127.0.0.1'), false)

  assert.throws(() => assertAllowedBiliUrl('http://user:pass@www.bilibili.com/video/BV1xx411c7mD'), /认证信息/)
  assert.throws(() => assertAllowedBiliUrl('https://169.254.169.254/latest/meta-data'), /白名单域名/)
  assert.throws(() => assertAllowedBiliUrl('file:///etc/passwd'), /HTTP/)
  assert.equal(assertAllowedBiliUrl('//i0.hdslb.com/bfs/archive/a.jpg'), 'https://i0.hdslb.com/bfs/archive/a.jpg')

  assert.deepEqual(parseBiliTarget('看看 BV1xx411c7mD'), { bvid: 'BV1xx411c7mD', page: 1 })
  assert.deepEqual(parseBiliTarget('https://www.bilibili.com/video/av170001?p=3'), { aid: '170001', page: 3 })
  assert.deepEqual(parseBiliTarget('https://b23.tv/abcXYZ'), { shortUrl: 'https://b23.tv/abcXYZ', page: 1 })
  assert.throws(() => parseBiliTarget('https://example.com/BV1xx411c7mD'), /白名单域名/)

  const mixin = getMixinKey(
    'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
    'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
  )
  assert.equal(mixin.length, 32)
  const signed = signWbiParams({ keyword: "hello!'()*", page: 1 }, mixin, 1_700_000_000)
  assert.match(signed, /^keyword=hello&page=1&wts=1700000000&w_rid=[0-9a-f]{32}$/)

  assert.deepEqual(parseDanmakuXml('<i ><d p="1"> &lt;高能&gt; &amp; 名场面 </d><d p="2">重复</d><d p="3">重复</d></i>', 5), [
    '<高能> & 名场面',
    '重复',
  ])
  assert.equal(formatDurationSec(3665), '1:01:05')
  assert.equal(formatDurationSec(65), '1:05')

  await withTempDir(async (dir) => {
    const auth = createBiliAuth({
      authFile: join(dir, 'auth.json'),
      checkPublicUrl: noopCheckPublicUrl,
      fetchImpl: async () => new Response(JSON.stringify({ code: 0, data: { b_3: 'b3' } }), { status: 200 }),
    })

    // 测试外部跳转劫持阻断
    const clientSsrf = createBiliClient({
      auth,
      checkPublicUrl: noopCheckPublicUrl,
      fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'https://evil.attacker.com/ssrf' } }),
    })
    await assert.rejects(() => clientSsrf.resolveVideoId('https://b23.tv/abc'), /白名单域名/)

    // 测试短链重定向后仍无 BV/AV 时明确报错
    const clientNoId = createBiliClient({
      auth,
      checkPublicUrl: noopCheckPublicUrl,
      fetchImpl: async () => new Response(null, { status: 302, headers: { location: 'https://www.bilibili.com/anime/' } }),
    })
    await assert.rejects(() => clientNoId.resolveVideoId('https://b23.tv/noid'), /未识别到有效|视频编号/)

    // 测试 downloadCover 拒绝非图片 MIME
    const clientBadCover = createBiliClient({
      auth,
      checkPublicUrl: noopCheckPublicUrl,
      fetchImpl: async () => new Response('<html>bad</html>', { status: 200, headers: { 'content-type': 'text/html' } }),
    })
    await assert.rejects(() => clientBadCover.downloadCover('https://i0.hdslb.com/bfs/bad.jpg'), /封面响应类型非法/)

    // 测试 checkPublicUrl 拦截私有网段
    const clientPrivate = createBiliClient({
      auth,
      checkPublicUrl: async () => { throw new Error('拒绝访问内网地址') },
      fetchImpl: async () => new Response('{}', { status: 200 }),
    })
    await assert.rejects(() => clientPrivate.getVideoView({ bvid: 'BV1xx411c7mD' }), /拒绝访问内网地址/)

    // 测试完整视频信息/字幕/弹幕/热评/搜索/动态流
    const coverBytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
    const loggedInAuth = createBiliAuth({
      authFile: join(dir, 'auth-ok.json'),
      checkPublicUrl: noopCheckPublicUrl,
      fetchImpl: async (url) => {
        const u = String(url)
        if (u.includes('/finger/spi')) return new Response(JSON.stringify({ code: 0, data: { b_3: 'b3' } }), { status: 200 })
        if (u.includes('/web-interface/nav')) {
          return new Response(JSON.stringify({
            code: 0,
            data: {
              isLogin: true,
              mid: 1001,
              uname: 'UP',
              wbi_img: {
                img_url: 'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
                sub_url: 'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png',
              },
            },
          }), { status: 200 })
        }
        return new Response('{}', { status: 404 })
      },
    })
    // 预设有效登录态（模拟已扫码）
    writeFileSync(join(dir, 'auth-ok.json'), JSON.stringify({ SESSDATA: 'ok_sess', buvid3: 'b3', mid: '1001', uname: 'UP' }))

    const mockApiFetch = async (url) => {
      const u = String(url)
      if (u.startsWith('https://b23.tv/go')) {
        return new Response(null, { status: 302, headers: { location: 'https://www.bilibili.com/video/BV1xx411c7mD?p=2' } })
      }
      if (u.includes('/x/web-interface/view')) {
        return new Response(JSON.stringify({
          code: 0,
          data: {
            bvid: 'BV1xx411c7mD',
            aid: 170001,
            cid: 88001,
            title: '测试视频标题',
            desc: '测试简介',
            tname: '知识',
            duration: 120,
            pic: 'http://i0.hdslb.com/bfs/archive/cover.jpg',
            owner: { mid: 42, name: '测试君' },
            stat: { view: 12345, danmaku: 56, like: 789 },
            pages: [{ cid: 88001, part: 'P1', duration: 60 }, { cid: 88002, part: 'P2', duration: 95 }],
          },
        }), { status: 200 })
      }
      if (u.includes('/x/player/wbi/v2') || u.includes('/x/player/v2')) {
        return new Response(JSON.stringify({ code: 0, data: { subtitle: { subtitles: [{ subtitle_url: '//aisubtitle.hdslb.com/sub.json' }] } } }), { status: 200 })
      }
      if (u.includes('aisubtitle.hdslb.com/sub.json')) {
        return new Response(JSON.stringify({ body: [{ content: '第一句字幕' }, { content: '第二句字幕' }] }), { status: 200 })
      }
      if (u.includes('/x/v1/dm/list.so')) {
        return new Response('<i><d p="1">前方高能</d><d p="2">太强了</d></i>', { status: 200 })
      }
      if (u.includes('/x/v2/reply')) {
        return new Response(JSON.stringify({ code: 0, data: { replies: [{ member: { uname: '观众A' }, content: { message: '确实厉害' }, like: 99 }] } }), { status: 200 })
      }
      if (u.includes('/search/type')) {
        return new Response(JSON.stringify({ code: 0, data: { result: [{ bvid: 'BV1xx411c7mD', aid: 170001, title: '<em class="keyword">Node</em> 教程', author: 'UP主', duration: '03:20', play: 5000 }] } }), { status: 200 })
      }
      if (u.includes('/web-dynamic/v1/feed/all')) {
        return new Response(JSON.stringify({
          code: 0,
          data: {
            offset: 'next-1',
            items: [{
              id_str: 'dyn-1',
              modules: {
                module_author: { name: 'UP主X', pub_action: '投稿了视频' },
                module_dynamic: { major: { archive: { title: '动态新作', bvid: 'BV1aa411c7mD' } } },
              },
            }],
          },
        }), { status: 200 })
      }
      if (u.includes('i0.hdslb.com/bfs/archive/cover.jpg')) {
        return new Response(coverBytes, { status: 200, headers: { 'content-type': 'image/jpeg' } })
      }
      return new Response('{}', { status: 404 })
    }

    const client = createBiliClient({ auth: loggedInAuth, checkPublicUrl: noopCheckPublicUrl, fetchImpl: /** @type {typeof globalThis.fetch} */ (mockApiFetch) })
    const resolved = await client.resolveVideoId('https://b23.tv/go')
    assert.deepEqual(resolved, { bvid: 'BV1xx411c7mD', page: 2 })

    const view = await client.getVideoView(resolved)
    assert.equal(view.cid, '88002')
    assert.equal(view.durationSec, 95)

    const subs = await client.getPlayerSubtitles({ bvid: view.bvid, aid: view.aid, cid: view.cid })
    assert.equal(subs, '第一句字幕\n第二句字幕')

    const dm = await client.getDanmakuSample({ cid: view.cid })
    assert.deepEqual(dm, ['前方高能', '太强了'])

    const hot = await client.getHotComments({ aid: view.aid })
    assert.equal(hot[0].uname, '观众A')

    const search = await client.searchVideos({ keyword: 'Node' })
    assert.equal(search[0].title, 'Node 教程')

    const dyn = await client.getDynamicFeed()
    assert.equal(dyn.items[0].bvid, 'BV1aa411c7mD')

    const dl = await client.downloadCover(view.pic)
    assert.equal(dl.ext, 'jpg')
    assert.equal(dl.buf.length, coverBytes.length)
  })
})

test('bili/gallery 防目录穿越、5MB 上限、分页、TTL 过期裁剪与删除清空', async () => {
  await withTempDir(async (dir) => {
    let clock = 1_700_000_000_000
    const gallery = createBiliGallery({
      dir: join(dir, 'shots'),
      getMaxEntries: () => 8,
      maxAgeMs: 60_000,
      now: () => clock,
    })

    assert.equal(SAFE_SHOT_FILE_RE.test('../evil.jpg'), false)
    assert.equal(SAFE_SHOT_FILE_RE.test('bili-abc1-m0-123456.jpg'), true)
    assert.throws(() => gallery.saveShot({ buf: Buffer.alloc(0) }), /为空/)
    assert.throws(() => gallery.saveShot({ buf: Buffer.alloc(5 * 1024 * 1024 + 1) }), /5 MB/)

    const saved = []
    for (let i = 0; i < 10; i++) {
      clock += 100
      saved.push(gallery.saveShot({ bvid: `BV1${i}`, title: `视频 ${i}`, buf: Buffer.from(`img-${i}`), ext: 'png' }))
    }
    const page1 = gallery.listShots({ page: 1, pageSize: 5 })
    assert.equal(page1.total, 8, '超过 maxEntries=8 应裁剪最旧条目')
    assert.equal(page1.totalPages, 2)
    assert.equal(page1.items.length, 5)
    assert.equal(page1.items[0].file, saved[9].file)

    assert.equal(gallery.readShot('../bili-auth.json'), null)
    assert.equal(gallery.readShot('sub/bili-abc123.jpg'), null)
    assert.equal(gallery.deleteShot('..\\evil.png'), false)
    assert.equal(gallery.deleteShot(`../${saved[9].file}`), false, '带 ../ 前缀不能删掉真实条目')
    assert.equal(gallery.deleteShot(`sub/${saved[9].file}`), false, '带 sub/ 前缀不能删掉真实条目')

    // 符号链接防越权读取
    const secretOutside = join(dir, 'secret.txt')
    writeFileSync(secretOutside, 'top-secret')
    const linkName = 'bili-symlink-0001.jpg'
    symlinkSync(secretOutside, join(dir, 'shots', linkName))
    assert.equal(gallery.readShot(linkName), null, '绝不允许读取软链接目标文件')

    const hit = gallery.readShot(` ${saved[9].file} `)
    assert.equal(hit?.mime, 'image/png')
    assert.equal(hit?.buf.toString(), 'img-9')

    assert.equal(gallery.deleteShot(saved[9].file), true)
    assert.equal(gallery.readShot(saved[9].file), null)

    // 推进时钟触发 TTL 清理
    clock += 120_000
    assert.equal(gallery.listShots().total, 0)

    gallery.saveShot({ bvid: 'BV1new', title: '新图', buf: Buffer.from('abc'), ext: 'webp' })
    assert.deepEqual(gallery.clearAll(), { cleared: 1 })
    assert.equal(gallery.stats().count, 0)
  })
})

test('bili/share 群聊单队列/冷却节流、批次排序与文案格式化', async () => {
  let clock = 1_700_000_000_000
  const coord = createBiliShareCoordinator({ getQueueLimit: () => 1, getThrottleSec: () => 60, now: () => clock })

  /** @type {() => void} */
  let releaseFirst = () => {}
  const firstDone = new Promise((r) => { releaseFirst = r })

  const p1 = coord.runScoped({ chatId: 'qq:group:100', kind: 'group' }, async ({ batchId, isLatestBatch }) => {
    assert.equal(batchId, 1)
    assert.equal(isLatestBatch(), true)
    await firstDone
    return 'ok-1'
  })

  // 并发第二个群分享被 queueLimit=1 拦截
  const p2 = await coord.runScoped({ chatId: 'qq:group:100', kind: 'group' }, async () => 'should-not-run')
  assert.equal(p2.ok, false)
  assert.match(p2.reason, /队列上限 1/)

  // 私聊不走群限制
  const pPriv = await coord.runScoped({ chatId: 'qq:private:200', kind: 'private' }, async ({ batchId }) => `priv-${batchId}`)
  assert.deepEqual(pPriv, { ok: true, result: 'priv-0' })

  releaseFirst()
  assert.deepEqual(await p1, { ok: true, result: 'ok-1' })

  // 冷却窗口内再次群分享被拦截
  clock += 10_000
  const pCool = await coord.runScoped({ chatId: 'qq:group:100', kind: 'group' }, async () => 'cooled')
  assert.equal(pCool.ok, false)
  assert.match(pCool.reason, /冷却中/)

  // 超过 60s 冷却后可继续分享
  clock += 51_000
  const p3 = await coord.runScoped({ chatId: 'qq:group:100', kind: 'group' }, async ({ batchId }) => `ok-${batchId}`)
  assert.deepEqual(p3, { ok: true, result: 'ok-2' })

  const fmtPrivate = formatShareSummary({
    view: { bvid: 'BV1xx411c7mD', page: 2, title: '标题', owner: { name: 'UP' }, durationSec: 125, stat: { view: 100, danmaku: 10, like: 20 } },
    visualSummary: '画面重点展示代码演示',
    subtitlesExcerpt: '欢迎收看',
    danmaku: ['1', '2', '3', '4', '5'],
    comments: [{ uname: '热心观众', message: '写得真好', like: 88 }],
    privateChat: true,
  })
  assert.equal(fmtPrivate.link, 'https://www.bilibili.com/video/BV1xx411c7mD?p=2')
  assert.match(fmtPrivate.text, /画面理解：画面重点展示代码演示/)
  assert.match(fmtPrivate.text, /热评（热心观众）/)
})

test('bili 模块宿主集成：配置标准化、POST 守卫、video-understand 复用、ownerOnly 权限与面板路由', async () => {
  assert.equal(DEFAULTS.bili.enabled, false)
  assert.equal(DEFAULTS.bili.groupQueueLimit, 1)
  assert.equal(DEFAULTS.bili.shareThrottleSec, 60)

  const normalized = normalize({ bili: { enabled: true, shareThrottleSec: 9999, galleryMaxEntries: 1, groupQueueLimit: 99 } })
  const biliNorm = /** @type {{ enabled: boolean, shareThrottleSec: number, galleryMaxEntries: number, groupQueueLimit: number }} */ (normalized.bili)
  assert.equal(biliNorm.enabled, true)
  assert.equal(biliNorm.shareThrottleSec, 3600)
  assert.equal(biliNorm.galleryMaxEntries, 8)
  assert.equal(biliNorm.groupQueueLimit, 10)
  assert.equal(moduleOfTool('bili_inspect_video'), 'Bilibili')

  const webRoutesSrc = readFileSync(new URL('../src/host/web-routes.js', import.meta.url), 'utf8')
  for (const r of ['/bili/qr/start', '/bili/qr/poll', '/bili/qr/cancel', '/bili/qr/logout', '/bili/shots/delete', '/bili/resume']) {
    assert.equal(webRoutesSrc.includes(`'${r}'`), true, `MODULE_POST_ONLY 必须包含 ${r}`)
  }

  await withTempDir(async (dir) => {
    const prevDataDir = process.env.KITH_DATA_DIR
    const prevFetch = globalThis.fetch
    process.env.KITH_DATA_DIR = dir
    try {
      const qrRoot = createQrSessionManager()
      let cfg = { freedom: true, bili: { enabled: true, allowGroups: true, ownerOnly: false, shareThrottleSec: 0, visualUnderstand: true } }
      let understandCalls = 0

      const state = { live: new Map(), routes: new Map(), listeners: new Map(), errors: new Map() }
      const vuRec = {
        id: 'video-understand',
        def: { id: 'video-understand', name: 'video-understand', setup: () => {} },
        stopped: false,
        offs: [],
        tools: [],
        contexts: [],
        rules: [],
        errors: [],
        startedAt: Date.now(),
        exports: {
          understand: async (p) => {
            understandCalls += 1
            return { ok: true, summary: `已理解片段:${p}` }
          },
        },
      }
      const biliRec = {
        id: 'bili',
        def: biliModule,
        stopped: false,
        offs: [],
        tools: [],
        contexts: [],
        rules: [],
        errors: [],
        startedAt: Date.now(),
        exports: null,
      }
      state.live.set('video-understand', vuRec)
      state.live.set('bili', biliRec)

      const sentSegs = []
      const { makeApi } = createFeatureApi({
        state,
        isDisposed: () => false,
        logger: noopLog,
        getConfig: () => cfg,
        setConfig: () => {},
        core: {
          channels: {
            features: () => ({ platform: 'qq', chatId: 'qq:private:1', caps: { images: true } }),
            can: () => true,
            require: () => {},
          },
          http: {
            query: (req) => Object.fromEntries(new URL(String(req?.url || '/'), 'http://127.0.0.1').searchParams.entries()),
            body: async (req) => {
              let s = ''
              for await (const chunk of req) s += chunk.toString()
              return s ? JSON.parse(s) : {}
            },
          },
          hub: {
            turnSendersAllOwner: (sid) => sid === 'owner-session',
            deliver: async () => {},
            sendText: async () => {},
            sendImage: async () => {},
            sendSegments: async (_id, segs) => { sentSegs.push(segs) },
            sendFile: async () => {},
            sendVoiceFile: async () => {},
            runSystemTurn: async () => {},
          },
          qr: qrRoot,
          ask: async () => '',
          onebot: { call: async () => null },
        },
        ctx: {},
        emit: () => {},
        cleanup: () => {},
      })

      const api = makeApi('bili', biliRec)
      const exported = biliModule.setup(api)
      assert.equal(exported.status().active, true)

      const clipsDir = api.dataDir('clips')
      assert.equal(clipsDir.startsWith(dir), true, 'test 数据目录必须严格隔离在临时目录内')
      mkdirSync(clipsDir, { recursive: true })
      const validClip = join(clipsDir, 'sample.mp4')
      writeFileSync(validClip, 'fake-mp4')
      const outsideClip = join(dir, 'outside-secret.mp4')
      writeFileSync(outsideClip, 'secret')

      const guestTools = new Map(biliRec.tools[0]({ chat: { chatId: 'qq:private:1', kind: 'private' }, sessionId: 'guest-session' }).map((t) => [t.name, t]))
      assert.equal(guestTools.has('bili_inspect_video'), true)
      assert.equal(guestTools.has('bili_search'), true)
      assert.equal(guestTools.has('bili_share'), true)
      assert.equal(guestTools.has('bili_dynamic'), true)

      // 1. bili_dynamic 非管理员拒绝
      const dynDenied = await guestTools.get('bili_dynamic').execute({})
      assert.equal(dynDenied.ok, false)
      assert.match(dynDenied.message, /管理员/)

      // 2. ownerOnly=true 即使 freedom=true 也严格拦截非管理员工具调用
      cfg = { ...cfg, bili: { ...cfg.bili, ownerOnly: true } }
      const searchDenied = await guestTools.get('bili_search').execute({ keyword: 'Node' })
      assert.equal(searchDenied.ok, false)
      assert.match(searchDenied.message, /管理员/)

      // 3. bili_share 异常安全返回 { ok: false, message }（不抛出未捕获拒绝）
      cfg = { ...cfg, bili: { ...cfg.bili, ownerOnly: false } }
      const shareBad = await guestTools.get('bili_share').execute({ target: 'https://evil.example.com/1' })
      assert.equal(shareBad.ok, false)
      assert.match(shareBad.message, /白名单域名/)

      // 4. 模拟 B 站接口测试 inspectVideo (validClip 触发 video-understand; outsideClip 绝不透传)
      const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00])
      globalThis.fetch = async (url) => {
        const u = String(url)
        if (u.includes('/finger/spi')) return new Response(JSON.stringify({ code: 0, data: { b_3: 'b3' } }), { status: 200 })
        if (u.includes('/web-interface/view')) {
          return new Response(JSON.stringify({
            code: 0,
            data: { bvid: 'BV1xx411c7mD', aid: 170001, cid: 88001, title: 'Demo', duration: 60, pic: 'https://i0.hdslb.com/bfs/a.jpg', owner: { mid: 1, name: 'UP' }, stat: { view: 1, danmaku: 1, like: 1 } },
          }), { status: 200 })
        }
        if (u.includes('i0.hdslb.com')) return new Response(jpgBuf, { status: 200, headers: { 'content-type': 'image/jpeg' } })
        return new Response(JSON.stringify({ code: 0, data: {} }), { status: 200 })
      }
      const resValidClip = await exported.inspectVideo({ target: 'BV1xx411c7mD', clipPath: validClip })
      assert.equal(understandCalls, 1)
      assert.match(resValidClip.visualSummary, /已理解片段/)
      const resOutsideClip = await exported.inspectVideo({ target: 'BV1xx411c7mD', clipPath: outsideClip })
      assert.equal(understandCalls, 1, 'clipsDir 之外路径不得交给 video-understand')
      assert.equal(resOutsideClip.visualSummary, '')

      // 5. 关闭模块后不应注册工具与规则
      cfg = { ...cfg, bili: { enabled: false } }
      assert.deepEqual(biliRec.tools[0]({ chat: { chatId: 'qq:private:1', kind: 'private' }, sessionId: 'owner-session' }), [])
      assert.deepEqual(biliRec.rules[0](), [])

      // 6. 恢复配置并验证 status (throttleSec=0 不回退为 60) / shots / shot / shots/delete / POST-only
      cfg = { ...cfg, bili: { enabled: true, visualUnderstand: true, shareThrottleSec: 0 } }
      const statusRes = await state.routes.get('/kith/api/bili/status')?.handler({ method: 'GET' })
      assert.equal(statusRes.ok, true)
      assert.equal(statusRes.videoUnderstandReady, true)
      assert.equal(statusRes.throttleSec, 0)

      const shotsRes = await state.routes.get('/kith/api/bili/shots')?.handler({ method: 'GET', url: '/bili/shots?page=1' })
      assert.equal(shotsRes.ok, true)
      assert.equal(shotsRes.total >= 1, true)
      const shotFile = shotsRes.items[0].file
      const shotBinary = await state.routes.get('/kith/api/bili/shot')?.handler({ method: 'GET', url: `/bili/shot?file=${encodeURIComponent(shotFile)}` })
      assert.equal(shotBinary.ok, true)
      const delPost = await state.routes.get('/kith/api/bili/shots/delete')?.handler({
        method: 'POST',
        [Symbol.asyncIterator]: async function* () { yield Buffer.from(JSON.stringify({ file: shotFile })) },
      })
      assert.equal(delPost.ok, true)

      const qrStartGet = await state.routes.get('/kith/api/bili/qr/start')?.handler({ method: 'GET' })
      assert.equal(qrStartGet.ok, false)
      assert.match(qrStartGet.message, /POST/)

      const resumePost = await state.routes.get('/kith/api/bili/resume')?.handler({ method: 'POST' })
      assert.equal(resumePost.ok, true)

      assert.equal(typeof encodeQrSvgDataUrl, 'function')
      qrRoot.dispose()
    } finally {
      globalThis.fetch = prevFetch
      if (prevDataDir === undefined) delete process.env.KITH_DATA_DIR
      else process.env.KITH_DATA_DIR = prevDataDir
    }
  })
})
