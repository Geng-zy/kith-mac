// 面板的「杂项接口」：调试对话、通知白名单、托管 FFmpeg、系统表情、bridge 工具、形象图。
// 合并原因：这 6 个文件各 19–50 行、都只被 src/host/routes.js 引用一次（审计 features 区 merge）。
// 守护：test/host-routes.test.js + test/fixtures/host-routes.json 逐条比对路由表。

import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { installManagedFfmpeg, probeFfmpegStatus } from '../core/tools-managed.js'

// 群头衔过滤源和面板调试对话。

/** @param {unknown} error */
const errMsg = (error) => (error instanceof Error ? error.message : String(error))

/**
 * @typedef {import('../../types/kith-core.d.ts').ConfigObject} MiscConfig
 * @param {{
 *   route: (path: string, fn: (req: { method?: string }, res: unknown) => Promise<unknown> | unknown, opts?: Record<string, unknown>) => void,
 *   readBody: (req: unknown, maxBytes?: number) => Promise<Record<string, unknown>>,
 *   getConfig: () => MiscConfig,
 *   hub: {
 *     groupName: (gid: string) => Promise<string>,
 *     titleFilter: { titlesIn: (gids: string[]) => Promise<{ titles: unknown[], failed: string[] }>, clear: () => void },
 *     debugSay: (text: string) => Promise<unknown>,
 *   },
 * }} deps
 */
export function registerDebugRoutes({ route, readBody, getConfig, hub }) {
  // 按群头衔不理：白名单群 + 现有头衔，面板点一个设成过滤那类。
  route('/groups/titles', async () => {
    const gids = (getConfig().allow.groups || []).map(String)
    const groups = await Promise.all(gids.map(async (gid) => ({ groupId: gid, name: await hub.groupName(gid) })))
    if (!gids.length) return { ok: true, groups, titles: [], failed: [] }
    const { titles, failed } = await hub.titleFilter.titlesIn(gids)
    hub.titleFilter.clear()
    return { ok: true, groups, titles, failed, message: failed.length ? `有 ${failed.length} 个群的成员没拉到（她在群里吗？）` : '' }
  })

  // 面板调试对话：走管理员私聊正常链路，但不发 QQ、不写进心智。
  route('/debug/say', async (req) => {
    const b = await readBody(req)
    try { return await hub.debugSay(String(b.text || '')) } catch (error) { return { ok: false, message: errMsg(error) } }
  })
}
// 工作区级「授权/提问」上报开关和聊天秘书记录。

/**
 * @param {{
 *   route: (path: string, fn: (req: unknown) => Promise<unknown>) => void,
 *   readBody: (req: unknown) => Promise<Record<string, unknown>>,
 *   query: (req: unknown) => Record<string, string | undefined>,
 *   getConfig: () => MiscConfig,
 *   setConfig: (cfg: MiscConfig) => unknown,
 *   workspaceList: () => Array<{ path?: string, name?: string, sessionIds?: unknown[] }>,
 *   normalizeWorkspace: (p: string) => string,
 *   hub?: { secretaryLog?: (chatId: string) => unknown[], secretaryStats?: (chatId?: string) => Record<string, unknown> },
 * }} deps
 */
