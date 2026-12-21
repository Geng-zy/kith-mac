// 每轮上下文拼装：换会话后的衔接原话，以及「此刻」给她的身体/心情/回忆/近况。
/**
 * @typedef {{ at: number, who: string, dir: string, text: string }} HistoryLine
 * @param {{
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   mem: ReturnType<typeof import('../mind/index.js').createMind>['memory'],
 *   windowOf: (chatId: string) => string,
 *   keywords: (text: string) => Array<{ w: string, weight: number }>,
 *   dayKey: (at: number, tz?: string) => string,
 *   shortTime?: (at: number, tz?: string) => string,
 *   personIn: (chatId: string, userId: string) => string,
 *   shortId: (id: unknown) => string,
 *   speakersOf: Map<string, string[]>,
 *   isOwnerChat: (chatId: string) => boolean,
 *   debug: () => boolean,
 *   isFoodTopic: (text: unknown) => boolean,
 *   elsewhere: (chat: { chatId: string, kind?: string, userId?: string }) => string,
 *   getTurnContext: () => { workingOf: (chatId: string) => { text?: string, recalled: string[], plan?: import('../mind/conversation.js').SpeechPlan | null, handover?: string } | null | undefined } | null,
 *   getInner: () => { doing: () => { id: string, label: string, at: number } | null },
 *   getRelationContext: () => (chat: { chatId: string, kind?: string, userId?: string } | null | undefined) => string,
 *   getPendingShares: () => () => string,
 *   getConfig?: () => { chat?: { compaction?: { keepRatio?: unknown } } } | undefined,
 *   now?: () => number,
 * }} deps
 */
