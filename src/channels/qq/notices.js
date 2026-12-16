// QQ 通知事件翻成她能看懂的一句话。字段按 SnowLuma 的事件来；这里只管翻译，要不要记由中枢决定。

/**
 * @typedef {{
 *   chatId: string,
 *   text: string,
 *   kind?: 'recall',
 *   messageId?: string,
 *   operatorId?: string,
 *   userId?: string,
 *   groupId?: string,
 * }} NoticeTextResult
 * @param {Record<string, unknown> | null | undefined} ev
 * @param {{ botQQ?: string, name?: (qq: unknown) => string, ownMessage?: (id: unknown) => boolean, faceName?: (id: unknown) => string | undefined }} [opts]
 * @returns {NoticeTextResult | null} 不用让她知道的事件返回 null。name(qq) 把 QQ 号换成称呼。
 */
export function noticeText(ev, { botQQ, name = (qq) => String(qq), ownMessage = () => false, faceName = () => undefined } = {}) {
  if (ev?.post_type !== 'notice') return null
  const type = ev.notice_type
  const sub = ev.sub_type
  const bot = String(botQQ || '')
  const who = (/** @type {unknown} */ qq) => (String(qq) === bot ? '你' : name(qq))
  const group = (/** @type {string} */ text) => ({ chatId: `group:${ev.group_id}`, text })
  const by = (/** @type {unknown} */ id) => (id && String(id) !== String(ev.user_id) ? `${who(id)}把` : '')
  switch (type) {
    case 'group_recall': {
      if (String(ev.operator_id) === bot) return null
      const text = String(ev.operator_id) === String(ev.user_id)
        ? `${who(ev.user_id)}撤回了一条消息`
        : `${who(ev.operator_id)}撤回了${who(ev.user_id)}的一条消息`
      return {
        chatId: `group:${ev.group_id}`,
        text,
        kind: 'recall',
        messageId: String(ev.message_id || ''),
        operatorId: String(ev.operator_id || ''),
        userId: String(ev.user_id || ''),
        groupId: String(ev.group_id || ''),
      }
    }
    case 'friend_recall':
      return {
        chatId: `private:${ev.user_id}`,
        text: '对方撤回了一条消息',
        kind: 'recall',
        messageId: String(ev.message_id || ''),
        operatorId: String(ev.operator_id || ev.user_id || ''),
        userId: String(ev.user_id || ''),
        groupId: '',
      }
    case 'group_ban':
      if (sub === 'lift_ban') return group(`${who(ev.operator_id)}解除了${who(ev.user_id)}的禁言`)
      return group(`${who(ev.operator_id)}禁言了${who(ev.user_id)} ${Math.max(1, Math.round((Number(ev.duration) || 0) / 60))} 分钟`)
    case 'group_increase':
      return group(`${who(ev.user_id)}进群了`)
    case 'group_decrease':
      return sub === 'leave' ? group(`${who(ev.user_id)}退群了`) : group(`${by(ev.operator_id)}${who(ev.user_id)}踢出了群`)
    case 'group_admin':
      return group(sub === 'set' ? `${who(ev.user_id)}成了群管理员` : `${who(ev.user_id)}不再是群管理员`)
    case 'essence':
      return group(`${who(ev.operator_id)}把${who(ev.sender_id ?? ev.user_id)}的消息${sub === 'add' ? '设为精华' : '移出了精华'}`)
    case 'group_card':
      return group(`${who(ev.user_id)}把群名片改成了「${String(ev.card_new || '').slice(0, 30)}」`)
    case 'group_msg_emoji_like': {
      // NapCat 直连时没有 sub_type，只有 is_add；SnowLuma 网关则是 sub_type=add/remove。
      const isAdd = typeof ev.is_add === 'boolean' ? ev.is_add : sub === 'add'
      if (!isAdd || !ownMessage(ev.message_id)) return null
      const list = (Array.isArray(ev.likes) ? ev.likes : [])
        .map((x) => faceName(x?.emoji_id) || (x?.emoji_id ? `表情${x.emoji_id}` : ''))
        .filter(Boolean)
      return group(`${who(ev.user_id)}给你的消息点了表情回应${list.length ? `（${list.join('、')}）` : ''}`)
    }
    case 'friend_add':
      return { chatId: `private:${ev.user_id}`, text: '你们刚加上好友' }
    case 'notify':
      if (sub === 'title') return group(`${who(ev.user_id)}的头衔变成了「${String(ev.title || '').slice(0, 30)}」`)
      if (sub === 'group_name') return group(`${who(ev.user_id)}把群名改成了「${String(ev.name_new || '').slice(0, 30)}」`)
      return null
    default:
      return null
  }
}

/**
 * 解析对方「正在输入」（notify / input_status）子事件。
 * 兼容 NapCat 常见字段：status_text / event_type / user_id / uin / sender_id。
 * @param {Record<string, unknown> | null | undefined} ev
 * @param {{ botQQ?: string }} [opts]
 * @returns {{ platform: 'qq', chatId: string, kind: 'private' | 'group', userId: string, groupId: string, active: boolean, eventType: number | null, statusText: string } | null}
 */
export function typingEvent(ev, { botQQ } = {}) {
  if (ev?.post_type !== 'notice' || ev?.notice_type !== 'notify' || ev?.sub_type !== 'input_status') return null
  const bot = String(botQQ || '')
  const userId = String(ev.user_id ?? ev.uin ?? ev.sender_id ?? '').trim()
  if (!userId || (bot && userId === bot)) return null
  const groupId = ev.group_id && String(ev.group_id) !== '0' ? String(ev.group_id).trim() : ''
  const statusText = String(ev.status_text ?? '').trim().slice(0, 80)
  const hasEventType = ev.event_type !== undefined && ev.event_type !== null && ev.event_type !== ''
  const eventType = hasEventType ? Number(ev.event_type) : NaN
  const active = hasEventType && Number.isFinite(eventType)
    ? eventType === 1
    : Boolean(statusText && !/结束|停止/.test(statusText))
  return {
    platform: 'qq',
    chatId: groupId ? `group:${groupId}` : `private:${userId}`,
    kind: groupId ? 'group' : 'private',
    userId,
    groupId,
    active,
    eventType: Number.isFinite(eventType) ? eventType : null,
    statusText,
  }
}
