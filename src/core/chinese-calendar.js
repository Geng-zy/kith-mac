// @ts-check
// 中国传统节日、常见公历节日与 24 节气（零运行时依赖：Jean Meeus 太阳视黄经定气算法 + Node 24 内置 Intl 农历）。

const FALLBACK_TZ = 'Asia/Shanghai'
const DEG2RAD = Math.PI / 180
const MS_PER_DAY = 86_400_000
const BEIJING_OFFSET_MS = 8 * 3600_000

/** 24 节气表（按公历年内大致顺序：小寒 285° → 冬至 270°）。 */
const SOLAR_TERMS = /** @type {const} */ ([
  { name: '小寒', lon: 285, approxMonth: 1, approxDay: 6 },
  { name: '大寒', lon: 300, approxMonth: 1, approxDay: 20 },
  { name: '立春', lon: 315, approxMonth: 2, approxDay: 4 },
  { name: '雨水', lon: 330, approxMonth: 2, approxDay: 19 },
  { name: '惊蛰', lon: 345, approxMonth: 3, approxDay: 6 },
  { name: '春分', lon: 0, approxMonth: 3, approxDay: 21 },
  { name: '清明', lon: 15, approxMonth: 4, approxDay: 5 },
  { name: '谷雨', lon: 30, approxMonth: 4, approxDay: 20 },
  { name: '立夏', lon: 45, approxMonth: 5, approxDay: 6 },
  { name: '小满', lon: 60, approxMonth: 5, approxDay: 21 },
  { name: '芒种', lon: 75, approxMonth: 6, approxDay: 6 },
  { name: '夏至', lon: 90, approxMonth: 6, approxDay: 21 },
  { name: '小暑', lon: 105, approxMonth: 7, approxDay: 7 },
  { name: '大暑', lon: 120, approxMonth: 7, approxDay: 23 },
  { name: '立秋', lon: 135, approxMonth: 8, approxDay: 8 },
  { name: '处暑', lon: 150, approxMonth: 8, approxDay: 23 },
  { name: '白露', lon: 165, approxMonth: 9, approxDay: 8 },
  { name: '秋分', lon: 180, approxMonth: 9, approxDay: 23 },
  { name: '寒露', lon: 195, approxMonth: 10, approxDay: 8 },
  { name: '霜降', lon: 210, approxMonth: 10, approxDay: 23 },
  { name: '立冬', lon: 225, approxMonth: 11, approxDay: 7 },
  { name: '小雪', lon: 240, approxMonth: 11, approxDay: 22 },
  { name: '大雪', lon: 255, approxMonth: 12, approxDay: 7 },
  { name: '冬至', lon: 270, approxMonth: 12, approxDay: 22 },
])

/** 常见公历节日（月-日 → 名称）。 @type {Record<string, string>} */
const SOLAR_HOLIDAYS = {
  '1-1': '元旦',
  '2-14': '情人节',
  '3-8': '妇女节',
  '5-1': '劳动节',
  '6-1': '儿童节',
  '10-1': '国庆节',
  '12-24': '平安夜',
  '12-25': '圣诞节',
}

/** 非闰月农历传统节日（除夕另由「次日为正月初一」精确判定，自动区分大小月廿九/三十）。 @type {Record<string, string>} */
const LUNAR_HOLIDAYS = {
  '1-1': '春节',
  '1-15': '元宵节',
  '2-2': '龙抬头',
  '5-5': '端午节',
  '7-7': '七夕',
  '7-15': '中元节',
  '8-15': '中秋节',
  '9-9': '重阳节',
  '12-8': '腊八节',
  '12-23': '小年',
}

/** 值得在前一天给出轻提示的大节日（仅在当日无节日/节气且不与除夕→春节重叠时提示）。 */
const MAJOR_EVE_HOLIDAYS = new Set(['除夕', '中秋节', '端午节', '元宵节', '国庆节'])

