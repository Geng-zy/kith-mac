import React from 'react'
import type { JumpTarget, KithConfig, ModuleDescriptor, PanelState } from '../types'
import { addedPlatformItems, platformNavId } from './platforms'
import { primitives } from './primitives'

export interface NavPage {
  id: string
  label: string
  search?: string
  modules?: string[]
  group?: string
  ext?: string
  platformId?: string
}

export interface NavGroup {
  id: string
  label: string
  icon: string
  pages: NavPage[]
}

export const NAV_GROUPS: NavGroup[] = [
  { id: 'home', label: '概览', icon: 'home', pages: [
    { id: 'overview', label: '概览', search: '首页 状态 接收能力 转发 视频 用量 费用' },
  ] },
  { id: 'mind', label: '心智与人格', icon: 'mind', pages: [
    { id: 'mind', label: '状态与日记', search: '她现在 心情 情绪 精力 困 饿 投喂 睡觉 叫醒 身体 念头与行动 内心 日记 生活日志 生活线索 持续关心 欲望 动力 犯懒 主动找 权限 申请' },
    { id: 'memory', label: '记忆与知识', search: '记忆 梦 遗忘 隐私 私聊 保密 跨会话 分享 向量 精排 视觉记忆 短视频 关键帧 知识库 资料 笔记 Markdown scope 文件' },
    { id: 'people', label: '关系', search: '人物 亲近 信任 喜欢 亲密 激情 承诺 老梗 群 关系星图 惦记 跨平台' },
    { id: 'selfmind', label: '人格与自我', search: '人格卡 人设 头像 名字 小名 称呼 性格 特质 本来的样子 习惯 版本 退回 自我故事 价值观 爱好 影子模式' },
    { id: 'mindsettings', label: '心智参数', search: '参数 记性 遗忘 改写 情绪 后台预算 时区 年龄 生日 思考深度 周末 午睡 小憩 作息 主动关心 生活线索 每日上限 破冰 熟人 B站 自主' },
  ] },
  { id: 'platforms', label: '平台', icon: 'puzzle', pages: [
    { id: 'platforms', label: '平台总览', search: 'QQ Telegram 飞书 QQ 官方 Bot 钉钉 企业微信 微信 ClawBot Bridge 多平台 添加 适配器 状态 能力' },
  ] },
  { id: 'qq', label: '会话', icon: 'chat', pages: [
    { id: 'access', label: '权限与白名单', search: '白名单 管理员 群管 改资料 QQ 命令 好友申请 生图白名单 授权 通知' },
    { id: 'group', label: '回复规则', search: '群聊 私聊 插话 连发 合并 转发 唤醒词 撤回 正在输入 去人机味 自检 霸总 套话' },
    { id: 'model', label: '聊天模型', search: 'AI 大模型 视觉 看图 图片 思考强度 长会话压缩' },
  ] },
  { id: 'media', label: '创作与媒体', icon: 'sparkles', pages: [
    { id: 'audio', label: '语音与翻唱', modules: ['voice', 'song'], search: '语音合成 TTS 说话 音色 Edge Breeze 豆包 火山 Fish Audio 语音识别 听语音 转文字 ASR 翻唱 唱歌 RVC 点歌' },
    { id: 'visual', label: '视觉创作', modules: ['imagegen', 'video', 'stickers'], search: '生图 画图 图片 Codex 图库 自拍 生视频 MiniMax 海螺 HTTP ComfyUI 视频生成 视频理解 表情包 小黄脸 GIF 商城表情' },
    { id: 'bili', label: 'Bilibili', modules: ['bili'], search: 'B站 哔哩哔哩 扫码 登录 BV 弹幕 截图 相册 群分享' },
  ] },
  { id: 'system', label: '系统', icon: 'settings', pages: [
    { id: 'runtime', label: '安全与本地运行', search: '安全防护 SSRF 内网 联网搜索 读网页 SearXNG 远端管理 浏览器 侧边栏 本地小模型 一键安装 MLX Python 本地接口 脚本 FFmpeg SD SoVITS ComfyUI 运行环境 磁盘 占用 缓存 清理 卸载 uv venv' },
    { id: 'extensions', label: '扩展与模块', search: '已安装 模块管理 模块库 插件 社区 下载 安装 外部模块 自己写 模板 安全模式' },
    { id: 'backup', label: '备份与恢复', search: '换电脑 迁移 导入 导出 WebDAV Gitee 全新开养 重置心智 清空记忆' },
    { id: 'logs', label: '日志', search: '诊断 报错' },
    { id: 'about', label: '关于', search: '版本 更新 镜像 仓库 手册 许可 鸣谢 开源 检查新版本 升级 重启' },
  ] },
]