export function registerNoticeRoutes({ route, readBody, query, getConfig, setConfig, workspaceList, normalizeWorkspace, hub }) {
  route('/notice/state', async () => {
    const n = /** @type {{ enabled?: boolean, approval?: boolean, question?: boolean, workspaces?: Record<string, Record<string, unknown>> }} */ (getConfig().notice || {})
    const workspaces = workspaceList().map((w) => {
      const path = String(w?.path || '')
      const o = n.workspaces?.[normalizeWorkspace(path)] || {}
      return {
        path,
        name: String(w?.name || path.split(/[\\/]/).filter(Boolean).pop() || path),
        sessions: Array.isArray(w?.sessionIds) ? w.sessionIds.length : 0,
        approval: typeof o.approval === 'boolean' ? o.approval : n.approval !== false,
        question: typeof o.question === 'boolean' ? o.question : n.question !== false,
      }
    })
    return { ok: true, enabled: n.enabled !== false, approval: n.approval !== false, question: n.question !== false, workspaces }
  })

  route('/notice/toggle', async (req) => {
    const b = await readBody(req)
    const kind = b.kind === 'question' ? 'question' : 'approval'
    const value = b.value !== false
    const notice = structuredClone(/** @type {Record<string, unknown> & { workspaces?: Record<string, Record<string, unknown>> }} */ (getConfig().notice || {}))
    notice.workspaces = notice.workspaces || {}
    const ws = String(b.workspace || '').trim()
    if (ws) {
      if (!ws.startsWith('/')) return { ok: false, message: '工作区要填完整路径' }
      const key = normalizeWorkspace(ws)
      notice.workspaces[key] = { ...(typeof notice.workspaces[key] === 'object' && notice.workspaces[key] ? notice.workspaces[key] : null), [kind]: value }
    } else {
      notice[kind] = value
    }
    setConfig({ ...getConfig(), notice })
    return { ok: true, notice: getConfig().notice }
  })

  route('/chat/secretary', async (req) => {
    const chatId = String(query(req).chatId || '')
    return { ok: true, list: hub?.secretaryLog?.(chatId) || [], stats: hub?.secretaryStats?.(chatId) || {} }
  })
  route('/chat/secretary/export', async () => ({ ok: true, stats: hub?.secretaryStats?.() || {} }))
}
// 托管 FFmpeg 状态探测与一键安装。

/**
 * @param {{
 *   route: (path: string, fn: (req: unknown) => Promise<unknown>) => void,
 *   getConfig: () => MiscConfig,
 * }} deps
 */
export function registerLocalRoutes({ route, getConfig }) {
  route('/local/ffmpeg/status', async () => ({
    ok: true,
    ...probeFfmpegStatus({ configuredPath: String(getConfig().local?.ffmpegPath || '') }),
  }))

  route('/local/ffmpeg/install', async (req) => {
    const httpReq = /** @type {{ method?: string } | undefined} */ (req)
    if (httpReq?.method !== 'POST') return { ok: false, message: '安装 ffmpeg 需要 POST 请求' }
    const res = await installManagedFfmpeg()
    return { ...res, status: probeFfmpegStatus({ configuredPath: String(getConfig().local?.ffmpegPath || '') }) }
  })
}
// 贴表情面板：内置常用 emoji + QQ 网关表情目录（取不到就只用内置）。

const REACT_EMOJIS = [
  { char: '👍', name: '赞', id: '128077' },
  { char: '❤️', name: '爱心', id: '10084' },
  { char: '😂', name: '笑哭', id: '128514' },
  { char: '😭', name: '大哭', id: '128557' },
  { char: '🤔', name: '思考', id: '129300' },
  { char: '😅', name: '冷汗', id: '128517' },
  { char: '😳', name: '脸红', id: '128563' },
  { char: '🥺', name: '委屈', id: '129402' },
  { char: '🎉', name: '庆祝', id: '127881' },
  { char: '🌹', name: '玫瑰', id: '127801' },
  { char: '🍬', name: '糖', id: '127852' },
  { char: '✨', name: '闪', id: '10024' },
  { char: '🔥', name: '火', id: '128293' },
  { char: '🙏', name: '拜托', id: '128591' },
]

/**
 * @param {{ route: (path: string, fn: () => Promise<unknown>) => void, channels: { get: (id: string) => { faceCatalog?: () => Promise<unknown[]> } | null | undefined } }} deps
 */
export function registerFacesRoutes({ route, channels }) {
  route('/panel/faces', async () => {
    const qqChannel = channels.get('qq')
    const faces = qqChannel?.faceCatalog ? await qqChannel.faceCatalog() : []
    return { ok: true, faces, emojis: REACT_EMOJIS }
  })
}
// 联动密钥、示例和带 Bearer 鉴权的开放接口。

