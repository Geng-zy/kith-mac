import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  describeCalendarDay,
  lunarParts,
  solarTermOfDate,
  solarTermsOfYear,
} from '../../src/core/chinese-calendar.js'
import { describeNow } from '../../src/core/clock.js'
import { createMind } from '../../src/mind/index.js'
import { createContextAssembly } from '../../src/mind-adapter/context.js'

const bj = (ymd) => Date.parse(`${ymd}T12:00:00+08:00`)

test('24 节气精确到日：2024–2027 年紫金山天文台已知节气日期全部命中', () => {
  // 2024 全年关键节气
  assert.equal(solarTermOfDate(2024, 1, 6), '小寒')
  assert.equal(solarTermOfDate(2024, 1, 20), '大寒')
  assert.equal(solarTermOfDate(2024, 2, 4), '立春')
  assert.equal(solarTermOfDate(2024, 3, 20), '春分')
  assert.equal(solarTermOfDate(2024, 4, 4), '清明')
  assert.equal(solarTermOfDate(2024, 6, 21), '夏至')
  assert.equal(solarTermOfDate(2024, 9, 22), '秋分')
  assert.equal(solarTermOfDate(2024, 12, 6), '大雪')
  assert.equal(solarTermOfDate(2024, 12, 21), '冬至')

  // 2025 关键节气（2025 立春在 2 月 3 日、小寒 1 月 5 日、秋分 9 月 23 日）
  assert.equal(solarTermOfDate(2025, 1, 5), '小寒')
  assert.equal(solarTermOfDate(2025, 1, 20), '大寒')
  assert.equal(solarTermOfDate(2025, 2, 3), '立春')
  assert.equal(solarTermOfDate(2025, 4, 4), '清明')
  assert.equal(solarTermOfDate(2025, 6, 21), '夏至')
  assert.equal(solarTermOfDate(2025, 9, 23), '秋分')
  assert.equal(solarTermOfDate(2025, 12, 21), '冬至')

  // 2026 关键节气（2026 清明在 4 月 5 日、冬至在 12 月 22 日北京时间 04:50）
  assert.equal(solarTermOfDate(2026, 1, 5), '小寒')
  assert.equal(solarTermOfDate(2026, 1, 20), '大寒')
  assert.equal(solarTermOfDate(2026, 2, 4), '立春')
  assert.equal(solarTermOfDate(2026, 3, 20), '春分')
  assert.equal(solarTermOfDate(2026, 4, 5), '清明')
  assert.equal(solarTermOfDate(2026, 6, 21), '夏至')
  assert.equal(solarTermOfDate(2026, 9, 23), '秋分')
  assert.equal(solarTermOfDate(2026, 12, 22), '冬至')

  // 2027 关键节气
  assert.equal(solarTermOfDate(2027, 1, 5), '小寒')
  assert.equal(solarTermOfDate(2027, 1, 20), '大寒')
  assert.equal(solarTermOfDate(2027, 2, 4), '立春')
  assert.equal(solarTermOfDate(2027, 4, 5), '清明')
  assert.equal(solarTermOfDate(2027, 6, 21), '夏至')
  assert.equal(solarTermOfDate(2027, 9, 23), '秋分')
  assert.equal(solarTermOfDate(2027, 12, 22), '冬至')

  // 每年恰有 24 个不重复节气，支持 1900–2100 跨度
  for (const y of [1900, 2000, 2026, 2100]) {
    const terms = solarTermsOfYear(y)
    assert.equal(terms.length, 24, `${y} 应有 24 个节气`)
    assert.equal(new Set(terms.map((t) => t.name)).size, 24)
  }
})