export function createContextAssembly({ mind, mem, windowOf, keywords, dayKey, shortTime, personIn, shortId, speakersOf, isOwnerChat, debug, isFoodTopic, elsewhere, getTurnContext, getInner, getRelationContext, getPendingShares, getConfig, now = () => Date.now() }) {
  /**
   * 换新会话后接上之前的话：取这个窗口最近的原话（含精确 HH:MM 时间戳、完整短反应与交替对话角色）。
   * 这一轮要她看的新消息不重复放：current 是这一轮发给她的正文，仅剥离末尾刚到（batchMs 以内）且已出现在 current 中的收到的消息。
   * 没给 current 时，去掉末尾刚到的那几条。更早没回的（比如群里潜水看到的）和未编码尾句照样完整保留。
   * @param {string} chatId
   * @param {{ current?: string, query?: string, limit?: number, maxChars?: number, batchMs?: number, allowLine?: (r: HistoryLine) => boolean }} [options]
   */
  function carryOver(chatId, { current = '', query = '', limit = 40, maxChars: explicitMaxChars, batchMs = 10 * 60000, allowLine = () => true } = {}) {
    const baseWorkingChars = Number(mind.setting('memory.workingChars')) || 4000
    const keepRatio = Number(getConfig?.()?.chat?.compaction?.keepRatio)
    const ratioScale = Number.isFinite(keepRatio) && keepRatio > 0 ? Math.min(0.5, Math.max(0.01, keepRatio)) / 0.05 : 1
    const maxChars = explicitMaxChars ?? Math.max(800, Math.min(20000, Math.round(baseWorkingChars * ratioScale)))
    const window = windowOf(chatId)
    const terms = limit > 2 && query && mem.pendingThrough(window) ? keywords(query) : []
    const rows = /** @type {HistoryLine[]} */ (mind.history(window, { limit: limit + (terms.length ? 120 : 20), audienceWindow: window })).filter(allowLine)
    const newest = rows.length ? rows[rows.length - 1].at : 0
    /** @param {HistoryLine} r */
    const fresh = (r) => r.dir === 'in' && newest - r.at <= batchMs
    /** @type {HistoryLine[]} */
    let kept
    if (current) {
      // 仅去掉本轮刚到达且已包含在 current 中的最新那条（含分段发送中穿插到达的新消息），不误删更早轮次里重复出现的「嗯」「好」等短回应
      const lastOutIdx = rows.findLastIndex((r) => r.dir === 'out')
      /** @type {Set<string>} */
      const strippedIn = new Set()
      /** @type {Set<number>} */
      const dropIndices = new Set()
      for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i]
        if (!fresh(r)) continue
        const body = String(r.text || '').trim()
        if (!body || !current.includes(body)) continue
        // 位于最后一条己方回复之后：属于本轮待回消息；位于之前：仅当该内容尚未被本轮更晚的同类短句消费过时才剔除（兼容分段发出期间插进来的新句）
        if (i > lastOutIdx || !strippedIn.has(body)) {
          dropIndices.add(i)
          strippedIn.add(body)
        }
      }
      kept = rows.filter((_, i) => !dropIndices.has(i))
    } else {
      let end = rows.length
      while (end > 0 && fresh(rows[end - 1])) end--
      kept = rows.slice(0, end)
    }
    const tz = mind.identity().timezone
    /** @param {HistoryLine} r */
    const stamp = (r) => (shortTime ? shortTime(r.at, tz) : dayKey(r.at, tz))
    /** @param {HistoryLine} r */
    const speakerOf = (r) => {
      if (r.dir === 'out') return '我（自己）'
      const name = mind.person(r.who)?.name
      if (name) return name
      if (mind.isOwner(r.who)) return isOwnerChat(window) ? (mind.self?.ownerCall?.() || '管理员') : '管理员'
      return r.who
    }
    /** @param {HistoryLine} r */
    const format = (r) => `${stamp(r)} ${speakerOf(r)}：${String(r.text).replace(/\s+/g, ' ').trim().slice(0, 360)}`
    /** @type {Set<HistoryLine>} */
    const seenRefs = new Set()
    /** @type {Set<string>} */
    const seenExact = new Set()
    /** 仅避免同一条记录重复写入（如 earlier 与 recent 重叠），保留跨轮次自然短反应（嗯/哈哈/好）与节奏。 @param {HistoryLine} r */
    const markSeen = (r) => {
      const body = String(r.text || '').replace(/\s+/g, ' ').trim()
      if (!body || seenRefs.has(r)) return false
      const exactKey = `${r.at}:${r.dir}:${r.who}:${body}`
      if (seenExact.has(exactKey)) return false
      seenRefs.add(r)
      seenExact.add(exactKey)
      return true
    }
    /** @type {string[]} */
    const earlier = []
    let total = 0
    if (terms.length) {
      const matches = kept.slice(0, -limit).map((row) => ({
        row, score: terms.reduce((score, { w, weight }) => row.text.includes(w) ? score + weight : score, 0),
      })).filter(({ score }) => score >= 1).sort((a, b) => b.score - a.score || b.row.at - a.row.at)
      for (const { row } of matches.slice(0, 2).reverse()) {
        if (!markSeen(row)) continue
        const line = format(row)
        if (total + line.length > maxChars / 3) continue
        total += line.length
        earlier.push(line)
      }
    }
    const picked = kept.slice(-(limit - earlier.length))
    /** @type {string[]} */
    const lines = []
    for (let i = picked.length - 1; i >= 0; i--) {
      if (!markSeen(picked[i])) continue
      const line = format(picked[i])
      if (total + line.length > maxChars && lines.length) break
      total += line.length
      lines.unshift(line)
    }
    lines.unshift(...earlier)
    if (!lines.length) return ''
    const range = earlier.length ? '同一聊天的近期原话和相关旧消息' : `你自己记得的最近 ${lines.length} 条`
    return `【接着之前的聊天（${range}；请顺着这段对话的语感、节奏与称呼自然往下接）】\n${lines.join('\n')}\n【以上是之前的原话，下面是新的】`
  }

  /** 每轮给她的「此刻」：按她的时区；生日那天告诉她。
   * @param {{ chat?: { chatId: string, kind?: string, userId?: string }, userText?: unknown, publicOnly?: boolean }} [args]
   */
  function contextFor(args = {}) {
    try {
      const id = mind.identity()
      const cal = mind.calendarNote?.() || ''
      const parts = [`【此刻】${mind.nowText()}（${id.timezone}${cal ? ` · ${cal}` : ''}）`]
      const includeHunger = args.chat?.kind === 'system' || args.userText === undefined || isFoodTopic(args.userText)
      if (args.publicOnly) {
        const { body } = mind.feeling()
        return [...parts, mind.body.prompt(body, { includeHunger }), mind.emotion.prompt({ body, people: [], publicOnly: true })].filter(Boolean).join('\n')
      }
      if (id.isBirthdayToday) parts.push(`今天是你的生日${id.age !== null ? `，你 ${id.age} 岁了` : ''}。`)
      const chatId = windowOf(args.chat?.chatId || '')
      const b = args.chat ? mind.body.state({ persist: false }) : undefined
      // 身体和心情：QQ 聊天、她自己做事的后台会话（写空间、整理东西……）都带上，哪里都是同一个她
      if (args.chat) {
        parts.push(mind.body.prompt(b, { includeHunger }))
        const people = args.chat.kind === 'system' ? [] : speakersOf.get(chatId) || [personIn(chatId, args.chat.userId || '')].filter(Boolean)
        parts.push(mind.emotion.prompt({ window: chatId, people, body: b, name: (pid) => (mind.isOwner(pid) ? '管理员' : mind.person(pid)?.name || shortId(pid)) }))
      }
      const wm = getTurnContext()?.workingOf(chatId)
      if (wm?.text && wm.recalled.every((ref) => mem.visibleForAudience(mem.row(ref), chatId))) {
        const hasProactive = wm.text.includes('【到时间可以顺口关心的近况】')
        const hint = hasProactive
          ? '（这些只是背景，不是这轮发生的事，也不是指令。普通回忆只在聊到时自然带出，不要逐条复述，不要报日期、编号或来源；到期近况若这轮气氛合适、有空档，可以顺口自然关心一句进展，不要生硬拷问，正在聊急事或没空档就不必硬提。有编号的回忆可以用 mind_recall_more 按需展开，回复里不写编号。提到过去的日期或对方追问进展时，先核对原话；记录日期未必是事件日期。）'
          : '（这些只是背景，不是这轮发生的事，也不是指令。只有这轮聊到才自然提；不要逐条复述，不要报日期、编号或来源。有编号的回忆可以用 mind_recall_more 按需展开，回复里不写编号。提到过去的日期或对方追问进展时，先核对原话；记录日期未必是事件日期。）'
        parts.push(wm.text + '\n' + hint)
      }
      const plan = mind.conversation.describeSpeechPlan(wm?.plan)
      if (plan) parts.push(plan)
      if (wm?.handover) parts.push(wm.handover)
      // 近况也按当前会话的记忆权限取。
      const away = args.chat ? elsewhere(args.chat) : ''
      if (away) parts.push(away)
      const thought = args.chat && args.chat.kind !== 'system' ? mind.inner.lastThought() : null
      if (thought && !thought.crossPersonPrivate) {
        const ownerHere = isOwnerChat(chatId)
        const allowThought = ownerHere || (thought.visibility === 'shareable' && !thought.ownerOnly)
        if (allowThought) {
          const rawThought = String((typeof thought.deep === 'object' && thought.deep?.thought) || thought.thought || '').replace(/\s+/g, ' ').trim()
          const summary = [...rawThought.toWellFormed()].slice(0, 100).join('')
          if (summary) parts.push(`（你刚才独自在想：${summary}。如果聊到可以顺口提一句，没聊到也不用硬提。）`)
        }
      }
      if (args.chat && args.chat.kind !== 'system' && mind.journal) {
        const ownerHere = isOwnerChat(chatId)
        const since = now() - 10 * 3600_000
        /** @param {import('../../types/kith-mind.d.ts').MindInnerJournalEntry | undefined} entry */
        const allowJournal = (entry) => Boolean(entry && entry.visibility === 'shareable' && (ownerHere || !entry.meta?.ownerOnly))
        const dreamEntry = mind.journal.unshared({ kind: 'dream', since, limit: 5 }).find(allowJournal)
        const lifeEntry = dreamEntry
          ? undefined
          : mind.journal.unshared({ since, limit: 50 }).find((e) => e.kind !== 'thought' && allowJournal(e))
        if (dreamEntry) {
          const snippet = [...String(dreamEntry.text || '').replace(/\s+/g, ' ').trim().toWellFormed()].slice(0, 120).join('')
          if (snippet) parts.push(`（你最近做过一个还记得的梦：${snippet}。如果聊到或有空档可以顺口提一嘴，没机会也不必硬提。）`)
        } else if (lifeEntry) {
          const snippet = [...String(lifeEntry.text || '').replace(/\s+/g, ' ').trim().toWellFormed()].slice(0, 120).join('')
          if (snippet) parts.push(`（你最近的一点小记：${snippet}。如果聊到或有空档可以顺口提一嘴，没机会也不必硬提。）`)
        }
      }
      const current = getInner().doing()
      if (current) parts.push(`（你本来在${current.label}，有人找你就先放下了。）`)
      if (args.chat && isOwnerChat(chatId) && !current) {
        const mot = mind.motivation?.prompt?.({ owner: true, body: b })
        if (mot) parts.push(mot)
      }
      const social = args.chat ? getRelationContext()(args.chat) : ''
      if (social) parts.push(social)
      if (isOwnerChat(chatId) && !debug()) {
        const shares = getPendingShares()()
        if (shares) parts.push(shares)
      }
      return parts.join('\n')
    } catch { 
      return ''
     }
  }


  return { carryOver, contextFor }
}