/**
 * @param {{
 *   route: (path: string, fn: (req: { method?: string }) => Promise<unknown>, opts?: Record<string, unknown>) => void,
 *   readBody: (req: unknown) => Promise<Record<string, unknown>>,
 *   query: (req: unknown) => Record<string, string | undefined>,
 *   getConfig: () => MiscConfig,
 *   bridge: {
 *     ensureToken: () => string, resetToken: () => string,
 *     examples: (base: string) => Record<string, unknown>,
 *     authorized: (req: unknown) => boolean,
 *     ops: {
 *       info: () => Promise<unknown>, send: (b: Record<string, unknown>) => Promise<unknown>,
 *       think: (b: Record<string, unknown>) => Promise<unknown>, call: (b: Record<string, unknown>) => Promise<unknown>,
 *       events: (q: Record<string, string | undefined>) => Promise<unknown>,
 *     },
 *   },
 * }} deps
 */
export function registerBridgeRoutes({ route, readBody, query, getConfig, bridge }) {
  route('/bridge/token', async () => ({ ok: true, token: getConfig().bridge.http ? bridge.ensureToken() : '' }))
  route('/bridge/token/reset', async (req) => req?.method === 'POST' ? { ok: true, token: bridge.resetToken(), message: '换了新密钥，旧的立刻失效' } : { ok: false, message: '换密钥要用 POST' })
  route('/bridge/examples', async (req) => ({ ok: true, ...bridge.examples(String(query(req).base || 'http://127.0.0.1:端口')) }))

  // 开放接口：都要带密钥；跨机 + 自定义 Host 是正常用法，有自己的 Bearer 鉴权。
  /** @param {string} path @param {(req: { method?: string }) => Promise<unknown>} fn */
  const open = (path, fn) => route('/open' + path, async (req) => {
    if (!bridge.authorized(req)) {
      return { ok: false, code: 401, message: getConfig().bridge.http ? '密钥不对（请求头 Authorization: Bearer 密钥）' : '开放接口没打开（面板「扩展」→ 联动）' }
    }
    return fn(req)
  }, { skipHostCheck: true })
  open('/info', async () => bridge.ops.info())
  open('/send', async (req) => bridge.ops.send(await readBody(req)))
  open('/think', async (req) => bridge.ops.think(await readBody(req)))
  open('/call', async (req) => bridge.ops.call(await readBody(req)))
  open('/events', async (req) => bridge.ops.events(query(req)))
}
// 面板头像、侧栏背景和同步 QQ 头像。

/**
 * @param {{
 *   route: (path: string, fn: (req: unknown, res: unknown) => Promise<unknown> | unknown) => void,
 *   readBody: (req: unknown, maxBytes?: number) => Promise<Record<string, unknown>>,
 *   send: (res: unknown, code: number, body: unknown, type?: string) => unknown,
 *   avatarFile: () => string, avatarInfo: () => unknown,
 *   dataDir: () => string, root: string, mimeOf: (buf: Buffer) => string,
 *   log: { info: (...a: unknown[]) => void },
 *   onebot: { call: (action: string, params: Record<string, unknown>, opts?: Record<string, unknown>) => Promise<unknown> },
 *   ensureDir: (d: string) => void,
 * }} deps
 */
