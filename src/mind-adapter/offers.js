// 给心智核心注册她自己能做的事：找管理员、熟人轻量破冰分享、自己吃点东西。
import { wantsMeal, wantsOwnerChat } from '../mind/index.js'
import { minuteOfDay } from '../core/clock.js'
import { formatJournalShareReason } from './outreach.js'

/** @param {unknown} x @param {number} n */
const clip = (x, n) => [...String(x || '').toWellFormed()].slice(0, n).join('')

/**
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   now: () => number,
 *   canReachOwner: () => true | string,
 *   actionBudget: () => true | string,
 *   reachOwner: (reason?: string) => Promise<{ ok: boolean, summary?: string, outcome?: number, deferred?: boolean }>,
 *   canReachSocial?: () => true | string,
 *   reachSocial?: () => Promise<{ ok: boolean, summary?: string, outcome?: number, deferred?: boolean }>,
 *   handleBodyEvent: (ev: { kind: string, at: number, [k: string]: unknown }) => Promise<unknown>,
 * }} deps
 */
export function registerOffers({ mind, now, canReachOwner, actionBudget, reachOwner, canReachSocial, reachSocial, handleBodyEvent }) {
  function fallbackMissReason() {
    const { mood } = mind.feeling()
    const tz = mind.identity().timezone
    const hour = Math.floor(minuteOfDay(now(), tz) / 60)
    const slot = hour < 6 ? '深夜有点安静'
      : hour < 11 ? '上午闲了一会儿'
        : hour < 14 ? '中午歇了一会儿'
          : hour < 18 ? '下午闲下来了'
            : hour < 22 ? '晚上闲着没事'
              : '夜里静下来了'
    const moodHint = mood.v >= 0.35
      ? '这会儿心情挺不错，想跟管理员随便聊两句'
      : mood.v <= -0.25
        ? `这会儿${mood.label}，想找管理员说说话`
        : '有点惦记管理员现在在忙什么，想随口搭句话'
    return `${slot}，${moodHint}`
  }

  mind.motivation.offer({
    id: 'reach_owner', label: '找管理员说话',
    needs: { companion: 1, intimacy: 0.6, care: 0.3 }, effort: 0.1, delayHours: 0.2, cooldownMinutes: 90, payoff: 0.7, record: true,
    matchWant: (text) => {
      const call = mind.self.ownerCall()
      return wantsOwnerChat(text) || Boolean(call && wantsOwnerChat(String(text).replaceAll(call, '管理员')))
    },
    available: () => {
      const status = canReachOwner()
      return status === true ? actionBudget() : status
    },
    run: async (ctx) => {
      const wants = Array.isArray(ctx?.wants) ? ctx.wants.map((w) => String(w || '').trim()).filter(Boolean) : []
      // 1) 具体可分享计划优先（missOwner 泛化兜底文案让位于更具体的梦境/生活线索）
      const specificWant = wants.find((w) => w !== '想管理员了，想找他说说话')
      if (specificWant) return reachOwner(specificWant)

      const at = now()
      // 2) 最新一条未分享的梦境 / B 站 / 自主创作 / 生活日志 / 有趣念头（24 小时新鲜度窗口；跳过已直发给管理员的条目，发送成功后标记已分享）
      const journalEntry = mind.journal?.unshared({ since: at - 24 * 3600_000, limit: 10 })
        ?.find((entry) => !entry.meta?.ownerSent) || null
      if (journalEntry) {
        const reason = formatJournalShareReason(journalEntry, 'owner')
        if (reason) {
          const res = await reachOwner(reason)
          if (res?.ok) mind.journal.markShared(journalEntry.id)
          return res
        }
      }

      // 3) 管理员名下到期的生活线索（24 小时冷却，发送成功后登记已关心）
      const ownerId = mind.identity().ownerId
      if (ownerId && mind.threads) {
        const dueThread = mind.threads.due({ now: at, personId: ownerId, limit: 5 })
          .find((th) => !th.lastAskedAt || at - th.lastAskedAt >= 24 * 3600_000)
        if (dueThread) {
          const detail = dueThread.detail ? `（${clip(dueThread.detail, 60)}）` : ''
          const reason = `突然想起管理员之前提过的「${clip(dueThread.topic, 50)}」${detail}，想顺口关心一下进展`
          const res = await reachOwner(reason)
          if (res?.ok) mind.threads.markAsked(dueThread.id, { now: at, nextCheckAt: at + 48 * 3600_000 })
          return res
        }
      }

      // 4) 均无具体由头时，结合当前心情与时段生成自然想念文案
      return reachOwner(fallbackMissReason())
    },
  })
  mind.motivation.offer({
    id: 'social_share',
    label: '和熟人分享点日常近况',
    needs: { companion: 0.45, fun: 0.4, recognition: 0.25 },
    effort: 0.15,
    delayHours: 0.3,
    cooldownMinutes: 360,
    payoff: 0.55,
    record: true,
    available: () => {
      if (mind.setting('motivation.proactiveSocial') !== true) return '熟人主动破冰未开启'
      if (typeof canReachSocial !== 'function') return '没有可用的社交分享入口'
      const status = canReachSocial()
      return status === true ? actionBudget() : status
    },
    run: async () => {
      if (mind.setting('motivation.proactiveSocial') !== true) return { ok: false, summary: '熟人主动破冰未开启' }
      if (typeof reachSocial !== 'function') return { ok: false, summary: '没有可用的社交分享入口' }
      return reachSocial()
    },
  })
  mind.motivation.offer({
    id: 'eat', label: '吃点东西（虚拟）', needs: { body: 0.9 }, matchWant: wantsMeal, record: true,
    available: () => {
      if (mind.setting('body.hunger') === false) return '饥饿模拟已关闭'
      if (mind.setting('body.feedOnlyByOwner')) return '等管理员投喂'
      const body = mind.body.state({ persist: false })
      if (body.asleep) return '睡着了'
      return body.hunger >= 0.45 || '现在不饿'
    },
    run: async () => {
      const at = now()
      mind.body.feed('', 'self')
      const meal = await handleBodyEvent({ kind: 'ate', at, by: 'self' })
      const summary = meal && typeof meal === 'object' && 'text' in meal && meal.text ? String(meal.text) : '自己吃了顿饭'
      return { ok: true, summary, outcome: 0.7 }
    },
  })
}
