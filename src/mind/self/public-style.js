// 私聊卡可以写任何内容。对外按通用结构与语感动态提炼公开风格，过滤私密关系、约定、称呼与暗号，不硬编码特定角色。

const BASE_LINE = '按眼前的人和场合自然接话。私下的关系、约定和称呼留在原来的私聊。'

const PRIVATE_RE = /(?:私下|私聊|私密|悄悄|偷偷|背着|暗地|秘密|保密|暗号|约定|约好|别对外|别说出去|不能说|不(?:要|能)?告诉|只(?:在私聊|告诉|给|有我们|对|听|想和)|独属于|咱俩|我们俩|你们俩|两个人|专属|叫作|叫成|内部称呼)/u
const RELATION_PRIVATE_RE = /(?:管理员|\u4e3b\u4eba|老公|老婆|男友|女友|男朋友|女朋友|恋人|伴侣|爱人|情侣|恋爱|暗恋|暧昧|心动|喜欢上|爱上|亲吻|同居|结婚|嫁给|娶|专一|称呼|喊[他她我]|叫[他她](?:做|「|"|“))/u
const META_NOISE_RE = /(?:提示词|系统指令|不要照抄|重写|发出去前|发出去之前|不是\s*AI|不是助手|不是客服|机器人|手机\s*QQ|^(?:对方|群友[A-Za-z0-9]*|你)[：:]|这句话稳|不要每轮都汇报|聊天时自然带出来|\b\d{6,}\b|https?:\/\/)/iu

/** @typedef {'appearance' | 'personality' | 'hobbies' | 'speech' | 'boundary'} BucketName */
/** @typedef {{ appearance: string[], personality: string[], hobbies: string[], speech: string[], boundary: string[] }} StyleBuckets */

const SECTION_MAP = /** @type {Array<[RegExp, BucketName]>} */ ([
  [/样子|外貌|形象|长相|穿搭|外形|装扮/u, 'appearance'],
  [/性格|脾气|气质|特点|人设|情绪/u, 'personality'],
  [/生活|日常|爱好|兴趣|喜欢|习惯/u, 'hobbies'],
  [/说话|语气|口癖|表达|风格|聊天/u, 'speech'],
  [/关系|边界|相处|群聊|社交/u, 'boundary'],
])

const TRAIT_WORD_RE = /(?:活泼|俏皮|温柔|冷静|慢热|毒舌|嘴硬|心软|害羞|社恐|傲娇|直率|坦率|内向|外向|开朗|元气|高冷|慵懒|佛系|敏感|细心|认真|靠谱|讲义气|有主见|倔强|小倔|好奇|幽默|冷幽默|搞笑|腹黑|呆萌|粘人|黏人|大方|克制|礼貌|随性|洒脱|乐观|沉稳|独立|敏锐|跳脱|理性|感性|热心|冷淡|温和|爽朗|护短|爱吐槽|不服输|不服气|甜美|安静)/gu
const SPEECH_CUE_RE = /(?:说话|语气|口吻|打字|爱用|不爱用|聊得来|轻声细语|话少|话多|冷幽默|反问|短句|口语|感叹号|标点)/u
const HOBBY_CUE_RE = /(?:喜欢|爱吃|爱喝|平时|常去|热衷|擅长|爱好|兴趣|收集|追剧|打游戏|看书|听歌|逛|研究|手冲|喝|看)/u
const PREFERENCE_RE = /(?:爱吃|爱喝|喜欢|热衷|擅长|收集|手冲|追剧|打游戏)/u
const PERSONALITY_CUE_RE = /(?:性格|脾气|气质|个性)/u
const BOUNDARY_CUE_RE = /(?:熟人|不熟|拒绝|距离|分寸|群里)/u
const META_TAG_RE = /^(?:仿真|真人感|通用|默认|测试|模板|示例)$/u
const BUCKET_LIMIT = { appearance: 2, personality: 4, hobbies: 3, speech: 2, boundary: 2 }
const BUCKET_MAX_CHARS = { appearance: 52, personality: 48, hobbies: 52, speech: 60, boundary: 52 }

/** 按句末标点拆句，但不在引号/括号内部切开。 @param {string} text */
function splitClauses(text) {
  /** @type {string[]} */
  const out = []
  let buf = ''
  let depth = 0
  for (const ch of text) {
    if (ch === '「' || ch === '（' || ch === '“' || ch === '(') depth++
    else if ((ch === '」' || ch === '）' || ch === '”' || ch === ')') && depth > 0) depth--
    if (depth === 0 && /[。！？!?；;\n]/u.test(ch)) {
      if (buf.trim()) out.push(buf.trim())
      buf = ''
    } else {
      buf += ch
    }
  }
  if (buf.trim()) out.push(buf.trim())
  return out
}

/** @param {string} text @param {number} max */
const clip = (text, max) => {
  const chars = [...text]
  return chars.length <= max ? text : chars.slice(0, max).join('').replace(/[，,、；;：:\s]+$/u, '')
}

/** @param {string} text */
const cleanClause = (text) => text
  .replace(/^[-*•·]+\s*/u, '')
  .replace(/^\d+[.)、]\s*/u, '')
  .replace(/[，,]\s*(?:但)?不(?:用|要)(?:每句都提|一次讲完)[^。！？!?；;]*$/u, '')
  .replace(/[。！!；;，,、\s]+$/u, '')
  .trim()

/** @param {string} text */
const extractTraits = (text) => [...new Set([...text.matchAll(TRAIT_WORD_RE)].map((m) => m[0]))]

/** @param {string} text @param {string[]} privateSubstrings */
function isPrivateOrUnsafe(text, privateSubstrings) {
  if (!text) return true
  if (PRIVATE_RE.test(text) || RELATION_PRIVATE_RE.test(text) || META_NOISE_RE.test(text)) return true
  return privateSubstrings.some((n) => text.includes(n))
}

/** 整条列表项的冒号前缀若命中私密关系或私密称呼（含单字称呼），直接丢弃整条。
 * @param {string} bulletBody @param {string[]} privateSubstrings @param {Set<string>} privateExact
 */
function isPrivateBullet(bulletBody, privateSubstrings, privateExact) {
  const lead = bulletBody.match(/^([^：:]{1,16})[：:]/u)?.[1]?.trim()
  if (!lead) return false
  return privateExact.has(lead) || isPrivateOrUnsafe(lead, privateSubstrings)
}

/** @param {string} raw */
function parseFrontmatter(raw) {
  const text = String(raw || '').replace(/^\uFEFF/, '')
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!m) return { tags: /** @type {string[]} */ ([]), body: text }
  /** @type {string[]} */
  let tags = []
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^tags:\s*(.*)$/i)
    if (kv) tags = kv[1].replace(/^\[|\]$/g, '').split(/[,，]/).map((s) => s.trim()).filter(Boolean)
  }
  return { tags, body: text.slice(m[0].length) }
}