export function registerAvatarRoutes({
  route, readBody, send, avatarFile, avatarInfo, dataDir, root, mimeOf, log, onebot, ensureDir,
}) {
  route('/avatar', async (_req, res) => {
    if (existsSync(avatarFile())) {
      const buf = readFileSync(avatarFile())
      return send(res, 200, buf, mimeOf(buf))
    }
    const p = join(root, 'assets', 'dafeiyu.jpg')
    if (!existsSync(p)) return send(res, 404, '')
    send(res, 200, readFileSync(p), 'image/jpeg')
  })

  route('/panel/sea', (_req, res) => {
    const file = join(root, 'assets', 'panel-sea.jpg')
    if (!existsSync(file)) return send(res, 404, '')
    send(res, 200, readFileSync(file), 'image/jpeg')
  })

  route('/avatar/upload', async (req) => {
    const b = await readBody(req, 8 * 1024 * 1024)
    const buf = Buffer.from(String(b.data || '').replace(/^data:[^,]+,/, ''), 'base64')
    if (!buf.length || buf.length > 5 * 1024 * 1024) return { ok: false, message: '图片太大（最多 5MB）或是空的' }
    if (!mimeOf(buf).startsWith('image/')) return { ok: false, message: '只支持 PNG、JPG、GIF、WebP 图片' }
    ensureDir(dataDir())
    writeFileSync(avatarFile(), buf)
    log.info('换了面板头像')
    return { ok: true, message: '头像换好了', avatar: avatarInfo() }
  })

  route('/avatar/reset', async () => {
    try { unlinkSync(avatarFile()) } catch {}
    return { ok: true, message: '恢复成默认头像了', avatar: avatarInfo() }
  })

  route('/avatar/sync-qq', async () => {
    const buf = existsSync(avatarFile()) ? readFileSync(avatarFile()) : readFileSync(join(root, 'assets', 'dafeiyu.jpg'))
    try {
      await onebot.call('set_qq_avatar', { file: 'base64://' + buf.toString('base64') })
      return { ok: true, message: '已经设成机器人号的 QQ 头像' }
    } catch (error) {
      return { ok: false, message: 'QQ 头像没换成：' + errMsg(error) }
    }
  })
}

// 平台状态与 QQ 连接测试路由；只做查询/重连，不启动或停止通道。

/**
 * @param {{
 *   route: (path: string, fn: () => Promise<unknown>) => void,
 *   channels: { status: () => unknown },
 *   qq: { diagnose: () => Promise<unknown>, reconnect: () => Promise<unknown> },
 *   onebot: { call: (action: string, params: Record<string, unknown>, opts?: Record<string, unknown>) => Promise<Record<string, unknown>> },
 *   getConfig: () => MiscConfig,
 * }} deps
 */
export function registerPlatformRoutes({ route, channels, qq, onebot, getConfig }) {
  route('/platforms', async () => ({ ok: true, list: channels.status() }))
  route('/platforms/qq/diagnose', async () => qq.diagnose())
  route('/platforms/qq/reconnect', async () => qq.reconnect())
  // 一键诊断：顺着 OrbStack → SnowLuma 容器 → 端口 → 连上 → 登录的号 → 在线 一项项看
  route('/onebot/diagnose', async () => qq.diagnose())
  route('/onebot/reconnect', async () => qq.reconnect())
  route('/onebot/test', async () => {
    try {
      const info = await onebot.call('get_login_info', {}, { timeoutMs: 8000 })
      const uin = String(info?.user_id ?? '')
      const cfg = getConfig()
      const botQQ = String(cfg.platforms?.qq?.botQQ || cfg.botQQ || '')
      return { ok: uin === botQQ, message: uin === botQQ ? `连上了：${info.nickname}（${uin}）` : `连上的是 ${uin}，不是机器人号 ${botQQ}！`, info }
    } catch (error) {
      return { ok: false, message: errMsg(error) }
    }
  })
}
// 发送自测和聊天会话重置路由。

/**
 * @param {{
 *   route: (path: string, fn: (req: { method?: string }) => Promise<unknown>) => void,
 *   getConfig: () => MiscConfig,
 *   backgroundText: (chatId: string, text: string, label: string, opts: Record<string, unknown>) => Promise<{ queued?: boolean, simulated?: boolean } | null | undefined>,
 *   hub: { resetSessions: () => Promise<{ archived: number, retained: number, failed: number }> },
 * }} deps
 */
