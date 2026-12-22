import { useField } from './components/FormKit'
import { PageNav, SectionNav, WorkspaceNav } from './components/Navigation'
import {
  Btn,
  Card,
  ConfirmInline,
  Field,
  GlobalConfirmHost,
  ListArea,
  Meter,
  Range,
  Row,
  SaveBar,
  Select,
  Switch,
  Toaster,
} from './components/Primitives'
import { Empty, ErrorBlock, Skeleton } from './components/StateViews'
import { WhaleIcon } from './components/WhaleIcon'
import { inject } from './lib/api'
import { PANEL_CACHE } from './lib/cache'
import { AB_CONFIRM, useConfirm } from './lib/confirmBus'
import { FIND_SECTIONS, NAV_GROUPS, TABS, availableSubTabsFor, normalizeTabRoute, resolveHubSubTab, sectionSubTabFor, visibleSectionsFor, visibleTabs } from './lib/navData'
import { buildPageModel } from './lib/pageModel'
import { PLATFORM_CATALOG, addedPlatformItems, buildClearedPlatformSavePatch, isPlatformAdded } from './lib/platforms'
import { AB_TOAST } from './lib/toastBus'
import { About } from './pages/About'
import { DrawChatPermissions } from './pages/Access'
import { KithPage, TAB_CONTENT, apply } from './pages/KithPage'
import { Backup } from './pages/Backup'
import { AudioHub, ExtensionsHub, HubTabs, MemoryHub, MindHub, RuntimeHub, VisualHub } from './pages/HubPages'
import { Identity, MindSelf } from './pages/Identity'
import { PaintGallery } from './pages/ImageGen'
import { MindInner, MindLocalModel } from './pages/MindInner'
import { MindNow } from './pages/MindNow'
import { MindPeople, StarMap } from './pages/MindPeople'
import { MindInput, MindSettings } from './pages/MindSettings'
import { MindMemory, Mood } from './pages/Mood'
import { Overview } from './pages/Overview'
import { Platforms } from './pages/Platforms'
import { RuntimeEnv } from './pages/RuntimeEnv'
import { Extensions } from './pages/Extensions'
import { Security } from './pages/Security'
import { binarySourceLabel, formatDiskBytes, summarizePackages, totalCacheBytes, venvStatusMeta } from './lib/runtimeEnv'
import {
  EXTENSION_PERMISSIONS,
  extensionStatusMeta,
  formatActionResult,
  mergeExtensionSettings,
  permissionMeta,
  validateExtensionId,
  validateExtensionSettings,
} from './lib/extensions'

export { inject, apply, KithPage, WhaleIcon }

export const __panelTest = {
  visibleTabs,
  visibleSectionsFor,
  sectionSubTabFor,
  availableSubTabsFor,
  resolveHubSubTab,
  normalizeTabRoute,
  NAV_GROUPS,
  TABS,
  TAB_CONTENT,
  HubTabs,
  MindHub,
  MemoryHub,
  AudioHub,
  VisualHub,
  RuntimeHub,
  ExtensionsHub,
  Overview,
  WorkspaceNav,
  PageNav,
  MindSettings,
  MindMemory,
  Mood,
  MindPeople,
  MindSelf,
  Identity,
  MindNow,
  MindInner,
  MindLocalModel,
  DrawChatPermissions,
  Meter,
  MindInput,
  Row,
  Switch,
  Select,
  Card,
  Range,
  Btn,
  Empty,
  Skeleton,
  ErrorBlock,
  SaveBar,
  Field,
  SectionNav,
  Toaster,
  AB_TOAST,
  FIND_SECTIONS,
  ListArea,
  ConfirmInline,
  useConfirm,
  AB_CONFIRM,
  GlobalConfirmHost,
  StarMap,
  KithPage,
  PANEL_CACHE,
  About,
  Backup,
  RuntimeEnv,
  Extensions,
  Security,
  formatDiskBytes,
  summarizePackages,
  venvStatusMeta,
  binarySourceLabel,
  totalCacheBytes,
  EXTENSION_PERMISSIONS,
  extensionStatusMeta,
  formatActionResult,
  mergeExtensionSettings,
  permissionMeta,
  validateExtensionId,
  validateExtensionSettings,
  Platforms,
  PaintGallery,
  useField,
  buildPageModel,
  isPlatformAdded,
  addedPlatformItems,
  buildClearedPlatformSavePatch,
  PLATFORM_CATALOG,
}
