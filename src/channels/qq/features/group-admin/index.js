// 内置模块：群管。管理员开口时禁言、解禁、踢人、改头衔、发公告；她知道自己在每个群是什么身份。

import { defineTool, str, int } from '../../../../tools/tools.js'

/**
 * @typedef {Record<string, unknown>} GaRec
 * @typedef {{ get: (gid: unknown, opts?: { fresh?: boolean }) => Promise<string>, peek: (gid: unknown) => string, canManage: (role: string) => boolean, label: (role: string) => string }} GroupRolesSvc
 * @type {{ id: string, platforms: string[], name: string, version: string, description: string, setup: (api: {
 *   core: {
 *     hub: { selfId?: string | (() => string), turnHasOwner: (sid: string) => boolean, groupName: (gid: string) => Promise<string> },
 *     onebot: { call: (action: string, params: GaRec) => Promise<unknown>, selfId?: () => unknown },
 *     channels?: { of?: (ref: string) => unknown },
 *     groupRoles: GroupRolesSvc,
 *   },
 *   require?: (ref: string, cap: string, reason?: string) => unknown,
 *   on: (ev: string, fn: (msg: { kind?: string, groupId?: unknown, userId?: unknown, text?: string }) => Promise<boolean>) => void,
 *   isOwner: (uid: unknown) => boolean,
 *   config: () => { dryRun?: boolean, ownerQQ?: string, allow: { groups: string[] }, platforms?: { qq?: { allow?: { groups?: string[] }, ownerQQ?: string } } },
 *   reply: (msg: GaRec, text: string) => Promise<unknown>,
 *   log?: { warn?: (...a: unknown[]) => void },
 *   context: (fn: (o: { chat: { kind?: string, groupId?: unknown } }) => string) => void,
 *   rule: (fn: (kind: string) => string) => void,
 *   tool: (fn: (o: { chat: { kind?: string, groupId?: unknown }, level: string, sessionId: string }) => unknown) => void,
 *   route: (path: string, fn: () => Promise<unknown>) => void,
 * }) => void }}
 */