export function registerSessionRoutes({ route, getConfig, backgroundText, hub }) {
  route('/test-send', async (req) => {
    if (req.method !== 'POST') return { ok: false, message: '请从面板发起发送测试' }
    const cfg = getConfig()
    if (!cfg.enabled) return { ok: false, message: '先打开总开关' }
    if (cfg.debug) return { ok: false, message: '现在是调试模式，先回到正式模式再测' }
    if (cfg.dryRun) return { ok: false, message: '现在是试运行，先关掉试运行再测' }
    const ownerQQ = String(cfg.platforms?.qq?.ownerQQ || cfg.ownerQQ || '')
    if (!ownerQQ) return { ok: false, message: '先填写管理员 QQ 号' }
    const r = await backgroundText(`qq:private:${ownerQQ}`, '【Kith 自测】大肥鱼到此一游～', '自测', { allowQueue: false, system: true })
    return r && !r.queued && !r.simulated ? { ok: true, message: '发给管理员了，去 QQ 看看' } : { ok: false, message: '未确认送达，请查看日志' }
  })

  route('/sessions/reset', async () => {
    const result = await hub.resetSessions()
    const { archived, retained, failed } = result
    if (!archived && !retained && !failed) return { ok: true, ...result, message: '本来就没有聊天会话' }
    const notes = [`归档了 ${archived} 个聊天会话`]
    if (retained) notes.push(`为保留工作树留下 ${retained} 个旧会话`)
    if (failed) notes.push(`${failed} 个会话归档失败，旧会话仍可查看`)
    return { ok: true, ...result, message: notes.join('，') + '。下一条消息起她会重新开始。' }
  })
}

// 人格列表/读取/保存/删除/切换和 AI 润色。

/**
 * @param {{
 *   route: (path: string, fn: (req: unknown) => Promise<unknown>) => void,
 *   readBody: (req: unknown) => Promise<Record<string, unknown>>,
 *   query: (req: unknown) => Record<string, string | undefined>,
 *   getConfig: () => MiscConfig,
 *   setConfig: (cfg: MiscConfig) => unknown,
 *   listPersonas: () => unknown,
 *   readPersona: (id: unknown) => unknown,
 *   savePersona: (id: unknown, b: Record<string, unknown>) => unknown,
 *   deletePersona: (id: unknown) => unknown,
 *   getMind: () => { syncPersona: (by: string, reason: string) => void } | null | undefined,
 *   askModel: (ctx: unknown, opts: Record<string, unknown>) => Promise<string>,
 *   ctx: unknown,
 *   log: { info: (...a: unknown[]) => void },
 * }} deps
 */
export function registerPersonaRoutes({
  route, readBody, query, getConfig, setConfig, listPersonas, readPersona, savePersona, deletePersona,
  getMind, askModel, ctx, log,
}) {
  route('/personas', async () => ({ ok: true, list: listPersonas(), current: getConfig().persona.current }))
  route('/persona/get', async (req) => {
    const p = readPersona(query(req).id)
    return p ? { ok: true, persona: p } : { ok: false, message: '没有这个人格' }
  })
  route('/persona/save', async (req) => {
    const b = await readBody(req)
    const p = savePersona(b.id, b)
    if (b.id === getConfig().persona.current) getMind()?.syncPersona('owner', '在面板里改了人格卡')
    return { ok: true, persona: p, message: '人格已保存，下一轮起生效' }
  })
  route('/persona/delete', async (req) => {
    const b = await readBody(req)
    if (b.id === getConfig().persona.current) return { ok: false, message: '正在用的人格不能删' }
    deletePersona(b.id)
    return { ok: true, list: listPersonas() }
  })
  route('/persona/use', async (req) => {
    const b = await readBody(req)
    const id = String(b.id || '')
    if (!readPersona(id)) return { ok: false, message: '没有这个人格' }
    setConfig({ ...getConfig(), persona: { current: id } })
    getMind()?.syncPersona('owner', `在面板里换成人格「${id}」`)
    log.info(`切换人格 → ${id}`)
    return { ok: true, current: id, message: '切换好了，下一轮回复起生效' }
  })

  // 人格页「AI 润色」：只改面板上这一节的文字，不保存。
  route('/persona/polish', async (req) => {
    const b = await readBody(req)
    const title = String(b.title || '').slice(0, 30) || '开场（她是谁）'
    const text = String(b.text || '').slice(0, 4000)
    const others = (Array.isArray(b.others) ? b.others : []).map((x) => String(x).slice(0, 30)).slice(0, 20)
    const system = '你在帮人改一个 QQ 聊天角色的人设。人设按【标题】分节，你一次只改其中一节。' +
      '只输出这一节改好后的正文：不要写标题，不要加粗、不要 Markdown 标题，不要任何解释。原来是「- 」开头的条目就继续用条目，一条一行、短句。'
    const ask = [
      `角色：${String(b.name || '她').slice(0, 30)}`,
      `要改的这一节：${title}`,
      `人设里另外几节：${others.join('、') || '无'}（只是让你知道还有哪些，别把它们的内容写进这一节）`,
      text.trim()
        ? '要求：保留原来的设定和事实，不编新的身份信息；说得更具体、更像真人；删掉重复和空话；长度别超过原来的 1.5 倍。'
        : '要求：这一节还是空的，按这个角色和这一节的标题写 4 到 8 条。',
      text.trim() ? `原文：\n${text}` : '',
    ].filter(Boolean).join('\n')
    try {
      const out = String(await askModel(ctx, { cfg: getConfig(), module: 'persona', system, text: ask, maxTokens: 1500, temperature: 0.6 }) || '')
        .replace(/^```[a-z]*\n?|\n?```$/g, '').replace(new RegExp('^【' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '】\\s*'), '').trim()
      return out ? { ok: true, text: out } : { ok: false, message: '模型没给出内容，再试一次' }
    } catch (error) {
      return { ok: false, message: '润色没成功：' + errMsg(error) }
    }
  })
}