const LEGACY_TAB_MAP: Record<string, { id: string; subTab?: string; section?: string }> = {
  now: { id: 'mind', subTab: 'now' },
  inner: { id: 'mind', subTab: 'inner' },
  mood: { id: 'memory', subTab: 'memory' },
  knowledge: { id: 'memory', subTab: 'knowledge' },
  persona: { id: 'people' },
  character: { id: 'selfmind' },
  voice: { id: 'audio', subTab: 'tts' },
  asr: { id: 'audio', subTab: 'asr' },
  song: { id: 'audio', subTab: 'song' },
  imagegen: { id: 'visual', subTab: 'imagegen' },
  video: { id: 'visual', subTab: 'video' },
  stickers: { id: 'visual', subTab: 'stickers' },
  security: { id: 'runtime', subTab: 'security' },
  browser: { id: 'runtime', subTab: 'security', section: 'security-browser' },
  local: { id: 'runtime', subTab: 'local' },
  modules: { id: 'extensions', subTab: 'installed' },
  market: { id: 'extensions', subTab: 'market' },
  connect: { id: 'platform:qq', subTab: 'connect' },
  diary: { id: 'platform:qq', subTab: 'diary' },
}

export function normalizeTabRoute(id: string, target?: JumpTarget): { id: string; target?: JumpTarget } {
  const mapped = LEGACY_TAB_MAP[id]
  if (!mapped) return { id, target }
  const merged: JumpTarget = {
    ...(mapped.subTab ? { subTab: mapped.subTab } : {}),
    ...(mapped.section ? { section: mapped.section } : {}),
    ...target,
  }
  return { id: mapped.id, target: Object.keys(merged).length ? merged : undefined }
}

export const DEDUPED_MIND_SETTING_KEYS = new Set([
  'memory.ownerEverydayExcerpts',
  'memory.embedModel',
  'memory.rerankModel',
  'memory.rerank',
  'memory.followup',
])

export const TABS: NavPage[] = NAV_GROUPS.flatMap((group) => group.pages.map((page) => ({ ...page, group: group.id })))

