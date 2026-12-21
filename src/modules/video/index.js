// 内置模块：生视频（支持 MiniMax Hailuo 与通用自定义异步 HTTP）。
// 特性：生成前显式确认防误扣费、可选提示词扩写、生成后复用 video-understand 做 4 帧 VLM 质量自检。
// 工具：注册 generate_video，同时保留 qq_generate_video 兼容别名。

import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { defineTool, str } from '../../tools/tools.js'
import { isOwner } from '../../core/access.js'
import { ownerOrFree, freeWill } from '../../chat/access.js'
import { createVideoConfirmGate } from './confirm.js'
import { createVideoProviders, expandVideoPrompt } from './providers.js'

/** @param {unknown} error */
const errMsg = (error) => (error instanceof Error ? error.message : String(error))

/** 视频后端返回值统一成文件路径：字符串或 { file }。
 * @param {unknown} r
 */
export const videoFile = (r) => String(typeof r === 'string' ? r : (r && typeof r === 'object' && 'file' in r ? r.file : '') || '').trim()

/**
 * @typedef {{
 *   provider?: 'minimax' | 'custom' | string,
 *   confirmBeforeGenerate?: boolean,
 *   expandPrompt?: boolean,
 *   selfCheck?: boolean,
 *   minimax?: { baseUrl?: string, apiKey?: string, model?: string, duration?: number, resolution?: string },
 *   custom?: Record<string, unknown>,
 * }} VideoCfg
 * @typedef {{
 *   ok: boolean,
 *   source?: string,
 *   summary?: string,
 *   error?: string,
 * }} VideoSelfCheckSummary
 */

