// Bilibili Web 公开/登录接口客户端：严格 B 站域名白名单与 SSRF 防护、短链安全展开、WBI 签名、字幕/弹幕/热评/搜索/动态解析。

import { createHash } from 'node:crypto'
import { assertPublicUrl, readResponseBytes } from '../../core/net.js'

const DEFAULT_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
const MAX_MEDIA_BYTES = 5 * 1024 * 1024
const MAX_XML_BYTES = 2 * 1024 * 1024
const MIXIN_KEY_ENC_TAB = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]

const BV_RE = /\b(BV1[0-9A-Za-z]{9})\b/
const AV_RE = /(?:^|\b|\/)av(\d{1,12})\b/i
const URL_RE = /https?:\/\/[^\s<>()"'\]）】]+/i

/**
 * 严格校验 hostname 是否属于合法 B 站/官方 CDN 域，杜绝任意域名伪造或内网 SSRF。
 * @param {string} hostname
 */
export function isAllowedBiliHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '')
  return (
    h === 'bilibili.com'
    || h.endsWith('.bilibili.com')
    || h === 'b23.tv'
    || h === 'bili2233.cn'
    || h === 'hdslb.com'
    || h.endsWith('.hdslb.com')
  )
}

/**
 * 校验并规范化外部 URL，拒绝非 http(s)、userinfo 与非 B 站白名单域。
 * @param {string} rawUrl
 * @returns {string}
 */
export function assertAllowedBiliUrl(rawUrl) {
  const s = String(rawUrl || '').trim()
  const norm = s.startsWith('//') ? `https:${s}` : s
  const u = URL.parse(norm)
  if (!u || !['https:', 'http:'].includes(u.protocol)) throw new Error('仅支持 HTTP(S) B 站链接')
  if (u.username || u.password) throw new Error('拒绝携带认证信息的 URL')
  if (!isAllowedBiliHost(u.hostname)) throw new Error(`拒绝访问非 B 站白名单域名：${u.hostname}`)
  return u.toString()
}

/** @param {string} bvid @param {number} [page] */
export const canonicalVideoUrl = (bvid, page = 1) =>
  `https://www.bilibili.com/video/${encodeURIComponent(bvid)}${page > 1 ? `?p=${Math.max(1, Math.floor(page))}` : ''}`

/**
 * 从文本或 URL 中解析 BV / AV / 分 P 或待展开短链。
 * @param {string} raw
 */
export function parseBiliTarget(raw) {
  const s = String(raw || '').trim()
  if (!s) throw new Error('请提供 BV 号、AV 号或 B 站视频链接')
  const urlMatch = URL_RE.exec(s)
  let page = 1
  let shortUrl = ''
  if (urlMatch) {
    const valid = assertAllowedBiliUrl(urlMatch[0])
    const u = new URL(valid)
    const pParam = Number(u.searchParams.get('p') || 1)
    if (Number.isFinite(pParam) && pParam >= 1) page = Math.floor(pParam)
    if (u.hostname === 'b23.tv' || u.hostname === 'bili2233.cn') shortUrl = valid
  } else if (/^\w+:\/\//i.test(s)) {
    throw new Error('仅支持 HTTP(S) B 站链接')
  }
  const bv = BV_RE.exec(s)
  if (bv) return { bvid: bv[1], page }
  const av = AV_RE.exec(s)
  if (av) return { aid: av[1], page }
  if (shortUrl) return { shortUrl, page }
  throw new Error('未识别到有效的 B 站 BV/AV 号或 b23.tv 短链')
}

/** 计算 WBI 混合密钥。 @param {string} imgUrl @param {string} subUrl */
export function getMixinKey(imgUrl, subUrl) {
  const part = (/** @type {string} */ u) => String(u || '').split('/').pop()?.split('.')[0] || ''
  const raw = part(imgUrl) + part(subUrl)
  return MIXIN_KEY_ENC_TAB.map((n) => raw[n] || '').join('').slice(0, 32)
}

