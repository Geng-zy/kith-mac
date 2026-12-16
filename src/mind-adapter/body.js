// 身体 tick：睡眠、醒来补消息、结合时段与人格口味的自主进食、温和身体情绪联动；以及睡着时谁来找过她。
import { minuteOfDay } from '../core/clock.js'

const BODY_FEEL_THROTTLE_MS = 45 * 60_000

/** @typedef {{ food: string, tags: string[] }} MealCandidate */
/** @typedef {{ id: 'breakfast' | 'lunch' | 'afternoon_tea' | 'dinner' | 'late_night', label: string }} MealSlot */

/** @type {Array<{ tag: string, re: RegExp }>} */
const TASTE_RULES = [
  { tag: 'spicy', re: /辣|川菜|湘菜|火锅|麻辣|红油|螺蛳粉|串串|重口/u },
  { tag: 'sweet', re: /甜食|甜点|甜品|蛋糕|奶茶|布丁|草莓|抹茶|巧克力|糖|点心|烘培|烘焙/u },
  { tag: 'light', re: /清淡|轻食|沙拉|养生|少油|减脂|素食|喝粥|燕麦/u },
  { tag: 'japanese', re: /日料|拉面|寿司|鳗鱼|刺身|乌冬|咖喱|抹茶/u },
  { tag: 'coffee', re: /咖啡|拿铁|美式|手冲|喝茶|乌龙|绿茶|红茶/u },
  { tag: 'seafood', re: /海鲜|吃鱼|鲜虾|虾仁|蟹|三文鱼|贝类/u },
  { tag: 'noodle', re: /面食|吃面|面条|饺子|水饺|馄饨|小笼包|包子|粉/u },
]

/** @type {Record<MealSlot['id'], MealCandidate[]>} */
const MEAL_POOLS = {
  breakfast: [
    { food: '豆浆油条配水煮蛋', tags: ['comfort'] },
    { food: '小笼包配小米粥', tags: ['noodle', 'light'] },
    { food: '煎蛋吐司配热美式', tags: ['coffee', 'light'] },
    { food: '皮蛋瘦肉粥配咸鸭蛋', tags: ['light', 'comfort'] },
    { food: '燕麦酸奶水果杯', tags: ['light', 'sweet'] },
    { food: '三明治配热牛奶', tags: ['light', 'comfort'] },
    { food: '葱油拌面配荷包蛋', tags: ['noodle', 'comfort'] },
    { food: '草莓果酱吐司配拿铁', tags: ['sweet', 'coffee'] },
    { food: '鲜虾海鲜粥配小菜', tags: ['seafood', 'light'] },
  ],
  lunch: [
    { food: '番茄鸡蛋面', tags: ['noodle', 'comfort'] },
    { food: '红烧牛肉面', tags: ['noodle', 'comfort'] },
    { food: '麻辣烫', tags: ['spicy', 'comfort'] },
    { food: '川味担担面', tags: ['spicy', 'noodle'] },
    { food: '宫保鸡丁盖饭', tags: ['spicy', 'comfort'] },
    { food: '鸡胸肉牛油果轻食沙拉', tags: ['light'] },
    { food: '鲜虾云吞面', tags: ['seafood', 'noodle', 'light'] },
    { food: '日式咖喱鸡排饭', tags: ['japanese', 'comfort'] },
    { food: '照烧鸡腿饭配味增汤', tags: ['japanese', 'comfort'] },
    { food: '黑椒鸡排盖饭', tags: ['comfort'] },
    { food: '扬州炒饭配紫菜蛋花汤', tags: ['comfort'] },
  ],
  afternoon_tea: [
    { food: '抹茶拿铁配小蛋糕', tags: ['sweet', 'coffee', 'japanese'] },
    { food: '草莓大福配乌龙茶', tags: ['sweet', 'japanese', 'coffee'] },
    { food: '冰美式配现烤可颂', tags: ['coffee', 'sweet'] },
    { food: '桂花乌龙茶配绿豆糕', tags: ['coffee', 'light'] },
    { food: '焦糖布丁配气泡水', tags: ['sweet'] },
    { food: '现烤华夫饼配水果', tags: ['sweet'] },
    { food: '烤布蕾配红茶', tags: ['sweet', 'coffee'] },
    { food: '红豆铜锣烧配热茶', tags: ['sweet', 'japanese'] },
  ],
  dinner: [
    { food: '家常番茄牛腩配米饭', tags: ['comfort'] },
    { food: '红油抄手配拍黄瓜', tags: ['spicy', 'noodle'] },
    { food: '水煮肉片配米饭', tags: ['spicy', 'comfort'] },
    { food: '清炒时蔬配蒜蓉虾仁', tags: ['seafood', 'light'] },
    { food: '菌菇滑鸡汤面', tags: ['noodle', 'light'] },
    { food: '豚骨拉面', tags: ['japanese', 'noodle'] },
    { food: '三文鱼牛油果拌饭', tags: ['seafood', 'japanese', 'light'] },
    { food: '排骨玉米汤配米饭', tags: ['light', 'comfort'] },
    { food: '清蒸鲈鱼配时蔬米饭', tags: ['seafood', 'light'] },
  ],
  late_night: [
    { food: '加蛋青菜汤面', tags: ['noodle', 'light'] },
    { food: '鲜肉小馄饨', tags: ['noodle', 'comfort'] },
    { food: '酸辣粉', tags: ['spicy', 'noodle'] },
    { food: '炭烤小串', tags: ['spicy', 'comfort'] },
    { food: '红豆小圆子', tags: ['sweet', 'comfort'] },
    { food: '关东煮', tags: ['japanese', 'comfort'] },
    { food: '热牛奶配苏打饼干', tags: ['light', 'comfort'] },
    { food: '烤冷面', tags: ['comfort'] },
  ],
}

