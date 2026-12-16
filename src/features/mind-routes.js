// @ts-check
// 心智组面板接口入口：负责设置与实时状态端点，并按固定顺序汇总记忆 / 关系 / 自我三组子模块。
// 注册顺序与 test/host-routes.test.js + test/fixtures/host-routes.json 保持一致。

import { createMindRoute } from '../panel/route-kit.js'
import { registerMindMemoryRoutes } from './mind-memory-routes.js'
import { registerMindPeopleRoutes } from './mind-people-routes.js'
import { registerMindSelfRoutes } from './mind-self-routes.js'

export { registerMindMemoryRoutes, registerMindPeopleRoutes, registerMindSelfRoutes }

/**
 * @typedef {import('node:http').IncomingMessage} IncomingMessage
 * @typedef {(path: string, handler: (req?: IncomingMessage) => Promise<unknown> | unknown) => void} RouteRegistrar
 */

/** @param {unknown} v */
const trimSlash = (v) => String(v || '').replace(/\/+$/, '')

/**
 * 注册心智设置：读取、保存、重置和立即整理；向量 Key 跟端点绑定。
 * @param {Pick<Parameters<typeof registerMindRoutes>[0], 'route' | 'readBody' | 'getMind' | 'getConfig' | 'clearEmbedKey'>} deps
 */
export function registerMindSettingsRoutes({ route, readBody, getMind, getConfig, clearEmbedKey }) {
  const mroute = createMindRoute(route, getMind)

  mroute('/mind/settings', async (mind) => {
    const { GROUPS, PARAMS } = await import('../mind/params.js')
    return { ok: true, groups: GROUPS, params: PARAMS, values: mind.mind.settings(), saved: mind.mind.savedSettings() }
  })

  mroute('/mind/settings/save', async (mind, req) => {
    const b = await readBody(req)
    try {
      const beforeUrl = trimSlash(mind.mind.setting('memory.embedUrl'))
      const patch = b.patch && typeof b.patch === 'object' ? /** @type {Record<string, unknown>} */ (b.patch) : {}
      const changed = mind.mind.updateSettings(patch, 'owner')
      const afterUrl = trimSlash(mind.mind.setting('memory.embedUrl'))
      if (beforeUrl !== afterUrl && getConfig().mind?.embedKey) clearEmbedKey()
      return { ok: true, changed, values: mind.mind.settings(), saved: mind.mind.savedSettings() }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) }
    }
  })

  mroute('/mind/settings/reset', async (mind, req) => {
    const b = await readBody(req)
    const beforeUrl = trimSlash(mind.mind.setting('memory.embedUrl'))
    mind.mind.resetSetting(String(b.key || ''))
    const afterUrl = trimSlash(mind.mind.setting('memory.embedUrl'))
    if (beforeUrl !== afterUrl && getConfig().mind?.embedKey) clearEmbedKey()
    return { ok: true, values: mind.mind.settings(), saved: mind.mind.savedSettings() }
  })

  mroute('/mind/sleep', async (mind) => {
    const report = await mind.mind.sleep()
    return { ok: true, report, message: '整理完了' }
  })
}

/**
 * 注册心智实时状态、投喂、睡眠和内心活动。
 * @param {Pick<Parameters<typeof registerMindRoutes>[0], 'route' | 'readBody' | 'getMind' | 'getConfig' | 'shortRef' | 'localInstaller'>} deps
 */
export function registerMindLiveRoutes({ route, readBody, getMind, getConfig, shortRef, localInstaller }) {
  const mroute = createMindRoute(route, getMind)

  mroute('/mind/now', (mind) => {
    const f = mind.mind.feeling()
    const cfgNow = mind.mind.settings()
    return {
      ok: true,
      body: f.body,
      mood: f.mood,
      emotions: f.emotions.map((e) => ({
        name: e.name,
        intensity: e.intensity,
        target: e.target,
        targetName: e.target ? (mind.mind.isOwner(e.target) ? '管理员' : mind.mind.person(e.target)?.name || shortRef(e.target)) : '',
        why: e.why,
        source: e.source,
        hidden: e.hidden,
        at: e.at,
      })),
      history: mind.mind.emotion.history(30),
      hunger: cfgNow['body.hunger'],
      feedOnlyByOwner: cfgNow['body.feedOnlyByOwner'],
      now: mind.mind.nowText(),
      ownerQQ: String(getConfig().ownerQQ || ''),
    }
  })

  mroute('/mind/feed', async (mind, req) => {
    const b = await readBody(req)
    if (!String(b.food || '').trim()) return { ok: false, message: '填一个吃的' }
    return mind.feed(String(b.food), String(getConfig().ownerQQ || ''), '')
  })

  mroute('/mind/wake', (mind) => {
    const ev = mind.wakeUp(String(getConfig().ownerQQ || ''))
    return ev ? { ok: true, message: `叫醒了（睡了 ${(ev.hours ?? 0).toFixed(1)} 小时）` } : { ok: false, message: '她没在睡' }
  })

  mroute('/mind/sleepnow', (mind) => (
    mind.mind.body.sleepNow() ? { ok: true, message: '让她睡了' } : { ok: false, message: '她已经在睡了' }
  ))

  mroute('/mind/inner', (mind) => {
    const m = mind.mind
    const f = m.feeling()
    const socialRaw = /** @type {{ day?: string, count?: number, lastAt?: number, lastChatId?: string } | null} */ (m._store.get('outreach.social', null))
    const todayKey = typeof m.today === 'function' ? m.today() : ''
    return {
      ok: true,
      diary: m.inner.diary(80),
      journal: m.journal?.recent?.({ limit: 30 }) || [],
      threads: (m.threads?.list?.({ status: 'open', limit: 20 }) || []).map((th) => ({
        ...th,
        personName: th.personId ? (m.isOwner(th.personId) ? '管理员' : m.person(th.personId)?.name || shortRef(th.personId)) : '',
      })),
      timezone: m.identity().timezone,
      boredom: m.inner.boredom(),
      motivation: m.motivation.state(f.body),
      motives: m.motivation.motives({ body: f.body, mood: f.mood, boredom: m.inner.boredom() }),
      actThreshold: m.setting('motivation.actThreshold'),
      outreach: m._store.get('outreach', { pending: null, log: [] }),
      socialOutreach: {
        enabled: m.setting('motivation.proactiveSocial') === true,
        todayCount: socialRaw && socialRaw.day === todayKey ? Math.max(0, Number(socialRaw.count) || 0) : 0,
        dailyCap: 1,
        lastAt: Math.max(0, Number(socialRaw?.lastAt) || 0),
      },
      grants: m._store.get('grants', { requests: [], granted: {} }),
      local: { ...mind.local.status(), install: localInstaller.status() },
      usage: m.budget.spent(),
    }
  })

  mroute('/mind/thread/resolve', async (mind, req) => {
    const b = await readBody(req)
    const id = String(b.id || '').trim()
    if (!id) return { ok: false, message: '缺少生活线索编号' }
    const resolved = mind.mind.threads?.resolve?.(id, { status: 'done' })
    return resolved ? { ok: true, thread: resolved, message: '已标记为完结' } : { ok: false, message: '没找到这条生活线索' }
  })
}

