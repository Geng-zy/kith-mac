// 记忆的「模型与向量」调用：一次问模型（带预算）、把经历算成向量、把查询算成向量。
// 从 memory/index.js 抽出来：那边是记忆本身（入库、检索、复习、遗忘），
// 这边只是三种**对外调用**——都带预算/超时/失败退避，且都要读「当前接的是哪个模型」。
//
// 能力用 getter 注入：think/embed 是由 connect() 事后接上的（let 变量），直接传值会拿到 null。

/**
 * @typedef {{ id: string, gist: string }} EmbedEpisode
 * @param {{
 *   getThink: () => ((req: { scene: string, system: string, text: string, maxTokens: number }) => Promise<string | { text?: string, tokens?: number }>) | null | undefined,
 *   getEmbed: () => ((texts: string[], opts?: { query?: boolean }) => Promise<number[][] | null>) | null | undefined,
 *   getEmbedModel: () => string,
 *   canEmbed: () => boolean,
 *   budget: { reserve: (scene: string, est: number) => ((used?: number) => void) | null },
 *   vectors: { has: (id: string, model: string) => boolean, put: (id: string, model: string, vec: number[], hash?: string) => void },
 *   row: (id: string) => EmbedEpisode | null,
 *   log: import('../../../types/kith-mind.d.ts').MindLog,
 *   estimateTokens: (s: string) => number,
 *   queueJob: (kind: string, ref: unknown, data?: Record<string, unknown>) => void,
 *   hash: (gist: string) => string,
 * }} o
 */
export function createEmbeddingOps({ getThink, getEmbed, getEmbedModel, canEmbed, budget, vectors, row, log, estimateTokens, queueJob, hash }) {
  /** @param {string} scene @param {string} system @param {string} text @param {number} [maxTokens] */
  async function ask(scene, system, text, maxTokens = 1200) {
    const think = getThink()
    if (!think) throw new Error('没接模型')
    const est = estimateTokens(system) + estimateTokens(text) + maxTokens
    // 隐私判断是安全闸，不占用后台创作预算；否则预算耗尽会把所有出站都卡死。
    const finish = scene === 'privacy' ? () => {} : budget.reserve(scene, est)
    if (!finish) {
      throw Object.assign(new Error('今天的后台预算用完了'), { code: 'BUDGET', budgetEstimate: est })
    }
    try {
      const r = await think({ scene, system, text, maxTokens })
      const out = typeof r === 'string' ? r : String(r?.text || '')
      const used = typeof r === 'object' && r && typeof r.tokens === 'number' ? r.tokens : estimateTokens(system) + estimateTokens(text) + estimateTokens(out)
      finish(used)
      return out
    } finally { finish() }
  }

  // ---------- 向量 ----------
  /** @param {string[]} ids */
  async function embedEpisodes(ids) {
    const model = getEmbedModel()
    const list = ids.map(row).filter(/** @type {(e: EmbedEpisode | null) => e is EmbedEpisode} */ ((e) => Boolean(e))).filter((e) => !vectors.has(e.id, model))
    const embedFn = getEmbed()
    if (!list.length || !canEmbed() || !embedFn) {
      for (const e of list) queueJob('embed', e.id)
      return 0
    }
    try {
      const vs = await embedFn(list.map((e) => e.gist))
      if (!Array.isArray(vs)) return 0
      let written = 0
      if (getEmbedModel() !== model) return written
      list.forEach((e, i) => {
        if (row(e.id)?.gist !== e.gist || !vs[i]?.length) return
        vectors.put(e.id, model, vs[i], hash(e.gist))
        written++
      })
      return written
    } catch (error) {
      log.debug('算向量失败，稍后再算：', error instanceof Error ? error.message : String(error))
      for (const e of list) if (row(e.id)) queueJob('embed', e.id)
      return 0
    }
  }
  /** @param {string} text @param {number} [timeoutMs] */
  async function embedText(text, timeoutMs = 4000) {
    const embedFn = getEmbed()
    if (!canEmbed() || !embedFn || !String(text || '').trim()) return null
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let timer
    try {
      const model = getEmbedModel()
      const r = await Promise.race([embedFn([text], { query: true }), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('超时')), timeoutMs) })])
      return model === getEmbedModel() && Array.isArray(r) ? r[0] || null : null
    } catch (error) {
      log.debug('线索算向量失败：', error instanceof Error ? error.message : String(error))
      return null
    } finally { clearTimeout(timer) }
  }


  return { ask, embedEpisodes, embedText }
}
