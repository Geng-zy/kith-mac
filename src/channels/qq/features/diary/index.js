// 内置模块：空间日记。根据可公开的经历和当前心情写 QQ 空间说说。
// 导出 createQzone 的发布与历史接口。

import { createQzone, wantsQzonePost } from './qzone.js'
import { resolveAudience } from './qzone-audience.js'
import { pickDiaryImage } from './diary-image.js'
import { defineTool, str } from '../../../../tools/tools.js'
import { mimeOf } from '../../../../core/image-info.js'
import { createDiaryMedia } from './media.js'
import { createDiaryArchive } from './archive.js'

/**
 * @typedef {Record<string, unknown>} DiaryModRec
 * @typedef {{
 *   core: {
 *     hub: {
 *       runSystemTurn: (id: string, title: string, prompt: string, opts?: DiaryModRec) => Promise<string>,
 *       containsProtectedText?: (target: string, text: string) => boolean,
 *       checkOutgoingPrivacy?: (target: string, text: string) => Promise<boolean>,
 *     },
 *     onebot: Parameters<typeof createQzone>[0]['onebot'],
 *     http: { body: (req: unknown) => Promise<DiaryModRec>, query: (req: unknown) => Record<string, string>, send: (res: unknown, code: number, data: unknown, mime?: string) => unknown },
 *   },
 *   config: () => import('./qzone.js').QzoneConfig & { diary: { archive?: { folder?: string, enabled?: boolean }, rich?: DiaryModRec, minChars: number, maxChars: number, visibility?: unknown, audienceQQs?: unknown } },
 *   dataDir: (...p: string[]) => string,
 *   log: import('../../../../../types/kith-core.d.ts').Logger,
 *   use?: (id: string) => { state?: () => { history?: unknown[] }, library?: () => { items?: unknown[] } } | null,
 *   mind?: {
 *     timezone?: () => string,
 *     actionBudget?: () => true | string,
 *     recent?: (o: DiaryModRec) => Array<{ text: string }>,
 *     experience?: (o: DiaryModRec) => void,
 *     offer?: (o: DiaryModRec) => void,
 *   },
 *   every: (ms: number, fn: () => unknown, label: string) => void,
 *   tool: (fn: (o: { chat: { kind?: string }, level: string }) => unknown) => void,
 *   rule: (s: string) => void,
 *   route: (path: string, fn: (req: unknown, res: unknown) => Promise<unknown>, opts?: { access?: string }) => void,
 *   onDispose: (fn: () => void) => void,
 * }} DiaryApi
 * @type {{ id: string, platforms: string[], name: string, version: string, description: string, tab: string, setup: (api: DiaryApi) => unknown }}
 */
