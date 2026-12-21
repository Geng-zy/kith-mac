// @ts-check
// 运行环境盘点与安全治理 HTTP 路由：
// - GET  /runtime/overview      ：返回统一盘点结构（支持 ?refresh=1 强制重算）；
// - POST /runtime/cache/clear   ：经 runtimeAction（x-kith-runtime: 1）守卫，白名单清理缓存；
// - POST /runtime/env/uninstall ：经 runtimeAction（x-kith-runtime: 1）守卫，强确认卸载受管 venv。

/**
 * @typedef {ReturnType<typeof import('./runtime-inventory.js').createRuntimeInventory>} RuntimeInventory
 * @param {{
 *   route: (path: string, fn: (req: unknown) => Promise<unknown>) => void,
 *   runtimeAction: (fn: (req: unknown) => Promise<unknown>) => (req: unknown) => Promise<unknown>,
 *   readBody: (req: unknown) => Promise<Record<string, unknown>>,
 *   query: (req: unknown) => Record<string, string | undefined>,
 *   runtimeInventory: RuntimeInventory,
 * }} deps
 */
export function registerRuntimeRoutes({ route, runtimeAction, readBody, query, runtimeInventory }) {
  route('/runtime/overview', async (req) => {
    const q = query(req)
    const refresh = q.refresh === '1' || q.refresh === 'true'
    const overview = await runtimeInventory.getOverview({ refresh })
    return { ok: true, ...overview }
  })

  route('/runtime/cache/clear', runtimeAction(async (req) => {
    const b = await readBody(req)
    if (b.target !== undefined && typeof b.target !== 'string') {
      return { ok: false, message: '参数 target 必须为字符串', cleared: [], freedBytes: 0 }
    }
    if (typeof b.target === 'string' && !b.target.trim()) {
      return { ok: false, message: '参数 target 不能为空', cleared: [], freedBytes: 0 }
    }
    const target = b.target === undefined ? 'all' : b.target.trim()
    return runtimeInventory.clearCache({ target })
  }))

  route('/runtime/env/uninstall', runtimeAction(async (req) => {
    const b = await readBody(req)
    if (b.id !== undefined && typeof b.id !== 'string') {
      return { ok: false, message: '参数 id 必须为字符串' }
    }
    const id = typeof b.id === 'string' ? b.id.trim() : ''
    const confirm = b.confirm === true
    return runtimeInventory.uninstallEnv({ id, confirm })
  }))
}
