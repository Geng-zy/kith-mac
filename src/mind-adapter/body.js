// 身体 tick：睡眠、醒来补消息、自己吃东西、温和身体情绪联动；以及睡着时谁来找过她。
const BODY_FEEL_THROTTLE_MS = 45 * 60_000

/**
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   mem: ReturnType<typeof import('../mind/index.js').createMind>['memory'],
 *   opts: { ask?: unknown, onWakeReplay?: (list: Array<{ chatId: string, event?: unknown, owner: boolean, at: number }>) => Promise<unknown> },
 *   log: import('../../types/kith-mind.d.ts').MindLog,
 *   now?: () => number,
 *   isClosed: () => boolean,
 *   windowOf: (chatId: unknown) => string,
 *   deliveryChat: (chatId: string) => string,
 *   parseChat: (chatId: string) => { kind: string } | null,
 *   checkPromises: () => Promise<unknown>,
 *   dailySnapshot: () => unknown,
 *   missOwner: () => unknown,
 * }} deps
 */
export function createBody({ mind, mem, opts, log, now: nowFn, isClosed, windowOf, deliveryChat, parseChat, checkPromises, dailySnapshot, missOwner }) {
  const now = typeof nowFn === 'function' ? nowFn : Date.now
  let sleeping = false
  /** @type {Map<string, { event?: unknown, owner: boolean, at: number }>} */
  const missed = new Map()
  /** @type {Map<string, number>} */
  const bodyFeelAt = new Map()

  /** 按高饥饿 / 高困意温和注入去重节流后的「饿 / 困」身体情绪，绝不每分钟刷屏。 @param {ReturnType<typeof mind.body.state>} cur */
  function syncBodyEmotions(cur) {
    if (cur.asleep) return
    const items = mind.body.feelings(cur)
    if (!items.length) return
    const at = now()
    const active = mind.emotion.state(cur).active
    /** @type {typeof items} */
    const toFeel = []
    for (const item of items) {
      const hasLast = bodyFeelAt.has(item.name)
      const lastAt = hasLast ? /** @type {number} */ (bodyFeelAt.get(item.name)) : 0
      const existing = active.find((e) => e.name === item.name)
      const throttled = hasLast && at - lastAt < BODY_FEEL_THROTTLE_MS && (!existing || item.intensity - existing.intensity < 0.2)
      if (throttled) continue
      if (existing && existing.intensity >= item.intensity - 0.12) continue
      toFeel.push(item)
      bodyFeelAt.set(item.name, at)
    }
    if (toFeel.length) mind.emotion.feel(toFeel, { source: 'body' })
  }

  async function bodyTick() {
    if (isClosed()) return null
    const { state, events } = mind.body.tick()
    for (const ev of events) await handleBodyEvent(ev)
    const cur = events.length ? mind.body.state({ persist: false }) : state
    if (!cur.asleep) {
      try { syncBodyEmotions(cur) } catch (error) { log.debug('身体情绪联动出错：', error instanceof Error ? error.message : String(error)) }
      try { missOwner() } catch (error) { log.debug('想管理员出错：', error instanceof Error ? error.message : String(error)) }
    }
    try { await checkPromises() } catch (error) { log.debug('到点的约定出错：', error instanceof Error ? error.message : String(error)) }
    return events
  }

  /** @param {{ kind: string, at?: number, hours?: number, by?: unknown, quality?: number, wokenUp?: boolean, byChat?: unknown } & Record<string, unknown>} ev */
  async function handleBodyEvent(ev) {
    if (ev.kind === 'slept') {
      dailySnapshot()
      log.info('她睡着了')
    }
    if (ev.kind === 'ate') {
      const at = Number(ev.at) || now()
      bodyFeelAt.delete('饿')
      mind.motivation.satisfyWants('eat', at)
      mem.insert({ at, gist: '饿了，自己吃了点东西', kind: 'event', importance: 0.15, speaker: 'self', attention: 0.6 })
      mind.emotion.feel([{ name: '满足', intensity: 0.3, why: '吃饱了', importance: 0.2 }], { source: 'body' })
    }
    if (ev.kind === 'woke') {
      bodyFeelAt.delete('困')
      log.info(`她醒了（睡了 ${(Number(ev.hours) || 0).toFixed(1)} 小时${ev.by ? '，被叫醒' : ''}）`)
      mind.emotion.afterSleep({
        hours: Number(ev.hours) || 0,
        quality: Number(ev.quality) || 0,
        wokenUp: Boolean(ev.wokenUp),
      })
      if (opts.ask && !sleeping) {
        sleeping = true
        mind.sleep({ quality: Number(ev.quality) || 0, wokenUp: Boolean(ev.wokenUp) }).catch((error) => log.warn('睡觉整理出错：', error instanceof Error ? error.message : String(error))).finally(() => { sleeping = false })
      }
      const list = [...missed.entries()].filter(([chatId]) => chatId !== windowOf(ev.byChat)).map(([chatId, x]) => ({ chatId: deliveryChat(chatId), ...x }))
      missed.clear()
      /** @param {{ chatId: string }} item */
      const group = (item) => Number(parseChat(item.chatId)?.kind === 'group')
      list.sort((a, b) => Number(b.owner) - Number(a.owner) || group(a) - group(b) || a.at - b.at)
      if (list.length && typeof opts.onWakeReplay === 'function') {
        try { await opts.onWakeReplay(list) } catch (error) { log.warn('醒来补回消息出错：', error instanceof Error ? error.message : String(error)) }
      }
    }
  }

  /** @param {string} chatId @param {{ event?: unknown, owner: boolean, at: number }} item */
  function noteMissed(chatId, item) { missed.set(chatId, item) }

  return { bodyTick, handleBodyEvent, noteMissed }
}
