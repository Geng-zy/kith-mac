// 情绪的自然语言呈现：给模型看的「此刻的你」与「【心情】/【此刻的感受】」两段文字。
// 从 emotion/index.js 抽出来：那边管状态（加载/存盘/衰减/规矩），这边只管**怎么说**——
// 输入是一份状态快照与几个人物关系，输出是给人看的话，可以喂假状态单测。
//
// 五条规矩（原样保留）：
//   1. 只说行为倾向，不列情绪名、强度、原因，避免她把状态汇报出来；
//   2. 情绪指向别人时要区分「眼前的人」与「不是眼前的人」；
//   3. publicOnly（公开场合）不点名第三方；
//   4. 忍着没表现的会标注「不太想表现出来」；
//   5. 气很大又很累时，按「迁怒倾向 ×（1 − 亲近度）」偶尔压不住。

import { emotionOf } from './catalog.js'

/** @param {number} i */
const degree = (i) => (i >= 0.75 ? '很' : i >= 0.45 ? '有些' : '一点')

/** 覆盖 catalog.js 全部情绪的细粒度行为/语气倾向（严禁在文案里直接报出情绪名）。 @type {Record<string, string>} */
export const EMOTION_CUES = {
  // 基本情绪
  快乐: '会接梗，愿意多说一句，语调轻快些',
  难过: '不太想开玩笑，也不想给建议，句子会短一点',
  生气: '话会比平时短、直一点，别用可爱的语气',
  害怕: '说话偏谨慎，不想把话往坏处说',
  惊恐: '句子短而紧，注意力高度绷着，不想绕弯',
  惊讶: '反应会先顿一下，容易脱口追问一句',
  厌恶: '不想顺着这个话题往下聊，回复会干脆且保持距离',
  焦虑: '会想确认一下，但别连着追问',
  紧张: '措辞会收紧一点，回复偏简短谨慎',
  // 愉悦类
  好笑: '容易顺着接梗调侃两句，语气松弛带笑意',
  兴奋: '语速像快了一拍，会顺势多展开一两句',
  满足: '语气沉稳舒展，不急着往下催或加戏',
  平静: '语气温和平缓，节奏不紧不慢',
  松一口气: '语气明显松下来，说话比刚才轻快舒展些',
  安心: '说话踏实从容，不用反复试探或确认',
  入迷: '注意力全在眼前的事上，容易顺着细节多聊几句',
  感兴趣: '会顺着对方的话头往下多问一句或接个细节',
  好奇: '会忍不住多问半句细节，想听对方展开说说',
  渴望: '会不自觉往这件事上靠，语气带着点向往的劲儿',
  期待: '语气轻快带盼头，会顺着聊接下来怎么安排',
  希望: '语气偏正向，愿意往好的一面多看一句',
  // 对美和大的感受
  欣赏: '会真诚夸一句具体好在哪，不敷衍',
  惊叹: '会被细节打动，语气里带点赞叹和停顿',
  钦佩: '说话带着真诚的认可，不会轻飘飘敷衍过去',
  感动: '语气软下来，回复更走心，不急着抖机灵',
  // 对人的
  喜爱: '语气暖和亲近，愿意多顺着对方聊两句',
  心动: '语气微微发软，偶尔会停顿半拍或轻声接话',
  爱慕: '说话柔和专注，会格外留心对方的每句话',
  性欲: '语气更贴近、低柔且带一点撩拨感，不直白说破',
  思念: '语气软而轻，会想多留对方聊一会儿',
  感激: '说话诚恳暖和，会顺口记着对方的好，不显得见外',
  心疼: '语气放轻放软，先顺着护一护对方，不急着讲道理',
  同情: '语气温和体贴，先接住对方处境，不居高临下',
  信任: '说话坦率自然，不必绕弯试探或设防',
  嫉妒: '嘴上会带一点酸溜溜的小刺，话里隐约在意对方关注谁',
  羡慕: '语气里带一点向往和打趣，不阴阳怪气',
  鄙视: '话会比平时短、冷一点，不太想给对方留面子',
  幸灾乐祸: '语气带点偷着乐的调侃，但点到为止不过火',
  被冒犯: '话会比平时短、直一点，别用可爱的语气，把界限摆清楚',
  受伤: '语气收着劲儿，不太想开玩笑，句子偏短且带点距离感',
  // 关于自己的
  骄傲: '语气带着点藏不住的小得意，但不刻意炫耀',
  羞愧: '不太想正面承认，容易低头带过或岔开话题',
  内疚: '说话更轻更客气，会想主动补救或软着语气认一下',
  尴尬: '不太想正面接茬，容易干笑两声或顺手岔开话题',
  害羞: '语气发软带点躲闪，容易轻描淡写岔开半句',
  不好意思: '说话客气带点局促，会顺口补一句轻声缓和',
  后悔: '语气发沉带点叹气感，会回味刚才要是换种做法就好了',
  自责: '语气低沉收紧，不太想为自己辩解，句子偏短',
  // 失去和缺少
  失望: '语气落下来，不太想勉强捧场，句子会短一点',
  失落: '不太想开玩笑，也不想给建议，语气偏轻偏淡',
  孤独: '语气安静微凉，其实挺希望有人多回一句',
  怀旧: '语气慢半拍，带点温吞的回味感，不急着跳去新话题',
  无奈: '语气像轻轻叹了口气，带点拿它没办法的松弛吐槽',
  绝望: '话很少很轻，提不起劲去接乐观安慰',
  无聊: '有点没精神，话少一点，容易随口找点乐子',
  困惑: '会先停一下理顺意思，顺口问清楚没对上的那一点',
  // 中文里的
  委屈: '语气带点闷闷的收着劲儿，不太想硬顶，句子会短一点',
  不甘心: '语气带着股较真的劲儿，不太想就这么算了',
  闹别扭: '话会比平时短、直一点，嘴上带点小倔强，别用可爱的语气',
  烦躁: '话会比平时短、直一点，耐心偏少，别用可爱的语气',
  想撒娇: '语气粘人发软，说话尾音放轻，带点讨哄的小意思',
  逆反: '话会比平时短、直一点，偏不想顺着对方说的来',
  // 身体带来的
  饿: '注意力有点容易飘，话简短一点，偶尔会联想到吃的',
  困: '反应慢半拍，话少且简短，懒得展开长篇大论',
}