/**
 * 心智组全部面板接口的统一入口（记忆 / 设置 / 她现在 / 关系 / 人格与自我）。
 * @param {Parameters<typeof registerMindMemoryRoutes>[0]
 *   & Parameters<typeof registerMindPeopleRoutes>[0]
 *   & Parameters<typeof registerMindSelfRoutes>[0]
 *   & {
 *     getMind: () => (
 *       NonNullable<ReturnType<Parameters<typeof registerMindMemoryRoutes>[0]['getMind']>>
 *       & NonNullable<ReturnType<Parameters<typeof registerMindPeopleRoutes>[0]['getMind']>>
 *       & NonNullable<ReturnType<Parameters<typeof registerMindSelfRoutes>[0]['getMind']>>
 *       & {
 *         mind: {
 *           settings: () => Record<string, unknown>,
 *           savedSettings: () => unknown,
 *           resetSetting: (key: string) => void,
 *           sleep: () => Promise<unknown>,
 *           feeling: () => { body: import('../mind/body/index.js').BodyView, mood: { v: number, label: string }, emotions: Array<{ name: unknown, intensity: unknown, target: string, why: unknown, source: unknown, hidden: unknown, at: unknown }> },
 *           isOwner: (target: string) => boolean,
 *           person: (target: string) => { name?: string } | null | undefined,
 *           emotion: { history: (n: number) => unknown },
 *           nowText: () => unknown,
 *           today?: () => string,
 *           body: { sleepNow: () => boolean },
 *           inner: { diary: (n: number) => unknown, boredom: () => number },
 *           journal?: { recent: (opts?: { kind?: string, visibility?: string, since?: number, limit?: number }) => unknown[] },
 *           threads?: {
 *             list: (opts?: { personId?: string, status?: string, scope?: string, window?: string, limit?: number }) => Array<import('../../types/kith-mind.d.ts').MindLifeThread>,
 *             resolve: (id: string, opts?: { status?: string, detail?: string | null, now?: number }) => import('../../types/kith-mind.d.ts').MindLifeThread | null,
 *           },
 *           motivation: { state: (body?: import('../mind/body/index.js').BodyView) => unknown, motives: (opts: { body?: import('../mind/body/index.js').BodyView, mood?: { v: number, label?: string }, boredom?: number }) => unknown },
 *         },
 *         feed: (food: string, ownerQQ: string, note: string) => unknown,
 *         wakeUp: (ownerQQ: string) => { hours?: number } | null | undefined,
 *       }
 *     ) | null | undefined,
 *     getConfig: () => { ownerQQ?: string, mind?: { embedKey?: string }, persona: { current: string } },
 *     clearEmbedKey: () => void,
 *     shortRef: (target: string) => string,
 *   }} d
 */
export function registerMindRoutes(d) {
  registerMindMemoryRoutes({ route: d.route, readBody: d.readBody, query: d.query, getMind: d.getMind })
  registerMindSettingsRoutes({ route: d.route, readBody: d.readBody, getMind: d.getMind, getConfig: d.getConfig, clearEmbedKey: d.clearEmbedKey })
  registerMindLiveRoutes({ route: d.route, readBody: d.readBody, getMind: d.getMind, getConfig: d.getConfig, shortRef: d.shortRef, localInstaller: d.localInstaller })
  registerMindPeopleRoutes({
    route: d.route, readBody: d.readBody, getMind: d.getMind, getConfig: d.getConfig,
    parsePerson: d.parsePerson, legacyPlatform: d.legacyPlatform, hub: d.hub, log: d.log, localInstaller: d.localInstaller,
  })
  registerMindSelfRoutes({ route: d.route, readBody: d.readBody, query: d.query, getMind: d.getMind, getConfig: d.getConfig, readPersona: d.readPersona, savePersona: d.savePersona })
}