test('农历传统节日精准识别：区分大月三十除夕与小月廿九除夕，且闰月不误判节日', () => {
  // 2024 除夕是腊月三十（2024-02-09），春节 2024-02-10
  assert.deepEqual(lunarParts(bj('2024-02-09'), 'Asia/Shanghai'), { month: 12, day: 30, isLeap: false })
  assert.equal(describeCalendarDay(bj('2024-02-09'), 'Asia/Shanghai'), '除夕')
  assert.equal(describeCalendarDay(bj('2024-02-10'), 'Asia/Shanghai'), '春节')

  // 2025 除夕是腊月廿九（2025-01-28），春节 2025-01-29
  assert.deepEqual(lunarParts(bj('2025-01-28'), 'Asia/Shanghai'), { month: 12, day: 29, isLeap: false })
  assert.equal(describeCalendarDay(bj('2025-01-28'), 'Asia/Shanghai'), '除夕')
  assert.equal(describeCalendarDay(bj('2025-01-29'), 'Asia/Shanghai'), '春节')

  // 2026 除夕是腊月廿九（2026-02-16），春节 2026-02-17
  assert.equal(describeCalendarDay(bj('2026-02-16'), 'Asia/Shanghai'), '除夕')
  assert.equal(describeCalendarDay(bj('2026-02-17'), 'Asia/Shanghai'), '春节')

  // 2027 腊月有三十：2027-02-05 是腊月廿九（明天是除夕），2027-02-06 才是除夕
  assert.equal(describeCalendarDay(bj('2027-02-05'), 'Asia/Shanghai'), '明天是除夕')
  assert.equal(describeCalendarDay(bj('2027-02-06'), 'Asia/Shanghai'), '除夕')
  assert.equal(describeCalendarDay(bj('2027-02-07'), 'Asia/Shanghai'), '春节')

  // 元宵 / 龙抬头 / 端午 / 七夕 / 中元 / 中秋 / 重阳 / 腊八 / 小年（2026 年）
  assert.equal(describeCalendarDay(bj('2026-03-03'), 'Asia/Shanghai'), '元宵节')
  assert.equal(describeCalendarDay(bj('2026-03-20'), 'Asia/Shanghai'), '春分、龙抬头')
  assert.equal(describeCalendarDay(bj('2026-06-19'), 'Asia/Shanghai'), '端午节')
  assert.equal(describeCalendarDay(bj('2026-08-19'), 'Asia/Shanghai'), '七夕')
  assert.equal(describeCalendarDay(bj('2026-08-27'), 'Asia/Shanghai'), '中元节')
  assert.equal(describeCalendarDay(bj('2026-09-25'), 'Asia/Shanghai'), '中秋节')
  assert.equal(describeCalendarDay(bj('2026-10-18'), 'Asia/Shanghai'), '重阳节')
  assert.equal(describeCalendarDay(bj('2026-01-26'), 'Asia/Shanghai'), '腊八节')
  assert.equal(describeCalendarDay(bj('2026-02-10'), 'Asia/Shanghai'), '小年')

  // 2025 闰六月（2025-07-25 是闰六月初一），闰月不得误判
  const leap = lunarParts(bj('2025-07-25'), 'Asia/Shanghai')
  assert.equal(leap?.month, 6)
  assert.equal(leap?.day, 1)
  assert.equal(leap?.isLeap, true)
})

test('公历节日、清明去重、大节前夕轻提示与平日零噪音', () => {
  assert.equal(describeCalendarDay(bj('2026-01-01'), 'Asia/Shanghai'), '元旦')
  assert.equal(describeCalendarDay(bj('2026-02-14'), 'Asia/Shanghai'), '情人节')
  assert.equal(describeCalendarDay(bj('2026-03-08'), 'Asia/Shanghai'), '妇女节')
  assert.equal(describeCalendarDay(bj('2026-05-01'), 'Asia/Shanghai'), '劳动节')
  assert.equal(describeCalendarDay(bj('2026-06-01'), 'Asia/Shanghai'), '儿童节')
  assert.equal(describeCalendarDay(bj('2026-10-01'), 'Asia/Shanghai'), '国庆节')
  assert.equal(describeCalendarDay(bj('2026-12-24'), 'Asia/Shanghai'), '平安夜')
  assert.equal(describeCalendarDay(bj('2026-12-25'), 'Asia/Shanghai'), '圣诞节')

  // 清明节气与清明节重合时合并为单项，不重复输出
  assert.equal(describeCalendarDay(bj('2026-04-05'), 'Asia/Shanghai'), '清明节')

  // 大节日前夕 1 天轻提示（中秋前夕 2026-09-24）
  assert.equal(describeCalendarDay(bj('2026-09-24'), 'Asia/Shanghai'), '明天是中秋节')

  // 平日无节气、无节日、非大节前夕 -> 返回空串，0 额外 token
  assert.equal(describeCalendarDay(bj('2026-11-10'), 'Asia/Shanghai'), '')
  assert.equal(describeCalendarDay(bj('2026-07-15'), 'Asia/Shanghai'), '')
})

