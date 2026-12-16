// @ts-check
// QZone Web CGI 响应解析、凭据 Cookie/bkn 格式化与参数/结构映射纯函数。

const MAX_LITERAL_DEPTH = 64
const AUTH_ERROR_CODES = new Set([-3000, -10001, -4001])
const MAX_UPLOAD_BYTES = 12 * 1024 * 1024
const QZONE_DECOR_IMG_RE = /(?:\/qzone\/em\/|spacer\.gif|\/ac\/b\.gif|qlogo\.cn\/)/i
const IMG_TAG_RE = /<img\b[^>]{0,1000}>/gi
const IMG_DATA_SRC_RE = /\bdata-src\s*=\s*(?:"([^"<>]{1,1000})"|'([^'<>]{1,1000})')/i
const IMG_SRC_RE = /\bsrc\s*=\s*(?:"([^"<>]{1,1000})"|'([^'<>]{1,1000})')/i

/**
 * 规整并筛选合法的公网 http(s) 图片 URL（跳过空间表情/头像/占位图）。
 * @param {unknown} raw
 * @returns {string}
 */
function normalizeQzoneImageUrl(raw) {
  let u = String(raw || '').trim().replace(/&amp;/gi, '&')
  if (!u) return ''
  if (u.startsWith('//')) u = `https:${u}`
  if (!/^https?:\/\//i.test(u)) return ''
  if (QZONE_DECOR_IMG_RE.test(u)) return ''
  return u
}

/**
 * 从好友动态或说说详情对象中提取真实配图 URL（兼容 pic/pics/images/piclist 与 HTML <img src>，去重并限最多 max 张）。
 * @param {unknown} item
 * @param {number} [max]
 * @returns {string[]}
 */
export function extractQzoneImageUrls(item, max = 2) {
  const rawMax = Number(max)
  const lim = Number.isFinite(rawMax) ? Math.max(0, Math.min(8, Math.floor(rawMax))) : 2
  if (!lim || !item || typeof item !== 'object') return []
  const obj = /** @type {JsonRecord} */ (item)
  /** @type {string[]} */
  const out = []
  /** @type {Set<string>} */
  const seen = new Set()
  /** @param {unknown} candidate */
  const push = (candidate) => {
    if (out.length >= lim) return
    const url = normalizeQzoneImageUrl(candidate)
    if (!url || seen.has(url)) return
    seen.add(url)
    out.push(url)
  }

  for (const field of ['images', 'pic', 'pics', 'piclist', 'picture']) {
    const val = obj[field]
    if (!val) continue
    const list = Array.isArray(val) ? val : [val]
    for (const entry of list) {
      if (out.length >= lim) break
      if (typeof entry === 'string') {
        push(entry)
      } else if (entry && typeof entry === 'object') {
        const pic = /** @type {JsonRecord} */ (entry)
        push(pic.url3 || pic.url2 || pic.url1 || pic.origin_url || pic.url || pic.smallurl)
      }
    }
  }

  for (const field of ['html', 'content']) {
    if (out.length >= lim) break
    const html = typeof obj[field] === 'string' ? obj[field].slice(0, 32_000) : ''
    if (!html || !/<img\b/i.test(html)) continue
    IMG_TAG_RE.lastIndex = 0
    let tagMatch
    while (out.length < lim && (tagMatch = IMG_TAG_RE.exec(html)) !== null) {
      const tag = tagMatch[0]
      const dataSrcMatch = IMG_DATA_SRC_RE.exec(tag)
      const srcMatch = IMG_SRC_RE.exec(tag)
      const before = out.length
      if (dataSrcMatch) push(dataSrcMatch[1] || dataSrcMatch[2])
      if (out.length === before && srcMatch) push(srcMatch[1] || srcMatch[2])
    }
  }

  return out
}

/** @typedef {Record<string, string>} QzoneCookieJar */
/** @typedef {Record<string, unknown>} JsonRecord */

/**
 * 解析字符串或键值对象形式的 Cookie。
 * @param {unknown} input
 * @returns {QzoneCookieJar}
 */
export function cookieJar(input) {
  /** @type {QzoneCookieJar} */
  const out = {}
  if (!input) return out
  if (typeof input === 'object' && !Array.isArray(input)) {
    for (const [key, value] of Object.entries(input)) {
      if (value != null) out[String(key).trim()] = String(value).trim()
    }
    return out
  }
  for (const part of String(input).split(';')) {
    const at = part.indexOf('=')
    if (at <= 0) continue
    out[part.slice(0, at).trim()] = part.slice(at + 1).trim()
  }
  return out
}

/**
 * 序列化 Cookie jar 为 HTTP `Cookie` 请求头。
 * @param {QzoneCookieJar} jar
 * @returns {string}
 */
export function cookieHeader(jar) {
  return Object.entries(jar).map(([key, value]) => `${key}=${value}`).join('; ')
}

/**
 * 由 Cookie jar 计算 QZone `g_tk` / `bkn` 校验值。
 * @param {QzoneCookieJar} jar
 * @returns {string}
 */
export function bknFromJar(jar) {
  const skey = jar.p_skey || jar.skey || ''
  let hash = 5381
  for (let i = 0; i < skey.length; i++) hash += (hash << 5) + skey.charCodeAt(i)
  return String(hash & 2147483647)
}

/**
 * 规整 QQ 号（去掉 `o` 前缀和非数字字符）。
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeUin(value) {
  return String(value || '').replace(/^o/i, '').replace(/\D/g, '')
}

/**
 * 在字符串中按花括号平衡与字符串转义边界提取首个合法 JSON 对象。
 * @param {string} source
 * @param {number} [fromIndex]
 * @returns {JsonRecord | null}
 */
function extractBalancedJsonObject(source, fromIndex = 0) {
  let cursor = source.indexOf('{', fromIndex)
  while (cursor !== -1) {
    let depth = 0
    let inString = false
    let escaped = false
    for (let idx = cursor; idx < source.length; idx++) {
      const ch = source[idx]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inString = false
        continue
      }
      if (ch === '"') {
        inString = true
        continue
      }
      if (ch === '{') depth++
      else if (ch === '}') {
        depth--
        if (depth === 0) {
          try {
            const parsed = JSON.parse(source.slice(cursor, idx + 1))
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              return /** @type {JsonRecord} */ (parsed)
            }
          } catch {
            break
          }
        }
      }
    }
    cursor = source.indexOf('{', cursor + 1)
  }
  return null
}

