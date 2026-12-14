import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { KithConfig, ConnectionSummary, DraftUpdater, JumpTarget, PanelState, SaveConfigFn, TabPageProps, ToastKind, UpdateCheckResult } from '../types'
import { FeatureFinder, PageNav, RunControls, SectionNav, WorkspaceNav } from '../components/Navigation'
import { Card, GlobalConfirmHost, SaveBar, Toaster } from '../components/Primitives'
import { ErrorBlock, ErrorBoundary, MissingPrimitivesPage, Skeleton, TabBoundary } from '../components/StateViews'
import { WhaleIcon } from '../components/WhaleIcon'
import { HOST, PANEL_ID, get, post } from '../lib/api'
import { PANEL_CACHE } from '../lib/cache'
import { clone } from '../lib/format'
import { navIcon, normalizeTabRoute, resolveHubSubTab, sectionSubTabFor, visibleSectionsFor, visibleTabs } from '../lib/navData'
import { buildPageModel } from '../lib/pageModel'
import { addedPlatformItems } from '../lib/platforms'
import { isMacLike, primitives } from '../lib/primitives'
import { TAB_CONTENT } from '../lib/tabContent'
import { AB_TOAST } from '../lib/toastBus'
import { useStyle } from '../lib/useStyle'
import { ExtPage } from './Modules'
import { Wizard } from './Wizard'

export { TAB_CONTENT, normalizeTabRoute }