test('闰二月不误判龙抬头，describeNow 格式保持兼容，contextFor 在节气日追加而平日零增量', () => {
  // 2023 年农历有闰二月：2023-02-21 是二月初二（龙抬头），2023-03-23 是闰二月初二（不能误判龙抬头）
  assert.equal(describeCalendarDay(bj('2023-02-21'), 'Asia/Shanghai'), '龙抬头')
  const leapTwoTwo = lunarParts(bj('2023-03-23'), 'Asia/Shanghai')
  assert.deepEqual(leapTwoTwo, { month: 2, day: 2, isLeap: true })
  assert.equal(describeCalendarDay(bj('2023-03-23'), 'Asia/Shanghai'), '')

  // describeNow() 返回格式保持向后兼容，不夹带节气/节日后缀
  assert.equal(describeNow(bj('2026-12-22'), 'Asia/Shanghai'), '2026年12月22日 周二 12:00')
  assert.equal(describeNow(bj('2026-11-10'), 'Asia/Shanghai'), '2026年11月10日 周二 12:00')

  const makeCtx = (ts) => {
    const mind = createMind({ memoryDb: true, now: () => ts })
    const asm = createContextAssembly({
      mind,
      mem: mind.memory,
      windowOf: (id) => id,
      keywords: () => [],
      dayKey: () => '2026-12-22',
      personIn: (_w, u) => u,
      shortId: (u) => String(u || ''),
      speakersOf: new Map(),
      isOwnerChat: () => false,
      debug: () => false,
      isFoodTopic: () => false,
      elsewhere: () => '',
      getTurnContext: () => null,
      getInner: () => ({ doing: () => null }),
      getRelationContext: () => () => '',
      getPendingShares: () => () => '',
      now: () => ts,
    })
    return { mind, asm }
  }

  // 冬至当天：【此刻】自然附带「 · 冬至」，且 mind.status().calendar 一致
  const solstice = makeCtx(bj('2026-12-22'))
  try {
    assert.equal(solstice.mind.calendarNote(), '冬至')
    assert.equal(solstice.mind.status().calendar, '冬至')
    const out = solstice.asm.contextFor({ publicOnly: true })
    assert.ok(out.startsWith('【此刻】2026年12月22日 周二 12:00（Asia/Shanghai · 冬至）'), `实际输出：${out}`)
  } finally {
    solstice.mind.close()
  }

  // 平日：【此刻】保持原样，不追加任何多余后缀（0 额外 token）
  const plain = makeCtx(bj('2026-11-10'))
  try {
    assert.equal(plain.mind.calendarNote(), '')
    assert.equal(plain.mind.status().calendar, '')
    const out = plain.asm.contextFor({ publicOnly: true })
    assert.ok(out.startsWith('【此刻】2026年11月10日 周二 12:00（Asia/Shanghai）\n'), `实际输出：${out}`)
  } finally {
    plain.mind.close()
  }

  // 越界时间戳安全返回空串不抛 RangeError；UTC+12/+11 夏令时回拨日不偏日
  assert.equal(describeCalendarDay(8.64e15 + 1, 'Asia/Shanghai'), '')
  assert.equal(describeCalendarDay(8.64e15, 'Asia/Shanghai'), '')
  assert.equal(describeCalendarDay(Date.parse('2026-04-04T06:00:00Z'), 'Pacific/Norfolk'), '')
  assert.equal(describeCalendarDay(Date.parse('2026-04-05T06:00:00Z'), 'Pacific/Norfolk'), '清明节')
})
