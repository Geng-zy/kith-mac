// Bilibili Web 扫码登录（接入 core.qr）、buvid 获取、0o600 凭据落盘与 -101 登录失效自动暂停护栏。

import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { assertPublicUrl } from '../../core/net.js'
import { registerSecret } from '../../core/redact.js'

const PASSPORT_GENERATE_URL = 'https://passport.bilibili.com/x/passport-login/web/qrcode/generate?source=main-fe-header'
const PASSPORT_POLL_URL = 'https://passport.bilibili.com/x/passport-login/web/qrcode/poll'
const SPI_BUVID_URL = 'https://api.bilibili.com/x/frontend/finger/spi'
const NAV_URL = 'https://api.bilibili.com/x/web-interface/nav'
const DEFAULT_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
const PAUSE_API_CODES = new Set([-101, -111, -352, -412])

/** @param {unknown} err */
const errMsg = (err) => (err instanceof Error ? err.message : String(err))

/**
 * 解析 Response Set-Cookie 头（优先使用 Node 24 原生 headers.getSetCookie()）。
 * @param {Headers} headers
 * @returns {Record<string, string>}
 */
export function parseSetCookieHeaders(headers) {
  /** @type {Record<string, string>} */
  const jar = {}
  const list = typeof headers.getSetCookie === 'function'
    ? headers.getSetCookie()
    : (headers.get('set-cookie') ? [String(headers.get('set-cookie'))] : [])
  for (const raw of list) {
    const first = String(raw || '').split(';')[0]
    const eq = first.indexOf('=')
    if (eq <= 0) continue
    const k = first.slice(0, eq).trim()
    const v = first.slice(eq + 1).trim()
    if (k && v) jar[k] = v
  }
  return jar
}

/**
 * @typedef {{
 *   SESSDATA?: string,
 *   bili_jct?: string,
 *   DedeUserID?: string,
 *   refresh_token?: string,
 *   buvid3?: string,
 *   buvid4?: string,
 *   mid?: string,
 *   uname?: string,
 *   paused?: boolean,
 *   pauseReason?: string,
 *   pausedAt?: number,
 *   updatedAt?: number,
 * }} BiliAuthStore
 * @param {{
 *   authFile: string,
 *   fetchImpl?: typeof globalThis.fetch,
 *   checkPublicUrl?: typeof assertPublicUrl,
 *   now?: () => number,
 *   onPaused?: (reason: string) => void | Promise<void>,
 *   log?: { info?: (...a: unknown[]) => void, warn?: (...a: unknown[]) => void, debug?: (...a: unknown[]) => void },
 * }} deps
 */