/** @type {Record<string, number>} */
const ZH_LUNAR_MONTH = {
  正: 1, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 冬: 11, 十二: 12, 腊: 12,
}

/** @type {Map<string, Intl.DateTimeFormat>} */
const gregorianFmtCache = new Map()
/** @type {Map<string, Intl.DateTimeFormat>} */
const lunarFmtCache = new Map()
/** @type {Map<string, boolean>} */
const tzValidCache = new Map()
/** @type {Map<number, { list: Array<{ name: string, month: number, day: number, utcMs: number }>, byMd: Map<string, string> }>} */
const yearTermCache = new Map()

/** @param {string} [tz] */
function resolveTz(tz) {
  const zone = String(tz || FALLBACK_TZ)
  let ok = tzValidCache.get(zone)
  if (ok === undefined) {
    try { new Intl.DateTimeFormat('en-US', { timeZone: zone }); ok = true } catch { ok = false }
    if (tzValidCache.size >= 128) tzValidCache.clear()
    tzValidCache.set(zone, ok)
  }
  return ok ? zone : FALLBACK_TZ
}

/** @param {string} zone */
function gregorianFormatter(zone) {
  let f = gregorianFmtCache.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
    gregorianFmtCache.set(zone, f)
  }
  return f
}

/** @param {string} zone */
function lunarFormatter(zone) {
  let f = lunarFmtCache.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { timeZone: zone, month: 'long', day: 'numeric' })
    lunarFmtCache.set(zone, f)
  }
  return f
}

/** @param {number} deg */
function normDeg(deg) {
  const x = deg % 360
  return x < 0 ? x + 360 : x
}

/** Espenak-Meeus ΔT 近似（秒，覆盖 1900–2100，用于将 TT 转为 UT）。 @param {number} year */
function deltaTSeconds(year) {
  if (year >= 2005 && year < 2050) {
    const t = year - 2000
    return 62.92 + 0.32217 * t + 0.005589 * t * t
  }
  if (year >= 2050 && year <= 2150) {
    const t = (year - 1820) / 100
    return -20 + 32 * t * t - 0.5628 * (2150 - year)
  }
  if (year >= 1986 && year < 2005) {
    const t = year - 2000
    return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t ** 3 + 0.000651814 * t ** 4
  }
  const t = (year - 1900) / 100
  return -2.79 + 149.41 * t - 59.89 * t * t
}

/**
 * Jean Meeus《Astronomical Algorithms》Ch.25 太阳视黄经（度，相对 JDE）。
 * 1900–2100 年精度约 0.005°（换算成时间约 1–2 分钟）。
 * @param {number} jde
 */
function solarApparentLongitude(jde) {
  const T = (jde - 2451545.0) / 36525.0
  const L0 = normDeg(280.46646 + T * (36000.76983 + 0.0003032 * T))
  const M = normDeg(357.52911 + T * (35999.05029 - 0.0001537 * T))
  const mRad = M * DEG2RAD
  const C = (1.914602 - T * (0.004817 + 0.000014 * T)) * Math.sin(mRad)
    + (0.019993 - 0.000101 * T) * Math.sin(2 * mRad)
    + 0.000289 * Math.sin(3 * mRad)
  const trueLon = L0 + C
  const omega = (125.04 - 1934.136 * T) * DEG2RAD
  return normDeg(trueLon - 0.00569 - 0.00478 * Math.sin(omega))
}

/**
 * 求解某公历年中太阳视黄经到达 targetLon（度）的精确 UTC 毫秒时间戳。
 * @param {number} year
 * @param {number} targetLon
 * @param {number} approxMonth
 * @param {number} approxDay
 */
function solveSolarTermUtcMs(year, targetLon, approxMonth, approxDay) {
  const guessMs = Date.UTC(year, approxMonth - 1, approxDay, 12, 0, 0)
  let jde = guessMs / MS_PER_DAY + 2440587.5
  for (let i = 0; i < 6; i++) {
    const lon = solarApparentLongitude(jde)
    let diff = targetLon - lon
    if (diff > 180) diff -= 360
    if (diff < -180) diff += 360
    const deltaDays = diff * (365.2422 / 360)
    jde += deltaDays
    if (Math.abs(deltaDays) < 1e-6) break
  }
  const utcMs = (jde - 2440587.5) * MS_PER_DAY - deltaTSeconds(year) * 1000
  return Math.round(utcMs)
}

