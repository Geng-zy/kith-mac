// 心智适配器启动/关闭：迁移旧数据、同步人格、快照、定时器、资源回收。
/** @param {unknown} error */
const errMsg = (error) => (error instanceof Error ? error.message : String(error))

const DEFAULT_INFER_RETRY_DELAY_MS = 15_000

/** 启动阶段常见的模型/鉴权未就绪错误，适合尝试回退模型或短暂延迟重试。 @param {unknown} error */
function isTransientModelBootError(error) {
  return /no\s*api\s*key|api\s*key|模型未就绪|没有可用模型|no\s*model|provider.*not\s*(?:ready|found|configured)|未配置模型/i.test(errMsg(error))
}

/** 从配置中挑一个已明确配置好的可用回退模型（如 chatModels.privateDefault）。
 * @param {Record<string, unknown> | null | undefined} cfg
 * @returns {{ provider: string, model: string } | null}
 */
function pickFallbackModel(cfg) {
  if (!cfg || typeof cfg !== 'object') return null
  const cm = cfg.chatModels && typeof cfg.chatModels === 'object' ? /** @type {Record<string, unknown>} */ (cfg.chatModels) : null
  if (!cm) return null
  const defModel = cfg.model && typeof cfg.model === 'object' ? /** @type {{ provider?: unknown, model?: unknown }} */ (cfg.model) : null
  const defKey = defModel?.provider && defModel?.model ? `${String(defModel.provider).trim()}/${String(defModel.model).trim()}` : ''
  /** @type {unknown[]} */
  const candidates = [cm.privateDefault, cm.groupDefault]
  if (cm.privates && typeof cm.privates === 'object') candidates.push(...Object.values(cm.privates))
  if (cm.groups && typeof cm.groups === 'object') candidates.push(...Object.values(cm.groups))
  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue
    const rec = /** @type {{ provider?: unknown, model?: unknown }} */ (item)
    const provider = String(rec.provider || '').trim()
    const model = String(rec.model || '').trim()
    if (!provider || !model) continue
    if (defKey && `${provider}/${model}` === defKey) continue
    return { provider, model }
  }
  return null
}

/**
 * @param {{
 *   opts: { legacyDir?: string, heavyBusy?: () => boolean, getConfig?: () => Record<string, unknown> | undefined, inferRetryDelayMs?: number },
 *   log: import('../../types/kith-mind.d.ts').MindLog,
 *   mind: ReturnType<typeof import('../mind/index.js').createMind>,
 *   local: { idleCheck: () => void, stop: () => void },
 *   localEmbedding: { close?: () => void },
 *   migrateLegacy: (mind: ReturnType<typeof import('../mind/index.js').createMind>, dir: string, log: import('../../types/kith-mind.d.ts').MindLog) => Promise<unknown>,
 *   replayDeletionsAfterRestore: () => Promise<unknown>,
 *   outreach: { noteContact: (at: number) => void, lastContact: () => number },
 *   resolveOwnerAbsence: (at: number) => unknown,
 *   syncPersona: (reason: string) => unknown,
 *   importLegacySocial: () => unknown,
 *   inferTraits: (o?: { force?: boolean, model?: { provider: string, model: string } }) => Promise<unknown>,
 *   dailySnapshot: () => unknown,
 *   encodeTick: () => unknown,
 *   bodyTick: () => Promise<unknown>,
 *   innerTick: () => Promise<unknown>,
 *   inner: { abort: () => void },
 *   drain: () => unknown,
 *   isClosed: () => boolean,
 *   setClosed: () => void,
 * }} deps
 */