export function createBiliAuth({
  authFile,
  fetchImpl = globalThis.fetch,
  checkPublicUrl = assertPublicUrl,
  now = () => Date.now(),
  onPaused,
  log,
}) {
  /** @type {BiliAuthStore} */
  let state = {}
  let loaded = false
  let pauseNotifiedAt = 0

  function registerKnownSecrets() {
    registerSecret(state.SESSDATA)
    registerSecret(state.bili_jct)
    registerSecret(state.refresh_token)
  }

  function load() {
    if (loaded) return state
    loaded = true
    try {
      if (existsSync(authFile)) {
        const raw = /** @type {BiliAuthStore} */ (JSON.parse(readFileSync(authFile, 'utf8')))
        if (raw && typeof raw === 'object') {
          state = { ...raw }
          registerKnownSecrets()
        }
      }
    } catch {
      state = {}
    }
    return state
  }

  function persist() {
    const dir = dirname(authFile)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    try { chmodSync(dir, 0o700) } catch {}
    const tmpFile = `${authFile}.tmp-${process.pid}-${now().toString(36)}`
    writeFileSync(tmpFile, JSON.stringify({ ...state, updatedAt: now() }, null, 2), { mode: 0o600 })
    try { chmodSync(tmpFile, 0o600) } catch {}
    renameSync(tmpFile, authFile)
    try { chmodSync(authFile, 0o600) } catch {}
    registerKnownSecrets()
  }

  function isLoggedIn() {
    load()
    return Boolean(String(state.SESSDATA || '').trim())
  }

  function isPaused() {
    load()
    return Boolean(state.paused)
  }

  /** @param {string} [extraCookie] */
  function cookieHeader(extraCookie = '') {
    load()
    /** @type {string[]} */
    const parts = []
    if (!state.paused) {
      if (state.SESSDATA) parts.push(`SESSDATA=${state.SESSDATA}`)
      if (state.bili_jct) parts.push(`bili_jct=${state.bili_jct}`)
      if (state.DedeUserID) parts.push(`DedeUserID=${state.DedeUserID}`)
    }
    if (state.buvid3) parts.push(`buvid3=${state.buvid3}`)
    if (state.buvid4) parts.push(`buvid4=${state.buvid4}`)
    if (extraCookie) parts.push(extraCookie)
    return parts.join('; ')
  }

  /** @param {number} code @param {string} [message] */
  function handleApiCode(code, message = '') {
    if (!PAUSE_API_CODES.has(code)) return false
    load()
    const reason = code === -101 || code === -111
      ? `B 站登录状态已失效（code ${code}${message ? `：${message}` : ''}），已自动暂停巡检，请重新扫码登录`
      : `B 站接口触发风控限制（code ${code}${message ? `：${message}` : ''}），已自动暂停巡检，请稍后处理或重新扫码`
    const wasPaused = Boolean(state.paused)
    state.paused = true
    state.pauseReason = reason
    state.pausedAt = now()
    try { persist() } catch {}
    if (!wasPaused || now() - pauseNotifiedAt > 30 * 60_000) {
      pauseNotifiedAt = now()
      log?.warn?.('[bili]', reason)
      Promise.resolve(onPaused?.(reason)).catch(() => {})
    }
    return true
  }

  function resume() {
    load()
    state.paused = false
    state.pauseReason = ''
    state.pausedAt = 0
    persist()
    return publicStatus()
  }

  async function ensureBuvid() {
    load()
    if (state.buvid3) return state.buvid3
    try {
      await checkPublicUrl(SPI_BUVID_URL)
      const res = await fetchImpl(SPI_BUVID_URL, {
        method: 'GET',
        headers: { 'user-agent': DEFAULT_UA, referer: 'https://www.bilibili.com/' },
        signal: AbortSignal.timeout(10_000),
        redirect: 'error',
      })
      if (!res.ok) {
        await res.body?.cancel().catch(() => {})
      } else {
        const json = /** @type {{ code?: number, data?: { b_3?: string, b_4?: string } }} */ (await res.json().catch(() => ({})))
        if (json?.code === 0 && json.data?.b_3) {
          state.buvid3 = String(json.data.b_3)
          if (json.data.b_4) state.buvid4 = String(json.data.b_4)
          persist()
        }
      }
    } catch {
      // 非关键设备指纹获取失败时不阻断后续显式查询
    }
    return state.buvid3 || ''
  }

  async function fetchNavProfile() {
    try {
      await checkPublicUrl(NAV_URL)
      const cookie = cookieHeader()
      const res = await fetchImpl(NAV_URL, {
        method: 'GET',
        headers: {
          'user-agent': DEFAULT_UA,
          referer: 'https://www.bilibili.com/',
          ...(cookie ? { cookie } : {}),
        },
        signal: AbortSignal.timeout(10_000),
        redirect: 'error',
      })
      if (!res.ok) {
        await res.body?.cancel().catch(() => {})
        return null
      }
      const json = /** @type {{ code?: number, data?: { isLogin?: boolean, mid?: number | string, uname?: string, wbi_img?: { img_url?: string, sub_url?: string } } }} */ (
        await res.json().catch(() => ({}))
      )
      if (json?.code === 0 && json.data?.isLogin) {
        state.mid = String(json.data.mid || state.DedeUserID || '')
        state.uname = String(json.data.uname || '')
        persist()
      }
      return json?.data || null
    } catch {
      return null
    }
  }

  /**
   * 通过 core.qr 发起 B 站 Web 扫码登录会话（凭据绝不出现在扫码快照中，只在 onConfirmed 落盘）。
   * @param {{ qrManager: NonNullable<import('../../../types/kith-features.d.ts').FeatureApi['core']['qr']> }} opts
   */
  async function startQrLogin({ qrManager }) {
    if (!qrManager || typeof qrManager.create !== 'function') {
      throw new Error('缺少统一的 core.qr 扫码会话管理器')
    }
    await ensureBuvid()
    await checkPublicUrl(PASSPORT_GENERATE_URL)
    const genRes = await fetchImpl(PASSPORT_GENERATE_URL, {
      method: 'GET',
      headers: { 'user-agent': DEFAULT_UA, referer: 'https://passport.bilibili.com/' },
      signal: AbortSignal.timeout(15_000),
      redirect: 'error',
    })
    if (!genRes.ok) {
      await genRes.body?.cancel().catch(() => {})
      throw new Error(`获取 B 站登录二维码失败（HTTP ${genRes.status}）`)
    }
    const genJson = /** @type {{ code?: number, message?: string, data?: { url?: string, qrcode_key?: string } }} */ (
      await genRes.json().catch(() => ({}))
    )
    const qrUrl = String(genJson?.data?.url || '').trim()
    const qrcodeKey = String(genJson?.data?.qrcode_key || '').trim()
    if (genJson?.code !== 0 || !qrUrl || !qrcodeKey) {
      throw new Error(`B 站二维码接口返回异常：${genJson?.message || '缺少 qrcode_key'}`)
    }

    return qrManager.create({
      provider: 'bili',
      url: qrUrl,
      ttlMs: 180_000,
      meta: { source: 'bilibili-web' },
      pollFn: async () => {
        const pollUrl = `${PASSPORT_POLL_URL}?qrcode_key=${encodeURIComponent(qrcodeKey)}&source=main-fe-header`
        await checkPublicUrl(pollUrl)
        const pollRes = await fetchImpl(pollUrl, {
          method: 'GET',
          headers: { 'user-agent': DEFAULT_UA, referer: 'https://passport.bilibili.com/' },
          signal: AbortSignal.timeout(15_000),
          redirect: 'error',
        })
        if (!pollRes.ok) {
          await pollRes.body?.cancel().catch(() => {})
          return { status: 'error', message: `轮询扫码状态失败（HTTP ${pollRes.status}）` }
        }
        const body = /** @type {{ code?: number, message?: string, data?: { code?: number, message?: string, url?: string, refresh_token?: string } }} */ (
          await pollRes.json().catch(() => ({}))
        )
        const d = body?.data || {}
        const statusCode = Number(d.code)
        if (statusCode === 86101) return { status: 'pending', message: '等待 B 站 App 扫码' }
        if (statusCode === 86090) return { status: 'scanned', message: '已扫码，请在手机端确认登录' }
        if (statusCode === 86038) return { status: 'expired', message: '二维码已过期，请刷新重试' }
        if (statusCode !== 0) return { status: 'error', message: d.message || body?.message || `扫码异常（${statusCode}）` }

        const cookies = parseSetCookieHeaders(pollRes.headers)
        const parsedCb = d.url ? URL.parse(String(d.url)) : null
        const sessdata = String(cookies.SESSDATA || parsedCb?.searchParams.get('SESSDATA') || '').trim()
        const biliJct = String(cookies.bili_jct || parsedCb?.searchParams.get('bili_jct') || '').trim()
        const dedeUserId = String(cookies.DedeUserID || parsedCb?.searchParams.get('DedeUserID') || '').trim()
        if (!sessdata) return { status: 'error', message: '登录成功但未收到 SESSDATA 凭据' }
        return {
          status: 'confirmed',
          message: 'B 站扫码登录成功',
          meta: { mid: dedeUserId },
          credential: {
            SESSDATA: sessdata,
            bili_jct: biliJct,
            DedeUserID: dedeUserId,
            refresh_token: String(d.refresh_token || ''),
          },
        }
      },
      onConfirmed: async (res) => {
        const cred = /** @type {BiliAuthStore | undefined} */ (res?.credential)
        if (!cred?.SESSDATA) return
        load()
        state.SESSDATA = cred.SESSDATA
        state.bili_jct = cred.bili_jct || ''
        state.DedeUserID = cred.DedeUserID || ''
        state.refresh_token = cred.refresh_token || ''
        state.mid = cred.DedeUserID || ''
        state.paused = false
        state.pauseReason = ''
        state.pausedAt = 0
        persist()
        await fetchNavProfile()
        log?.info?.(`[bili] 扫码登录完成（UID ${state.mid || state.DedeUserID || '未知'}）`)
      },
    })
  }

  function logout() {
    state = { buvid3: state.buvid3 || '', buvid4: state.buvid4 || '' }
    loaded = true
    try { if (existsSync(authFile)) unlinkSync(authFile) } catch {}
    return publicStatus()
  }

  function publicStatus() {
    load()
    return {
      loggedIn: isLoggedIn(),
      paused: isPaused(),
      pauseReason: String(state.pauseReason || ''),
      pausedAt: Number(state.pausedAt || 0),
      mid: String(state.mid || state.DedeUserID || ''),
      uname: String(state.uname || ''),
      hasBuvid: Boolean(state.buvid3),
      updatedAt: Number(state.updatedAt || 0),
    }
  }

  return {
    load,
    isLoggedIn,
    isPaused,
    cookieHeader,
    handleApiCode,
    resume,
    ensureBuvid,
    fetchNavProfile,
    startQrLogin,
    logout,
    publicStatus,
    getCsrfToken: () => { load(); return String(state.bili_jct || '') },
    errMsg,
  }
}