/**
 * 计算某公历年全部 24 节气（按中国官方紫金山天文台标准 UTC+8 确定公历月日），按年缓存。
 * @param {number} year
 */
export function solarTermsOfYear(year) {
  const y = Math.trunc(Number(year))
  if (!Number.isFinite(y) || y < 1900 || y > 2100) return []
  let cached = yearTermCache.get(y)
  if (!cached) {
    /** @type {Array<{ name: string, month: number, day: number, utcMs: number }>} */
    const list = []
    /** @type {Map<string, string>} */
    const byMd = new Map()
    for (const term of SOLAR_TERMS) {
      const utcMs = solveSolarTermUtcMs(y, term.lon, term.approxMonth, term.approxDay)
      const bjDate = new Date(utcMs + BEIJING_OFFSET_MS)
      const month = bjDate.getUTCMonth() + 1
      const day = bjDate.getUTCDate()
      list.push({ name: term.name, month, day, utcMs })
      byMd.set(`${month}-${day}`, term.name)
    }
    cached = { list, byMd }
    if (yearTermCache.size > 64) yearTermCache.clear()
    yearTermCache.set(y, cached)
  }
  return cached.list.map((t) => ({ ...t }))
}

/**
 * 查询某公历日期（年/月/日）对应的 24 节气名，非节气日返回空串。
 * @param {number} year
 * @param {number} month
 * @param {number} day
 * @returns {string}
 */
export function solarTermOfDate(year, month, day) {
  const y = Math.trunc(Number(year))
  if (!Number.isFinite(y) || y < 1900 || y > 2100) return ''
  if (!yearTermCache.has(y)) solarTermsOfYear(y)
  return yearTermCache.get(y)?.byMd.get(`${month}-${day}`) || ''
}

/**
 * 解析 ICU `zh-CN-u-ca-chinese` 输出的农历月字符串（如「正月」「腊月」「闰六月」「12」「6bis」）。
 * @param {string} raw
 * @returns {{ month: number, isLeap: boolean } | null}
 */
function parseLunarMonth(raw) {
  const s = String(raw || '').trim()
  if (!s) return null
  const isLeap = s.startsWith('闰') || /bis$/i.test(s)
  const core = s.replace(/^闰/, '').replace(/月$/, '').replace(/bis$/i, '').trim()
  if (/^\d{1,2}$/.test(core)) {
    const n = Number(core)
    return n >= 1 && n <= 12 ? { month: n, isLeap } : null
  }
  const mapped = ZH_LUNAR_MONTH[core]
  return mapped ? { month: mapped, isLeap } : null
}

/**
 * 取得某时刻在指定时区下的公历年月日与 24 小时制小时。
 * @param {number | Date | string} at
 * @param {string} zone
 */
function gregorianYmd(at, zone) {
  const parts = Object.fromEntries(gregorianFormatter(zone).formatToParts(new Date(at)).map((p) => [p.type, p.value]))
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
  }
}

/**
 * 使用 Node 24 内置 ICU 计算指定时刻在目标时区对应的农历月、日与是否闰月。
 * @param {number | Date | string} at
 * @param {string} [tz]
 * @returns {{ month: number, day: number, isLeap: boolean } | null}
 */
export function lunarParts(at, tz) {
  const ts = typeof at === 'number' ? at : new Date(at).getTime()
  if (!Number.isFinite(ts)) return null
  const zone = resolveTz(tz)
  try {
    const parts = lunarFormatter(zone).formatToParts(new Date(ts))
    const rawMonth = parts.find((p) => p.type === 'month')?.value || ''
    const rawDay = parts.find((p) => p.type === 'day')?.value || ''
    const m = parseLunarMonth(rawMonth)
    const day = Number(String(rawDay).replace(/\D/g, ''))
    if (!m || !Number.isInteger(day) || day < 1 || day > 30) return null
    return { month: m.month, day, isLeap: m.isLeap }
  } catch {
    return null
  }
}

