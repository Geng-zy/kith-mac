import type {
  ExtensionPermission,
  ExtensionSettingField,
  ExtensionStatus,
} from '../types'

export const EXTENSION_ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/
const FORBIDDEN_EXTENSION_IDS = new Set(['__proto__', 'constructor', 'prototype'])

export type ExtensionBadgeTone = 'ok' | 'dim' | 'warn' | 'err' | 'accent'

export interface ExtensionStatusMeta {
  label: string
  tone: ExtensionBadgeTone
}

export interface ExtensionPermissionMeta {
  id: ExtensionPermission
  label: string
  desc: string
}

export const EXTENSION_PERMISSIONS: readonly ExtensionPermissionMeta[] = [
  { id: 'tools', label: 'AI 工具', desc: '注册带 ext_<id>_ 前缀的聊天或全局工具（不可覆盖内置工具）' },
  { id: 'commands', label: '斜杠命令', desc: '注册管理员 /命令（与内置命令冲突时自动拦截）' },
  { id: 'hooks', label: '对话钩子', desc: '监听事件、认领消息或改写回复气泡（5s 超时自动放行）' },
  { id: 'timers', label: '定时任务', desc: '按不低于 5 秒的间隔执行周期任务（停用时自动清理）' },
  { id: 'media', label: '消息发送', desc: '复用宿主安全通路发送文字、图片、语音与文件' },
  { id: 'llm', label: '模型与规则', desc: '注入上下文、规则或调用宿主已配置的模型' },
  { id: 'mind', label: '心智只读/体验', desc: '受控访问心智冻结接口（仅 experience/offer/recall/recent/now）' },
  { id: 'routes', label: '子路由', desc: '在 /kith/api/ext/<id>/ 下挂载受面板 CSRF 保护的自定义接口' },
  { id: 'ui', label: '沙箱页面', desc: '在隔离 iframe（禁同源）内展示扩展自定义 HTML 页面' },
]

const PERM_MAP = new Map<string, ExtensionPermissionMeta>(
  EXTENSION_PERMISSIONS.map((p) => [p.id, p]),
)

export function permissionMeta(perm: string): ExtensionPermissionMeta {
  return PERM_MAP.get(perm) ?? { id: perm as ExtensionPermission, label: perm, desc: '扩展声明权限' }
}

export function extensionStatusMeta(status: ExtensionStatus): ExtensionStatusMeta {
  switch (status) {
    case 'enabled': return { label: '已启用', tone: 'ok' }
    case 'disabled': return { label: '已停用', tone: 'dim' }
    case 'untrusted': return { label: '待信任', tone: 'warn' }
    case 'changed': return { label: '代码已变更需重验', tone: 'warn' }
    case 'safe-mode': return { label: '安全模式已暂停', tone: 'dim' }
    case 'error': return { label: '运行报错', tone: 'err' }
  }
}

export function validateExtensionId(raw: string): string {
  const id = raw.trim()
  if (!id) return '请输入扩展 ID（例如 weather-card）'
  if (FORBIDDEN_EXTENSION_IDS.has(id)) return '扩展 ID 不能使用保留关键字'
  if (!EXTENSION_ID_RE.test(id)) return '仅支持 2–40 位小写字母、数字与连字符，且须以字母或数字开头'
  return ''
}

export function mergeExtensionSettings(
  fields: readonly ExtensionSettingField[],
  saved: Record<string, unknown> | null | undefined,
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {}
  for (const field of fields) {
    const raw = saved && Object.hasOwn(saved, field.key) ? saved[field.key] : field.default
    if (field.type === 'boolean') out[field.key] = Boolean(raw)
    else if (field.type === 'number') out[field.key] = typeof raw === 'number' && Number.isFinite(raw) ? raw : Number(field.default ?? 0)
    else out[field.key] = raw == null ? '' : String(raw)
  }
  return out
}

export function validateExtensionSettings(
  fields: readonly ExtensionSettingField[],
  draft: Record<string, unknown>,
): { ok: true; values: Record<string, string | number | boolean> } | { ok: false; error: string } {
  const values: Record<string, string | number | boolean> = {}
  for (const field of fields) {
    const raw = Object.hasOwn(draft, field.key) ? draft[field.key] : field.default
    if (field.type === 'boolean') {
      values[field.key] = Boolean(raw)
    } else if (field.type === 'number') {
      if (raw === '' || raw === null || raw === undefined || (typeof raw === 'string' && !raw.trim())) {
        return { ok: false, error: `「${field.label}」不能为空，请填写数字` }
      }
      const n = Number(raw)
      if (!Number.isFinite(n)) return { ok: false, error: `「${field.label}」必须是有效数字` }
      values[field.key] = n
    } else if (field.type === 'select') {
      const s = String(raw ?? '')
      const allowed = (field.options || []).map((o) => o.value)
      if (allowed.length > 0 && !allowed.includes(s)) {
        return { ok: false, error: `「${field.label}」不在可选值范围内` }
      }
      values[field.key] = s
    } else {
      values[field.key] = String(raw ?? '').slice(0, 4000)
    }
  }
  return { ok: true, values }
}

export function formatActionResult(result: unknown): string {
  if (result == null) return '执行完成'
  if (typeof result === 'string') return result
  if (typeof result === 'object' && 'message' in result) {
    const msg = (result as { message?: unknown }).message
    if (typeof msg === 'string' && msg.trim()) return msg.trim()
  }
  try {
    const s = JSON.stringify(result)
    return s.length > 140 ? s.slice(0, 140) + '…' : s
  } catch {
    return '执行完成'
  }
}

export const EXTENSION_GUIDE_MANIFEST = `{
  "id": "hello-kith",
  "name": "打招呼示例",
  "version": "0.1.0",
  "description": "给大肥鱼加一个回显工具与面板测试动作",
  "entry": "index.mjs",
  "permissions": ["tools", "commands"],
  "settings": [
    { "key": "greeting", "label": "招呼语", "type": "string", "default": "你好呀" }
  ],
  "actions": [
    { "id": "ping", "label": "测试运行" }
  ]
}`

export const EXTENSION_GUIDE_INDEX = `export function setup(ctx) {
  ctx.tool({
    name: 'echo', // 实际注册为 ext_hello-kith_echo
    description: '返回带招呼语的文本',
    properties: { text: { type: 'string', description: '文本' } },
    required: ['text'],
    execute: async ({ text }) => ({
      ok: true,
      message: \`\${ctx.config().greeting || '你好'}：\${String(text || '')}\`,
    }),
  })
  ctx.action('ping', () => ({ ok: true, message: '扩展运行正常' }))
}`
