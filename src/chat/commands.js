// QQ 里的管理员命令：/silent /active 之类，直接在 QQ 上管她。只认管理员；在总开关关着时也能用（所以 /on 才有用）。

import { dataDir, readJson, writeJson } from '../core/store.js'

/**
 * @typedef {{ name: string, aliases?: string[], desc?: string, module?: string, run?: (...a: unknown[]) => unknown }} ExtraCommand
 * @typedef {{ name: string, arg: string, ext?: ExtraCommand }} ParsedCommand
 * @param {unknown} text
 * @param {ExtraCommand[]} [extra]
 * @returns {ParsedCommand | null}
 */
export function parseCommand(text, extra = []) {
  const m = String(text || '').trim().match(/^[/／]\s*([A-Za-z0-9一-龥_-]+)\s*([\s\S]*)$/)
  if (!m) return null
  const word = m[1].toLowerCase()
  // 内置命令与中文前缀永远优先于扩展命令，防止任何扩展劫持内置管理员命令
  const name = ALIASES[word] || word
  if (COMMANDS[name]) return { name, arg: m[2].trim() }
  // 中文命令后面不加空格直接跟内容：「/记住我不吃香菜」
  const builtinPre = Object.keys(ALIASES).filter((k) => /[一-龥]/.test(k) && word.startsWith(k)).sort((a, b) => b.length - a.length)[0]
  if (builtinPre) return { name: ALIASES[builtinPre], arg: (m[1].slice(builtinPre.length) + ' ' + m[2]).trim() }
  for (const c of extra) {
    const names = [c.name, ...(c.aliases || [])].map((x) => String(x).toLowerCase())
    if (names.includes(word)) return { name: c.name, arg: m[2].trim(), ext: c }
    // 中文命令后面直接跟内容：「/天气北京」
    const pre = names.filter((k) => /[一-龥]/.test(k) && word.startsWith(k)).sort((a, b) => b.length - a.length)[0]
    if (pre) return { name: c.name, arg: (m[1].slice(pre.length) + ' ' + m[2]).trim(), ext: c }
  }
  return null
}

/** @type {Record<string, string>} */
const ALIASES = {
  闭嘴: 'silent', 安静: 'silent', 静音: 'silent', shutup: 'silent', mute: 'silent',
  说话: 'active', 醒醒: 'active', 解除静音: 'active', unmute: 'active',
  少说: 'quiet', 话少: 'quiet',
  多说: 'chatty', 话多: 'chatty',
  正常: 'normal',
  模型: 'model', 换模型: 'model',
  唱: 'sing', 点歌: 'sing', 翻唱: 'sing',
  状态: 'status', 心情: 'mood', 日记: 'diary', 记住: 'remember', 记一下: 'remember',
  投喂: 'feed', 喂: 'feed', 喂她: 'feed',
  重开: 'reset', 开机: 'on', 关机: 'off', 帮助: 'help', 命令: 'help', h: 'help',
}

/** @type {Record<string, string>} */
const COMMANDS = {
  help: '看这份命令列表',
  silent: '在这里闭嘴（可带分钟数，如 /silent 30；不带就一直到 /active）',
  active: '解除闭嘴；在群里还会接着参与话题一会儿',
  quiet: '这个群里只在被叫到时说话，不插话',
  chatty: '这个群里话多一点，更爱插话',
  normal: '这个群恢复默认的插话频率',
  model: '看或换她用的模型：/model 看列表，/model 2 或 /model 名字 换，/model 默认 跟随 DSH',
  sing: '让她翻唱一首：/sing 小幸运 田馥甄；后面加 +12 / -3 之类可以变调（原唱是男声一般 +12）',
  status: '看她现在的状态',
  mood: '看她现在的心情和身体',
  feed: '给她吃的：/投喂 奶茶（一定算数；她会自己回你）',
  diary: '马上写一篇空间日记',
  remember: '让她记住一件事，如 /remember 我不吃香菜',
  reset: '这个聊天重新开始（旧的对话在 DSH 侧栏里还能找回）',
  on: '打开总开关',
  off: '关掉总开关（之后除了命令什么都不回）',
}