export default {
  id: 'group-admin',
  platforms: ['qq'],
  name: '群管',
  version: '1.0.0',
  description: '管理员要求时禁言 / 解禁 / 踢人 / 改头衔 / 发公告（qq_group_admin）；告诉她自己在群里有没有管理权限',
  setup(api) {
    const { hub, onebot, groupRoles } = api.core

    // 「把群名片改成 X」不点名对象时直接改机器人自己的，别让模型先反问 QQ 号。
    api.on('message', async (msg) => {
      if (msg.kind !== 'group' || !msg.groupId || !api.isOwner(msg.userId)) return false
      const m = String(msg.text || '').trim().match(/^(?:@\S+\s*)?(?:改|把|将)?\s*(?:你的|你自己的)?\s*群名片\s*(?:改成|改为|设为|为)\s*(\S+)\s*$/i)
      if (!m) return false
      const role = await groupRoles.get(msg.groupId)
      if (role && !groupRoles.canManage(role)) return false
      const selfId = typeof hub.selfId === 'function' ? hub.selfId() : hub.selfId
      if (!selfId) return false
      if (api.config().dryRun) { await api.reply(msg, '试运行：本来要改群名片。'); return true }
      try {
        await onebot.call('set_group_card', { group_id: Number(msg.groupId), user_id: Number(selfId), card: m[1].slice(0, 30) })
        await api.reply(msg, `改好了，现在叫${m[1].slice(0, 30)}。`)
        return true
      } catch (error) {
        api.log?.warn?.('直接改群名片失败：', error instanceof Error ? error.message : String(error))
        return false
      }
    })

    // 她在这个群的身份：没管理权限就别答应禁言踢人
    api.context(({ chat }) => {
      if (chat.kind !== 'group') return ''
      const role = groupRoles.peek(chat.groupId)
      if (!role) return ''
      return groupRoles.canManage(role) ? `你在这个群是${groupRoles.label(role)}，管理员要求时可以用群管工具。` : '你在这个群只是普通成员，没有管理权限：禁言、踢人这些做不了，管理员要求时直接说明。'
    })

    // 她说“把群名片改成 demo”但没点名对象时，默认就是改她自己的，别反过来问管理员要机器人 QQ。
    api.rule((kind) => kind === 'social' ? '群管改群名片时，如果管理员没点名要给谁改，默认改机器人自己的群名片；不要反问管理员要机器人的 QQ 号。' : '')

    // 工具层校验：这一轮说话的人里要有管理员
    /** @param {string} toolName @param {{ chat: { kind?: string, chatId?: string, groupId?: unknown }, level: string, sessionId: string }} ctx */
    const buildAdminTool = (toolName, { chat, level, sessionId }) => {
      if (!(chat.kind === 'group' || level === 'full')) return []
      return defineTool({
        name: toolName,
        description: '群管理：禁言 / 解禁 / 踢人 / 改群名片 / 改头衔 / 发群公告。改自己的群名片/头衔时 user_id 可省略。只有管理员要求时才能用；别人要求会被系统拒绝。',
        properties: {
          action: { type: 'string', enum: ['ban', 'unban', 'kick', 'card', 'title', 'notice'], description: 'ban 禁言，unban 解禁，kick 踢出，card 改群名片，title 改专属头衔，notice 发公告' },
          group_id: str('群号；在群里用时可省略，默认当前群'),
          user_id: str('对象 QQ 号；改机器人自己的群名片/头衔时可以不填（notice 不需要）'),
          minutes: int('禁言分钟数，默认 10'),
          text: str('群名片/头衔内容或公告内容'),
        },
        required: ['action'],
        execute: async (/** @type {{ action?: string, group_id?: string, user_id?: string, minutes?: number, text?: string }} */ { action, group_id, user_id, minutes, text }) => {
          const chatRef = String(chat.chatId || (chat.groupId ? `qq:group:${chat.groupId}` : ''))
          if (chatRef && api.core.channels?.of?.(chatRef) && typeof api.require === 'function') {
            try { api.require(chatRef, 'groupAdmin', '当前平台不支持群管理操作') } catch (error) { return { ok: false, message: error instanceof Error ? error.message : String(error) } }
          }
          // 这一轮里管理员说过话才行；群里别人顺带插话不影响，但谁都不能拿群管对付管理员
          if (!hub.turnHasOwner(sessionId)) return { ok: false, message: '只有管理员能让我做群管操作' }
          const cfg = api.config()
          const qqCfg = cfg.platforms?.qq || {}
          const allowGroups = qqCfg.allow?.groups || cfg.allow.groups
          const ownerQQ = String(qqCfg.ownerQQ || cfg.ownerQQ)
          const gid = Number(group_id || (chat.kind === 'group' ? chat.groupId : 0))
          if (!gid) return { ok: false, message: '不知道是哪个群' }
          if (!allowGroups.includes(String(gid))) return { ok: false, message: '这个群不在白名单里' }
          const selfId = typeof hub.selfId === 'function' ? hub.selfId() : hub.selfId
          const ownQQ = Number(selfId || api.core.onebot?.selfId?.() || 0)
          const uid = Number(user_id || 0) || ((action === 'card' || action === 'title') ? ownQQ : 0)
          if (action !== 'notice' && !uid) return { ok: false, message: '要说清楚对谁（QQ 号）' }
          if (uid && String(uid) === ownerQQ && action !== 'unban' && action !== 'title') return { ok: false, message: '不能对管理员做这个' }
          const role = await groupRoles.get(gid, { fresh: true })
          if (role && !groupRoles.canManage(role)) return { ok: false, message: '我在这个群只是普通成员，没有管理权限' }
          if (role === 'admin' && action === 'title') return { ok: false, message: '改专属头衔要群主才行，我只是管理员' }
          if (cfg.dryRun) return { ok: true, message: `试运行：本来要对群 ${gid} 做 ${action}` }
          switch (action) {
            case 'ban': await onebot.call('set_group_ban', { group_id: gid, user_id: uid, duration: Math.max(1, Number(minutes) || 10) * 60 }); break
            case 'unban': await onebot.call('set_group_ban', { group_id: gid, user_id: uid, duration: 0 }); break
            case 'kick': await onebot.call('set_group_kick', { group_id: gid, user_id: uid, reject_add_request: false }); break
            case 'card': await onebot.call('set_group_card', { group_id: gid, user_id: uid, card: String(text || '') }); break
            case 'title': await onebot.call('set_group_special_title', { group_id: gid, user_id: uid, special_title: String(text || '') }); break
            case 'notice': await onebot.call('_send_group_notice', { group_id: gid, content: String(text || '') }); break
            default: return { ok: false, message: '不认识的操作' }
          }
          return { ok: true, message: '做好了' }
        },
      })
    }
    api.tool((ctx) => buildAdminTool('group_admin', ctx))

    api.route('/groups/roles', async () => {
      const cfg = api.config()
      const groups = cfg.platforms?.qq?.allow?.groups || cfg.allow.groups
      const list = await Promise.all(groups.map(async (gid) => {
        const role = await groupRoles.get(gid, { fresh: true })
        return { groupId: gid, name: await hub.groupName(String(gid)), role, label: role ? groupRoles.label(role) : '查不到（她在群里吗？）', canManage: groupRoles.canManage(role) }
      }))
      return { ok: true, list }
    })
    return {}
  },
}
