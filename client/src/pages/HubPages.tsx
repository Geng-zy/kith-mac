import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Card } from '../components/Primitives'
import { Empty } from '../components/StateViews'
import { cx } from '../lib/format'
import { modOn, sectionSubTabFor } from '../lib/navData'
import type { JumpTarget, TabPageProps } from '../types'
import { Asr } from './Asr'
import { ImageGen } from './ImageGen'
import { Knowledge } from './Knowledge'
import { LocalApi } from './LocalApi'
import { MindInner, MindLocalModel } from './MindInner'
import { MindNow } from './MindNow'
import { Mood } from './Mood'
import { RuntimeEnv } from './RuntimeEnv'
import { Security } from './Security'
import { Song } from './Song'
import { Stickers } from './Stickers'
import { Video } from './Video'
import { Voice } from './Voice'

export interface HubSubTab {
  id: string
  label: string
  render: () => React.ReactNode
}

function readStoredSubTab(pageId: string): string {
  try { return localStorage.getItem('kith.subtab.' + pageId) || '' } catch { return '' }
}

function writeStoredSubTab(pageId: string, subTab: string) {
  try { localStorage.setItem('kith.subtab.' + pageId, subTab) } catch {}
}

export function HubTabs({
  pageId,
  ariaLabel,
  tabs,
  jump,
  sectionToTab,
  defaultTab,
  emptyTitle = '相关能力尚未就绪',
  emptyText = '前往「扩展」查看当前运行状态。',
  onOpenExtensions,
  onSubTabChange,
}: {
  pageId: string
  ariaLabel: string
  tabs: HubSubTab[]
  jump?: JumpTarget | null
  sectionToTab?: (section: string) => string | undefined
  defaultTab?: string
  emptyTitle?: string
  emptyText?: string
  onOpenExtensions?: () => void
  onSubTabChange?: (pageId: string, subTab: string, userPicked?: boolean) => void
}) {
  const resolveTarget = (target: JumpTarget | null | undefined, available: HubSubTab[]): string => {
    if (target?.subTab && available.some((t) => t.id === target.subTab)) return target.subTab
    if (target?.section && sectionToTab) {
      const mapped = sectionToTab(target.section)
      if (mapped && available.some((t) => t.id === mapped)) return mapped
    }
    return ''
  }

  const [activeId, setActiveId] = useState<string>(() => {
    const fromJump = resolveTarget(jump, tabs)
    if (fromJump) return fromJump
    const stored = readStoredSubTab(pageId)
    if (stored && tabs.some((t) => t.id === stored)) return stored
    if (defaultTab && tabs.some((t) => t.id === defaultTab)) return defaultTab
    return tabs[0]?.id || ''
  })

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const idsKey = tabs.map((t) => t.id).join('|')

  useEffect(() => {
    const fromJump = resolveTarget(jump, tabs)
    if (fromJump) {
      setActiveId(fromJump)
      writeStoredSubTab(pageId, fromJump)
      return
    }
    if (!tabs.some((t) => t.id === activeId)) {
      const next = (defaultTab && tabs.some((t) => t.id === defaultTab)) ? defaultTab : (tabs[0]?.id || '')
      setActiveId(next)
    }
  }, [jump, idsKey])

  const current = tabs.find((t) => t.id === activeId) || tabs[0]
  const resolvedActiveId = current?.id || ''

  useEffect(() => {
    onSubTabChange?.(pageId, resolvedActiveId, false)
  }, [pageId, resolvedActiveId, onSubTabChange])

  if (!tabs.length || !current) {
    return (
      <div className="ab-grid">
        <Empty
          icon="🧩"
          title={emptyTitle}
          text={emptyText}
          action={onOpenExtensions ? '前往扩展' : undefined}
          onAction={onOpenExtensions}
        />
      </div>
    )
  }

  const pick = (id: string) => {
    setActiveId(id)
    writeStoredSubTab(pageId, id)
    onSubTabChange?.(pageId, id, true)
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = -1
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = tabs.length - 1
    if (nextIdx < 0) return
    e.preventDefault()
    const target = tabs[nextIdx]
    if (!target) return
    pick(target.id)
    const btn = tabRefs.current[nextIdx]
    btn?.focus()
    btn?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return (
    <div className="ab-hub">
      <div className="ab-hub-tabs" role="tablist" aria-label={ariaLabel}>
        {tabs.map((item, idx) => {
          const selected = item.id === current.id
          return (
            <button
              key={item.id}
              ref={(el) => { tabRefs.current[idx] = el }}
              id={`ab-hubtab-${pageId}-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={cx('ab-hub-tab', selected && 'on')}
              onClick={() => pick(item.id)}
              onKeyDown={(e) => onKeyDown(e, idx)}
            >
              {item.label}
            </button>
          )
        })}
      </div>
      <div className="ab-hub-panel" role="tabpanel" aria-labelledby={`ab-hubtab-${pageId}-${current.id}`}>
        {current.render()}
      </div>
    </div>
  )
}

export function MindHub(props: TabPageProps) {
  const tabs: HubSubTab[] = useMemo(() => [
    { id: 'now', label: '她现在', render: () => <MindNow toast={props.toast} /> },
    { id: 'inner', label: '念头与行动', render: () => <MindInner toast={props.toast} go={props.go} /> },
  ], [props.toast, props.go])
  return (
    <HubTabs
      pageId="mind"
      ariaLabel="状态与日记分区"
      tabs={tabs}
      jump={props.jump}
      defaultTab="now"
      sectionToTab={(sec) => sectionSubTabFor('mind', sec)}
      onSubTabChange={props.onSubTabChange}
    />
  )
}

export function MemoryHub(props: TabPageProps) {
  const tabs: HubSubTab[] = useMemo(() => [
    { id: 'memory', label: '记忆', render: () => <Mood draft={props.draft} setDraft={props.setDraft} toast={props.toast} go={props.go} /> },
    { id: 'knowledge', label: '知识库', render: () => <Knowledge toast={props.toast} /> },
  ], [props.draft, props.setDraft, props.toast, props.go])
  return (
    <HubTabs
      pageId="memory"
      ariaLabel="记忆与知识分区"
      tabs={tabs}
      jump={props.jump}
      defaultTab="memory"
      sectionToTab={(sec) => sectionSubTabFor('memory', sec)}
      onSubTabChange={props.onSubTabChange}
    />
  )
}

export function AudioHub(props: TabPageProps) {
  const voiceOn = modOn(props.st, 'voice')
  const songOn = modOn(props.st, 'song')
  const tabs: HubSubTab[] = useMemo(() => {
    const out: HubSubTab[] = []
    if (voiceOn) {
      out.push({ id: 'tts', label: '语音合成', render: () => <Voice st={props.st} draft={props.draft} setDraft={props.setDraft} toast={props.toast} /> })
      out.push({ id: 'asr', label: '语音识别', render: () => <Asr draft={props.draft} setDraft={props.setDraft} toast={props.toast} /> })
    }
    if (songOn) {
      out.push({ id: 'song', label: '翻唱', render: () => <Song st={props.st} draft={props.draft} setDraft={props.setDraft} toast={props.toast} /> })
    }
    return out
  }, [voiceOn, songOn, props.st, props.draft, props.setDraft, props.toast])
  return (
    <HubTabs
      pageId="audio"
      ariaLabel="语音与翻唱分区"
      tabs={tabs}
      jump={props.jump}
      sectionToTab={(sec) => sectionSubTabFor('audio', sec)}
      onSubTabChange={props.onSubTabChange}
      emptyTitle="语音与翻唱模块均未启用"
      emptyText="请检查当前运行状态或前往「扩展」查看原生能力就绪情况。"
      onOpenExtensions={() => props.go('extensions')}
    />
  )
}

export function VisualHub(props: TabPageProps) {
  const imageOn = modOn(props.st, 'imagegen')
  const videoOn = modOn(props.st, 'video')
  const stickersOn = modOn(props.st, 'stickers')
  const tabs: HubSubTab[] = useMemo(() => {
    const out: HubSubTab[] = []
    if (imageOn) out.push({ id: 'imagegen', label: '生图', render: () => <ImageGen st={props.st} draft={props.draft} setDraft={props.setDraft} save={props.save} toast={props.toast} /> })
    if (videoOn) out.push({ id: 'video', label: '生视频', render: () => <Video draft={props.draft} setDraft={props.setDraft} toast={props.toast} /> })
    if (stickersOn) out.push({ id: 'stickers', label: '表情包', render: () => <Stickers draft={props.draft} setDraft={props.setDraft} toast={props.toast} /> })
    return out
  }, [imageOn, videoOn, stickersOn, props.st, props.draft, props.setDraft, props.toast])
  return (
    <HubTabs
      pageId="visual"
      ariaLabel="视觉创作分区"
      tabs={tabs}
      jump={props.jump}
      sectionToTab={(sec) => sectionSubTabFor('visual', sec)}
      onSubTabChange={props.onSubTabChange}
      emptyTitle="视觉创作模块均未启用"
      emptyText="请检查当前运行状态或前往「扩展」查看原生能力就绪情况。"
      onOpenExtensions={() => props.go('extensions')}
    />
  )
}

export function RuntimeHub(props: TabPageProps) {
  const tabs: HubSubTab[] = useMemo(() => [
    { id: 'security', label: '安全与浏览器', render: () => <Security st={props.st} draft={props.draft} setDraft={props.setDraft} /> },
    { id: 'localModel', label: '本地小模型', render: () => <MindLocalModel toast={props.toast} usage={props.st.mind?.usage} /> },
    { id: 'local', label: 'FFmpeg', render: () => <LocalApi draft={props.draft} setDraft={props.setDraft} toast={props.toast} /> },
    { id: 'env', label: '运行环境', render: () => <RuntimeEnv toast={props.toast} /> },
  ], [props.st, props.draft, props.setDraft, props.toast])
  return (
    <HubTabs
      pageId="runtime"
      ariaLabel="安全与本地运行分区"
      tabs={tabs}
      jump={props.jump}
      defaultTab="security"
      sectionToTab={(sec) => sectionSubTabFor('runtime', sec)}
      onSubTabChange={props.onSubTabChange}
    />
  )
}

export function ExtensionsHub(props: TabPageProps) {
  const activeCount = (props.st.modules || []).filter((m) => Boolean(m.running)).length
  return (
    <div id="extensions" className="ab-grid">
      <Card
        title="扩展"
        desc="原 16 项内置能力已全部原生集成到对应页面；全新的安全用户扩展系统（~/Kith/extensions/）即将上线。"
      >
        <p className="ab-muted">
          语音、翻唱、生图、生视频、表情包、Bilibili、QQ 空间与群管等内置能力现已随主程序原生运行，直接在对应功能页开启各自的业务开关即可使用。
        </p>
        <div className="ab-note ab-mt-3">
          {activeCount > 0
            ? `当前已有 ${activeCount} 项原生内置能力在线运行。后续版本将在此提供面向 ~/Kith/extensions/ 的全新扩展工作台。`
            : '后续版本将在此提供面向 ~/Kith/extensions/ 的全新扩展工作台。'}
        </div>
      </Card>
    </div>
  )
}