export const FIND_SECTIONS: Record<string, Array<[string, string, string]>> = {
  platforms: [['platforms-status', '平台状态', 'QQ Telegram 飞书 适配器 能力 连接']],
  overview: [['overview-logs', '最近日志', '近期报错 运行状态']],
  connect: [['qq-workspace', '工作区与会话维护', '归档 重开 重置 搬家 目录 所有会话'], ['qq-endpoint', 'QQ 网关配置', 'WebSocket HTTP 令牌 OneBot 机器人号']],
  access: [
    ['qq-allowlist', '私聊与群白名单', '加好友 接待 谁可以聊天 群号 QQ 号'],
    ['qq-draw-allow', '生图白名单', '画图权限 会话生图 谁能请求画图'],
    ['qq-owner', '管理员与私聊权限', '管理员 QQ号 给她自由 完整 受限 纯聊天 称呼'],
    ['qq-notices', 'DSH 授权与通知', '审批 批准 提问 工作区'],
    ['qq-host-tools', '本机工具与发文件', '群里的本机工具 终端 文件 下载口 长任务 子智能体'],
    ['qq-profile', '改资料与名单', '头像 昵称 签名 好友申请 改白名单 外部模块权限'],
    ['qq-group-admin', '群管权限', '禁言 公告 踢人 群主 头衔'],
    ['qq-commands', 'QQ 命令', '斜杠 命令列表'],
  ],
  group: [
    ['qq-wake', '群聊回应与唤醒词', '群聊必回 群里必回 引用 艾特 @ 别名 叫法 接话'],
    ['qq-secretary', '群聊秘书闸', '便宜模型 判断 接话 主模型'],
    ['qq-merge', '连发合并', '多条消息 等待 攒消息'],
    ['qq-history', '跨群阅读与会话上下文', '跨群 看别的群 历史 接上聊天 扩展线索'],
    ['qq-reply-output', '回复正文与超时', '思考 内心 外泄 回复防漏 严格正文 每段都发 回合时限 撤回 撤回消息 识趣回应 正在输入'],
    ['qq-humanize', '发前去人机味自检', '去人机味 人机味 女频 装深沉 霸总 套话 自检 改写 DeepSeek Flash 思考等级'],
    ['qq-interject', '群聊插话与限制', '主动接话 插嘴 频率 冷却 群限制'],
    ['qq-brakes', '安全刹车', '限速 互聊 防刷屏'],
    ['qq-group-overrides', '按群单独设置', '单独一个群 主动插话'],
    ['qq-title-filter', '按头衔不理', '机器人互聊 过滤 专属头衔'],
  ],
  model: [['qq-chat-models', '按会话选模型', '默认 私聊模型 群模型 单独切换 思考强度'], ['qq-model-speed', '模型列表与测速', '延迟 测试 可用模型']],
  mind: [
    ['mind-feelings', '此刻的感受', '当前情绪 心情 感受 她现在'],
    ['mind-journal', '内心日记', '念头记录 深想记录 念头与行动'],
    ['mind-life-journal', '生活日志', 'B站 饮食 梦境 画画 翻唱 念头 生活日志'],
    ['mind-threads', '持续关心的近况', '生活线索 主动关心 进展 跟进'],
    ['mind-wants', '她想要的', '愿望 基本需要 帮她放下'],
    ['mind-actions', '能做的事', '待行动 动力 主动行为'],
    ['mind-outreach', '主动找你', '主动联系 搭话 勿扰 熟人 破冰'],
    ['mind-grants', '权限申请', '批准 收回 授权'],
  ],
  memory: [
    ['memory-entries', '她记得的事', '经历 搜索记忆 记忆列表'],
    ['memory-privacy', '私聊隐私', '跨会话 片段 保护 保密 共享'],
    ['memory-vectors', '向量检索与精排', 'embedding BGE-M3 rerank 精排 向量重算 相似 本地 离线'],
    ['memory-visual', '视觉记忆', '视觉记忆 看图 图片记忆 短视频 关键帧 空间配图 每日上限'],
    ['memory-chat-log', '聊天流水保留', '原话 保存几天 流水'],
    ['memory-dreams', '最近的梦', '做梦 睡眠 整理'],
    ['knowledge-files', '知识库文件', '资料 笔记 Markdown 知识 scope'],
  ],
  people: [['people-cross-platform', '跨平台身份关联', 'QQ Telegram 合并 绑定码 解绑 交接']],
  selfmind: [['self-persona', '人格卡与头像', '人设 头像 名字 小名 人格卡'], ['self-versions', '人格卡的版本', '回滚 还原 退回 人格历史'], ['self-traits', '性格（19 项）', '大五 气质 基线 影子模式'], ['self-versions-manage', '版本对比与清理', '删除 清理 对比 版本']],
  diary: [['diary-write', '现在写日记', '立即发布 私密日记 写一篇'], ['diary-history', '日记发布历史', '写过的日记 说说 记录'], ['diary-rich', '图文日记与预览', '预览 配图 日记图片'], ['diary-archive', '按日期归档浏览图', '归档 图片目录'], ['diary-social', '空间互动', '说说 点赞 评论 回复 好友空间']],
  audio: [
    ['voice-rvc', '语音条变声', 'RVC 说话音色 翻唱音色 语音克隆'],
    ['song-effects', '翻唱效果', '混音 伴唱 人声 特征检索'],
    ['song-netease', '网易云音乐', 'Cookie MUSIC_U 登录 版权'],
  ],
  visual: [
    ['image-fallbacks', '备用生图服务', '降级 后备'],
    ['image-appearance', '她的形象', '自拍 参考图 形象描述'],
    ['image-library', '她的画作', '图库 历史图片'],
    ['video-backend', '生视频后端', 'MiniMax 海螺 自定义 HTTP 本地脚本 确认 扩写 自检'],
    ['video-understand', '视频理解管线', '字幕 ASR VLM 抽帧 缓存'],
  ],
  bili: [['bili-account', 'Bilibili 扫码登录', '扫码 二维码 Cookie 暂停'], ['bili-settings', 'B站分享与解析', '群分享 队列 弹幕 字幕 视觉'], ['bili-gallery', 'B站截图相册', '封面 截图 分页']],
  runtime: [
    ['security-remote', '远端管理', '反代 可信代理 主机名 外部访问'],
    ['security-download', 'SSRF 防护', '内网 下载 安全策略'],
    ['security-web', '联网搜索与读网页', '联网搜索 读网页 web_search web_read SearXNG 热点 天气 查证'],
    ['security-browser', 'DSH 侧边浏览器', '浏览器 侧边栏 Ego 共享 独立窗口'],
    ['mind-local-model', '本地小模型', '一键安装 本地念头 MLX Python'],
    ['local-ffmpeg', 'FFmpeg 工具管理', 'Apple Silicon 托管 安装 下载 探测'],
    ['local-interface', '本地接口', '脚本 模板 GPT-SoVITS SD ComfyUI 本地服务'],
    ['runtime-base', '共享底座与空间总览', 'Python uv FFmpeg Rubber Band 磁盘 占用 模型 搬迁'],
    ['runtime-venvs', '托管运行环境', 'venv 虚拟环境 检查 修复 卸载 mind imagegen song voice'],
    ['runtime-caches', '缓存与临时文件', 'uv hf 下载 缓存 清理 释放空间'],
  ],
  extensions: [['modules-simulate', '模拟测试', '扩展模块 接线 工具调试'], ['modules-create', '新建一个模块', '自定义 模板 插件']],
  backup: [
    ['backup-cloud', '云备份', 'WebDAV Gitee 自动 定时'],
    ['backup-restore', '从备份恢复', '导入 换电脑 还原'],
    ['backup-mind-reset', '全新开养', '重置心智 清空记忆 重新开始 快照'],
  ],
}

