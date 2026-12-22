import React, { useEffect, useRef, useState } from 'react'
import {
  errMsg,
  type ApiResponse,
  type ExtensionActionResponse,
  type ExtensionConfigResponse,
  type ExtensionListItem,
  type ExtensionListResponse,
  type ExtensionMutationResponse,
  type ExtensionSafeModeResponse,
  type ExtensionUiResponse,
} from '../types'
import { clipboard, get, postExtension } from '../lib/api'
import { cx, type ToastFn } from '../lib/format'
import {
  EXTENSION_GUIDE_INDEX,
  EXTENSION_GUIDE_MANIFEST,
  EXTENSION_PERMISSIONS,
  extensionStatusMeta,
  formatActionResult,
  mergeExtensionSettings,
  permissionMeta,
  validateExtensionId,
  validateExtensionSettings,
} from '../lib/extensions'
import { Btn, Card, ConfirmInline, Field, Row, Select, Switch } from '../components/Primitives'
import { Empty, ErrorBlock, Skeleton } from '../components/StateViews'
import { navIcon } from '../lib/navData'

type SettingsDraftMap = Record<string, Record<string, string | number | boolean>>

function buildDraftMap(items: ExtensionListItem[]): SettingsDraftMap {
  const map: SettingsDraftMap = {}
  for (const item of items) {
    if (item.manifest?.settings?.length) {
      map[item.id] = mergeExtensionSettings(item.manifest.settings, item.settings)
    }
  }
  return map
}