/** @param {ExtraCommand[]} [extra] */
export const commandList = (extra = []) => [
  ...Object.entries(COMMANDS).map(([name, desc]) => ({ name, desc, aliases: Object.keys(ALIASES).filter((k) => ALIASES[k] === name && /[一-龥]/.test(k)) })),
  ...extra.map((c) => ({ name: c.name, desc: c.desc || '', aliases: c.aliases || [], module: c.module || '' })),
]

/** @param {ExtraCommand[]} [extra] */
export function helpText(extra = []) {
  return '管理员命令（也可以用中文，如 /闭嘴 /说话）：\n' + Object.entries(COMMANDS).map(([k, v]) => `/${k}  ${v}`).join('\n')
    + (extra.length ? '\n扩展模块加的：\n' + extra.map((c) => `/${c.name}  ${c.desc || ''}`).join('\n') : '')
}

/** 每个聊天的闭嘴状态：chatId → 到什么时候（毫秒，Infinity 写成 0 表示一直）。 */
export function createMutes() {
  const file = () => dataDir('mutes.json')
  /** @returns {Record<string, number>} */
  const load = () => readJson(file(), {})
  return {
    /** @param {string} chatId @param {number} [now] */
    muted(chatId, now = Date.now()) {
      const m = load()
      if (!(chatId in m)) return false
      if (m[chatId] === 0 || m[chatId] > now) return true
      delete m[chatId]
      writeJson(file(), m)
      return false
    },
    /** @param {string} chatId @param {number} [minutes] */
    set(chatId, minutes = 0) {
      const m = load()
      m[chatId] = minutes > 0 ? Date.now() + minutes * 60_000 : 0
      writeJson(file(), m)
    },
    /** @param {string} chatId */
    clear(chatId) {
      const m = load()
      delete m[chatId]
      writeJson(file(), m)
    },
    /** @param {string} chatId */
    until: (chatId) => load()[chatId],
  }
}

/**
 * 执行命令，返回要回给管理员的话。
 * @param {{ name: string, arg: string }} cmd
 * @param {{ kind: string, chatId: string, groupId?: string | number, userId: string }} msg
 * @param {{
 *   getConfig: () => { enabled?: boolean, dryRun?: boolean, ownerQQ?: unknown, group: { overrides?: Record<string, { interjectChance?: number } | undefined> }, model: { provider?: string, model?: string } } & Record<string, unknown>,
 *   setConfig: (next: Record<string, unknown>) => unknown,
 *   mutes: ReturnType<typeof createMutes>,
 *   hub: { leaveTopic?: (gid: string) => void, joinTopic?: (gid: string) => void, stats: () => { received: number, sent: number }, resetChat: (chatId: string) => void },
 *   mind?: { feed: (arg: string, uid: string, chatId: string) => void, mind: { emotion: { feel: (items: Array<{ name: string, intensity: number, target?: string, why?: string, importance?: number }>) => void }, feeling: () => { mood: { label: string }, emotions: Array<{ name: string, intensity: number }>, body: import('../mind/body/index.js').BodyView }, body: { describe: (v?: import('../mind/body/index.js').BodyView) => string }, memory: { remember: (o: { text: string, window: string, about: string, importance: number }) => Promise<{ merged?: boolean }> } } } | null,
 *   qzone?: { writeDiary: () => Promise<{ ok: boolean, dryRun?: boolean, message?: string }> } | null,
 *   onebot?: unknown,
 *   extraCommands?: ExtraCommand[],
 *   listModels?: () => Promise<Array<{ provider: string, model: string, name?: string }>>,
 *   defaultModel?: () => { model: string } | null | undefined,
 *   song?: { requestTask?: (opts: { song: string, pitch?: number, chatId: string }, reqs: string[]) => { message: string }, request: (opts: { song: string, pitch?: number, chatId: string }) => { message: string } } | null,
 * }} deps
 */
