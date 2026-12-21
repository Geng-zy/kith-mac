// 多后端视频生成：MiniMax Hailuo（v1/video_generation 异步流程）与通用自定义异步 HTTP（create → poll → download）。
// 强制执行公网 URL / 重定向 SSRF 校验、指数退避轮询、超时中止与文件大小限制。

import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { assertPublicUrl, fetchGuarded, parseHeaderText, readResponseBytes, withTimeoutSignal } from '../../core/net.js'
import { dotted } from '../../features/imagegen-template.js'

const MAX_VIDEO_BYTES = 120 * 1024 * 1024
const MINIMAX_BASE_DEFAULT = 'https://api.minimax.io'

/** @param {unknown} error */
const errMsg = (error) => (error instanceof Error ? error.message : String(error))

/** @param {number} ms @param {AbortSignal} [signal] */
function defaultPause(ms, signal) {
  return delay(Math.max(0, ms), undefined, signal ? { signal } : undefined)
}

/**
 * 解析按行分隔的请求头文本，支持 `{{apiKey}}` 占位符替换（复用 core/net.parseHeaderText）。
 * @param {unknown} raw
 * @param {string} apiKey
 * @returns {Record<string, string>}
 */
function parseHeaders(raw, apiKey) {
  const out = parseHeaderText(raw)
  for (const [k, v] of Object.entries(out)) {
    const resolved = v.replaceAll('{{apiKey}}', apiKey).replaceAll('{apiKey}', apiKey)
    if (!/[\r\n]/.test(resolved)) out[k] = resolved
    else delete out[k]
  }
  return out
}

/**
 * 填充请求模板，字符串字段自动 JSON 转义以防注入。
 * @param {unknown} tpl
 * @param {{ prompt: string, seconds: number, model: string, reqid: string, taskId?: string }} vars
 * @returns {string}
 */
function fillTemplate(tpl, vars) {
  const escapedPrompt = JSON.stringify(String(vars.prompt || ''))
  return String(tpl || '')
    .replaceAll('{prompt}', escapedPrompt)
    .replaceAll('{prompt_raw}', String(vars.prompt || ''))
    .replaceAll('{seconds}', String(vars.seconds))
    .replaceAll('{model}', JSON.stringify(String(vars.model || '')))
    .replaceAll('{reqid}', String(vars.reqid || ''))
    .replaceAll('{taskId}', encodeURIComponent(String(vars.taskId || '')))
}

/**
 * 可选提示词扩写：提升画面表现力；失败时退回原提示词，不阻断主流程。
 * @param {string} prompt
 * @param {((opts: { system?: string, text: string, maxTokens?: number }) => Promise<string>) | undefined} ask
 * @returns {Promise<string>}
 */
export async function expandVideoPrompt(prompt, ask) {
  const base = String(prompt || '').trim()
  if (!base || typeof ask !== 'function') return base
  try {
    const out = await ask({
      system: '你是短视频分镜提示词助手。把用户的简短画面想法扩写成一段具体、连贯、富有镜头语言和光影细节的视频生成提示词（不超过 180 字），保留原意，不要解释，直接输出提示词。',
      text: `请扩写这段视频提示词：\n${base}`,
      maxTokens: 240,
    })
    const expanded = String(out || '').trim()
    return expanded && expanded.length >= 4 ? expanded.slice(0, 500) : base
  } catch {
    return base
  }
}

/**
 * @typedef {{
 *   provider?: string,
 *   minimax?: { baseUrl?: string, apiKey?: string, model?: string, duration?: number, resolution?: string },
 *   custom?: {
 *     createUrl?: string, createMethod?: string, createHeaders?: string, createBody?: string, apiKey?: string,
 *     taskIdPath?: string, pollUrl?: string, pollHeaders?: string, statusPath?: string,
 *     successValues?: string, failValues?: string, videoUrlPath?: string,
 *     pollIntervalMs?: number, maxPollMs?: number,
 *   },
 * }} VideoBackendConfig
 * @param {{
 *   outDir: string,
 *   fetchImpl?: typeof fetch,
 *   fetchGuardedImpl?: typeof fetchGuarded,
 *   checkPublicUrl?: (url: string) => Promise<void>,
 *   pauseImpl?: (ms: number, signal?: AbortSignal) => Promise<unknown>,
 * }} deps
 */