/**
 * 从 QZone JSON / JSONP / frameElement.callback 包装体中提取 JSON 对象。
 * @param {unknown} text
 * @returns {JsonRecord}
 */
export function jsonFromBody(text) {
  const source = String(text || '').trim()
  try {
    const start = source.indexOf('{')
    const end = source.lastIndexOf('}')
    if (start !== -1 && end > start) {
      const parsed = JSON.parse(source.slice(start, end + 1))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return /** @type {JsonRecord} */ (parsed)
      }
    }
  } catch {}
  // 有些 QZone CGI 会包一层 frameElement.callback(...)；基于 JSON 字符串/括号边界提取对象，不被字符串内的 ); 截断。
  const backStart = source.lastIndexOf('back(')
  if (backStart !== -1) {
    const parsed = extractBalancedJsonObject(source, backStart + 5)
    if (parsed) return parsed
  }
  const fallback = extractBalancedJsonObject(source, 0)
  if (fallback) return fallback
  throw new Error(`QZone 响应不是 JSON：${source.slice(0, 120)}`)
}

/** @type {Record<string, string>} */
const SIMPLE_ESCAPES = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }

/**
 * feeds3_html_more 返回的是浏览器 eval 用的 JS 对象字面量（无引号 key、单引号、
 * `\xNN` 转义、`undefined`），不是 JSON。这里按数据处理，不执行远程代码。
 * @param {string} source
 * @param {number} [maxDepth]
 * @returns {JsonRecord}
 */