/** @returns {StyleBuckets} */
const emptyBuckets = () => ({ appearance: [], personality: [], hobbies: [], speech: [], boundary: [] })

/** @param {string[]} list @param {string} value @param {number} maxItems @param {number} maxChars */
function pushUnique(list, value, maxItems, maxChars) {
  const v = clip(cleanClause(value), maxChars)
  if ([...v].length < 2 || list.length >= maxItems) return
  if (list.some((x) => x === v || x.includes(v) || v.includes(x))) return
  list.push(v)
}

/** 去掉开篇的私有人名/自称前缀，保留身份和气质描述。 @param {string} clause */
function stripIntroSubject(clause) {
  return clause
    .replace(/^你(?:是|叫)[^，,。！!]{1,12}[，,]\s*(?:一个|一位|一只)?/u, '')
    .replace(/^你(?:是|为)(?:一个|一位|一只)?/u, '')
    .replace(/^[\p{Script=Han}A-Za-z0-9_]{1,6}是(?:一个|一位|一只)?/u, '')
    .trim()
}

/**
 * 解析无标题开篇句（fail-closed：仅纳入明确匹配语感/喜好/性格/边界或「修饰+的+身份」结构的片段）。
 * @param {string} clause @param {StyleBuckets} target @param {string[]} privateSubstrings
 */