export function Extensions({ toast }: { toast: ToastFn }) {
  const [data, setData] = useState<ApiResponse<ExtensionListResponse> | null>(null)
  const [loadErr, setLoadErr] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [acting, setActing] = useState('')
  const [newId, setNewId] = useState('')
  const [newIdTouched, setNewIdTouched] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [importPath, setImportPath] = useState('')
  const [settingDrafts, setSettingDrafts] = useState<SettingsDraftMap>({})
  const [settingErrors, setSettingErrors] = useState<Record<string, string>>({})
  const [openUi, setOpenUi] = useState<{ id: string; title: string; html: string } | null>(null)

  const mountedRef = useRef(true)
  const hasDataRef = useRef(false)
  const loadSeqRef = useRef(0)
  const loadCtrlRef = useRef<AbortController | null>(null)

  const load = async (refresh = false) => {
    loadCtrlRef.current?.abort()
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    loadCtrlRef.current = controller
    const seq = ++loadSeqRef.current
    if (refresh && mountedRef.current) setRefreshing(true)
    try {
      const res = await get<ExtensionListResponse>('/extensions/list', { signal: controller?.signal })
      if (!mountedRef.current || controller?.signal.aborted || res?.aborted || seq !== loadSeqRef.current) return
      if (res.ok === false || !Array.isArray(res.list)) {
        const msg = res.message || res.error || '读取扩展列表失败'
        if (hasDataRef.current) toast(msg, 'err')
        else setLoadErr(msg)
        return
      }
      hasDataRef.current = true
      setData(res)
      setOpenUi((cur) => {
        if (!cur) return null
        const matched = res.list?.find((it) => it.id === cur.id)
        return matched && matched.hasUi && matched.status === 'enabled' ? cur : null
      })
      setSettingDrafts(buildDraftMap(res.list))
      setSettingErrors({})
      setLoadErr('')
    } catch (error: unknown) {
      if (!mountedRef.current || controller?.signal.aborted || seq !== loadSeqRef.current) return
      const msg = '连不上插件：' + errMsg(error)
      if (hasDataRef.current) toast(msg, 'err')
      else setLoadErr(msg)
    } finally {
      if (mountedRef.current && refresh && seq === loadSeqRef.current) setRefreshing(false)
    }
  }

  useEffect(() => {
    mountedRef.current = true
    void load(false)
    return () => {
      mountedRef.current = false
      loadCtrlRef.current?.abort()
    }
  }, [])

  const onToggleSafeMode = async (enabled: boolean) => {
    if (acting) return
    setActing('safe-mode')
    try {
      const res = await postExtension<ExtensionSafeModeResponse>('/extensions/safe-mode', { enabled })
      if (!mountedRef.current) return
      const ok = res.ok !== false
      toast(res.message || res.error || (enabled ? '已开启安全模式' : '已关闭安全模式'), ok ? 'ok' : 'err')
      if (ok && enabled) setOpenUi(null)
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast('切换安全模式失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onReloadAll = async () => {
    if (acting) return
    setActing('reload-all')
    try {
      const res = await postExtension<ExtensionMutationResponse>('/extensions/reload', {})
      if (!mountedRef.current) return
      const ok = res.ok !== false
      toast(res.message || res.error || (ok ? '已完成重新扫描' : '重新扫描失败'), ok ? 'ok' : 'err')
      if (ok) setOpenUi(null)
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast('重新扫描失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onCreate = async () => {
    setNewIdTouched(true)
    const idErr = validateExtensionId(newId)
    if (idErr) {
      toast(idErr, 'err')
      return
    }
    if (acting) return
    setActing('create')
    try {
      const res = await postExtension<ExtensionMutationResponse>('/extensions/create', {
        id: newId.trim(),
        name: newName.trim(),
        description: newDesc.trim(),
      })
      if (!mountedRef.current) return
      if (res.ok) {
        setNewId('')
        setNewIdTouched(false)
        setNewName('')
        setNewDesc('')
        toast(res.message || '脚手架已创建，请点击「信任并启用」生效', 'ok')
        await load(true)
      } else {
        toast(res.message || res.error || '新建扩展失败', 'err')
      }
    } catch (error: unknown) {
      if (mountedRef.current) toast('新建扩展失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onImport = async () => {
    const src = importPath.trim()
    if (!src) {
      toast('请填写本地扩展目录路径', 'err')
      return
    }
    if (acting) return
    setActing('import')
    try {
      const res = await postExtension<ExtensionMutationResponse>('/extensions/import', { sourcePath: src })
      if (!mountedRef.current) return
      if (res.ok) {
        setImportPath('')
        toast(res.message || '导入成功，请核对权限后信任启用', 'ok')
        await load(true)
      } else {
        toast(res.message || res.error || '导入扩展失败', 'err')
      }
    } catch (error: unknown) {
      if (mountedRef.current) toast('导入扩展失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onTrust = async (item: ExtensionListItem) => {
    if (acting) return
    setActing(`trust:${item.id}`)
    try {
      const res = await postExtension<ExtensionMutationResponse>('/extensions/trust', { id: item.id, enable: true })
      if (!mountedRef.current) return
      toast(res.message || res.error || (res.ok ? `已信任并启用 ${item.id}` : '信任失败'), res.ok ? 'ok' : 'err')
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast('信任失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onToggle = async (item: ExtensionListItem, enabled: boolean) => {
    if (acting) return
    setActing(`toggle:${item.id}`)
    try {
      const res = await postExtension<ExtensionMutationResponse>('/extensions/toggle', { id: item.id, enabled })
      if (!mountedRef.current) return
      toast(res.message || res.error || (res.ok ? (enabled ? '已启用' : '已停用') : '操作失败'), res.ok ? 'ok' : 'err')
      if (res.ok && !enabled && openUi?.id === item.id) setOpenUi(null)
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast('切换状态失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onReloadOne = async (item: ExtensionListItem) => {
    if (acting) return
    setActing(`reload:${item.id}`)
    try {
      const res = await postExtension<ExtensionMutationResponse>('/extensions/reload', { id: item.id })
      if (!mountedRef.current) return
      toast(res.message || res.error || (res.ok ? `已重载 ${item.id}` : '重载失败'), res.ok ? 'ok' : 'err')
      if (res.ok && openUi?.id === item.id) setOpenUi(null)
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast('重载失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onDelete = async (item: ExtensionListItem) => {
    if (acting) return
    setActing(`delete:${item.id}`)
    try {
      const res = await postExtension<ExtensionMutationResponse>('/extensions/delete', { id: item.id, confirm: true })
      if (!mountedRef.current) return
      toast(res.message || res.error || (res.ok ? `已卸载 ${item.id}` : '卸载失败'), res.ok ? 'ok' : 'err')
      if (res.ok && openUi?.id === item.id) setOpenUi(null)
      await load(true)
    } catch (error: unknown) {
      if (mountedRef.current) toast('卸载失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onRunAction = async (item: ExtensionListItem, actionId: string, label: string) => {
    if (acting) return
    setActing(`action:${item.id}:${actionId}`)
    try {
      const res = await postExtension<ExtensionActionResponse>('/extensions/action', { id: item.id, action: actionId })
      if (!mountedRef.current) return
      if (res.ok) {
        toast(`${label}：${formatActionResult(res.result)}`, 'ok')
      } else {
        toast(res.message || res.error || `执行「${label}」失败`, 'err')
      }
    } catch (error: unknown) {
      if (mountedRef.current) toast(`执行「${label}」失败：` + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onSaveConfig = async (item: ExtensionListItem) => {
    const fields = item.manifest?.settings || []
    if (!fields.length || acting) return
    const draft = settingDrafts[item.id] || mergeExtensionSettings(fields, item.settings)
    const checked = validateExtensionSettings(fields, draft)
    if (!checked.ok) {
      setSettingErrors((prev) => ({ ...prev, [item.id]: checked.error }))
      toast(checked.error, 'err')
      return
    }
    setSettingErrors((prev) => ({ ...prev, [item.id]: '' }))
    setActing(`config:${item.id}`)
    try {
      const res = await postExtension<ExtensionConfigResponse>('/extensions/config', {
        id: item.id,
        values: checked.values,
      })
      if (!mountedRef.current) return
      if (res.ok) {
        toast(res.message || '扩展配置已保存', 'ok')
        await load(true)
      } else {
        toast(res.message || res.error || '保存扩展配置失败', 'err')
      }
    } catch (error: unknown) {
      if (mountedRef.current) toast('保存扩展配置失败：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const onToggleUi = async (item: ExtensionListItem) => {
    if (openUi?.id === item.id) {
      setOpenUi(null)
      return
    }
    if (acting) return
    setActing(`ui:${item.id}`)
    try {
      const res = await get<ExtensionUiResponse>('/extensions/ui?id=' + encodeURIComponent(item.id))
      if (!mountedRef.current) return
      if (res.ok && typeof res.html === 'string') {
        setOpenUi({ id: item.id, title: item.manifest?.name || item.id, html: res.html })
      } else {
        toast(res.message || res.error || '无法加载扩展页面', 'err')
      }
    } catch (error: unknown) {
      if (mountedRef.current) toast('无法加载扩展页面：' + errMsg(error), 'err')
    } finally {
      if (mountedRef.current) setActing('')
    }
  }

  const copyCode = async (text: string, label: string) => {
    try {
      await clipboard(text)
      toast(`已复制 ${label}`, 'ok')
    } catch {
      toast('复制失败，请手动选中复制', 'err')
    }
  }

  if (loadErr && !data) {
    return (
      <div id="extensions" className="ab-grid">
        <ErrorBlock
          title="读不到扩展状态"
          message={loadErr}
          hint="扩展扫描只检查 ~/Kith/extensions/ 下的清单与哈希，不会执行未信任代码。"
          onRetry={() => void load(true)}
        />
      </div>
    )
  }

  if (!data) {
    return (
      <div id="extensions" className="ab-grid">
        <Skeleton kind="card" rows={4} label="正在扫描用户扩展目录" />
      </div>
    )
  }

  const list = data.list || []
  const safeMode = Boolean(data.safeMode)
  const enabledCount = list.filter((x) => x.status === 'enabled').length
  const legacy = data.legacyModulesNotice
  const idError = newIdTouched ? validateExtensionId(newId) : ''

  return (
    <div id="extensions" className="ab-grid" aria-busy={Boolean(acting) || refreshing}>
      <Card
        section="ext-overview"
        title="扩展管理"
        desc="面向 ~/Kith/extensions/ 的权限化用户扩展引擎：基于 SHA-256 首次信任（TOFU）与声明式权限门控，16 项内置能力均已原生运行且不可被覆盖。"
        right={
          <Btn small={true} disabled={refreshing || Boolean(acting)} onClick={() => void onReloadAll()}>
            {acting === 'reload-all' || refreshing ? '扫描中…' : '重新扫描'}
          </Btn>
        }
      >
        <div className="ab-ext-summary">
          <div className="ab-ext-summary-left">
            <div className="ab-ext-dir-line">
              <span className="ab-ext-dir-label">扩展目录</span>
              <code className="ab-ext-code">{data.dir || '~/Kith/extensions'}</code>
            </div>
            <div className="ab-ext-stats">
              <span>已发现 {list.length} 个扩展</span>
              <span className="ab-ext-sep" aria-hidden={true}>·</span>
              <span>运行中 {enabledCount} 个</span>
            </div>
          </div>
          <div className="ab-ext-safemode">
            <div className="ab-ext-safemode-text">
              <b>安全模式</b>
              <small>{safeMode ? '已暂停全部用户扩展与沙箱页面' : '关闭时自动加载已信任且启用的扩展'}</small>
            </div>
            <Switch
              on={safeMode}
              disabled={Boolean(acting)}
              label="扩展安全模式"
              onChange={(checked) => void onToggleSafeMode(checked)}
            />
          </div>
        </div>

        {legacy?.exists ? (
          <div className="ab-note ab-mt-3" role="status">
            检测到旧目录 <code className="ab-ext-code">{legacy.dir}</code> 内仍有 {legacy.count} 个历史项目（新版已不再加载旧模块，也不会自动删除这些文件，可按需自行保留或清理）。
          </div>
        ) : null}

        <details className="ab-details-card ab-mt-3">
          <summary className="ab-details-summary ab-ext-disclosure-summary">
            <span className="ab-ext-disclosure-title">{navIcon('chevron')}<span>新建扩展 / 从目录导入</span></span>
          </summary>
          <div className="ab-ext-forms-grid">
            <div className="ab-ext-form-box">
              <h4 className="ab-ext-form-title">新建扩展脚手架</h4>
              <div className="ab-ext-form-fields">
                <Field
                  label="扩展 ID"
                  placeholder="例如 weather-card"
                  hint="2–40 位小写字母、数字与连字符"
                  value={newId}
                  error={idError}
                  disabled={Boolean(acting)}
                  onChange={(v) => { setNewId(v); if (!newIdTouched) setNewIdTouched(true) }}
                  onBlur={() => setNewIdTouched(true)}
                />
                <Field
                  label="显示名称"
                  placeholder="例如 天气卡片"
                  value={newName}
                  disabled={Boolean(acting)}
                  onChange={setNewName}
                />
                <Field
                  label="简介"
                  placeholder="一句话说明这个扩展做什么"
                  value={newDesc}
                  disabled={Boolean(acting)}
                  onChange={setNewDesc}
                />
                <div className="ab-ext-form-act">
                  <Btn kind="primary" small={true} disabled={Boolean(acting)} onClick={() => void onCreate()}>
                    {acting === 'create' ? '创建中…' : '创建脚手架'}
                  </Btn>
                </div>
              </div>
            </div>

            <div className="ab-ext-form-box">
              <h4 className="ab-ext-form-title">从本地目录导入</h4>
              <div className="ab-ext-form-fields">
                <Field
                  label="源目录完整路径"
                  placeholder="/Users/你/Desktop/my-extension"
                  hint="目录须包含合法 manifest.json，导入后默认处于「待信任」状态"
                  value={importPath}
                  disabled={Boolean(acting)}
                  onChange={setImportPath}
                />
                <div className="ab-ext-form-act">
                  <Btn small={true} disabled={Boolean(acting)} onClick={() => void onImport()}>
                    {acting === 'import' ? '导入中…' : '导入目录'}
                  </Btn>
                </div>
              </div>
            </div>
          </div>
        </details>
      </Card>

      <Card
        section="ext-installed"
        title="已发现的扩展"
        desc="首次导入或代码发生改动后扩展会自动暂停，核对声明的权限并点击「信任并启用」后才允许运行。"
      >
        {list.length === 0 ? (
          <Empty
            icon="🧩"
            title="还没有发现自定义扩展"
            text="展开上方「新建扩展 / 从目录导入」快速生成脚手架，或把扩展文件夹放入 ~/Kith/extensions/ 后点击「重新扫描」。"
          />
        ) : (
          <ul className="ab-ext-list" role="list">
            {list.map((item) => {
              const st = extensionStatusMeta(item.status)
              const mf = item.manifest
              const title = mf?.name || item.id
              const perms = mf?.permissions || []
              const actions = mf?.actions || []
              const fields = mf?.settings || []
              const needTrust = item.status === 'untrusted' || item.status === 'changed'
              const canToggle = item.status === 'enabled' || item.status === 'disabled'
              const uiOpened = openUi?.id === item.id
              const draft = settingDrafts[item.id] || mergeExtensionSettings(fields, item.settings)
              const setDraftVal = (key: string, val: string | number | boolean) => {
                setSettingDrafts((prev) => ({
                  ...prev,
                  [item.id]: { ...(prev[item.id] ?? mergeExtensionSettings(fields, item.settings)), [key]: val },
                }))
                if (settingErrors[item.id]) setSettingErrors((prev) => ({ ...prev, [item.id]: '' }))
              }

              return (
                <li key={item.id} className="ab-ext-item">
                  <div className="ab-ext-item-top">
                    <div className="ab-ext-item-main">
                      <div className="ab-ext-item-head">
                        <b>{title}</b>
                        <code className="ab-ext-code">{item.id}</code>
                        {mf?.version ? <span className="ab-ext-meta">v{mf.version}</span> : null}
                        {mf?.author ? <span className="ab-ext-meta">by {mf.author}</span> : null}
                        <span className={cx('ab-badge', st.tone)}>{st.label}</span>
                      </div>
                      {mf?.description ? <p className="ab-ext-desc">{mf.description}</p> : null}
                      <div className="ab-ext-perms" aria-label="声明权限">
                        {perms.length === 0 ? (
                          <span className="ab-badge dim">无额外权限</span>
                        ) : (
                          perms.map((perm) => {
                            const meta = permissionMeta(perm)
                            return (
                              <span key={perm} className="ab-badge accent" title={`${perm}：${meta.desc}`}>
                                {meta.label}
                              </span>
                            )
                          })
                        )}
                      </div>
                    </div>

                    <div className="ab-ext-actions">
                      {needTrust ? (
                        <Btn
                          small={true}
                          kind="primary"
                          disabled={Boolean(acting) || safeMode}
                          title={safeMode ? '请先关闭安全模式' : `审核权限并信任启用 ${title}`}
                          onClick={() => void onTrust(item)}
                        >
                          {acting === `trust:${item.id}` ? '处理中…' : '信任并启用'}
                        </Btn>
                      ) : null}
                      {canToggle ? (
                        <div className="ab-ext-toggle-pair">
                          <Switch
                            on={item.status === 'enabled'}
                            disabled={Boolean(acting)}
                            label={`启用 ${title}`}
                            onChange={(checked) => void onToggle(item, checked)}
                          />
                          <Btn small={true} disabled={Boolean(acting)} onClick={() => void onReloadOne(item)}>
                            {acting === `reload:${item.id}` ? '重载中…' : '重载'}
                          </Btn>
                        </div>
                      ) : null}
                      {item.hasUi && item.status === 'enabled' ? (
                        <Btn small={true} expanded={uiOpened} disabled={Boolean(acting)} onClick={() => void onToggleUi(item)}>
                          {acting === `ui:${item.id}` ? '加载中…' : uiOpened ? '关闭页面' : '打开扩展页面'}
                        </Btn>
                      ) : null}
                      {acting ? (
                        <Btn small={true} kind="danger" disabled={true}>删除卸载</Btn>
                      ) : (
                        <ConfirmInline
                          triggerKind="danger"
                          tone="danger"
                          question={`删除并卸载「${title}」？`}
                          hint="会先停止该扩展并删除其目录与信任记录，操作无法撤销。"
                          confirmLabel="确认删除"
                          onConfirm={() => void onDelete(item)}
                        >
                          删除卸载
                        </ConfirmInline>
                      )}
                    </div>
                  </div>

                  {item.lastError ? (
                    <div className="ab-note err ab-mt-2" role="alert">{item.lastError}</div>
                  ) : null}

                  {actions.length > 0 ? (
                    <div className="ab-ext-act-bar">
                      {actions.map((act) => (
                        <Btn
                          key={act.id}
                          small={true}
                          disabled={Boolean(acting) || item.status !== 'enabled'}
                          title={item.status !== 'enabled' ? '启用扩展后可执行' : (act.description || act.label)}
                          onClick={() => void onRunAction(item, act.id, act.label)}
                        >
                          {acting === `action:${item.id}:${act.id}` ? '执行中…' : act.label}
                        </Btn>
                      ))}
                    </div>
                  ) : null}

                  {uiOpened && openUi && item.hasUi && item.status === 'enabled' ? (
                    <div className="ab-ext-sandbox-box">
                      <div className="ab-ext-sandbox-head">
                        <span className="ab-ext-sandbox-title">{openUi.title} · 隔离沙箱页面（禁同源）</span>
                        <Btn small={true} kind="ghost" onClick={() => setOpenUi(null)}>关闭页面</Btn>
                      </div>
                      <iframe
                        className="ab-ext-iframe"
                        sandbox="allow-scripts"
                        referrerPolicy="no-referrer"
                        srcDoc={openUi.html}
                        title={`${openUi.title} 扩展沙箱页面`}
                      />
                    </div>
                  ) : null}

                  {fields.length > 0 ? (
                    <details className="ab-details-card ab-ext-settings">
                      <summary className="ab-details-summary ab-ext-disclosure-summary">
                        <span className="ab-ext-disclosure-title">{navIcon('chevron')}<span>扩展配置（{fields.length} 项）</span></span>
                      </summary>
                      <div className="ab-ext-settings-body">
                        {fields.map((field) => {
                          const val = draft[field.key]
                          if (field.type === 'boolean') {
                            return (
                              <Row key={field.key} label={field.label} hint={field.description}>
                                <Switch
                                  on={Boolean(val)}
                                  disabled={Boolean(acting)}
                                  label={field.label}
                                  onChange={(checked) => setDraftVal(field.key, checked)}
                                />
                              </Row>
                            )
                          }
                          if (field.type === 'select') {
                            return (
                              <Row key={field.key} label={field.label} hint={field.description}>
                                <Select
                                  value={String(val ?? '')}
                                  options={(field.options || []).map((o) => ({ value: o.value, label: o.label }))}
                                  disabled={Boolean(acting)}
                                  ariaLabel={field.label}
                                  onChange={(next) => setDraftVal(field.key, next)}
                                />
                              </Row>
                            )
                          }
                          return (
                            <Row key={field.key} label={field.label} hint={field.description}>
                              <input
                                type={field.type === 'number' ? 'number' : 'text'}
                                className="ab-input"
                                aria-label={field.label}
                                value={val == null ? '' : String(val)}
                                disabled={Boolean(acting)}
                                onChange={(e) => setDraftVal(field.key, e.target.value)}
                              />
                            </Row>
                          )
                        })}
                        {settingErrors[item.id] ? (
                          <div className="ab-note err ab-mt-2" role="alert">{settingErrors[item.id]}</div>
                        ) : null}
                        <div className="ab-ext-settings-foot">
                          <Btn
                            small={true}
                            kind="primary"
                            disabled={Boolean(acting)}
                            onClick={() => void onSaveConfig(item)}
                          >
                            {acting === `config:${item.id}` ? '保存中…' : '保存配置'}
                          </Btn>
                        </div>
                      </div>
                    </details>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <Card
        fold="ext-guide"
        title="快速开发指南"
        desc="在 ~/Kith/extensions/<id>/ 放入 manifest.json 与 index.mjs，点上方「重新扫描」并信任即可运行。"
      >
        <div className="ab-ext-guide-grid">
          <div className="ab-ext-code-block">
            <div className="ab-ext-code-head">
              <b>manifest.json</b>
              <Btn small={true} kind="ghost" onClick={() => void copyCode(EXTENSION_GUIDE_MANIFEST, 'manifest.json')}>复制</Btn>
            </div>
            <pre className="ab-ext-pre" role="region" aria-label="manifest.json 示例" tabIndex={0}>
              <code>{EXTENSION_GUIDE_MANIFEST}</code>
            </pre>
          </div>
          <div className="ab-ext-code-block">
            <div className="ab-ext-code-head">
              <b>index.mjs</b>
              <Btn small={true} kind="ghost" onClick={() => void copyCode(EXTENSION_GUIDE_INDEX, 'index.mjs')}>复制</Btn>
            </div>
            <pre className="ab-ext-pre" role="region" aria-label="index.mjs 示例" tabIndex={0}>
              <code>{EXTENSION_GUIDE_INDEX}</code>
            </pre>
          </div>
        </div>

        <h4 className="ab-ext-perm-heading">9 项声明式权限速查</h4>
        <dl className="ab-ext-perm-list">
          {EXTENSION_PERMISSIONS.map((p) => (
            <div key={p.id} className="ab-ext-perm-row">
              <dt><code className="ab-ext-code">{p.id}</code><span>{p.label}</span></dt>
              <dd>{p.desc}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  )
}