export function parseJsLiteral(source, maxDepth = MAX_LITERAL_DEPTH) {
  let i = 0
  const n = source.length
  /** @param {string | undefined} char */
  const isSpace = (char) => char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f' || char === '\v'

  function skip() {
    while (i < n && isSpace(source[i])) i++
  }

  /** @param {string} quote */
  function readString(quote) {
    i++
    let out = ''
    while (i < n) {
      const char = source[i]
      if (char === '\\') {
        const next = source[i + 1]
        if (next === 'x') {
          out += String.fromCharCode(parseInt(source.slice(i + 2, i + 4), 16))
          i += 4
          continue
        }
        if (next === 'u') {
          out += String.fromCharCode(parseInt(source.slice(i + 2, i + 6), 16))
          i += 6
          continue
        }
        out += next !== undefined ? (SIMPLE_ESCAPES[next] ?? next) : ''
        i += 2
        continue
      }
      if (char === quote) {
        i++
        return out
      }
      out += char
      i++
    }
    throw new Error('QZone feeds 字符串未结束')
  }

  function readKey() {
    skip()
    if (source[i] === '"' || source[i] === "'") return readString(source[i])
    let key = ''
    while (i < n && /[A-Za-z0-9_$]/.test(source[i] || '')) key += source[i++]
    if (!key) throw new Error('QZone feeds 缺少对象 key')
    return key
  }

  /**
   * @param {number} depth
   * @returns {JsonRecord}
   */
  function readObject(depth) {
    if (depth > maxDepth) throw new Error('QZone feeds 嵌套过深')
    i++
    /** @type {JsonRecord} */
    const out = {}
    skip()
    if (source[i] === '}') {
      i++
      return out
    }
    for (;;) {
      const key = readKey()
      skip()
      if (source[i] !== ':') throw new Error('QZone feeds 缺少冒号')
      i++
      const value = readValue(depth + 1)
      if (key !== '__proto__') out[key] = value
      skip()
      if (source[i] === ',') {
        i++
        skip()
        if (source[i] === '}') {
          i++
          return out
        }
        continue
      }
      if (source[i] === '}') {
        i++
        return out
      }
      throw new Error('QZone feeds 对象分隔符错误')
    }
  }

  /**
   * @param {number} depth
   * @returns {unknown[]}
   */
  function readArray(depth) {
    if (depth > maxDepth) throw new Error('QZone feeds 嵌套过深')
    i++
    /** @type {unknown[]} */
    const out = []
    skip()
    if (source[i] === ']') {
      i++
      return out
    }
    for (;;) {
      out.push(readValue(depth + 1))
      skip()
      if (source[i] === ',') {
        i++
        skip()
        if (source[i] === ']') {
          i++
          return out
        }
        continue
      }
      if (source[i] === ']') {
        i++
        return out
      }
      throw new Error('QZone feeds 数组分隔符错误')
    }
  }

  /**
   * @param {number} depth
   * @returns {unknown}
   */
  function readValue(depth) {
    if (depth > maxDepth) throw new Error('QZone feeds 嵌套过深')
    skip()
    const char = source[i]
    if (char === undefined) throw new Error('QZone feeds 意外结束')
    if (char === '{') return readObject(depth)
    if (char === '[') return readArray(depth)
    if (char === '"' || char === "'") return readString(char)
    let token = ''
    while (i < n && !/[,}\]:\s]/.test(source[i] || '')) token += source[i++]
    if (token === 'true') return true
    if (token === 'false') return false
    if (token === 'null') return null
    if (token === 'undefined') return undefined
    if (token !== '' && !Number.isNaN(Number(token))) return Number(token)
    throw new Error(`QZone feeds 未知 token：${token.slice(0, 20)}`)
  }

  const start = source.indexOf('{')
  if (start === -1) throw new Error('QZone feeds 响应不是对象')
  i = start
  const root = readValue(0)
  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    throw new Error('QZone feeds 响应不是对象')
  }
  return /** @type {JsonRecord} */ (root)
}

/**
 * 解析有界正整数参数。
 * @param {unknown} value
 * @param {number} fallback
 * @param {number} [max]
 * @returns {number}
 */
export function positiveInt(value, fallback, max = 100) {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n) || n < 1) return fallback
  return Math.min(n, max)
}

/**
 * 判断响应或状态码是否指示 Cookie / 凭据失效。
 * @param {JsonRecord | null | undefined} data
 * @param {number} [status]
 * @returns {boolean}
 */
export function isAuthFailure(data, status = 200) {
  if (status === 401 || status === 403) return true
  if (AUTH_ERROR_CODES.has(Number(data?.code)) || AUTH_ERROR_CODES.has(Number(data?.subcode))) return true
  return /(?:未登录|请先登录|登录失效|登录态|cookie|skey|鉴权|unauth)/i.test(String(data?.message || data?.msg || ''))
}

/**
 * 断言 QZone CGI 响应的 `code` / `subcode` 为成功。
 * @param {JsonRecord | null | undefined} data
 * @param {string} what
 */
export function checkResponse(data, what) {
  if (typeof data?.code === 'number' && data.code !== 0) {
    if (data.code === -3000) {
      throw new Error(`QQ 空间登录态已过期（code=-3000，${what}），请检查 QQ 登录状态或稍后重试`)
    }
    throw new Error(`qzone ${what} failed: code=${data.code} ${data.message || data.msg || ''}`.trim())
  }
  if (typeof data?.subcode === 'number' && data.subcode !== 0) {
    if (data.subcode === -3000) {
      throw new Error(`QQ 空间登录态已过期（code=-3000，${what}），请检查 QQ 登录状态或稍后重试`)
    }
    throw new Error(`qzone ${what} failed: subcode=${data.subcode} ${data.message || data.msg || ''}`.trim())
  }
}

/**
 * 校验并规整说说可见权限值。
 * @param {unknown} value
 * @returns {number}
 */
export function ugcRight(value) {
  const n = Number(value ?? 1)
  if (![1, 4, 16, 64, 128].includes(n)) throw new Error('ugc_right 只能是 1/4/16/64/128')
  return n
}

/**
 * 规整指定可见/屏蔽好友列表。
 * @param {unknown} value
 * @returns {string}
 */
