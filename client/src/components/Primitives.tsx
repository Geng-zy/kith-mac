import React, { useEffect, useRef, useState } from 'react'
import { primitives } from '../lib/primitives'
import { cx } from '../lib/format'
import { AB_TOAST } from '../lib/toastBus'
import { AB_CONFIRM } from '../lib/confirmBus'
import { navIcon } from '../lib/navData'

let fallbackIdSeq = 0
function useSafeId(): string {
  const reactWithId = React as unknown as { useId?: () => string }
  if (typeof reactWithId.useId === 'function') return reactWithId.useId()
  const ref = useRef<string | null>(null)
  if (!ref.current) ref.current = 'ab-u-' + (++fallbackIdSeq)
  return ref.current
}

export function Btn({ kind, small, onClick, disabled, children, title, expanded, controls }: {
  kind?: 'primary' | 'danger' | 'ghost' | string
  small?: boolean
  onClick?: (e?: unknown) => unknown
  disabled?: boolean
  children?: React.ReactNode
  title?: string
  expanded?: boolean
  controls?: string
}) {
  const [busy, setBusy] = useState(false)
  const run = async (e?: unknown) => {
    if (!onClick) return
    setBusy(true)
    try { await onClick(e) } finally { setBusy(false) }
  }
  const p = primitives()
  return (
    <p.Button
      variant={kind === 'primary' ? 'primary' : kind === 'ghost' ? 'ghost' : 'outline'}
      size={small ? 'sm' : 'md'}
      className={kind === 'danger' ? 'ab-danger' : undefined}
      title={title}
      disabled={disabled || busy}
      aria-expanded={expanded}
      aria-controls={controls}
      onClick={run}
    >
      {busy ? [<i key="s" className="ab-spin" />, ' 处理中'] : children}
    </p.Button>
  )
}

export function Switch({ on, onChange, disabled, title, label }: {
  on?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  title?: string
  label?: React.ReactNode
}) {
  const p = primitives()
  return <p.Switch checked={!!on} onChange={onChange} label={label || title || '开关'} disabled={!!disabled} title={title} />
}

export function Card({ title, desc, icon, right, children, className, fold, section, id, onToggle, collapseAtEnd }: {
  title?: React.ReactNode
  desc?: React.ReactNode
  icon?: React.ReactNode
  right?: React.ReactNode
  children?: React.ReactNode
  className?: string
  fold?: string
  section?: string
  id?: string
  onToggle?: React.ReactEventHandler<HTMLDetailsElement>
  collapseAtEnd?: boolean
}) {
  if (fold) {
    return (
      <details className={cx('ab-card ab-fold', className)} id={id ?? 'ab-section-' + fold} onToggle={onToggle}>
        <summary className="ab-fold-summary">
          {navIcon('chevron')}
          <span>{icon}{title}</span>
        </summary>
        <div className="ab-fold-body">
          {right ? <div className="ab-card-head">{right}</div> : null}
          {desc ? <p className="ab-desc">{desc}</p> : null}
          {children}
          {collapseAtEnd ? (
            <div className="ab-fold-footer">
              <Btn
                small={true}
                kind="ghost"
                onClick={(e) => {
                  const target = (e as React.MouseEvent<HTMLElement> | undefined)?.currentTarget
                  const card = target?.closest('details')
                  const summary = card?.querySelector('summary')
                  if (card) card.open = false
                  summary?.focus({ preventScroll: true })
                  summary?.scrollIntoView({ block: 'nearest' })
                }}
              >
                收起
              </Btn>
            </div>
          ) : null}
        </div>
      </details>
    )
  }
  return (
    <div
      className={cx('ab-card', section && 'ab-anchor', className)}
      id={id ?? (section ? 'ab-section-' + section : undefined)}
      tabIndex={section ? -1 : undefined}
    >
      {title ? (
        <div className={cx('ab-card-head', Boolean(desc) && 'with-desc')}>
          <h3>{icon || null}{title}</h3>
          {right || null}
        </div>
      ) : null}
      {desc ? <p className="ab-desc">{desc}</p> : null}
      {children}
    </div>
  )
}

