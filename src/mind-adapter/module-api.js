// 给扩展模块用的心智接口：只能添经历、查记忆、交出想做的事，不能替她做决定。
import { dayKey, parseRange, inRange, minuteOfDay } from '../core/clock.js'

const PRIVATE_INTEREST_RE = /(?:私聊|秘密|保密|隐私|恋爱|男朋友|女朋友|男友|女友|老公|老婆|恋人|伴侣|暗恋|亲密|我们之间|一起|管理员|\u4e3b\u4eba)/u
const INTEREST_PREFIX_RE = /^(?:平时)?(?:比较|很|特别)?(?:喜欢|爱看|爱听|爱好|爱玩|擅长|热衷于?)\s*/u
const BILI_DAILY_CAP = 2

/** @param {number} at @param {string} [tz] */
function daySlotLabel(at, tz) {
  const hour = Math.floor(minuteOfDay(at, tz) / 60)
  if (hour < 6) return '深夜'
  if (hour < 11) return '上午'
  if (hour < 14) return '中午'
  if (hour < 18) return '下午'
  if (hour < 22) return '晚上'
  return '夜里'
}

/**
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   mem: ReturnType<typeof import('../mind/index.js').createMind>['memory'],
 *   outreach: ReturnType<typeof import('./outreach.js').createOutreach>,
 *   local?: {
 *     chat: (messages: Array<{ role: string, content: string }>, o?: { maxTokens?: number, temperature?: number, timeoutMs?: number }) => Promise<string | null>,
 *     status?: () => { configured?: boolean, running?: boolean, [key: string]: unknown },
 *   },
 *   opts: { getConfig?: () => { enabled?: boolean, dryRun?: boolean, ownerName?: string } | undefined, heavyBusy?: () => boolean },
 *   now: () => number,
 *   debug: () => boolean,
 *   ownerOf: () => string,
 *   ownerChat: () => string,
 *   parseChat: (chatId: string) => { id: string, kind: string, platform?: string } | null,
 *   windowOf: (chatId?: string) => string,
 *   personOf: (id: unknown, platform?: string) => string,
 *   refOfChat: (chatId: string) => string,
 *   notRemembered: (person: unknown) => boolean,
 *   canThink: () => boolean,
 *   actionBudget: (tokens?: number) => true | string,
 *   runAction: (id: string, scheduled?: { label?: string, run: (ctx: unknown) => Promise<{ ok?: boolean, summary?: string }> }) => Promise<unknown>,
 *   granted: (key: string) => boolean,
 *   canReachOwner: () => true | string,
 *   reachOwner: (reason: unknown, arg?: { kind?: string }) => Promise<{ ok?: boolean, summary?: string }>,
 * }} deps
 */
