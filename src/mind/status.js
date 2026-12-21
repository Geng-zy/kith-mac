// 给她看的「此刻」：现在几点、今天哪天、库里各有多少条、完整性问题。
// 从 mind/index.js 抽出来：这一支只读时钟、设置与计数，不写任何东西。

/**
 * @param {{
 *   store: import('../../types/kith-mind.d.ts').MindStoreHandle,
 *   now: () => number,
 *   tz: () => string,
 *   dayKey: (t: number, tz: string) => string,
 *   describeNow: (t: number, tz: string) => string,
 *   describeCalendarDay?: (t: number, tz: string) => string,
 *   identity: () => Record<string, unknown>,
 *   getMemory: () => { counts: () => unknown },
 *   getRecovered: () => unknown,
 * }} deps
 */
export function createStatus({ store, now, tz, dayKey, describeNow, describeCalendarDay, identity, getMemory, getRecovered }) {
  function nowText() {
    return describeNow(now(), tz())
  }
  function calendarNote() {
    return typeof describeCalendarDay === 'function' ? describeCalendarDay(now(), tz()) : ''
  }
  function today() {
    return dayKey(now(), tz())
  }

  function status() {
    const id = identity()
    return {
      identity: id,
      now: nowText(),
      calendar: calendarNote(),
      today: today(),
      counts: {
        perception: Number(store.prep('SELECT COUNT(*) AS n FROM perception').get()?.n || 0),
        episodes: Number(store.prep("SELECT COUNT(*) AS n FROM episodes WHERE status = 'live'").get()?.n || 0),
        people: Number(store.prep('SELECT COUNT(*) AS n FROM people').get()?.n || 0),
        versions: Number(store.prep('SELECT COUNT(*) AS n FROM versions').get()?.n || 0),
        vectors: Number(store.prep('SELECT COUNT(*) AS n FROM vectors').get()?.n || 0),
        memory: getMemory().counts(),
      },
      integrity: store.check(),
      recovered: getRecovered(),
    }
  }


  return { nowText, calendarNote, today, status }
}
