import type React from 'react'
import type { TabPageProps } from '../types'
import { About } from '../pages/About'
import { Access } from '../pages/Access'
import { Asr } from '../pages/Asr'
import { Backup } from '../pages/Backup'
import { Bili } from '../pages/Bili'
import { Diary } from '../pages/Diary'
import { Group } from '../pages/Group'
import { AudioHub, ExtensionsHub, MemoryHub, MindHub, RuntimeHub, VisualHub } from '../pages/HubPages'
import { Identity } from '../pages/Identity'
import { ImageGen } from '../pages/ImageGen'
import { Knowledge } from '../pages/Knowledge'
import { LocalApi } from '../pages/LocalApi'
import { Logs } from '../pages/Logs'
import { MindInner } from '../pages/MindInner'
import { MindNow } from '../pages/MindNow'
import { MindPeople } from '../pages/MindPeople'
import { MindSettings } from '../pages/MindSettings'
import { Model } from '../pages/Model'
import { Mood } from '../pages/Mood'
import { Overview } from '../pages/Overview'
import { Connect, PlatformDetail, Platforms, QqPlatform } from '../pages/Platforms'
import { Security } from '../pages/Security'
import { Song } from '../pages/Song'
import { Stickers } from '../pages/Stickers'
import { Video } from '../pages/Video'
import { Voice } from '../pages/Voice'
import { PLATFORM_CATALOG, platformNavId } from './platforms'

const platformTabs = Object.fromEntries(
  PLATFORM_CATALOG.map((p) => [
    platformNavId(p.id),
    (p.id === 'qq' ? QqPlatform : PlatformDetail) as React.ComponentType<TabPageProps>,
  ]),
)

export const TAB_CONTENT: Record<string, React.ComponentType<TabPageProps>> = {
  overview: Overview,
  mind: MindHub,
  memory: MemoryHub,
  people: MindPeople,
  selfmind: Identity,
  mindsettings: MindSettings,
  platforms: Platforms,
  'platform:qq': QqPlatform,
  ...platformTabs,
  access: Access,
  group: Group,
  model: Model,
  audio: AudioHub,
  visual: VisualHub,
  bili: Bili,
  runtime: RuntimeHub,
  extensions: ExtensionsHub,
  backup: Backup,
  logs: Logs,
  about: About,
  // 兼容旧页面组件直查（路由层已通过 normalizeTabRoute 精准重定向至上方规范页）
  now: MindNow,
  mood: Mood,
  knowledge: Knowledge,
  persona: MindPeople,
  inner: MindInner,
  connect: Connect,
  asr: Asr,
  diary: Diary,
  voice: Voice,
  stickers: Stickers,
  imagegen: ImageGen,
  song: Song,
  video: Video,
  security: Security,
  local: LocalApi,
}

const platformKeys = Object.fromEntries(
  PLATFORM_CATALOG.map((p) => [
    platformNavId(p.id),
    p.id === 'qq'
      ? ['platforms.qq', 'snowluma', 'botQQ', 'workspaceDir', 'diary', 'qzoneSocial']
      : [`platforms.${p.id}`],
  ]),
)

export const TAB_KEYS: Record<string, string[]> = {
  connect: ['platforms', 'snowluma', 'botQQ', 'workspaceDir'],
  platforms: ['platforms'],
  ...platformKeys,
  access: [
    'platforms.qq.ownerQQ', 'platforms.qq.allow', 'platforms.qq.drawAllow',
    'ownerQQ', 'ownerLevel', 'freedom',
    'notice', 'approvalViaQQ', 'qqApi', 'longTasks', 'profilePerms', 'allow',
    'drawAllow', 'subagentBackground', 'files', 'group.ownerTools', 'group.ownerToolsGroups',
  ],
  group: [
    'group.wakeWords', 'group.mustMaxPerHour', 'group.ignoreAtOthers', 'group.crossRead',
    'group.engagedMax', 'group.burstMax', 'group.burstWindowSec', 'group.cooldownSec',
    'group.minRecentMessages', 'group.activeWindowSec', 'group.overrides', 'merge',
    'memberFilter', 'titleFilter', 'chat',
  ],
  model: ['model', 'chatModels'],
  memory: ['mind', 'memory'],
  audio: ['voice', 'song'],
  visual: ['imageGen', 'video', 'stickers'],
  bili: ['bili'],
  runtime: ['security', 'browser', 'local'],
  extensions: [],
  // 兼容旧页键映射
  voice: ['voice'],
  asr: ['voice.asr', 'voice.asrApi'],
  stickers: ['stickers'],
  imagegen: ['imageGen'],
  diary: ['diary', 'qzoneSocial'],
  mood: ['mind', 'memory'],
  song: ['song'],
  local: ['local'],
  video: ['video'],
  security: ['security', 'browser'],
}