export function createVideoProviders({
  outDir,
  fetchImpl = globalThis.fetch,
  fetchGuardedImpl = fetchGuarded,
  checkPublicUrl = assertPublicUrl,
  pauseImpl = defaultPause,
}) {
  /** @param {string} url @param {AbortSignal} signal @param {number} maxBytes */
  async function downloadVideoFile(url, signal, maxBytes = MAX_VIDEO_BYTES) {
    const r = await fetchGuardedImpl(url, { timeoutMs: 120_000, signal })
    if (!r.ok) {
      await r.body?.cancel().catch(() => {})
      throw new Error(`下载生成视频失败：HTTP ${r.status}`)
    }
    const buf = await readResponseBytes(r, maxBytes, '生成的视频体积超过上限')
    if (!buf.length) throw new Error('下载到的视频文件为空')
    await mkdir(outDir, { recursive: true })
    const file = join(outDir, `video-${Date.now()}-${randomUUID().slice(0, 8)}.mp4`)
    await writeFile(file, buf)
    return file
  }

  /**
   * @param {string} url
   * @param {RequestInit} init
   * @param {AbortSignal} signal
   */
  async function requestJsonPublic(url, init, signal) {
    await checkPublicUrl(url)
    const r = await fetchImpl(url, { ...init, signal, redirect: 'error' })
    const raw = await r.text().catch(() => '')
    let json = /** @type {Record<string, unknown> | null} */ (null)
    try { json = JSON.parse(raw) } catch {}
    if (!r.ok) {
      const msg = String((json?.base_resp && typeof json.base_resp === 'object' ? /** @type {Record<string, unknown>} */ (json.base_resp).status_msg : '') || json?.message || raw.slice(0, 160) || `HTTP ${r.status}`)
      throw new Error(`视频服务返回 HTTP ${r.status}：${msg}`)
    }
    if (!json || typeof json !== 'object') throw new Error('视频服务未返回有效 JSON')
    return json
  }

  /**
   * MiniMax Hailuo 视频生成：`POST /v1/video_generation` → 轮询 `GET /v1/query/video_generation` → `GET /v1/files/retrieve` → 下载 mp4。
   * @param {NonNullable<VideoBackendConfig['minimax']>} cfg
   * @param {{ prompt: string, seconds?: number, signal?: AbortSignal }} args
   */
  async function generateMinimax(cfg, { prompt, seconds, signal }) {
    const base = String(cfg.baseUrl || MINIMAX_BASE_DEFAULT).trim().replace(/\/+$/, '')
    const apiKey = String(cfg.apiKey || '').trim()
    if (!apiKey) throw new Error('还没填 MiniMax API Key')
    const model = String(cfg.model || 'MiniMax-Hailuo-2.3').trim()
    const duration = Number(seconds) === 10 || Number(cfg.duration) === 10 ? 10 : 6
    const resolution = cfg.resolution === '768P' ? '768P' : '1080P'
    const overallSignal = withTimeoutSignal(12 * 60_000, signal)
    const headers = {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    }

    const createJson = await requestJsonPublic(`${base}/v1/video_generation`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ model, prompt, duration, resolution }),
    }, withTimeoutSignal(30_000, overallSignal))

    const baseCode = createJson.base_resp && typeof createJson.base_resp === 'object' ? Number(/** @type {Record<string, unknown>} */ (createJson.base_resp).status_code ?? 0) : 0
    if (baseCode !== 0) {
      const msg = String(/** @type {Record<string, unknown>} */ (createJson.base_resp).status_msg || '创建任务失败')
      throw new Error(`MiniMax 错误（${baseCode}）：${msg}`)
    }
    const taskId = String(createJson.task_id || '').trim()
    if (!taskId) throw new Error('MiniMax 未返回 task_id')

    let delay = 2500
    let fileId = ''
    const deadline = Date.now() + 10 * 60_000
    while (!fileId) {
      if (Date.now() > deadline) throw new Error('MiniMax 视频生成等待超时')
      await pauseImpl(delay, overallSignal)
      delay = Math.min(15_000, Math.round(delay * 1.5))

      const pollJson = await requestJsonPublic(
        `${base}/v1/query/video_generation?task_id=${encodeURIComponent(taskId)}`,
        { method: 'GET', headers: { authorization: `Bearer ${apiKey}` } },
        withTimeoutSignal(25_000, overallSignal),
      )
      const status = String(pollJson.status || '').trim()
      if (/^fail/i.test(status)) {
        const msg = String(pollJson.base_resp && typeof pollJson.base_resp === 'object' ? /** @type {Record<string, unknown>} */ (pollJson.base_resp).status_msg || '生成失败' : '生成失败')
        throw new Error(`MiniMax 任务失败：${msg}`)
      }
      if (/^success$/i.test(status)) {
        fileId = String(pollJson.file_id || '').trim()
        if (!fileId) throw new Error('MiniMax 已完成但未返回 file_id')
      }
    }

    const fileJson = await requestJsonPublic(
      `${base}/v1/files/retrieve?file_id=${encodeURIComponent(fileId)}`,
      { method: 'GET', headers: { authorization: `Bearer ${apiKey}` } },
      withTimeoutSignal(25_000, overallSignal),
    )
    const fileObj = fileJson.file && typeof fileJson.file === 'object' ? /** @type {Record<string, unknown>} */ (fileJson.file) : {}
    const downloadUrl = String(fileObj.download_url || '').trim()
    if (!downloadUrl) throw new Error('MiniMax 未返回视频下载地址')
    const file = await downloadVideoFile(downloadUrl, overallSignal)
    return { file, taskId, provider: 'minimax' }
  }

  /**
   * 通用自定义异步 HTTP 后端：`create → poll → download`。
   * @param {NonNullable<VideoBackendConfig['custom']>} cfg
   * @param {{ prompt: string, seconds?: number, signal?: AbortSignal }} args
   */
  async function generateCustom(cfg, { prompt, seconds, signal }) {
    const createUrl = String(cfg.createUrl || '').trim()
    if (!createUrl) throw new Error('还没填自定义视频创建接口地址')
    const apiKey = String(cfg.apiKey || '').trim()
    const method = String(cfg.createMethod || 'POST').toUpperCase() === 'GET' ? 'GET' : 'POST'
    const basePollMs = Math.max(100, Math.min(30_000, Number(cfg.pollIntervalMs) || 3000))
    const maxPollMs = Math.max(2000, Math.min(25 * 60_000, Number(cfg.maxPollMs) || 10 * 60_000))
    const overallSignal = withTimeoutSignal(maxPollMs + 120_000, signal)
    const reqid = randomUUID()
    const vars = { prompt, seconds: Number(seconds) || 6, model: '', reqid }

    const createHeaders = parseHeaders(cfg.createHeaders, apiKey)
    if (apiKey && !Object.keys(createHeaders).some((k) => k.toLowerCase() === 'authorization')) {
      createHeaders.authorization = `Bearer ${apiKey}`
    }
    if (method === 'POST' && !Object.keys(createHeaders).some((k) => k.toLowerCase() === 'content-type')) {
      createHeaders['content-type'] = 'application/json'
    }
    const urlFilled = fillTemplate(createUrl, vars)
    const bodyFilled = method === 'POST' ? fillTemplate(cfg.createBody || '{"prompt":{prompt},"seconds":{seconds}}', vars) : undefined

    const createJson = await requestJsonPublic(urlFilled, {
      method,
      headers: createHeaders,
      ...(bodyFilled !== undefined ? { body: bodyFilled } : {}),
    }, withTimeoutSignal(30_000, overallSignal))

    const videoUrlPath = String(cfg.videoUrlPath || 'video_url').trim()
    const pollTpl = String(cfg.pollUrl || '').trim()
    const directUrl = String(dotted(createJson, videoUrlPath) || '').trim()
    let videoUrl = directUrl && /^https?:\/\//i.test(directUrl) ? directUrl : ''
    const taskId = String(dotted(createJson, String(cfg.taskIdPath || 'task_id').trim()) || '').trim()

    if (!videoUrl) {
      if (!pollTpl) throw new Error('创建响应里没有视频地址，且未配置轮询地址')
      if (!taskId) throw new Error('创建响应里找不到 taskId')
      const pollHeaders = parseHeaders(cfg.pollHeaders || cfg.createHeaders, apiKey)
      if (apiKey && !Object.keys(pollHeaders).some((k) => k.toLowerCase() === 'authorization')) {
        pollHeaders.authorization = `Bearer ${apiKey}`
      }
      const statusPath = String(cfg.statusPath || 'status').trim()
      const okSet = new Set(String(cfg.successValues || 'Success,success,completed,succeeded,done').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))
      const failSet = new Set(String(cfg.failValues || 'Fail,fail,failed,error,cancelled').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))

      const deadline = Date.now() + maxPollMs
      let delay = basePollMs
      while (!videoUrl) {
        if (Date.now() > deadline) throw new Error('自定义视频后端轮询超时')
        await pauseImpl(delay, overallSignal)
        delay = Math.min(basePollMs * 4, Math.round(delay * 1.5))

        const pollUrl = fillTemplate(pollTpl, { ...vars, taskId })
        const pollJson = await requestJsonPublic(pollUrl, { method: 'GET', headers: pollHeaders }, withTimeoutSignal(25_000, overallSignal))
        const statusVal = String(dotted(pollJson, statusPath) || '').trim().toLowerCase()
        if (failSet.has(statusVal)) throw new Error(`自定义视频任务失败（状态：${statusVal}）`)
        const candUrl = String(dotted(pollJson, videoUrlPath) || '').trim()
        if ((okSet.has(statusVal) || !statusVal) && /^https?:\/\//i.test(candUrl)) {
          videoUrl = candUrl
          break
        }
        if (okSet.has(statusVal) && !candUrl) throw new Error('任务已完成但未能按路径取到视频地址')
      }
    }

    const file = await downloadVideoFile(videoUrl, overallSignal)
    return { file, taskId, provider: 'custom' }
  }

  /**
   * 校验配置连通性（只验证地址合法性、SSRF 与服务可达性，不真正下发高额生成任务）。
   * @param {VideoBackendConfig} cfg
   */
  async function testConnectivity(cfg) {
    const provider = String(cfg?.provider || 'minimax')
    if (provider === 'minimax') {
      const mm = cfg.minimax || {}
      const base = String(mm.baseUrl || MINIMAX_BASE_DEFAULT).trim().replace(/\/+$/, '')
      const apiKey = String(mm.apiKey || '').trim()
      if (!apiKey) return { ok: false, message: '还没填 MiniMax API Key' }
      try {
        await checkPublicUrl(base)
        const r = await fetchImpl(`${base}/v1/query/video_generation?task_id=probe-connectivity-check`, {
          method: 'GET',
          headers: { authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(12_000),
          redirect: 'error',
        })
        if (r.status === 401 || r.status === 403) return { ok: false, message: `MiniMax 鉴权失败（HTTP ${r.status}）` }
        return { ok: true, message: `MiniMax 接口可达（${base}，HTTP ${r.status}）` }
      } catch (error) {
        return { ok: false, message: `MiniMax 连通检查失败：${errMsg(error)}` }
      }
    }
    if (provider === 'custom') {
      const url = String(cfg.custom?.createUrl || '').trim()
      if (!url) return { ok: false, message: '还没填自定义视频创建地址' }
      try {
        const probeUrl = fillTemplate(url, { prompt: 'ping', seconds: 5, model: 'test', reqid: 'probe' })
        await checkPublicUrl(probeUrl)
        if (cfg.custom?.pollUrl) {
          const pollProbe = fillTemplate(cfg.custom.pollUrl, { prompt: 'ping', seconds: 5, model: 'test', reqid: 'probe', taskId: 'probe' })
          await checkPublicUrl(pollProbe)
        }
        return { ok: true, message: '自定义视频后端 URL 与 SSRF 校验通过' }
      } catch (error) {
        return { ok: false, message: `自定义后端校验失败：${errMsg(error)}` }
      }
    }
    return { ok: false, message: `不支持的视频后端：${provider}` }
  }

  /**
   * @param {VideoBackendConfig} cfg
   * @param {{ prompt: string, seconds?: number, signal?: AbortSignal }} args
   */
  async function generate(cfg, args) {
    const provider = String(cfg?.provider || 'minimax')
    if (provider === 'minimax') return generateMinimax(cfg.minimax || {}, args)
    if (provider === 'custom') return generateCustom(cfg.custom || {}, args)
    throw new Error(`不支持的视频后端：${provider}`)
  }

  return { generate, testConnectivity }
}