export function Row({ label, hint, details, className, children, error }: {
  label?: React.ReactNode
  hint?: React.ReactNode
  details?: React.ReactNode
  className?: string
  children?: React.ReactNode
  error?: string
}) {
  const id = useSafeId()
  const hintId = hint ? id + '-hint' : ''
  const errId = error ? id + '-err' : ''
  const described = [hintId, errId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cx('ab-row', className, error && 'ab-row-error')} role="group" aria-labelledby={id} aria-describedby={described}>
      <div className="ab-label">
        <b id={id}>{label}</b>
        {hint ? <small id={hintId}>{hint}</small> : null}
        {details}
      </div>
      <div className="ab-ctl">
        {children}
        {error ? <small id={errId} className="ab-row-err" role="alert">{error}</small> : null}
      </div>
    </div>
  )
}

export interface SelectOption<T extends string | number = string> {
  value: T
  label: string
  desc?: string
  group?: string
}

let nextSelectId = 0

export function Select<T extends string | number = string>({ value, options, onChange, placeholder, width, ariaLabel, disabled }: {
  value: T | undefined
  options: SelectOption<T>[]
  onChange: (value: T) => void
  placeholder?: string
  width?: number
  ariaLabel?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [act, setAct] = useState(-1)
  const ref = useRef<HTMLDivElement | null>(null)
  const listId = useRef<string | null>(null)
  if (!listId.current) listId.current = 'ab-sel-list-' + (++nextSelectId)
  const cur = options.find((o) => o.value === value)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  const pick = (o: SelectOption<T>) => { if (!disabled) onChange(o.value); setOpen(false) }
  const openAt = () => { setOpen(true); setAct(Math.max(0, cur ? options.indexOf(cur) : -1)) }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { setOpen(false); return }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return openAt()
      if (!options.length) return
      setAct((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length)
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const hit = options[act]
      if (open && hit) pick(hit)
      else openAt()
    }
  }
  let lastGroup: string | null = null
  const items: React.ReactNode[] = []
  options.forEach((o, i) => {
    if (o.group && o.group !== lastGroup) items.push(<div key={'g' + i} className="ab-sel-group">{o.group}</div>)
    lastGroup = o.group || lastGroup
    items.push(
      <div
        key={'o' + i}
        id={listId.current + '-' + i}
        role="option"
        aria-selected={o.value === value}
        className={cx('ab-sel-opt', o.value === value && 'on', i === act && 'act')}
        onMouseEnter={() => setAct(i)}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => pick(o)}
      >
        <span className="ck">{o.value === value ? '✓' : ''}</span>
        <span className="tx">
          {o.label}
          {o.desc ? <span className="ds">{o.desc}</span> : null}
        </span>
      </div>,
    )
  })
  return (
    <div
      className={cx('ab-sel', open && 'open')}
      ref={ref}
      style={width ? { width, minWidth: 0 } : undefined}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false) }}
    >
      <button
        type="button"
        role="combobox"
        className="ab-sel-btn"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openAt())}
        onKeyDown={onKey}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId.current : undefined}
        aria-activedescendant={open && act >= 0 ? listId.current + '-' + act : undefined}
      >
        <span className="v">{cur ? cur.label : <span className="ab-muted">{placeholder || '请选择'}</span>}</span>
        <svg className="chev" width={12} height={12} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M3 4.5 6 7.5 9 4.5" />
        </svg>
      </button>
      {open ? <div id={listId.current} className="ab-sel-pop" role="listbox" aria-label={ariaLabel}>{items}</div> : null}
    </div>
  )
}

export function Choices<T extends string | number | boolean = string>({ value, options, onChange }: {
  value: T | undefined
  options: Array<{ value: T; label: string; desc?: string; icon?: React.ReactNode }>
  onChange: (value: T) => void
}) {
  return (
    <div className="ab-choices" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={cx('ab-choice', o.value === value && 'on')}
          onClick={() => onChange(o.value)}
        >
          <b>{o.icon || null}{o.label}</b>
          {o.desc ? <small>{o.desc}</small> : null}
        </button>
      ))}
    </div>
  )
}