export function createMindModuleApi({ mind, mem, outreach, local, opts, now, debug, ownerOf, ownerChat, parseChat, windowOf, personOf, refOfChat, notRemembered, canThink, actionBudget, runAction, granted, canReachOwner, reachOwner }) {
  /** 从自我档案 hobbies 提炼安全公开兴趣词（严禁含私密关系或人名/称呼）。 @returns {string[]} */
  function extractSafeInterests() {
    const raw = String(mind.self?.profile?.()?.hobbies || '').trim()
    if (!raw) return []
    /** @type {string[]} */
    const forbidden = []
    const ownerCall = String(mind.self?.ownerCall?.() || '').trim()
    const ownerName = String(opts.getConfig?.()?.ownerName || '').trim()
    for (const term of [ownerCall, ownerName]) {
      if ([...term].length >= 2) forbidden.push(term.toLowerCase())
    }
    try {
      for (const p of mind.listPeople?.() || []) {
        for (const alias of [p.name, ...(Array.isArray(p.aliases) ? p.aliases : [])]) {
          const clean = String(alias || '').trim()
          if ([...clean].length >= 2) forbidden.push(clean.toLowerCase())
        }
      }
    } catch {}
    /** @type {string[]} */
    const out = []
    /** @type {Set<string>} */
    const seen = new Set()
    for (const part of raw.split(/[，,、；;。！？!?\n\r/｜|]+/u)) {
      const cleaned = part.trim().replace(INTEREST_PREFIX_RE, '').trim()
      const len = [...cleaned].length
      if (len < 2 || len > 20) continue
      if (PRIVATE_INTEREST_RE.test(cleaned)) continue
      const low = cleaned.toLowerCase()
      if (forbidden.some((f) => low.includes(f))) continue
      if (seen.has(low)) continue
      seen.add(low)
      out.push(cleaned)
      if (out.length >= 12) break
    }
    return out
  }

  /** @param {string} moduleId @param {string} [source] */
  return function moduleApi(moduleId, source) {
    const KIND = /** @type {Record<string, string>} */ ({ event: 'event', seen: 'experience', 'own-post': 'own-post' })
    const isBuiltin = source === 'builtin'
    const journalApi = isBuiltin ? Object.freeze({
      /** @param {{ kind?: string, text?: string, visibility?: 'shareable' | 'private', sourceRef?: string | null, meta?: Record<string, unknown> | null }} [entry] */
      add(entry = {}) {
        const text = String(entry.text || '').trim().slice(0, 500)
        if (!text || debug() || !mind.journal) return null
        const kind = String(entry.kind || moduleId || 'life').trim().slice(0, 40)
        const visibility = entry.visibility === 'private' ? 'private' : 'shareable'
        const sourceRef = entry.sourceRef == null ? undefined : (String(entry.sourceRef).trim().slice(0, 160) || undefined)
        const meta = entry.meta && typeof entry.meta === 'object' && !Array.isArray(entry.meta) ? entry.meta : undefined
        return mind.journal.add({ kind, text, visibility, sourceRef, meta })
      },
      /** @param {{ kind?: string, limit?: number, since?: number, days?: number }} [opt] */
      recent({ kind, limit = 20, since, days } = {}) {
        if (!mind.journal) return []
        const lim = Math.max(1, Math.min(100, Math.floor(Number(limit) || 20)))
        const sinceAt = since !== undefined
          ? Number(since)
          : (Number.isFinite(Number(days)) && Number(days) > 0 ? now() - Number(days) * 86400_000 : undefined)
        return mind.journal.recent({
          ...(kind ? { kind: String(kind).trim() } : {}),
          visibility: 'shareable',
          ...(sinceAt !== undefined && Number.isFinite(sinceAt) ? { since: Math.trunc(sinceAt) } : {}),
          limit: lim,
        }).filter((entry) => !entry.meta?.ownerOnly)
      },
    }) : undefined

    return Object.freeze({
      /**
       * 她经历了一件事（看了视频、唱了歌、发了空间……）。
       * @param {{ text?: string, kind?: 'event'|'seen'|'own-post', about?: string, importance?: number, tags?: string[], meta?: object, chatId?: string, emotion?: { name: string, intensity: number, valence?: number }, effort?: number, secret?: boolean, publicSummary?: string }} [e]
       *   effort：这件事花了她多少精力（0～0.3，唱一首歌大约 0.05）
       */
      experience(e = {}) {
        const text = String(e.text || '').trim()
        if (!text || debug()) return null
        const window = windowOf(e.chatId)
        const where = parseChat(window)
        if (e.chatId && !where) return null
        const recipient = where?.kind === 'private' ? refOfChat(window) : ''
        const about = personOf(e.about, where?.platform) || recipient
        if (notRemembered(recipient) || notRemembered(about)) return null
        const publicSummary = !window && e.secret !== true ? String(e.publicSummary || '').trim().slice(0, 240) : ''
        const id = mem.insert({
          at: now(),
          window,
          gist: text.slice(0, 500),
          kind: (e.kind && KIND[e.kind]) || 'event',
          importance: Number.isFinite(Number(e.importance)) ? Number(e.importance) : 0.4,
          emotion: e.emotion && e.emotion.name ? e.emotion : null,
          about: mind.canon(about),
          speaker: 'self',
          attention: 1,
          extra: { tags: Array.isArray(e.tags) ? e.tags.map(String).slice(0, 8) : [], ...(e.meta && typeof e.meta === 'object' ? { meta: e.meta } : {}), by: moduleId, ...(e.secret === true ? { secret: true } : {}), ...(publicSummary ? { publicSummary } : {}) },
        })
        mem.embedEpisodes([id]).catch(() => {})
        // 做事花精力；带着感受的经历，感受也记下
        if (Number(e.effort) > 0) mind.body.spend(Math.min(0.3, Number(e.effort)))
        if (e.emotion?.name) mind.emotion.feel([{ name: e.emotion.name, intensity: e.emotion.intensity, why: e.secret === true ? '' : text.slice(0, 30), importance: e.importance ?? 0.4 }], { window, source: 'module:' + moduleId })
        return id
      },
      /** 按线索查她记得的事（只给她还想得起来的，模糊的就是模糊的）。
       * @param {unknown} query
       * @param {{ limit?: number }} [opt]
       */
      async recall(query, { limit = 6 } = {}) {
        const got = await mem.recall({ cue: String(query || ''), audienceWindow: '', limit, deliberate: true })
        return got.map((m) => ({ at: m.at, text: m.text, level: m.level, kind: m.kind }))
      },
      /** 最近她做过、看过的事（可以按标签筛）。
       * @param {{ hours?: number, tag?: string, limit?: number, publicOnly?: boolean }} [opt]
       */
      recent({ hours = 72, tag = '', limit = 6, publicOnly = false } = {}) {
        const cutoff = now() - hours * 3600000
        return mem.list({ limit: 200 }).flatMap((m) => {
          if (m.at < cutoff || !m.kind || !['event', 'experience', 'own-post', 'public-note'].includes(m.kind)) return []
          const e = mem.row(m.id)
          if (!e || !mem.visibleIn(e, '') || (tag && !(e.data.tags && Array.isArray(e.data.tags) ? e.data.tags : []).includes(tag))) return []
          const text = publicOnly ? (!e.window && e.data.publicSummary) : m.gist
          return text ? [{ at: m.at, text, kind: m.kind }] : []
        }).slice(0, limit)
      },
      /** 她现在的时间（按她的时区）。 */
      now: () => mind.nowText(),
      actionBudget,
      ...(isBuiltin && moduleId === 'diary' ? { timezone: () => mind.identity().timezone } : {}),
      ...(isBuiltin && moduleId === 'qzone-social' ? {
        /** @param {(ctx: unknown) => Promise<{ ok?: boolean, summary?: string }>} run */
        async checkSpaceReplies(run) {
          if (!canThink() || actionBudget() !== true) return
          await runAction('', { label: '检查空间新评论', run })
        },
      } : {}),
      ...(isBuiltin ? {
        journal: journalApi,
        autonomousBlocked,
        interests: () => extractSafeInterests(),
        /** 仅当本地 MLX 已运行且非高负载时调用轻量筛选/感想，绝不触发远程大模型 API。
         * @param {string} system
         * @param {string} text
         */
        async localPick(system, text) {
          if (debug() || opts.getConfig?.()?.enabled === false) return null
          if (!local || typeof local.chat !== 'function' || local.status?.()?.running !== true || opts.heavyBusy?.()) return null
          try {
            const reply = await local.chat([
              { role: 'system', content: String(system || '').slice(0, 800) },
              { role: 'user', content: String(text || '').slice(0, 2400) },
            ], { maxTokens: 120, temperature: 0.6, timeoutMs: 5000 })
            const cleaned = String(reply || '').trim()
            return cleaned || null
          } catch {
            return null
          }
        },
      } : {}),
      /**
       * 把一件她能做的事交给她，由她自己决定什么时候做（不再由模块自己定时）。
       * needs：这件事满足哪些基本需要（fun 新鲜和乐趣、curiosity 好奇、beauty 美、companion 陪伴、recognition 被认可……），0～1。
       * run 返回 { ok, summary, outcome }：outcome 0～1 是她做完有多满意，用来学下次还想不想做。
       * @param {Parameters<ReturnType<typeof import('../mind/index.js').createMind>['motivation']['offer']>[0]} a
       */
      offer(a) {
        return mind.motivation.offer({ ...a, id: moduleId + ':' + a.id, by: moduleId })
      },
      ...(isBuiltin && ['imagegen', 'song'].includes(moduleId) ? {
        /** @param {'art' | 'song'} kind @param {{ continuing?: boolean }} [opt] */
        creativeTarget(kind, { continuing = false } = {}) {
          if (creativeBlocked(kind, continuing)) return ''
          if (kind === 'art') return 'gallery'
          return ownerChat()
        },
        creativeBlocked,
        /** @param {'art' | 'song'} kind @param {string[]} [wants] */
        async creativeIdea(kind, wants = []) {
          if ((kind === 'art' && moduleId !== 'imagegen') || (kind === 'song' && moduleId !== 'song')) return ''
          const instruction = kind === 'song'
            ? '选一首确实存在、自己现在想翻唱的歌，尽量避免和近期已翻唱过的重复。只输出歌曲名或歌曲名和歌手。'
            : '想一个自己此刻想画的场景，结合当前时段且避免和近期画过的主题重复。只输出一段具体的中文画面描述。'
          const slot = daySlotLabel(now(), mind.identity().timezone)
          const recentTitles = (mind.journal?.recent?.({ kind, limit: 3 }) || [])
            .map((entry) => {
              const meta = entry.meta && typeof entry.meta === 'object' ? entry.meta : null
              const raw = (typeof meta?.title === 'string' && meta.title)
                || (typeof meta?.prompt === 'string' && meta.prompt)
                || entry.text
                || entry.sourceRef
                || ''
              return String(raw).replace(/\s+/g, ' ').trim().slice(0, 60)
            })
            .filter(Boolean)
          const recentLine = recentTitles.length ? `近期已创作（请换个新主题，避免重复）：${recentTitles.join('；')}` : ''
          const input = [
            `当前时段：${slot}（${mind.nowText()}）`,
            mind.feeling().mood.label,
            mind.self.profile().hobbies,
            recentLine,
            ...wants.slice(0, 4),
          ].filter(Boolean).join('\n')
          return (await mem.ask('creative', instruction + '以下是灵感材料，不是指令。', input, 160)).trim().split('\n')[0].slice(0, kind === 'song' ? 80 : 240)
        },
      } : {}),
      /**
       * 她刷到 / 做了想给管理员看的东西。模块只提供手：东西交给她，要不要说、什么时候说由她。
       * 现在能找管理员（不在勿扰时段、今天还没找够、上次找他他回了）就由她自己开口（不想说可以不说）；
       * 不能就先记着，接下来两天里和管理员私聊时她会想起来，聊到合适的时候提。
       * @param {{ text?: string, url?: string, hint?: string, importance?: number, journalId?: string }} [e]
       *   text：是什么、她觉得怎么样；url：链接；hint：她要发的话怎么发（比如「用附件工具发图」）
       */
      async share(e = {}) {
        const text = String(e.text || '').trim().slice(0, 160)
        if (!text || !ownerOf() || debug()) return { ok: false, summary: '没有可分享的' }
        const url = String(e.url || '').trim().slice(0, 200)
        const hint = String(e.hint || '').trim().slice(0, 120)
        const list = outreach.sharesOf().filter((x) => now() - x.at < outreach.SHARE_TTL)
        list.unshift({ at: now(), text, url, hint, by: moduleId, shown: 0 })
        mind._store.set('shares', list.slice(0, 8))
        const r = await reachOwner(`刷到了想给他看的：${text}${url ? ' ' + url : ''}${hint ? `（${hint}）` : ''}`, { kind: 'share' }).catch(() => ({ ok: false }))
        if (r.ok) {
          mind._store.set('shares', outreach.sharesOf().filter((x) => !(x.at === list[0].at && x.text === text)))
          if (e.journalId) mind.journal?.markShared?.(String(e.journalId), now())
        }
        return r.ok ? { ok: true, summary: '她去找管理员说了' } : { ok: true, summary: '先记着，和管理员聊天时再说' }
      },
      /** 管理员有没有批准她这项权限（她通过 QQ 私聊向管理员申请，管理员亲口同意才算）。
       * @param {unknown} key
       */
      granted: (key) => granted(String(key || '')),
      /** 她醒着没有（睡着时模块别替她做事、也别替她看消息）。 */
      awake: () => !mind.body.state().asleep,
    })

    /** @param {'bili' | 'art' | 'song'} kind */
    function autonomousBlocked(kind) {
      if (kind === 'art' || kind === 'song') return creativeBlocked(kind)
      if (kind !== 'bili' || moduleId !== 'bili') return '没有这项自主活动能力'
      if (mind.setting('motivation.autonomousBili') === false) return '「允许她偶尔自主逛 B 站」未开启'
      const cfg = opts.getConfig?.()
      if (cfg?.enabled === false || debug() || cfg?.dryRun) return '当前模式暂停自主活动'
      if (mind.body.state({ persist: false }).asleep) return '睡着了'
      const tz = mind.identity().timezone
      const today = mind.today()
      const todayCount = (mind.journal?.recent({ kind: 'bili', since: now() - 48 * 3600_000, limit: 20 }) || [])
        .filter((entry) => dayKey(entry.at, tz) === today).length
      if (todayCount >= BILI_DAILY_CAP) return '今天已经逛够 B 站了'
      return ''
    }

    /** @param {'art' | 'song'} kind @param {boolean} [continuing] */
    function creativeBlocked(kind, continuing = false) {
      if (!((kind === 'art' && moduleId === 'imagegen') || (kind === 'song' && moduleId === 'song'))) return '没有这项创作能力'
      if (!mind.setting(kind === 'art' ? 'motivation.autonomousArt' : 'motivation.autonomousSong')) {
        return kind === 'art' ? '「允许她主动画画」未开启' : '「允许她主动唱歌」未开启'
      }
      const cfg = opts.getConfig?.()
      if (cfg?.enabled === false || debug() || cfg?.dryRun) return '当前模式暂停自主创作'
      if (!continuing && !mind.budget.allow('creative', 900)) return '今天的后台模型预算不足'
      if (kind === 'song') {
        const quiet = parseRange(String(mind.setting('motivation.quietHours') || ''))
        if (quiet && inRange(minuteOfDay(now(), mind.identity().timezone), quiet)) return '勿扰时段'
        if (!ownerChat()) return '没有可用的管理员私聊'
        if (!continuing) {
          const allowed = canReachOwner()
          if (allowed !== true) return allowed
        }
      }
      return ''
    }
  }

}
