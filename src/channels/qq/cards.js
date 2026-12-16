// @ts-check
// QQ JSON / XML 卡片解析与聊天记录 resid 提取。纯函数，带输入长度裁剪与线性 XML 扫描（防 ReDoS）。

const MAX_JSON_CARD_INPUT = 64_000
const MAX_XML_CARD_INPUT = 16_000

/** 解析 JSON 卡片对象；过长或非对象安全返回 null。 @param {unknown} raw @returns {Record<string, unknown> | null} */
function parseCardJson(raw) {
  try {
    if (typeof raw === 'string' && raw.length > MAX_JSON_CARD_INPUT) return null
    const j = typeof raw === 'string' ? JSON.parse(raw) : raw
    return j && typeof j === 'object' && !Array.isArray(j) ? /** @type {Record<string, unknown>} */ (j) : null
  } catch {
    return null
  }
}

/** 裁剪并压平单行文本。 @param {unknown} v @param {number} max */
function clipCard(v, max) {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim()
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

/** 识别 com.tencent.multimsg / 聊天记录 JSON 卡片并提取 resid。 @param {unknown} raw @returns {string} */
export function extractMultiMsgResid(raw) {
  const obj = parseCardJson(raw)
  if (!obj) return ''
  const app = String(obj.app || '').toLowerCase()
  const prompt = String(obj.prompt || '')
  const meta = obj.meta && typeof obj.meta === 'object' ? /** @type {Record<string, Record<string, unknown>>} */ (obj.meta) : {}
  const detail = meta.detail && typeof meta.detail === 'object' ? meta.detail : null
  const isMulti = app === 'com.tencent.multimsg' || app.includes('multimsg') || (Boolean(detail) && (prompt.includes('聊天记录') || Array.isArray(detail?.news)))
  if (!isMulti) return ''
  const resid = detail?.resid ?? detail?.m_resid ?? detail?.res_id ?? obj.resid ?? obj.res_id ?? ''
  return typeof resid === 'string' || typeof resid === 'number' ? String(resid).trim() : ''
}

/** 解码常见 XML 实体（线性扫描，无回溯）。 @param {string} s */
function decodeXmlEntities(s) {
  return s.replace(/&(?:#x([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([a-zA-Z]{2,8}));/g, (all, hex, dec, name) => {
    if (hex) {
      const cp = Number.parseInt(hex, 16)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : all
    }
    if (dec) {
      const cp = Number.parseInt(dec, 10)
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : all
    }
    if (name === 'amp') return '&'
    if (name === 'lt') return '<'
    if (name === 'gt') return '>'
    if (name === 'quot') return '"'
    if (name === 'apos') return '\''
    if (name === 'nbsp') return ' '
    return all
  })
}

/** 线性移除残余 XML 标签（避免 ReDoS）。 @param {string} s */
function stripXmlTags(s) {
  let out = ''
  let inTag = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '<') { inTag = true; continue }
    if (ch === '>') { inTag = false; continue }
    if (!inTag) out += ch
  }
  return out
}

/** 线性提取首个 <tag ...>...</tag> 内文本。 @param {string} xml @param {string} tag */
function extractXmlTag(xml, tag) {
  const lower = xml.toLowerCase()
  const openToken = `<${tag}`
  let pos = 0
  while (pos < lower.length) {
    const start = lower.indexOf(openToken, pos)
    if (start < 0) return ''
    const nextChar = lower[start + openToken.length]
    if (nextChar && nextChar !== '>' && nextChar !== ' ' && nextChar !== '\t' && nextChar !== '\r' && nextChar !== '\n' && nextChar !== '/') {
      pos = start + openToken.length
      continue
    }
    const gt = lower.indexOf('>', start + openToken.length)
    if (gt < 0) return ''
    if (xml[gt - 1] === '/') { pos = gt + 1; continue }
    const closeToken = `</${tag}>`
    const end = lower.indexOf(closeToken, gt + 1)
    if (end < 0) return ''
    const inner = xml.slice(gt + 1, end)
    return clipCard(decodeXmlEntities(stripXmlTags(inner)), 140)
  }
  return ''
}

