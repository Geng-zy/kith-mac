import React, { useEffect, useRef, useState } from 'react'
import type { KithConfig, GoFn, MindParamSpec, MindSettingsResponse, ModuleDescriptor, PanelState } from '../types'
import { get } from '../lib/api'
import { cx, isEnterSubmit, runMode } from '../lib/format'
import { isMacLike } from '../lib/primitives'
import { DEDUPED_MIND_SETTING_KEYS, moduleSearchText, navIcon, pageNavId, sectionSubTabFor, unsavedDot, visibleSectionsFor, type NavGroup, type NavPage } from '../lib/navData'
import { platformNavId, unaddedPlatformItems } from '../lib/platforms'
import { Switch } from './Primitives'
import { WhaleIcon } from './WhaleIcon'

export function PageNav({ group, current, go, dirtyOf, expanded, rail }: {
  group: NavGroup
  current: NavPage
  go: GoFn
  dirtyOf: (id: string) => boolean
  expanded: boolean
  rail?: boolean
}) {
  const Tag = rail ? 'div' : 'nav'
  return (
    <div id={pageNavId(group, rail)} className={cx('ab-nav-collapse', rail ? 'ab-rail-collapse' : 'ab-stage-collapse')} data-expanded={expanded}>
      <div className="ab-nav-clip" inert={expanded ? undefined : 'inert'}>
        <Tag className={rail ? 'ab-rail-pages' : 'ab-page-nav'} aria-label={rail ? undefined : group.label + '页面'}>
          {group.pages.map((t) => (
            <button key={t.id} type="button" aria-current={current.id === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
              {t.label}
              {dirtyOf(t.id) ? unsavedDot() : null}
            </button>
          ))}
        </Tag>
      </div>
    </div>
  )
}

export function WorkspaceNav({ groups, current, go, dirtyOf, version, collapsedGroup, toggleGroup, hasUpdate, pendingRestart }: {
  groups: NavGroup[]
  current: NavPage
  go: GoFn
  dirtyOf: (id: string) => boolean
  version: string
  collapsedGroup: string | null
  toggleGroup: (id: string) => void
  hasUpdate?: boolean
  pendingRestart?: boolean
}) {
  return (
    <aside className="ab-rail">
      <button type="button" className="ab-wordmark" onClick={() => go('overview')} aria-label="Kith 概览">
        <span className="ab-brand-mark"><WhaleIcon size={20} /></span>
        <span className="ab-wordmark-text">
          <b>Kith</b>
          <small className="ab-wordmark-sub">工作台</small>
        </span>
      </button>
      <div className="ab-rail-caption">工作区</div>
      <nav className="ab-work-nav" aria-label="Kith 功能">
        {groups.map((g) => {
          const active = current.group === g.id
          const hasPages = g.pages.length > 1
          const expanded = hasPages && active && collapsedGroup !== g.id
          return (
            <div key={g.id}>
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                aria-expanded={hasPages ? expanded : undefined}
                aria-controls={hasPages ? pageNavId(g, true) + (active ? ' ' + pageNavId(g, false) : '') : undefined}
                className={cx('ab-rail-item', active && 'on')}
                onClick={() => {
                  const first = g.pages[0]
                  if (!active && first) go(first.id)
                  else if (hasPages) toggleGroup(g.id)
                }}
              >
                {navIcon(g.icon)}
                <span className="ab-rail-label">
                  {g.label}
                  {hasPages ? navIcon('chevron') : null}
                </span>
                {(!active || (hasPages && !expanded)) && g.pages.some((t) => dirtyOf(t.id)) ? unsavedDot() : null}
              </button>
              {hasPages ? <PageNav group={g} current={current} go={go} dirtyOf={dirtyOf} expanded={expanded} rail={true} /> : null}
            </div>
          )
        })}
      </nav>
      <button type="button" className="ab-build" onClick={() => go('about')}>
        <span>{version ? `关于 · v${version}` : '关于'}</span>
        {pendingRestart ? (
          <span className="ab-badge" style={{ marginLeft: 6, background: 'var(--ab-warn)', color: 'var(--ab-on-accent)', fontSize: 10, padding: '1px 6px', borderRadius: 999 }}>需重启</span>
        ) : hasUpdate ? (
          <span className="ab-badge" style={{ marginLeft: 6, background: 'var(--ab-sea)', color: 'var(--ab-on-accent)', fontSize: 10, padding: '1px 6px', borderRadius: 999 }}>有更新</span>
        ) : null}
        {navIcon('next')}
      </button>
    </aside>
  )
}

export function SectionNav({ pageId, go, sections, activeId, subTab }: {
  pageId: string
  go: GoFn
  sections?: Array<[string, string, string]>
  activeId?: string
  subTab?: string
}) {
  const list = (sections || []).filter((s) => s && s[0])
  if (list.length < 2) return null
  return (
    <nav className="ab-section-nav" aria-label="本页分区">
      <span className="ab-section-nav-label">分区</span>
      {list.map(([id, label]) => (
        <button key={id} type="button" aria-current={activeId === id ? 'location' : undefined} onClick={() => go(pageId, subTab ? { section: id, subTab } : { section: id })}>
          {label}
        </button>
      ))}
    </nav>
  )
}

interface CatalogEntry {
  id: string
  tab: string
  label: string
  path: string
  search?: string
  section?: string
  subTab?: string
  aliases?: string[]
  setting?: MindParamSpec
}

export function FeatureFinder({ groups, go, st, embeddedModules }: {
  groups: NavGroup[]
  go: GoFn
  st: PanelState
  embeddedModules: Record<string, ModuleDescriptor[]>
}) {
  const [find, setFind] = useState<string | null>(null)
  const [hi, setHi] = useState(0)
  const [params, setParams] = useState<MindParamSpec[] | null>(null)
  const box = useRef<HTMLDivElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const backdropDown = useRef(false)
  const open = find !== null
  const hasMindSettings = groups.some((g) => g.pages.some((t) => t.id === 'mindsettings'))
  const close = () => { setFind(null); trigger.current?.focus() }
  const toggle = () => { setFind((f) => (f === null ? '' : null)); setHi(0) }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        if (open) close()
        else toggle()
        return
      }
      if (!open) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close()
        return
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = [...dialogRef.current.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (!first || !last) return
        const active = document.activeElement
        if (!dialogRef.current.contains(active)) { e.preventDefault(); first.focus(); return }
        if (e.shiftKey && active === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) close() }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])
  useEffect(() => {
    if (!open || !hasMindSettings || params) return
    let active = true
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    get<MindSettingsResponse>('/mind/settings', { signal: controller?.signal }).then((r) => { if (active && r.ok) setParams(r.params || []) })
    return () => { active = false; controller?.abort() }
  }, [open, hasMindSettings, params])

  const query = (find || '').trim().toLowerCase()
  const words = query.split(/\s+/).filter(Boolean)
  const visibleCatalog: CatalogEntry[] = open ? groups.flatMap((g) => g.pages.flatMap((t) => {
    const path = g.label + ' / ' + t.label
    const sectionKeys = t.id === 'platform:qq' ? ['connect', 'diary'] : [t.id]
    const sections: CatalogEntry[] = sectionKeys.flatMap((sk) =>
      visibleSectionsFor(sk, st).map(([section, label, search]) => ({
        id: section,
        tab: t.id,
        label,
        path,
        search,
        section,
        subTab: sk === 'diary' ? 'diary' : sk === 'connect' ? 'connect' : sectionSubTabFor(t.id, section),
      })),
    )
    const settings: CatalogEntry[] = t.id === 'mindsettings'
      ? (params || []).filter((p) => !DEDUPED_MIND_SETTING_KEYS.has(p.key)).map((p) => ({
          id: p.key,
          tab: t.id,
          label: p.label,
          path,
          search: [p.key, p.hint].join(' '),
          aliases: p.key === 'models.backgroundTokensDaily' ? ['后台预算', '后台额度', '每日额度'] : [],
          setting: p,
        }))
      : []
    const embedded: CatalogEntry[] = (embeddedModules[t.id] || []).map((m) => {
      const section = 'module-' + m.id
      return { id: section, tab: t.id, label: m.name, path, search: moduleSearchText(m), section }
    })
    return [{ id: t.id, tab: t.id, label: t.label, path: g.label, search: t.search }, ...sections, ...settings, ...embedded]
  })) : []
  const unaddedCatalog: CatalogEntry[] = open ? unaddedPlatformItems(st.config, st).map((p) => ({
    id: 'add-' + p.id,
    tab: platformNavId(p.id),
    label: `+ 添加 ${p.label}`,
    path: '平台 / 按需接入',
    search: [p.label, p.badge, p.description, p.search].filter(Boolean).join(' '),
  })) : []
  const catalog: CatalogEntry[] = [...visibleCatalog, ...unaddedCatalog]
  const hits = words.length ? catalog.flatMap((entry) => {
    const title = entry.label.toLowerCase()
    const haystack = [title, entry.path, entry.search, entry.id, ...(entry.aliases || [])].join(' ').toLowerCase()
    if (!words.every((word) => haystack.includes(word))) return []
    const rank = title === query ? 10 : entry.aliases?.includes(query) ? 9 : title.startsWith(query) ? 8 : title.includes(query) ? 6 : entry.search?.toLowerCase().includes(query) ? 4 : 2
    return [{ entry, rank: rank + (entry.section || entry.setting ? 0.5 : 0) }]
  }).sort((a, b) => b.rank - a.rank).slice(0, 32).map(({ entry }) => entry)
    : ['platforms', 'platform:qq', 'qq-allowlist', 'group', 'model', 'memory-vectors', 'mindsettings'].flatMap((id) => catalog.filter((entry) => entry.id === id))
  const pick = (entry: CatalogEntry) => { close(); go(entry.tab, entry) }
  return (
    <div className="ab-find" ref={box}>
      <button type="button" className="ab-find-btn" ref={trigger} aria-label="查找功能" aria-expanded={open} onClick={toggle}>
        <span className="ab-find-btn-l">{navIcon('find')}<span>搜索功能或设置</span></span>
        <kbd className="ab-kbd">{isMacLike() ? '⌥ K' : 'Alt K'}</kbd>
      </button>
      {open ? (
        <div
          className="ab-finder-backdrop"
          onPointerDown={(e) => { backdropDown.current = e.target === e.currentTarget }}
          onClick={(e) => { if (backdropDown.current && e.target === e.currentTarget) close(); backdropDown.current = false }}
        >
          <div ref={dialogRef} className="ab-finder" role="dialog" aria-modal="true" aria-label="快速命令与功能查找">
            <div className="ab-finder-head">
              {navIcon('find')}
              <input
                className="ab-input"
                autoFocus={true}
                role="combobox"
                aria-label="搜索功能"
                aria-expanded={true}
                aria-controls="ab-finder-list"
                aria-activedescendant={hits[hi] ? 'ab-hit-' + hi : undefined}
                placeholder="输入关键词直达功能：精排、生图、群聊必回…"
                value={find || ''}
                onChange={(e) => { setFind(e.target.value); setHi(0) }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && hits.length) { e.preventDefault(); setHi((i) => Math.min(i + 1, hits.length - 1)) }
                  else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(i - 1, 0)) }
                  else if (isEnterSubmit(e)) { const picked = hits[hi]; if (picked) { e.preventDefault(); pick(picked) } }
                }}
              />
              <button type="button" className="ab-finder-esc" onClick={close}>Esc</button>
            </div>
            <div className="ab-finder-list" id="ab-finder-list" role="listbox" aria-label="功能搜索结果">
              {hits.length
                ? hits.map((entry, i) => (
                  <button
                    key={entry.id}
                    id={'ab-hit-' + i}
                    type="button"
                    role="option"
                    aria-selected={i === hi}
                    className={cx('ab-finder-item', i === hi && 'on')}
                    onMouseEnter={() => setHi(i)}
                    onClick={() => pick(entry)}
                  >
                    <span className="ab-finder-title">{entry.label}</span>
                    <small>{entry.path}</small>
                    <span className="ab-finder-go" aria-hidden={true}>↵</span>
                  </button>
                ))
                : <div className="ab-finder-empty">没有匹配的功能</div>}
            </div>
            <div className="ab-finder-foot">
              <span>↑ ↓ 选择 · ↵ 打开 · Esc 关闭</span>
              <span>{hits.length ? `共 ${hits.length} 项` : '换个关键词试试'}</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function RunControls({ cfg, busy, onToggle, onMode }: {
  cfg: Pick<KithConfig, 'enabled' | 'debug' | 'dryRun'>
  busy?: boolean
  onToggle: (enabled: boolean) => void
  onMode: (mode: string) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', outside)
    return () => document.removeEventListener('mousedown', outside)
  }, [open])
  const selected = runMode(cfg)
  const modes: Array<[string, string]> = [
    ['正式模式', '正常发送平台回复。'],
    ['试运行', '照常记录记忆，回复只写日志。'],
    ['调试模式', '仅在面板和 DSH 对话，不写长期记忆。'],
  ]
  return (
    <div className="ab-run" ref={box} onKeyDown={(e) => { if (open && e.key === 'Escape') { setOpen(false); trigger.current?.focus() } }}>
      <button
        type="button"
        className="ab-run-btn"
        ref={trigger}
        aria-label={'运行模式：' + (cfg.enabled ? selected : '已停用')}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <i className={cx('ab-dot', cfg.enabled && (cfg.dryRun || cfg.debug ? 'warn' : 'ok'))} aria-hidden={true} />
        {cfg.enabled ? selected : '已停用'}
        {navIcon('chevron')}
      </button>
      {open ? (
        <div className="ab-run-pop">
          <div className="ab-run-power">
            <b>启用 Kith</b>
            <Switch label="总开关" on={cfg.enabled} disabled={busy} onChange={onToggle} />
          </div>
          <div role="group" aria-label="运行模式">
            {modes.map(([mode, description]) => (
              <button key={mode} type="button" className="ab-run-option" aria-pressed={mode === selected} disabled={busy} onClick={() => onMode(mode)}>
                <span><b>{mode}</b><small>{description}</small></span>
                <span className="ab-mode-indicator" aria-hidden={true} />
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