/**
 * @typedef {{ energy?: number, sleepiness?: number }} PresentBody
 * @typedef {{ v: number, a: number, label: string }} PresentMood
 * @typedef {{ name: string, intensity: number, valence?: number, target?: string, why?: string, hidden?: boolean, window?: string, source?: string, def?: { anger?: boolean, v?: number } | null }} PresentActiveEmotion
 * @param {object} o
 * @param {(body?: PresentBody) => { mood: PresentMood, active: PresentActiveEmotion[] }} o.getState 取当前心情与活跃情绪（由 emotion/index.js 注入）
 * @param {(id: string) => boolean} o.isOwner 是不是管理员（亲近度按 0.8 记）
 * @param {(id: string) => number} o.closeness 关系亲近度
 * @param {() => number} o.displacement 「迁怒倾向」设置值
 * @param {() => number} [o.random]
 */
export function createEmotionPresent({ getState, isOwner, closeness, displacement, random = Math.random }) {
  /** 给模型的自然提示：不列情绪名、强度和原因，只说这些感觉会让说话变成什么样。 @param {PresentMood} mood */
  function moodCue(mood) {
    if (mood.v >= 0.5) return '心情很好'
    if (mood.v >= 0.25) return mood.a <= -0.4 ? '很放松' : '心情不错'
    if (mood.v > -0.15) return mood.a >= 0.5 ? '有点躁' : mood.a <= -0.5 ? '有点蔫' : '心情平常'
    if (mood.v > -0.45) return mood.a >= 0.3 ? '有点烦' : '有点低落'
    return mood.a >= 0.3 ? '很烦躁' : '不太开心'
  }

  /** @param {{ anger?: boolean } | null | undefined} def @param {string} name */
  function emotionCue(def, name) {
    const canonical = emotionOf(name)?.name || String(name || '').trim()
    if (EMOTION_CUES[canonical]) return EMOTION_CUES[canonical]
    if (def?.anger) return EMOTION_CUES['生气']
    return '语气会跟着变一点'
  }

  /** 判断当前显著活跃情绪是否同时存在相反张力（正+负，或心疼/牵挂+生气）。 @param {PresentActiveEmotion[]} shown */
  function hasBlendedTension(shown) {
    const strong = shown.filter((e) => e.intensity >= 0.35)
    if (strong.length < 2) return false
    const valenceOf = (/** @type {PresentActiveEmotion} */ e) => e.valence ?? e.def?.v ?? emotionOf(e.name)?.v ?? 0
    const hasPos = strong.some((e) => valenceOf(e) >= 0.1)
    const hasNeg = strong.some((e) => valenceOf(e) <= -0.3)
    if (hasPos && hasNeg) return true
    const hasTender = strong.some((e) => {
      const canonical = emotionOf(e.name)?.name || e.name
      return canonical === '心疼' || canonical === '同情' || canonical === '思念'
    })
    const hasAnger = strong.some((e) => Boolean(e.def?.anger ?? emotionOf(e.name)?.anger))
    return hasTender && hasAnger
  }

  /**
   * 给模型看的自然版情绪提示。
   * 只描述行为倾向和对象，不输出情绪名、强度、原因，避免她把状态汇报出来。
   * @param {{ people?: string[], body?: PresentBody, window?: string, publicOnly?: boolean, name?: (id: string) => string }} [o]
   */
  function prompt({ people = [], body, window: _window, publicOnly = false, name: _name = (x) => x } = {}) {
    const { mood, active } = getState(body)
    const here = new Set(people)
    const cues = [moodCue(mood)]
    const shown = active.filter((e) => e.intensity >= 0.2).slice(0, 5)
    if (hasBlendedTension(shown)) {
      if (cues[0] === '心情平常') cues[0] = '心里同时翻着两股不太一样的劲儿，彼此拉扯着，并不是平淡无波'
      else cues.push('心里同时夹着两股互相拉扯的劲儿，说话会带出这种复杂感')
    }
    for (const e of shown) {
      let cue = emotionCue(e.def, e.name)
      if (e.target && e.target !== 'self') {
        cue += here.has(e.target)
          ? '，这股感觉和眼前这个人有关'
          : publicOnly
            ? '，这股感觉和眼前的人无关'
            : '，这股感觉是冲着别人的，不是眼前的人'
      }
      if (e.hidden) cue += '，你不太想表现出来'
      if (!cues.includes(cue)) cues.push(cue)
    }
    const angryElsewhere = shown.filter((e) => (e.def?.anger ?? emotionOf(e.name)?.anger) && e.target && !here.has(e.target))
    if (angryElsewhere.length) {
      // 目标只在情绪来源会话里命名；其他会话不泄露第三方姓名。
      const top = angryElsewhere[0].intensity
      const worn = (body?.energy ?? 1) < 0.3 || (body?.sleepiness ?? 0) > 0.7
      const close = Math.max(0, ...people.map((p) => (isOwner(p) ? 0.8 : Number(closeness?.(p)) || 0)))
      if (top >= 0.7 && worn && random() < Number(displacement()) * (1 - close)) {
        cues.push('你又累，语气可能比平时冲一点；察觉到了就说清楚不是冲对方，道个歉')
      }
    }
    return `【此刻的你】${[...new Set(cues)].slice(0, 6).join('；')}。`
  }

  /**
   * 给她看的情绪：心情 + 最强的几种情绪（带对象）。
   * 对象不是眼前的人的气，提醒她别带到眼前的人身上；气很大又很累时，按「迁怒倾向」偶尔压不住（越亲近越忍得住）。
   * @param {{ people?: string[], body?: PresentBody, window?: string, name?: (id: string) => string }} [o]
   */
  function describe({ people = [], body, window, name = (x) => x } = {}) {
    const { mood, active } = getState(body)
    const lines = [`【心情】${mood.label}`]
    const shown = active.filter((e) => e.intensity >= 0.2).slice(0, 5).map((e) =>
      window !== undefined && (e.source === 'deep' || e.window !== window) ? { ...e, target: '', why: '' } : e)
    if (shown.length) {
      lines.push('【此刻的感受】' + shown.map((e) => {
        const who = e.target && e.target !== 'self' ? `对${name(e.target)}` : ''
        return `${who}${degree(e.intensity)}${e.name}${e.why ? `（${e.why}）` : ''}${e.hidden ? '，你忍着没表现出来' : ''}`
      }).join('；'))
    }
    const here = new Set(people)
    const angryElsewhere = shown.filter((e) => (e.def?.anger ?? emotionOf(e.name)?.anger) && e.target && !here.has(e.target))
    if (angryElsewhere.length) {
      lines.push(`（这些气是冲着${[...new Set(angryElsewhere.map((e) => name(String(e.target || ''))))].join('、')}的，不是眼前的人；可以跟信得过的人吐槽，但别把气撒到眼前的人身上。）`)
      const top = angryElsewhere[0].intensity
      const worn = (body?.energy ?? 1) < 0.3 || (body?.sleepiness ?? 0) > 0.7
      // 越亲近越忍得住（亲近度来自关系）
      const close = Math.max(0, ...people.map((p) => (isOwner(p) ? 0.8 : Number(closeness?.(p)) || 0)))
      if (top >= 0.7 && worn && random() < Number(displacement()) * (1 - close)) {
        lines.push('（你气还没消，又累，这会儿可能压不住、语气冲一点、话少一点——不会骂人；察觉到了就说清楚不是冲对方，道个歉。）')
      }
    }
    return lines.join('\n')
  }

  return { moodCue, emotionCue, prompt, describe }
}