export async function runCommand(cmd, msg, deps) {
  const { getConfig, setConfig, mutes, hub, mind, qzone } = deps
  const cfg = getConfig()
  const inGroup = msg.kind === 'group'
  const here = inGroup ? '这个群' : '这里'
  const gid = String(msg.groupId || '')
  /** @param {Record<string, unknown> | null} patch */
  const setGroup = (patch) => {
    /** @type {Record<string, Record<string, unknown> | undefined>} */
    const overrides = { ...(typeof cfg.group.overrides === 'object' && cfg.group.overrides ? cfg.group.overrides : null) }
    if (patch === null) delete overrides[gid]
    else overrides[gid] = { ...(typeof overrides[gid] === 'object' && overrides[gid] ? overrides[gid] : null), ...patch }
    setConfig({ ...cfg, group: { ...cfg.group, overrides } })
  }
  switch (cmd.name) {
    case 'help':
      return helpText(deps.extraCommands || [])
    case 'silent': {
      const min = Math.max(0, Math.min(7 * 24 * 60, Number.parseInt(cmd.arg, 10) || 0))
      mutes.set(msg.chatId, min)
      mind?.mind.emotion.feel([{ name: '委屈', intensity: 0.3, target: 'qq:' + msg.userId, why: '被叫闭嘴', importance: 0.3 }]) // 有点委屈
      if (inGroup) hub.leaveTopic?.(gid)
      return min ? `好，我在${here}安静 ${min} 分钟` : `好，我在${here}先不说话了，想我了发 /active`
    }
    case 'active':
      mutes.clear(msg.chatId)
      mind?.mind.emotion.feel([{ name: '快乐', intensity: 0.2, why: '又能说话了', importance: 0.2 }])
      if (inGroup) hub.joinTopic?.(gid)
      return inGroup ? '我回来啦' : '在呢'
    case 'quiet':
      if (!inGroup) return '这个命令要在群里用'
      setGroup({ interjectChance: 0 })
      return '好，这个群里没人叫我我就不插话'
    case 'chatty':
      if (!inGroup) return '这个命令要在群里用'
      // 有心智核心时插不插话由她自己，这里让她在这个群更想接话（两倍）；没有心智核心时按旧的概率
      setGroup({ interjectChance: 0.4, minRelevance: 0.1, interjectScale: 2 })
      return '好耶，那我在这个群多说两句'
    case 'normal':
      if (!inGroup) return '这个命令要在群里用'
      setGroup(null)
      return '好，按平常的样子来'
    case 'status': {
      const st = hub.stats()
      const mu = mutes.until(msg.chatId)
      const lines = [
        `总开关：${cfg.enabled ? '开' : '关'}${cfg.dryRun ? '（试运行，不真发）' : ''}`,
        ...(mind ? [`心情：${mind.mind.feeling().mood.label}`] : []),
        `今天：收到 ${st.received} 条，发出 ${st.sent} 条`,
        `${here}：${mu === undefined ? '正常说话' : mu === 0 ? '闭嘴中' : '闭嘴到 ' + new Date(mu).toLocaleTimeString().slice(0, 5)}`,
      ]
      if (inGroup) {
        const o = (cfg.group.overrides || {})[gid] || {}
        lines.push(`插话：${o.interjectChance === 0 ? '不插话' : (o.interjectChance ?? 0) >= 0.4 ? '话多' : '默认'}`)
      }
      return lines.join('\n')
    }
    case 'model': {
      const list = deps.listModels ? await deps.listModels() : []
      const cur = cfg.model.provider && cfg.model.model ? cfg.model : null
      /** @param {{ provider: string, model: string, name?: string }} m */
      const label = (m) => (m.name && m.name !== m.model ? `${m.name}（${m.model}）` : m.model)
      if (!cmd.arg) {
        const def = deps.defaultModel?.()
        const head = cur ? `现在用的：${cur.model}` : `现在跟随 DSH 默认${def ? '：' + def.model : ''}`
        if (!list.length) return head + '\n（拿不到模型列表）'
        return head + '\n' + list.slice(0, 20).map((m, i) => `${i + 1}. ${label(m)}${cur && m.provider === cur.provider && m.model === cur.model ? '  ← 当前' : ''}`).join('\n') + '\n发 /model 序号 换，/model 默认 跟随 DSH'
      }
      if (/^(默认|default|auto|跟随)$/i.test(cmd.arg)) {
        setConfig({ ...cfg, model: { ...cfg.model, provider: '', model: '' } })
        return '好，换回跟随 DSH 的默认模型，下一句起生效'
      }
      const n = Number.parseInt(cmd.arg, 10)
      const q = cmd.arg.toLowerCase()
      const hit = String(n) === cmd.arg ? list[n - 1]
        : list.find((m) => m.model.toLowerCase() === q || String(m.name).toLowerCase() === q) || list.find((m) => m.model.toLowerCase().includes(q) || String(m.name).toLowerCase().includes(q))
      if (!hit) return `没找到「${cmd.arg}」这个模型，发 /model 看列表`
      setConfig({ ...cfg, model: { ...cfg.model, provider: hit.provider, model: hit.model } })
      return `好，换成 ${label(hit)} 了，下一句起生效`
    }
    case 'sing': {
      if (!deps.song) return '翻唱功能不可用'
      // 末尾的 +12 / -3 是变调
      const m = cmd.arg.match(/^(.*?)\s+([+-]\d{1,2})$/)
      const name = (m ? m[1] : cmd.arg).trim()
      if (!name) return '唱哪首？比如 /sing 小幸运 田馥甄'
      const options = { song: name, pitch: m ? Number(m[2]) : undefined, chatId: msg.chatId }
      return (deps.song.requestTask?.(options, [String(msg.userId)]) ?? deps.song.request(options)).message
    }
    case 'mood': {
      if (!mind) return '心智核心没起来'
      const f = mind.mind.feeling()
      const top = f.emotions.filter((e) => e.intensity >= 0.12).slice(0, 4).map((e) => e.name).join('、')
      return [`心情：${f.mood.label}${top ? '（' + top + '）' : ''}`, mind.mind.body.describe(f.body).replace('【身体】', '身体：') + (f.body.asleep ? '，睡着了' : '')].join('\n')
    }
    case 'feed': {
      if (!mind) return '心智核心没起来'
      if (!cmd.arg) return '喂她什么呀？比如 /投喂 奶茶'
      mind.feed(cmd.arg, msg.userId, msg.chatId)
      return '' // 不替她回话：这条接着交给她，她自己回你
    }
    case 'diary': {
      if (!qzone) return '空间日记没开'
      const r = await qzone.writeDiary()
      return r.ok ? (r.dryRun ? '写好了，不过现在是试运行，没真发' : '写好发出去啦，去空间看看') : '没写成：' + (r.message || '不知道为啥')
    }
    case 'remember': {
      if (!mind) return '心智核心没起来，记不了'
      if (!cmd.arg) return '要我记住什么呀？比如 /remember 我不吃香菜'
      try {
        const r = await mind.mind.memory.remember({ text: cmd.arg, window: 'qq:' + msg.chatId, about: cfg.ownerQQ ? 'qq:' + cfg.ownerQQ : '', importance: 0.8 })
        return r.merged ? '这个我本来就记得，现在记得更牢了' : '记住了'
      } catch (error) {
        return '没记上：' + (error instanceof Error ? error.message : String(error))
      }
    }
    case 'reset':
      hub.resetChat(msg.chatId)
      return '好，我们重新开始'
    case 'on':
      setConfig({ ...cfg, enabled: true })
      return cfg.dryRun ? '总开关打开了（现在是试运行，我说的话只进日志）' : '我上线啦'
    case 'off':
      setConfig({ ...cfg, enabled: false })
      return '好，我先下线了。发 /on 叫我回来'
    default:
      return null
  }
}