let fieldSeq = 0
const fieldAnnouncer: { el: HTMLDivElement | null; timer: ReturnType<typeof setTimeout> | null } = { el: null, timer: null }
function announceFieldError(text: string): void {
  const doc = typeof document !== 'undefined' ? document : null
  if (!doc) return
  if (!fieldAnnouncer.el) {
    const box = doc.createElement('div')
    box.setAttribute('aria-live', 'polite')
    box.className = 'ab-sr'
    doc.body.append(box)
    fieldAnnouncer.el = box
  }
  if (fieldAnnouncer.timer) clearTimeout(fieldAnnouncer.timer)
  fieldAnnouncer.el.textContent = ''
  fieldAnnouncer.timer = setTimeout(() => { if (fieldAnnouncer.el) fieldAnnouncer.el.textContent = text }, 500)
}

export function Field({ label, hint, error, textarea, rows = 4, value, onChange, placeholder, disabled, readOnly, secret, id, inputMode, autoComplete, onBlur }: {
  label?: string
  hint?: string
  error?: string
  textarea?: boolean
  rows?: number
  value?: string
  onChange?: (val: string) => void
  placeholder?: string
  disabled?: boolean
  readOnly?: boolean
  secret?: boolean
  id?: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  autoComplete?: string
  onBlur?: () => void
}) {
  const auto = useSafeId()
  const fid = id || 'ab-field-' + (++fieldSeq) + '-' + String(auto).replace(/[^a-zA-Z0-9_-]/g, '')
  const errId = fid + '-err'
  const hintId = fid + '-hint'
  const inputRef = useRef<HTMLInputElement | null>(null)
  const areaRef = useRef<HTMLTextAreaElement | null>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = textarea ? areaRef.current : inputRef.current
    if (!el) return
    const sync = (announce: boolean) => {
      const invalid = Boolean(el.matches?.(':user-invalid') || error)
      setShown(invalid)
      const ids = [hint ? hintId : '', invalid ? errId : ''].filter(Boolean).join(' ')
      if (ids) el.setAttribute('aria-describedby', ids)
      else el.removeAttribute('aria-describedby')
      if (invalid) {
        el.setAttribute('aria-invalid', 'true')
        if (announce) announceFieldError((label ? label + '：' : '') + (error || '这项没填对'))
      } else {
        el.setAttribute('aria-invalid', 'false')
      }
    }
    const onLeave = () => sync(true)
    const onInput = () => sync(false)
    el.addEventListener('blur', onLeave, true)
    el.addEventListener('change', onLeave, true)
    el.addEventListener('input', onInput)
    sync(false)
    return () => {
      el.removeEventListener('blur', onLeave, true)
      el.removeEventListener('change', onLeave, true)
      el.removeEventListener('input', onInput)
    }
  }, [error, hint, label, textarea])
  const common = {
    id: fid,
    value: value ?? '',
    placeholder,
    disabled,
    readOnly,
    'aria-invalid': (shown ? 'true' : 'false') as 'true' | 'false',
    'data-error': errId,
    inputMode,
    autoComplete,
    onBlur,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange && onChange(e.target.value),
  }
  return (
    <div className={cx('ab-field', shown && 'bad')}>
      {label ? <label htmlFor={fid}>{label}</label> : null}
      {textarea
        ? <textarea {...common} ref={areaRef} rows={rows} className="ab-textarea" />
        : <input {...common} ref={inputRef} type={secret ? 'password' : 'text'} className="ab-input" />}
      {hint ? <small id={hintId} className="ab-field-hint">{hint}</small> : null}
      <small id={errId} className="ab-field-error">{error || ''}</small>
    </div>
  )
}

export function SaveBar({ state = 'dirty', onSave, onReset, saving, isMac, note }: {
  state?: 'dirty' | 'saved' | string
  onSave?: () => void
  onReset?: () => void
  saving?: boolean
  isMac?: boolean
  note?: string
}) {
  if (state === 'saved') {
    return (
      <div className="ab-savebar saved" role="status">
        <span className="ab-savebar-dot ok" aria-hidden={true} />
        <span className="msg">{note || '已保存'}</span>
      </div>
    )
  }
  return (
    <div className="ab-savebar" role="status">
      <span className="ab-savebar-dot" aria-hidden={true} />
      <span className="msg">{note || '有改动还没保存'}</span>
      <kbd className="ab-kbd">{isMac ? '⌘ S' : 'Ctrl S'}</kbd>
      <Btn kind="ghost" disabled={saving} onClick={onReset}>撤销</Btn>
      <Btn kind="primary" disabled={saving} onClick={onSave}>{saving ? '保存中…' : '保存设置'}</Btn>
    </div>
  )
}

