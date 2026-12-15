// 内置模块：Bilibili（扫码登录接入 core.qr、-101 暂停护栏、视频/弹幕/热评/字幕解析、video-understand 视觉复用、截图相册、群分享单队列）。

import { existsSync, mkdirSync, realpathSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { privateChatOf } from '../../channels/ids.js'
import { bool, defineTool, int, str } from '../../tools/tools.js'
import { createBiliAuth } from './auth.js'
import { canonicalVideoUrl, createBiliClient, formatDurationSec } from './client.js'
import { createBiliGallery } from './gallery.js'
import { createBiliShareCoordinator, formatShareSummary } from './share.js'

/** @param {unknown} err */
const errMsg = (err) => (err instanceof Error ? err.message : String(err))

/**
 * 解析本地小模型从候选列表中挑出的视频编号与一句感想。
 * @param {string | null | undefined} raw
 * @param {number} maxIndex
 * @returns {{ index: number, reaction: string } | null}
 */
function parseLocalBiliPick(raw, maxIndex) {
  const text = String(raw || '').trim()
  if (!text || maxIndex < 1) return null
  let idx = -1
  let reaction = ''
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim().replace(/^[-*·]\s*/, '')
    let m
    if ((m = s.match(/^编号[：:]\s*#?(\d+)/))) {
      idx = Number(m[1])
    } else if ((m = s.match(/^感想[：:]\s*(.+)$/))) {
      reaction = m[1].trim()
    }
  }
  if (idx < 1 || idx > maxIndex) {
    const fallbackNum = text.match(/\b(\d+)\b/)
    if (fallbackNum) {
      const n = Number(fallbackNum[1])
      if (n >= 1 && n <= maxIndex) idx = n
    }
  }
  if (idx < 1 || idx > maxIndex) return null
  const cleanReaction = reaction
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/^[「『"“'‘]+|[」』"”'’]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  return { index: idx - 1, reaction: cleanReaction }
}

/**
 * 无本地模型时的确定性启发式打分（按兴趣命中、摘要丰富度与榜单顺位）。
 * @param {{ title: string, desc: string, fromInterest?: string }} video
 * @param {string[]} interests
 * @param {number} rankIndex
 */
function scoreBiliCandidate(video, interests, rankIndex) {
  const hay = `${video.title} ${video.desc}`.toLowerCase()
  let score = 0
  if (video.fromInterest) score += 2
  for (const kw of interests) {
    if (kw && hay.includes(kw.toLowerCase())) score += 3
  }
  if (video.desc) score += 0.5
  return score - rankIndex * 0.01
}

/**
 * @typedef {{
 *   enabled?: boolean,
 *   ownerOnly?: boolean,
 *   allowGroups?: boolean,
 *   shareThrottleSec?: number,
 *   groupQueueLimit?: number,
 *   includeDanmaku?: boolean,
 *   includeComments?: boolean,
 *   includeSubtitles?: boolean,
 *   visualUnderstand?: boolean,
 *   galleryMaxEntries?: number,
 *   pollPausedNotice?: boolean,
 * }} BiliCfg
 * @typedef {{ understand?: (path: string, opts?: Record<string, unknown>) => Promise<{ ok?: boolean, source?: string, summary?: string, framesCount?: number, error?: string }> }} VideoUnderstandExports
 */

export default {
  id: 'bili',
  name: 'Bilibili',
  version: '1.0.0',
  tab: 'bili',
  description: 'B 站扫码登录、视频与字幕/弹幕/热评解析、帧视觉理解、截图相册与群聊单队列分享',
  files: [
    'modules/bili/auth.js',
    'modules/bili/client.js',
    'modules/bili/gallery.js',
    'modules/bili/share.js',
  ],
  /** @param {import('../kith.d.ts').Api} api */
  setup(api) {
    const { hub, http } = api.core
    const clipsDir = api.dataDir('clips')
    mkdirSync(clipsDir, { recursive: true })

    /** @returns {BiliCfg} */
    const biliCfg = () => {
      const cfg = /** @type {{ bili?: BiliCfg }} */ (api.config() || {})
      return cfg.bili && typeof cfg.bili === 'object' ? cfg.bili : {}
    }

    const isModuleEnabled = () => Boolean(biliCfg().enabled)

    const auth = createBiliAuth({
      authFile: api.dataDir('bili-auth.json'),
      log: api.log,
      onPaused: async (reason) => {
        if (biliCfg().pollPausedNotice === false) return
        const cfg = /** @type {{ ownerQQ?: unknown, platforms?: { qq?: { ownerQQ?: unknown } } }} */ (api.config() || {})
        const ownerId = String(cfg.platforms?.qq?.ownerQQ || cfg.ownerQQ || '').trim()
        const target = privateChatOf(ownerId)
        if (!target) return
        await hub.sendText?.(target, `⚠ Bilibili 模块已自动暂停：${reason}`).catch(() => {})
      },
    })
    auth.load()
    const client = createBiliClient({ auth })
    const gallery = createBiliGallery({
      dir: api.dataDir('screenshots'),
      getMaxEntries: () => Number(biliCfg().galleryMaxEntries) || 48,
    })
    const shareCoord = createBiliShareCoordinator({
      getQueueLimit: () => Number(biliCfg().groupQueueLimit) || 1,
      getThrottleSec: () => Math.max(0, Number(biliCfg().shareThrottleSec ?? 60)),
    })

    api.onDispose?.(() => {
      try { api.core.qr?.dispose?.() } catch {}
      shareCoord.reset()
    })

    api.mind?.offer?.({
      id: 'browse',
      label: '逛逛 B 站',
      needs: { fun: 0.65, curiosity: 0.6 },
      effort: 0.08,
      cooldownMinutes: 240,
      available: () => {
        if (!isModuleEnabled()) return 'Bilibili 模块未开启'
        if (auth.isPaused()) return 'Bilibili 模块已暂停'
        const blocked = api.mind?.autonomousBlocked?.('bili')
        if (blocked) return blocked
        return api.mind?.actionBudget?.() ?? true
      },
      async run({ checkpoint, signal }) {
        if (!isModuleEnabled()) return { ok: false, summary: 'Bilibili 模块未开启' }
        if (auth.isPaused()) return { ok: false, summary: 'Bilibili 模块已暂停' }
        const blocked = api.mind?.autonomousBlocked?.('bili')
        if (blocked) return { ok: false, summary: blocked }
        await checkpoint()

        const interests = api.mind?.interests?.() || []
        const recentEntries = api.mind?.journal?.recent?.({ kind: 'bili', limit: 30, days: 7 }) || []
        /** @type {Set<string>} */
        const seenBvids = new Set()
        for (const entry of recentEntries) {
          if (entry.sourceRef) seenBvids.add(String(entry.sourceRef).trim())
          const metaBvid = entry.meta && typeof entry.meta === 'object' ? entry.meta.bvid : ''
          if (typeof metaBvid === 'string' && metaBvid.trim()) seenBvids.add(metaBvid.trim())
        }

        /** @type {Array<{ bvid: string, title: string, author: string, desc: string, url: string, fromInterest?: string }>} */
        const pool = []
        /** @type {Set<string>} */
        const poolSeen = new Set()
        /** @param {Array<{ bvid?: string, title?: string, author?: string, desc?: string, url?: string }>} items @param {string} [fromInterest] */
        const appendCandidates = (items, fromInterest = '') => {
          for (const item of items || []) {
            const bvid = String(item.bvid || '').trim()
            if (!bvid || seenBvids.has(bvid) || poolSeen.has(bvid)) continue
            poolSeen.add(bvid)
            pool.push({
              bvid,
              title: String(item.title || '').trim(),
              author: String(item.author || '').trim(),
              desc: String(item.desc || '').trim(),
              url: String(item.url || canonicalVideoUrl(bvid)).trim(),
              ...(fromInterest ? { fromInterest } : {}),
            })
          }
        }

        if (interests.length) {
          const keyword = interests[recentEntries.length % interests.length]
          try {
            const found = await client.searchVideos({ keyword, pageSize: 8 })
            appendCandidates(found.map((v) => ({ bvid: v.bvid, title: v.title, author: v.author, desc: '', url: v.url })), keyword)
          } catch (error) {
            api.log.debug('[bili] 自主按兴趣搜索失败，回退热门列表：', errMsg(error))
          }
        }
        if (pool.length < 3) {
          try {
            const popular = await client.getPopularVideos({ ps: 12 })
            appendCandidates(popular)
          } catch (error) {
            if (!pool.length) return { ok: false, summary: `逛 B 站获取视频失败：${errMsg(error)}` }
          }
        }
        if (signal?.aborted) return { ok: false, summary: '逛 B 站已取消' }
        if (!pool.length) return { ok: false, summary: '最近没有刷到新的 B 站视频' }

        const shortlist = pool.slice(0, 8)
        /** @type {typeof shortlist[number] | null} */
        let picked = null
        let reaction = ''

        if (typeof api.mind?.localPick === 'function') {
          const system = '你正在空闲时逛 B 站。从候选视频里挑 1 条你最想看的，严格按两行输出：\n编号：<数字>\n感想：<一句简短自然的中文感想，25字以内，不要网址>'
          const interestHint = interests.length ? `你平时的兴趣：${interests.slice(0, 6).join('、')}\n` : ''
          const lines = shortlist.map((v, i) => `${i + 1}. 《${v.title}》${v.author ? `（UP：${v.author}）` : ''}${v.desc ? ` - ${v.desc.slice(0, 60)}` : ''}`)
          const rawPick = await api.mind.localPick(system, `${interestHint}候选视频：\n${lines.join('\n')}`)
          const parsed = parseLocalBiliPick(rawPick, shortlist.length)
          if (parsed) {
            picked = shortlist[parsed.index]
            reaction = parsed.reaction
          }
        }

        if (!picked) {
          let best = shortlist[0]
          let bestScore = -Infinity
          for (let i = 0; i < shortlist.length; i++) {
            const score = scoreBiliCandidate(shortlist[i], interests, i)
            if (score > bestScore) {
              bestScore = score
              best = shortlist[i]
            }
          }
          picked = best
        }

        await checkpoint()
        const hay = `${picked.title} ${picked.desc}`.toLowerCase()
        const matchedInterest = interests.find((kw) => hay.includes(kw.toLowerCase())) || ''
        const highMatch = Boolean(matchedInterest)
        const topicTag = matchedInterest || picked.fromInterest || ''
        const noteText = reaction
          ? `在 B 站刷到《${picked.title}》：${reaction}`
          : topicTag
            ? `在 B 站刷到和「${topicTag}」相关的《${picked.title}》${picked.author ? `（UP：${picked.author}）` : ''}，觉得挺有意思`
            : `在 B 站刷到《${picked.title}》${picked.author ? `（UP：${picked.author}）` : ''}，顺手看了一会儿`

        api.mind?.experience({
          kind: 'seen',
          text: noteText,
          tags: ['B站', '视频', ...(topicTag ? [topicTag] : [])],
          importance: highMatch ? 0.45 : 0.35,
          effort: 0.03,
          emotion: { name: '好奇', intensity: highMatch ? 0.4 : 0.25 },
          meta: { bvid: picked.bvid, title: picked.title, author: picked.author, url: picked.url, platform: 'bilibili' },
          publicSummary: noteText,
        })
        const journalEntry = api.mind?.journal?.add({
          kind: 'bili',
          text: noteText,
          visibility: 'shareable',
          sourceRef: picked.bvid,
          meta: { bvid: picked.bvid, title: picked.title, author: picked.author, url: picked.url, ...(topicTag ? { interest: topicTag } : {}) },
        })
        if (highMatch) {
          await api.mind?.share?.({
            text: noteText,
            url: picked.url,
            hint: '刚在 B 站刷到的合口味视频，聊到合适时可以顺口提一句',
            ...(journalEntry?.id ? { journalId: journalEntry.id } : {}),
          }).catch(() => {})
        }
        return { ok: true, summary: `逛了 B 站，看了《${picked.title}》`, outcome: highMatch ? 0.8 : 0.65 }
      },
    })

    /**
     * 校验内部切片媒体路径仅限本模块 clipsDir，防止任意文件读取。
     * @param {string} rawPath
     */
    function safeInternalClipPath(rawPath) {
      const p = String(rawPath || '').trim()
      if (!p || !existsSync(p)) return ''
      try {
        const root = realpathSync(clipsDir)
        const target = realpathSync(resolve(p))
        return target.startsWith(root + sep) ? target : ''
      } catch {
        return ''
      }
    }

    /**
     * 综合解析 B 站视频（信息、字幕、弹幕、热评，并复用 video-understand 做帧视觉理解 + 封面归档）。
     * @param {{ target: string, page?: number, visual?: boolean, clipPath?: string }} args
     */
    async function inspectVideo({ target, page, visual = true, clipPath = '' }) {
      const parsed = await client.resolveVideoId(target)
      const view = await client.getVideoView({
        ...parsed,
        page: page ?? parsed.page,
      })
      const bc = biliCfg()
      const [subtitlesExcerpt, danmaku, comments] = await Promise.all([
        bc.includeSubtitles !== false ? client.getPlayerSubtitles({ bvid: view.bvid, aid: view.aid, cid: view.cid }) : Promise.resolve(''),
        bc.includeDanmaku !== false ? client.getDanmakuSample({ cid: view.cid, maxCount: 20 }) : Promise.resolve([]),
        bc.includeComments !== false ? client.getHotComments({ aid: view.aid, maxCount: 6 }) : Promise.resolve([]),
      ])

      let savedShot = null
      let coverBuf = /** @type {Buffer | null} */ (null)
      if (view.pic) {
        try {
          const dl = await client.downloadCover(view.pic)
          coverBuf = dl.buf
          savedShot = gallery.saveShot({
            bvid: view.bvid,
            title: view.title,
            page: view.page,
            buf: dl.buf,
            ext: dl.ext,
            source: 'cover',
          })
        } catch (error) {
          api.log.debug('[bili] 下载视频封面失败：', errMsg(error))
        }
      }

      let visualSummary = ''
      const wantVisual = visual && bc.visualUnderstand !== false
      const safeClip = safeInternalClipPath(clipPath)
      const vu = /** @type {VideoUnderstandExports | null} */ (api.use?.('video-understand') || null)
      if (wantVisual && safeClip && vu?.understand) {
        try {
          const vRes = await vu.understand(safeClip, {
            maxFrames: 4,
            prompt: `请概括 B 站视频《${view.title}》（UP主 ${view.owner.name}）的画面重点内容。`,
          })
          if (vRes?.ok && vRes.summary) visualSummary = String(vRes.summary)
        } catch (error) {
          api.log.debug('[bili] video-understand 理解降级：', errMsg(error))
        }
      }

      return {
        view,
        url: canonicalVideoUrl(view.bvid, view.page),
        subtitlesExcerpt,
        danmaku,
        comments,
        visualSummary,
        coverBuf,
        shot: savedShot,
      }
    }

    /** @param {{ kind?: string, chatId: string }} chat @param {string} sessionId */
    function checkChatAccess(chat, sessionId) {
      if (!isModuleEnabled()) return 'Bilibili 模块未开启，请先在面板「Bilibili」开启开关'
      const bc = biliCfg()
      if (chat.kind === 'group' && bc.allowGroups === false) return '当前配置未开放群聊使用 Bilibili 功能'
      if (bc.ownerOnly && !hub.turnSendersAllOwner?.(sessionId)) {
        return '只有管理员能让我操作 Bilibili 功能'
      }
      return ''
    }

    /** @param {{ kind: string, chatId: string }} chat @param {string} sessionId */
    const buildInspectTool = (chat, sessionId) => defineTool({
      name: 'bili_inspect_video',
      description: '解析 Bilibili 视频信息（BV/AV/b23.tv 链接）：获取标题、UP 主、时长、字幕、热门弹幕、热评与可选视觉摘要。',
      properties: {
        target: str('BV 号、AV 号或 B 站视频链接（仅支持官方 B 站域名）'),
        page: int('可选：分 P 序号（默认 1）'),
        visual: bool('可选：是否启用画面视觉理解（默认 true）'),
      },
      required: ['target'],
      execute: async ({ target, page, visual }) => {
        const deny = checkChatAccess(chat, sessionId)
        if (deny) return { ok: false, message: deny }
        try {
          const data = await inspectVideo({
            target: String(target || ''),
            page: page ? Number(page) : undefined,
            visual: visual !== false,
          })
          const summary = formatShareSummary({
            view: data.view,
            visualSummary: data.visualSummary,
            subtitlesExcerpt: data.subtitlesExcerpt,
            danmaku: data.danmaku,
            comments: data.comments,
            privateChat: chat.kind === 'private',
          })
          return {
            ok: true,
            bvid: data.view.bvid,
            url: summary.link,
            title: data.view.title,
            author: data.view.owner.name,
            durationSec: data.view.durationSec,
            shotFile: data.shot?.file || '',
            message: summary.text,
          }
        } catch (error) {
          return { ok: false, message: errMsg(error) }
        }
      },
    })

    /** @param {{ kind: string, chatId: string }} chat @param {string} sessionId */
    const buildSearchTool = (chat, sessionId) => defineTool({
      name: 'bili_search',
      description: '搜索 Bilibili 视频，返回标题、UP 主、时长、播放量与官方链接。',
      properties: {
        keyword: str('搜索关键词'),
        limit: int('可选：返回条数（1–10，默认 5）'),
      },
      required: ['keyword'],
      execute: async ({ keyword, limit }) => {
        const deny = checkChatAccess(chat, sessionId)
        if (deny) return { ok: false, message: deny }
        const q = String(keyword || '').trim()
        if (!q) return { ok: false, message: '想搜索什么关键词？' }
        try {
          const items = await client.searchVideos({ keyword: q, pageSize: Math.max(1, Math.min(10, Number(limit) || 5)) })
          if (!items.length) return { ok: true, items: [], message: `在 B 站没搜到「${q}」相关视频` }
          const lines = items.map((it, i) => `${i + 1}. ${it.title}（UP: ${it.author} · ${it.duration}）\n   ${it.url}`)
          return { ok: true, items, message: `找到 ${items.length} 条结果：\n${lines.join('\n')}` }
        } catch (error) {
          return { ok: false, message: errMsg(error) }
        }
      },
    })

    /** @param {{ kind: string, chatId: string }} chat @param {string} sessionId */
    const buildShareTool = (chat, sessionId) => defineTool({
      name: 'bili_share',
      description: '向当前聊天分享 B 站视频与结构化看点（私聊附完整官方链接与热评；群聊遵守单队列排队与冷却限流防刷屏）。',
      properties: {
        target: str('BV 号、AV 号或 B 站视频链接'),
        note: str('可选：分享推荐语'),
      },
      required: ['target'],
      execute: async ({ target, note }) => {
        const deny = checkChatAccess(chat, sessionId)
        if (deny) return { ok: false, message: deny }
        const cleanTarget = String(target || '').trim()
        if (!cleanTarget) return { ok: false, message: '要分享哪个 B 站视频？' }

        try {
          const outcome = await shareCoord.runScoped(chat, async ({ isLatestBatch }) => {
            const data = await inspectVideo({ target: cleanTarget, visual: true })
            const formatted = formatShareSummary({
              view: data.view,
              note: String(note || '').trim(),
              visualSummary: data.visualSummary,
              subtitlesExcerpt: data.subtitlesExcerpt,
              danmaku: data.danmaku,
              comments: data.comments,
              privateChat: chat.kind === 'private',
            })
            if (!isLatestBatch()) throw new Error('已有更新的分享批次覆盖，取消旧批次发送')
            const canImage = api.can?.(chat.chatId, 'images') !== false
            if (canImage && data.coverBuf && hub.sendSegments) {
              await hub.sendSegments(chat.chatId, [
                { type: 'image', data: { file: 'base64://' + data.coverBuf.toString('base64') } },
                { type: 'text', data: { text: formatted.text } },
              ], `[bili 分享] ${data.view.bvid}`)
            } else {
              await hub.sendText?.(chat.chatId, formatted.text)
            }
            return { bvid: data.view.bvid, url: formatted.link, title: data.view.title }
          })

          if (!outcome.ok) return { ok: false, message: outcome.reason }
          return {
            ok: true,
            ...outcome.result,
            message: `已把《${outcome.result.title}》（${outcome.result.url}）分享到当前会话。`,
          }
        } catch (error) {
          return { ok: false, message: errMsg(error) }
        }
      },
    })

    /** @param {{ kind: string, chatId: string }} chat @param {string} sessionId */
    const buildDynamicTool = (chat, sessionId) => defineTool({
      name: 'bili_dynamic',
      description: '查看已扫码账号的 B 站视频动态（仅管理员可查；遇登录失效或风控自动暂停）。',
      properties: {
        hostMid: str('可选：只看指定 UP 主 UID 的视频动态'),
      },
      required: [],
      execute: async ({ hostMid }) => {
        if (!isModuleEnabled()) return { ok: false, message: 'Bilibili 模块未开启' }
        if (!hub.turnSendersAllOwner?.(sessionId)) return { ok: false, message: '只有管理员能查看已登录账号的 B 站动态' }
        try {
          const feed = await client.getDynamicFeed({ hostMid: String(hostMid || '').trim() })
          if (!feed.items.length) return { ok: true, items: [], message: '最近没有新的 B 站视频动态' }
          const lines = feed.items.map((it, i) => `${i + 1}. ${it.author} ${it.pubAction || '发布了'}《${it.title || '动态'}》${it.url ? `\n   ${it.url}` : ''}`)
          return { ok: true, items: feed.items, message: lines.join('\n') }
        } catch (error) {
          return { ok: false, message: errMsg(error) }
        }
      },
    })

    api.rule(() => (isModuleEnabled()
      ? [
          '- 启用 Bilibili 模块时，你可以用 bili_search 找视频、bili_inspect_video 解析视频看点（含时长/弹幕/热评/字幕）与 bili_share 分享干净官方链接。',
          '- 非法非 B 站网址绝不请求，B 站账号个人动态（bili_dynamic）仅限管理员查询。',
        ]
      : []))

    api.tool(({ chat, sessionId }) => {
      if (!isModuleEnabled() || chat.kind === 'system') return []
      return [
        buildInspectTool(chat, sessionId),
        buildSearchTool(chat, sessionId),
        buildShareTool(chat, sessionId),
        buildDynamicTool(chat, sessionId),
      ]
    })

    /** @type {{ access: 'panel' }} */
    const panelOnly = { access: 'panel' }

    api.route?.('/bili/status', async () => {
      const st = gallery.stats()
      const bc = biliCfg()
      return {
        ok: true,
        active: isModuleEnabled(),
        videoUnderstandReady: Boolean(api.use?.('video-understand')),
        account: auth.publicStatus(),
        shotsCount: st.count,
        maxEntries: st.maxEntries,
        throttleSec: Math.max(0, Number(bc.shareThrottleSec ?? 60)),
        queueLimit: Number(bc.groupQueueLimit) || 1,
      }
    }, panelOnly)

    api.route?.('/bili/qr/start', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '发起扫码只能用 POST 请求' }
      const qrMgr = api.core.qr
      if (!qrMgr) return { ok: false, message: '宿主未挂载 core.qr 扫码管理器' }
      try {
        const session = await auth.startQrLogin({ qrManager: qrMgr })
        return { ok: true, session }
      } catch (error) {
        return { ok: false, message: errMsg(error) }
      }
    }, panelOnly)

    api.route?.('/bili/qr/poll', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '轮询扫码状态只能用 POST 请求' }
      const body = /** @type {Record<string, unknown>} */ (await http?.body?.(req).catch(() => ({})) || {})
      const id = String(body.id || '').trim()
      if (!id) return { ok: false, message: '缺少扫码会话 id' }
      const qrMgr = api.core.qr
      if (!qrMgr) return { ok: false, message: '宿主未挂载 core.qr 扫码管理器' }
      try {
        const session = await qrMgr.poll(id)
        return { ok: true, session, loggedIn: auth.isLoggedIn(), account: auth.publicStatus() }
      } catch (error) {
        return { ok: false, message: errMsg(error) }
      }
    }, panelOnly)

    api.route?.('/bili/qr/cancel', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '取消扫码只能用 POST 请求' }
      const body = /** @type {Record<string, unknown>} */ (await http?.body?.(req).catch(() => ({})) || {})
      const id = String(body.id || '').trim()
      if (!id) return { ok: false, message: '缺少扫码会话 id' }
      try {
        const session = api.core.qr?.cancel?.(id) || null
        return { ok: true, session }
      } catch (error) {
        return { ok: false, message: errMsg(error) }
      }
    }, panelOnly)

    api.route?.('/bili/qr/logout', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '退出登录只能用 POST 请求' }
      try { api.core.qr?.dispose?.() } catch {}
      const account = auth.logout()
      return { ok: true, account, message: '已退出 Bilibili 登录并清除本地 0o600 凭据文件' }
    }, panelOnly)

    api.route?.('/bili/resume', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '恢复巡检只能用 POST 请求' }
      const account = auth.resume()
      return { ok: true, account, message: '已清除 Bilibili 自动暂停状态' }
    }, panelOnly)

    api.route?.('/bili/shots', async (req) => {
      const q = http?.query?.(req) || {}
      return {
        ok: true,
        ...gallery.listShots({
          page: Number(q.page) || 1,
          pageSize: Number(q.pageSize) || 12,
        }),
      }
    }, panelOnly)

    api.route?.('/bili/shot', async (req, res) => {
      const q = http?.query?.(req) || {}
      const hit = gallery.readShot(String(q.file || ''))
      if (!hit) return { ok: false, message: '截图不存在或文件名非法' }
      if (http?.send) {
        http.send(res, 200, hit.buf, hit.mime)
        return undefined
      }
      return { ok: true, bytes: hit.buf.length, mime: hit.mime }
    }, panelOnly)

    api.route?.('/bili/shots/delete', async (req) => {
      if (req?.method !== 'POST') return { ok: false, message: '删除截图只能用 POST 请求' }
      const body = /** @type {Record<string, unknown>} */ (await http?.body?.(req).catch(() => ({})) || {})
      if (body.clearAll === true) {
        const { cleared } = gallery.clearAll()
        return { ok: true, cleared, message: `已清空 ${cleared} 张 B 站截图` }
      }
      const removed = gallery.deleteShot(String(body.file || ''))
      return removed
        ? { ok: true, message: '已删除截图' }
        : { ok: false, message: '截图不存在或文件名非法' }
    }, panelOnly)

    return {
      status: () => ({ active: isModuleEnabled(), account: auth.publicStatus(), gallery: gallery.stats() }),
      inspectVideo,
      client,
      gallery,
      formatDurationSec,
      canonicalVideoUrl,
    }
  },
}
