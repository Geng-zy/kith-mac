// 核对登录通过后的事件分发：raw → message / poke / notice / 群文件。
/**
 * @param {{
 *   emit: (e: Record<string, unknown>) => void,
 *   inbox: { accept: (ev: Record<string, unknown>) => boolean },
 *   getChannel: () => {
 *     parse: (ev: Parameters<typeof import('../convert.js').parseMessageEvent>[0]) => Record<string, unknown>,
 *     pokeOf: (ev: Record<string, unknown>) => Record<string, unknown> | null,
 *     typingOf?: (ev: Record<string, unknown>) => Record<string, unknown> | null,
 *     groupFileMessage: (ev: Record<string, unknown>) => Promise<Record<string, unknown> | null>,
 *     noticeOf: (ev: Record<string, unknown>) => Record<string, unknown> | null,
 *   },
 *   isDisposed: () => boolean,
 *   log: import('../../../../types/kith-core.d.ts').Logger,
 * }} deps
 */
export function createDispatcher({ emit, inbox, getChannel, isDisposed, log }) {
  /** @param {Record<string, unknown>} ev */
  return function dispatch(ev) {
    if (ev.post_type === 'message' && !inbox.accept(ev)) return
    emit({ type: 'raw', event: ev })
    const channel = getChannel()
    if (ev.post_type === 'message' || ev.post_type === 'message_sent') emit({ type: 'message', msg: channel.parse(ev) })
    else if (ev.post_type !== 'notice') return
    else if (ev.notice_type === 'bot_offline') {
      log.warn(`QQ 账号离线${ev.tag ? '（' + String(ev.tag).slice(0, 100) + '）' : ''}${ev.message ? '：' + String(ev.message).slice(0, 300) : ''}`)
    } else if (ev.notice_type === 'notify' && ev.sub_type === 'poke') {
      const poke = channel.pokeOf(ev)
      if (poke) emit({ type: 'poke', poke })
    } else if (ev.notice_type === 'notify' && ev.sub_type === 'input_status') {
      const typing = channel.typingOf?.(ev)
      if (typing) emit({ type: 'typing', typing })
    } else if (ev.notice_type === 'group_upload') {
      // 群文件是单独的通知，不是消息：转成一条文件消息走正常流程（白名单、头衔过滤都照旧）
      channel.groupFileMessage(ev).then((msg) => { if (msg && !isDisposed()) emit({ type: 'message', msg }) }).catch((/** @type {unknown} */ error) => log.warn('处理群文件出错：', error instanceof Error ? error.message : String(error)))
    } else {
      emit({ type: 'notice', notice: channel.noticeOf(ev) })
    }
  }
}