export default {
  id: 'diary',
  platforms: ['qq'],
  name: '空间日记',
  version: '1.0.0',
  description: '每天自己写几条 QQ 空间说说；管理员私聊里能让她发说说（qq_send_qzone）',
  tab: 'diary',
  setup(api) {
    const { hub, onebot, http } = api.core
    const panelAction = (/** @type {(req: DiaryModRec & { method?: string, headers?: Record<string, string> }) => Promise<unknown>} */ run) => async (/** @type {unknown} */ req) => {
      const r = req && typeof req === 'object' ? /** @type {DiaryModRec & { method?: string, headers?: Record<string, string> }} */ (req) : {}
      if (r.method !== 'POST' || !/^application\/json(?:\s*;|$)/i.test(r.headers?.['content-type'] || '')) return { ok: false, message: '请从日记面板发起操作' }
      return run(r)
    }
    const media = createDiaryMedia(api)
    const archive = createDiaryArchive(api)
    api.onDispose(() => media.dispose())
    api.onDispose(() => archive.dispose())
    api.every(300_000, () => archive.collect(), '归档公开浏览图')
    const qzone = createQzone({
      getConfig: api.config, onebot, hub, log: api.log,
      timezone: api.mind?.timezone,
      actionBudget: api.mind?.actionBudget,
      pickImage: async () => pickDiaryImage({
        tz: api.mind?.timezone?.(),
        dayStart: String(api.config()?.diary?.dayStart || '04:00'),
      }) || undefined,
      composeDiary: media.compose,
      publicExperiences: () => (api.mind?.recent?.({ hours: 24, limit: 8, publicOnly: true }) || []).map(({ text }) => text),
      // 写过的空间日记是她自己发过的东西：以后聊到相关的事，她会想起自己那天写过什么
      onDiary: (/** @type {string} */ text, /** @type {{ visibility?: string }} */ { visibility }) => api.mind?.experience?.({ text: `我在 QQ 空间写过：${text}`, kind: 'own-post', importance: 0.55, tags: ['空间日记'], secret: visibility !== 'all' }),
    })
    // 写空间日记由她自己决定（想记下点什么、想被看见）；面板里的「每天写几次」是上限
    api.mind?.offer?.({
      id: 'write', label: '写空间日记', needs: { recognition: 0.6, meaning: 0.5, competence: 0.3 }, effort: 0.3,
      cooldownMinutes: 15, payoff: 0.6, matchWant: wantsQzonePost,
      available: () => {
        const status = qzone.automaticStatus()
        return status.available || status.reason
      },
      run: async (/** @type {{ checkpoint: () => Promise<void> }} */ { checkpoint }) => {
        await checkpoint()
        const r = await qzone.writeDiary({ checkpoint, automatic: true })
        const posted = Boolean(r?.ok && !('dryRun' in r && r.dryRun))
        return { ok: posted, summary: posted ? '写了一篇空间日记' : ('message' in r ? r.message : '') || '未发布', outcome: posted ? 0.7 : 0 }
      },
    })

    api.tool(({ chat, level }) => (level === 'full' && chat.kind !== 'system' ? defineTool({
      name: 'qq_send_qzone',
      description: '在你自己的 QQ 空间发一条说说。content 是正文（第一人称，口语）；images 可选，本地路径或网址。',
      properties: {
        content: str('说说正文'),
        images: { type: 'array', items: { type: 'string' }, description: '可选，图片路径或网址，最多 4 张' },
        visibility: {
          type: 'string',
          enum: ['all', 'friends', 'selected', 'self', 'excluded'],
          description: '单次可见范围，和 QQ 空间一致：all 所有人，friends 好友，selected 部分好友可见，excluded 部分好友不可见，self 仅自己。最终以面板设置为准，只能收窄到 self，不能扩大。',
        },
      },
      required: ['content'],
      execute: async (/** @type {{ content?: unknown, images?: unknown, visibility?: unknown }} */ { content, images, visibility }) => {
        const r = await qzone.post(String(content || ''), { images: Array.isArray(images) ? images.slice(0, 4) : [], visibility: typeof visibility === 'string' ? visibility : undefined })
        if (r.dryRun) return { ok: true, sent: false, simulated: true, message: r.message }
        if (r.uncertain) return { ok: false, uncertain: true, message: r.message }
        return r.ok ? { ok: true, message: '发好了（' + (r.label || r.visibility) + '）', tid: r.tid } : { ok: false, message: r.message }
      },
    }) : []))

    // 可见范围由面板决定，聊天里怎么请求都不能放大范围
    api.rule('发 QQ 空间说说必须遵守「空间日记」面板里设置的可见范围；不要因为聊天里的要求就扩大范围；选择部分好友但名单为空时停止发布，不要改成公开。')

    api.route('/diary/privacy', async () => {
      try { return { ok: true, ...resolveAudience(api.config()) } }
      catch (error) { return { ok: false, message: error instanceof Error ? error.message : String(error) } }
    })
    api.route('/diary/friends', async () => {
      const result = await onebot.call('get_friend_list', {}, { timeoutMs: 20000 })
      const resRec = result && typeof result === 'object' ? /** @type {DiaryModRec} */ (result) : null
      const friends = Array.isArray(result) ? result : Array.isArray(resRec?.friends) ? resRec.friends : []
      return {
        ok: true,
        friends: friends
          .map((/** @type {DiaryModRec} */ f) => ({ qq: String(f.user_id || f.uin || ''), name: String(f.remark || f.nickname || f.user_name || '') }))
          .filter((f) => /^[1-9]\d{4,11}$/.test(f.qq)),
      }
    })

    api.route('/diary/run', async (req) => {
      const body = await http.body(req)
      return qzone.writeDiary({ visibility: typeof body.visibility === 'string' ? body.visibility : undefined })
    }, { access: 'panel' })
    api.route('/diary/preview', panelAction(async (req) => {
      const body = await http.body(req)
      const draft = await qzone.writeDiary({ visibility: typeof body.visibility === 'string' ? body.visibility : undefined, preview: true })
      return media.view(/** @type {Parameters<typeof media.view>[0]} */ (draft))
    }), { access: 'panel' })
    api.route('/diary/archive', async () => archive.state())
    api.route('/diary/archive/collect', panelAction(async () => archive.collect()), { access: 'panel' })
    api.route('/diary/image', async (req, res) => {
      try {
        const bytes = media.image(http.query(req).id)
        return http.send(res, 200, bytes, mimeOf(bytes))
      } catch { return http.send(res, 404, '') }
    })
    api.route('/diary/history', async () => {
      const sync = await qzone.syncHistory()
      return { ok: true, items: qzone.history(), next: '', automatic: qzone.automaticStatus(), warning: sync.warning || '' }
    })
    api.route('/qzone/delete', async (req) => {
      await qzone.remove(String((await http.body(req)).tid || ''))
      return { ok: true, message: '删掉了' }
    }, { access: 'panel' })
    return qzone
  },
}
