// 语音转文字：云端 ASR、QQ 网关和 DSH SenseVoice。

/**
 * @param {{
 *   getConfig: () => { voice: { asrApi?: { prefer?: string } & Record<string, unknown> } & Record<string, unknown> },
 *   channelOf: (chatId: string) => { voiceWav?: (rec: unknown) => Promise<Buffer>, voiceText?: (msg: unknown) => Promise<string> } | null | undefined,
 *   log: import('../../types/kith-core.d.ts').Logger,
 *   dsh: { get: (k: string) => Record<string, unknown> | null | undefined },
 *   toMono16k: (wav: Buffer) => Buffer,
 *   asrConfigured: (voiceCfg: { asrApi?: Record<string, unknown> }) => boolean,
 *   transcribeAudio: (wav: Buffer, voiceCfg: { asrApi?: Record<string, unknown> }, log: import('../../types/kith-core.d.ts').Logger) => Promise<string>,
 * }} deps
 */
export function createTranscriber({
  getConfig, channelOf, log, dsh, toMono16k, asrConfigured, transcribeAudio,
}) {
  /** @param {unknown} err */
  const errMsg = (err) => (err instanceof Error ? err.message : String(err))
  /** QQ 语音是 silk：让网关转成 wav，再统一成 16kHz 单声道 PCM16。 @param {unknown} rec @param {Buffer | null | undefined} suppliedWav @param {string} chatId */
  async function recordWav(rec, suppliedWav, chatId) {
    if (suppliedWav) return toMono16k(suppliedWav)
    const channel = channelOf(chatId)
    if (!channel?.voiceWav) throw new Error('这个平台取不了语音')
    return toMono16k(await channel.voiceWav(rec))
  }

  /** @param {unknown} rec @param {Buffer | null | undefined} suppliedWav @param {string} chatId */
  async function localTranscribe(rec, suppliedWav, chatId) {
    const stt = /** @type {{ resolve?: (o: { audio: Uint8Array }) => unknown, transcribe?: (spec: unknown, signal: AbortSignal) => Promise<unknown>, snapshot?: () => { selection?: { providerId?: string }, providers?: Array<{ id?: string, preparation?: { phase?: string } }> }, prepare?: (id?: string) => void } | null | undefined} */ (dsh.get('speechToText'))
    if (!stt || typeof stt.resolve !== 'function' || typeof stt.transcribe !== 'function') throw new Error('DSH 没开启语音输入')
    // 模型还没下载好：顺手开始准备（下载一次，之后常驻），这一条先算没听清
    const snap = typeof stt.snapshot === 'function' ? stt.snapshot() : null
    const pid = snap?.selection?.providerId
    const prov = snap?.providers?.find((p) => p.id === pid)
    if (prov && prov.preparation && !['ready', 'standby'].includes(String(prov.preparation.phase || ''))) {
      try { stt.prepare?.(pid) } catch {}
      throw new Error(`识别模型还在准备（${prov.preparation.phase}）`)
    }
    const spec = stt.resolve({ audio: new Uint8Array(await recordWav(rec, suppliedWav, chatId)) })
    const r = await stt.transcribe(spec, AbortSignal.timeout(60000))
    const recRes = r && typeof r === 'object' ? /** @type {{ text?: unknown, transcript?: unknown }} */ (r) : null
    const text = typeof r === 'string' ? r : recRes?.text || recRes?.transcript
    return text ? String(text).trim() : ''
  }

  /** @param {{ records: unknown[], chatId?: string }} msg @param {Buffer | null} [suppliedWav] */
  async function transcribe(msg, suppliedWav) {
    const cid = msg.chatId || ''
    for (const rec of msg.records) {
      const voiceCfg = getConfig().voice
      const viaCloud = async () => {
        if (!asrConfigured(voiceCfg)) return ''
        try { return await transcribeAudio(await recordWav(rec, suppliedWav, cid), voiceCfg, log) } catch (error) {
          log.debug('云端语音识别失败：', errMsg(error))
          return ''
        }
      }
      const viaQq = async () => {
        if (suppliedWav) return ''
        try {
          const channel = channelOf(cid)
          return channel?.voiceText ? await channel.voiceText(msg) : ''
        } catch (error) {
          log.debug('QQ 语音转文字失败：', errMsg(error))
          return ''
        }
      }
      const order = voiceCfg.asrApi?.prefer === 'cloud' ? [viaCloud, viaQq] : [viaQq, viaCloud]
      for (const via of order) {
        const text = await via()
        if (text) return `[语音] ${text}`
      }
      try {
        const text = await localTranscribe(rec, suppliedWav, cid)
        if (text) return `[语音] ${text}`
      } catch (error) {
        log.debug('本地语音识别失败：', errMsg(error))
      }
      return '[发来一条语音，没听清]'
    }
    return ''
  }

  return { transcribe, localTranscribe, recordWav }
}
