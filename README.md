<div align="center">

<img src="assets/platform-banner.svg" alt="Kith for macOS: 8-Platform AI Companion, Memory, Voice & Creation" width="100%">

# Kith for macOS

**面向 Apple Silicon macOS 与 DeepSeek Harness（`desktop` / `web` / `headless`）的全功能多平台 AI 伙伴插件。**

8 大通讯平台按需接入 · 跨平台统一心智（SQLite v5 + 视觉记忆）· 发前去人机味三层漏斗 · 16 项内置能力原生集成 · 权限化用户扩展引擎 · 16GB MFLUX 多模型生图 · Node 24 零运行时依赖

[![Release](https://img.shields.io/github/v/release/Geng-zy/kith-mac?style=flat-square&label=release)](https://github.com/Geng-zy/kith-mac/releases/latest)
[![Tests](https://img.shields.io/badge/tests-2084%20passing-0f766e?style=flat-square)](#开发与测试)
[![Node](https://img.shields.io/badge/node-%E2%89%A524-339933?style=flat-square&logo=node.js&logoColor=white)](package.json)
[![Dependencies](https://img.shields.io/badge/runtime%20deps-0-0f766e?style=flat-square)](package.json)
[![Lint](https://img.shields.io/badge/oxlint-0%20warnings-0f766e?style=flat-square)](#开发与测试)
[![Architecture](https://img.shields.io/badge/arch-0%20violations%20%7C%20DAG-0f766e?style=flat-square)](#开发与测试)
[![License](https://img.shields.io/badge/license-MIT-1e293b?style=flat-square)](LICENSE)

[下载最新版](https://github.com/Geng-zy/kith-mac/releases/latest) · [安装与升级](#安装与升级) · [核心能力](#核心能力) · [面板导览](#面板导览) · [使用手册](docs/USER-MANUAL.md) · [English](README_EN.md)

</div>

<img src="assets/platform-architecture.svg" alt="Kith 平台架构：DSH 宿主、8 平台适配器、L2 能力矩阵与心智/创作层" width="100%">

## 这是什么

**Kith** 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（简称 DSH）在 Apple Silicon macOS 上的深度增强分支，完整兼容 `desktop`、`web` 与 `headless` 三种运行形态。它将聊天平台接入、发前去人机味自然口语漏斗、长期记忆与人格演化、主动搭话与提醒、语音合成/识别、表情与生图、RVC 翻唱、视频理解/生成、Bilibili 能力与权限化用户扩展系统整合于同一个 **Porcelain / Obsidian + Deep Sea Teal** 现代桌面工作台之中，并让所有接入平台共享同一套心智核心。

```text
DeepSeek Harness (desktop / web / headless)
   └── Kith Host (host.js + host/*, React TSX -> client/client.js)
          ├── ChannelManager & L2 Capability Matrix (features / can / require)
          │     ├── QQ (OneBot v11 WS/HTTP + QQ 空间)
          │     ├── Telegram (Bot API 长轮询)
          │     ├── 飞书 / Lark (PBBP2 WS / 加密 Webhook)
          │     ├── QQ 官方 Bot (Gateway WS / Ed25519 Webhook)
          │     ├── 钉钉 (Stream / sessionWebhook / 加签回调)
          │     ├── 企业微信 (AES-256-CBC Webhook / 可选 WS 中继)
          │     ├── 微信 ClawBot (iLink QR 扫码 · 0o600 凭据隔离)
          │     └── 通用 Bridge (出站 WS / HMAC Webhook)
          └── Shared Mind, Native Features & Permissioned Extensions
                ├── 心智核心 (SQLite Schema v5 · FTS5 · SAVEPOINT · 生活日志/线索/共梗 · 跨平台身份绑定)
                ├── 16 项原生内置能力 (9 项通用能力 + 7 项 QQ 特性，零动态扫描/零轮询) + 发前去人机味三层漏斗
                ├── 用户扩展引擎 (~/Kith/extensions/<id>/ · 9 项权限门控 · SHA-256 TOFU 信任 · 安全模式)
                └── 24/7 加固底座 (原子/durable 落盘 · 日志磁盘上限 · SSRF/CSRF · Webhook 防重放)
```

---

## 核心能力

### 1. 8 大聊天平台按需接入与 L2 能力矩阵
工作台采用 **按需「+ 添加平台」与动态侧边栏导航**：未启用的平台隐藏在选择弹窗中，已添加的平台才会出现在左侧「平台」菜单，支持统一配置与移除时彻底清零密钥与扫码登录态。

| 平台 | 接入方式 | 典型能力与特性 | 配置入口 |
| --- | --- | --- | --- |
| **QQ** | OneBot v11 正向 WS / HTTP（SnowLuma、NapCat、LLOneBot） | 私聊/群聊、旧引用补查、全场景合并转发、撤回识趣感知、正在输入防抢话、短视频抽帧、语音/文件、贴表情、JSON/XML 卡片、群管、**QQ 空间日记与图文互动** | `平台 → QQ`（合并连接与空间分栏） |
| **Telegram** | Bot API 长轮询（免公网端口） | 私聊/群组/话题线程（Threads）、Markdown、引用回复、multipart 图片上传、`uncertain` 防重发 | `平台 → Telegram` |
| **飞书 / Lark** | PBBP2 二进制长连接 / 加密 Webhook | 私聊/群聊、`@` 判定、引用、Markdown、图片与文件收发、飞书/Lark 域名切换 | `平台 → 飞书 / Lark` |
| **QQ 官方 Bot** | Gateway WebSocket / Ed25519 Webhook | C2C 单聊与群 `@` 交互、递增 `msg_seq`、沙箱模式、Markdown、图文文件、严格 `op=13` 验签 | `平台 → QQ 官方 Bot` |
| **钉钉** | Stream Mode 长连接 / 加签 Webhook | `sessionWebhook` 优先回复、OpenAPI 降级、Markdown 排版、私聊/群 `@` | `平台 → 钉钉` |
| **企业微信** | AES-256-CBC Webhook（含 `echostr` 校验）/ 可选 WS 中继 | 线性防 ReDoS XML 解析、Markdown、图片与文件收发 | `平台 → 企业微信` |
| **微信 ClawBot** | iLink 扫码登录（统一 `core.qr` + `0o600` 凭据隔离） | 长轮询收发、引用回复、图文文件、SILK/FFmpeg 语音转码优雅降级、失效自动暂停 | `平台 → 微信 ClawBot` |
| **通用 Bridge** | 出站 WebSocket / `HMAC-SHA256` Webhook | 标准 JSON 双向桥接协议、禁重定向出站 POST，方便接入自建或第三方网关 | `平台 → 通用 Bridge` |

- 渠道层在原有 15 项基础 `caps` 上扩展 **L2 能力矩阵**（`features` / `can` / `require`），将 9 项通用能力与 7 项 QQ 特性共 **16 项内置能力全部原生静态集成**（零动态 `fork` / 零 5 秒磁盘轮询），统一 `draw_image`、`song_cover`、`generate_video`、`group_admin` 等跨平台标准工具名，能力不足的平台自动优雅降级。
- **发前「去人机味」三层省 Token 漏斗（`chat.humanize`）**：覆盖文本与语音气泡，第 1 层 0ms 规则清洗客服尾壳、网文括号/星号舞台动作与列表编号（洗空自动补写绝不吞消息）；第 2 层 0ms 打分器覆盖 DeepSeek 装深沉/霸总旁白、「不是…而是…」、网文语擦、AI 客服汇报 4 大特征族，联动自定义套话屏蔽词与近 6 轮防复读（自然短闲聊 0ms / 0 token 直通）；第 3 层单次精瘦「判定 + 自然口语补写」默认优先匹配当前聊天 provider 的 DeepSeek Flash + `low` 思考等级，超时/异常严格 fail-open 原样放行，改写后人话同步落入历史与心智记忆。

### 2. 心智长期记忆（SQLite Schema v5）、自主生活与跨平台身份绑定
- **SQLite Schema v5 + 视觉记忆与事务加固**：开启 `foreign_keys = ON`、`cache_size = -16000`、`temp_store = MEMORY`；新增 `life_threads`、`shared_lore`、`inner_journal` 与 `visual_memories`（支持聊天非表情包图、QQ 短视频关键帧与空间好友动态配图，默认每日 30 条上限且严格按会话隔离召回），配合部分表达式索引、嵌套 `SAVEPOINT`、向量缓存 LIFO 回滚恢复与快照/停机自动 `WAL TRUNCATE`；支持在「系统 → 备份与恢复」一键「全新开养」（先自动建兜底快照，仅清记忆与关系、完整保留人格卡与设置）。
- **现实世界时间与只读联网感知**：零依赖 Meeus 太阳视黄经算法（1900–2100 年 24 节气）+ Node 24 内置 ICU 中文农历自动识别传统节日（精准区分廿九/三十除夕）与常见公历节日，自然融入 `【此刻】` 上下文；内置独立可控的只读 `web_search` 与 `web_read`（支持自定义 SearXNG 或免 Key 搜索，强制 SSRF 护栏、MIME/512 KiB 体积限制、随机 nonce 防提示词注入围栏与每分钟频控）。
- **混合检索与联想召回**：3 字符以上自动路由至 `episodes_fts`（FTS5 全文索引）并与单语句 `json_each` 批量取回配合；支持联想召回与细节保留、远程兼容向量/精排或随包离线中文向量模型；内置 180 天 `perception` 可配留存裁剪。
- **拟人节律、情绪、性格与三层公私分寸**：周末作息漂移、午间小憩、活跃聊天延迟入睡与分时段饮食；12 种情绪与复合情绪随半衰期软化；19 维性格演化（含影子模式与版本回退）、关系星图与三层隐私隔离（公开 / 圈内共享 / 私密专属）。
- **屏幕外自主生活与主动关心**：空闲时由本地 MLX 小模型（或启发式兜底，零远程费用）自主逛 B 站、自主画画/翻唱并记入「生活日志」，支持面板一键管理「持续关心的近况」；内置 `set_reminder` / `close_reminder`、主动找人具象由头与退避节流、以及可选的熟人/群聊轻破冰（`motivation.proactiveSocial`，默认关，严格零私密泄露）。
- **跨平台身份绑定**：支持「心智 → 关系」10 分钟高熵绑定码（单次消费、防爆破锁定、防接管）或人工关联/事务级解绑，将 QQ 与其他平台同一联系人的记忆与关系合并延续，并保持私聊隐私隔离。

### 3. Bilibili、视频理解/生成与权限化用户扩展引擎
- **Bilibili 原生能力（`bili`）**：统一 `core.qr` 扫码登录（`0o600` 本地存储，遇到 `-101/-111/-352/-412` 自动暂停保护）、WBI 签名与官方域名白名单 SSRF 防护（含 `b23.tv` 短链展开）、`bili_inspect_video` / `bili_search` / `bili_share` / `bili_dynamic` 工具、字幕/热门弹幕/热评提取、群聊单队列冷却防刷屏及分页截图相册。
- **视频理解与生视频（`video-understand` / `video`）**：三级递进视频理解（平台原生字幕直读 → 音轨 ASR 转写 → 托管 FFmpeg 抽帧 VLM 分析，带内容哈希缓存）；生视频支持 MiniMax Hailuo 与通用自定义异步 HTTP，远程计费调用默认经发起人聊天确认或面板放行，支持提示词扩写与生成后 4 帧 VLM 自检。
- **全新权限化用户扩展引擎（`~/Kith/extensions/<id>/`）**：将 `manifest.json` + `index.mjs` 放入 `~/Kith/extensions/<id>/` 即可按需扩展工具、命令、消息钩子、定时器、媒体发送、LLM 提示、受控心智接口、`/kith/api/ext/<id>/*` 子路由与自定义页面。严格实行 **9 项声明式权限硬门控**、工具强制 `ext_<id>_` 前缀（绝不覆盖内置能力）、**SHA-256 TOFU 信任校验**（代码改动自动暂停待重验）、全局安全模式、单扩展超时/异常 fail-open 隔离与无 `allow-same-origin` 的 `sandbox="allow-scripts"` 隔离页面视图；在面板「**系统 → 扩展**」一站式新建脚手架、导入、审核权限、信任启停、配置参数与行内二次确认卸载。

### 4. 多引擎语音、生图、表情库与 RVC 翻唱
- **语音合成与识别**：内置 **火山引擎 / 豆包 v3**（Seed-TTS 1.0/2.0 自动匹配与预置音色列表）、**Fish Audio**（多 Key 池轮询冷却与余额查询）、**Breeze**、**Edge-TTS**（自动探测复用已有 `Applio/.venv` 或独立轻量 `~/Kith/pyenv`，与翻唱解耦）、macOS 系统 `say` 与自定义 HTTP TTS；ASR 支持平台自带转文字与云端 ASR，支持语音条变声（TTS + RVC）。
- **生图与本地推理**：支持 `openai`、`seedream`、`xai`、`gemini`、`sensenova`、`comfyui`（Direct Workflow）、`custom`、`codex` 与 Apple Silicon `local`（MFLUX 多模型预设：`Z-Image-Turbo` 16GB 推荐 / `FLUX.2-klein` 轻快 / `Qwen Image 2.1` 支持改画，支持 `auto` / `hf-mirror` / 魔搭 `modelscope` / Hugging Face 多源下载、`truststore` 防 SSL 断连、自定义仓库或本机目录与 `.safetensors` 画风 LoRA），配合「她的形象」多图参考与画作库。
- **本地小模型（MLX）与统一运行环境治理**：支持一键在 `~/Kith/mind` 部署 `Qwen3.5-9B-mlx4` 用于空闲念头推理；共享底座 `uv 0.13.7` 与托管 `Python 3.13.18` 统一收口于 `~/Kith/runtime/`（老用户升级后首次启动自动零软链搬迁并原地修正全部 venv），跨 5 套受管 venv 强对齐公共包以利用 macOS APFS 零拷贝共享，统一下载缓存至 `~/Kith/cache/{uv,hf}`、优先复用托管/系统 FFmpeg（`~/Kith/bin/ffmpeg`）；可在面板「**系统 → 安全与本地运行 → 运行环境**」一站式查看底座/环境/模型/缓存磁盘占用、触发一键修复、安全清理白名单缓存或行内二次确认卸载单个虚拟环境（绝不误删模型权重与心智数据）。
- **翻唱（`song`）**：网易云搜歌下载（Node 24 原生分块断点下载 + 镜像兜底）→ `audio-separator`（默认 Leap Xe Roformer）人声伴奏分离 → `Applio` RVC 变声与混音 → 语音条发送；面板支持六组件自检、音色导入与取消进行中任务。
- **表情库与知识库**：MD5 + dHash 去重与 WebP 可选转换、按平台 `caps` 自动降级；Markdown / TXT 知识库支持 `(mtimeMs, size)` 内存索引缓存、符号链接防护与会话级 `scope` 隔离。

### 5. 24/7 运行稳定性与安全加固
- **持久化防崩**：配置与核心状态（会话映射、用量、任务队列、知识库、画作、表情库索引）统一原子写入与关键路径 `fsync` 落盘；停机自动 `flushUsage()`；聊天流水采用逐行容错 JSONL 解析（单行损坏仅跳过并警告）。
- **日志与磁盘保护**：按日日志单文件大小上限（自动轮转）与日志目录总空间上限（默认 100 MB），清理时逐文件隔离容错；画作与感知历史支持可选上限裁剪。
- **管理面与网络边界**：面板管理接口默认仅监听回环或受可信反向代理 + `Host` + CSRF 护栏保护；Webhook 按平台启用防重放时间窗与签名/加解密验证；全仓严格执行 SSRF 校验、`0o600` 凭据权限与日志/配置/错误脱敏。

---

## 安装与升级

### 前置条件
- **系统**：macOS（推荐 Apple Silicon `darwin/arm64`），Node.js `>= 24.0.0`
- **宿主**：[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（兼容 `desktop`、`web`、`headless` 三种 profile；目标验证基线 DSH Desktop `0.2.2-rc.3`）
- **平台网关（按需）**：若需连接 QQ，需准备 OneBot v11 网关（如 [SnowLuma](https://github.com/SnowLuma/SnowLuma.Docker.Framework)、NapCat、LLOneBot）与独立机器人小号；若使用 Telegram / 飞书 / 钉钉 / 企业微信 / QQ 官方 Bot / 微信 ClawBot / Bridge，则在「平台 → + 添加平台」按向导配置即可。

### 方式一：在线直装最新版（免版本号，推荐）
> 安装桌面端前请先 `⌘ + Q` 完全退出 DeepSeek Harness；Web 版请将 `--profile desktop` 替换为 `--profile web`。若未安装全局 `dsh` 软链，请将 `dsh` 替换为完整路径：`"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`。

```bash
dsh plugin --profile desktop add https://github.com/Geng-zy/kith-mac/releases/latest/download/dsh-kith-latest.tgz
```
> 升级提示：若此前已通过该命令安装过，再次用 `dsh-kith-latest.tgz` 命令行升级时请加上 `--force`（避免命中 `pnpm` URL 缓存），或直接在 Kith 面板「系统 → 关于」点击一键更新。

### 方式二：下载 GitHub Release 离线 `.tgz` 安装
1. 在 [Releases](https://github.com/Geng-zy/kith-mac/releases/latest) 下载 `dsh-kith-4.0.0.tgz`（或 `dsh-kith-latest.tgz`）。
2. （建议）升级前先在面板「**系统 → 备份与恢复**」导出一份完整备份，或打包保留 `~/.dsh/plugins-data/kith/`。
3. 先 `⌘ + Q` 退出 DeepSeek Harness 桌面端，再使用 DSH CLI 离线安装（零外部运行依赖，离线直接完成）：
   ```bash
   dsh plugin --profile desktop add ./dsh-kith-*.tgz
   ```

### 方式三：从 Git 源码构建并本地打包安装
```bash
git clone https://github.com/Geng-zy/kith-mac.git
cd kith-mac

# 安装开发期工具（tsc / oxlint / depcruise / esbuild；运行时依赖始终为 0）
npm install

# 校验构建与打包测试包（生成 dsh-kith-<version>.tgz）
npm run build:client
npm pack --ignore-scripts
dsh plugin --profile desktop add ./dsh-kith-*.tgz
```

---

## 面板导览

工作台基于 **Porcelain / Obsidian + Deep Sea Teal** 视觉规范重设计，支持**浅色 / 深色双主题**自动跟随、**桌面窄屏 / Web 宽屏**响应式布局、`⌥ K` 全局功能与设置直达检索、以及所有危险操作的页内二次确认。

<p><strong>概览页（Porcelain 浅色与 Obsidian 深色主题）</strong> · 运行模式、连接状态、今日用量与快捷入口</p>
<img src="docs/screenshots/kith-workbench-overview.png" alt="工作台概览（浅色 Porcelain）" width="100%">
<img src="docs/screenshots/kith-theme-dark.png" alt="工作台概览（深色 Obsidian）" width="100%">

<details>
<summary>展开更多页面实拍截图（多平台 / 统一 QQ / Bilibili / ⌥K 搜索 / 心智关系 / 媒体创作 / 系统安全 / 状态反馈）</summary>

<p><strong>多平台总览与按需「+ 添加平台」目录</strong> · 8 大通讯平台与 L2 能力矩阵可视化</p>
<img src="docs/screenshots/kith-platforms.png" alt="平台总览" width="100%">
<img src="docs/screenshots/kith-platforms-picker.png" alt="添加消息平台弹窗" width="100%">

<p><strong>统一 QQ 页面</strong> · 合并原 OneBot 连接诊断与 QQ 空间日记标签</p>
<img src="docs/screenshots/kith-qq.png" alt="合并后的 QQ 统一页" width="100%">

<p><strong>Bilibili 模块</strong> · 扫码登录态、群分享策略、字幕/弹幕/VLM 开关与相册</p>
<img src="docs/screenshots/kith-bili.png" alt="Bilibili 模块页" width="100%">

<p><strong>全局功能搜索（⌥K）</strong> · 即时检索面板页面、子分区与心智参数</p>
<img src="docs/screenshots/kith-search.png" alt="⌥K 全局功能搜索" width="100%">

<p><strong>心智与人格</strong> · 状态与念头、记忆与知识、星图关系与跨平台身份关联、逐项参数校验</p>
<img src="docs/screenshots/kith-mind-now.png" alt="状态与念头" width="100%">
<img src="docs/screenshots/kith-relationships.png" alt="关系星图" width="100%">
<img src="docs/screenshots/kith-mind-settings.png" alt="心智参数" width="100%">
<img src="docs/screenshots/kith-mind-settings-error.png" alt="字段级实时校验" width="100%">

<p><strong>会话权限、分区锚点与媒体创作</strong> · 权限与白名单校验、视觉创作（表情包）、语音与翻唱六组件体检</p>
<img src="docs/screenshots/kith-whitelist.png" alt="权限与白名单" width="100%">
<img src="docs/screenshots/kith-stickers.png" alt="视觉创作 · 表情包" width="100%">
<img src="docs/screenshots/kith-song.png" alt="语音与翻唱 · 六组件体检" width="100%">

<p><strong>系统运维、安全运行与扩展管理</strong> · 备份与恢复、安全与本地运行（SSRF/浏览器/本地模型/FFmpeg/运行环境盘点与清理）、权限化用户扩展工作台</p>
<img src="docs/screenshots/kith-backup.png" alt="备份与恢复" width="100%">
<img src="docs/screenshots/kith-security.png" alt="安全与本地运行" width="100%">
<img src="docs/screenshots/kith-modules.png" alt="权限化用户扩展工作台" width="100%">

<p><strong>三态与响应式</strong> · 就地错误块（可重试）、教学式空态与 620px 桌面窄窗布局</p>
<img src="docs/screenshots/kith-error-state.png" alt="错误态" width="100%">
<img src="docs/screenshots/kith-empty-state.png" alt="空态" width="100%">
<img src="docs/screenshots/kith-narrow.png" alt="620px 窄屏布局" width="100%">

</details>

---

## 技术栈与工程结构

```text
kith-mac/
  src/
    host.js & host/           组合根、16 项内置能力静态装配（builtin-features）、配置热反应、渠道接线、Web/Webhook 路由、停机收尾
    core/                     配置归一化、原子/durable 存储、logger、qr、tools-managed、runtime-manifest/migrate、backup
    channels/                 ChannelManager、L2 能力矩阵、shared 传输/加密底座，及 8 平台适配器（7 项 QQ 特性收口在 qq/features/）
    chat/                     聊天中枢、回合状态机、长会话压缩、秘书闸、发前去人机味三层漏斗（humanize*）、输出护栏、JSONL 流水
    mind/                     心智核心（SQLite Schema v5 · FTS5 · SAVEPOINT · 视觉记忆 · 身体/情绪/性格/关系/记忆）
    mind-adapter/             DSH 心智对接层、显式提醒、跨平台身份绑定、本地 MLX 模型管理
    modules/                  9 项原生通用内置能力（stickers/voice/imagegen/song/video-understand/video/bili/image-recovery/input-rejection-notice）
    extensions/               全新权限化用户扩展引擎（manifest/context/dispatch/engine · SHA-256 TOFU · 9 项权限门控 · 安全模式）
    features/                 知识库、画作库、生图多后端、本地 MFLUX、运行环境盘点、扩展管理路由、通知与面板路由
    voice/                    豆包 v3、Fish Audio、Edge-TTS、Breeze、ASR、HTTP TTS 与多 Key 池
    song/                     网易云 weapi + Node 24 原生下载器、separator_run.py + pipeline/*.py、Applio 安装/裁剪与缓存清理
    security/                 危险命令确认、审批中继、SSRF 与出站安全过滤
    persona/                  人格卡管理与默认人格
    integration/              通用宿主工具边界（host-tools.js）
  client/
    src/                      全量严格 TypeScript + React TSX + 现代 CSS（tokens / container queries / nesting）
    client.js                 esbuild 单文件打包产物（外部化 react 与宿主 primitives）
  scripts/                    build-client、run-tests、check-syntax、repo-inventory、ui-preview、ui-shot、verify-release
  test/                       并行单测套件 + 串行 E2E（共 2084 个离线用例，含 mind-replay / privacy 回放测试）
  docs/                       用户手册、架构设计、模块开发教程、UI 基线与审计清单
```

---

## 开发与测试

要求 **Node.js `>= 24.0.0`**（运行 `dependencies` 为空，所有研发工具仅位于 `devDependencies`）。

```bash
npm run build:client     # client/src/** -> client/client.js（esbuild 单文件打包）
npm run typecheck        # tsc --noEmit && tsc -p tsconfig.client.json --noEmit（0 errors, 0 any）
npm run lint             # oxlint src client/src scripts（0 warnings, 0 errors）
npm run arch:check       # dependency-cruiser 全仓 DAG 门禁（0 violations, 0 circular）
npm run check            # 全仓语法校验
npm run inventory        # 更新全仓文件审计清单（待审必须为 0）
npm test                 # 并行单测（--test-concurrency）+ 串行 E2E（test/e2e.test.js）
```

离线心智回放与 UI 自动化基线验证：

```bash
npm run mind:replay      # 心智离线巩固与关联回放（test/mind-replay.test.js 等）
npm run mind:privacy     # 跨会话/私密记忆隐私边界校验（test/privacy-gate.test.js 等）
node scripts/ui-shot.mjs # 无头 Chrome 跑全量页面断言（图落临时目录；加 --write-baseline 同步更新基线与文档截图）
node scripts/verify-release.mjs --skip-remote
```

---

## 数据目录与安全约定

| 路径 | 内容说明 |
| --- | --- |
| `~/.dsh/plugins-data/kith/` | 配置文件 `config.json`（含脱敏凭据字段）、心智数据库 `mind/mind.sqlite`、知识库、表情库与日志（含 `0o600` 扫码凭据） |
| `~/Kith/` | 默认聊天工作区（`qq-chats`）、用户扩展目录（`extensions/<id>/`）、共享底座（`runtime/`）、共用缓存（`cache/uv`、`cache/hf`）、托管 FFmpeg（`bin/ffmpeg`）与本地 MLX/MFLUX/Edge-TTS/RVC 环境 |

- 所有 Bot Token、API Key、Webhook Secret、扫码凭据、WebDAV / Gitee 密码绝不以明文回传前端面板并在日志与报错路径中统一脱敏。
- 管理端 HTTP 与外部 Webhook 路由分离，默认仅允许本机回环访问，反代部署需显式开启并配合可信代理与鉴权；`~/Kith/extensions/` 下的用户扩展默认处于未信任状态，需审核权限并手动信任（SHA-256 锁定）后才会加载，且随时可通过「安全模式」一键暂停。

---

## 来源、文档与许可

本仓库由 [Geng-zy](https://github.com/Geng-zy) 维护，最初 fork 自 [aureth-labs/dsh-kith](https://github.com/aureth-labs/dsh-kith) `v1.2.0` 并在 `ag-optimize` 分支完成全栈 TypeScript 架构重构、Porcelain/Obsidian 桌面重设计与 8 平台能力扩展。

- 许可证：[MIT](LICENSE) · 第三方素材与组件声明：[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)
- 文档导航：[使用手册](docs/USER-MANUAL.md) · [功能与实现](docs/FEATURES-AND-IMPLEMENTATION.md) · [设计要点](docs/DESIGN.md) · [外部验收清单](docs/EXTERNAL-ACCEPTANCE.md) · [扩展开发说明](docs/MODULE-TUTORIAL.md) · [宿主兼容判定](docs/HOST-COMPAT.md) · [更新记录](CHANGELOG.md)