/** 线性提取首个 <tag ... attr="..."> 属性值。 @param {string} xml @param {string} tag @param {string} attr */
function extractXmlAttr(xml, tag, attr) {
  const lower = xml.toLowerCase()
  const openToken = `<${tag}`
  let pos = 0
  while (pos < lower.length) {
    const start = lower.indexOf(openToken, pos)
    if (start < 0) return ''
    const nextChar = lower[start + openToken.length]
    if (nextChar && nextChar !== '>' && nextChar !== ' ' && nextChar !== '\t' && nextChar !== '\r' && nextChar !== '\n' && nextChar !== '/') {
      pos = start + openToken.length
      continue
    }
    const gt = lower.indexOf('>', start + openToken.length)
    if (gt < 0) return ''
    const header = xml.slice(start, gt)
    const headerLower = lower.slice(start, gt)
    const attrToken = `${attr.toLowerCase()}=`
    let aPos = 0
    while (aPos < headerLower.length) {
      const idx = headerLower.indexOf(attrToken, aPos)
      if (idx < 0) break
      const prev = idx > 0 ? headerLower[idx - 1] : ' '
      if (prev !== ' ' && prev !== '\t' && prev !== '\r' && prev !== '\n') {
        aPos = idx + attrToken.length
        continue
      }
      const quote = header[idx + attrToken.length]
      if (quote !== '"' && quote !== '\'') {
        aPos = idx + attrToken.length
        continue
      }
      const valStart = idx + attrToken.length + 1
      const valEnd = header.indexOf(quote, valStart)
      if (valEnd < 0) break
      return clipCard(decodeXmlEntities(header.slice(valStart, valEnd)), 140)
    }
    pos = gt + 1
  }
  return ''
}

/** QQ XML 卡片解析：线性提取 brief / title / summary，仅完全无有效文本时退回「[卡片消息]」。 @param {unknown} raw */
export function xmlCardText(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '[卡片消息]'
  const xml = raw.length > MAX_XML_CARD_INPUT ? raw.slice(0, MAX_XML_CARD_INPUT) : raw
  const source = clipCard(extractXmlAttr(xml, 'source', 'name'), 40)
  const title = extractXmlTag(xml, 'title')
  const summary = extractXmlTag(xml, 'summary')
  const brief = extractXmlAttr(xml, 'msg', 'brief')
  /** @type {string[]} */
  const parts = []
  if (title) parts.push(title)
  if (summary && summary !== title) parts.push(summary)
  if (!parts.length && brief) {
    parts.push(brief.replace(/^\[分享\]\s*/u, '').trim() || brief)
  }
  if (!parts.length) return '[卡片消息]'
  return clipCard(`[卡片消息${source ? `（${source}）` : ''}：${parts.join(' — ')}]`, 320)
}