/** 为参数对象补充 WBI wts / w_rid 签名。 @param {Record<string, string | number>} params @param {string} mixinKey @param {number} [wtsSec] */
export function signWbiParams(params, mixinKey, wtsSec = Math.floor(Date.now() / 1000)) {
  /** @type {Record<string, string>} */
  const clean = {}
  const entries = Object.entries({ ...params, wts: String(wtsSec) }).sort(([a], [b]) => a.localeCompare(b))
  const parts = []
  for (const [k, v] of entries) {
    const val = String(v).replace(/[!'()*]/g, '')
    clean[k] = val
    parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(val)}`)
  }
  const query = parts.join('&')
  const wRid = createHash('md5').update(query + mixinKey).digest('hex')
  return `${query}&w_rid=${wRid}`
}

/** 从 B 站弹幕 XML 中抽取干净的台词文本列表。 @param {string} xml @param {number} [maxCount] */
export function parseDanmakuXml(xml, maxCount = 30) {
  /** @type {string[]} */
  const out = []
  const re = /<d\b[^>]*>([^<]+)<\/d>/gi
  let m
  while ((m = re.exec(xml)) !== null) {
    const text = m[1]
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim()
    if (text && !out.includes(text)) out.push(text)
    if (out.length >= maxCount) break
  }
  return out
}

/** @param {unknown} sec */
export function formatDurationSec(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`
}

/**
 * @param {{
 *   auth: ReturnType<typeof import('./auth.js').createBiliAuth>,
 *   fetchImpl?: typeof globalThis.fetch,
 *   checkPublicUrl?: typeof assertPublicUrl,
 *   now?: () => number,
 * }} deps
 */
export function createBiliClient({ auth, fetchImpl, checkPublicUrl = assertPublicUrl, now = () => Date.now() }) {
  /** @type {typeof globalThis.fetch} */
  const doFetch = (...args) => (fetchImpl || globalThis.fetch)(...args)
  let cachedWbi = { key: '', at: 0 }

  /** @param {string} url @param {Record<string, string>} [extraHeaders] */
  async function requestBiliJson(url, extraHeaders = {}) {
    const safeUrl = assertAllowedBiliUrl(url)
    await checkPublicUrl(safeUrl)
    await auth.ensureBuvid()
    const cookie = auth.cookieHeader()
    const res = await doFetch(safeUrl, {
      method: 'GET',
      headers: {
        'user-agent': DEFAULT_UA,
        referer: 'https://www.bilibili.com/',
        ...(cookie ? { cookie } : {}),
        ...extraHeaders,
      },
      signal: AbortSignal.timeout(15_000),
      redirect: 'error',
    })
    if (res.status === 412) {
      await res.body?.cancel().catch(() => {})
      auth.handleApiCode(-412, 'HTTP 412')
      throw new Error('B 站接口返回风控限制（HTTP 412），已暂停后台请求')
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => {})
      throw new Error(`B 站接口 HTTP ${res.status}`)
    }
    const json = /** @type {{ code?: number, message?: string, data?: unknown }} */ (await res.json().catch(() => ({})))
    const code = Number(json?.code ?? -1)
    if (code !== 0) {
      auth.handleApiCode(code, String(json?.message || ''))
      throw new Error(`B 站接口返回错误（${code}）：${json?.message || '请求失败'}`)
    }
    return json.data
  }

  async function resolveWbiKey() {
    if (cachedWbi.key && now() - cachedWbi.at < 30 * 60_000) return cachedWbi.key
    const nav = await auth.fetchNavProfile()
    const imgUrl = nav?.wbi_img?.img_url
    const subUrl = nav?.wbi_img?.sub_url
    if (imgUrl && subUrl) {
      cachedWbi = { key: getMixinKey(imgUrl, subUrl), at: now() }
      return cachedWbi.key
    }
    return ''
  }

  /** 安全展开 b23.tv / bili2233.cn 短链（只允许多跳转发到白名单 B 站域）。 @param {string} shortUrl */
  async function resolveShortLink(shortUrl) {
    let cur = assertAllowedBiliUrl(shortUrl)
    for (let i = 0; i < 3; i++) {
      await checkPublicUrl(cur)
      const res = await doFetch(cur, {
        method: 'GET',
        headers: { 'user-agent': DEFAULT_UA },
        signal: AbortSignal.timeout(10_000),
        redirect: 'manual',
      })
      const loc = res.headers.get('location')
      await res.body?.cancel().catch(() => {})
      if (res.status >= 300 && res.status < 400 && loc) {
        cur = assertAllowedBiliUrl(new URL(loc, cur).toString())
        const hit = BV_RE.exec(cur) || AV_RE.exec(cur)
        if (hit) return cur
        continue
      }
      return cur
    }
    return cur
  }

  /** @param {string} rawTarget */
  async function resolveVideoId(rawTarget) {
    const parsed = parseBiliTarget(rawTarget)
    if (!parsed.shortUrl) return parsed
    const resolved = await resolveShortLink(parsed.shortUrl)
    const next = parseBiliTarget(resolved)
    if (!next.bvid && !next.aid) {
      throw new Error('短链展开后未包含有效的 B 站 BV/AV 视频编号')
    }
    return { ...next, page: parsed.page > 1 ? parsed.page : next.page }
  }

  /** @param {{ bvid?: string, aid?: string, page?: number }} idObj */
  async function getVideoView({ bvid, aid, page = 1 }) {
    const qs = bvid ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(String(aid || ''))}`
    const data = /** @type {Record<string, unknown>} */ (await requestBiliJson(`https://api.bilibili.com/x/web-interface/view?${qs}`))
    const pages = Array.isArray(data.pages) ? /** @type {Array<Record<string, unknown>>} */ (data.pages) : []
    const pageIndex = Math.max(1, Math.min(pages.length || 1, Number(page) || 1))
    const activePage = pages[pageIndex - 1] || {}
    const owner = data.owner && typeof data.owner === 'object' ? /** @type {Record<string, unknown>} */ (data.owner) : {}
    const stat = data.stat && typeof data.stat === 'object' ? /** @type {Record<string, unknown>} */ (data.stat) : {}
    return {
      bvid: String(data.bvid || bvid || ''),
      aid: String(data.aid || aid || ''),
      cid: String(activePage.cid || data.cid || ''),
      page: pageIndex,
      pageTitle: String(activePage.part || ''),
      title: String(data.title || ''),
      desc: String(data.desc || '').slice(0, 600),
      tname: String(data.tname || ''),
      durationSec: Number(activePage.duration || data.duration || 0),
      pic: data.pic ? assertAllowedBiliUrl(String(data.pic)) : '',
      owner: { mid: String(owner.mid || ''), name: String(owner.name || '') },
      stat: {
        view: Number(stat.view || 0),
        danmaku: Number(stat.danmaku || 0),
        reply: Number(stat.reply || 0),
        favorite: Number(stat.favorite || 0),
        coin: Number(stat.coin || 0),
        share: Number(stat.share || 0),
        like: Number(stat.like || 0),
      },
    }
  }

  /** @param {{ bvid?: string, aid?: string, cid: string }} args */
  async function getPlayerSubtitles({ bvid, aid, cid }) {
    if (!cid) return ''
    try {
      const mixin = await resolveWbiKey()
      /** @type {Record<string, string | number>} */
      const params = { cid }
      if (bvid) params.bvid = bvid
      else if (aid) params.aid = aid
      const url = mixin
        ? `https://api.bilibili.com/x/player/wbi/v2?${signWbiParams(params, mixin)}`
        : `https://api.bilibili.com/x/player/v2?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`
      const data = /** @type {{ subtitle?: { subtitles?: Array<{ subtitle_url?: string, lan_doc?: string }> } }} */ (
        await requestBiliJson(url)
      )
      const list = data?.subtitle?.subtitles || []
      const firstUrl = list.find((s) => s.subtitle_url)?.subtitle_url
      if (!firstUrl) return ''
      const safeSubUrl = assertAllowedBiliUrl(firstUrl)
      await checkPublicUrl(safeSubUrl)
      const r = await doFetch(safeSubUrl, { method: 'GET', signal: AbortSignal.timeout(10_000), redirect: 'error' })
      if (!r.ok) {
        await r.body?.cancel().catch(() => {})
        return ''
      }
      const buf = await readResponseBytes(r, MAX_XML_BYTES, '字幕文件过大')
      const subJson = /** @type {{ body?: Array<{ content?: string }> }} */ (JSON.parse(buf.toString('utf8')))
      return (subJson.body || []).map((b) => String(b.content || '').trim()).filter(Boolean).slice(0, 80).join('\n')
    } catch {
      return ''
    }
  }

  /** @param {{ cid: string, maxCount?: number }} args */
  async function getDanmakuSample({ cid, maxCount = 24 }) {
    if (!cid) return []
    try {
      const url = assertAllowedBiliUrl(`https://api.bilibili.com/x/v1/dm/list.so?oid=${encodeURIComponent(cid)}`)
      await checkPublicUrl(url)
      const res = await doFetch(url, {
        method: 'GET',
        headers: { 'user-agent': DEFAULT_UA },
        signal: AbortSignal.timeout(12_000),
        redirect: 'error',
      })
      if (!res.ok) {
        await res.body?.cancel().catch(() => {})
        return []
      }
      const buf = await readResponseBytes(res, MAX_XML_BYTES, '弹幕列表超过上限')
      return parseDanmakuXml(buf.toString('utf8'), maxCount)
    } catch {
      return []
    }
  }

  /** @param {{ aid: string, maxCount?: number }} args */
  async function getHotComments({ aid, maxCount = 8 }) {
    if (!aid) return []
    try {
      const data = /** @type {{ replies?: Array<{ content?: { message?: string }, member?: { uname?: string }, like?: number }> }} */ (
        await requestBiliJson(`https://api.bilibili.com/x/v2/reply?type=1&oid=${encodeURIComponent(aid)}&sort=2&pn=1&ps=${Math.min(20, maxCount)}`)
      )
      return (data?.replies || []).slice(0, maxCount).map((r) => ({
        uname: String(r.member?.uname || ''),
        message: String(r.content?.message || '').slice(0, 180),
        like: Number(r.like || 0),
      }))
    } catch {
      return []
    }
  }

  /** @param {{ keyword: string, pageSize?: number }} args */
  async function searchVideos({ keyword, pageSize = 6 }) {
    const q = String(keyword || '').trim()
    if (!q) return []
    const mixin = await resolveWbiKey()
    /** @type {Record<string, string | number>} */
    const params = {
      search_type: 'video',
      keyword: q,
      page: 1,
      page_size: Math.max(1, Math.min(20, pageSize)),
    }
    const url = mixin
      ? `https://api.bilibili.com/x/web-interface/wbi/search/type?${signWbiParams(params, mixin)}`
      : `https://api.bilibili.com/x/web-interface/search/type?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`
    const data = /** @type {{ result?: Array<Record<string, unknown>> }} */ (await requestBiliJson(url))
    return (data?.result || []).map((item) => ({
      bvid: String(item.bvid || ''),
      aid: String(item.aid || ''),
      title: String(item.title || '').replace(/<[^>]+>/g, ''),
      author: String(item.author || ''),
      duration: String(item.duration || ''),
      play: Number(item.play || 0),
      url: item.bvid ? canonicalVideoUrl(String(item.bvid)) : '',
    })).filter((it) => it.bvid)
  }

  /** @param {{ hostMid?: string, offset?: string }} [args] */
  async function getDynamicFeed({ hostMid = '', offset = '' } = {}) {
    if (!auth.isLoggedIn()) throw new Error('尚未扫码登录 B 站，无法读取个人动态流')
    if (auth.isPaused()) throw new Error('B 站账号处于登录失效/风控暂停状态，请先在面板恢复或重新扫码')
    const qs = new URLSearchParams({ type: 'video' })
    if (hostMid) qs.set('host_mid', String(hostMid))
    if (offset) qs.set('offset', String(offset))
    const data = /** @type {{ items?: Array<Record<string, unknown>>, offset?: string }} */ (
      await requestBiliJson(`https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/all?${qs}`)
    )
    const items = (data?.items || []).slice(0, 12).map((it) => {
      const mods = it.modules && typeof it.modules === 'object' ? /** @type {Record<string, Record<string, unknown>>} */ (it.modules) : {}
      const author = mods.module_author || {}
      const dyn = mods.module_dynamic || {}
      const major = dyn.major && typeof dyn.major === 'object' ? /** @type {Record<string, Record<string, unknown>>} */ (dyn.major) : {}
      const arc = major.archive || {}
      const desc = dyn.desc && typeof dyn.desc === 'object' ? /** @type {Record<string, unknown>} */ (dyn.desc) : {}
      return {
        id: String(it.id_str || ''),
        author: String(author.name || ''),
        pubAction: String(author.pub_action || ''),
        title: String(arc.title || desc.text || '').slice(0, 180),
        bvid: String(arc.bvid || ''),
        url: arc.bvid ? canonicalVideoUrl(String(arc.bvid)) : '',
      }
    })
    return { items, offset: String(data?.offset || '') }
  }

  /** 免登录获取 B 站热门视频列表（严格复用 SSRF 防护与域名白名单）。 @param {{ ps?: number }} [args] */
  async function getPopularVideos({ ps = 10 } = {}) {
    const count = Math.max(1, Math.min(20, Math.floor(Number(ps) || 10)))
    const data = /** @type {{ list?: Array<Record<string, unknown>> }} */ (
      await requestBiliJson(`https://api.bilibili.com/x/web-interface/popular?pn=1&ps=${count}`)
    )
    return (Array.isArray(data?.list) ? data.list : []).map((item) => {
      const owner = item.owner && typeof item.owner === 'object' ? /** @type {Record<string, unknown>} */ (item.owner) : {}
      const bvid = String(item.bvid || '').trim()
      return {
        bvid,
        title: String(item.title || '').replace(/<[^>]+>/g, '').trim(),
        author: String(owner.name || item.author || '').trim(),
        desc: String(item.desc || '').replace(/\s+/g, ' ').trim().slice(0, 200),
        url: bvid ? canonicalVideoUrl(bvid) : '',
      }
    }).filter((it) => it.bvid)
  }

  /** @param {string} coverUrl */
  async function downloadCover(coverUrl) {
    const safeUrl = assertAllowedBiliUrl(coverUrl)
    await checkPublicUrl(safeUrl)
    const res = await doFetch(safeUrl, {
      method: 'GET',
      headers: { 'user-agent': DEFAULT_UA, referer: 'https://www.bilibili.com/' },
      signal: AbortSignal.timeout(15_000),
      redirect: 'error',
    })
    if (!res.ok) {
      await res.body?.cancel().catch(() => {})
      throw new Error(`下载封面失败（HTTP ${res.status}）`)
    }
    const ctype = String(res.headers.get('content-type') || '').toLowerCase()
    if (ctype && !/^image\/(?:jpeg|jpg|png|webp)\b/.test(ctype)) {
      await res.body?.cancel().catch(() => {})
      throw new Error(`封面响应类型非法：${ctype}`)
    }
    const buf = await readResponseBytes(res, MAX_MEDIA_BYTES, 'B 站封面图片体积超过上限')
    const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    const isWebp = buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP'
    const ext = isPng || ctype.includes('png') ? 'png' : isWebp || ctype.includes('webp') ? 'webp' : 'jpg'
    return { buf, ext }
  }

  return {
    resolveVideoId,
    getVideoView,
    getPlayerSubtitles,
    getDanmakuSample,
    getHotComments,
    searchVideos,
    getPopularVideos,
    getDynamicFeed,
    downloadCover,
  }
}