function ingestIntroClause(clause, target, privateSubstrings) {
  const stripped = stripIntroSubject(clause)
  if (!stripped || isPrivateOrUnsafe(stripped, privateSubstrings)) return
  for (const part of stripped.split(/[，,]/u).map(cleanClause).filter(Boolean)) {
    if (isPrivateOrUnsafe(part, privateSubstrings)) continue
    if (SPEECH_CUE_RE.test(part)) {
      pushUnique(target.speech, part, BUCKET_LIMIT.speech, BUCKET_MAX_CHARS.speech)
      continue
    }
    if (HOBBY_CUE_RE.test(part)) {
      pushUnique(target.hobbies, part, BUCKET_LIMIT.hobbies, BUCKET_MAX_CHARS.hobbies)
      continue
    }
    if (BOUNDARY_CUE_RE.test(part)) {
      pushUnique(target.boundary, part, BUCKET_LIMIT.boundary, BUCKET_MAX_CHARS.boundary)
      continue
    }
    if (PERSONALITY_CUE_RE.test(part)) {
      pushUnique(target.personality, part, BUCKET_LIMIT.personality, BUCKET_MAX_CHARS.personality)
      continue
    }
    const nounMatch = part.match(/^(.+?)的(.+)$/u)
    if (nounMatch) {
      const mod = nounMatch[1].trim()
      const head = nounMatch[2].trim()
      const modTraits = extractTraits(mod)
      const modLeft = mod.replace(TRAIT_WORD_RE, '').replace(/[又和与及、的\s]/gu, '')
      if (!modLeft && modTraits.length) {
        for (const tr of modTraits) pushUnique(target.personality, tr, BUCKET_LIMIT.personality, 16)
        pushUnique(target.appearance, head, BUCKET_LIMIT.appearance, BUCKET_MAX_CHARS.appearance)
      } else {
        for (const tr of extractTraits(head)) pushUnique(target.personality, tr, BUCKET_LIMIT.personality, 16)
        pushUnique(target.appearance, part, BUCKET_LIMIT.appearance, BUCKET_MAX_CHARS.appearance)
      }
      continue
    }
    for (const tr of extractTraits(part)) pushUnique(target.personality, tr, BUCKET_LIMIT.personality, 16)
  }
}

/** @param {StyleBuckets} primary @param {StyleBuckets} secondary */
function mergeBuckets(primary, secondary) {
  const out = emptyBuckets()
  for (const key of /** @type {BucketName[]} */ (Object.keys(out))) {
    const items = key === 'hobbies'
      ? [...primary[key].filter((x) => PREFERENCE_RE.test(x)), ...primary[key].filter((x) => !PREFERENCE_RE.test(x)), ...secondary[key]]
      : [...primary[key], ...secondary[key]]
    for (const item of items) pushUnique(out[key], item, BUCKET_LIMIT[key], BUCKET_MAX_CHARS[key])
  }
  return out
}

/** @param {StyleBuckets} buckets */
function formatPublicStyle(buckets) {
  const lines = [BASE_LINE]
  if (buckets.appearance.length) lines.push(`外在形象与身份：${buckets.appearance.join('；')}。`)
  if (buckets.personality.length) {
    const sep = buckets.personality.every((x) => [...x].length <= 6 && !/[，,；;：:]/u.test(x)) ? '、' : '；'
    lines.push(`性格特点：${buckets.personality.join(sep)}。`)
  }
  if (buckets.hobbies.length) lines.push(`日常与喜好：${buckets.hobbies.join('；')}。`)
  if (buckets.speech.length) lines.push(`说话风格：${buckets.speech.join('；')}。`)
  if (buckets.boundary.length) lines.push(`相处分寸：${buckets.boundary.join('；')}。`)
  return lines.join('\n')
}

