import type { ApiGetOptions, ApiResponse, PanelState } from '../types'
import { errMsg } from '../types'
import { primitives } from './primitives'

export { errMsg } from '../types'

export const inject = ['slots'] as const
export const PANEL_ID = 'kith'
export const API = '/kith/api'
export const PROJECT_REPO = 'https://github.com/Geng-zy/kith-mac'
export const UPSTREAM_REPO = 'https://github.com/aureth-labs/dsh-aurabot-qq'

function requestJson<T extends object = Record<string, unknown>>(p: string, init: RequestInit): Promise<ApiResponse<T>> {
  return fetch(API + p, init)
    .then((r) => r.json() as Promise<ApiResponse<T>>)
    .catch((e: unknown) => ({
      ok: false,
      aborted: Boolean(e && typeof e === 'object' && 'name' in e && (e as { name?: unknown }).name === 'AbortError'),
      message: '连不上插件：' + errMsg(e),
    }) as ApiResponse<T>)
}

export const get = <T extends object = Record<string, unknown>>(p: string, o: ApiGetOptions = {}): Promise<ApiResponse<T>> =>
  requestJson<T>(p, o?.signal ? { cache: 'no-store', signal: o.signal } : { cache: 'no-store' })

export const post = <T extends object = Record<string, unknown>>(p: string, body?: unknown, o: ApiGetOptions = {}): Promise<ApiResponse<T>> =>
  requestJson<T>(p, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {}),
    ...(o.signal ? { signal: o.signal } : {}),
  })

/** 运行环境安全治理写接口专用请求：附带 x-kith-runtime: 1 面板来源校验头。 */
export const postRuntime = <T extends object = Record<string, unknown>>(p: string, body?: unknown, o: ApiGetOptions = {}): Promise<ApiResponse<T>> =>
  requestJson<T>(p, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kith-runtime': '1' },
    body: JSON.stringify(body || {}),
    ...(o.signal ? { signal: o.signal } : {}),
  })

/** 权限化用户扩展写接口专用请求：附带 x-kith-extension: 1 面板来源校验头。 */
export const postExtension = <T extends object = Record<string, unknown>>(p: string, body?: unknown, o: ApiGetOptions = {}): Promise<ApiResponse<T>> =>
  requestJson<T>(p, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-kith-extension': '1' },
    body: JSON.stringify(body || {}),
    ...(o.signal ? { signal: o.signal } : {}),
  })

export const clipboard = async (text: string): Promise<boolean | void> => {
  const p = primitives()
  return p.writeClipboard?.(text)
}

export const HOST = { home: '' }

/** 示例路径：主目录下的 rel。 */
export const exPath = (rel: string): string => (HOST.home || '/Users/你') + '/' + rel

export const avatarSrc = (st: Pick<PanelState, 'avatar'> | null | undefined): string => API + '/avatar?v=' + (st?.avatar?.at || 0)