export default {
  id: 'video',
  name: '生视频',
  version: '1.1.0',
  tab: 'video',
  description: '多后端视频生成（MiniMax / 自定义 HTTP），支持生成前确认与 4 帧质量自检',
  /** @param {import('../../../types/kith-features.d.ts').FeatureApi} api @param {{ providers?: ReturnType<typeof createVideoProviders> }} [deps] */
  setup(api, deps = {}) {
    const { hub } = api.core
    let running = false
    const lifetime = new AbortController()
    const isCurrent = () => !lifetime.signal.aborted
    const outDir = api.dataDir?.('generated') || join(tmpdir(), 'kith-video-out')
    const providers = deps.providers || createVideoProviders({ outDir })
    const confirmGate = createVideoConfirmGate()
    /** @type {{ provider: string, prompt: string, file?: string, ok?: boolean, error?: string, at: number, selfCheck?: VideoSelfCheckSummary | null } | null} */
    let lastJob = null

    /** @returns {VideoCfg} */
    const videoCfg = () => {
      const cfg = api.config?.() || {}
      const raw = cfg.video
      return raw && typeof raw === 'object' ? /** @type {VideoCfg} */ (raw) : {}
    }

    /** @returns {'minimax' | 'custom'} */
    const activeProvider = () => (String(videoCfg().provider || 'minimax') === 'custom' ? 'custom' : 'minimax')

    const backendActive = () => {
      const p = activeProvider()
      if (p === 'custom') return Boolean(String(videoCfg().custom?.createUrl || '').trim())
      return Boolean(String(videoCfg().minimax?.apiKey || '').trim())
    }

    /** @param {VideoCfg} vc */
    const requiresConfirm = (vc) => vc.confirmBeforeGenerate !== false

    // 平台发不了文件/视频时不接任务：避免生成十几分钟后才发现发不出去。
    /** @param {import('../../../types/kith-features.d.ts').Chat} [chat] */
    const canDeliver = (chat) => {
      try { return !chat?.chatId || api.core.channels?.of?.(chat.chatId)?.caps?.files !== false } catch { return true }
    }
    api.onDispose?.(() => {
      confirmGate.clear()
      lifetime.abort(new Error('生视频模块已关闭'))
    })

    /** @param {string} chatId @param {string} file */
    async function deliver(chatId, file) {
      let receipt
      try {
        receipt = await hub.sendSegments?.(chatId, [{ type: 'video', data: { file: pathToFileURL(file).href } }], '[视频]', { throwOnError: true, timeoutMs: 120_000, isCurrent })
      } catch (error) {
        if (!isCurrent()) return
        if (error && typeof error === 'object' && 'uncertain' in error && error.uncertain) throw new Error('视频已生成，可能已发出，网关没有确认')
        api.log.warn('按视频发送失败，改发文件：', errMsg(error))
        try { receipt = await hub.sendFile?.(chatId, file) }
        catch (uploadError) { throw new Error('视频已生成，文件发送未确认：' + errMsg(uploadError)) }
      }
      if (!receipt && isCurrent()) throw new Error('视频已生成，未确认送达')
    }

    /** @param {string} file @param {string} prompt @returns {Promise<VideoSelfCheckSummary | null>} */
    async function runSelfCheck(file, prompt) {
      const vc = videoCfg()
      if (vc.selfCheck === false) return null
      const vu = /** @type {{ understand?: (p: string, o?: Record<string, unknown>) => Promise<{ ok?: boolean, source?: string, summary?: string, error?: string }> } | null | undefined} */ (api.use?.('video-understand'))
      if (!vu || typeof vu.understand !== 'function') return null
      try {
        const res = await vu.understand(file, {
          mode: 'vlm',
          maxFrames: 4,
          prompt: `这是根据提示词「${prompt.slice(0, 120)}」生成的视频 4 帧抽样，请简要评估画面是否符合预期、有无明显畸变或黑屏：`,
        })
        return { ok: Boolean(res?.ok), source: res?.source, summary: res?.summary, error: res?.error }
      } catch (error) {
        return { ok: false, error: errMsg(error) }
      }
    }

    /** @param {string} chatId @param {{ prompt: string, seconds?: number, expand?: boolean }} args */
    async function generate(chatId, args) {
      running = true
      const vc = videoCfg()
      const p = activeProvider()
      try {
        const finalPrompt = (vc.expandPrompt || args.expand)
          ? await expandVideoPrompt(args.prompt, typeof api.ask === 'function' ? (o) => api.ask(o) : undefined)
          : args.prompt
        const file = videoFile(await providers.generate({ ...vc, provider: p }, { prompt: finalPrompt, seconds: args.seconds, signal: lifetime.signal }))
        if (!isCurrent()) return
        if (!file) throw new Error('视频后端没有返回视频文件')
        const selfCheck = await runSelfCheck(file, finalPrompt)
        if (!isCurrent()) return
        lastJob = { provider: p, prompt: finalPrompt, file, ok: true, at: Date.now(), selfCheck }
        await deliver(chatId, file)
      } catch (error) {
        lastJob = { provider: p, prompt: args.prompt, ok: false, error: errMsg(error), at: Date.now(), selfCheck: null }
        if (isCurrent()) await hub.sendText?.(chatId, `视频任务：${errMsg(error).slice(0, 200)}`).catch(() => {})
      } finally {
        running = false
      }
    }

    // 用户回复「确认生成」/「取消生成」放行待确认的生视频请求（校验发起者与管理员权限）
    const isAuthorizedOwner = (/** @type {unknown} */ uid, /** @type {unknown} */ chatId) => (
      (typeof api.isOwner === 'function' ? Boolean(api.isOwner(/** @type {string | number} */ (uid))) : false)
      || isOwner(api.config(), uid, chatId)
    )
    api.on?.('message', async (/** @type {{ chatId?: string, userId?: string, text?: string }} */ msg) => {
      if (!msg?.chatId || !msg.text) return
      const decision = confirmGate.consumeReply(String(msg.chatId), String(msg.userId || ''), String(msg.text), {
        isOwner: (uid, cid) => isAuthorizedOwner(uid, cid),
      })
      if (!decision) return
      if (decision.action === 'cancel') {
        await hub.sendText?.(decision.item.chatId, '好的，这次视频生成已经取消。').catch(() => {})
        return true
      }
      if (!isCurrent()) return true
      if (running) {
        await hub.sendText?.(decision.item.chatId, '上一段视频还在生成中，等它完成再发起下一段。').catch(() => {})
        return true
      }
      await hub.sendText?.(decision.item.chatId, '已确认，开始生成视频，做好后会自动发到这里。').catch(() => {})
      generate(decision.item.chatId, {
        prompt: decision.item.prompt,
        seconds: decision.item.seconds,
        expand: decision.item.expand,
      }).catch(() => {})
      return true
    })

    /** @type {{ access: 'panel' }} */
    const panelOnly = { access: 'panel' }

    api.route?.('/video/status', async () => ({
      ok: true,
      provider: activeProvider(),
      active: backendActive(),
      running,
      pending: confirmGate.list(),
      lastJob,
      understandReady: Boolean(api.use?.('video-understand')),
    }), panelOnly)

    api.route?.('/video/test', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '测试接口只能用 POST 请求' }
      const body = /** @type {Record<string, unknown>} */ (await api.core.http?.body?.(req).catch(() => ({})) || {})
      const rawDraft = body.video && typeof body.video === 'object' ? /** @type {VideoCfg} */ (body.video) : null
      const current = videoCfg()
      const normEndpoint = (/** @type {unknown} */ u) => String(u || '').trim().replace(/\/+$/, '')
      const mmChanged = normEndpoint(rawDraft?.minimax?.baseUrl ?? current.minimax?.baseUrl) !== normEndpoint(current.minimax?.baseUrl || 'https://api.minimax.io')
      const cuChanged = normEndpoint(rawDraft?.custom?.createUrl ?? current.custom?.createUrl) !== normEndpoint(current.custom?.createUrl)
      const effective = rawDraft ? {
        ...current,
        ...rawDraft,
        minimax: {
          ...current.minimax,
          ...rawDraft.minimax,
          apiKey: String(rawDraft.minimax?.apiKey || (mmChanged ? '' : current.minimax?.apiKey) || '').trim(),
        },
        custom: {
          ...current.custom,
          ...rawDraft.custom,
          apiKey: String(rawDraft.custom?.apiKey || (cuChanged ? '' : current.custom?.apiKey) || '').trim(),
        },
      } : current
      const p = String(effective.provider || 'minimax') === 'custom' ? 'custom' : 'minimax'
      return providers.testConnectivity({ ...effective, provider: p })
    }, panelOnly)

    api.route?.('/video/confirm', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '确认接口只能用 POST 请求' }
      const body = /** @type {Record<string, unknown>} */ (await api.core.http?.body?.(req).catch(() => ({})) || {})
      const id = String(body.id || '').trim()
      const action = body.action === 'cancel' ? 'cancel' : 'confirm'
      if (!id) return { ok: false, message: '缺少确认单号 id' }
      if (action === 'cancel') {
        const cancelled = confirmGate.cancelById(id)
        return cancelled ? { ok: true, message: '已取消待确认的视频生成任务' } : { ok: false, message: '待确认任务不存在或已过期' }
      }
      if (running) return { ok: false, message: '已有视频正在生成，请稍后再试' }
      const item = confirmGate.confirmById(id, { allowPanel: true })
      if (!item) return { ok: false, message: '待确认任务不存在或已过期' }
      generate(item.chatId, { prompt: item.prompt, seconds: item.seconds, expand: item.expand }).catch(() => {})
      return { ok: true, message: '已在后台启动视频生成' }
    }, panelOnly)

    api.rule(() => (backendActive()
      ? [
          '- 你能用 generate_video（兼容 qq_generate_video）生成视频，'
          + (freeWill(api.config()) ? '想做就做（别人让你做，做不做你自己定）。' : '只有管理员让你做时才用。')
          + '远程视频生成需要几分钟并可能产生费用，需确认后在后台完成并自动发送，不用重复调用。',
        ]
      : []))

    /** @param {string} name @param {import('../../../types/kith-features.d.ts').Chat} chat @param {string} sessionId */
    const buildTool = (name, chat, sessionId) => (backendActive() && chat.kind !== 'system' && canDeliver(chat)
      ? /** @type {import('../../../types/kith-features.d.ts').Tool} */ (defineTool({
        name,
        description: '生成一段视频，做好后自动发到当前聊天。开始前先告诉对方要等。' + (freeWill(api.config()) ? '做不做你自己定。' : '只有管理员让你做时才用。'),
        properties: {
          prompt: str('视频内容描述'),
          seconds: str('可选：时长（秒，远程一般为 6 或 10）'),
          expand: str('可选：是否扩写提示词（true/false）'),
        },
        required: ['prompt'],
        execute: async ({ prompt, seconds, expand }) => {
          const allOwnerTurn = Boolean(hub.turnSendersAllOwner?.(sessionId))
          if (!ownerOrFree(api.config(), allOwnerTurn)) return { ok: false, message: '只有管理员能让我生成视频' }
          const text = String(prompt || '').trim()
          if (!text) return { ok: false, message: '要生成什么内容？' }
          if (!isCurrent()) return { ok: false, message: '生视频模块已关闭' }
          if (!canDeliver(chat)) return { ok: false, message: '这个平台发不了视频' }
          if (running) return { ok: false, message: '上一段视频还在生成，等它好了再说' }

          const vc = videoCfg()
          const p = activeProvider()
          const secNum = Number(seconds) || undefined
          const expandFlag = expand === true || expand === 'true'
          if (requiresConfirm(vc)) {
            const turnList = typeof hub.turnSenders === 'function'
              ? [...new Set((hub.turnSenders(sessionId) || []).map(String).filter(Boolean))]
              : []
            if (chat.kind === 'group' && turnList.length > 1) {
              return { ok: false, message: '这一轮有多位成员同时发言，无法唯一绑定计费确认人，请单独发起请求' }
            }
            const senderId = turnList[0] || (chat.kind !== 'group' ? String(chat.userId || '').trim() : '')
            if (!senderId) {
              return { ok: false, message: '无法识别本轮发起人身份，已拒绝创建远程计费确认单' }
            }
            const item = confirmGate.create({
              chatId: chat.chatId,
              userId: senderId,
              ownerOnly: !freeWill(api.config()),
              prompt: text,
              seconds: secNum,
              expand: expandFlag,
              provider: p,
            })
            return {
              ok: true,
              needsConfirm: true,
              message: `本次使用「${p}」生成视频前需要确认（5 分钟内有效）。请让发起人在聊天中直接回复「确认」或「确认生成」，回复「取消」可放弃（单号 ${item.id}）。`,
            }
          }

          generate(chat.chatId, { prompt: text, seconds: secNum, expand: expandFlag }).catch(() => {})
          return { ok: true, message: '开始生成了，做好会自动发到这里。告诉对方要等一阵子，这一轮不用再发视频。' }
        },
      }))
      : [])

    api.tool(({ chat, sessionId }) => buildTool('generate_video', chat, sessionId))
  },
}