/** 面板杂项 + 平台/会话/人格接口的统一入口（顺序与拆分前 routes.js 的调用顺序一致）。
 * @param {Parameters<typeof registerDebugRoutes>[0] & Parameters<typeof registerNoticeRoutes>[0] & Parameters<typeof registerLocalRoutes>[0] & Parameters<typeof registerFacesRoutes>[0] & Parameters<typeof registerBridgeRoutes>[0] & Parameters<typeof registerAvatarRoutes>[0] & Parameters<typeof registerPlatformRoutes>[0] & Parameters<typeof registerSessionRoutes>[0] & Parameters<typeof registerPersonaRoutes>[0]} d
 */
export function registerMiscRoutes(d) {
  registerDebugRoutes({ route: d.route, readBody: d.readBody, getConfig: d.getConfig, hub: d.hub })
  registerNoticeRoutes({
    route: d.route, readBody: d.readBody, query: d.query, getConfig: d.getConfig, setConfig: d.setConfig,
    workspaceList: d.workspaceList, normalizeWorkspace: d.normalizeWorkspace, hub: d.hub,
  })
  registerLocalRoutes({ route: d.route, getConfig: d.getConfig })
  registerFacesRoutes({ route: d.route, channels: d.channels })
  registerBridgeRoutes({ route: d.route, readBody: d.readBody, query: d.query, getConfig: d.getConfig, bridge: d.bridge })
  registerAvatarRoutes({
    route: d.route, readBody: d.readBody, send: d.send, avatarFile: d.avatarFile, avatarInfo: d.avatarInfo,
    dataDir: d.dataDir, root: d.root, mimeOf: d.mimeOf, log: d.log, onebot: d.onebot, ensureDir: d.ensureDir,
  })
  registerPlatformRoutes({ route: d.route, channels: d.channels, qq: d.qq, onebot: d.onebot, getConfig: d.getConfig })
  registerSessionRoutes({ route: d.route, getConfig: d.getConfig, backgroundText: d.backgroundText, hub: d.hub })
  registerPersonaRoutes({
    route: d.route, readBody: d.readBody, query: d.query, getConfig: d.getConfig, setConfig: d.setConfig,
    listPersonas: d.listPersonas, readPersona: d.readPersona, savePersona: d.savePersona,
    deletePersona: d.deletePersona, getMind: d.getMind, askModel: d.askModel, ctx: d.ctx, log: d.log,
  })
}
