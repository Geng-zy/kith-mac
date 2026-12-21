export const CHAT_STYLE_INSTRUCTION = '按手机日常聊天语感回复：短句、具体、直奔对方刚说的细节，像熟人随手打字，不用客服/咨询腔开头，也不用强行追问或列方案；忌网文霸总装深沉评判腔（别点评语气轻重稳沉、别动不动「这话我记下了 / 行，我认 / 不拦 / 你掂量」）与「不是…而是…」；<voice> 里必须是能一口气自然念出的短口语、不写括号舞台动作；想拆条就用换行或 |||。'

const FOOD_TOPIC = /饿|吃饱|肚子|投喂|喂[你我她它]|饭点|(?:早|午|晚|夜)餐|夜宵|点餐|吃(?:饭|了|过|点|完|啥|什么|东西|一口|不下)|(?:做|开|吃|点)(?:早|午|晚)?饭|(?:蛋糕|面包|奶茶|零食|食物|饼干|米饭|拉面|泡面|便当)|身体(?:还好|怎么样|状态)/u
/** @param {string} text */
export const isFoodTopic = (text) => FOOD_TOPIC.test(text)

const FILLER = /^(?:这(?:一)?(?:摸|抱|拍|夸|亲|下|个梗|梗|表情|张图|图|条|句话|句|回|次)\s*)?我(?:就)?(?:认|接)(?:了|啦)?[，,。！？!?；;]\s*(?=\S)/u
const ASSISTANT_OPENER = /^(?:(?:好的|收到|明白了|我明白了|(?:我(?:完全|非常)?理解|(?:完全|非常)理解)(?:你的感受|你(?:的)?心情|了)?|感谢(?:你(?:的)?)?(?:分享|反馈|告知|提醒)|很抱歉听到(?:这个消息|这件事|这个|这))[，,。！!：:\s]+(?=\S)|听起来(?:[，,：:\s]+(?=\S)|(?=你))|从你(?:的)?(?:话|描述|说法|情况)(?:里|中|来看|看)?(?:[，,：:\s]+(?=\S)|(?=[你他她这那还就真是没]))|(?:我建议|总的来说|总而言之|综上所述|简而言之|换句话说|值得注意的是|需要注意的是|值得一提的是|(?:关于|针对|对于)这个问题|首先)(?:[，,。！!：:\s]+(?=\S)|(?=[你他她这那还就真没])))/u
const ROLEPLAY_CLICHE = /(?:这句话(?:稳|接得?漂亮)|比之前的都(?:重|轻|强|平|稳)|我记下(?:了|这事)|我记住了|这个账我记住了|我守着|你去[，,]\s*我跟|我不拦(?:你)?|我不催(?:你)?|我认你|认下|收不回去|认得实|什么心思都写着|没接你那句|你掂量|说的比谁都响|声音没抖|这话我记下了|这话我收下了)/u
const COMFORT_ONLY = /^(?:来[，,]?\s*)?(摸摸|抱抱|拍拍)(?:你|头)?[\s\p{P}\p{S}ωっノﾉづつ´｀]*$/u
const HUNGER_REPORT = /(?:饿(?:了|坏了|得)|(?:还(?:是)?|有点|好|很|挺|真|太)饿|(?:我|肚子)饿|(?:还)?没吃饱|肚子(?:空|叫|咕|瘪))/u
export const VERBATIM_REQUEST = /(?:逐字|一字不差|原样)(?:复述|引用|抄|输出|发)|复读(?:一下)?/u

/** 规范化用户自定义禁用口癖列表。 @param {string | string[] | undefined} custom */
export function normalizeCustomCliches(custom) {
  return (Array.isArray(custom) ? custom : String(custom || '').split(/[\n,，;；]+/))
    .map((s) => String(s).trim()).filter(Boolean).slice(0, 100)
}

/** 只处理句首有后续内容的套话，以及单纯安抚时重复冒出的饥饿报告。
 * @param {string} text
 * @param {string} [userText]
 * @param {string | string[]} [custom]
 * @param {{ replaceRoleplay?: boolean }} [opts]
 */
export function polishChatProse(text, userText = '', custom = [], opts = {}) {
  if (VERBATIM_REQUEST.test(userText)) return text
  let clean = text.replace(FILLER, '')
  for (let i = 0; i < 2; i++) {
    const next = clean.replace(ASSISTANT_OPENER, '')
    if (next === clean) break
    clean = next
  }
  if (opts.replaceRoleplay !== false) {
    const extra = normalizeCustomCliches(custom)
    const roleplaySource = extra.length ? ROLEPLAY_CLICHE.source + '|' + extra.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') : ROLEPLAY_CLICHE.source
    const roleplay = new RegExp(roleplaySource, 'u')
    const roleplayOnly = roleplay.test(clean) && clean.replace(new RegExp(roleplaySource, 'gu'), '').replace(/[，,。！？!?…\s]/gu, '').length === 0
    if (roleplayOnly) return /[?？]/u.test(userText) ? '啊？' : '嗯'
  }
  if (!HUNGER_REPORT.test(clean) || isFoodTopic(userText)) return clean
  const comfort = COMFORT_ONLY.exec(userText.trim().split('\n').at(-1) || '')?.[1]
  if (!comfort) return clean
  const relevant = clean.split(/(?<=[，,。！？!?；;\n])/u).filter((clause) => !HUNGER_REPORT.test(clause)).join('').trim()
  return relevant.replace(/[，,；;]+$/u, '') || (comfort === '摸摸' ? '蹭蹭' : comfort)
}