export function KithPage() {
  useStyle()
  const initialCached = useMemo(() => PANEL_CACHE.readState(), [])
  const [st, setSt] = useState<PanelState | null>(initialCached)
  const [err, setErr] = useState('')
  const [draft, setDraftRaw] = useState<KithConfig | null>(() => (initialCached ? clone(initialCached.config) : null))
  const setDraft = useCallback((next: DraftUpdater) => {
    setDraftRaw((prev) => {
      if (typeof next === 'function') return prev ? next(prev) : prev
      return next
    })
  }, [])
  const [coreReady, setCoreReady] = useState(false)
  const [tab, setTab] = useState(() => {
    try {
      const raw = localStorage.getItem('kith.tab') || 'overview'
      return normalizeTabRoute(raw).id
    } catch { return 'overview' }
  })
  const [toastMsg, setToastMsg] = useState<{ text: string; kind: ToastKind } | null>(null)
  const [jump, setJump] = useState<JumpTarget | null>(() => {
    try {
      const raw = localStorage.getItem('kith.tab') || ''
      return normalizeTabRoute(raw).target || null
    } catch { return null }
  })
  const [collapsedGroup, setCollapsedGroup] = useState<string | null>(null)
  const [hubSubTabs, setHubSubTabs] = useState<Record<string, string>>({})
  const onSubTabChange = useCallback((pageId: string, subTab: string, userPicked?: boolean) => {
    setHubSubTabs((prev) => (prev[pageId] === subTab ? prev : { ...prev, [pageId]: subTab }))
    if (userPicked) setJump(null)
  }, [])
  const [wizardOpen, setWizardOpen] = useState(false)
  const [dismissedRestartVer, setDismissedRestartVer] = useState('')
  const restartDialogRef = useRef<HTMLDialogElement | null>(null)
  const pendingRestart = st?.pendingRestart || null
  const showRestartDialog = Boolean(pendingRestart && dismissedRestartVer !== pendingRestart.toVersion)
  useEffect(() => {
    if (!showRestartDialog) return
    const dlg = restartDialogRef.current
    if (!dlg) return
    if (!dlg.open && typeof dlg.showModal === 'function') dlg.showModal()
    return () => {
      if (dlg.open && typeof dlg.close === 'function') dlg.close()
    }
  }, [showRestartDialog, pendingRestart?.toVersion])
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(() => {
    try {
      const curVer = st?.version || ''
      const raw = localStorage.getItem('kith.updateCheckCache')
      if (!raw || !curVer) return null
      const parsed = JSON.parse(raw) as { version?: string; data?: UpdateCheckResult }
      if (parsed?.version !== curVer || parsed?.data?.currentVersion !== curVer) return null
      return parsed.data || null
    } catch { return null }
  })
  const saveUpdateCache = (next: UpdateCheckResult | null) => {
    setUpdateInfo(next)
    try {
      if (!next) localStorage.removeItem('kith.updateCheckCache')
      else localStorage.setItem('kith.updateCheckCache', JSON.stringify({ ts: Date.now(), version: st?.version || '', data: next }))
    } catch {}
  }
  useEffect(() => {
    if (!st?.version) return
    const SIX_HOURS = 6 * 60 * 60 * 1000
    try {
      const raw = localStorage.getItem('kith.updateCheckCache')
      if (raw) {
        const cached = JSON.parse(raw) as { ts?: number; version?: string; data?: UpdateCheckResult }
        const versionMatch = cached && cached.version === st.version && cached.data?.currentVersion === st.version
        if (!versionMatch) {
          setUpdateInfo(null)
          localStorage.removeItem('kith.updateCheckCache')
        } else if (typeof cached.ts === 'number' && Date.now() - cached.ts < SIX_HOURS) {
          if (cached.data) setUpdateInfo(cached.data)
          return
        }
      }
    } catch {}
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    post<UpdateCheckResult>('/update/check', { mirror: st.config?.update?.mirror }, { signal: controller?.signal })
      .then((r) => {
        if (r && r.ok !== false) saveUpdateCache(r)
      })
      .catch(() => {})
    return () => { controller?.abort() }
  }, [st?.version])
  const [saving, setSaving] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dirtyRef = useRef(false)
  const saveRef = useRef<SaveConfigFn | null>(null)
  const writeLock = useRef(false)
  const stateRevision = useRef(0)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const toast = (m: unknown, kind?: ToastKind) => {
    const text = String(m || '')
    const k: ToastKind = kind || (/失败|出错|没成功|不能|读不到|连不上/.test(text) ? 'err' : '')
    // 先交给总线（宿主有 shell.overlay 时由它渲染），再走面板自己的兜底
    AB_TOAST.publish(text, k)
    setToastMsg({ text, kind: k })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMsg(null), 3200)
  }
  useEffect(() => () => { if (toastTimer.current) clearTimeout(toastTimer.current) }, [])
  const toastView = (msg: { text: string; kind: ToastKind }) => {
    const p = primitives()
    return (
      <p.Toast
        key={msg.kind + ':' + msg.text}
        text={msg.text}
        tone={msg.kind === 'ok' ? 'success' : undefined}
        holdMs={2200}
        onDone={() => setToastMsg(null)}
      />
    )
  }
  const reload = useCallback(async (signal?: AbortSignal) => {
    if (writeLock.current) return
    const revision = ++stateRevision.current
    const r = await get<PanelState>('/state', { signal })
    if (r?.aborted || revision !== stateRevision.current) return
    if (!r || r.ok === false || !r.config) { setErr(r?.message || '读不到插件状态'); return }
    setErr('')
    if (r.home) HOST.home = r.home
    PANEL_CACHE.writeState(r)
    setSt(r)
    if (!dirtyRef.current) setDraftRaw(clone(r.config))
  }, [])
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | null = null
    let controller: AbortController | null = null
    const runOnce = () => {
      controller?.abort()
      controller = typeof AbortController === 'function' ? new AbortController() : null
      return reload(controller?.signal)
    }
    const schedule = () => {
      if (!alive || (typeof document !== 'undefined' && document.hidden)) return
      timer = setTimeout(async () => {
        await runOnce()
        schedule()
      }, 5000)
    }
    const onVis = () => {
      if (!alive) return
      if (document.hidden) {
        if (timer) clearTimeout(timer)
        timer = null
        return
      }
      if (timer) clearTimeout(timer)
      runOnce().finally(() => { if (alive) schedule() })
    }
    // 首屏先拉核心概览 /state，完成后再启动 5s 周期心跳，避免首屏并发与弱环境卡死。
    runOnce().finally(() => {
      if (!alive) return
      setCoreReady(true)
      schedule()
    })
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', onVis)
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
      controller?.abort()
      stateRevision.current++
      if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', onVis)
    }
  }, [reload])
  const go = (id: string, target?: JumpTarget) => {
    const resolved = normalizeTabRoute(id, target)
    setTab(resolved.id)
    setCollapsedGroup(null)
    const nextJump = resolved.target?.section || resolved.target?.setting || resolved.target?.subTab ? { ...resolved.target } : null
    setJump(nextJump)
    if (!resolved.target?.section) scrollRef.current?.scrollTo(0, 0)
    try { localStorage.setItem('kith.tab', resolved.id) } catch {}
  }
  useEffect(() => {
    if (!jump?.section) return
    const root = scrollRef.current
    if (!root) return
    function reveal() {
      const section = document.getElementById('ab-section-' + jump!.section)
      if (!root!.contains(section)) return false
      for (let parent = section; parent && parent !== root; parent = parent.parentElement) {
        if (parent.tagName === 'DETAILS') (parent as HTMLDetailsElement).open = true
      }
      const focus = section!.tagName === 'DETAILS' ? section!.querySelector('summary') : section
      focus?.focus({ preventScroll: true })
      section!.scrollIntoView({ block: 'start' })
      return true
    }
    if (reveal()) return
    const observer = new MutationObserver(() => { if (reveal()) observer.disconnect() })
    observer.observe(root, { childList: true, subtree: true })
    const timer = setTimeout(() => observer.disconnect(), 8000)
    return () => { observer.disconnect(); clearTimeout(timer) }
  }, [jump])
  const dirty = useMemo(() => !!(st && draft) && JSON.stringify(draft) !== JSON.stringify(st.config), [st, draft])
  dirtyRef.current = dirty
  const save: SaveConfigFn = async (body: Partial<KithConfig> | undefined = draft || undefined, immediate = false) => {
    if (writeLock.current || !body) return false
    writeLock.current = true
    stateRevision.current++
    setSaving(true)
    try {
      const r = await post<PanelState>('/save', body)
      if (r.ok === false || !r.config) { toast(r.message || '保存失败', 'err'); return false }
      PANEL_CACHE.writeState(r)
      setSt(r)
      setErr('')
      if (immediate && dirtyRef.current) {
        // 运行模式单独保存。用户正在编辑的表单继续保留。
        const cfgObj = r.config as unknown as Record<string, unknown>
        const applied = Object.fromEntries(Object.keys(body).map((key) => [key, cfgObj[key]])) as Partial<KithConfig>
        setDraft((current) => ({ ...current, ...applied }))
      } else {
        dirtyRef.current = false
        setDraftRaw(clone(r.config))
      }
      toast(r.message || '保存好了', 'ok')
      setSavedFlash(true)
      setTimeout(() => setSavedFlash(false), 2400)
      return true
    } finally {
      writeLock.current = false
      setSaving(false)
    }
  }
  saveRef.current = save
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && dirtyRef.current) {
        e.preventDefault()
        saveRef.current?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!st || !draft) {
    if (err) {
      return (
        <div className="ab-root">
          <div className="ab-standalone">
            <ErrorBlock
              title="暂时无法读取 Kith"
              message={err}
              hint="插件可能正在重载；也可以去日志页看细节。"
              onRetry={() => reload()}
            />
          </div>
        </div>
      )
    }
    return (
      <div className="ab-root">
        <div className="ab-workspace">
          <aside className="ab-rail">
            <div className="ab-rail-skel">
              {Array.from({ length: 8 }, (_, i) => <div key={i} className="ab-skel ab-skel-line" />)}
            </div>
          </aside>
          <div className="ab-stage">
            <div className="ab-content">
              <Skeleton kind="card" label="正在读取插件状态" />
              <Skeleton kind="row" rows={4} label="正在读取插件状态" />
            </div>
          </div>
        </div>
      </div>
    )
  }
  const cfg = st.config
  const qqConn = st.onebot.state === 'connected' && !st.onebot.problem
  const connectedOthers = (st.channels || []).filter((c) => c.platform !== 'qq' && (c.ready === true || c.state === 'connected'))
  const totalConnected = (qqConn ? 1 : 0) + connectedOthers.length
  const anyConnecting = st.onebot.state === 'connecting' || (st.channels || []).some((c) => c.state === 'connecting')
  const anyAdded = addedPlatformItems(cfg, st).length > 0
  const connectedLoginNick = (st.channels || []).find((c) => (c.ready === true || c.state === 'connected') && c.login?.nickname)?.login?.nickname
  const connection: ConnectionSummary = totalConnected > 0
    ? {
        ok: true,
        cls: 'ok',
        text: totalConnected === 1 ? (qqConn ? 'QQ 已连接' : `${connectedOthers[0]!.label} 已连接`) : `${totalConnected} 个平台已连接`,
        detail: '',
      }
    : {
        ok: false,
        cls: cfg.enabled && anyConnecting ? 'warn' : cfg.enabled ? 'err' : '',
        text: cfg.enabled ? (anyAdded ? '平台未就绪' : '等待接入平台') : '平台未连接',
        detail: '',
      }
  const persona = (st.personas || []).find((p) => p.id === cfg.persona.current)
  const displayName = connectedLoginNick || st.onebot.login?.nickname || persona?.name || '大肥鱼'
  const props: TabPageProps = {
    st,
    draft,
    setDraft,
    save,
    toast,
    reload,
    go,
    jump,
    connection,
    displayName,
    coreReady,
    openWizard: () => setWizardOpen(true),
    pageState: { loading: !st, error: err, retry: reload },
    updateInfo: updateInfo && (!updateInfo.currentVersion || updateInfo.currentVersion === st?.version) ? updateInfo : null,
    onUpdateInfo: saveUpdateCache,
    onSubTabChange,
  }
  const showWizard = !cfg.setupDone || wizardOpen

  const mods = st.modules || []
  const tabs = visibleTabs(st, cfg)
  const { embeddedModules, groups, current, group, body: Body, tabDirty } = buildPageModel({
    mods,
    tabs,
    tab,
    draft,
    cfg,
    dirty,
    tabContent: TAB_CONTENT,
    extPage: ExtPage,
  })
  if (showWizard) {
    return (
      <div className="ab-root" ref={scrollRef}>
        <div className="ab-standalone">
          <TabBoundary title="初始化向导这一步出错了" hint="可以重试当前步骤，或先重载页面。" onHome={cfg.setupDone ? () => setWizardOpen(false) : undefined}>
            <Wizard st={st} draft={draft} setDraft={setDraft} save={save} toast={toast} reload={reload} onClose={() => setWizardOpen(false)} />
          </TabBoundary>
          {toastMsg && !AB_TOAST.hosted() ? toastView(toastMsg) : null}
        </div>
      </div>
    )
  }
  const activeSubTab = (() => {
    let stored = ''
    try { stored = localStorage.getItem('kith.subtab.' + current.id) || '' } catch {}
    const fromJumpSection = jump?.section ? sectionSubTabFor(current.id, jump.section) : undefined
    return resolveHubSubTab(current.id, st, [jump?.subTab, fromJumpSection, hubSubTabs[current.id], stored])
  })()
  const activeSections = visibleSectionsFor(current.id, st, activeSubTab)
  return (
    <div className="ab-root" ref={scrollRef}>
      <div className="ab-workspace">
        <WorkspaceNav
          groups={groups}
          current={current}
          go={go}
          dirtyOf={tabDirty}
          version={st.version}
          hasUpdate={Boolean(updateInfo && (!updateInfo.currentVersion || updateInfo.currentVersion === st?.version) && updateInfo.hasUpdate)}
          pendingRestart={Boolean(st.pendingRestart)}
          collapsedGroup={collapsedGroup}
          toggleGroup={(id) => setCollapsedGroup((old) => (old === id ? null : id))}
        />
        <div className="ab-stage">
          <header className="ab-topbar">
            <div className="ab-breadcrumb">
              {navIcon(group.icon)}
              {group.label}
              {current.id === 'overview' ? null : <Fragment><span aria-hidden={true}>/</span><b>{current.label}</b></Fragment>}
            </div>
            <div className="ab-top-actions">
              <FeatureFinder groups={groups} go={go} st={st} embeddedModules={embeddedModules} />
              <RunControls
                cfg={cfg}
                busy={saving}
                onToggle={(enabled) => save({ enabled }, true)}
                onMode={(mode) => save({ debug: mode === '调试模式', dryRun: mode !== '正式模式' }, true)}
              />
            </div>
          </header>
          {group.pages.length > 1 ? (
            <PageNav key={group.id} group={group} current={current} go={go} dirtyOf={tabDirty} expanded={collapsedGroup !== group.id} />
          ) : null}
          <SectionNav pageId={current.id} go={go} sections={activeSections} activeId={jump?.section} subTab={activeSubTab} />
          <div key={current.id} className="ab-content" role="region" aria-label={current.label}>
            {current.id === 'overview' ? null : <h1 className="ab-page-title">{current.label}</h1>}
            {err ? <ErrorBlock title="读不到插件状态" message={err} hint="插件可能正在重载；也可以看一下日志页。" onRetry={() => reload()} /> : null}
            <TabBoundary key={current.id} onHome={() => go('overview')}>
              {Body ? <Body {...props} mod={current.ext} platformId={current.platformId} /> : null}
            </TabBoundary>
            {(embeddedModules[current.id] || []).map((m) => (
              <Card key={m.id} fold={'module-' + m.id} title={m.name}>
                <TabBoundary key={m.id} title={'扩展模块「' + m.name + '」出错了'} onHome={() => go('overview')}>
                  <ExtPage {...props} mod={m.id} embedded={true} />
                </TabBoundary>
              </Card>
            ))}
            {dirty ? (
              <SaveBar
                state="dirty"
                saving={saving}
                isMac={isMacLike()}
                onSave={() => save()}
                onReset={() => setDraft(clone(cfg))}
              />
            ) : savedFlash ? (
              <SaveBar state="saved" />
            ) : null}
          </div>
        </div>
      </div>
      {toastMsg && !AB_TOAST.hosted() ? toastView(toastMsg) : null}
      <GlobalConfirmHost />
      {showRestartDialog && pendingRestart ? (
        <dialog
          ref={restartDialogRef}
          className="ab-restart-dialog"
          aria-labelledby="kith-restart-title"
          onCancel={(e) => {
            e.preventDefault()
            setDismissedRestartVer(pendingRestart.toVersion)
          }}
        >
          <h1 id="kith-restart-title" className="ab-restart-title">
            {'Kith 已更新至 v' + pendingRestart.toVersion}
          </h1>
          <p className="ab-restart-desc">
            {'已通过 '}<b>{pendingRestart.usedSource}</b>{' 完成更新，当前内存仍运行 '}<code>{'v' + pendingRestart.fromVersion}</code>{'。'}
          </p>
          <p className="ab-restart-tip">
            请按 ⌘ + Q 彻底退出 DeepSeek Harness，再重新打开即可生效。
          </p>
          <div className="ab-restart-actions">
            <button
              type="button"
              className="primary"
              data-variant="primary"
              autoFocus={true}
              onClick={() => setDismissedRestartVer(pendingRestart.toVersion)}
            >
              我知道了（稍后重启）
            </button>
          </div>
        </dialog>
      ) : null}
    </div>
  )
}