/** 按本地时区将时刻映射到自然饮食时段（覆盖早饭 06:00–10:00、午饭 11:00–14:00、下午茶 14:30–17:30、晚饭 17:30–21:00、夜宵 21:00–03:00 及过渡衔接）。 @param {number} at @param {string} [tz] @returns {MealSlot} */
function mealSlotOf(at, tz) {
  const m = minuteOfDay(at, tz)
  if (m >= 5 * 60 + 30 && m < 10 * 60 + 30) return { id: 'breakfast', label: '早饭' }
  if (m >= 10 * 60 + 30 && m < 14 * 60 + 30) return { id: 'lunch', label: '午饭' }
  if (m >= 14 * 60 + 30 && m < 17 * 60 + 30) return { id: 'afternoon_tea', label: '下午茶' }
  if (m >= 17 * 60 + 30 && m < 21 * 60) return { id: 'dinner', label: '晚饭' }
  return { id: 'late_night', label: '夜宵' }
}

/** 清洗本地模型润色出的单行菜名；格式不合法返回空字符串以回退食谱池。 @param {unknown} raw */
function sanitizeDishName(raw) {
  const text = String(raw || '').trim()
  if (!text || text.includes('\n') || /(?:念头|感受|打算|深想|依据|：|:|。|！|？)/u.test(text)) return ''
  const cleaned = text.replace(/^[「『"“'‘（(【[]+|[」』"”'’）)】\]]+$/gu, '').replace(/^吃了/u, '').trim()
  const chars = [...cleaned]
  if (chars.length < 2 || chars.length > 16) return ''
  return cleaned
}

/**
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   mem: ReturnType<typeof import('../mind/index.js').createMind>['memory'],
 *   opts: { ask?: unknown, random?: () => number, heavyBusy?: () => boolean, onWakeReplay?: (list: Array<{ chatId: string, event?: unknown, owner: boolean, at: number }>) => Promise<unknown> },
 *   local?: { chat: (messages: Array<{ role: string, content: string }>, o?: { maxTokens?: number, temperature?: number, timeoutMs?: number }) => Promise<string | null>, status?: () => { configured?: boolean, running?: boolean, [key: string]: unknown } },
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
export function createBody({ mind, mem, opts, local, log, now: nowFn, isClosed, windowOf, deliveryChat, parseChat, checkPromises, dailySnapshot, missOwner }) {
  const now = typeof nowFn === 'function' ? nowFn : Date.now
  const random = typeof opts?.random === 'function' ? opts.random : Math.random
  let sleeping = false
  let lastAutonomousFood = ''
  /** @type {Map<string, { event?: unknown, owner: boolean, at: number }>} */
  const missed = new Map()
  /** @type {Map<string, number>} */
  const bodyFeelAt = new Map()

  /** 结合本地时段、人格口味与（已预热的）本地小模型生成具体自主饮食，失败时无缝回退食谱池。 @param {number} at @param {string} [explicitFood] */
  async function resolveAutonomousMeal(at, explicitFood = '') {
    const tz = mind.identity?.()?.timezone
    const slot = mealSlotOf(at, tz)
    const manual = [...String(explicitFood || '').trim()].slice(0, 40).join('').trim()
    if (manual) {
      lastAutonomousFood = manual
      return { slot: slot.id, slotLabel: slot.label, food: manual, text: `${slot.label}自己吃了${manual}` }
    }
    const profile = mind.self?.profile?.()
    const card = typeof mind.personaCard === 'function' ? String(mind.personaCard() || '') : ''
    const tasteText = [profile?.hobbies, profile?.values, card.slice(0, 800)].filter(Boolean).join('\n')
    const likedTags = new Set(TASTE_RULES.filter((r) => r.re.test(tasteText)).map((r) => r.tag))
    const pool = MEAL_POOLS[slot.id] || MEAL_POOLS.lunch
    const lastFood = mind.body?.state?.({ persist: false })?.lastMeal?.food || lastAutonomousFood
    const nonRepeat = pool.filter((item) => item.food !== lastFood)
    const base = nonRepeat.length ? nonRepeat : pool
    const preferred = likedTags.size ? base.filter((item) => item.tags.some((tag) => likedTags.has(tag))) : []
    const candidates = preferred.length ? preferred : base
    const r = Math.min(0.999999, Math.max(0, Number(random()) || 0))
    let food = candidates[Math.floor(r * candidates.length)]?.food || base[0].food

    // 仅在本地模型已热启动且不繁忙时尝试轻量润色，绝不冷启大模型阻塞进食；超时或输出异常直接回退食谱池
    if (local && typeof local.chat === 'function' && local.status?.()?.running === true && !opts?.heavyBusy?.()) {
      try {
        const hint = profile?.hobbies ? `平时喜好：${String(profile.hobbies).slice(0, 80)}。` : ''
        const reply = await local.chat([
          { role: 'system', content: '你只输出一道贴合时段和口味的日常食物或饮品短名（2到12个字），不要标点、不要解释、不要换行。' },
          { role: 'user', content: `现在是${slot.label}时段。${hint}备选参考：${food}。请给出一道具体食物短名：` },
        ], { maxTokens: 24, temperature: 0.8, timeoutMs: 1500 })
        const polished = sanitizeDishName(reply)
        if (polished) food = polished
      } catch (error) {
        log.debug('自主饮食本地润色回退：', error instanceof Error ? error.message : String(error))
      }
    }
    lastAutonomousFood = food
    return { slot: slot.id, slotLabel: slot.label, food, text: `${slot.label}自己吃了${food}` }
  }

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

  /** @param {{ kind: string, at?: number, hours?: number, by?: unknown, quality?: number, wokenUp?: boolean, nap?: boolean, food?: unknown, byChat?: unknown } & Record<string, unknown>} ev */
  async function handleBodyEvent(ev) {
    if (ev.kind === 'slept') {
      if (ev.nap === true) {
        log.info('她小憩了一会儿')
      } else {
        dailySnapshot()
        log.info('她睡着了')
      }
    }
    if (ev.kind === 'ate') {
      const at = Number(ev.at) || now()
      bodyFeelAt.delete('饿')
      mind.emotion.resolveSource?.('body', '', at, '饿')
      mind.motivation?.satisfyWants?.('eat', at)
      const meal = await resolveAutonomousMeal(at, typeof ev.food === 'string' ? ev.food : '')
      mind.body?.noteMealFood?.(meal.food, at)
      mem.insert({
        at,
        gist: meal.text,
        kind: 'event',
        importance: 0.15,
        speaker: 'self',
        attention: 0.6,
        extra: { tags: ['饮食'], food: meal.food, mealSlot: meal.slot },
      })
      mind.journal?.add?.({
        kind: 'meal',
        text: meal.text,
        visibility: 'shareable',
        meta: { food: meal.food, slot: meal.slot },
        at,
      })
      mind.emotion.feel([{ name: '满足', intensity: 0.3, why: `吃了${meal.food}`, importance: 0.2 }], { source: 'body' })
      return meal
    }
    if (ev.kind === 'woke') {
      const at = Number(ev.at) || now()
      bodyFeelAt.delete('困')
      const isNap = ev.nap === true
      if (isNap) {
        const mins = Math.round((Number(ev.hours) || 0) * 60)
        log.info(`她小憩醒了（睡了 ${mins} 分钟${ev.by ? '，被叫醒' : ''}）`)
        // 午睡自然醒仅清除困意与轻微恢复，不触发整夜 sleepSoften 情绪大幅柔化与整夜 mind.sleep() 记忆整合
        mind.emotion.resolveSource?.('body', '', at, '困')
        if (!ev.wokenUp) {
          mind.emotion.feel([{ name: '平静', intensity: 0.18, why: '小睡了一会儿', importance: 0.15 }], { source: 'body' })
        }
      } else {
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

  function clearRuntime() {
    bodyFeelAt.clear()
    missed.clear()
    lastAutonomousFood = ''
  }

  return { bodyTick, handleBodyEvent, noteMissed, clearRuntime }
}
