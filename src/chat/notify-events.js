// QQ 通知和戳一戳：记流水、过滤白名单、把戳一戳转成一条消息。
import { blockedGroupTrigger } from '../core/member-filter.js'

const MAX_RECALL_SNIPPET = 80

/**
 * @typedef {{ platform?: string, groupId?: string, userId: string, people: string[], raw?: unknown }} NoticeEvent
 * @typedef {{ groupId?: string, userId: string, chatId: string, raw?: unknown }} PokeEvent
 * @typedef {{ chatId: string, text: string, kind?: string, messageId?: string, operatorId?: string, userId?: string, groupId?: string }} NoticeNote
 * @param {{
 *   getConfig: () => Record<string, unknown> & { ownerQQ?: unknown, chat?: { recallReaction?: string }, allow?: { groups?: unknown[], private?: unknown[] }, platforms?: Record<string, { ownerQQ?: unknown, allow?: { groups?: unknown[], private?: unknown[] } } | undefined> },
 *   channels: { get: (platform: string) => { label?: string, member: (chatId: string, uid: string, opts?: Record<string, unknown>) => Promise<{ card?: string, nickname?: string } | null | undefined>, noticeText: (n: NoticeEvent, ctx: { name: (id: unknown) => string, ownMessage: (id: unknown) => boolean }) => NoticeNote | null } | null | undefined },
 *   logChat: (chatId: string, who: string, text: string) => void,
 *   noticesFor: Map<string, string[]>,
 *   sentIds: Set<string>,
 *   isDisposed: () => boolean,
 *   hooks?: { poke?: (raw: unknown) => Promise<boolean> | boolean } | null,
 *   titleFilter: { shouldIgnore: (ev: { group_id: string, user_id: string }) => Promise<boolean> },
 *   channelOf: (chatId: string) => { member: (chatId: string, uid: string) => Promise<{ card?: string, nickname?: string } | null | undefined>, user: (uid: string) => Promise<{ card?: string, nickname?: string } | null | undefined>, pokeMessage: (poke: PokeEvent, nick: string) => unknown } | null | undefined,
 *   lastPoker: Map<string, string>,
 *   pokeAt: Map<string, number>,
 *   log: { info: (...a: unknown[]) => void },
 *   onMessage: (msg: unknown) => Promise<unknown>,
 *   recallCache?: { take: (chatId: string, messageId: string) => { userId: string, nickname: string, text: string, at: number } | null } | null,
 * }} deps
 */
export function createNotifyEvents({
  getConfig, channels, logChat, noticesFor, sentIds,
  isDisposed, hooks, titleFilter, channelOf, lastPoker, pokeAt, log, onMessage, recallCache = null,
}) {
  /** notice 是连接认出的通知：{ platform, groupId, userId, people, raw }。 @param {NoticeEvent | null | undefined} notice */
  async function onNotice(notice) {
    if (!notice) return
    const cfg = getConfig()
    const platform = notice.platform || 'qq'
    const platformCfg = cfg.platforms?.[platform] || {}
    const allow = platformCfg.allow || cfg.allow || {}
    const owner = String(platformCfg.ownerQQ || cfg.ownerQQ || '')
    const groupId = notice.groupId
    const inAllow = groupId ? (allow.groups || []).map(String).includes(groupId) : (allow.private || []).map(String).includes(notice.userId) || notice.userId === owner
    if (!inAllow) return
    const channel = channels.get(platform)
    if (!channel) return
    /** @type {Map<string, string>} */
    const names = new Map()
    for (const id of notice.people) {
      try {
        const groupChatId = groupId ? `${platform}:group:${groupId}` : ''
        const m = groupId ? await channel.member(groupChatId, id, { timeoutMs: 3000, retries: 0 }) : null
        names.set(id, `${m?.card || m?.nickname || (channel.label || '平台') + ' 用户'}(${id})`)
      } catch { names.set(id, `${channel.label || '平台'} 用户(${id})`) }
    }
    if (isDisposed()) return
    const note = channel.noticeText(notice, { name: (id) => names.get(String(id)) || String(id), ownMessage: (id) => sentIds.has(`${notice.platform}:${id}`) })
    if (!note) return
    if (note.kind === 'recall') {
      const reaction = cfg.chat?.recallReaction === 'ignore' ? 'ignore' : 'tactful'
      if (reaction === 'ignore') return
      const scopeChatId = platform === 'qq' ? note.chatId : `${platform}:${note.chatId}`
      const hit = note.messageId && recallCache ? recallCache.take(scopeChatId, note.messageId) : null
      let promptNote = `${note.text}（未留存原文，不必刻意追问，除非对方自己提起）`
      if (hit && hit.text) {
        const clean = hit.text.replace(/\s+/g, ' ').trim()
        const snippet = clean.length > MAX_RECALL_SNIPPET ? clean.slice(0, MAX_RECALL_SNIPPET - 1) + '…' : clean
        promptNote = `${note.text}（撤回前内容：「${snippet}」；若对方只是轻松口误/打趣可自然轻调侃一句，若是错别字、尴尬或隐私内容则体面装作没看见）`
      }
      // 持久化流水仅记录通用撤回提示，绝不把撤回原文落盘
      logChat(note.chatId, '系统', `【系统】${note.text}`)
      noticesFor.set(note.chatId, [...(noticesFor.get(note.chatId) || []), promptNote].slice(-8))
      return
    }
    logChat(note.chatId, '系统', `【系统】${note.text}`)
    noticesFor.set(note.chatId, [...(noticesFor.get(note.chatId) || []), note.text].slice(-8))
  }

  /** @param {PokeEvent | null | undefined} poke */
  async function onPoke(poke) {
    if (isDisposed() || !poke) return
    if (hooks?.poke) {
      try { if (await hooks.poke(poke.raw || poke)) return } catch {}
    }
    if (isDisposed()) return
    const group = poke.groupId
    const poker = poke.userId
    if (group && blockedGroupTrigger(getConfig(), { kind: 'group', groupId: group, userId: poker })) return
    if (group && await titleFilter.shouldIgnore({ group_id: group, user_id: poker })) return
    if (isDisposed()) return
    const chatId = poke.chatId
    const channel = channelOf(chatId)
    if (!channel) return
    lastPoker.set(chatId, poker)
    if (Date.now() - (pokeAt.get(chatId) || 0) < 20_000) return
    pokeAt.set(chatId, Date.now())
    let nickname = poker
    try {
      const info = group ? await channel.member(chatId, poker) : await channel.user(poker)
      nickname = info?.card || info?.nickname || poker
    } catch {}
    if (isDisposed()) return
    log.info(`${chatId}：${nickname} 戳了戳她`)
    await onMessage(channel.pokeMessage(poke, nickname))
  }

  return { onNotice, onPoke }
}