/**
 * 收集某公历日（给定中午时间戳以规避跨日边界）的当日节气与节日名称列表。
 * @param {number} noonTs
 * @param {string} zone
 * @returns {{ tags: string[], holidays: string[] }}
 */
function dayEvents(noonTs, zone) {
  const { year, month, day } = gregorianYmd(noonTs, zone)
  const term = solarTermOfDate(year, month, day)
  const lunar = lunarParts(noonTs, zone)
  const nextLunar = lunarParts(noonTs + MS_PER_DAY, zone)

  /** @type {string[]} */
  const tags = []
  /** @type {string[]} */
  const holidays = []
  /** @param {string} label @param {boolean} isHoliday */
  const add = (label, isHoliday) => {
    if (!label) return
    if (!tags.includes(label)) tags.push(label)
    if (isHoliday && !holidays.includes(label)) holidays.push(label)
  }

  // 节气（清明节气与清明节重合时统一输出「清明节」，避免重复）
  if (term === '清明') {
    add('清明节', true)
  } else if (term) {
    add(term, false)
  }

  // 农历传统节日（除夕精确按「次日为非闰正月初一」判断，自动适配大月三十与小月廿九）
  if (nextLunar && !nextLunar.isLeap && nextLunar.month === 1 && nextLunar.day === 1) {
    add('除夕', true)
  } else if (lunar && !lunar.isLeap) {
    const lh = LUNAR_HOLIDAYS[`${lunar.month}-${lunar.day}`]
    if (lh) add(lh, true)
  }

  // 公历常见节日
  const sh = SOLAR_HOLIDAYS[`${month}-${day}`]
  if (sh) add(sh, true)

  return { tags, holidays }
}

/**
 * 返回某时刻在目标时区下的中文节气/节日描述：
 * - 当日有节气或节日时返回合并名称（如「冬至」「清明节」「春分、龙抬头」）；
 * - 当日无节气无节日但次日为大节日（除夕/中秋节/端午节/元宵节/国庆节）时返回轻提示（如「明天是除夕」）；
 * - 其余平日返回空串，0 额外噪音。
 * @param {number | Date | string} at
 * @param {string} [tz]
 * @returns {string}
 */
export function describeCalendarDay(at, tz) {
  const ts = new Date(at).getTime()
  if (!Number.isFinite(ts) || Math.abs(ts) > 8.64e15 - 2 * MS_PER_DAY) return ''
  const zone = resolveTz(tz)
  // 将时间戳精确对齐到该时区当天公历日的中午（12:00 附近），确保跨全 418 个 IANA 时区与夏令时 23h/25h 切换不偏日
  const { year, month, day } = gregorianYmd(ts, zone)
  let aligned = Date.UTC(year, month - 1, day, 12, 0, 0)
  const check = gregorianYmd(aligned, zone)
  if (check.year !== year || check.month !== month || check.day !== day) {
    const diffDays = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(check.year, check.month - 1, check.day)) / MS_PER_DAY)
    aligned += diffDays * MS_PER_DAY
  }
  const localNoon = gregorianYmd(aligned, zone)
  if (localNoon.hour !== 12) {
    aligned += (12 - localNoon.hour) * 3_600_000
  }

  const today = dayEvents(aligned, zone)
  if (today.tags.length > 0) return today.tags.join('、')

  const tomorrow = dayEvents(aligned + MS_PER_DAY, zone)
  const majorTomorrow = tomorrow.holidays.find((h) => MAJOR_EVE_HOLIDAYS.has(h))
  if (majorTomorrow) return `明天是${majorTomorrow}`
  return ''
}