export function createLifecycle({ opts, log, mind, local, localEmbedding, migrateLegacy, replayDeletionsAfterRestore, outreach, resolveOwnerAbsence, syncPersona, importLegacySocial, inferTraits, dailySnapshot, encodeTick, bodyTick, innerTick, inner, drain, isClosed, setClosed }) {
  /** @type {ReturnType<typeof setInterval> | null} */
  let timer = null
  /** @type {ReturnType<typeof setInterval> | null} */
  let encodeTimer = null
  /** @type {ReturnType<typeof setInterval> | null} */
  let sleepTimer = null
  /** @type {ReturnType<typeof setInterval> | null} */
  let innerTimer = null
  /** @type {ReturnType<typeof setTimeout> | null} */
  let inferRetryTimer = null

  /** 尝试默认模型推特质；遇到启动阶段模型未就绪时自动回退到已配置的可用模型。 @returns {Promise<{ ok: boolean, retryable?: boolean, error?: unknown }>} */
  async function tryInferWithFallback() {
    try {
      await inferTraits()
      return { ok: true }
    } catch (error) {
      if (isClosed()) return { ok: true }
      if (!isTransientModelBootError(error)) return { ok: false, retryable: false, error }
      const fallback = pickFallbackModel(opts.getConfig?.())
      if (fallback) {
        try {
          await inferTraits({ model: fallback })
          log.debug(`从人格卡推特质已回退到可用模型：${fallback.provider}/${fallback.model}`)
          return { ok: true }
        } catch (fallbackErr) {
          if (isClosed()) return { ok: true }
          return { ok: false, retryable: isTransientModelBootError(fallbackErr), error: fallbackErr }
        }
      }
      return { ok: false, retryable: true, error }
    }
  }

  async function runStartupInferTraits() {
    const first = await tryInferWithFallback()
    if (first.ok || isClosed()) return
    if (!first.retryable) {
      log.warn('从人格卡推特质失败（下次启动再试）：', errMsg(first.error))
      return
    }
    const delayMs = Math.max(0, Number(opts.inferRetryDelayMs ?? DEFAULT_INFER_RETRY_DELAY_MS))
    log.debug(`启动推特质遇到模型未就绪（${errMsg(first.error)}），将在 ${Math.round(delayMs / 1000)} 秒后重试 1 次`)
    inferRetryTimer = setTimeout(() => {
      inferRetryTimer = null
      if (isClosed()) return
      void tryInferWithFallback().then((second) => {
        if (!second.ok && !isClosed()) log.warn('从人格卡推特质失败（下次启动再试）：', errMsg(second.error))
      })
    }, delayMs)
    inferRetryTimer.unref?.()
  }

  async function start() {
    if (opts.legacyDir) {
      try {
        await migrateLegacy(mind, opts.legacyDir, log)
      } catch (error) {
        log.warn('旧数据迁移失败（下次启动再试）：', errMsg(error))
      }
    }
    if (isClosed()) return
    await replayDeletionsAfterRestore()
    if (isClosed()) return
    outreach.noteContact(mind.lastOwnerMessageAt())
    resolveOwnerAbsence(outreach.lastContact())
    syncPersona('migration')
    try { importLegacySocial() } catch (error) { log.warn('旧的人物印象没并进关系：', errMsg(error)) }
    void runStartupInferTraits()
    dailySnapshot()
    timer = setInterval(dailySnapshot, 3600000)
    timer.unref?.()
    encodeTimer = setInterval(() => { Promise.resolve(encodeTick()).catch((error) => log.warn('记忆编码出错：', errMsg(error))) }, 60000)
    encodeTimer.unref?.()
    sleepTimer = setInterval(() => { bodyTick().catch((error) => log.warn('身体推进出错：', errMsg(error))) }, 60000)
    sleepTimer.unref?.()
    innerTimer = setInterval(() => {
      innerTick().catch((error) => log.warn('内心活动出错：', errMsg(error)))
      local.idleCheck()
      if (opts.heavyBusy?.()) local.stop()
    }, 30000)
    innerTimer.unref?.()
  }

  let closing = false
  async function close() {
    if (closing) return
    closing = true
    setClosed()
    inner.abort()
    if (inferRetryTimer) {
      clearTimeout(inferRetryTimer)
      inferRetryTimer = null
    }
    for (const t of [timer, encodeTimer, sleepTimer, innerTimer]) if (t) clearInterval(t)
    timer = encodeTimer = sleepTimer = innerTimer = null
    try { await Promise.race([Promise.resolve(drain?.()).catch(() => {}), new Promise((r) => setTimeout(r, 5000))]) } catch {}
    try { local.stop() } catch {}
    localEmbedding.close?.()
    mind.close()
  }

  return { start, close }
}