export function sectionSubTabFor(pageId: string, section: string): string | undefined {
  if (pageId === 'mind') return section === 'mind-feelings' || section === 'mood-history' ? 'now' : 'inner'
  if (pageId === 'memory') return section.startsWith('knowledge-') ? 'knowledge' : 'memory'
  if (pageId === 'audio') return section.startsWith('song-') ? 'song' : section.startsWith('asr-') ? 'asr' : 'tts'
  if (pageId === 'visual') return section.startsWith('video-') ? 'video' : section.startsWith('stickers-') ? 'stickers' : 'imagegen'
  if (pageId === 'runtime') {
    if (section === 'mind-local-model') return 'localModel'
    if (section.startsWith('local-')) return 'local'
    if (section.startsWith('runtime-')) return 'env'
    return 'security'
  }
  if (pageId === 'extensions') return section.startsWith('market-') ? 'market' : 'installed'
  return undefined
}

export function availableSubTabsFor(
  pageId: string,
  st: Pick<PanelState, 'modules'> | null | undefined,
): string[] | null {
  if (pageId === 'mind') return ['now', 'inner']
  if (pageId === 'memory') return ['memory', 'knowledge']
  if (pageId === 'audio') {
    return [...(modOn(st, 'voice') ? ['tts', 'asr'] : []), ...(modOn(st, 'song') ? ['song'] : [])]
  }
  if (pageId === 'visual') {
    return [
      ...(modOn(st, 'imagegen') ? ['imagegen'] : []),
      ...(modOn(st, 'video') ? ['video'] : []),
      ...(modOn(st, 'stickers') ? ['stickers'] : []),
    ]
  }
  if (pageId === 'runtime') return ['security', 'localModel', 'local', 'env']
  if (pageId === 'extensions') return ['installed', 'market']
  return null
}

export function resolveHubSubTab(
  pageId: string,
  st: Pick<PanelState, 'modules'> | null | undefined,
  candidates: Array<string | undefined | null> = [],
): string | undefined {
  const avail = availableSubTabsFor(pageId, st)
  if (!avail) return undefined
  for (const cand of candidates) {
    if (cand && avail.includes(cand)) return cand
  }
  return avail[0] || ''
}

export function visibleSectionsFor(
  pageId: string,
  st: Pick<PanelState, 'modules'> | null | undefined,
  subTab?: string,
): Array<[string, string, string]> {
  return (FIND_SECTIONS[pageId] || []).filter(([section]) => {
    if (section === 'qq-group-admin') return modOn(st, 'group-admin')
    if (section.startsWith('diary-')) return modOn(st, section === 'diary-social' ? 'qzone-social' : 'diary')
    if (section.startsWith('voice-') && !modOn(st, 'voice')) return false
    if (section.startsWith('song-') && !modOn(st, 'song')) return false
    if (section.startsWith('image-') && !modOn(st, 'imagegen')) return false
    if (section.startsWith('video-') && !modOn(st, 'video')) return false
    if (subTab !== undefined) {
      const ownerSubTab = sectionSubTabFor(pageId, section)
      if (ownerSubTab !== undefined && ownerSubTab !== subTab) return false
    }
    return true
  })
}