export function KithEntry() {
  return (
    <ErrorBoundary title="面板遇到了意外错误" hint="点击再试一次恢复界面，或刷新当前插件面板。">
      <KithPage />
    </ErrorBoundary>
  )
}

interface HostContext {
  get: (name: string) => HostSlots | undefined
}
interface HostSlots {
  inject: (slot: string, fn: () => unknown) => void
  register: (meta: Record<string, unknown>, component: React.ComponentType<unknown>) => unknown
}

export function apply(ctx: HostContext) {
  const slots = ctx.get('slots')
  if (slots === undefined) return
  try {
    primitives()
  } catch (error) {
    slots.inject('main', () => slots.register({ name: 'main', key: PANEL_ID }, () => <MissingPrimitivesPage error={error} />))
    slots.inject('sidebar.panellist', () => slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 20, label: () => 'Kith' }, WhaleIcon as React.ComponentType<unknown>))
    return
  }
  // 写法同 DSH 自带的「自动化任务」（order 10）和「插件」（order 0）：排在它们后面
  slots.inject('main', () => slots.register({ name: 'main', key: PANEL_ID }, KithEntry))
  slots.inject('sidebar.panellist', () => slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 20, label: () => 'Kith' }, WhaleIcon as React.ComponentType<unknown>))
  // 动作结果挂到窗口层：切页、关面板都不会把提示留在半路上。
  try {
    slots.inject('shell.overlay', () => slots.register({ name: 'shell.overlay', id: PANEL_ID + '-toasts' }, Toaster))
  } catch {
    // 宿主没有这个座位时用面板自己的 Toast（toastBus 里 hosted() 仍为 false）
  }
}