export function Range({ value, min, max, step, onChange, fmt }: {
  value?: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  fmt?: (v: number) => React.ReactNode
}) {
  const cur = value ?? min
  return (
    <div className="ab-range">
      <input
        type="range"
        min={min}
        max={max}
        step={step || 1}
        value={cur}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="val">{fmt ? fmt(cur) : cur}</span>
    </div>
  )
}

export function Meter({ label, value, hint, warn, compact, icon }: {
  label: string
  value?: number
  hint?: string
  warn?: boolean
  compact?: boolean
  icon?: string
}) {
  const pctv = Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100)
  if (compact) {
    return (
      <div className={cx('ab-vital', warn && 'warn')}>
        <div className="ab-vital-label">{navIcon(icon || 'pulse')}<b>{label}</b><span>{pctv + '%'}</span></div>
        <div className="ab-vital-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctv}>
          <i style={{ width: pctv + '%' }} />
        </div>
      </div>
    )
  }
  return (
    <Row label={label} hint={hint}>
      <div className="ab-trait-ctl">
        <div className="ab-mood ab-flex-1">
          <i style={{ width: Math.max(3, pctv) + '%', background: warn ? 'var(--ab-warn)' : undefined }} />
        </div>
        <span className="ab-muted ab-small">{pctv + '%'}</span>
      </div>
    </Row>
  )
}

