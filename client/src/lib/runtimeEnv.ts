import type { RuntimeCacheItem, RuntimeVenvItem } from '../types'

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const

/** 将磁盘字节数格式化为人类可读文本（0 B / 512 B / 12.4 KB / 34.2 MB / 5.62 GB）。 */
export function formatDiskBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0
  if (safe < 1024) return `${Math.round(safe)} B`
  let val = safe
  let idx = 0
  while (val >= 1024 && idx < BYTE_UNITS.length - 1) {
    val /= 1024
    idx++
  }
  const decimals = idx <= 1 ? (val >= 100 ? 0 : 1) : val >= 100 ? 0 : val >= 10 ? 1 : 2
  return `${val.toFixed(decimals)} ${BYTE_UNITS[idx]}`
}

/** 将锁定包列表压缩为高信号摘要行（超出 maxShown 时附带剩余计数）。 */
export function summarizePackages(packages: readonly string[], maxShown = 4): string {
  if (!packages.length) return '独立环境（按项目需求清单托管）'
  const head = packages.slice(0, maxShown).join(' · ')
  const rest = packages.length - maxShown
  return rest > 0 ? `${head} 等共 ${packages.length} 项` : head
}

/** 受管 venv 状态徽章映射（同时提供文字与语义色调，不单独依赖颜色表达状态）。 */
export function venvStatusMeta(v: Pick<RuntimeVenvItem, 'exists' | 'healthy' | 'busy'>): {
  label: string
  tone: 'ok' | 'err' | 'dim' | 'warn'
} {
  if (v.busy) return { label: '运行中', tone: 'warn' }
  if (!v.exists) return { label: '未安装', tone: 'dim' }
  if (v.healthy) return { label: '已就绪', tone: 'ok' }
  return { label: '异常', tone: 'err' }
}

const BINARY_SOURCE_LABELS: Record<string, string> = {
  managed: 'Kith 托管',
  config: '配置路径',
  path: '系统 PATH',
  homebrew: 'Homebrew',
  'usr-local': '/usr/local',
  missing: '未检测到',
}

export function binarySourceLabel(source: string): string {
  return BINARY_SOURCE_LABELS[source] || source || '未知来源'
}

export function totalCacheBytes(caches: readonly RuntimeCacheItem[]): number {
  return caches.reduce((sum, item) => sum + (item.exists && item.bytes > 0 ? item.bytes : 0), 0)
}
