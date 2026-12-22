import type React from 'react'
import type { KithConfig, TabPageProps } from '../types'
import { getPath } from './format'
import { NAV_GROUPS, normalizeTabRoute, type NavPage } from './navData'
import { resolvePlatformMeta } from './platforms'
import { TAB_CONTENT, TAB_KEYS } from './tabContent'

export type TabComponent = React.ComponentType<TabPageProps>

export interface BuildPageModelInput {
  tabs: NavPage[]
  tab: string
  draft: KithConfig
  cfg: KithConfig
  dirty: boolean
  tabContent?: Record<string, TabComponent>
  tabKeys?: Record<string, string[]>
}

// 面板的「页面模型」：哪些页可见、当前页与它的正文组件及脏状态判定。
// 纯派生模块，由 test/client-page-model.test.js 直接断言。
export function buildPageModel({
  tabs,
  tab,
  draft,
  cfg,
  dirty,
  tabContent = TAB_CONTENT,
  tabKeys = TAB_KEYS,
}: BuildPageModelInput) {
  const groups = NAV_GROUPS.map((g) => ({ ...g, pages: tabs.filter((t) => t.group === g.id) }))
  const firstTab = tabs[0]!
  const resolvedTab = normalizeTabRoute(tab).id
  const standalonePage = (): NavPage | null => {
    if (resolvedTab === 'about') return { id: 'about', label: '关于', group: 'system', search: '版本 许可 鸣谢 开源 更新' }
    if (!resolvedTab.startsWith('platform:')) return null
    const pid = resolvedTab.slice('platform:'.length)
    if (!pid) return null
    const meta = resolvePlatformMeta(pid)
    return { id: resolvedTab, label: meta.label, group: 'platforms', platformId: pid, search: meta.search }
  }
  const current = tabs.find((t) => t.id === resolvedTab) || standalonePage() || firstTab
  const group = groups.find((g) => g.id === current.group) || groups[0]!
  const body = current.platformId
    ? (tabContent[current.id] || tabContent[current.platformId === 'qq' ? 'connect' : 'platforms'])
    : tabContent[current.id]
  const tabDirty = (id: string) => {
    if (!dirty) return false
    const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b)
    return (tabKeys[id] || []).some((k) => differs(getPath(draft, k), getPath(cfg, k)))
  }
  return { groups, current, group, body, tabDirty }
}