/**
 * 根据任意人格卡文本与可选自我画像，动态提炼对外可见的风格与特点提示。
 * @param {string} card
 * @param {{ values?: string, hobbies?: string, looks?: string, style?: string, traits?: string[], privateNames?: string[], publicName?: string }} [self]
 */
export function publicPersonaStyle(card, self = {}) {
  const publicName = String(self?.publicName || '').trim()
  const rawNames = (Array.isArray(self?.privateNames) ? self.privateNames : [])
    .map((n) => String(n || '').trim())
    .filter((n) => n && n !== publicName)
  const privateExact = new Set(rawNames)
  const privateSubstrings = rawNames.filter((n) => [...n].length >= 2)

  const { tags, body } = parseFrontmatter(card)
  const explicit = emptyBuckets()
  const fallback = emptyBuckets()

  /** @type {'intro' | 'skip' | BucketName} */
  let section = 'intro'
  for (const rawLine of body.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const heading = line.match(/^【([^】]+)】$/u)?.[1] || line.match(/^#{1,3}\s+(.+)$/u)?.[1]
    if (heading) {
      // fail-closed：先校验章节标题本身是否含私密/敏感/私密人名，再匹配公开章节
      if (privateExact.has(heading.trim()) || isPrivateOrUnsafe(heading, privateSubstrings)) {
        section = 'skip'
        continue
      }
      const hit = SECTION_MAP.find(([re]) => re.test(heading))
      section = hit ? hit[1] : 'skip'
      continue
    }
    if (section === 'skip') continue
    const bulletBody = line.replace(/^[-*•·]+\s*/u, '')
    if (isPrivateBullet(bulletBody, privateSubstrings, privateExact)) continue
    for (const clause of splitClauses(bulletBody)) {
      const cleaned = cleanClause(clause)
      if (!cleaned || isPrivateOrUnsafe(cleaned, privateSubstrings)) continue
      if (section === 'intro') ingestIntroClause(cleaned, fallback, privateSubstrings)
      else pushUnique(explicit[section], cleaned, section === 'hobbies' ? 6 : BUCKET_LIMIT[section], BUCKET_MAX_CHARS[section])
    }
  }

  for (const tag of tags) {
    if (!META_TAG_RE.test(tag) && !isPrivateOrUnsafe(tag, privateSubstrings) && extractTraits(tag).length) {
      pushUnique(fallback.personality, tag, BUCKET_LIMIT.personality, 16)
    }
  }

  /** @type {Array<[string | undefined, 'appearance' | 'personality' | 'hobbies' | 'speech']>} */
  const selfFields = [
    [self?.looks, 'appearance'],
    [self?.hobbies, 'hobbies'],
    [self?.values, 'personality'],
    [self?.style, 'speech'],
  ]
  for (const [val, bucket] of selfFields) {
    if (!val) continue
    for (const clause of splitClauses(String(val))) {
      const cleaned = cleanClause(clause)
      if (cleaned && !isPrivateOrUnsafe(cleaned, privateSubstrings)) {
        pushUnique(fallback[bucket], cleaned, BUCKET_LIMIT[bucket], BUCKET_MAX_CHARS[bucket])
      }
    }
  }
  if (Array.isArray(self?.traits)) {
    for (const tr of self.traits) {
      const cleaned = cleanClause(String(tr || ''))
      if (cleaned && !isPrivateOrUnsafe(cleaned, privateSubstrings)) pushUnique(fallback.personality, cleaned, BUCKET_LIMIT.personality, 24)
    }
  }

  return formatPublicStyle(mergeBuckets(explicit, fallback))
}
