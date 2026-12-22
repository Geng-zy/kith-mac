// @ts-check
// 权限化用户扩展管理 HTTP 路由（11 条端点：2 条只读 GET + 9 条带 x-kith-extension: 1 守卫的 POST）。

/**
 * @typedef {Record<string, unknown>} DynRec
 * @typedef {ReturnType<typeof import('../extensions/engine.js').createExtensionsEngine>} ExtensionsEngine
 * @param {{
 *   route: (path: string, handler: (req: unknown) => Promise<unknown> | unknown) => void,
 *   extensionAction: (run: (req: unknown) => Promise<unknown> | unknown) => (req: unknown) => Promise<unknown>,
 *   readBody: (req: unknown) => Promise<DynRec>,
 *   query: (req: unknown) => Record<string, string | undefined>,
 *   extensions: ExtensionsEngine | null | undefined,
 * }} deps
 */
export function registerExtensionsRoutes({ route, extensionAction, readBody, query, extensions }) {
  const unavailable = () => ({ ok: false, message: '扩展引擎尚未初始化' })

  route('/extensions/list', async () => (extensions ? extensions.list() : unavailable()))

  route('/extensions/ui', async (req) => {
    if (!extensions) return unavailable()
    const id = String(query(req).id || '').trim()
    return extensions.readUiHtml(id)
  })

  route('/extensions/create', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.create({
      id: typeof b.id === 'string' ? b.id : '',
      name: typeof b.name === 'string' ? b.name : '',
      description: typeof b.description === 'string' ? b.description : '',
    })
  }))

  route('/extensions/import', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.importFromPath({ sourcePath: typeof b.sourcePath === 'string' ? b.sourcePath : '' })
  }))

  route('/extensions/trust', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.trust({
      id: typeof b.id === 'string' ? b.id : '',
      enable: b.enable === undefined ? true : Boolean(b.enable),
    })
  }))

  route('/extensions/toggle', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.toggle({
      id: typeof b.id === 'string' ? b.id : '',
      enabled: Boolean(b.enabled),
    })
  }))

  route('/extensions/reload', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.reload({ id: typeof b.id === 'string' ? b.id : undefined })
  }))

  route('/extensions/delete', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.remove({
      id: typeof b.id === 'string' ? b.id : '',
      confirm: b.confirm === true,
    })
  }))

  route('/extensions/config', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.saveConfig({
      id: typeof b.id === 'string' ? b.id : '',
      values: b.values,
    })
  }))

  route('/extensions/action', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.runAction({
      id: typeof b.id === 'string' ? b.id : '',
      action: typeof b.action === 'string' ? b.action : '',
      payload: b.payload && typeof b.payload === 'object' && !Array.isArray(b.payload) ? /** @type {DynRec} */ (b.payload) : undefined,
    })
  }))

  route('/extensions/safe-mode', extensionAction(async (req) => {
    if (!extensions) return unavailable()
    const b = await readBody(req)
    return extensions.setSafeMode(Boolean(b.enabled))
  }))
}