/** QQ 链接分享卡片里认出标题、平台与链接；认不出就是「[卡片消息]」。 @param {unknown} raw */
export function cardText(raw) {
  const obj = parseCardJson(raw)
  if (!obj) return '[卡片消息]'
  const meta = (obj.meta && typeof obj.meta === 'object' ? /** @type {Record<string, Record<string, unknown>>} */ (obj.meta) : {})
  const app = String(obj.app || '').toLowerCase()
  if (app === 'com.tencent.multimsg' || app.includes('multimsg')) {
    const detail = meta.detail && typeof meta.detail === 'object' ? meta.detail : {}
    const source = clipCard(String(detail.source || obj.desc || obj.prompt || '').replace(/^\[|\]$/g, ''), 80)
    const summary = clipCard(detail.summary, 60)
    const news = Array.isArray(detail.news)
      ? detail.news.map((item) => (item && typeof item === 'object' ? clipCard(/** @type {Record<string, unknown>} */ (item).text, 80) : '')).filter(Boolean).slice(0, 3)
      : []
    const preview = clipCard(news.join(' / '), 180)
    const head = source || '聊天记录'
    const parts = [head, summary ? `（${summary}）` : '', preview ? `：${preview}` : ''].filter(Boolean).join('')
    return parts ? `[合并转发：${parts}]` : '[合并转发]'
  }
  if (obj.app === 'com.tencent.map' && meta.Location) {
    const parts = [meta.Location.title, meta.Location.address].filter((x) => typeof x === 'string' && x.trim()).map((x) => clipCard(x, 80))
    return `[位置${parts.length ? '：' + parts.join(' ') : ''}]`
  }
  if (obj.app === 'com.tencent.contact.lua' && meta.contact) {
    const id = meta.contact.id
    return `[联系人${id !== undefined && id !== null && String(id).trim() ? '：' + clipCard(id, 40) : ''}]`
  }
  const m = meta.detail_1 || meta.news || meta.music || Object.values(meta)[0] || {}
  const mTitle = clipCard(m.title, 120)
  const mDesc = clipCard(m.desc, 120)
  const mTag = clipCard(m.tag, 40)
  const url = clipCard(m.qqdocurl || m.jumpUrl || m.url || m.musicUrl, 240)
  const hostObj = m.host && typeof m.host === 'object' ? /** @type {Record<string, unknown>} */ (m.host) : null
  const hostNick = clipCard(hostObj?.nick || m.author || m.singer || m.nick, 60)
  const prompt = clipCard(obj.prompt, 120)
  const appid = String(m.appid || '')

  // 先用强信号（appid / 域名 / meta.music / 平台标签）判定，避免视频标题含“网易云音乐”误判成音乐卡片
  const isStrongBili = appid === '1109937557'
    || /bilibili\.com|b23\.tv/i.test(url)
    || /哔哩哔哩|bilibili/i.test(mTag)
  const isStrongMusic = Boolean(meta.music)
    || ['1101079856', '100495085'].includes(appid)
    || /music\.163\.com|y\.qq\.com/i.test(url)
    || /网易云音乐|QQ音乐|酷狗音乐|酷我音乐|汽水音乐/i.test(mTag)

  const formatBili = () => {
    const isGenericTitle = /^(?:哔哩哔哩|bilibili)$/i.test(mTitle)
    const videoTitle = isGenericTitle ? (mDesc || prompt) : (mTitle || mDesc || prompt)
    const rawUp = hostNick || (!isGenericTitle && mDesc && mDesc !== videoTitle ? mDesc : '')
    const up = clipCard(rawUp.replace(/^(?:UP主|作者|主播)[：:]\s*/iu, ''), 60)
    return (videoTitle || url) ? `[B站视频：${videoTitle || '分享'}${up ? `（UP：${up}）` : ''}${url ? ` ${url}` : ''}]` : ''
  }

  const formatMusic = () => {
    const platform = /网易云|163/i.test(`${mTag} ${mTitle} ${url} ${prompt}`) || appid === '100495085'
      ? '网易云音乐'
      : /QQ音乐|y\.qq\.com/i.test(`${mTag} ${mTitle} ${url} ${prompt}`) || appid === '1101079856'
        ? 'QQ音乐'
        : (mTag || '音乐')
    const isGenericTitle = /^(?:网易云音乐|QQ音乐|酷狗音乐|酷我音乐|汽水音乐)$/i.test(mTitle)
    const song = isGenericTitle ? (mDesc || prompt) : (mTitle || mDesc || prompt)
    const artist = isGenericTitle ? hostNick : (mDesc && mDesc !== song ? mDesc : hostNick)
    return (song || url) ? `[${platform}：${song || '歌曲'}${artist ? ` - ${artist}` : ''}${url ? ` ${url}` : ''}]` : ''
  }

  if (isStrongBili && !isStrongMusic) {
    const out = formatBili()
    if (out) return out
  }
  if (isStrongMusic) {
    const out = formatMusic()
    if (out) return out
  }
  if (/哔哩哔哩|bilibili/i.test(`${mTitle} ${prompt}`)) {
    const out = formatBili()
    if (out) return out
  }
  if (/网易云音乐|QQ音乐|酷狗音乐|酷我音乐|汽水音乐/i.test(`${mTitle} ${prompt}`)) {
    const out = formatMusic()
    if (out) return out
  }

  const title = mDesc || mTitle || prompt
  const from = mTitle && mDesc ? clipCard(mTitle, 40) : mTag
  if (!title && !url) return '[卡片消息]'
  return `[分享卡片${from ? '（' + from + '）' : ''}：${title}${url ? ' ' + url : ''}]`
}