export function Seg<T extends string | number | boolean = string>({ value, options, onChange, disabled }: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <div className={'ab-seg' + (disabled ? ' off' : '')}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          className={value === o.value ? 'on' : ''}
          aria-pressed={value === o.value}
          disabled={!!disabled}
          onClick={() => { if (!disabled) onChange(o.value) }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ListArea({ value, onChange, placeholder, numbers }: {
  value: string[]
  onChange: (items: string[]) => void
  placeholder?: string
  numbers?: boolean
}) {
  const parse = (t: string) => t.split(numbers ? /[\n,，;；\s]+/ : /[\n,，;；]+/).map((s) => s.trim()).filter(Boolean)
  const [text, setText] = useState(value.join('\n'))
  const invalidOf = (items: string[]) => (numbers ? items.filter((x) => !/^\d{4,15}$/.test(x)) : [])
  const bad = invalidOf(parse(text))
  const external = value.join('\n')
  const lastExternal = useRef(external)
  useEffect(() => {
    if (external === lastExternal.current) return
    lastExternal.current = external
    if (!invalidOf(parse(text)).length) setText(external)
  }, [external])
  const commit = (next: string, { blur = false } = {}) => {
    const items = parse(next)
    const wrong = invalidOf(items)
    onChange(items.filter((x) => !wrong.includes(x)))
    if (blur && !wrong.length) setText(items.join('\n'))
  }
  return (
    <div className="ab-listarea">
      <textarea
        className={cx('ab-textarea ab-listarea-input', bad.length > 0 && 'bad')}
        placeholder={placeholder}
        value={text}
        aria-invalid={bad.length ? 'true' : 'false'}
        onChange={(e) => { setText(e.target.value); commit(e.target.value) }}
        onBlur={() => commit(text, { blur: true })}
      />
      {bad.length ? <small className="ab-row-err" role="alert">{'这些不是有效号码，已跳过：' + bad.join('、')}</small> : null}
    </div>
  )
}

export function ConfirmInline({ question, hint, confirmLabel = '继续', onConfirm, onCancel, children, tone = 'danger', triggerKind }: {
  question: string
  hint?: string
  confirmLabel?: string
  onConfirm?: () => void
  onCancel?: () => void
  children?: React.ReactNode
  tone?: 'danger' | 'primary'
  triggerKind?: 'primary' | 'danger' | 'ghost' | 'outline'
}) {
  const [open, setOpen] = useState(false)
  const yesRef = useRef<HTMLSpanElement | null>(null)
  useEffect(() => {
    if (!open) return
    yesRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); onCancel?.() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  if (!open) {
    return (
      <span className="ab-confirm">
        <Btn small={true} kind={triggerKind ?? (tone === 'danger' ? 'ghost' : 'primary')} onClick={() => setOpen(true)}>{children}</Btn>
      </span>
    )
  }
  return (
    <div className="ab-confirm ab-confirm-open" role="group" aria-label={question}>
      <b>{question}</b>
      {hint ? <small>{hint}</small> : null}
      <div className="ab-confirm-actions">
        <Btn small={true} kind="ghost" onClick={() => { setOpen(false); onCancel?.() }}>取消</Btn>
        <span ref={yesRef} tabIndex={-1} className="ab-confirm-focus">
          <Btn small={true} kind="primary" onClick={() => { setOpen(false); onConfirm?.() }}>{confirmLabel}</Btn>
        </span>
      </div>
    </div>
  )
}

export function GlobalConfirmHost() {
  const [state, setState] = useState(AB_CONFIRM.current())
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const firstRef = useRef<HTMLSpanElement | null>(null)
  const pressedOutsideRef = useRef(false)
  const titleId = useSafeId() + '-confirm-title'
  useEffect(() => AB_CONFIRM.subscribe(setState), [])
  useEffect(() => {
    const dialog = dialogRef.current
    if (!state) return
    if (dialog && typeof dialog.showModal === 'function' && !dialog.open) {
      try { dialog.showModal() } catch {}
    } else if (dialog && !dialog.open) {
      dialog.setAttribute('open', '')
    }
    const targetBtn = firstRef.current?.querySelector('button') as HTMLElement | null
    ;(targetBtn || firstRef.current)?.focus()
    return () => {
      if (dialog && typeof dialog.close === 'function' && dialog.open) {
        try { dialog.close() } catch {}
      } else if (dialog) {
        dialog.removeAttribute('open')
      }
    }
  }, [state])
  if (!state) return null
  const dismissValue = state.options ? null : false
  return (
    <dialog
      ref={dialogRef}
      className="ab-confirm-sheet"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        AB_CONFIRM.answer(dismissValue)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          AB_CONFIRM.answer(dismissValue)
        }
      }}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        pressedOutsideRef.current = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom
      }}
      onPointerUp={(e) => {
        if (!pressedOutsideRef.current) return
        pressedOutsideRef.current = false
        const rect = e.currentTarget.getBoundingClientRect()
        if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
          AB_CONFIRM.answer(dismissValue)
        }
      }}
    >
      <h2 id={titleId} className="ab-confirm-title">{state.question}</h2>
      {state.hint ? <small>{state.hint}</small> : null}
      <div className="ab-confirm-actions">
        <span ref={state.options ? undefined : firstRef} tabIndex={-1} className="ab-confirm-focus">
          <Btn small={true} kind="ghost" onClick={() => AB_CONFIRM.answer(dismissValue)}>{state.cancelLabel}</Btn>
        </span>
        {state.options
          ? state.options.map((o, i) => (
            <span key={String(o.value)} ref={i === 0 ? firstRef : undefined} tabIndex={-1} className="ab-confirm-focus">
              <Btn small={true} kind={i === 0 ? 'primary' : 'ghost'} onClick={() => AB_CONFIRM.answer(o.value)}>{o.label}</Btn>
            </span>
          ))
          : <Btn small={true} kind="primary" onClick={() => AB_CONFIRM.answer(true)}>{state.confirmLabel}</Btn>}
      </div>
    </dialog>
  )
}

export function Toaster() {
  const [msg, setMsg] = useState(AB_TOAST.current())
  useEffect(() => {
    AB_TOAST.claimHost()
    return AB_TOAST.subscribe(setMsg)
  }, [])
  if (!msg) return null
  const p = primitives()
  return (
    <div className="ab-toaster">
      <p.Toast
        key={msg.kind + ':' + msg.text}
        text={msg.text}
        tone={msg.kind === 'ok' ? 'success' : msg.kind === 'err' ? 'danger' : undefined}
        holdMs={2200}
        onDone={() => AB_TOAST.clear()}
      />
    </div>
  )
}

export function AiButton({ onClick, empty }: { onClick: () => unknown; empty?: boolean }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className="ab-aibtn"
      disabled={busy}
      title={empty ? '让 AI 按这一节的标题先写一版' : '让 AI 把这一节改得更具体、更像真人'}
      onClick={async () => { setBusy(true); try { await onClick() } finally { setBusy(false) } }}
    >
      {busy ? <i className="ab-spin" /> : navIcon('M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z')}
      <span>{busy ? '润色中' : empty ? 'AI 写一版' : 'AI 润色'}</span>
    </button>
  )
}