export const ICONS: Record<string, string> = {
  home: 'M3 10.5 12 3l9 7.5M5.5 9v11.5h13V9M10 20.5v-6h4v6',
  mind: 'M12 12.5a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5zM4.5 20.5c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5',
  chat: 'M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.4A8 8 0 1 1 20.5 11.5zM9 11.5h6',
  sparkles: 'M12 2.5 14.4 9.6 21.5 12l-7.1 2.4L12 21.5l-2.4-7.1L2.5 12l7.1-2.4zM19 3v4m-2-2h4',
  settings: 'M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M15 5v4M9 10v4M17 15v4',
  puzzle: 'M4 4h6.5v2a1.5 1.5 0 0 0 3 0V4H20v6.5h-2a1.5 1.5 0 0 0 0 3h2V20h-6.5v-2a1.5 1.5 0 0 0-3 0v2H4v-6.5h2a1.5 1.5 0 0 0 0-3H4Z',
  find: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-5-5',
  next: 'M5 12h14m-6-6 6 6-6 6',
  chevron: 'm7 10 5 5 5-5',
  close: 'm6 6 12 12M18 6 6 18',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01',
  mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
  forward: 'M4 5h16v12H9l-5 3zM8 9h8M8 13h5',
  video: 'M4 5h16v14H4zM10 9l5 3-5 3z',
  lock: 'M5 10h14v10H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v2',
  memory: 'M5 4h11a3 3 0 0 1 3 3v13H6a2 2 0 0 1 0-4h13M5 18V6a2 2 0 0 1 2-2m2 5h6',
  pulse: 'M3 12h5l2.5-6 3 12 2.5-6H21',
  bolt: 'M13.5 2.5 5 14h6l-.5 7.5L19 10h-6z',
  moon: 'M20.4 15.3A8.8 8.8 0 0 1 8.7 3.6 9 9 0 1 0 20.4 15.3z',
  meal: 'M4 11h16a8 8 0 0 1-16 0zm4 8h8M9 8V4m6 4V3',
}

export const ICON_COMPONENTS: Record<string, string> = {
  mind: 'IconThinkOutlineRegular',
  sparkles: 'IconSparkleRegular',
  settings: 'IconSettingsOutlineRegular',
  puzzle: 'IconPluginPinwheelOutlineRegular',
  find: 'IconSearchOutlineRegular',
  next: 'IconChevronRightOutlineRegular',
  chevron: 'IconChevronDownOutlineRegular',
  close: 'IconCloseOutlineRegular',
  mic: 'IconMicrophoneOutlineRegular',
  video: 'IconPlayOutlineRegular',
  lock: 'IconShieldOutlineRegular',
  memory: 'IconDatabaseOutlineRegular',
  pulse: 'IconGaugeOutlineRegular',
  bolt: 'IconEnhanceOutlineRegular',
  moon: 'IconDarkOutlineRegular',
}

export const modOn = (st: Pick<PanelState, 'modules'> | null | undefined, id: string): boolean =>
  (st?.modules || []).some((m) => m.id === id && Boolean(m.running))
export const visibleTabs = (
  st: (Pick<PanelState, 'modules'> & { config?: Partial<KithConfig>; channels?: PanelState['channels']; onebot?: PanelState['onebot'] }) | null | undefined,
  cfg?: Partial<KithConfig> | null,
): NavPage[] => {
  const base = TABS.filter((tab) => !tab.modules || tab.modules.some((id) => modOn(st, id)))
  const added = addedPlatformItems(cfg ?? st?.config, st).map((p): NavPage => ({
    id: platformNavId(p.id),
    label: p.label,
    group: 'platforms',
    platformId: p.id,
    search: [p.label, p.badge, p.description, p.search].filter(Boolean).join(' '),
  }))
  return [...base, ...added]
}

export const navIcon = (name: string): React.ReactElement => {
  const p = primitives()
  const iconKey = ICON_COMPONENTS[name]
  const component = iconKey && p ? Reflect.get(p, iconKey) : undefined
  if (typeof component === 'function') {
    return React.createElement(component as React.ComponentType<{ className?: string }>, { className: 'ab-icon' })
  }
  return (
    <svg className="ab-icon" viewBox="0 0 24 24" aria-hidden={true}>
      <path d={ICONS[name] || name} />
    </svg>
  )
}

export const unsavedDot = (): React.ReactElement => <i className="ab-unsaved-dot" title="有未保存的设置" />
export const pageNavId = (group: { id: string }, rail?: boolean): string => (rail ? 'ab-rail-pages-' : 'ab-stage-pages-') + group.id
export const moduleSearchText = (m: Pick<ModuleDescriptor, 'description' | 'settings'>): string =>
  [m.description, ...(m.settings || []).flatMap((s) => [s.label, s.key, s.hint])].filter(Boolean).join(' ')
