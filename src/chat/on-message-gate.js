// @ts-check
// 入站消息决策闸：管理员斜杠命令执行、群聊插话/必回决策与心智回复门禁。
// 从 chat/on-message.js 拆出，独立封装门禁与群聊策略计算。

/**
 * @typedef {Record<string, unknown>} DynObj
 * @typedef {import('../../types/kith-chat.d.ts').InboundMessage} InboundMsg
 * @typedef {import('../../types/kith-chat.d.ts').GroupContextEntry} GroupEntry
 * @typedef {import('../../types/kith-chat.d.ts').OnMessageDeps} OnMessageDeps
 */

/**
 * 创建入站门禁与群聊决策器。
 * @param {OnMessageDeps} d
 */
export function createInboundGate(d) {
  const {
    addGroupImages, decideGroupReply, dislikes, getConfig, groupBuf, groupEngaged, groupEngagedRun,
    groupInterjects, groupKey, groupMusts, groupSaid, hooks, isMuted, isOwner, log, logChat,
    memoryScore, mood, onActivity, onCommand, ownerAuthorizationRevision, pending, policyFor,
    random, repliedToBot, sendSegments, sleep, topicRelevance, isDisposed,
  } = /** @type {OnMessageDeps} */ (/** @type {unknown} */ (d))

  /**
   * 管理员命令（/silent /active …）：总开关关着也处理，回复直接发。
   * 返回 `true` 表示已消费并终止后续入站流程。
   * @param {InboundMsg} msg
   * @param {string} ownerRevision
   * @returns {Promise<boolean>}
   */
  async function handleOwnerCommand(msg, ownerRevision) {
    if (!onCommand) return false
    let sensitiveCommand = ''
    const ownerStillCurrent = () => {
      const current = getConfig()
      return isOwner(current, msg.userId, msg.chatId) && ownerAuthorizationRevision(current) === ownerRevision
    }
    try {
      const reply = await onCommand(msg, (name) => {
        sensitiveCommand = '管理员命令 /' + name
        return ownerStillCurrent()
      })
      if (isDisposed() || (sensitiveCommand && !ownerStillCurrent())) return true
      if (reply) {
        log.info(sensitiveCommand || `管理员命令 ${msg.text.trim().slice(0, 30)} → ${reply.split('\n')[0]}`)
        await sendSegments(msg.chatId, [{ type: 'text', data: { text: reply } }], sensitiveCommand || reply.slice(0, 60), {
          force: true, sensitive: Boolean(sensitiveCommand), isCurrent: sensitiveCommand ? ownerStillCurrent : null,
        })
        return true
      }
      return Boolean(sensitiveCommand)
    } catch (error) {
      if (isDisposed() || (sensitiveCommand && !ownerStillCurrent())) return true
      const detail = sensitiveCommand || (error instanceof Error ? error.message : String(error))
      log.warn('执行命令出错：', detail)
      const text = sensitiveCommand ? '命令没执行成功' : '命令没执行成功：' + detail
      await sendSegments(msg.chatId, [{ type: 'text', data: { text } }], '命令出错', {
        force: true, sensitive: Boolean(sensitiveCommand), isCurrent: sensitiveCommand ? ownerStillCurrent : null,
      })
      return true
    }
  }

  /**
   * 群聊接话/必回决策（含语音转写等 2s、心智兴趣、钩子覆盖）。
   * 返回 `{ proceed: true, mode, addressed }` 或 `{ proceed: false }`。
   * @param {InboundMsg} msg
   * @param {{ cfg: DynObj, now: number, groupEntry: GroupEntry, mind: DynObj | null | undefined }} ctx
   * @returns {Promise<{ proceed: boolean, mode?: string, addressed?: boolean }>}
   */
  async function decideGroup(msg, { cfg, now, groupEntry, mind }) {
    const groupCfg = /** @type {{ overrides?: Record<string, DynObj>, ignoreAtOthers?: boolean }} */ (cfg.group || {})
    const pol0 = policyFor(groupCfg, groupCfg.overrides || {}, msg.groupId)
    const key = groupKey(msg.chatId)
    const recentWin = (groupBuf.get(key) || []).filter((x) => now - x.t < pol0.activeWindowSec * 1000).slice(-6)
    const recentTexts = recentWin.map((x) => x.text)
    let memScore = 0
    /** @type {DynObj} */
    let pol
    /** @type {{ chance: number, relevance: number, why: string } | null} */
    let interest = null

    if (typeof mind?.groupInterest === 'function') {
      const gi = /** @type {(o: DynObj) => { chance: number, relevance: number, why: string }} */ (mind.groupInterest)
      interest = gi({ chatId: msg.chatId, texts: recentTexts, speakers: recentWin.map((x) => x.uid) })
      const cap = typeof mind.interjectCap === 'function' ? Number(/** @type {() => unknown} */ (mind.interjectCap)()) || 0 : 0
      const o = groupCfg.overrides?.[String(msg.groupId)] || {}
      const ov = o.interjectChance
      const scale = Number(o.interjectScale) > 0 ? Number(o.interjectScale) : 1
      const chance = ov === 0 ? 0 : ov === 1 ? 1 : Math.min(0.8, interest.chance * scale)
      const mindWake = typeof mind.wakeWords === 'function' ? /** @type {(w: string[]) => string[]} */ (mind.wakeWords)(pol0.wakeWords) : pol0.wakeWords
      pol = { ...pol0, wakeWords: mindWake, interjectChance: chance, minRelevance: 0, maxPerHour: cap > 0 ? cap : Infinity, quietHours: [0, 0] }
      log.debug(`群 ${msg.groupId}：想不想接话 ${Math.round(interest.chance * 100)}%（${interest.why}）`)
    } else {
      pol = { ...pol0, interjectChance: Math.min(1, Number(pol0.interjectChance || 0) * mood().chatty) }
      try { memScore = typeof memoryScore === 'function' ? memoryScore(recentTexts.join(' ')) : 0 } catch {}
    }

    if (groupEntry?.voicePromise) {
      await Promise.race([groupEntry.voicePromise, sleep(2000)])
      if (isDisposed()) return { proceed: false }
      if (groupEntry.voiceText) msg.wakeText = [msg.wakeText, groupEntry.voiceText].filter(Boolean).join(' ')
    }
    const quotedBot = await repliedToBot(msg.replyId, msg)
    if (isDisposed()) return { proceed: false }

    const gbuf = groupBuf.get(key) || []
    const priorMsg = gbuf.length >= 2 ? gbuf[gbuf.length - 2] : null
    const lastBotAt = (groupSaid.get(key) || []).at(-1) || 0
    const decision = decideGroupReply({
      policy: pol,
      relevance: interest ? interest.relevance : topicRelevance(recentTexts, pol0.interests, memScore),
      engagedUntil: groupEngaged.get(key) || 0,
      engagedRun: groupEngagedRun.get(key) || 0,
      mentioned: msg.mentioned,
      atOthers: groupCfg.ignoreAtOthers ? msg.atOthers : false,
      atOthersAny: msg.atOthers,
      repliedToBot: quotedBot,
      lastIsBot: Boolean(lastBotAt && (!priorMsg || lastBotAt > priorMsg.t)),
      fromOwner: isOwner(cfg, msg.userId, msg.chatId),
      text: msg.wakeText,
      now,
      hour: new Date().getHours(),
      recentTimes: gbuf.map((x) => x.t),
      interjectTimes: groupInterjects.get(key) || [],
      botReplyTimes: groupSaid.get(key) || [],
      mustTimes: groupMusts.get(key) || [],
    })
    let addressed = false
    if (decision.mode === 'must') {
      addressed = true
      try { if (typeof mind?.noteAddressed === 'function') mind.noteAddressed(msg) } catch (error) {
        log.debug('心智记录群聊互动失败：', error instanceof Error ? error.message : String(error))
      }
    }
    if (hooks?.groupDecide) {
      try {
        const next = await hooks.groupDecide(decision, { msg, policy: pol, recentTexts, memScore })
        if (next && typeof next === 'object') Object.assign(decision, next)
      } catch (error) {
        log.warn('扩展模块改群聊决定出错：', error instanceof Error ? error.message : String(error))
      }
    }
    if (isDisposed()) return { proceed: false }
    if (!decision.reply) {
      log.debug(`群 ${msg.groupId}：不回（${decision.reason}）`)
      logChat(msg.chatId, msg.nickname, msg.text, msg.userId)
      if (pending.has(msg.chatId)) await addGroupImages(msg, groupEntry)
      return { proceed: false }
    }
    groupEntry.direct = Boolean(msg.messageId && msg.messageId !== '0' && msg.userId && (msg.mentioned || quotedBot))
    log.info(`群 ${msg.groupId}：${decision.reason} → 交给她`)
    return { proceed: true, mode: decision.mode || 'must', addressed }
  }

  /**
   * 心智核心休眠/精力门槛：睡着时谁叫得醒、很累时回不回。
   * @param {InboundMsg} msg
   * @param {{ cfg: DynObj, mind: DynObj | null | undefined, mode: string, groupEntry: GroupEntry | null }} ctx
   */
  function checkMindGate(msg, { cfg, mind, mode, groupEntry }) {
    if (typeof mind?.gate !== 'function') return true
    /** @type {{ reply?: boolean, reason?: string, woke?: boolean } | null} */
    let g = null
    try {
      const gateFn = /** @type {(o: DynObj) => { reply?: boolean, reason?: string, woke?: boolean } | null} */ (mind.gate)
      g = gateFn({
        chatId: msg.chatId,
        kind: msg.kind,
        userId: msg.userId,
        direct: msg.kind === 'private' || mode === 'must',
        explicitlyAddressed: groupEntry?.direct === true || (msg.kind === 'private' && isOwner(cfg, msg.userId, msg.chatId)),
        event: msg,
      })
    } catch (error) {
      log.debug('心智判断回不回失败：', error instanceof Error ? error.message : String(error))
    }
    if (g && !g.reply) {
      log.info(`${msg.chatId}：${g.reason || '她现在不回'}`)
      logChat(msg.chatId, msg.nickname, msg.text, msg.userId)
      return false
    }
    if (g?.woke) log.info(`${msg.chatId}：她被叫醒了`)
    return true
  }

  /**
   * 开关、闭嘴、厌恶静默与扩展接管门禁。返回 `true` 表示继续后续消息处理。
   * @param {InboundMsg} msg
   * @param {{ cfg: DynObj, mind: DynObj | null | undefined }} ctx
   */
  async function checkPreReplyGates(msg, { cfg, mind }) {
    if (!getConfig().enabled) {
      log.info(`总开关关着，收到 ${msg.chatId} 的消息但不处理：${msg.text.slice(0, 30)}`)
      return false
    }
    if (isMuted?.(msg.chatId)) {
      log.debug(`${msg.chatId}：管理员让她闭嘴中，不回`)
      logChat(msg.chatId, msg.nickname, msg.text, msg.userId)
      return false
    }
    const memCfg = /** @type {{ dislikeSilence?: number } | undefined} */ (cfg.memory)
    const dislikeChance = Math.max(0, Math.min(1, Number(typeof mind?.ignoreChance === 'function' ? mind.ignoreChance() : memCfg?.dislikeSilence ?? 0.75) || 0))
    const dislikedBy = typeof mind?.dislikes === 'function' ? /** @type {(u: string, c: string) => boolean} */ (mind.dislikes) : dislikes
    if (dislikeChance > 0 && !isOwner(cfg, msg.userId, msg.chatId) && dislikedBy?.(msg.userId, msg.chatId) && random() < dislikeChance) {
      logChat(msg.chatId, msg.nickname, msg.text, msg.userId)
      onActivity?.({ kind: 'silent', chatId: msg.chatId, text: msg.text, nickname: msg.nickname })
      log.debug(`${msg.chatId}：不想搭理，安静看着`)
      return false
    }
    if (hooks?.message && !msg.recovered) {
      try {
        if (await hooks.message(msg)) {
          if (!isDisposed()) logChat(msg.chatId, msg.nickname, msg.text, msg.userId)
          return false
        }
      } catch (error) {
        log.warn('扩展模块处理消息出错：', error instanceof Error ? error.message : String(error))
      }
    }
    return !isDisposed()
  }

  return { handleOwnerCommand, checkPreReplyGates, decideGroup, checkMindGate }
}