export function targetUins(value) {
  if (Array.isArray(value)) return value.map((x) => String(x).trim()).filter(Boolean).join('|')
  return String(value || '').trim()
}

/**
 * 清洗并校验待上传图片的 Base64 内容。
 * @param {unknown} base64
 * @returns {string}
 */
export function normalizeUploadImage(base64) {
  let image = String(base64 || '').trim()
  if (/^base64:\/\//i.test(image)) image = image.slice(9).trim()
  if (/^data:/i.test(image)) image = image.slice(image.indexOf(',') + 1)
  image = image.replace(/\s/g, '')
  if (!image) throw new Error('QZone 图片为空')
  // base64 约 4/3 原始大小；限制在 12MB 左右，避免一次请求把进程内存顶满。
  if (image.length * 0.75 > MAX_UPLOAD_BYTES) throw new Error('QZone 图片超过 12MB，已跳过')
  return image
}

/**
 * 映射单条评论结构。
 * @param {unknown} raw
 * @returns {{ comment_id: string, uin: number, name: string, time: number, content: string }}
 */
export function mapComment(raw) {
  if (!raw || typeof raw !== 'object') throw new Error('QZone 评论结构异常')
  const item = /** @type {JsonRecord} */ (raw)
  const id = item.tid ?? item.comment_id
  if (id === undefined || id === null || String(id) === '') throw new Error('QZone 评论缺少 id')
  return {
    comment_id: String(id),
    uin: Number(item.uin || 0),
    name: String(item.name || ''),
    time: Number(item.create_time ?? item.time ?? 0),
    content: String(item.content || ''),
  }
}

/**
 * 映射说说详情响应。
 * @param {JsonRecord} data
 */
export function mapDetail(data) {
  const comments = Array.isArray(data.commentlist) ? data.commentlist : []
  return {
    tid: String(data.tid || ''),
    content: String(data.content || ''),
    images: extractQzoneImageUrls(data, 2),
    comment_num: Number(data.cmtnum ?? comments.length ?? 0),
    comments: comments.map((rawItem) => {
      const item = /** @type {JsonRecord} */ (rawItem)
      const comment = mapComment(item)
      const replies = Array.isArray(item.list_3) ? item.list_3 : []
      return {
        ...comment,
        replies: replies.map((reply) => ({
          ...mapComment(reply),
          parent_comment_id: comment.comment_id,
          parent_comment_uin: comment.uin,
        })),
      }
    }),
  }
}

/**
 * 映射说说列表响应。
 * @param {JsonRecord} data
 */
export function mapMsgList(data) {
  if (data.msglist === null && Number(data.code ?? 0) === 0) {
    return { total: Number(data.total ?? 0), msglist: [] }
  }
  const list = Array.isArray(data.msglist) ? data.msglist : null
  if (!list) throw new Error('QZone 说说列表结构异常')
  return {
    total: Number(data.total ?? list.length),
    msglist: list.map((rawItem) => {
      const item = /** @type {JsonRecord} */ (rawItem && typeof rawItem === 'object' ? rawItem : {})
      const pics = Array.isArray(item.pic) ? item.pic : []
      return {
        tid: String(item.tid || ''),
        content: String(item.content || ''),
        time: Number(item.created_time ?? 0),
        comment_num: Number(item.cmtnum ?? 0),
        is_private: Number(item.secret ?? 0) !== 0,
        images: pics
          .map((rawPic) => {
            const pic = /** @type {JsonRecord | null} */ (rawPic && typeof rawPic === 'object' ? rawPic : null)
            const picked = pic?.url3 || pic?.url2 || pic?.url1 || pic?.smallurl
            return typeof picked === 'string' ? picked : ''
          })
          .filter(Boolean),
      }
    }),
  }
}

/**
 * 映射好友动态流响应。
 * @param {JsonRecord} data
 */
export function mapFeeds(data) {
  const outer = data?.data && typeof data.data === 'object' ? /** @type {JsonRecord} */ (data.data) : null
  const list = outer?.data
  if (!Array.isArray(list)) throw new Error('QZone 好友动态结构异常')
  const main = outer?.main && typeof outer.main === 'object' ? /** @type {JsonRecord} */ (outer.main) : null
  return {
    feeds: list
      .filter((item) => Boolean(item && typeof item === 'object'))
      .map((rawItem) => {
        const item = /** @type {JsonRecord} */ (rawItem)
        return {
          uin: Number(item.uin || 0),
          nickname: String(item.nickname || ''),
          time: Number(item.abstime || 0),
          appid: Number(item.appid || 0),
          key: String(item.key || item.feedskey || ''),
          html: String(item.html || ''),
          images: extractQzoneImageUrls(item, 2),
        }
      }),
    has_more: Boolean(main?.hasMoreFeeds ?? outer?.hasmore),
    next_cursor: null,
  }
}
