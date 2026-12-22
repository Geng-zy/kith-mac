# 更新记录

1.2.1 起为 macOS 分支的版本记录。1.2.0 及以前的条目是沿用的上游历史，供查阅来源和旧版本变动。

## 4.0.0

### 4.0.0（Milestone 5 发前去人机味三层漏斗、原生大瘦身与全能力权限化用户扩展引擎）
- **M5-A1（`d3a8266c`）：发前「去人机味」三层省 Token 漏斗与自然口语补写引擎**
  - 新增 `chat.humanize` 配置（`mode` / `modelSource` / `customModel` / `effort` / `timeoutMs`）与回合内 `usedTools` 追踪，并在 `reply-style.js` 补入源头轻引导。
  - 新增 `src/chat/humanize-rules.js` 与 `src/chat/humanize.js`：第 1 层 0ms 规则清洗（剥离客服尾壳、网文括号/星号舞台动作与多余列表编号，洗空标记交由第 3 层补写绝不吞消息）；第 2 层 0ms 打分器打破短句盲区，覆盖 DeepSeek 女频装深沉/霸总旁白、「不是…而是…」、网文语擦、AI 客服汇报 4 大特征族，联动 `chat.clicheFilters` 与近 6 轮按会话防复读；第 3 层单次精瘦「判定 + 自然口语补写」默认优先复用当前聊天 provider 的 DeepSeek Flash + `low` 思考等级，超时/失败严格 fail-open 发原文兜底，改写后自然人话自动落入历史与心智记忆切断自激污染。
- **M5-A2（`f19900d7`）：「会话 → 回复规则」新增「发前去人机味自检」前端配置卡片**
  - 在 `client/src/pages/Group.tsx` 新增 `qq-humanize` 卡片（`mode` / `modelSource` / 懒加载 `/models` 指定模型下拉 / `<Seg>` 思考等级 / 超时毫秒），接入 `⌥ K` 全局搜索与四视口视觉验收。
- **M5-B1（`a715e9d4`）：清除 `src/local/` 5 个旧自定义本地脚本槽位（保留托管 FFmpeg）**
  - 彻底删除 `src/local/`（`tts` / `image` / `song` / `asr` / `video` 模板与执行网关）、旧 `/local/{status,template,trust,open,test}` 路由及前端旧「本地接口」卡片；完整保留托管 FFmpeg（`config.local.ffmpegPath`、`/local/ffmpeg/{status,install}`、`ManagedFfmpegCard`）与内置 MLX / MFLUX / Breeze / RVC 翻唱等原生本地能力；老配置旧字段静默忽略不报错。
- **M5-B2a（`ae8e4b2d`）：16 项内置能力全部原生静态集成并连根移除旧 `modules` / `community` 后端**
  - 新增 `src/host/builtin-features.js` 与 `src/host/builtin-feature-api.js`，静态直接装配 9 项通用内置能力（`stickers` / `voice` / `imagegen` / `song` / `video-understand` / `video` / `bili` / `image-recovery` / `input-rejection-notice`）与 7 项 QQ 平台特性（`qq-tools` / `qq-api` / `qzone-social` / `group-admin` / `contacts` / `profile` / `diary`），100% 保留业务功能与各自业务开关。
  - 删除整套旧 `src/core/module*.js`、`src/core/community.js`、`src/features/module-routes.js`、`src/modules/{_template,API.md,kith.d.ts}` 及旧 `/modules/*`、`/community/*` 路由，彻底消除 `fork`、`.kith-cache` 快照、`rewriteImports` 与 5 秒磁盘轮询。
- **M5-B2b（`475865b9`）：清理旧模块与旧模块库前端代码**
  - 删除 `Modules.tsx`、`Market.tsx`、`types/modules.ts`、旧 `ExtPage` / `ext:` 动态标签页与旧模块库外链，精简 `pageModel.ts` 与样式并保留干净的 `系统 → 扩展` 导航槽位。
- **M5-C1（`c41c01ac`）：全新全能力权限化用户扩展引擎（`~/Kith/extensions/<id>/`）**
  - 新增 `src/extensions/{manifest,context,dispatch,engine}.js` 与 `src/features/extensions-routes.js`（11 条安全管理路由，写操作均受 `POST_ONLY` + `x-kith-extension: 1` 守卫）。
  - 实现 9 项声明式权限硬门控（`tools` / `commands` / `hooks` / `timers` / `media` / `llm` / `mind` / `routes` / `ui`）、工具强制 `ext_<id>_` 前缀与子路由限定 `/kith/api/ext/<id>/...`（永不覆盖内置能力）、长度前缀确定性 SHA-256 TOFU 信任校验、APFS/ext4 大小写变体防软链逃逸、全局安全模式、单扩展超时与异常 fail-open 隔离、`.data/storage.json` `0o600` 原子存储与零密钥泄漏；按需扫描，彻底告别 5 秒轮询。
- **M5-C2（本批收官）：全新桌面级「扩展」工作台与 v4.0.0 正式发布**
  - 新增 `client/src/pages/Extensions.tsx`、`client/src/lib/extensions.ts` 与 `postExtension`（自动附带 `x-kith-extension: 1`）：支持扩展目录展示、全局安全模式开关、重新扫描、新建扩展脚手架、从本地目录导入、只读旧模块目录提示、权限审核与信任启用、启停/重载、声明式动作执行、声明式设置表单、无 `allow-same-origin` 的 `sandbox="allow-scripts"` 隔离扩展页面视图、行内二次确认删除卸载与快速开发指南。
  - 接入 `⌥ K` 全局搜索与 3 个分区锚点，完成亮/暗 × 宽/窄四视口视觉实拍与空态/交互验收，同步全套双语文档与发布基线。

## 3.2.1

### 3.2.1（补齐 DSH 宿主兼容声明与修复跨平台祖先软链检测）
- **补齐 DSH 宿主兼容声明**：在 `package.json`（及 `package-lock.json`）的 `engines` 新增 `"dsh": ">=0.2.2-rc.0 || >=0.3.0-rc.0"`，兼容 `0.2.2-rc.x`、`0.3.0-rc.x` 预发布版及 `>=0.2.2` 正式版，保持零运行时 `dependencies`。
- **修复跨平台祖先软链检测**：加固 `src/features/runtime-fs.js` 的祖先与子路径软链检测（新增 `walkSymlinkSegments`，按真实 `homeDir` 起点与父目录同级大小写不敏感扫描），解决区分大小写的 Linux ext4 上大小写变体祖先软链跳过拦截的问题，确保 macOS APFS 与 Ubuntu ext4 行为完全一致。

## 3.2.0

### 3.2.0（Milestone 4 运行环境统一治理、依赖锁死与桌面级运行环境工作台）
- **M4-A1：单一真相源依赖清单、翻唱环境变量修复与 `package-lock.json` 锁定**
  - 修复 `src/song/pipeline/` 下 4 个 DSP Python 脚本（`gender_check.py`、`key_plan.py`、`tone_match.py`、`voice_profile.py`）仍读取旧 `AURABOT_*` 环境变量与 `~/Aurabot/rvc/Applio` 默认路径的 Bug，统一按 `KITH_*` > `AURABOT_*` > `~/Kith/rvc/Applio` 解析，保持全部音频 DSP 算法零改动。
  - 建立 `src/core/runtime-manifest.js` 单一真相源：固定共享底座 `Python 3.13.18` 与 `uv 0.13.7`、集中收口 5 套受管 venv（`mind` / `imagegen` / `song-separator` / `song-applio` / `voice-edge`）与白名单缓存目录，精确锁定 `modelscope==1.37.0` 并将 `edge-tts==7.3.1` 归位，跨环境强对齐 `mlx` / `mlx-metal` / `truststore` / `numpy` / `safetensors` / `tokenizers` / `tqdm` 以最大化触发 macOS APFS 零拷贝共享。
  - 生成并提交干净的 `package-lock.json`（保持零运行时 `dependencies`），新增全套依赖漂移防护单测。
- **M4-A2：共享底座彻底搬迁至 `~/Kith/runtime`（零旧软链残留）**
  - 将共享 `uv` 与托管 Python `3.13.18` 默认根目录从 `~/Kith/mind/{bin/uv,python}` 彻底搬迁至 `~/Kith/runtime/{bin/uv,python}`，并新增 `src/core/runtime-migrate.js` 在首次启动及关键运行入口自动完成跨设备安全搬迁、新旧目录合并与全部受管 venv（含自定义 `song.root`）的 `pyvenv.cfg` / `bin/python*` 符号链接原子重写与健康自检，不在旧路径遗留软链。
- **M4-B：统一运行环境盘点与安全治理后端 API**
  - 新增 `src/features/runtime-fs.js`、`src/features/runtime-inventory.js` 与 `src/features/runtime-routes.js`，暴露 `GET /runtime/overview`（非阻塞限流只读异步盘点、30s TTL + 并发单飞去重 + `scanEpoch` 防旧快照回写）、`POST /runtime/cache/clear` 与 `POST /runtime/env/uninstall`（均受 `POST_ONLY` 与 `x-kith-runtime: 1` 头守卫保护）。
  - 补齐心智本地模型 `starting`、本地生图 `localStatus` 与 `edgeInstallStatus` 并发防重入三处运行探针；建立全平台大小写不敏感禁区校验、`realpathSync.native` + 祖先软链逃逸拦截、venv 结构校验、互斥锁与删除前二次复核，硬保护 `mind.sqlite`、人格卡、配置、模型权重、外部 `~/.dsh/qwen-studio/venv` 与用户个人文件夹。
- **M4-C：现代桌面级「运行环境」工作台与 v3.2.0 整期发布**
  - 修复跨平台大小写禁区比对在 Linux CI 上的边界差异、补齐祖先软链逃逸复核及单可执行软链（如 Homebrew `ffmpeg` / `rubberband`）真实体积统计。
  - 在「系统 → 安全与本地运行」新增「运行环境」子标签工作台（`client/src/pages/RuntimeEnv.tsx`）：支持受管总空间与共享底座（`uv` / `Python 3.13.18` / `FFmpeg` / `Rubber Band` + 只读模型权重折叠明细）盘点、5 套受管 venv 状态/隔离说明/一键检查修复与行内二次确认卸载、以及白名单缓存单项与一键安全清理；同步接入 `⌥ K` 全局搜索、亮/暗双主题与宽/窄四视口视觉验收。

## 3.1.0

### 3.1.0（Milestone 3 全感官平台层、视觉记忆闭环、16GB 本地生图升级与现实世界感知）
- **M3-A：QQ 全感官感知升级与 3 项 v3.0.0 线上修复**
  - **彻底根治 QQ 合并转发 4 大问题**：群聊未 `@` 单独转发懒展开缓存让后续追问可见；引用合并转发自动展开摘要不再只留 `「[合并转发]」`；协议兼容 `com.tencent.multimsg` / `node` / 内联转发与 `get_forward_msg` 双参数回退、语音区分 `[语音]`、2 层嵌套防递归与失败 `warn`；私聊 `mind.perceive` 与 `observedText` 同步展开正文。
  - **撤回消息精准感知（`chat.recallReaction`）**：纯内存短期缓存（10 分钟 TTL、不落盘、按会话严格隔离），默认 `tactful`（轻松口误可轻调侃，错别字/尴尬/隐私体面装没看见），可切换为 `ignore`。
  - **对方「正在输入」防抢话（`input_status`）**：私聊合并窗口内收到对方输入态信号适度顺延触发（单轮总顺延硬上限 6 秒），防打字中途抢话且不挂死。
  - **群旧引用补查与卡片解析增强**：群聊引用超出最近 20 条窗口时自动回退 `get_msg` 拉取发送者/正文/合并转发摘要；增强 JSON 卡片（B 站/网易云/QQ 音乐/聊天记录）与 XML 卡片解析并防 ReDoS。
  - **3 项 v3.0.0 线上修复**：远程向量接口 401/402/403 启用 30 分钟冷却熔断；QQ 空间空说说列表（`code:0, msglist:null`）静默跳过并清晰提示 `code=-3000` 登录态过期；启动 `inferTraits` 遇模型未就绪自动回退并延迟重试 1 次（停机清理 timer）。
- **M3-B：视觉与短视频记忆持久化闭环（Schema v5 `visual_memories`）**
  - **QQ 入站短视频看懂与记忆**：解析 `video` 段并复用托管 FFmpeg 做 SSRF 校验 + 25 MB 限流下载，抽取 2–3 张关键帧给当轮模型看懂并在 `finally` 彻底清理临时目录，缺环境或失败时优雅降级 `[视频]`。
  - **后台视觉记忆沉淀与每日上限（`mind.visualMemoryDailyCap`）**：默认 30 条/天（支持 `0..200`，`0` 关闭后台入库不影响当轮看图），自动过滤表情包与重复图并限流防额度风暴；支持聊天图片、短视频关键帧及 QQ 空间好友动态配图（`qzone_image`，看懂配图再评论）。
  - **作用域严格隔离召回**：心智工作记忆组装仅在同 `window` 内召回最近/相关 `visual_memories`（最多 2–3 条，无记录 0 token，严禁跨私聊/群聊泄露），`mind.resetMemory()` 同步清空视觉记忆表。
- **M3-C1 & M3-C2：本地生图引擎与工作台全面升级（16GB 友好 + 根治 SSL EOF）**
  - **根治 `httpx.ConnectError: [SSL: UNEXPECTED_EOF_WHILE_READING]`**：imagegen venv 集成 `truststore` 并在所有下载与推理 Python 入口前导注入系统根证书，附带清晰中文网络排查建议。
  - **4 种下载源与多模型预设**：支持 `auto` / `hf-mirror` / 魔搭社区 `modelscope` / `huggingface` 直连；内置 `z-image-turbo-4bit`（16GB 推荐 · 5.5 GiB · 8 步）、`flux2-klein-4bit`（16GB 轻快 · 4.3 GiB · 4 步）与 `qwen-image-2.1-4bit`（24GB+ · 9.9 GiB · 20 步 · 支持改画），同时平滑兼容老用户已部署的 Qwen Image 2.1 权重；支持自定义魔搭/HF/本地目录、可选本机 `.safetensors` 画风 LoRA 与强度、自动步数联动、不支持改画模型优雅降级为文生图。
  - **「视觉创作 → 生图」工作台升级**：支持预设下拉、下载源切换、自定义模型折叠区、LoRA 折叠区、部署/试画前自动保存未提交本地草稿与非改画提示。
- **M3-D1：中国传统节日 / 24 节气与安全联网搜索读网页**
  - **零依赖现实日历锚点**：基于 Meeus 太阳视黄经与 $\Delta T$ 精确计算 1900–2100 年 24 节气，结合 Node 24 内置 ICU 中文农历精准识别除夕（区分廿九/三十）、春节、元宵、龙抬头、端午、七夕、中元、中秋、重阳、腊八、小年及常见公历节日（含大节前夕 1 天轻提示，平日 0 额外 token），自然融入 `【此刻】` 上下文且保持 `describeNow()` 向后兼容。
  - **只读联网工具（`web_search` & `web_read`）**：独立开关 `web.enabled`（默认开），支持自定义 SearXNG JSON 或内置免 Key 搜索（Bing 主源 + DuckDuckGo 回退）；全程强制 `fetchGuarded` SSRF 校验（含 IPv6 保留段/凭据/多尾点/跨跳重定向拦截）、严格文本 MIME 白名单、512 KiB 体积上限、等长 ASCII 小写抗 ReDoS HTML 提取与 3500 字截断、随机 nonce 防提示词注入围栏及按会话每分钟节流。
- **M3-D2：M3-C2 输入边界打磨、M3 面板设置补齐与 v3.1.0 整期验收**
  - **前端输入边界打磨**：LoRA 非法路径实时校验（`role="alert"` + 部署/试画前拦截）、`loraScale` 清空编辑不误写 `0`（失焦自动恢复 `1.0`）、自定义模型保存前按来源预校验以及状态拉取失败（`latest === null`）严格拦截试画。
  - **面板配置与 `⌥ K` 全局搜索补齐**：在「会话 → 回复规则」补齐「对方撤回消息时」（`chat.recallReaction`），在「心智与人格 → 记忆与知识」新增「视觉记忆」每日上限卡片（`mind.visualMemoryDailyCap`），在「系统 → 安全与本地运行」新增「联网搜索与读网页」卡片（`web.*`），同步 `⌥ K` 检索词、UI 基线与全套双语文档。

## 3.0.0

### 3.0.0（Milestone 2 深度拟人化与自主生活：Schema v5、三层公私分寸、联想记忆与主动关心、拟人作息、自主逛 B 站与全新开养）
- **M2-A1：心智存储升级至 SQLite Schema v5**
  - 新增四张结构化生活表：`life_threads`（持续关心的生活线索）、`shared_lore`（跨聊共同梗与默契）、`inner_journal`（生活日志：B 站发现、饮食、梦境、创作与念头，支持可见性分级与分享标记）、`visual_memories`（视觉记忆档案），保持无缝自动迁移、事务回滚与离线快照兼容。
- **M2-A2：三层关系公私分寸与 `shared_lore` 同步**
  - 建立「公开 / 圈内共享 / 私密专属」三层关系与记忆隔离模型，修复 4 项关系同步边界问题并打通 `shared_lore` 与群/好友档案同步，守住群聊与跨会话零泄密底线。
- **M2-B1：记忆联想召回、细节保留与主动关心生活线索**
  - 升级记忆召回管线，增强关联联想与具体细节保留；接通 `life_threads` 主动跟进机制，能在合适时机自然问候对方近况（如考试、出差、身体恢复等）并自动推进或收束线索。
- **M2-B2：内心、梦境、生活日志贯通与主动找人退避**
  - 将空闲念头、夜间梦境与日常经历贯通写入 `inner_journal`；完善主动找人（`reach_owner`）的具象由头生成与未回退避节流，不再无故打扰或机械寒暄。
- **M2-C1：拟人作息与饮食节律**
  - 新增周末作息漂移、午间小憩（午睡）、活跃聊天自动熬夜延迟入睡（`stayUp`）以及分时段真实感饮食选择（早/午/晚/夜宵），让生理节律与对话节奏自然贴合。
- **M2-C2：屏幕外自主生活（本地 MLX 自主逛 B 站、创作分享与熟人轻破冰）**
  - **自主逛 B 站（零远程 API 费用）**：新增 `motivation.autonomousBili`（默认开启，每日最多 2 次）与 B 站免登录热门视频接口（复用既有 SSRF 护栏与禁重定向），空闲时按公开兴趣检索/浏览、7 天 `bvid` 去重，优先使用本地 MLX 小模型（非高负载时）做轻量筛选与感想、无本地模型时走确定性启发式兜底，结果记入 `inner_journal`；
  - **自主创作取消藏私与防重复**：`own-painting` 移除写死的 `secret: true` 并接入 `mind.journal(kind: 'art')` 与自然分享；`own-song` 写入 `mind.journal(kind: 'song')` 并标记 `ownerSent` 避免 24 小时内重复推送；`creativeIdea` 结合时段与近期同类作品防重复；
  - **熟人 / 群聊冷场轻破冰**：接通 `motivation.proactiveSocial`（默认关闭），开启后每日最多 1 次、严格仅分享 `visibility === 'shareable' && !ownerOnly` 的纯公开生活日志，发送后自动 `markShared`。
- **M2-D：面板生活日志/近况线索与安全「全新开养」**
  - **心智面板升级**：`GET /mind/inner` 返回 `journal`、`threads` 与 `socialOutreach` 摘要，新增 `POST /mind/thread/resolve`；在「心智与人格 → 状态与念头 → 念头与行动」新增「生活日志」与「持续关心的近况」（支持一键「放下」完结），并在 `⌥ K` 全局搜索补齐全部 M2 参数关键词；
  - **全新开养（安全重置心智记忆）**：新增 `mind.resetMemory()` 与 `POST /backup/mind-reset`（需 `x-kith-backup: 1` 头与 `confirm: true`），重置前**自动生成兜底 SQLite 快照**，清空全部经历、关系、情绪、v5 新表与运行态键，**完整保留人格卡、平台连接、聊天配置与心智参数设置**；在「系统 → 备份与恢复」提供带页内二次确认与快照回执的「全新开养」入口。

## 2.3.0

### 2.3.0（Milestone 1 活人感全面升级：情绪与心理、去 AI 味、拟人节奏交互、会话防失忆与推荐默认值）
- **M1-A：情绪评估、完整情绪信号、复合情绪与睡眠软化**
  - 升级心智情绪评估体系：覆盖全部 12 种情绪及复合/过渡情绪表现，支持环境氛围情绪评估（`emotion.appraiseAmbient`）与睡后柔和回落（`emotion.sleepSoften = 0.45`），修复短睡无质量分边界误判。
- **M1-B：去 AI 味提示词瘦身与人格风格统一派生**
  - 精简系统提示与群聊上下文指令，去除冗余教条式指令与重复约束，保留自然口语风格与清晰引用指引；
  - 统一对外人格风格派生（`src/mind/self/public-style.js`），强化章节标题隐私 `fail-closed` 校验，防止私密章节泄露至群聊/公开上下文。
- **M1-C：拟人发送节奏、气泡、引用、插话打断、贴表情与表情包/语音自发性**
  - **气泡与节奏**：解除 240 字长文本拆分死锁（自然段落拆分同时保护代码块与列表完整性）；群聊超过 3 条气泡时优先合并相邻文本并保留末尾 `<sticker>` / `<poke>` 动作；1–4 字微反应气泡 `220–450ms` 快连发，`<voice>` 气泡按文本长度估算 `1500–4500ms` 录音停顿；
  - **引用与插话**：私聊连发多条自动编号支持 `<reply:编号>` 引用，群聊单人最新消息不再机械叠加「引用 + `@`」双锚定；修复私聊多气泡投递期用户新插话黑洞，优雅中断尚未发出的旧气泡并即时进入下一轮；
  - **贴表情**：将 `maybeReact` 移至 `decideGroup` 与 `checkMindGate` 之后（睡着/拒答/频控绝不误贴），增加 `1200–3500ms` 拟人阅读延迟与语境情绪选池（负面/求助/严肃场景屏蔽笑脸玫瑰等违和表情）；
  - **表情包与短语音**：取消 `pickForReply()` 无匹配时的纯随机盲抽（无匹配返回 `null`）；放开 `voice.autoChance` 的纯文本限制，允许混合轮次仅将合适的短文本气泡转语音（含代码块轮次保持文字，合并转语音保留 `<reply:N>` 引用），剥离的 `<face>` / emoji 补发文字增加自然停顿。
- **M1-D：会话轮换防失忆、可靠兜底与全插件推荐默认参数**
  - **会话交接（`carryOver`）与轮换**：交接记录保留精确 `MM-DD HH:MM` 时间戳、单行放宽至 360 字、明确区分「我（自己）」与对方角色并取消对「嗯 / 哈哈 / 好」等自然短反应的跨轮去重；`waitForHandoff` 放宽至 `3000ms` 且超时仍保留未编码原始尾句；修复首次无历史新会话在关闭 `seedHistory` 时未标记已初始化导致第二轮重复注入的问题；
  - **可靠兜底（`recoverReply`）**：空回复/换线二次兜底保留精简核心对话规则与近期交接语境，支持私聊插话 `interrupted` 立即取消过时兜底；含图片/媒体的多模态轮次失败时降级保留文本与媒体占位走兜底，不再静默丢弃；
  - **全插件拟人推荐默认参数与面板同步**：`stickers.react: true`、`stickers.reactChance: 0.12`、`stickers.autoChance: 0.12`、`stickers.caption: true`、`voice.autoChance: 0.10`、`voice.autoMaxChars: 65`、`merge.waitSec: 3`、`merge.maxSec: 9`、`chat.compaction.triggerRatio: 0.55`、`chat.seedHistory: true`；心智参数 `motivation.dailyOutreachCap: 2`（面板支持 `0–10` 自定义，`0` = 不限制）、`motivation.outreachWaitHours: 4`、`relations.ignoreDisliked: 0.75`，并同步前端面板默认说明与全套回归测试。

## 2.2.2

### 2.2.2（根治出站隐私比对 `PRIVACY_TIMEOUT` 误吞群聊回复）
- **降低出站隐私判定默认思考档位为 `low`**：将 `src/mind/params.js` 的 `models.effort.privacy` 默认值与 `src/mind-adapter/context-text.js` 的兜底表 `EFFORT.privacy` 从 `'high'` 统一降至 `'low'`，避免二元 JSON 隐私判定触发高耗时深度思考。
- **放宽隐私比对超时上限并提升日志可见度**：在 `src/mind-adapter/privacy.js` 导出 `DEFAULT_PRIVACY_TIMEOUT_MS = 8000` 并支持可注入 `timeoutMs`（取代原先硬编码 `2500ms`），同时维持超时/异常 `fail-closed` 隐私安全底线不变；超时与比对异常日志从 `log.debug` 提升为 `log.warn`（明确输出超时毫秒数，便于与真实隐私命中区分）。
- **测试覆盖**：同步更新 `test/mind-adapter.test.js` 默认档位断言，并在 `test/privacy-gate.test.js` 补齐 `DEFAULT_PRIVACY_TIMEOUT_MS === 8000`、注入短超时快速验证 `fail-closed` 与 `warn` 日志、以及正常放行/拦截回归测试。

## 2.2.1

### 2.2.1（修复 FFmpeg 一键安装 SHA256 404、找回关于侧栏与修复 Hub 分区锚点）
- **修复 Apple Silicon FFmpeg 一键安装 SHA256 HTTP 404**：在 `src/core/tools-managed.js` 新增 `resolveFinalDownloadUrl`（支持 `HEAD` 及重定向端点 404/405 自动降级 `GET` 手动跟随最多 5 跳，逐跳校验 `https:` 与公网 SSRF 护栏），`installManagedFfmpeg` 先解析最终构建地址再拉取 `${resolvedUrl}.sha256` 并直接下载同构建 zip（显式自定义 `checksumUrl` 遇 redirect 404 时亦自动回退），同时补齐本地 mock HTTP 服务器单元测试。
- **找回「关于」侧栏入口并优化左下角版本按钮**：在「系统」分组末尾加回「关于」导航项，左下角快捷按钮调整为清晰的 `关于 · v{version}`（未加载版本时显示 `关于`，保留更新/重启徽章），并移除全局搜索中重复的 `about` 项。
- **修复 Hub 页面顶部「分区」锚点栏跨子页签错乱**：在 `client/src/lib/navData.tsx` 建立 Hub 子页签与分区单一映射并让 `visibleSectionsFor` 按当前激活 `subTab` 过滤（覆盖 `runtime`、`mind`、`memory`、`audio`、`visual`、`extensions` 全部 6 个 Hub 页），在 `LocalApi.tsx` 补齐 `local-interface` 锚点，有效分区数 `<= 1` 时自动隐藏顶部快捷栏；同步更新单元测试与 `ui-shot.mjs` 断言。

## 2.2.0

### 2.2.0（侧边栏与信息架构大瘦身 + 彻底消除全部 6 处重复设置）
- **彻底消除全部 6 处重复 UI 卡片与设置项**：
  1. `MindLocalModel`（本地小模型安装/状态/测试）唯一化至「安全与本地运行 → 本地小模型」，从 `MindInner` 与 `MindSettings` 移除重复卡片并改为单行跳转链接；
  2. 消除「记忆与知识」与「心智参数」的 5 项重复开关/模型配置（`memory.ownerEverydayExcerpts`、`memory.embedModel`、`memory.rerankModel`、`memory.rerank`、`memory.followup`），并在「记忆与知识」的「向量检索与精排」卡片中补齐「启用精排」总开关；
  3. 消除名字/小名与对你的称呼的重复修改入口：`MindSelf` 名字/小名改为只读联动展示 +「去人格卡修改 →」，`Access` 页移除重复 `ownerName` 输入框并改为引导跳转至「人格与自我」；
  4. `Video` 页移除内嵌 `<LocalApi slot="video" />`，改为状态摘要卡片 +「前往本地接口配置 →」；
  5. 从左侧「系统」移除重复「关于」入口，统一收口于侧边栏左下角版本信息卡片（支持「有更新 / 需重启」徽章）与 `⌥ K` 全局搜索；
  6. 统一「新建一个模块」与「写模块教程」之间的跨页签联动链接。
- **侧边栏精简为 5 大功能组 + 概览（16 项功能 + 概览）**：将原 8 组 26 项合并为 **概览**、**心智与人格**（状态与念头 / 记忆与知识 / 关系 / 人格与自我 / 心智参数）、**平台**（平台总览 + 动态已接入平台）、**会话**（权限与白名单 / 回复规则 / 聊天模型）、**创作与媒体**（语音与翻唱 / 视觉创作 / Bilibili）、**系统**（安全与本地运行 / 扩展与模块 / 备份与恢复 / 日志）；引入 6 个分段页签合并容器（`MindHub` / `MemoryHub` / `AudioHub` / `VisualHub` / `RuntimeHub` / `ExtensionsHub`），遵循 ARIA `tablist`/`tab`/`tabpanel` 与键盘方向键导航规范。
- **100% 旧路由兼容与 `<dialog>` 冒烟回归修复**：19 条旧路由 ID（`now`、`inner`、`mood`、`knowledge`、`persona`、`character`、`voice`、`asr`、`song`、`imagegen`、`video`、`stickers`、`security`、`browser`、`local`、`modules`、`market`、`connect`、`diary`）与 `⌥ K` 搜索保持 100% 无缝兼容跳转；修复 `v2.1.5` 全局重启 `<dialog>` 无条件挂载导致 `ui-smoke` 行内确认断言失败的问题，并同步重建全量 UI 基线截图与 CI 冒烟页单。

## 2.1.5

### 2.1.5（更新完成全局重启弹窗与本地模型下载实时进度）
- **全局主动弹出原生 `<dialog>` 重启提示**：`KithPage.tsx` 监听 `st?.pendingRestart`（以及 `About.tsx` 更新成功后触发 `reload()`），在任何页面立即弹出居中玻璃态 `<dialog>` 提示已通过 `<usedSource>` 更新至 `v{toVersion}` 并引导按 `⌘ + Q` 彻底退出重开；关闭弹窗后左下角 `需重启` 徽章与概览页/关于页顶部横幅继续保留直到重启生效。
- **本地小模型下载实时 MB/GB 进度**：`src/mind-adapter/install.js` 按 `/[\r\n]+/` 切分输出并合并同类 `\r` 进度刷新行，新增 2 秒节流 `downloadedBytes` 统计与 `progressDetail`；`MindInner.tsx` 实时展示 `已下载 X.XX GB/MB` 与最新下载速率行，消除 `Fetching N files` 阶段「假卡死」体验。

## 2.1.4

### 2.1.4（修复：升级后 `About` 页残留旧版更新缓存）
- **缓存版本守卫**：`KithPage.tsx` 在初始化与 `useEffect([st?.version])` 中严格校验 `kith.updateCheckCache` 的 `version === st.version && data?.currentVersion === st.version`，不匹配时立即清除旧缓存并重新静默检查；`About.tsx` 移除 `useState(updateInfo || null)` 冻结状态，在 `st.version` 变化时重置 `checkRes` 并过滤 `currentVersion !== st.version` 的过期记录。

## 2.1.3

### 2.1.3（体验精修：更新状态持久化、智能镜像回退与 UI 打磨）
- **持久化「已更新待重启」状态**：`applyPluginUpdate` 原子替换前写入 `pending-restart.json`（含 `fromVersion`、`toVersion`、`usedSource`），`/kith/api/state` 自动读取并在重开生效后清理；侧边栏左下角显示 `需重启` 徽章，概览页与关于页顶部展示醒目横幅引导 `⌘ + Q` 彻底退出重开。
- **智能下载源回退与网络错误解包**：`fetchWithMirrorFallback` 解包 `err.cause?.code` / `err.cause?.message` 并返回实际命中的 `usedSource`；默认按 `direct → gh-proxy → ghfast` 自动回退，全部失败时提示检查 VPN TUN 模式并提供带版本号的 CLI 升级命令。
- **UI 与上游链接打磨**：修复 `.ab-topbar` 滚动时 `h1` 露头穿帮；默认次要按钮改为 `outline` 1px 细边框；恢复 `About.tsx` 与 `src/core/community.js` 外部上游链接为 `aureth-labs/dsh-aurabot-qq` 与 `aureth-labs/dsh-aurabot-qq-mods`。

## 2.1.2（热修：只读 `/status` 路由放行与升级命令防缓存）
- **修复 `GET /kith/api/mind/local/install/status` 被误拦**：在 `src/host/web-routes.js` 中增加只读后缀豁免 `READ_ONLY_SUFFIX = /\/(?:status|progress)$/`，放行 `/status`、`/progress` 结尾的只读查询接口，同时保持 `/mind/local/install` 与 `/mind/local/test` 严格拦截 GET（`405`）；并在 `test/panel-post-only.test.js` 补齐防回归与全量前端 `get()` 路由静态扫描。
- **消除 `pnpm` 同 URL 升级缓存**：`src/core/update.js` 的 `cliUpgradeCmd` 改为带明确版本号的 Release 下载地址；`README.md` 与 `README_EN.md` 补充 `--force` 升级提示。

## 2.1.1（UI 对比度修复、内置更新中心与自动发布）
- **修复真实 DSH 宿主按钮白底白字**：将 `client/src/styles/tokens.css` 的裸标签重置权重从 `(0,1,0)` 降为零权重 `:where(.ab-root) :where(button,input,select,textarea)`，彻底消除对宿主 `Button.module.css` `.primary` 的覆盖；并在 `scripts/ui-preview.mjs` 与 `scripts/ui-shot.mjs` 中加入真实宿主 `.primary` 模拟与深浅色 WCAG AA（`>= 4.5:1`）对比度门禁。
- **完善插件内置更新中心**：后端 `checkPluginUpdate` 优先精确匹配 `dsh-kith-${version}.tgz`，返回 `releaseNotes`、`releaseUrl`、`publishedAt` 与 `cliUpgradeCmd` 并优雅处理超时/离线/限流；前端新增 6 小时节流静默自动检查、侧边栏 `有更新` 徽章、概览页非阻塞更新提示条、`About` 页更新日志预览与受限环境 CLI 一键复制兜底。
- **新增全自动 Release 工作流**：新增 `.github/workflows/release.yml`，推送 `v*` tag 后自动校验版本与零运行时依赖、打包 `dsh-kith-${VER}.tgz` 与 `dsh-kith-latest.tgz`、提取 `CHANGELOG.md` 并发布为 GitHub `Latest` Release。

## 2.1.0（Kith 独立品牌正式版）
- **独立品牌更名（`Kith` / `dsh-kith`）**：项目彻底独立更名为 **Kith**，npm/DSH 插件包名切换为 `dsh-kith`，GitHub 仓库迁至 `Geng-zy/kith-mac`。
- **路径、路由、配置与类型全面切换**：DSH 插件数据目录切换为 `~/.dsh/plugins-data/kith`，本地运行环境与共享缓存根目录切换为 `~/Kith`；HTTP 路由前缀全面切换为 `/kith/api/...`、`/kith/ext/...`、`/kith/open/...`；环境变量前缀切换为 `KITH_*`，上下文标记切换为 `kith-context`；`cordis.patch.yml`、类型声明文件（`types/kith-*.d.ts`、`src/modules/kith.d.ts`）与前端页面（`KithPage.tsx`、`localStorage` 键 `kith.*`）全面对齐。
- **双语文档、架构 SVG 与 UI 基线重建**：更新 `README.md`、`README_EN.md`（修正 `dsh plugin --profile desktop add ...` 在线直装与离线安装命令）及全仓现役文档；重绘 `assets/platform-banner.svg` 与 `assets/platform-architecture.svg`；重拍全量 `docs/ui-baseline/` 与 `docs/screenshots/`（26 页 + 25 页 × 3 态 + 深浅色 + 窄屏）。
- **发布校验升级**：`scripts/verify-release.mjs` 精确匹配 `dsh-kith-${version}.tgz` 并兼容 `dsh-kith-latest.tgz` 固定名别名。

## 2.1.0

### 2.1.0（Kith 独立品牌正式版）
- **独立品牌更名（`Kith` / `dsh-kith`）**：项目彻底独立更名为 **Kith**，npm/DSH 插件包名切换为 `dsh-kith`，GitHub 仓库迁至 `Geng-zy/kith-mac`。

## 2.0.0（正式版）
- **多平台 8 渠道按需接入与 L2 能力矩阵**：Node 24 原生 Clean-Room 实现 **QQ（OneBot v11）**、**Telegram**、**飞书 / Lark**、**QQ 官方 Bot**、**钉钉**、**企业微信**、**微信 ClawBot**（`core.qr` 扫码登录与 `0o600` 凭据隔离）与 **通用 Bridge**；在 15 项基础 `caps` 上扩展 L2 能力矩阵（`features`/`can`/`require`）与跨平台标准工具名（`draw_image`/`song_cover`/`generate_video`/`group_admin`），并推出按需「`+ 添加平台`」动态侧边栏导航，支持移除平台同步清零凭据与隐私数据。
- **React TSX + Porcelain/Obsidian 新工作台**：前端全面迁移至 `client/src/` 严格 TypeScript + React TSX + 现代 CSS（`esbuild` 单文件打包为 `client/client.js`），基于 Porcelain / Obsidian + Deep Sea Teal 视觉规范重设计桌面工作台，支持明/暗双主题、桌面窄窗/宽屏响应式、`⌥ K` 全局检索、合并 OneBot 连接与 QQ 空间的统一 QQ 页，以及所有破坏性操作的页内二次确认。
- **全仓严格 TypeScript 与零循环 DAG 架构**：后端 `src/` 启用严格 `checkJs` / `strict` / `noImplicitAny`，前端启用严格 `tsconfig.client.json`，全仓保持 `0 any`、`0 @ts-*` 抑制、`oxlint` 0 告警/0 错误、`dependency-cruiser` 0 循环 0 违例；`fetch_file.py` 迁至 Node 24 原生 `fetch-file.js`，完成 `hub.js` 等大文件深模块拆分，`package.json` 维持零运行时 `dependencies`。
- **Bilibili、视频理解/生成、语音与提醒能力**：新增内置 `bili` 模块（`core.qr` 扫码、WBI 签名、防风控自动暂停、弹幕/字幕/热评提取与分页相册）、`video-understand` 三级视频理解（原生字幕 → 音轨 ASR → 托管 FFmpeg 抽帧 VLM + 哈希缓存）、多后端生视频 `video`（local / MiniMax Hailuo / 通用异步 HTTP + 确认门控）；新增 **豆包 v3 / 火山引擎** 与 **Fish Audio** 多 Key 池语音合成、10 分钟高熵绑定码跨平台身份关联、`set_reminder` / `close_reminder` 显式提醒，以及 Apple Silicon 托管 FFmpeg 与统一 `~/Aurabot/cache/{uv,hf}` 环境瘦身。
- **SQLite Schema v4 与检索性能**：心智数据库升级至 **Schema v4**（开启 `foreign_keys = ON`、`cache_size = -16000`、`temp_store = MEMORY`；新增部分表达式索引、FTS5 全文检索路由、`json_each` 批量取回、嵌套 `SAVEPOINT` + 向量缓存 LIFO 回滚、停机/快照 `WAL TRUNCATE` 检查点，以及 180 天 `perception` 可配留存裁剪）。
- **24/7 长跑稳定性、凭据加固与 TTS 语音清洗**：新增日志单文件/目录总上限轮转、`writeFileDurable` 原子 `fsync` 落盘与逐行容错 JSONL、Webhook ±5 分钟防重放与 SSRF 阻断、`0o600` 凭据隔离、全路径脱敏及面板 `usePolling` / 根级 `ErrorBoundary`；加固 `cleanSpeechForTts()`，剥离 `[CQ:...]`、`<at ...>` 标签、纯数字 QQ 号/平台 ID、`@all` 与括号附带账号后缀，保留自然昵称与邮箱地址。
- **兼容性清理、双语文档与新版 UI 基线**：彻底移除 `dsh-purge` 专属兼容；全面翻新双语 README、架构 SVG、使用手册、模块 API 与实现文档；重建 `2.0.0` 新版 UI 基线（28 页 + 78 态）并精简 `.tgz` 发布白名单。

## 1.7.50

### 修复：`check-syntax` 在缺目录时拿堆栈当结论（T5 补测试时发现）

- 原来的写法是 `try { entries = walk(join(ROOT, folder)) } catch { continue }` —— `walk` 是生成器，
  **创建时不抛错、遍历时才抛**，所以 `client/`、`test/` 这类目录不存在时（安装包里没有 `test/`、
  临时树里没有 `client/`）会直接打出 ENOENT 堆栈，而不是「跳过这个目录、继续检查其它」。
- 改成先 `existsSync` 判断再遍历；缺目录静默跳过。`npm run check` 在安装包里因此不再炸。
- 发现方式：给四个发布链路脚本补 smoke 测试时，第一个用例就是在临时树里造坏文件，顺手暴露了这条。
  这与 1.7.42 那次「try/catch 包错位置」是同一类问题 —— 生成器、Promise、异步回调都不能用同步 try 兜。
- 测试：`test/scripts-smoke.test.js` 11 条（四个脚本）；全量 1844 通过；语法 690 文件；oxlint 0 error。

## 1.7.49

### 重构：审批/提问上报从组合根拆出（验收 R3 第十四刀）＋ 三处自查回归

- `src/host.js` 666 → **588 行**：审批/提问上报拆成两个小模块 ——
  `src/host/notice-compose.js`（44 行：按 sessionId 反查工作区、把审批/提问写成 facts 交给她用自己的话说，带 10 秒节流）与
  `src/host/notice-handlers.js`（52 行：`notifyApproval` / `noticeQuestion`，只上报不代答）。
- **同批自查修掉三处**（都由「抽出后先直接调用」和 e2e 当场抓到）：
  1. `noticeCompose` 里仍引用 host 作用域的 `hub` → 改为显式注入；
  2. `notifyApproval` 里仍引用 host 的活配置 `cfg` → 改为 `getConfig()`（否则审批上报会被静默挡掉）；
  3. 两个新模块的 import 忘了加进 `src/host.js` → e2e 110 条直接 `createNoticeComposer is not defined`。
- 直接调用验证：`workspaceOfSession → /Users/x/proj`、`noticeCompose` 首轮 true/次轮节流 false、
  handlers 产生 `approval` 与 `question` 两条入队 + `cancel` 一条撤销、试运行下不产生事件。
- 回归：1783 个测试通过；e2e 110 条单独复核；语法 686 文件；oxlint 0 error；清单 495 文件（+2）/ 0 待审。

## 1.7.48

### 重构：面板调试对话摘出（验收 R3 第十三刀）＋ 又一次自己造的初始化顺序回归

- `src/chat/hub.js` 1249 → **1229 行**：`debugSay` 搬到 `src/chat/debug-say.js`（35 行，工厂注入依赖）；
  `debugWaiters` 表仍留在 hub（卸载时要清），由调用方传入。
- **回归（同批自查发现并修好）**：我按惯例在 `debugWaiters` 声明处直接构造工厂，但工厂参数里的
  `isBusy` / `pushToSession` 在 hub 里**更靠后才初始化** → 模块初始化就踩 TDZ，e2e **110 条全部在 100ms 内失败**。
  修法：改成惰性构造（首次调用时才创建），并在注释里写明原因。
- 验证顺序也补强：拆完先直接调用 `debugSay`（未开调试 / 未填 QQ / 空文本 / 正常四条路径），再跑 e2e 与全量。
- 回归：1783 个测试通过；e2e 110 条单独复核；语法 684 文件；oxlint 0 error；清单 493 文件（+1）/ 0 待审。

## 1.7.47

### 重构：贴表情从会话中枢摘出（验收 R3 第十二刀）

- `src/chat/hub.js` 1292 → **1249 行**：`maybeReact` 整块（含 `REACT_POOL`）搬到 `src/chat/react-sticker.js`（53 行）。
- 闸门顺序原样保留：总开关 → 试运行只记日志 → 贴表情开关 → 概率（受她此刻心情/意愿缩放）→ 每小时上限 →
  渠道是否支持 + 有没有这个表情 → **编号超过三位就跳过**（NapCat 会当码点送，QQ 收下但不渲染，贴出来是空白）→ 记进她的经历。
- **直接调用验证四条路径**（延续上一批的固定动作）：总开关关 → 0 次调用、试运行 → 0 次、正常 → 1 次、无 `messageId` → 仍 0 次新增。
- 回归：1783 个测试通过；e2e 110 条单独复核；语法 683 文件；oxlint 0 error；清单 492 文件（+1）/ 0 待审。
- 审计对 `hub.js` 仍记 **split**；并在证据里写明 `dispose`（~50 行，与 40 个局部量耦合）刻意不抽的理由。

## 1.7.46

### 重构：会话/轮次归属判定独立成模块（验收 R3 第十一刀）

- `src/chat/hub.js` 1340 → **1292 行**：六个纯查询（`ownerPrivateChat` / `turnHasOwner` / `turnSenders` /
  `turnSendersAllOwner` / `chatOfSession` / `isOwnedSession`）搬到 `src/chat/session-ownership.js`（61 行，
  `createSessionOwnership(...)` 工厂，依赖注入）。
- 这一刀按上一批的教训执行：**抽出后先直接调用**新函数验证（`ownerPrivateChat('s1') → true`、
  `turnSenders → ["1"]`、`chatOfSession → private:1`、`isOwnedSession → true`），再跑 e2e（110 条）与全量。
- 回归：1783 个测试通过；e2e 110 条单独复核通过；语法 682 文件；oxlint 0 error；清单 491 文件（+1）/ 0 待审。
- 审计对 `hub.js` 仍记 **split**（已落五刀，剩余编排名主体：会话创建与恢复、引用消息、子智能体委派、发送落盘、注意力接线、dispose）。

## 1.7.45

### 重构：上下文备注从会话中枢摘出（验收 R3 第十刀）＋ 一次自我抓出的严重回归

- `src/chat/hub.js` 1350 → **1340 行**：`applyContextNotes` 搬到 `src/chat/context-notes.js`（20 行）——
  交给她之前补两段读后即删的备注（这个聊天刚发生的事、她之前在别处安排在这里发过的话），外加「管理员正在叫你」的回应要求。
- **严重回归（同一批内自查发现并修好）**：抽出的函数体里仍写着 `chat.chatId`（原文语境是 hub 的 `chat` 参数），
  新模块里只有 `chatId` → 每次 `pushToSession` 都抛 `ReferenceError: chat is not defined`，
  **所有私聊/群聊回复全部停摆**。表现是 e2e 21 条超时（45s），而不是报错 —— 最容易被误当成「跑得慢」。
  修法：`chat.chatId` → `chatId`，并用 `applyContextNotes` 直接单测确认（4 段内容、两个表读后即清）。
- 教训写进流程：**拆分后先单独调用一次新函数**（或在测试里直接 import），不要只靠「全量测试绿了」；
  这次全量确实红了，但红的是超时，容易误判。
- 回归：1783 个测试通过（e2e 110 条单独复核通过）；语法 681 文件；oxlint 0 error；清单 490 文件（+1）/ 0 待审。

## 1.7.44

### 重构：图片准入从会话中枢摘出（验收 R3 第九刀）

- `src/chat/hub.js` 1372 → **1350 行**：`admit(content)` 整块搬到 `src/chat/image-admission.js`（31 行）。
- 策略原样保留：先交给 DSH 的 attachments 服务校验；`TOO_MANY_IMAGES` / `IMAGES_TOO_LARGE` 时**只留第一张**继续这一轮
  并补一句说明；其余失败降级为「这次的 N 张图片未能交给你查看」。目的是不让整轮请求被拒（那样她一个字都回不了）。
- 依赖收得很窄：`optionalService` / `withoutImageBlocks` / `log` / `redact` 四个，不碰会话状态。
- 回归：1783 个测试通过；语法 680 文件；oxlint 0 error；清单 489 文件（+1）/ 0 待审。
- 审计对 `hub.js` 仍记 **split**（已落三刀，剩余编排主体），不假装做完。

## 1.7.43

### 重构：会话中枢先摘两刀（typing 心跳、补历史）（验收 R3 第七、八刀）

| 块 | 行数 | 搬到 | 说明 |
|---|---|---|---|
| 「对方正在输入」心跳 | 22 | `src/chat/typing-indicator.js`（34 行） | 私聊/开启/非试运行且渠道支持 typing 时每 15 秒 ping、最长 6 分钟；新增 `stopAll()` 供卸载统一停表 |
| 新会话补历史 | 53 | `src/chat/history-seed.js`（66 行） | 先接管心智记忆（`carryOver`）再按需拉渠道历史（最多 50、默认 20），带并发去重与失败重试标记；新增 `reset()` 供卸载清表 |

- `src/chat/hub.js` 1434 → **1372 行**。两刀都保持原调用点签名（`startTyping` / `stopTyping` / `seedHistoryOnce` 由薄委托承接），
  卸载路径从「遍历 Map 逐个清」改为「委托对象自己 `stopAll` / `reset`」。
- 审计对 `hub.js` 仍记 **split**（它还是全仓第二大文件），并在证据里写明已落两刀、剩余编排主体待继续 —— 不假装做完了。
- 回归：1783 个测试通过（两刀各跑一次全量）；语法 679 文件；oxlint 0 error；清单 488 文件（+2）/ 0 待审。

## 1.7.42

### 重构：出站文本清洗与回复解析分开（验收 R3 第六刀）

- `src/chat/reply.js` 576 → **195 行**：清洗部分（`stripMarkdown` / `stripModelArtifacts` / `stripToolText` /
  `cleanOutboundText` / `cleanOutboundSegments` / `capOutboundText`，含工具调用范围识别与提示词泄漏判定）
  搬到 `src/chat/outbound-clean.js`（390 行）；reply.js 只留解析与投递（`parseReply` / `splitLines` / `itemsToLine` /
  `deliveredItems` / `wantsVoice` / `bubbleDelay`）。
- 清洗接口从 reply.js 原样 re-export：`hub.js`、`chat-log.js`、`mind-adapter` 的 import 一行都不用改。
- 拆分中被测试抓到两处漏 import（`currentPromptSources` 等四个 leak-guard 入口、`codeFences`），
  补在各自真正需要的一侧；`codeRanges` / `insideCode` 也随解析侧需要改为导出。
- 回归：1783 个测试通过（含 reply 专项 30 条、e2e、send-fallback）；语法 677 文件；oxlint 0 error；
  清单 486 文件（+1）/ 0 待审。仓库层面 split/merge 只剩 **2 项**（`host.js`、`chat/hub.js`）。

## 1.7.41

### 重构：「偷表情」从入站主流程挪出去（验收 R3 第五刀）

- `src/chat/on-message.js` 320 → **307 行**：「看到别人发的表情要不要收」整块（按 `collectMode` 的
  auto 全收 / ask 她挑 / owner 只听管理员）搬到 `src/chat/sticker-collect.js`（28 行，`collectStickers(...)`），
  主流程只留一行 `const stickerPick = allowed.allowed ? collectStickers({...}) : 0`。
- 语义逐条对照过：`allowed.allowed` 与 `cfg.stickers.collect`/`fromGroups`/`fromPrivate` 三重门、auto 的异步 collect
  （失败只 `log.debug`）、ask 的 `stickerStash.remember` 编号、owner 模式下非管理员静默清零，全部原样保留。
- 剩余可拆点写进审计：群聊接话决策约 100 行，和 26 个局部量（`addressed`/`mode`/`groupEntry`…）耦合，留待单独一刀。
- 回归：1783 个测试通过；语法 676 文件；oxlint 0 error；清单 485 文件（+1）/ 0 待审。

## 1.7.40

### 重构：调试会话从挂载模块独立出去（验收 R3 第四刀）

- `src/chat/mount.js` 199 → **167 行**：调试会话的创建与首次开场白搬到 `src/chat/mount-debug.js`（45 行，
  `createDebugSession(...)` 工厂），挂载模块只剩 `mount` / `unmount` 与工具作用域。
- **拆分时踩到一个真 bug 并修好**：生成的工厂漏了 `return ensureDebugSession`，于是
  `hub.ensureDebugSession` 变成 `undefined` ——「新建调试会话」按钮会直接报 `is not a function`。
  `test/session-mode.test.js` 抓到（`api.hub.ensureDebugSession is not a function`），
  并在该用例开头补了一条前置断言 `typeof api.hub.ensureDebugSession === 'function'` 长期钉住。
- 验证路径也记下：这个函数由 `/aurabot/api/debug/session` 调用，还挂在 `host/panel-save.js` 的保存流程与
  `host.js` 的启动检查上，三处都依赖它存在。
- 回归：1783 个测试通过；语法 675 文件；oxlint 0 error；清单 484 文件（+1）/ 0 待审。

## 1.7.39

### 重构：用量计费与危险命令切分各自独立（验收 R3 第二、三刀）

| 文件 | 行数 | 拆法 |
|---|---|---|
| `src/core/usage.js` | 407 → **234** | 价目表 / 模型匹配 / `priceOf` / `costOf` / 工具→模块映射 → `src/core/usage-pricing.js`（196 行）；本文件只留落盘、裁剪、`initUsage`/`recordUsage`、聚合与 `usageReport` |
| `src/security/danger-rules.js` | 413 → **355** | 命令串切分（`TOKEN_RE`/`unquote`/`baseName`/`splitSegments`/前缀词与参数标志表）→ `src/security/danger-parse.js`（64 行）；本文件只留规则表与 `isDangerousCommand` |

- 两个模块的对外接口都用 re-export 保持：`host.js`、`hub.js`、`usage-accounting` 与全部危险命令测试零改动。
- 拆分中的真问题（都由测试当场发现）：`file`/`dayKey` 被误搬到 pricing 模块、`state`/`saveTimer` 一起被带走、
  `pricing`/`holidays` 的私有三处引用。现改为：可变状态留在 `usage.js`，价目与节假日用 `setPricing()` 注入，
  `usageReport` 的币种取注入时记下的那份。
- 回归：1783 个测试通过；语法 674 文件；oxlint 0 error；清单 483 文件 / 0 待审。

## 1.7.38

### 重构：persona 路由并入杂项、图片边界并入文件策略（验收 R3 第一刀）

- `src/features/persona-routes.js`（58 行）并入 `misc-routes.js`（330 行，9 组端点的唯一入口）；
  `src/host/routes.js` 145 → **141 行**；`features/` 只剩 26 个文件，其中已无单独的路由碎片。
- `src/chat/image-policy.js`（17 行）并入 `src/chat/file-policy.js`（59 行）：`localImageBlocked` 与 `insideRoots`/`fileRootsOf`
  同域，`hub.js` 改为从 file-policy 引入。仓库 split/merge 由 9 项降到 **7 项**。
- 过程中修掉两个真错误：`misc-routes.js` 里 persona 函数体第一次没插进去（锚点已被上一刀改名）导致
  `registerPersonaRoutes is not defined`、路由表少一半且 fixture 挂住；`file-policy.js` 并入后漏了
  `fileURLToPath` 的 import（oxlint 的 no-undef 抓到，0 error 变 1 error）。
- 回归：1783 个测试通过；语法 672 文件；oxlint 0 error；清单 481 文件（-2）/ 0 待审。

## 1.7.37

### 重构：features 区收尾 —— 平台/会话并入杂项、贴纸哈希归位、codex-auth 拆纯函数（验收 R2 第四刀）

| 项 | 变化 |
|---|---|
| `platform-routes.js`(21) + `session-routes.js`(25) | 并入 `misc-routes.js`（8 组端点，266 行），`host/routes.js` 148 → **145 行** |
| `sticker-hash.js`(42) | 并入唯一消费方 `stickers.js`（含 dHash/dHashDistance/toWebP），删掉自引用 import 后测试 26 条全绿 |
| `codex-auth.js`(353) | **拆成三份**：`codex-pkce.js`（35 行：PKCE/授权 URL/REDIRECT_URI）、`codex-jwt.js`（31 行：JWT 解码与 accountId/email）、`codex-auth.js`（306 行：回调服务与换票刷新）。**导出面保持**：旧名字从新文件再导出，调用方与测试零改动 |
| 模块清单 | `src/modules/imagegen/index.js` 的 `files` 同步补上两份新文件 |
- `features/` 目录 28 → **26** 个文件；仓库层面 split/merge 由 26 项降到 **9 项**（chat 5 / host 1 / core 1 / security 1 / persona-routes 1）。
- 过程中修掉三个拆分引起的真实错误：`codex-pkce.js` 缺 `crypto` 与 `CLIENT_ID`、`REDIRECT_URI` 两边各写一份（现由 pkce 模块导出、auth 引用）、
  `stickers.js` 因并入后仍有自引用 import 而重复声明 `dHash`。
- 回归：1783 个测试通过；语法 674 文件；oxlint 0 error；清单 483 文件（-2）/ 0 待审。

## 1.7.36

### 重构：面板核心两份路由并成一份（验收 R2 第三刀）

- `panel-core-routes.js`（40 行）与 `panel-misc-routes.js`（53 行）同源（都是「面板自身的接口」），合并为
  `src/features/panel-routes.js`（117 行，2 个注册函数 + 统一入口 `registerPanelRoutes`）。
- `src/host/routes.js` 从 2 条 import + 2 处调用变成各 1；153 → **148 行**；`features/` 29 → **28** 个文件。
- 仍然按原文块逐字替换，`host-routes` fixture 首次即通过（96 条不变）。
- 回归：1783 个测试通过；语法 675 文件；oxlint 0 error；清单 484 文件（-1）/ 0 待审。

## 1.7.35

### 重构：六份杂项路由并成一份（验收 R2 第二刀）

- `src/features/{avatar,faces,local,notice,debug,bridge}-routes.js`（19–50 行各一）合并为
  `src/features/misc-routes.js`（217 行，6 个注册函数 + 统一入口 `registerMiscRoutes`）。
- `src/host/routes.js` 从 6 条 import + 6 处调用变成各 1 条；172 → **153 行**；`features/` 34 → **29** 个文件。
- 与第一刀不同，这次**没有**出现误删：所有替换都按原文块逐字匹配（上一刀按行删导致 model/persona 两处被吞，
  fixture 当场抓到），改完第一次跑 fixture 就 96 条一致。
- 回归：1783 个测试通过；语法 676 文件；oxlint 0 error；清单 485 文件（-5）/ 0 待审。

## 1.7.34

### 重构：五份心智路由并成一份（验收 R2 第一刀）

- `src/features/{mind-memory,mind-settings,mind-live,mind-people,mind-self}-routes.js`（46–124 行各一）合并为
  `src/features/mind-routes.js`（466 行，5 个注册函数 + 统一入口 `registerMindRoutes`）。
- `src/host/routes.js` 从 5 条 import + 5 处调用变成 1 条 import + 1 处调用（172 → 165 行）；
  `features/` 目录 38 → 34 个文件。
- 注册顺序与拆分前一致（记忆 → 设置 → 她现在 → 关系 → 人格与自我），路由表由
  `test/host-routes.test.js` + `test/fixtures/host-routes.json` 逐条比对，**合并前后完全一致**。
- 过程中踩到一个真问题并修好：第一次用「按行删调用」的脚本把 `registerModelRoutes` 和 `registerPersonaRoutes`
  一起删了（路由表少 4 条，fixture 当场报出来）；改成「精确匹配原文块」重做后 96 条路由一条不差。
- 回归：1783 个测试通过；语法 681 文件；oxlint 0 error；清单 490 文件（-4）/ 0 待审。

## 1.7.33

### 重构：最后三处共享格式化归位，R1（client 23 项）收尾

| 文件 | 行数 | 搬走的东西 → 新家 |
|---|---|---|
| `mindNow.js` | 78 → **69** | `MIND_KIND` / `MIND_LEVEL` / `mindDay`（**被 mindMemory / mindPeople / mindSelf / mindVersions 共用**）→ 新 `mindFormat.js`（11 行） |
| `localApi.js` | 61 → **50** | `MOD_STATE`（模块运行态判定）→ `moduleRow.js`（唯一使用方） |
| `voiceImport.js` | 68 → **66** | `fmtBytes` / `fmtDur` → `song.js`（被它和合并后的安装进度条共用） |

- **R1 完成**：`client/` 的 23 项 split/merge 判决全部落地，`docs/repo-audit/client.json` 里已无 split/merge。
- 每次都用「新旧 `client.js` 行多重集」比对：本轮旧独有 **0**、新独有 3 行（搬动说明注释）。
- 叠加：`client-build`/`panel-*`/`module-copy` 22 条、全量 1783 条、`ui-shot` 全绿。
- 回归：1783 个测试通过；语法 685 文件；oxlint 0 error；清单 494 文件（+1）/ 0 待审。
- 仓库层面剩余 26 项 split/merge 全在非 client 区（features 18 / chat 5 / host 1 / core 1 / security 1），按 R2–R3 继续。

## 1.7.32

### 修复：1.7.31 的清单里还列着已删除的 5 个片段

- 现象：1.7.31 的 CI 两个平台都在 `Inventory artifact is up to date` 红：清单里仍列着
  `asrStatus.js` / `commandList.js` / `installProgress.js` / `paintCell.js` / `voiceSongModel.js`（「合并 23」应为 18）。
- 根因：我在**删除文件之后、`git add` 之前**跑了 `repo-inventory --write`。清单基于 `git ls-files`（索引）生成，
  那时 5 个片段还在索引里，于是被照旧列出；提交后索引更新，CI 再生成就少了 5 行 → 判过期。
- 修复：按正确顺序重生成 —— **先 `git add -A`（让删除进索引）→ 再 `npm run inventory` → 再提交**。
  这条顺序写进本段，避免下次再踩。
- 回归：1783 个测试通过；语法 684 文件；oxlint 0 error；清单「合并」由 23 修正为 18，待审 0。

## 1.7.31

### 重构：五个「只被一个文件引用」的片段合并回调用点（验收 R1 第八刀）

| 被合并的片段 | 行数 | 并入 |
|---|---|---|
| `asrStatus.js` | 12 | `asr.js`（phase 文案不再两处维护） |
| `commandList.js` | 10 | `access.js`（与 `qq-commands` 锚点同文件） |
| `installProgress.js` | 20 | `song.js`（`SONG_PARTS` 归位，消掉 installProgress → voiceImport 的反向依赖） |
| `paintCell.js` | 10 | `paintGallery.js` |
| `voiceSongModel.js` | 14 | `voice.js` |

- 片段数 **121 → 116**；`test/client-build.test.js` 的片段下限契约由 `≥100` 调到 `≥95`（审计早已标注这是「契约变更，必须同批提交」）。
- **等价性**：新旧 `client.js` 行多重集 —— 旧独有 **0**、新独有 5 行（每条合并加的说明注释）。
- 再叠加：`client-build` 1 条 + `panel-*`/`module-copy` 21 条、全量 1783 条、`ui-shot` 全绿。
- 审计同步：五条判决标记为「已执行合并」并写明并入点与片段数变化；五个消费者文件补一句现状说明。
- 回归：1783 个测试通过；语法 684 文件；oxlint 0 error；清单 493 文件（-5）/ 0 待审。

## 1.7.30

### 重构：页面级四处常量归位，解开唯一的分片循环依赖（验收 R1 第七刀）

| 文件 | 行数 | 搬走的东西 → 新家 |
|---|---|---|
| `logs.js` | 27 → **26** | `WIZ_STEPS`（向导 4 步名）→ `wizard.js` |
| `diary.js` | 56 → **55** | `SOCIAL_KIND` → `qzoneSocial.js`（**全仓唯一的片段级循环依赖 diary ↔ qzoneSocial 消失**） |
| `stickerCell.js` | 42 → **34** | `AUDIENCE_OPTIONS`/`AUDIENCE_LABEL` → 新 `audience.js`（表情单元、diary、diaryAudience 三处共用） |
| `avatarCard.js` | 41 → **16** | 人格分节格式库（正则/建议标题/配色/序号/拆分拼装/autoRows）→ 新 `personaFormat.js` |

- 两个新文件都有明确归属：`audience.js`（9 行，可见范围常量）与 `personaFormat.js`（27 行，人格卡分节格式）。
- **等价性**：新旧 `client.js` 行多重集 —— 旧独有 **0**，新独有 5 行（都是搬动时加的说明注释）。
- 再叠加：`client-build`/`panel-mind`/`module-copy` 16 条、全量 1783 条、`ui-shot` 全绿。
- 审计同步：四条判决由 split 改 keep 并写明「现在只剩什么」，新增两条。
- 回归：1783 个测试通过；语法 689 文件；oxlint 0 error；清单 498 文件（+2）/ 0 待审。

## 1.7.29

### 修复：文档里出现旧角色称呼（1.7.28 的措辞回归）

- 回归：1.7.28 的标题和验收记录用了表示「拥有者」的那个旧称呼，命中了 `test/wording.test.js` 的禁用词
  —— CI 两个平台都红（本地跑全量时也红，我先修了才发现 CI 同样红）。
- 修复：改成「送回各自的消费方」，`CHANGELOG.md` 与 `docs/ACCEPTANCE-LOG.md` 都改到位；
  同时把 1.7.28 的 Release 说明也改掉（发布说明对外可见，同样不该出现旧称呼）。
- 教训：这个措辞闸门是**有效的**——它拦住的正是我自己顺手写的比喻。
- 回归：1783 个测试通过；语法 687 文件；oxlint 0 error；清单 0 待审。

## 1.7.28

### 重构：把六个「塞错地方」的常量送回各自的消费方（验收 R1 第六刀）

审计对这批小文件的判决都是 split，实际问题是**常量寄住在错的文件里**，不是组件太大：

| 常量 | 原来住在 | 搬到 | 谁在用 |
|---|---|---|---|
| `TUTORIAL_URL` | simulate.js（43 行） | moduleTutorial.js（19 行） | 只有 moduleTutorial |
| `CAP_LABEL` / `CATEGORY_LABEL` / `capText` | moduleTutorial.js | market.js | 只有 market |
| `QFACE_IMG` | choices.js（7 行） | faceMapCard.js | 只有 faceMapCard |
| `nextSelectId` | btn.js（14 行） | select.js | select 自己的 `++` |
| `runMode` | featureFinder.js（83 行） | clientUtils.js（新，4 行） | overview + runControls |
| `personaDraftKey` | aiButton.js（9 行） | clientUtils.js | persona |

- 新文件 `client/parts/clientUtils.js`（4 行）只放「到处都要、但谁都不该拥有」的小工具，避免再造一个杂物抽屉。
- **等价性**：新旧 `client/client.js` 行多重集 —— 旧独有 **0**，新独有 3 行（都是搬动时加的说明注释）。
- 再叠加：`client-build`/`panel-mind`/`module-copy`/`client-css` 18 条、全量 1783 条、`ui-shot` 全绿。
- 审计同步：六条判决由 split 改 keep 并写明「现在只剩什么」，新增 `clientUtils.js` 条目。
- 回归：1783 个测试通过；语法 687 文件；oxlint 0 error；清单 496 文件（+1）/ 0 待审。

## 1.7.27

### 重构：`modOff.js` 里其实是三样东西（验收 R1 第五刀）＋ 发布校验补漏

- `client/parts/modOff.js` 28 → **8 行**：原文件住着 ModOff 空态、`TabBoundary` 错误边界、`copy()` 剪贴板助手，
  彼此无关。按职责拆到：
  - `client/parts/tabBoundary.js`（15 行）：一页渲染出错只坏这一页，带「回到概览 / 再试一次」并复位记住的页签；
  - `client/parts/copyText.js`（4 行）：`copy(text, toast, msg)`，被 `faceMapCard`、`moduleRow`（两处）、
    `moduleTutorial`、`modules` 共用。
  顺手删掉一句指向 `updateNotes.js` 的悬空注释。
- **发布校验补漏**：1.7.26 的 Release 一度「建出来但没有附件」——`gh release create … | tail -1 && break` 把失败吞了，
  而当时的校验只按验收记录比对（记录里还没有这一版），于是静默通过。现在 `verify-release.mjs` 会直接问远端
  「最新 tag 的 Release 有没有附件、摘要对不对」，没有就判失败；`test/ci-workflow.test.js` 加断言钉住。
- 回归：1783 个测试通过（+1）；语法 686 文件；oxlint 0 error；清单 495 文件（+2）/ 0 待审。

## 1.7.26

### 重构：面板「页面模型」抽成纯函数（验收 R1 第四刀）

- `client/parts/aurabotPage.js` 213 → **193 行**：把「哪些自定义面板算数 / 挂到哪一页 / 扩展页签 / 分组 /
  当前页与正文组件 / 按页脏标记」整块派生逻辑抽成 `client/parts/pageModel.js`（27 行纯函数）。
- 页面壳只留 hooks、save、事件与渲染树。剩下的 toast 与保存流程和组件状态耦合太紧，本刀不动。
- **新增 4 条不启 React 的直接断言**（`test/client-page-model.test.js`）：挂载与扩展组归属、builtin/user 面板判定、
  正文组件选择与未知页签回落、脏标记四种情形（含扩展页按整块 `ext` 比较）。
- 写测试时撞到两个真实约束并纠正了预期：`moduleSearchText` 只拼 `description` + `settings.label`（不含 name）；
  vm 里造出的数组属另一个 realm，`deepStrictEqual` 会因原型不同判不等，得先摊平到本 realm。
- 回归：1782 个测试通过（+4）；语法 684 文件；oxlint 0 error；清单 493 文件（+1）/ 0 待审。

## 1.7.25

### 重构：`wizard.js` 只留向导本体（验收 R1 第三刀）

- 发现：87 行里尾部 18 行其实是**面板路由元数据**（`TAB_CONTENT` / `TAB_KEYS` / `moduleSearchText`），
  和设置向导毫无关系 —— 只是历史上顺手塞在这里。
- 拆分：这三份搬到 `client/parts/zzTabMeta.js`（18 行）。`zz` 前缀让它在构建时排最后：它在模块求值期就要
  引用 `Overview`/`MindNow` 等组件，必须晚于所有页面片段。
- `wizard.js` 现在 70 行，只放向导本身：4 步步骤表驱动（QQ 号 → 接网关 → 核对机器人号 → 上线方式）、
  `localStorage` 记住步号、QQ 号正则校验、「使用现有连接」与「完成」两条收尾路径。
- **等价性证明**：新旧 `client/client.js` 行多重集只差注释（旧独有 1 行、新独有 3 行注释），逻辑零变化。
  再叠加：`ui-navigation`/`panel-*` 22 条、全量 1778 条、`ui-shot` 全绿。
- 审计同步：`wizard.js` 由 split → keep（写明现在只放什么），新增 `zzTabMeta.js` 条目。
- 回归：1778 个测试通过；语法 682 文件；oxlint 0 error；清单 492 文件（+1）/ 0 待审。

## 1.7.24

### 重构：`navigation.js` 138 行拆成三份（验收 R1 第二刀）

- 拆法：`navData.js`（86 行：`NAV_GROUPS` + 派生的 `TABS` + `FIND_SECTIONS`）、`navIcons.js`（40 行：
  `ICONS` 内联 SVG 兜底 + `ICON_COMPONENTS` 宿主图标名）、`navigation.js`（12 行：`modOn`/`visibleTabs`/`navIcon`/
  `unsavedDot`/`pageNavId`）。
- 求值顺序：文件名排序 `navData < navIcons < navigation`，依赖先于使用方求值；`navIcon` 仍然是「有宿主 primitives
  图标就用宿主，没有就用内联 SVG」这套行为，没改。
- **等价性证明**：新旧 `client/client.js` 行多重集比对 —— 旧独有 **0**、新独有 **0**（这次连注释都没多）。
  再叠加：`ui-navigation`/`panel-*` 22 条、全量 1778 条、`ui-shot`（28 页 + 29 页 × 3 态 + 深浅色 + 窄屏）全绿。
- 审计同步：`navigation.js` 由 split → keep（写明三份分工与顺序理由），新增两份条目。
- 回归：1778 个测试通过；语法 681 文件；oxlint 0 error；清单 491 文件（+2）/ 0 待审。

## 1.7.23

### 重构：`client.template.js` 从 280 行降到 51 行（验收 R1 第一刀）

- 现状：模板 280 行里 **145 行是空行**、89 行是常量与小工具，真正属于模板的只有 loader 头和导出。
- 拆分：常量与共享小工具搬进新文件 `client/parts/00util.js`（88 行）。命名 `00util` 保证构建时**排在最前**，
  先于 `0tokens.js` 与所有页面片段，因此任何片段在模块求值期使用这些符号都安全。
- 模板只剩：`__ModuleLoader__.load` 包装 + `require('react')`/hooks 解构 + `@include parts` + 五个导出（51 行）。
- **等价性证明**（不只跑绿）：把新旧 `client/client.js` 去空行、去缩进后做行多重集比对 —— 旧行 100% 出现在新包里，
  仅新增一行指路注释。再叠加：client/panel/ui 测试 32 条、全量 1778 条、`ui-shot`（28 页 + 29 页 × 3 态 + 深浅色 + 窄屏）全绿。
- 审计同步：`client.template.js` 从 split 改 keep 并写明拆分位置；新增 `client/parts/00util.js` 条目。
- 回归：1778 个测试通过；语法 679 文件；oxlint 0 error；清单 489 文件（+1）/ 0 待审。

## 1.7.22

### 测试：渠道三处契约从 0 覆盖到有回归网（验收 T1）

- 补齐 `test/channels-contract.test.js`（11 条），覆盖此前「0 个测试」的三处契约：
  - `src/channels/adapter-facade.js`：`sessionChatId` 五种输入、缺 transport 直接抛错、生命周期与收发都转给
    transport（`run`/`start` 各自调用）、`sendBySession` 默认与自定义映射、缺省 `meta` 与非契约键整表旁挂；
  - `src/channels/qq/contract.js`：能力表恰好 15 项且 `Object.isFrozen`、典型能力为 true、`qqTarget` 四种输入
    （含别的平台与乱写）、`qqChat` 双向拼装；
  - `src/channels/qq/face-table.js`（+ `faces.js`）：≥300 条、编号纯数字且唯一、名字无前缀斜杠、`hide` 只能 0/1、
    保留老表情、同名优先非隐藏、`buildFaceIndex` 别名/超表情优先规则、`textToSegments` 转段与空白段处理。
- **变异验证**（证明这批断言真能挡回归）：群 chatId 格式改错 → 5 条红；`faces` 能力位改 false → 3 条红；
  「微笑」名字加前缀斜杠 → 5 条红；恢复后 11 条全绿。
- 审计证据同步：三条记录的 `evidence` 从「0 个测试」改成指向新测试与变异结论；清单「测试引用」列 0 → 1。
- 回归：全量 **1778 passed / 0 failed**（新文件单跑 11 条）；语法 678 文件；oxlint 0 error；清单纳入 **1017** 个文件（+1 测试文件）、自有代码 488、待审 0。

## 1.7.21

### 修复：CI 并行跑测试导致 e2e 计时抖动（1.7.20 的 21551ms）

- 现象：同一提交在 ubuntu 上第二次红在 `心智核心：睡着时群友叫不醒她…`（**21551ms**，`等不到条件成立`），
  macOS 与本地都通过；本机单跑该用例 **4.25s**。
- 根因：`npm test` 用 `node --test` 的**默认并发**（按 CPU 数并行跑文件）。2 核 runner 上 e2e 与其它重文件抢 CPU，
  等待被拉到 5 倍，撞上用例内部的 20s 上限。1.7.19 修的 `lastCall` 是另一条路径，这次是并行饥饿。
- 修复：`npm test` 固定 `--test-concurrency=1`，和本地验收口径一致；`--test-timeout=120000` 保留上限。
  实测本机串行全量 **431s / 1770 passed**（并行时 131s，但换来确定性）。
- 防回归：`test/ci-workflow.test.js` 增一条断言 —— `npm test` 必须串行、且保留单测超时上限。
- 回归：1770 个测试通过（+1）；语法 678 文件；oxlint 0 error；清单 0 待审。

## 1.7.20

### 修复：HOST-COMPAT 写错宿主包名（全仓验收 G1/G2）

- 问题：`docs/HOST-COMPAT.md:3` 把宿主包写成 `@deepseek-ai/dsh-desktop-runtime`，rc.3 里没有这个包
  （340 个 `@deepseek-ai/*` 里实际是 `dsh-desktop-host@0.2.2-rc.3`）；同类笔误此前没有任何机械检查。
- 修复：文档改成正确包名并留勘误说明；README / README_EN 的兼容边界补上 `dsh-purge-community 1.7.20`
  （此前只在 HOST-COMPAT 写，README 里读不到）。
- 新闸门 `test/host-compat-refs.test.js`（4 条）：文档与 `cordis.patch.yml` 里出现的每个
  `@deepseek-ai/dsh-*` 必须在装好的宿主里存在；patch 的 13 个 preset 包必须与文档清单一致；
  文档写的宿主版本必须等于安装版；不得再出现不存在的完整包名。宿主没装时自动跳过（CI ubuntu 上跳过，macOS 上真跑）。
- 反向验证：把错误包名放回文档 → 2 条立刻红；恢复后 4 条全绿。
- 回归：1769 个测试通过（+4）；语法 678 文件；oxlint 0 error；清单 0 待审。

## 1.7.19

### 修复：e2e 等待依赖「最后一轮」（1.7.18 那次 20001ms 抖动的根因）

- 触发：`test/e2e.test.js` 的 `lastCall(word)` 只看 `fake.turns.at(-1)`。只要她在等待期间又跑了一轮
  （主动找你、整理记忆、别的用例留下的尾巴），期待的那一轮就不再是「最后一轮」，于是空转到 20 秒超时 ——
  2026-11-28 CI 上那条 `20001.4777ms` 正是这个形状（紧接着的下一条用例 1.3 秒就过了，进程没卡）。
- 修复：改成「只认这次调用之后新增的轮次，从新到旧找」。既容忍后面又追加了别的轮次，
  又不会把前面用例留下的同名词轮次当成结果。等待失败时会打印现场：起等时几轮、现在几轮、最后一轮说了什么。
- 回归用例：构造「期待轮次后面又追加一轮」的形状 —— 旧实现 20595ms 超时失败，新实现 640ms 通过。
- 顺带修掉一个自我指涉：清单不再记录**自己**的行数（记了就会「行数变→清单再变」，
  发布资产与仓库永远差一行，实测 1045 vs 1046）。现在该行显示 `—`，生成幂等。
- 回归：1765 个测试通过（+1）；语法 677 文件；oxlint 0 error；清单 488 文件 / 0 待审。

## 1.7.18

### 修复：CHANGELOG 里 1.7.10 的补发理由与事实相反（审查 H2）

- 问题：1.7.10 那段写着「1.7.9 的包不含 CI 二次修正的 ui-preview 改动」，于是补发。实测两件事都不成立：
  1. 那次 `ui-preview.mjs` 的改动**根本没写进代码**（fail-fast 一直到 1.7.12 才真正落地，见审查 H1）；
  2. `scripts/` **不在发布物里**（`package.json` 的 `files` 只含三个 replay 脚本），写了也不会进包。
  1.7.9 与 1.7.10 的包内容差异实测只有 7 份文档 + `package.json` 版本号。
- 修复：把 1.7.10 那段改成事实描述，并写明补发的真实性质是「让 tag / 资产 / Mini 与仓库重新同源」。
- 新增机械闸门 `test/changelog-sync.test.js`（3 条）：CHANGELOG 最新一段必须等于 `package.json` 版本、
  验收记录里每个有哈希的版本都必须有对应段落、段号不许重复。反向验证：只改版本号不写段落 → 立刻红。
- 回归：1764 个测试通过（+3）；语法 676 文件；oxlint 0 error；清单 488 文件 / 0 待审。

## 1.7.17

### 修复：归档目录整块免审计（审查 M4）

- 缺口：`GENERATED_DIRS` 按**目录前缀**放行 `docs/ui-baseline/archive/`，往里丢一个手写 `.md`
  也会被审计闸门静默豁免 —— 仓库里「每个文件都有结论」的规则在归档目录里形同虚设。
- 修复：放行规则改成**文件名模式**（只认脚本真会产出的那几种图片）：
  `pages/*.png`、`states/*.png`、`archive/<版本>/pages|states/*.png`、`archive/<版本>/{narrow,theme-dark}.png`。
  其它任何文件（`.md` / `.txt` / `.json`）都要审计结论。
- 一致性：`test/repo-inventory.test.js` 不再自己维护一份前缀白名单，直接 `import { isGenerated }`
  —— 生成器与闸门共用同一份规则，不会再各写一套漂移。
- 复现与复验（同一份手写文件、入库后跑闸门）：
  修复前 `ℹ pass 4 / fail 0`（漏过）；修复后 `✖ 这些文件还没有审计结论：…/handwritten-notes.md`。
- 回归：1761 个测试通过（+1）；语法 676 文件；oxlint 0 error；清单 488 文件 / 0 待审。

## 1.7.16

### 修复：发布校验被次级限流整片卡死（审查遗留 R1）

- 现象：`scripts/verify-release.mjs` 对 **48 个版本各打一次 `gh api`**。真机在 2026-11-29 00:21 就撞上 GitHub
  次级限流（`API rate limit exceeded` / `EOF`），重试 3 次 ×1.5s 退避也救不回来 —— 整片 `✖`，发布流程被卡住。
- 修复：改成**一次批量拉取**（`gh api --paginate .../releases?per_page=100`，一次读到 220 个版本），
  在本地按 tag 比对摘要。调用数从 N 次降到 1 次，限流窗口基本消失。
- 解析与比对抽到 `scripts/lib/release-map.mjs`，新增 `test/release-map.test.js`（3 条：空摘要必须判失败、
  空输入不炸、哈希不一致要给出差异）。
- 复现与复验（同一份 shim，`gh` 第 11 次起一律 403 限流）：
  修复前 **38 条 ✖**；修复后一次调用成功、`全部通过`。另测「前两次调用 EOF」→ 重试兜住、仍然通过。
- 回归：1759 个测试通过（+3）；语法 676 文件；oxlint 0 error；清单 488 文件 / 0 待审。

## 1.7.15

### 修复：清单与验收记录的死循环（1.7.13 的新检查暴露的结构性问题）

- 现象：1.7.13 加的「清单过期即红」在 1.7.14 上连续红两次。根因不是手误，而是结构性循环 ——
  `docs/ACCEPTANCE-LOG.md` **不随包发布**，但它的行数被记进清单；而验收记录又要写发布哈希，
  于是「先写记录 → 再生成清单」永远让清单落后一步，「先生成清单 → 再写记录」则清单立刻过期。
- 修复：`scripts/repo-inventory.mjs` 只给 **package.json `files` 白名单内**的文件记行数，
  非发布物（验收记录、蓝图、基线截图说明等）行数列显示 `—`。循环因此消失：
  追加验收记录不再改动清单（实测：追加后重生成，`git diff -- docs/REPO-INVENTORY.md` 为空）。
- 附带收益：清单里不再出现「不进包的文件行数」，发布物与仓库的对账口径变窄、更稳。
- 回归：1756 个测试通过；语法 674 文件；oxlint 0 error；清单 0 待审；CI push 运行 46165980003 三任务全绿。

## 1.7.14

### 修复：1.7.13 的清单仍落后（新检查当场抓到）

- 1.7.13 加了「清单产物过期就让 CI 红」的检查，但它**立刻抓到了我自己**：那次提交在追加验收记录
  **之前**生成的清单，导致 `docs/ACCEPTANCE-LOG.md` 的行数在清单里少记了 48 行 → CI 两个平台都红。
- 本版只做一件事：按正确顺序（先写完所有文档 → 再 `npm run inventory` → 再提交）重生成清单。
- 观察点：这条检查在 1.7.13 的 tag 运行里也红过（`test (ubuntu)` / `test (macos)` 都卡在同一处），
  说明它不是纸面规则 —— 它把「资产里清单比源码旧」这类问题从人肉核对变成 CI 拦截。
- 回归：1756 个测试通过；语法 674 文件；oxlint 0 error；清单 0 待审。

## 1.7.13

### 修复：过期清单能进发布包（审查 M1）

- 缺口：CI 的清单步骤只有 `node scripts/repo-inventory.mjs --write`。它只保证「待审为 0」，
  提交上来的 `docs/REPO-INVENTORY.md` 本身过期时，它会就地改写、然后**照常退出 0** ——
  而这份清单在发布物里，过期内容能一路进包（1.7.10 的资产就是这样落后 3 行的）。
- 修复：`pr-check.yml` 在清单步骤后加一步比对 `git diff --exit-code -- docs/REPO-INVENTORY.md`，
  过期即红，错误信息直接给出 `npm run inventory` 的修法。
- 测试：`test/ci-workflow.test.js` 增加一条断言钉住这段比对与提示文案。
- 复现证据：临时分支上故意提交一行过期清单 → 修复前「两步都退出 0」（清单被就地改写但没人发现）；
  修复后同一序列退出 1 并指出 diff。
- 回归：1756 个测试通过（+1）；语法 674 文件；oxlint 0 error；清单 0 待审。
- 包内容变化：仅 `docs/REPO-INVENTORY.md`（工作流行数、测试条数）；`.github/` 与 `test/` 不在发布物内。

## 1.7.12

### 修复：预览缺 React 白屏而不是报错（审查 H1）

- 回归来源：1.7.9 的提交信息与 CHANGELOG 声称「预览缺 React UMD 时直接报错退出」，但**代码从未改过**。
  实际行为是照常起服务、`/vendor/react.development.js` 返回一段注释，浏览器端只看到 `React is not defined` 白页 ——
  CI 首次真跑就是被这个坑掉的。
- 修复：`scripts/ui-preview.mjs` 在启动前检查 `react/umd/react.development.js` 是否**真实存在**（只查目录不够），
  缺失时退出码 **2** 并打印缺的路径与安装命令；`--react` 指错目录也走同一条路径。
- 测试：新增 `test/ui-preview-guard.test.js`（3 条）：目录缺失、目录在但文件缺、给了可用 React 时真能吐出 React 源码。
- 回归：1755 个测试通过（+3）；全量 `ui-shot` 仍 28 页 + 29 页 × 3 态 + 深浅色 + 窄屏；语法 674 文件；oxlint 0 error；清单 0 待审。
- 包内容变化：仅 `docs/REPO-INVENTORY.md`（`ui-preview.mjs` 行数与新测试条目）；`scripts/` 不在发布物内。

## 1.7.11

### 修复：`ui-shot` 页名写错会静默通过（审查 H3）

- 回归来源：1.7.9 引入的 `--pages=` 子集参数。传了不存在的页名时，过滤结果是空集，
  脚本跑 0 页、退出码 0、还打印「通过」—— CI 的 `ui-smoke` 一旦拼错页名就变成空转但全绿。
- 修复：参数校验提前到加载浏览器之前。
  - 未知页名 → 退出码 **2**，列出写错的页名与全部可用页名；
  - `--pages=` 后为空 → 退出码 2（不再当成「跑全量」）；
  - `--states` 只接受 `0` / `1`，其它值退出码 2。
  - 因为校验在 `loadPlaywright()` 之前，CI 里不用装浏览器就能失败得又快又清楚。
- 测试：新增 `test/ui-shot-flags.test.js`（4 条），钉住上面三种写错方式与非零退出码，
  并校验 `PAGES` 全集可解析（新增页面必须同步进白名单）。
- 顺带：子集运行的结论行按实际执行项拼（修审查 L1 —— 之前 `--pages` 时会把仍然跑了的深浅色/窄屏检查漏报）。
- 回归：1752 个测试通过（+4）；语法 673 文件；oxlint 0 error；清单 0 待审。
- 包内容变化：仅 `docs/REPO-INVENTORY.md`（`ui-shot.mjs` 行数与新测试条目）；`scripts/ui-shot.mjs` 不在发布物内。

## 1.7.10

### 交付工具链 · CI 二次修正（1.7.9 首次真跑暴露的缺口）

- **`ui-smoke` 缺 React**：CI 首次运行时预览服务白屏（`React is not defined`）。本版让 CI 装
  `react@18 react-dom@18`；预览脚本自身的 fail-fast 在 **1.7.12** 才真正落地（见 1.7.12 段与审查 H1）。
- **actions 升到 v5**：`actions/checkout@v4`、`actions/setup-node@v4` 跑在 GitHub 已弃用的 Node 20 上（运行时有弃用警告）；
  `test/ci-workflow.test.js` 加断言禁止退回 v4。
- 真 CI 结果：`test (ubuntu)` 3m07s ✓、`test (macos)` 4m41s ✓（此前一直 steps:0 被取消，本轮恢复）、`ui-smoke` 1m05s ✓。
- 回归：1748 个测试通过（+1）；oxlint 0 error；清单 0 待审。
- **补发说明（2026-11-29 更正）**：本版相对 1.7.9 的包内容差异只有 7 份文档 + `package.json` 的版本号，
  实测 `scripts/` 根本不在发布物里（`package.json` 的 `files` 只含三个 replay 脚本）。
  所以补发的性质是**让 tag / 资产 / Mini 与仓库重新同源**，不是修代码 —— 当时那句「1.7.9 的包不含 ui-preview 改动」
  的说法不成立（那次改动实际没写进代码，且写了也不进包）。

## 1.7.9

### 交付工具链 · CI 与冒烟入口

- **`scripts/ui-shot.mjs` 支持子集**：`--pages=a,b`、`--states=0`、`--out=<目录>`，浏览器通道可用
  `UI_SHOT_CHANNEL` 覆盖（本机 chrome、CI chromium）。全量行为不变（默认 28 页 + 三态 + 深浅色 + 窄屏）。
- **CI 新增两个任务**：
  - `ui-smoke`（ubuntu）：装 `playwright-core` + Chromium，跑 `overview/persona/mindsettings/modules` 四页，
    产出写 `/tmp`，**不写回 `docs/ui-baseline`**；
  - `release-check`（仅在 `v*` tag）：带 `GH_TOKEN` 跑 `scripts/verify-release.mjs`，核对 Release 资产摘要。
- **工作流自身有测试**（`test/ci-workflow.test.js`，7 条）：只服务 main/版本 tag/PR、`npm run` 的脚本名必须存在、
  指向的 `scripts/*.mjs` 必须存在、生成产物必须重生成并比对（`client.js` + tar 布局）、冒烟不得污染基线、
  tag 必须校验发布、不得留 beta 引用或旧 Node 版本。
- **归档目录放行**：`docs/ui-baseline/archive/` 与 `pages/`、`states/` 同性质（整目录复制/重写），
  清单生成器与测试都放行，不为 44 张定格图逐个写结论。
- 回归：1747 个测试通过（新增 7 条 CI 断言）；语法 672 文件；oxlint 0 error；清单 487 文件 / 0 待审。

## 1.7.8

### UI 收尾（规划 B0–B7 的尾巴）

- **原生 `confirm()` 清零**：新增 `AB_CONFIRM`（Promise 版行内确认）+ `GlobalConfirmHost`（挂在工作台根部的唯一渲染器），
  `useConfirm()` 变成它的薄封装。**29 处调用点全部迁移**：备份导入/拉回/取消会话、模块库安装/卸载、忘掉一个人、
  人格版本退回与清理、知识库导入与删除、记忆整理与删除、音色/表情/画作删除、QQ 头像同步、本地模型安装确认、备份推送等。
  行为差异：不再有浏览器原生对话框（挡整页、带不了细节、无法被自动化断言），Esc 取消、焦点落在确认键上。
- **截图基线归档**：`docs/ui-baseline/README.md` 说明「`pages/`+`states/` 滚动覆盖、`archive/<版本>/` 是定格」，
  并把 B7 结束时的 44 张图定格到 `archive/1.7.7/`。
- 回归：1740 个测试通过；`ui-shot` 新增「行内确认弹出并带说明 / 取消返回 false 并收起」断言；oxlint 0 error；清单 0 待审。

## 1.7.7

### B7 · 平台与扩展三页 + 扩展面板外壳（UI 规划最后一批）

- **扩展面板外壳**：新增 `PanelBoundary` —— 某个模块的自定义面板抛错时只坏它自己（就地错误块），主页面和其它模块照常；
  面板加载中给骨架，`panel.js` 读不到给可重试错误块。
- **模块报错可展开**：模块卡里的报错从「只显示最近一条」改为可展开的最近 5 条（带时间与复制诊断）。
- **模块库**：三态（骨架 / 可重试错误块）；安装、更新、卸载改成先说明来源、版本、作者、能力与「会不会替换内置模块」，
  再在原地确认（卸载还分「保留数据 / 一并清掉」），不再用原生 `confirm()`。
- **平台连接**：没有任何适配器时给教学空态（去配 QQ / 填 Telegram）。
- `ui-shot`：三态覆盖 29 页不变，新增两条流程断言（模块列表渲染、安装前说明来源与能力）。
- 回归：1740 个测试通过；oxlint 0 error；清单 0 待审。

## 1.7.6

### B6 · 系统组六页（日志 / 备份与恢复 / 安全防护 / 浏览器 / 本地接口 / 关于）

- **危险动作行内二次确认**（新增 `client/parts/confirmInline.js`）：备份页的「导入 zip / 按路径导入 / 从 WebDAV 拉回 /
  取消等待中的会话恢复」不再用原生 `confirm()`，改成原地展开「确定要…吗」+ 取消/继续，焦点落在「继续」、Esc 撤回；
  警告里能带上「会替换什么、原来的文件留在 backups」这类细节。
- **备份页三态**：读不到状态给可重试错误块；还没有状态时给骨架。
- **本地接口页三态**：骨架 → 可重试错误块 → 「还没有本地脚本」教学空态（说明脚本放哪、改完即生效）。
- `ui-shot`：三态断言覆盖 **29 页**（全部页面 + 两套数据），新增两条流程断言
  （导入前出现行内确认、取消后收起；本地接口脚本区块渲染）。
- 回归：1740 个测试通过；oxlint 0 error；清单 0 待审。

## 1.7.5

### B5 · 表达与创作五页（语音合成 / 表情包 / 生图 / 翻唱 / 生视频）

- **模块门控**：`ModOff` 升级成教学式空态（说明这页由哪个模块提供 + 「去模块管理」动作），QQ 空间的两个子块也跟着用上。
- **表情包**：骨架 → 可重试错误块 → 「表情库还是空的」教学空态；空态说明她怎么自己收表情。
- **翻唱**：骨架 → 可重试错误块（六组件体检照常展示）。
- **生图**：状态读取失败给就地错误块（可重试），不再只在成功时显示最近一次错误。
- `ui-shot`：三态断言扩到 **23 页**；新增两条流程断言（真实表情格子渲染、翻唱六组件体检可读）。
- 抓包快照补 `/stickers`（真机 30 条），预览里能渲染出真实表情格子。
- 回归：1740 个测试通过；oxlint 0 error；清单 0 待审。

## 1.7.4

### B4 · QQ 会话组六页（连接 / 白名单与权限 / 回复规则 / 聊天模型 / 语音识别 / QQ 空间）

- **连接诊断**：诊断过程显示骨架、失败给可重试的错误块、结果区 `aria-live`；没填网关地址时先给一条可点的空态
  （「去填网关地址」会展开并滚到网关配置）。
- **白名单校验**：`ListArea` 重写为「本地保留原文 + 只把有效项写进草稿」，非纯数字（4–15 位）当场标红并留在框里待改，
  `aria-invalid` 同步；失焦不再把错误一起抹掉。
- **模型页**：读不到列表给可重试错误块，DSH 没有模型时给教学空态（先去 DSH 配一个）。
- **QQ 空间**：骨架 → 错误块（重试）→ 「还没写过日记」的教学空态。
- `ui-shot`：三态断言扩到 **18 页**，并新增三条流程断言（连接诊断有结果区、白名单非法号码标红并保留、模型选择器存在）。
- 回归：1740 个测试通过（新增 ListArea 一条）；oxlint 0 error；清单 0 待审。

## 1.7.3

### B3 · 自我与设置（人格与自我 / 设置）

- **字段级校验**：`Row` 支持 `error`（`role="alert"` + `aria-describedby` 关联），`MindInput` 支持 `invalid`。
  心智设置里数字超出 `min/max` 会**当场标红并且不提交**，错误写在这一行上；改回范围立刻生效。
  服务端返回的拒绝也落在同一行（不再只有一闪而过的 Toast）。
- **人格与自我**：骨架 → 就地错误块（可重试）→ 「核心没起来」空态；自我编辑改用统一 `Field`
  （空内容不保存、错误当场提示，修好即清）。
- **搜索无结果**：设置页给教学式空态（说明没匹配到哪个词 + 一键清空搜索）。
- `ui-shot`：三态断言扩到 **12 页**；新增「设置页校验流程」断言（超范围标错 → 错误与该行关联 → 改回范围内错误消失）。
- 回归：1739 个测试通过；oxlint 0 error；清单 0 待审。

## 1.7.2

### B2 · 心智组五页（她现在 / 记忆 / 知识库 / 关系 / 念头与行动）

- 五页统一成「骨架 → 就地错误块（可重试）→ 教学式空态」：
  - `她现在`：读不到给错误块 + 重试；核心没起来给可重新读取的空态；
  - `记忆`：列表错误块（可重试）、空态按「没搜到 / 无淡忘 / 还没记下」分别给下一步；
  - `知识库`：列表错误块、空库给「写第一篇笔记」并聚焦到编辑区；
  - `关系`：错误块 + 重试；没搜到 / 还没认识谁分别给「清空搜索」「去白名单」；
  - `念头与行动`：错误块 + 重试；核心没起来给可重新读取的空态。
- `ui-shot` 把心智组五页纳入三态断言（现在 10 页 × 3 态），并用 1.7.1 真机快照重抓
  `docs/ui-baseline/state.live.json` 与 `api-fixtures.json`（23 个接口）。
- 回归：1739 个测试通过；oxlint 0 error；清单 0 待审。

## 1.7.1

### B1 · 壳与导航

- **分区锚点条**（`client/parts/sectionNav.js`）：设置多的页面在标题上方多一条分区胶囊（数据来自既有的
  `FIND_SECTIONS`，与 ⌥K 查找同源）。点一下展开对应折叠分区并滚过去，当前分区用 `aria-current="location"` 标记；
  登记的分区少于两个时不渲染，避免每页多一条没用的横条。
- **窄屏导航**：窄窗口下侧栏变顶部横条、页签与分区条横向滑动（隐藏滚动条、无横向溢出）。
  顺手修掉一个真 bug：token 拆分时把 `.ab-root` 的 `container-type` 一起删了，导致容器查询全失效 —— 已恢复。
- **Toast 挂窗口层**（`client/parts/toastBus.js`）：动作结果先进总线，宿主有 `shell.overlay` 座位时挂到窗口层渲染，
  切页/关面板不丢；没有该座位时仍由面板自己渲染（`hosted()` 判定，绝不出现两份）。`apply()` 里注册 `shell.overlay`。
- **去掉单侧竖条**：卡片标题旁那条 3px 竖线属于 craft-floor 明令禁止的装饰，改成整块浅底 + 实心标题。
- 回归：1739 个测试通过；`ui-shot` 新增导航断言（28 页当前位置、分区条该有/不该有、分区跳转、窄屏三查、Toast 只一份）
  全部通过；oxlint 0 error；清单 0 待审。

## 1.7.0

### B0 · 工作台 UI 地基（UI 规划第一批）

- **颜色 token 化**：`client/parts/0tokens.js` 成为唯一允许写颜色字面量的地方（语义 token 约 60 个，
  深色只覆盖同一批名字）。`styles.js` 里的 84 个十六进制颜色清零，组件里一律 `var(--ab-*)`。
  新增 `test/client-tokens.test.js`：颜色只准出现在 token 文件、深色不得新增 token 名、
  **正文/次要文字对比度 ≥ 4.5:1、强调与状态色 ≥ 3:1**（浅色与深色各算一遍）。
- **状态三件套**（`client/parts/stateKit.js`）：
  - `Skeleton`（卡片 / 行 / 头像，`aria-busy` + 读屏文案）；
  - `ErrorBlock`（就地错误、重试、复制诊断，`role="alert"`）；
  - `Empty` 升级为教学式（图标 + 标题 + 解释 + 一个主行动），旧的一行调用仍然可用。
- **表单与保存**：`Field` 统一输入框（`:user-invalid` 触发、`aria-invalid` 同步、错误 id 只在显示时进
  `aria-describedby`、页面级 polite 播报器）；`SaveBar` 三态（有改动 / 保存中 / 已保存），
  保存成功后短暂显示「已保存」。
- **落到页面**：`overview`（骨架 / 用量错误块 / 未接平台的教学空态）、`mindsettings`（骨架 / 读取错误 / 无参数）、
  `voice`（无引擎时的教学空态）、`modules`（骨架 / 读取错误）、`logs`（骨架 / 错误块 / 教学空态）。
- **截图与断言通道**：`scripts/ui-preview.mjs` 用真组件 + 真机快照渲染工作台（不连宿主）；
  `scripts/ui-shot.mjs` 一条命令跑 28 个页面 + 5 页 × 加载/错误/空态 + 深色 + 窄屏，产出
  `docs/ui-baseline/`（28 + 15 张截图）并在任一断言失败时退出码非 0。
- 回归：1739 个测试通过（新增 9 条：token/对比度 4 条、控件 5 条）；oxlint 0 error；清单 0 待审。

## 1.6.99

- B60 **song/studio.js 第四刀（收尾）：做歌流水线独立 + 改判门面**（`song/studio.js` 536 → 147 行）。
  - `song/session.js`（406 行）：找歌（网易云/本地）→ 下载缓存 → 分离 → RVC 换声 → 变调 → 混音 → 截语音条 → 失败提示节流；
    队列 `queue`/`current`、`profileJob`、`failNoticed` 也归它（只服务于做歌）。
  - `song/song-utils.js`（42 行）：`mixArgs`、`INSTRUMENTAL`/`rankCandidates`、`clipWindow`、`explainSongError`、`VOCAL_MIN_DB`。
  - `song/studio.js` 改判 **keep（门面）**：147 行里只有 `status()`、面板动作转调、以及对外接口。
- 至此**心智（mind）与媒体（song/voice）两个范围内全部清零**：从 866 + 1137 行出发，拆出 40+ 个模块。
- 回归：全量 1730 个测试通过；语法 661 文件；oxlint 0 error；清单 0 待审。

## 1.6.98

- B59 **song/studio.js 第三刀：一键安装整链独立成模块**（`song/installer.js` 256 行，`song/studio.js` 750 → 536 行）。
  - 拆出 `canImport` / `runInstall`（建两套 Python 环境、下预训练与分离模型、备 ffmpeg 与 rubberband、可断点、进度写进 installRef）。
  - 进度状态由外部持有（面板要边看进度边点），因此这一支能喂假 run/fetch 测「哪一步失败、错误怎么翻译成人话」。
  - 顺手归位：`pyEnvOf` 挪到 `separator-env.js`（安装与做歌都要用它拼子进程 PATH）；`APPLIO_REPO`/`APPLIO_COMMIT` 抽成 `song/repo.js`
    以避免 studio ↔ installer 循环依赖。
  - 模块清单第四次同步（`files` 补 `installer.js`、`repo.js`）。
- 回归：全量 1730 个测试通过；语法 659 文件；oxlint 0 error；清单 0 待审。

## 1.6.97

- B58 **song/studio.js 第二刀：分离器环境 + 跑进程 + 安装清单独立成模块**（`song/studio.js` 1033 → 750 行）。
  - `song/separator-env.js`（262 行）：模型清单（UVR / BS-RoFormer / Leap / 可选 EXTRA_SEPARATORS）、
    下载（镜像轮换 + 断点续传 + 校验）、`separatorCommand`/`pathsOf`/`checkRoot`/`withSystemFfmpeg`、
    导入手工模型、`ensureReadable`。
  - `song/run.js`（57 行）：跑外部命令（超时、可中断、逐行回调、失败时带最后两行）。
  - `song/stack.js`（10 行）：两套 Python 环境各装什么的清单 —— 单独放是为了避免 studio ↔ separator-env 循环依赖。
  - 模块清单再次同步：`src/modules/song/index.js` 的 `files` 补上这三个文件。
- 回归：全量 1730 个测试通过；语法 657 文件；oxlint 0 error；清单 0 待审。

## 1.6.96

- B57 **song/studio.js 第一刀：音色库独立成模块**（`song/voice-library.js` 117 行，`song/studio.js` 1137 → 1033 行）。
  - 拆出 `listVoices`（models 目录里 `.pth` + 同名 `.index`）、`importModels`（`.pth`/`.index`/`.ckpt`/`.yaml` 与 zip 导入）、
    `deleteVoice`、`pruneCache`、`looksLikePth`、`applioPython` / `findRubberband`（python 与 rubberband 的位置探测）。
  - 那一支只碰文件系统，与「安装链 / 做歌编排」寿命不同，拆开后 studio 里剩下的都是编排。
  - 模块清单同步：`src/modules/song/index.js` 的 `files` 补上 `song/voice-library.js` ——
    复制内置模块的用例（`modules.test.js`）会按这份清单拷文件，漏了会直接跑不起来。
- 回归：全量 1730 个测试通过；语法 654 文件；oxlint 0 error；清单 0 待审。

## 1.6.95

- B56 **mind/index.js 收尾：状态面板独立 + 改判组合根**（`mind/index.js` 361 → 343 行，`mind/status.js` 33 行）。
  - 拆出 `nowText` / `today` / `status`（现在几点、今天哪天、各表条数、完整性问题、是否从快照恢复），只读不写。
  - `mind/index.js` 改判 **keep（组合根）**：343 行里 12 处 `create*` 装配、41 行惰性包装、36 行对外门面、
    2 个真正的小函数（`feeling`/`selfPrompt`）。从 866 行起共拆出 30+ 模块，算法部分已全部搬走；
    继续按行数切只会把装配打散到更多文件，不增加可读性。
- 回归：全量 1730 个测试通过；语法 653 文件；oxlint 0 error；清单 751 行 / 0 待审。

## 1.6.94

- 工具修正：`scripts/verify-release.mjs` 的「记录 vs Release 资产」比对有两个毛病。
  1. **漏检新版本**：只认早期措辞「候选包 /tmp/dsh-aurabot-qq-X.tgz」，我后来在验收日志里改成
     「Release dsh-aurabot-qq-X.tgz」，于是 1.6.61–1.6.78 被静默跳过，脚本却仍打印「全部通过」。
  2. **张冠李戴**：版本号与 sha256 之间允许任意距离，1.6.58 会跨段抓到隔壁 1.6.31 的哈希。
  - 现在两种措辞都认（按版本去重），且版本号与哈希必须落在 400 字以内。
  - 修完实测：42 个版本逐个与远端 digest 比对，1.6.33 / 1.6.58 / 1.6.79 / 1.6.93 等全部对上。
- 运行时无改动（只动 `scripts/`）。

## 1.6.93

- B55 **mind/index.js 第五刀：连拆六块**（`mind/index.js` 570 → 361 行）。
  - `mind/people.js`（74）：people 表读写、曾用名、「这两个 id 是同一个人」的合并。
  - `mind/perception.js`（71）：感知记录（收到的消息、她说出去的话、标记已回应、管理员最后一条私聊、按可见性过滤的历史）。
  - `mind/identity.js`（41）：她是谁（名字/小名/年龄生日/时区/专一开关）、`setOwner`/`isOwner`/唤醒词。
  - `mind/persona.js`（52）：人格卡读写（每次存版本）、公开人格卡、`isOwnerWindow`/`isPrivateHistoryWindow`。
  - `mind/deletion-log.js`（36）：删除记录（`deletions` 表 + `deletions.jsonl`），重启后按记录落实删除。
  - `mind/snapshots.js`（35）：快照（保留份数、移入废纸篓、废纸篓同样只留 10 份）、整库字节导出。
  - 全部依赖注入 + 惰性创建（这些块互相引用，构造期就建会撞 TDZ）。
- 回归：全量 1730 个测试通过；语法 652 文件；oxlint 0 error；清单 0 待审。

## 1.6.92

- B54 **mind/index.js 第四刀：设置与版本历史独立成模块**（`mind/index.js` 642 → 570 行）。
  - `mind/settings.js`（54 行）：默认值解析、只能管理员改的项、时区校验、年龄锚点、
    「管理员日常原话」开关变化时通知记忆重算可见性。
  - `mind/versions.js`（49 行）：人格卡 / 自我 / 特质 / 习惯的版本增删查、置顶、按保留数清理、恢复人格卡版本。
- 回归：全量 1730 个测试通过；语法 646 文件；oxlint 0 error；清单 0 待审。
- 修复一处**批量替换误伤**：把 `memory.` 改成 `getMemory().` 时连字符串键
  `'memory.ownerEverydayExcerpts'` 一起改了，导致「日常原话」开关不再触发可见性重算 —— 被
  `mind-design.test.js` 的隐私用例抓到，已改回字面键名。

## 1.6.91

- B53 **mind/index.js 第三刀：同平台 id 归一 + 关系星图独立成模块**（`mind/index.js` 676 → 642 行）。
  - `mind/identity-map.js`（26 行）：`sameMap`/`canon`（同一个人在不同平台的 id 连起来，只一层）、
    `ownerId`（改成 `getOwnerId`/`setOwnerId`，因为它会被 `setOwner` 重设）、`keepOwnerPrivate`。
  - `mind/people-graph.js`（30 行）：关系星图（点是人、线是同一段记忆里一起出现过；只读已有记忆，不另存）。
  - 「设置 / 版本 / 感知记录」三块本轮也试切了，但依赖面分别到 9/9/27 个（`paramOf`、`setPersonaCard`、
    `createImport`、`isOwnerWindow` 等交叉引用），一轮内无法干净收口 —— 已回滚，留给后续几刀。
- 回归：全量 1730 个测试通过；语法 644 文件；oxlint 0 error；清单 0 待审。

## 1.6.90

- B52 **mind/index.js 第二刀：「忘掉一个人」整支独立成门面**（`mind/forgetting.js` 153 行，`mind/index.js` 796 → 676 行）。
  - 拆出 `forgetPerson` / `setNoMemory` / `forgottenList` / `restorePerson`。这一支要碰记忆、情绪、会话、内心四层，
    因此把「碰谁」收成 getter 注入（`getMemory`/`getEmotion`/`getConversation`/`getInner`），模块内部只调用、不自己找 ——
    上一轮之所以拆不动，就是逐个补注入仍然让依赖从别处冒出来。
  - 规矩原样保留：他相关的事 / 与他的私聊 / 他说过的原话进恢复区；和别人一起经历的事留着；管理员不能忘；恢复区留 30 天。
- 回归：mind 相关 140 pass；全量 1730 个测试通过；语法 642 文件；oxlint 0 error；清单 0 待审。

## 1.6.89

- B51 **mind/index.js 第一刀：批量导入独立成模块**（`mind/import.js` 87 行，`mind/index.js` 866 → 796 行）。
  - 拆出 `importBatch`（整批一个事务、同 tag 只导一次、重复 id 跳过）与 `imported` / `importDone` / `vectorOf` / `episode`。
  - **如实记录**：「忘掉一个人」这块也试着拆了（143 行），但它依赖 emotion / conversation / inner / writeDeletion 等多个子系统，
    注入面太大、一轮内无法安全收口 —— 已回滚，留到下一刀连同这些依赖一起处理。
  - `mind/index.js` 仍需第二刀（796 行）才能降到 300 以下。
- 回归：全量 1730 个测试通过；语法 641 文件；oxlint 0 error；清单 0 待审。

## 1.6.88

- B50 **人格拆分：每晚走一步 / 习惯 / 相似度独立成模块**（`mind/personality/index.js` 487 → 257 行）。
  - `personality/nightly.js`（115 行）：`tally`（一天里的证据折成方向权重）、`movement`（要不要动、动多少：
    步长 × 管理员影响上限 × 外向/内向因子）、`nightly`（影子模式、连续 3 步与到档提醒、很久没证据时回落）。
  - `personality/habits.js`（146 行）：`habitsNightly`（同类场合反复出现且被正面回应才成习惯，总被冷落则慢慢消失）、
    `saveHabitsVersion`、`forgetEvidence`（证据被删后回溯修正 traitSteps 与习惯）、`restoreHabits`、`alert`。
  - `personality/similar.js`（17 行）：两段文字重合度（单独成文件避免 habits ↔ index 循环依赖）。
  - 留下：存档与对外接口（`values/value/infer/confirm/restore/observe/text/state` 等）。
- 回归：mind 相关 90 pass；全量 1730 个测试通过；语法 640 文件；oxlint 0 error；清单 0 待审。

## 1.6.87

- B49 **关系拆分：「说给人听」独立成模块**（`mind/relations/describe.js` 142 行，`relations/index.js` 425 → 299 行）。
  - 拆出 `describe`（眼前最多 4 人，按管理员优先 → 亲近度 → 最近联系排序；分档说熟络/喜欢/信任，
    带称呼、老梗、别碰的、心结与和好、对方心情，以及群的风格与规矩）、`prompt`、`promptLimit`。
  - 留下状态与学习：`relOf/get/put/typeOf/closeness/dislikes/encodeAsk/observe/forgetKnowledge/touch/nightly/groupOf/list/edit`。
  - 依赖注入（`get`/`REL_TYPES`/`place`/`groupOf`/`now`），纯字符串组装、不碰库。
- 回归：mind 相关 54 pass（含「关系的细节」与「群了解」用例）；全量 1730 个测试通过；语法 637 文件；oxlint 0 error；清单 0 待审。

## 1.6.86

- B48 **睡觉整理拆分：回顾 / 淡化归档 / 做梦 / 建联系独立成模块**（`memory/sleep.js` 423 → 285 行）。
  - `review.js`（71 行）：睡前给这一天/这一周/这一个月各写一段第一人称回顾；写过的、没什么事的不写，
    周/月优先用更小一级的回顾作素材，素材不足时回落到经历本身（按重要度+情绪挑 80 条）。
  - `forget.js`（45 行）：`soften`（按 `emotion.sleepSoften` 把情绪强度打折一次）、`archive`（回想强度低于 `levelTip` 的归档，数据不删）。
  - `dream.js`（38 行）：做梦（最近 5 条 + 更早 2 条 + 心事，按 `dreamRecall × 强度 ×（被叫醒 2.5）` 决定记不记得；只写一条 `dream`）。
  - `links.js`（34 行）：`sourceUnchanged`、`linkSimilar`（向量余弦 ≥0.8 建联系）、`vecOf`。
  - 留下：整理流程本身（`replay / reconsolidate / recompute / sleep / consolidateSleep` 与逐步预算）。
- 回归：mind 相关 69 pass；全量 1730 个测试通过；语法 636 文件；oxlint 0 error；清单 0 待审。

## 1.6.85

- B47 **心智对接层拆分：身份换算与调用策略独立成模块**（`mind-adapter/index.js` 327 → 299 行）。
  - `mind-adapter/identity.js`（19 行）：`personIn`（来源会话里的裸账号按平台解释，跨渠道引用不认）、
    `deliveryChat`（QQ 旧会话 ID 形态的投递键）。
  - `mind-adapter/calls.js`（33 行）：`withAskTimeout`（心智模型调用 120 秒超时，错误码 `MIND_ASK_TIMEOUT`）、
    `createEffort`（按场景与性格算思考深度）。
  - 留下：装配（心智、记忆、工具、内心、面板接口）；导出面不变（index 再导出 `personIn`/`deliveryChat`）。
- 回归：mind 相关 83 pass；全量 1730 个测试通过；语法 632 文件；oxlint 0 error；清单 0 待审。

## 1.6.84

- B46 **表情库拆分第二轮：视觉起名独立成模块**（`features/sticker-caption.js` 177 行，
  `features/stickers.js` 388 → 252 行）。
  - 拆出：`caption`（先问模型能不能看图，再要一行备注 + 1~3 个标签；预算被思考吃光时关思考重试）、
    `run`（整库补名：350ms 节流、连续失败 5 张收手、模型中途变成看不了图的立即停）、
    `status`/`cancel`/`targets`/`shutdown`（任务状态与取消都归这里）。
  - 留下：采集与收藏（严格判定、尺寸兜底、MD5 去重、每小时限额、同步 QQ 收藏）。
  - 依赖全部注入（`dsh`/`getConfig`/`log`/`canSeeImages`/`askModel`/`loadLibrary`/`saveLibrary`/`stickerDir` 等）。
- 测试：stickers / sticker-pick / sticker-record / sticker-library / recent-media / e2e → 145 pass；
  全量 1730 个测试通过；语法 630 文件；oxlint 0 error；清单 0 待审。

## 1.6.83

- B45 **记忆拆分：模型与向量调用独立成模块**（`memory/embedding-ops.js` 78 行，`memory/index.js` 306 → 262 行）。
  - 拆出三种对外调用：`ask`（预算闸门 + 用量回填，隐私场景不占预算）、`embedEpisodes`（批量算向量、失败入队重试）、
    `embedText`（查询向量，4 秒超时 + 模型一致性判断）。
  - 能力用 getter 注入（`getThink`/`getEmbed`/`getEmbedModel`/`canEmbed`）：`think`/`embed` 是 `connect()` 事后接上的，
    `canEmbed` 稍后才定义 —— 直接传值会拿到 null 或撞 TDZ（这一版先踩了，已改成惰性创建）。
  - 留下：记忆本身（入库、检索、复习、遗忘、整理）。
- 回归：全量 1730 个测试通过；语法 629 文件；oxlint 0 error；清单 0 待审。

## 1.6.82

- B44 **生图拆分第二轮：五条供应商链独立成模块**（`features/imagegen-providers.js` 202 行，
  `features/imagegen.js` 447 → 273 行）。
  - 拆出：`viaXaiEdit`（xAI 参考图 edit）、`viaOpenAI`（`/images/edits` ↔ `/generations` 回退）、
    `viaComfy`（workflow 改写 + 上传参考图 + 轮询进度）、`viaGemini`（`generateContent` + inlineData）、
    `viaCustom`（自定义模板 + 响应路径）。加一条链不用动编排。
  - 留下：编排（读配置 → `withPreset` → 本地/远程/回退顺序 → 结果归一化与错误分类 → `lastError`）。
  - 依赖全部注入（`request` / `valueToBuffer` / `serviceError` / `customRequest` / `log`），每条链都能用假 request 单测。
- 回归：imagegen 相关 71 pass；全量 1730 个测试通过；语法 628 文件；oxlint 0 error；清单 0 待审。

## 1.6.81

- B43 **语音拆分：edge-tts 后端独立成模块**（`src/voice/edge.js` 85 行，`voice/tts.js` 343 → 277 行）。
  - 拆出：私有 Python 环境（`PYENV_DIR`/`pyExe`/`edgeInstalled`）、用 uv + 固定版本安装（`installEdge`，
    含镜像回退与缓存清理）、单次调用（`edgeSynth`，临时文本文件 + 输出长度校验）。
  - 留下：`tts.js` 只做编排 —— 六后端选择、macOS `say` 兜底、保存音频与**零采样判失败**、变声链。
  - `run`/`outDir` 由 `tts.js` 注入（macOS 后端也用它们）；对外签名不变
    （`installEdge(log, { root })` 仍在 tts 包装，内部注入 spawn 封装）。
- 回归：voice 相关 65 pass；全量 1730 个测试通过；语法 627 文件；oxlint 0 error；清单 0 待审。

## 1.6.80

- B42 **内心活动拆分：纯文本与「认真想一次」独立成模块**（`inner/index.js` 371 → 276 行）。
  - `inner/text.js`（60 行）：`parseThought`（小模型那几行固定开头的解析）、`overlap`（两句话相似度）、
    `fitLines`（按字数预算挑行）、`factualRules` 与 `buildSystem({ name, owner })`（意识流提示词）。
  - `inner/deep.js`（81 行）：`needsDeep`（越想越难受 / 涉及管理员 / 小模型要求）、`DEEP_SYSTEM`、
    `deepThink`（调模型 → reappraise → 写看法与打算）。`ask` 用 `getAsk()` 惰性取，避免创建时模型还没接上。
  - 留下：意识流循环与状态（`step/thinkStep/idleTick/relieve/diary/connect/load/save`）。
  - 导出面不变（`inner/index.js` 再导出 `overlap`/`parseThought`/`fitLines`/`factualRules`）。
- 测试：全量 1730 个测试通过；语法 626 文件；oxlint 0 error；清单 0 待审。

## 1.6.79

- B41 **动机拆分：纯规则独立成模块**（`src/mind/motivation/rules.js` 97 行，`motivation/index.js` 344 → 259 行）。
  - 拆出：16 项基本需要表与 `rise` 速率、需要与性格的权重（`NEED_FROM_TRAITS` / `needStrengths`）、
    意图判定（`hasActionPhrase` / `wantsMeal` / `wantsOwnerChat` / `explicitAction` / `matchesWant`）、
    动作可用性与重试间隔的保护取值（`availability` / `retryDelay`）—— 全是纯函数，不碰 store 与 now。
  - 留下：状态与结果学习（`load/save/advance/satisfy/want/closeWant/motives` + 奖励预测误差更新）。
  - 导出面不变：`motivation/index.js` 再导出同名成员，`modules/song`、`modules/imagegen` 等继续从原路径取。
- 测试：全量 1730 个测试通过；语法 624 文件；oxlint 0 error；清单 0 待审。

## 1.6.78

- B40 **生图模块拆分：面板路由独立成模块 + 两项已完成的改判**。
  - `modules/imagegen/index.js` 326 → **285 行**：把「她的形象」7 条路由与「她的画作」4 条图库路由
    拆成 `features/appearance-routes.js`（70 行，`registerAppearanceRoutes` / `registerGalleryRoutes`）；
    模块里只剩装配：工具定义、生图服务接线、内心「画一张自己的画」的 offer。
  - **账务修正**：`mind/emotion/index.js`（254 行，B39 后）与 `mind/memory/vectors.js`（87 行，B37 后）
    早已降到 300 以下且职责单一，但审计结论还停在 split —— 本批改判 keep，
    清单里「待做」因此少了这两项。
- 测试：全量 1730 个测试通过（e2e 覆盖 `/image/appearance*` 与 `/image/gallery*` 共 109 个用例）；
  语法 623 文件；oxlint 0 error；清单 0 待审。

## 1.6.77

- B39 **情绪拆分：自然语言呈现独立成模块**（`src/mind/emotion/present.js` 109 行，
  `emotion/index.js` 329 → 254 行）。
  - 拆出：`moodCue` / `emotionCue` 的用词表、`prompt`（给模型看，不列情绪名与强度）、
    `describe`（心情 + 对象 + 程度 + 原因）。五条规矩原样保留：只说行为倾向、区分眼前的人与别人、
    `publicOnly` 不点名、忍着没表现的标注、迁怒按「倾向 ×（1−亲近度）」偶尔压不住。
  - 留下：状态与规矩（`load/save/feel/strength/updateMood/effects/afterSleep/…`）。
  - 接口：`createEmotionPresent({ getState, isOwner, closeness, displacement, random })` —— 状态与人物关系全部注入，
    因此可以喂假状态单测；`emotion.prompt/describe` 对外签名不变。
- 测试：新增 `test/emotion-present.test.js` 6 个用例（用词分级、`target` 三种情形、`publicOnly`、
  忍着没表现、跨会话不泄露第三方、迁怒概率可复现）。
- 回归：全量 1730 个测试通过；语法 622 文件；oxlint 0 error；清单 0 待审。

## 1.6.76

- B38 **生图拆分：纯逻辑独立成模块**（`src/features/imagegen-template.js` 48 行，`features/imagegen.js` 489 → 447 行）。
  - 拆出：`fill`（模板 {prompt}/{n}… 填值，空值保留占位符）、`dimsOf`（1024x768 / × / *）、
    `dotted`（a.b.0.c 路径取值）、`findImage`（data:image 与 http 图片地址，深度上限 6）、
    `multiReference`（gpt-image 系列多参考图判断）。
  - 留下：`features/imagegen.js` 只管网络与供应商编排（openai / custom / codex 三条链、错误分类与回退判定）。
  - 导出面不变：imagegen.js 仍再导出这五个纯函数，`modules/imagegen`、`core/media` 等调用方零改动。
- 测试：新增 `test/imagegen-template.test.js` 5 个用例（含深度上限与「非图片不误认」）；imagegen 相关套件 71 pass。
- 回归：全量 1724 个测试通过；语法 619 文件；oxlint 0 error；清单 0 待审。

## 1.6.75

- B37 **记忆模块拆分：向量/精排的远程客户端独立成模块**（`src/mind/memory/embed-client.js` 82 行，
  `memory/vectors.js` 163 → 87 行）。
  - 拆出：`createEmbedClient` / `createRerankClient` —— 纯 HTTP（地址与密钥校验、请求体、超时、响应解析），
    只用注入的 `fetch/url/model/key`，可注入假 fetch 单测。
  - 留下：`createVectorIndex`（内存索引 + 单位化点积）与 `createVectorState`（staleVectorIds / vectorProgress / canEmbed），
    即「本地库里的向量与进度」。
  - 导出面不变：`src/mind/index.js` 仍再导出这两个客户端，`mind-adapter` 的注入链零改动；顺手清掉一条 `no-new-array` 警告。
- 测试：`test/mind-memory.test.js` 与 `test/mind-rerank.test.js` 的导入改指向新模块；
  记忆与心智相关套件 93 tests / 93 pass。
- 回归：全量 1719 个测试通过；语法 618 文件；oxlint 0 error；清单 0 待审。

## 1.6.74

- B36 **表情库拆分：纯逻辑独立成模块**（`src/features/sticker-library.js` 83 行，`features/stickers.js` 459 → 388 行）。
  - 拆出的纯逻辑：标签表、库文件读写（`loadLibrary`/`saveLibrary`/`stickerPath`/`stickerDir`）、
    模糊匹配（`matchSticker`）、回复时挑一张（`pickForReply`）、淘汰谁（`pickEvict`）——
    不碰网络、不碰 DSH、可纯测。
  - `stickers.js` 只剩采集与收藏（偷表情 → 收藏到 QQ → 视觉模型起备注 → 同步备注），要网络、限额与串行写。
  - 四个消费者改为直连纯库层（`modules/stickers/index.js`、`channels/qq/features/diary/{sources,diary-image}.js`），
    `stickers.js` 不再做再导出；内置模块的 `files` 清单补上 `features/sticker-library.js`，fork 时一起复制。
- 测试：新增 `test/sticker-library.test.js` 5 个用例（空库/坏库退化、匹配得分与找不到、淘汰顺序与不动手工来源、路径拼装）；
  `features` / `fixes-1.2.0` 两处测试的导入改指向新模块。
- 回归：stickers / sticker-pick / sticker-record / sticker-library / features / recent-media / modules → 全绿；
  全量 1719 个测试通过；语法 615 文件；oxlint 0 error / 160 warning；清单 0 待审。

## 1.6.73

- B35 **心智侧两个薄模块合并**（都过删除测试）：
  - `src/mind-adapter/ids.js`（17 行）删除：它只是 `channels/ids.js` 的别名再导出一遍，外加
    `personIn`（按来源会话解释裸账号）与 `deliveryChat`（QQ 旧会话 ID 兼容）两个小函数。
    别名改成 import 时 `as`（`normChat as windowOf` / `normPerson as personOf`），两个函数随迁到
    `mind-adapter/index.js` —— 它们本来就只由 index.js 注入给 `tools.js` / `turn-flow.js`，调用方零改动。
  - `src/mind/memory/vector-state.js`（18 行）删除：`createVectorState`（staleVectorIds / vectorProgress / canEmbed）
    并入 `mind/memory/vectors.js`，与向量索引、embed 客户端同属一块；`memory/index.js` 改从 `vectors.js` 取。
  - `src/features/knowledge-routes.js` 复核后**判 keep**：原结论 merge（并入 host）会与「host 组合根只做装配」冲突，
    本仓 21 个 `features/*-routes.js` 是同一模式，单把 knowledge 并进 host 只会让模式不一致。
- 行为零变化：`mind-adapter/index.js` 仍导出 `personIn` / `deliveryChat`，注入签名不变；记忆的向量进度查询逻辑逐字保留。
- 回归：mind-adapter / mind-memory / mind-features / mind-inner / pure → 130 tests / 130 pass；
  全量 1714 个测试通过；语法 615 文件（少 2 个已删文件）；oxlint 0 error / 160 warning；清单 0 待审。

## 1.6.72

- B34 **语音合成拆分：通用 HTTP 后端独立成模块**（`src/voice/http-synth.js` 94 行，`tts.js` 417 → 343 行）。
  - 抽出的这块是纯 HTTP + 字符串模板：`{text}`（按 JSON 转义）/`{text_raw}`（不转义）/`{reqid}`（每次随机）替换、
    请求头文本解析、响应识别（二进制 vs JSON，JSON 从 `data/audio/audio_base64/base64/voice/result` 扒 base64）、
    边界校验（返回网页、音频太短、超过 30MB）。
  - 保存音频与「零采样 WAV 判失败」仍留在 `tts.js`，由它把 `saveAudio` 注入进去 —— **行为与错误文案逐字保留**；
    `httpSynth(text, config)` 的对外签名不变。
  - 收益：这 80 行以前只能连着真实音频文件一起测，现在用一个假 fetch 就能整段覆盖（含每条错误分支）。
- 保留项（逐条核对）：语音时长解析（`voice/duration.js`）、空 WAV 拦截（`ensureAudible` + `isZeroSampleWav`）、
  合成失败改发文字的回退，路径与判定都没动。
- 测试：新增 `test/voice-http-synth.test.js` 6 个用例（GET 编码、POST 三种占位符 + 默认 content-type、
  JSON 嵌套 base64、7 条错误分支、非 2xx 带状态与片段、两个纯函数），媒体全用本地样本形状与假提供方，不联网不写盘。
- 回归：voice-http-tts / voice-breeze / her-voice / voice-rvc / audio-duration（含零采样判失败）/ macos / features
  → 70 tests / 70 pass；全量 1714 个测试通过；语法 616 文件；oxlint 0 error / 160 warning；清单 0 待审。

## 1.6.71

- B33 **备份路由合并 + 注入接口收窄**：`src/features/backup-cloud-routes.js`（66 行）并入
  `src/features/backup-routes.js`（71 → 148 行），导出统一为 `registerBackupRoutes`。
  - 两套备份路由共用同一批通用依赖（`backupAction / readBody / getConfig / setConfig`），
    拆两个文件时每个都要各传一遍；合并后共 15 条端点（本机 9 条 + 云 6 条），面板路由快照仍是 **137 条**。
  - 依赖从 **19 个平铺参数收成两个领域对象**：`backup{13}`（打包/恢复/延期会话）与 `remote{6}`（推送任务/WebDAV），
    `host/routes.js` 的备份注册块从 **36 行降到 16 行**；`remoteView`（面板看到的云设置形状）随路由一起迁入，字段不变。
  - 契约与行为零变化：`/backup/*` 全部路径、返回字段、`x-aurabot-backup` 面板标记校验、
    `/backup/remote/cancel` 的取消语义（B32）都原样保留。
- 测试：跟随新注册形状更新 `backup-webdav`（取消路由用例）与 `backup-push-cancel`（静态断言），
  备份相关套件 23 个用例通过；全量 1708 个测试通过；语法 615 文件；oxlint 0 error / 160 warning；清单 0 待审。

## 1.6.70

- B32 **云备份推送可取消 + 失败清理**（`src/core/backup-webdav.js`、`src/host/backup-schedule.js`、
  `src/features/backup-cloud-routes.js`）。此前只有「取消恢复」(`/backup/cancel`)，推送挂在那条 30 分钟超时的
  PUT 上只能等或重启插件。
  - `pushBackup(remote, { signal })` 把调用方 signal 与超时用 `AbortSignal.any` 合并，在途 PUT/DELETE 可中止；
  - 取消抛带 `cancelled` 标记的「已取消」，**不再被包装成「WebDAV 连不上」**（面板能分清取消与故障）；
  - 已上传成功、正在清理旧备份时才取消的：**上传结果保留**，后续 DELETE 停手，消息里给出
    「已取消后续清理，远端可能还留着旧备份」；
  - 调度器每轮推送持有 `AbortController` 并暴露 `cancelPush()`；job 新增 `cancelled` 字段
    （`running/ok/error/result/at` 原契约不变），取消记日志 info 而不是 error；
  - 新增 `POST /aurabot/api/backup/remote/cancel`（路由快照 136 → 137），空闲时如实返回「当前没有在跑的推送」。
- 测试：`test/backup-webdav.test.js` +3（PUT 期间取消 → 不列目录不删旧；清理阶段取消 → 上传保留、只删了 1 个、
  带警告；取消路由真的调 cancelPush）；新增 `test/backup-push-cancel.test.js` 2 个用例（空闲取消、运行中取消 → job 落 cancelled）。
- 回归：全量 1707 个测试通过；backup-webdav / backup-push / backup-push-cancel / backup-api / backup-stage /
  backup / host-routes 相关套件全绿（云备份全程用模拟端点）。

## 1.6.69

- B31 **持久化原子写入与失败清理**（`src/core/store.js`，52 → 72 行；`src/core/config.js` 改用 durable）。
  - **临时文件名唯一**：`<file>.tmp-<pid>-<序号>-<时间36进制>`。旧版只用 pid，进程崩在写到一半之后
    留下的 `<file>.tmp-<pid>` 会被下一次同 pid 的写复用/覆盖，半截内容可能被 rename 成正式文件。
  - **失败清理**：写或 rename 抛错时删掉临时文件，数据目录里不留残渣（备份与清单都按扩展名扫目录）。
  - **可选落盘**：新增 `writeJson(file, value, { durable })`，配置这类「丢了很疼」的文件 fsync 后再 rename；
    热点路径（每次消息写映射）默认不 fsync，保持原来的写入速度。
  - 旧行为与契约不变：6 个导出、同步写、2 空格缩进、BOM 容忍、`.broken-*` 留底逻辑都原样保留。
- 测试：新增 `test/store-atomic.test.js` 7 个用例（200 次写完每次读都是完整 JSON、rename 失败不留临时文件、
  同 pid 旧临时文件不复用不误删、脱敏历史配置读→写→读字段保真、损坏 JSON 留底、BOM、dataDir 契约），
  并附脱敏样本 `test/fixtures/store/legacy-config.json`。
- 回归：全量 1702 个测试通过；config/backup/backup-api/backup-push/backup-restart/backup-webdav/backup-stage/
  platform-config/long-tasks/creative-tasks 相关套件全绿。

## 1.6.68

- B30 **拆分 `src/channels/qq/index.js`**（179 → 154 行）：把两块真职责抽成独立模块，本文件从此只做装配。
  - `features/gate-status.js`（63 行）：网关状态机 + 登录号核对。以前这段和装配混在一起，
    改状态机要通读整份装配；抽出来之后它不直接动补发队列、也不直接停机，只通过
    `onLoginOk(revision)` / `onLoginFatal(reason)` 告诉装配，由装配决定动作。
  - `features/outbox-wiring.js`（46 行）：补发队列接线——定时重试的生命周期、重试阈值、
    `delivered` 事件形状。没有队列时不起定时器（原来这几点散在装配的 30 行里）。
  - `createQqChannel` 对外形状与行为零变化。
- 测试：新增 `test/qq-gate-status.test.js` 4 个用例（核对通过 → ready 且回调带最新代次、
  号不对 → onLoginFatal、断线 + resetAccount 清理、补发接线有/无队列两种定时器行为）。
- 回归：全量 1695 个测试通过；语法 614 文件；oxlint 0 error / 160 warning；清单 0 待审。
  相关套件 e2e / qq-outbox-flush / outbox / gateway-resilience / channels-caps / forward / platform-hub 全绿。

## 1.6.67

- B29 **合并两个纯透传模块**（都属于「一个适配器＝假想接缝」的情况，删除测试都不过）：
  - `src/channels/telegram/adapter.js`（8 行）：只是 `createPlatformAdapter` 的两行装配，没有任何自己的行为。
    合并进 `src/channels/telegram/index.js`，由它导出 `createTelegramAdapter`；`registry.js` 直接从这里取。
  - `src/channels/qq/features/forward.js`（8 行）：只做 `forward: (id) => readForward({ call }, id, {...})` 的柯里化。
    内联到 `src/channels/qq/index.js` 的装配处（`channel.forward` 形状不变），`qq/forward.js` 的 `readForward` 不动。
  - QQ 仍保留 `qq/adapter.js`：它不只是装配，还把 `convert` 换成带表情名的 `convertMessageEvent`。
- 没有用户可见变化：`caps.forward` 仍为 true、`forward(id)` 语义不变、面板与工具不受影响。
- 回归：全量 1691 个测试通过；语法 611 文件（减少 2 个已删文件）；oxlint 0 error / 160 warning；清单 0 待审。

## 1.6.66

- B28 **QQ 系统表情目录收敛到唯一来源**（`src/channels/qq/faces.js`；删除 `features/face-catalog.js`）。
  之前有两套真相：面板走 `createFaceCatalog()`（自己发一次 `fetch_sys_faces`、只合并 byId、无缓存、超时 8s），
  文本里的 `<face:名字>` 转换走 `createFaces()`（缓存一天、合并 byName+byId、超时 15s）。
  后果：同一台机器上「面板看到的目录」和「能转换的名字」会不一致，而且每开一次面板就多一次网关往返。
  - `createFaces()` 新增 `list()`：把**同一份已缓存索引**摊成按编号升序的 `[{ id, name }]`，
    刷新仍由 `refresh()` 负责（一天一次、并发只发一次请求），`list()` 不会额外请求网关。
  - `channels.get('qq').faceCatalog` 改为 `() => faces.list()`，面板路由与调用方不用改。
  - 删除测试通过：`face-catalog.js` 删掉后复杂度没有回到调用点，而是集中在 `faces.js` 一处。
- 测试：新增 `test/faces-catalog.test.js` 3 个用例（升序 + 网关条目合并、面板与文本共用索引只拉一次、
  网关失败只用内置整表且不抛错）。
- 回归：全量 1691 个测试通过；语法 613 文件；oxlint 0 error / 160 warning。

## 1.6.65

- B27 **Telegram 通道契约对齐**（`src/channels/telegram/index.js`，235 → 288 行）。三处实证差异全部补齐：
  - **能力位（caps）只留规范键**：原先声明 `text / reply / images` 三个不在 `channels/index.js` 的 `CAPS` 里的假能力。
    现在 Telegram 只声明规范能力位且全为 `false`（文本、引用、图片是所有平台的核心消息段，不占能力位；
    声明为 `true` 就必须真有对应方法，否则 `validateChannel` 会在注册时拦下）。
  - **传输失败带 `uncertain` 语义**：新增 `TelegramTransportError`。
    超时 / 网络异常 / 5xx → `uncertain: true`（请求可能已到达，消息可能已经发出）；
    Bot API 明确 4xx 拒绝 → 不带 `uncertain`（确定没发出）。此前 Telegram 抛的是普通 `Error`，
    于是 `mind-adapter/reminders.js` 的「不确定不重发」在 Telegram 上恒不成立 —— 超时会重复发提醒。
  - **补 `dispose()` / `resetInbox()`**：`manager.dispose()` 与 host 换号不再走 `ch.stop()` 回退；
    `dispose` 清监听、忘 Bot 身份与 offset；`resetInbox` 把「只处理本次启动之后的消息」基准推到当下，
    不用联网就丢掉积压的旧 update。
- 测试：`test/telegram-channel.test.js` 2 → 7 个用例（caps 规范、超时/网络 uncertain、4xx 不标 uncertain、
  5xx 标 uncertain、resetInbox+dispose）。
- 回归：全量 1688 个测试通过；语法 613 文件；oxlint 0 error / 160 warning。

## 1.6.64

- B26 会话中途切换预设：修掉「切换被记成创建」的最后一环。
  - 真机实测（1.6.63）：用插件直接 `ctx.agentPresets.select(agent, preset)` 切了两次，
    记录出现了，但 `source` 仍是 `create` —— 因为 hub 的包装 `(id, preset) => purge.notePreset(id, preset)`
    把第三个参数 `{ source: 'event' }` **丢掉了**。
  - 修法：`(id, preset, info) => purge.notePreset(id, preset, info)`，`source` 原样透传。
  - 回归：`test/purge-preset.test.js` +1（源码断言：hub 必须透传 info）。
- 本批完整证据链见 `docs/ACCEPTANCE-LOG.md` B25/B26：
  切换前 44 个工具 → `aurabot-social` 后 9 个（本机工具全消失）→ 切回 `aurabot-private-long` 恢复 25 个。
- 回归：全量 1683 个测试通过，语法 613 文件，oxlint 0 error / 159 warning。

## 1.6.63

- B25 会话中途切换预设：**真机跑通了切换**，并据此修掉两处。
  - 实测（mini，探针插件经 cordis.patch.yml 注入，直接调 `ctx.agentPresets.select(agent, preset)`）：
    活跃私聊会话切到 `aurabot-social` 时，**可见工具从 44 个掉到 9 个**（bash/edit/read/write 等本机工具全部消失，
    只剩全局工具 + purge_* + team_task_*）；切回 `aurabot-private-long` 又恢复到 25 个。
    → **切换后权限确实刷新，旧权限没有残留。**
  - 修一：**建会话不再登记预设**。DSH 的 `create({agentPreset})` 会复用工作区里已有的会话
    （实测：请求 `aurabot-social`，拿回的却是 header 为 `standard` 的旧会话），请求值不可信；
    现在「当前预设」只认两处权威来源 —— `agent-preset/selected` 事件，或回落 `agent.preset` / `session.header`。
  - 修二：预登记改成**环形缓冲**（`recentPresets()`，最多 8 条），避免后续记录把切换证据冲掉；
    `GET /aurabot/api/host/preset` 增加 `recent` 字段。
- 测试：`test/purge-preset.test.js` 8 个用例（新增「建会话不登记」源码断言 + 环形缓冲）。
- 回归：全量 1682 个测试通过，语法 613 文件，oxlint 0 error / 159 warning。

## 1.6.62

- B24 修真实缺陷：**「当前预设」记的是请求值，不是会话真实值**。mini 实证 —— 会话
  `session-ec876ab6` 的持久化 header 是 `agentPreset: "standard"`，Aurabot 却把它登记成
  `aurabot-social`（`source=create`），两边不一致；后续按预设注入人格/规则会用错那一套。
  - 根因：`createSessionNow` 在 workspace attach 失败、**重挂到已有会话**时，仍然
    `notePreset(r.sessionId, preset)`，记的是「这次请求的预设」，而那个会话的真实预设是它当初创建时的。
  - 修法：新增纯函数 `presetToNote({ reported, requested, recovered })` ——
    **宿主回报的优先**；新建且宿主没报才用请求值；**重挂且宿主没报就不猜**，
    留给 `presetOfAgent` 回落到 `agent.preset` / `session.header`（那才是事实）。
  - 同批带上 B23 的取证出口：`notePreset` 记 `lastPreset{sessionId, preset, source, at}`、
    `agent-preset/selected` 标注 `source: 'event'`、新增只读 `GET /aurabot/api/host/preset`（路由快照 135→136）。
- 测试：`test/purge-preset.test.js` +1（宿主的优先 / 新建用请求值 / 重挂不猜）；
  `test/host-tools-route.test.js` +2（切换后立刻是新预设且 `source=event`、无 session 不炸）。
- 回归：全量 1681 个测试通过，语法 613 文件，oxlint 0 error / 159 warning。

## 1.6.61

- B23 会话中途切换预设：补上**只读取证出口**，让「notePreset 是否在正确时机生效」可以被实测。
  - `purge-scope` 的 `notePreset(sessionId, preset, { source })` 现在同时记下 `lastPreset`
    （`{ sessionId, preset, source, at }`），并新增 `lastPreset()` 只读访问器；
  - `session-events` 在接住 `agent-preset/selected` 时标注 `source: 'event'`（建会话时是 `create`）；
  - 新增只读接口 `GET /aurabot/api/host/preset?session=<id>` → `{ presetFor, last }`，路由快照 135 → 136；
  - `host.js`/`host/routes.js` 把 purge 实例递给路由表（原先路由拿不到）。
- 为什么加这个：没有出口就没法回答「切换之后她记的是新预设还是旧 preset」。加了之后，
  真机切一次预设，接口立刻能看出「值变了、来源是 event、会话键归一化正确」。
- 测试：`test/host-tools-route.test.js` +2（切换后立刻是新预设且 source=event；没给 session 也不炸）。
- 回归：全量 1680 个测试通过（+2），语法 613 文件，oxlint 0 error / 159 warning。

## 1.6.60

- B19 补上一轮欠的第 1 号实机证据：**会话中途换预设**现在真的会被记录。
  - `src/chat/session-events.js`：在 `chatId` 兜底**之前**接住宿主事件 `agent-preset/selected`，写入
    「当前预设」。放在前面是因为换预设的事件可能早于任何聊天映射，放在后面会被直接丢掉。
  - `src/integration/purge-scope.js`：新增 `presetKey()` 归一化。hub 的 `sessionKey` 会剥掉 `session-`
    前缀，而此前「记录用剥过的、查询用原始的」，两边对不上 —— 换过预设的会话会退回读 header（就是过期值）。
    现在记录/查询/遗忘三处都走同一个归一化。
  - `src/chat/mount.js`：会话卸载时 `forgetPreset`，这张表不再只增不减。
- 测试：`test/purge-preset.test.js` 从 4 个用例增到 6 个 —— 新增「带前缀 / 不带前缀都能查到」与
  「`agent-preset/selected` 事件会更新当前预设」。
- 回归：全量 1678 个测试通过（+2），语法 613 文件，oxlint 0 error / 159 warning。

## 1.6.59

- B18 会话/权限：把「这套挂载该不该收窄宿主维护工具」从 `chat/mount.js` 里抠成**纯函数深模块**
  `src/chat/mount-plan.js`（52 行）。原来这段埋在 40 多行 `mount()` 中间，要验证必须造真 agent、
  真宿主工具服务、真配置；现在它只收事实、只返回结果。
  - 接口只有一个函数：`planMount({ chatKind, level, groupLevel, botQQ, ownerRevision, detected, denied, toolNames, generation })`
    → `{ ownerMaintenance, denyMaintenance, maintenanceKey, key }`。
  - **豁免收窄的三个条件写在一处**：私聊 + 本轮 `full` + 配置里 `levelFor` 也是 `full`，三者缺一不豁免。
    这条规则被改错就是陌生人拿到 `purge_apply`，所以值得单独一层并直测。
  - 挂了两个只读入口：`GET /aurabot/api/host/tools`（上一批）与新增
    `GET /aurabot/api/host/mount-plan?chat=…&level=…` —— 不用发真消息也能看到群聊/私聊两条路径的收窄结果。
- 顺带修掉一处「读不出还当没有」的隐患：`levelFor` 从 `core/group-policy.js` 取是错的
  （那里没有这个导出，只有 `policyFor`），与 hub 一致应从 `chat/access.js` 取。
- 测试：`test/mount-plan.test.js`（6）——收窄条件四种非豁免组合、名单副本隔离、指纹四要素、
  换管理员必须换键、空输入降级；`test/host-tools-route.test.js` 增 1 例走 `/host/mount-plan`。
- 回归：全量 1675 个测试通过（+7），语法 613 文件，oxlint 0 error / 159 warning；路由快照 134 → 135。

## 1.6.58

- B17 rc.3 宿主接触面的**运行时取证**，含真机上暴露、单测发现不到的两处适配缺陷。
- 取证：`src/integration/host-tools.js` 的四条发现路径收敛为 `describeDiscovery(agent)` 并**标注来源**
  （`restrictableNames` / `knownNames` / `probe` / `unknown`）；挂载时记录
  `{ source, names, chatId, sessionId, at }`；新增 `probeGlobalTools(tools)` 对宿主全局视图只读探测；
  新增只读接口 `GET /aurabot/api/host/tools`（`last` + `probe`），路由快照 133 → 134。
  `names: null`（不知道，是放宽权限的方向）与 `[]`（确实没有）严格区分。
- **缺陷一（inject）**：插件 `inject` 没声明 `tools`。cordis（rc.3 `@deepseek-ai/cordis/lib/index.js:1257`）
  对未声明的服务属性读取直接抛 `cannot get property "tools" without inject`，面板一调新接口就 `ok:false`。
  修：`inject` 补 `'tools'`；路由侧仍保留降级（宿主没这个服务时如实报 `probe.view: none` 并带原因）。
- **缺陷二（豁免路径不探测）**：管理员完整权限的私聊会短路掉探测
  （`ownerMaintenance ? [] : toolNames()`），于是最该被看见的那条路径恰好没有记录，`last` 一直是 null。
  修：照常探测、只在非豁免时才用结果做收窄；探测是只读的，不改变收窄行为。
- 测试：`test/host-tools-runtime.test.js`（5）、`test/host-tools-route.test.js`（4，含「未注入 tools」
  与「无 tools 服务」两种降级）；`test/integration-architecture.test.js` 的接缝断言改成匹配
  `purgeScope.toolNames(agent[,)]`（接缝不变，只是多了上下文参数）。
- 回归：全量 1668 个测试通过（+9），语法 611 文件，oxlint 0 error / 159 warning。

## 1.6.57 / 1.6.56（内部候选，未发布）

- 与 1.6.58 相同的取证改动，但分别缺 `inject: 'tools'` 与「豁免路径也探测」，真机验收不通过，未打 tag、未发布。

## 1.6.55

- B15 拆 `backup.js` 第三刀：**恢复的发布事务**独立成 `src/core/backup-publish.js`（97 行），`backup.js` 767 → 689 行
  （三刀累计 1059 → 689）。搬走：
  - `withRestoreStage`（单飞锁）、`publishStage`（先写 `.restore-publish.json` 日志 → `runRestoreMoves` 换上去 →
    成功才删日志）、`recoverPublish`（启动/取消/新导入前按日志决定「继续回滚」还是「只清旧目录」）、
    以及锁的只读视图 `restoreBusy()`（`cancelRestore`/`retryPendingSessions` 等入口用它做互斥）。
- 这一刀敢动，是因为**上一批先补了 6 个直接用例**（非 zip 被拒、暂存可查、重复暂存被拒、取消幂等、
  入口挡空输入、取消后不留残留）。没有那些测试，搬这段等于把风险藏起来。
- 切分脚本第二次踩同一个坑的边缘：按行号删除时把 `stageBackup` 的收尾 `}` 一起吃掉了
  （`SyntaxError: Illegal return statement`）。这次直接改用「从 `git show HEAD:` 取原始文件 + 按函数名 + 花括号配对」，
  并把脚本写成只在成功匹配后删除 —— 之后一次通过。
- 回归：全量 1656 个测试通过，语法 607 文件，oxlint 0 error / 19 warning。

## 1.6.54

- B14 拆 `backup.js` 第二刀：把**路径安全层**整段搬到 `src/core/backup-fs.js`（135 行），`backup.js` 899 → 767 行。
  搬走：`dataBoundary`（真实根 + inode 边界）、`checkPath`（逐段 lstat + realpath + 祖先链 key）、
  `safeName`（拒绝 `../`、Windows 保留名、控制字符）、`openCheckedOutput`/`verifyFile`/`removeChecked`、
  `moveChecked`/`runRestoreMoves`。
- 为什么先搬这一层：其余所有落盘动作（打包、发布、回滚、会话恢复）都建在它上面。把它单独拿出来之后，
  再拆「发布/回滚」时不用在两个文件之间来回看边界检查。
- 过程里踩了个自己的坑，记在这里：第一版用「按行号批量删除」切分，三个单行箭头函数的匹配范围互相重叠，
  把 `walk()` 切成了碎片（语法检查立刻报 `SyntaxError: Unexpected token '}'`）。改成**按函数名 + 花括号配对**
  定位后一次通过。教训：切分脚本要比它切分的代码更严格。
- 顺带清掉因搬迁而不再使用的 5 个 fs/path 导入。
- 回归：全量 1656 个测试通过（含上一批新增的 6 个暂存用例）；语法 606 文件，oxlint 0 error / 19 warning。

## 1.6.53

- B13 恢复路径补直接测试，顺带修掉一个小泄漏。写测试前先说清现状：`.restore` 发布与 journal 回滚这段
  **只有一条端到端用例**（备份 → 恢复 → 重启），失败分支一条都没测过。
- 新增 `test/backup-stage.test.js`（6 个用例）：
  非 zip 被拒且不留待恢复项、真备份暂存后可查到 pending、**重复暂存被单飞锁拒绝**、
  取消幂等、`stageReceivedBackup` 入口挡住空/非 Buffer、取消后数据目录不留 `.restore-*` 残留。
- 写测试时发现一个真实小泄漏：`cancelRestore()` 没清数据目录根部的 `.restore-stage-id`
  （`publishStage` 放上去的阶段号）。它不是致命问题（在备份 `SKIP` 名单里，下次发布会覆盖），
  但「取消」应该什么都不留 —— 补上清理，测试保持严格断言而不是放宽。
- 写测试本身也踩了两次：`stageRestore` / `stageReceivedBackup` 都是**异步**函数，第一版用
  `assert.throws` 导致未处理的 rejection 与卡住的单飞锁；改成 `assert.rejects` + `await` 后正常。
- 回归：全量 1656 个测试通过（新增 6 个），语法 604 文件，oxlint 0 error / 19 warning。

## 1.6.52

- B12 云备份后端分家：`src/core/backup-push.js` **469 → 285 行**。
  - `src/core/backup-webdav.js`（160 行）：WebDAV 整条链——地址/凭据校验（含坚果云 `/dav` 自动补全）、
    MKCOL 建文件夹、PROPFIND 列目录、下载、上传后按份数清理；
  - `src/core/backup-shared.js`（45 行）：两个后端共用的东西——测试钩子 `pushHooks`、令牌打码 `redact`、
    保留计划 `prunePlan`、文件名/分支白名单正则、`validateCandidate`；
  - `backup-push.js` 只剩 Gitee（git）那条链，并按老名字 re-export
    `pushHooks`/`redact`/`prunePlan`/`listWebdavBackups`/`downloadWebdavBackup` —— **对外 API 一个字没改**。
- 为什么按后端分而不是按「工具/业务」分：这两条链互相不调用，只是共用打码与文件名规则；
  混在 469 行里只能靠注释分界，分家之后各自 160 / 285 行，出错时不用在两套协议之间跳。
- 回归：全量 1650 个测试通过；备份相关四个测试文件 51 个用例全过（backup / push / webdav / system-processes）；
  语法 605 文件，oxlint 0 error / 19 warning。

## 1.6.51

- B11（`hub.js` 拆分第一刀）：把 4 个**纯函数**从 1459 行的组合根里搬出来，新建 `src/chat/hub-pure.js`（45 行）：
  `withoutImageBlocks`（只留指定图片，连带它前面的「下一张图的来源」标记）、`keyOf`（模型身份键）、
  `flatHistory`（网关历史压成「谁：说了什么」，单条截断 120 字），以及 `IMAGE_SOURCE_PREFIX` 常量。
  hub 1433 行。
- 这几个以前只能通过整条消息链路间接验证；现在有 `test/chat-hub-pure.test.js` 5 个直接用例
  （含「来源标记跟着图一起消失」「第 4 条截到 120 字」这种以前没人测的细节）。
- 只是搬家 + 加测试，行为不变：hub 的调用点签名一个字没改。
- 回归：全量 1650 个测试通过（新增 5 个），语法 601 文件，oxlint 0 error / 158 warning。

## 1.6.50

- B10 终验。这一批不改产品行为，改的是「这份清单能不能被人核对」。
- **清单依据对齐现实**：抽样发现部分已执行结论的依据还停在改前（`host.js` 记「855 行」实际 664、
  `config.js` 记「844 行」实际 177）。逐条改成执行后的事实（12 条），并把「随发布变动」的 9 个文件
  （CHANGELOG/README/package.json/client.js/清单自身…）改成「行数见清单『行』列」——它们每次发版都变，
  写死行数必然漂移。现在清单里「证据首句行数」与实际行数的偏差是 **0/688**。
- **测试文件的审计行交给自动结论**：删掉 190 条人工行（`test/**`），由 `autoVerdict` 生成，
  依据写明「验证依据是全量运行」。源码/客户端/脚本/文档仍必须人工结论。
- **终验做成可复跑的脚本**：`scripts/verify-release.mjs`（`npm run verify`）——
  ① 复算全仓清单并要求 0 待审；② 把记录里 19 个版本的 sha256 与 GitHub Release 资产的 digest 逐条比对；
  ③ 校验 `package.json` 版本 = 最近 tag。只读、任一项失败非 0 退出。
  第一次运行时它报「还有 1 个待审」——正是它自己这个脚本还没有审计结论，闸门确实有牙。
- **e2e 的间歇失败查清了**：`until()` 默认 8 秒是按「机器空闲」定的，全量套件满载时不够用；
  独立跑 4/4 通过、只在满载时偶发。放宽到 20 秒并在注释里写明理由——条件本身仍然必须成立。
- **19/19 个 Release 资产的 sha256 与本地记录逐字节一致**（脚本输出见验收记录）。
- 回归：全量 1645 个测试通过，语法 600 文件，oxlint 0 error / 158 warning，清单 688 行 0 待审。

## 1.6.49

- B9 清单闸门稳定化：这条闸门这一路把流水卡了 6 次 —— 每加一个测试文件、每写一份 `docs/repo-audit/*.json`
  都要人工补一行审计，而**测试文件的依据本来就是「全量跑过」**，手写一行只会变成负担。
  - `scripts/repo-inventory.mjs` 新增 `autoVerdict()`：`test/**` 自动记 `keep`（evidence 写明「验证依据是全量运行」），
    `docs/repo-audit/**` 自动记 `keepGenerated`；
  - 源码 / 客户端 / 脚本 / 文档**仍然必须人工结论** —— 闸门另加一条反向断言：
    `src/host.js`、`client/client.js`、`scripts/*.mjs`、`docs/HANDOFF.md` 这类文件绝不能被自动放行；
  - 清理 18 份 `batch*-additions.json` 里「自己审计自己」的冗余行（共 18 行），现在由自动结论覆盖。
- 新增 `npm run inventory`，清单生成有可发现的入口（原来只能记 `node scripts/repo-inventory.mjs --write`）。
- 实测：临时加一个测试文件 → 清单 `待审 0`，闸门直接通过；删掉后重生成仍然 0。
- 回归：全量测试通过，语法 599 文件，oxlint 0 error / 158 warning。

## 1.6.48

- B8（第三刀）「当前预设」的来源加固：`presetOfAgent` 原来只看 `session.header.agentPreset`，
  而宿主的 `dsh-agent-preset-registry` 文档写得很清楚——header 只记**创建时**的预设，
  会话中途换过预设不会改它，重建要读 `agentPreset` 投影。
  - 新增 `createPurgeScope().notePreset(sessionId, preset)`：建会话成功时（含重挂成功）记下当前预设；
  - `presetOfAgent(agent, lookup)` 优先级改为 **自记 > `agent.preset` > header**；
  - `installPromptGuard` 把 `presetFor` 沿调用链下传，监听器不再直接摸 header；
  - 新增 `forgetPreset`，会话销毁时可清（当前由 hub 决定何时调用）。
- 新增 `test/purge-preset.test.js`（4 个用例）：优先级、header 过期场景、取不到 id/抛错、遗忘。
- 回归：全量 1644 个测试通过（新增 4 个），语法 599 文件，oxlint 0 error / 158 warning。
- 行为影响面：只在「Aurabot 自己建的会话中途换过预设」时才会用到新路径；没换过预设的会话结果不变。

## 1.6.47

- B8（第二刀）宿主工具发现加固：`src/integration/host-tools.js` 原来只有两条半路径，最脆的一条靠
  正则匹配宿主英文报错。现在按可靠性排成四条：
  1. `tools.view(agent).restrictableNames`（rc.3 有，首选）；
  2. `tools.view(agent).knownNames` —— 前一个字段改名时的备份，**新增**；
  3. 探针 `restrict({ deny: [probe] })` 触发报错，从文案里读名单；
  4. 都不行 → 返回 `null`（未知），不再假装是空名单。
- 解析逻辑抽成 `parseKnownToolNames(message)` 并单独测：容忍引号、中文冒号、逗号/中文逗号、`(none)`。
- 探测失败时只打 `debug`（这个函数每挂载一个会话就走一次，`warn` 会刷屏）；
  失效信号由测试与面板状态承担，不再每轮写日志。
- 新增 `test/host-tools.test.js`（9 个用例）覆盖四条路径 + 解析容错 + 前缀过滤。
- 回归：全量 1640 个测试通过（新增 9 个），语法 598 文件，oxlint 0 error / 158 warning。

## 1.6.46

- B8（第一刀）本地脚本的信任链真正落地（安全相关）：
  - 现状是「声明了但没执行」——`approved()` 写好了没人调用，`status()` 把 `approved` 硬编码成 `true`，
    面板的「确认这个脚本」按钮永远不出现，**改过的脚本照样被静默执行**。
  - 现在：`call()` 在导入脚本前先查信任状态；首次使用按 TOFU 记下当前指纹并放行；
    之后脚本被改过 → 直接拒绝并提示「去面板『本地脚本』里点『确认这个脚本』再用」。
  - `status()` 改报真实状态（`approved` / `firstUse`），并且**只查询不写盘** —— 打开面板不会顺手信任脚本。
  - 降级路径不变：本地脚本被拒时，TTS/生图等模块照旧回退到内置引擎，不会把功能卡死。
- 新增 `test/local-trust.test.js`（4 个用例）：TOFU、改脚本被拒、确认后恢复、status 只读。
- 回归：全量 1631 个测试通过（新增 4 个），语法 597 文件，oxlint 0 error / 158 warning。

## 1.6.45

- B7（第二刀）面板表单小工具收敛：**省的不是行数，是「改一处忘一处」**。
  - `f.secret(path, props)`：密钥框的 `type=password` 与占位文案（已保存 → 「不改就留空」）压成一个方法，
    13 处手写收敛到 1 处；文案差异用 `savedText` / `fallback` 参数保留，界面文字不变。
  - `notify(result, fallback)`：成功绿、失败红、文案取 message —— 21 处
    `toast(r.message, r.ok ? 'ok' : 'err')` 改成一个调用。
  - `secretPlaceholder(saved, opts)`：不走 `f` 的两处（extPage 的通用字段、imageFallbacks 的本地 input）也复用它。
- 新增 `test/client-form-kit.test.js`：面板片段里不许再手写这两种模式，且三个共享实现必须各自只有一份。
- 生成物 `client/client.js` 5783 → 5809 行（多了共享实现的 26 行）；这是刻意的取舍：
  13 处密钥文案与 21 处提示以后只改一个地方。
- 回归：全量 1627 个测试通过（新增 3 个守卫），语法 596 文件，oxlint 0 error / 158 warning。
- 过程中被 lint 抓住一次作用域问题：`toast` 是页面组件拿到的 prop（在 aurabotPage.js 里创建），
  不是模块级函数；`notify` 改成显式收 `toast` 作为第一个参数后解决。

## 1.6.44

- B7（第一刀）面板样式清死码：`client/parts/styles.js` 739 → 634 行，删掉 108 条规则 / 37 个没人用的类名
  （其中 28 个 `.ab-pm-*` 是已删页面的遗留，83 行纯死代码），生成物 `client/client.js` 5887 → 5783 行。
  死类名判定不只比字面量：还检查了 `ab-hit-${x}` 这类动态前缀，以及 `.ab-pm-search .ab-sel` 这种
  「根类名已死、复合选择器永远匹配不到」的写法（第二轮又删了 5 条）。`.ab-select` 没元素使用，从三条分组选择器里摘掉。
- 新增 `test/client-css.test.js`：样式里每个 `.ab-*` 类都必须有人用（含动态拼接前缀），
  `var(--ab-*)` 必须都有声明。以后删页面忘了删样式会直接红。
- 回归：全量 1624 个测试通过（新增 2 个），语法 595 文件，oxlint 0 error / 157 warning。
- 界面行为不变：只是删掉不可能匹配的规则。

## 1.6.43

- B6（第二刀）适配层门面化：`mind-adapter` 原来有 13 条 import 直连 `mind/clock.js`、`mind/budget.js`、
  `mind/memory/vectors.js` 等内部文件。现在只认两个入口——core 的通用件、`mind/index.js` 门面：
  - 通用工具搬进 core（旧路径留一行兼容出口）：`mind/clock.js` → `core/clock.js`（246 行）、
    `mind/budget.js` → `core/tokens.js`（54 行）、`mind/memory/words.js` → `core/keywords.js`（46 行）；
  - 心智自己的策略函数由门面统一导出：`paramOf`、`effortForScene`、`speechScene`、`wantsMeal`、
    `wantsOwnerChat`、`createEmbedClient`、`createRerankClient`、`parseJson`（`shortId`/`placeOf` 本来就有）；
  - 适配层对自己目录内的 `local-runner.js`（上一版搬过来的）直接引用，不再走兼容出口。
- 新增 `test/adapter-facade.test.js`：断言 mind-adapter 只能从 `../mind/index.js` 取心智能力，
  并断言门面把适配层要用的 10 个策略函数都导出了。
- 回归：全量 1622 个测试通过（新增 2 个），语法 594 文件，oxlint 0 error / 157 warning。

## 1.6.42

- B6（第一刀）心智核心的分层修正，两处「放错层的代码」归位：
  - `src/mind/local/runner.js`（177 行 mlx_lm 进程管理）→ `src/mind-adapter/local-runner.js`。
    它只依赖 node 内置、只被 mind-adapter 的三处与一个测试使用，心智核心自己从不调用；
    现在 `src/mind/` 里连 `child_process` 都不出现了。旧路径保留一行兼容出口。
  - `MAX_PERSONA_CHARS` 从 `persona/personas.js` 下沉到 `src/core/persona-limits.js`。
    它造成「心智核心反向依赖 persona」这唯一一条上行边；常量放中性层后两边都从 core 取。
    `personas.js` 仍 re-export，对外契约不变。
- 新增 `test/mind-layering.test.js`：mind 只许依赖 mind 与 core；兼容出口走显式白名单且必须是
  「一行 re-export」；并断言 mind 里不出现 `child_process`。
- 回归：全量 1620 个测试通过（新增 2 个），语法 590 文件，oxlint 0 error / 157 warning。

## 1.6.41

- B5（第五刀）`backup.js` 1059 → 897 行：把备份用的 **ZIP 编解码**整段搬到 `src/core/backup-zip.js`（198 行）——
  写本地头/中央目录、读中央目录、边解压边校验 CRC，以及格式上限（4GB / 32MiB 目录 / 8GiB 展开等）。
- 读目录时的「哪些路径能进备份」是业务规则，没有跟着搬：`readEntries` 现在收一个 `checkName` 钩子，
  `backup.js` 把自己的规则（safeName + skipped + 历史遗留标记）原样传进去。模块本身不含策略判断。
- 保留原样：发布（`.restore` 事务 / journal 回滚）、会话恢复、保留策略、检查与列表都不动——
  这些动的是数据恢复路径，换文件解决不了问题，留给后续批次配合直接测试再做。
- 回归：全量 1618 个测试通过，其中备份相关的 4 个测试文件（backup / backup-restart / backup-webdav / backup-push）
  共 45 个用例全过；语法 587 文件，oxlint 0 error / 157 warning。

## 1.6.40

- B5（第四刀）分层修正：`src/core/` 对上层（chat / channels / features / voice / song / mind / module）的反向依赖
  从 **10 条降到 0 条**。做法是「纯逻辑下沉 + 旧路径留一行兼容出口」：
  - `channels/ids.js` → `core/ids.js`（133 行，0 依赖）
  - `chat/access.js` → `core/access.js`（147 行，只依赖 ids）
  - `chat/group-policy.js` → `core/group-policy.js`（145 行，0 依赖）
  - `chat/chat-model.js` → `core/chat-model.js`（65 行，0 依赖）
  - `channels/qq/features/diary/qzone-audience.js` → `core/qzone-audience.js`（51 行，0 依赖）
  - `voice/wav.js` → `core/wav.js`（60 行，0 依赖）
  - 新增 `core/sticker-path.js`（18 行）与 `core/delivery-text.js`（24 行），替掉
    `core/media → features/stickers` 与 `core/bridge → chat/reply` 两条真反向边
  - 旧路径全部保留为「一行 re-export」，现有 import 一处都不用改（对外契约不变）
- 新增 `test/core-layering.test.js`：core 只许依赖 core 与内置模块；兼容出口必须只剩一行 re-export，
  防止有人把实现又写回去、让边界重新烂掉。
- 回归：全量 1618 个测试通过（新增 2 个），语法 586 文件，oxlint 0 error / 157 warning。

## 1.6.39

- B5（第三刀）`config.js` 拆分：844 行 → 三份，按「数据 / 规则 / 磁盘」分开
  - `src/core/config-defaults.js`（261 行）：DEFAULTS 表，纯数据；
  - `src/core/config-normalize.js`（430 行）：normalize + deepMerge + 一组小工具（isObj/bool/num/qq…）；
  - `src/core/config.js`（177 行）：只剩读盘、存盘、对外公开、面板合并，并 re-export `DEFAULTS` / `normalize`（对外契约不变）。
- 等价性用老实现直接对照：把 1.6.38 的 `config.js` 临时放回仓内，对 10 组输入（空配置/老向导/脏值/语音段/
  人格/通知/平台镜像/生图回退/旧称呼/null 与数组）逐一比对 `normalize()` 输出，全部一致；`DEFAULTS` 也逐字节一致。
- 三个源码契约测试按新结构改了读取范围（默认值读 defaults、归一化读 normalize），断言的事实一条没放松。
- 回归：全量 1616 个测试通过，语法 577 文件，oxlint 0 error / 157 warning。

## 1.6.38

- 修线上故障（自 1.6.9 起潜伏）：`hub.js` 调用 `createGroupContext` 时漏传 `pending`，
  而 `group-context.js` 的 `addGroupImages` 第一行就是 `pending.get(msg.chatId)`。
  表现是群消息进到「有待发队列 + 带图」这条路上时抛
  `[error] [core] 处理消息出错： Cannot read properties of undefined (reading 'get')`，整条群消息被丢掉。
  1.6.37 给这条日志补了堆栈后，用「工厂参数 vs hub 实参」的机械核对定位到它。
- 新增 `test/chat-wiring.test.js`：扫 `src/chat/*.js` 每个工厂解构的参数与 hub 的调用实参，断言「必须传齐」，
  反向再断言「没有僵尸参数」。拆文件时少传依赖这类问题，从此在提交前就能发现。
- 顺带清掉 5 个死参数（传进来从未使用）：`group-context` 的 `attentionRetryTimers`、
  `run-subagent-turn` 的 `getMind`、`run-system-turn` 的 `chatOfSession`/`isOwner`/`parseChat`、
  `session-create` 的 `getMind`。lint warning 164 → 157。
- 新增 `test/group-context-images.test.js`（3 个用例）直接覆盖崩溃那条路：入队并标 mediaPending、
  无待发队列时安静返回、到上限不再塞图。
- 回归：全量 1616 个测试通过（新增 5 个），语法 575 文件，oxlint 0 error / 157 warning。

## 1.6.37

- B5（第一刀）core 的 zip 读取去重：社区模块安装那份内联解析器（40 行）搬进 `src/core/zip.js` 的
  `readZipStrict`，`community.js` 只留一层包装（328 → 296 行）。严格版的检查逐条保留：
  拒绝加密、拒绝路径穿越、限制解压总大小、逐条校验 CRC 与长度（报错文案不变，`test/community.test.js` 原样通过）。
- 顺带修掉刚引入的一个坑：`inflateRawSync({ maxOutputLength: Infinity })` 会抛 `RangeError`，
  现在只在给了有限上限时才传（默认路径不再可能踩到）。
- 记录判定依据：仓里三种读取者**不是重复实现**，而是三种安全边界——
  宽松内存版（模型权重包，挑文件用）、严格内存版（网络下载的模块包）、流式版（备份文件，边解边写盘 + 4GB 上限）。
  合并前两种的解析逻辑、保留各自策略；流式那份不动，理由写在 `zip.js` 的注释里。
- 新增 `test/zip-readers.test.js`（6 个用例）：宽松版的 want 过滤、严格版的正常解包/穿越/加密/CRC/大小上限。
- 消息处理出错时日志补上位置（原来的 `处理消息出错：xxx` 查不到是哪一行；2026-11-26 线上出现过一次
  `Cannot read properties of undefined (reading 'get')`，因此改成连打前三帧）。
- 回归：全量 1611 个测试通过（新增 6 个），语法 573 文件，oxlint 0 error / 164 warning。

## 1.6.36

- B3（第二刀）会话事件状态机：`src/chat/session-events.js` 从 230 行降到 215 行，依赖 43 → 41。
  「这次 token 该记在谁名下」的规则抽到 `src/chat/usage-accounting.js`（50 行）：
  四类 token 求和、system 会话累 `st.system.tokens`、紧跟 `tool/call` 的那次算到工具所属模块、
  其余按 `sessionTarget` 的 provider/model；`recordUsage` 抛错不影响这一轮。
- 新增 `test/chat-session-events.test.js`（222 行 10 个用例）：这个状态机原来 0 直接测试、只靠 e2e 间接覆盖。
  现在用假依赖袋直接钉住七条判定——正常一轮发一次、旧会话不发但释放、隐私拦截改发 `[沉默]`、
  非正常结束不发、工具用量归模块、system 轮次交 promise、调试等待方收正文；另 3 个用例测记账模块。
- 回归：全量 1605 个测试通过（新增 10 个），语法 572 文件，oxlint 0 error / 164 warning。
- 行为不变：`hub.js` 只多一行装配（`createUsageAccounting`），其余调用点位不动。

## 1.6.35

- B3（第一刀）聊天中枢：把「单一注意力」的排序与放行规则从 `src/chat/hub.js` 搬进
  `src/chat/attention.js` 的 `createAttentionRanking`——它原来埋在 40 多个共享状态中间、0 直接测试。
  现在只依赖 6 个入口（ownerIn/getMind/attentionQueue/busy/pending/flush/isBusy/isDisposed），可直接测。
- 新增 `test/chat-attention-ranking.test.js`：优先级（管理员 3 > 私聊 2 > 必须回 1 > 普通 0）、
  单一注意力压制、`ownerCuts` 豁免、放行顺序（管理员优先再按到达时间）、有聊天在回复时不放行。
- `hub.js` 1471 → 1455 行；行为不变（全量测试与 B2/B4 的闸门照旧）。
- 回归：全量 1595 个测试通过（新增 6 个），语法 570 文件，oxlint 0 error / 164 warning。

## 1.6.34

- B4 渠道层契约补齐（两处真实缺陷，都有先红后绿的回归）：
  - `profile` 功能的 `files: ['qq-profile.js']` 会被 `module-registry.fork()` 解析成不存在的 `src/qq-profile.js`，
    面板「复制内置模块」必 ENOENT。改成 src 相对路径，并新增 `test/module-files-paths.test.js`
    校验所有内置模块/QQ 功能的 `sourcePath` 与 `files` 都真实存在、写法统一。
  - QQ 的 `caps.recall` 一直是 `true`，但连接上根本没有 `recall` 方法（只声明没实现）。
    补上 `recall(messageId)`（走 `delete_msg`），并在 `validateChannel` 增加 caps↔方法校验：
    声明了某项能力却没有对应方法，注册时直接报错。新增 `test/channels-caps.test.js`。
- 回归：全量 1589 个测试通过（新增 8 个），语法 569 文件，oxlint 0 error / 164 warning。
- 对外契约不变：caps 取值不变（QQ 的 recall 从「假的 true」变成「真的能用」），路由表不变。

## 1.6.33

- B2 面板写操作闸显式化：新增 `src/host/post-only.js`（20 条「需要请求包体」的路径白名单），
  `route()` 的闸门改成「路径词根 ∪ 显式登记」，两条都不满足才放行 GET。
  修掉的真实缺陷：`GET /aurabot/api/notice/toggle` 会拿到空包体，把「审批通知」开关写盘；
  `/debug/say`、`/modules/tool`、`/mind/permission/decide` 同类问题一并拦住（现在统一 405 + `Allow: POST`）。
- 新增 `test/panel-post-only.test.js`：源码契约（读包体的 route 必须登记）、无僵尸条目、GET 必 405、
  以及一条「GET 不再改配置」的行为回归——它在旧闸门下失败、新闸门下通过。
- 新增 `src/panel/route-kit.js`：`MIND_OFF` 与 `ok/fail` 收成一份，5 个心智路由文件不再各写一遍同样的回执。
- 回归：全量 1581 个测试通过（新增 4 个），语法 567 文件，oxlint 0 error / 164 warning。
- 路由表不变（133 条），`/aurabot/api/*` 的路径与返回字段不动；重复路由按「对外可能有人调」保留，不动契约。

## 1.6.32

- B1 宿主组合根瘦身：`src/host.js` 855 → 658 行，拆出四个文件——
  `src/host/routes.js`（21 处面板路由注册收敛成 `registerAllRoutes(d)`，133 条路由的唯一入口）、
  `src/host/backup-schedule.js`（云备份 pushJob/pushTimer/pushDueAt 与失败重排）、
  `src/host/mind.js`（心智装配的 18 个回调）、`src/host/avatar.js`（头像位置与状态）。
- 新增 `test/host-routes.test.js` + `test/fixtures/host-routes.json`：面板路由表快照，增删改必须显式更新。
- 顺手修掉一个隐患：云备份定时器原来定义在路由注册之后，`setConfig` 早调用会踩 TDZ；现在调度器在组合根里先建后传。
- 回归：全量 1577 个测试通过（新增 2 个），语法 564 文件，oxlint 0 error / 164 warning（比上一版少 1 条）。
- 行为与对外契约不变：133 条路由逐条一致，`/aurabot/api/*` 返回字段不动。

## 1.6.31

- 修语音条发不出去：QQ 的 record 段必须带 duration。以前只靠 ffmpeg 探时长，机器上没装 ffmpeg 时就一直不带，网关一律以 `Input does not contain a known duration` 拒收（Mac mini 实测 25 次全失败，语音从没成功过）。现在自带 WAV / MP3 / OGG / M4A 容器解析，不依赖 ffmpeg，认不出才回落 ffmpeg。
- 修空语音条：`say` 失败时仍会留下只有文件头的 AIFF，转出的 WAV 是 0 采样（正好 4096 字节），旧的大小校验放过了它，等于发一条没声音的语音。现在检查 `say` / `afconvert` 退出码，并要求合成结果真有音频，否则改发文字。
- 实测：带上 duration 走真实 OneBot 网关发送返回 `retcode 0`；解析出的时长与 macOS `afinfo` 一致（6.540 对 6.540125）。
- 回归：全量 1572 个测试通过（新增 10 个音频时长/空音频用例）。
- 新增全仓清单与审计口径：[REPO-INVENTORY](docs/REPO-INVENTORY.md) 覆盖 627 个文件（含未提交新文件），每个文件有归属、结论与可核对证据；口径见 [REFACTOR-PLAN](docs/REFACTOR-PLAN.md)，由 `scripts/repo-inventory.mjs` 生成、`test/repo-inventory.test.js` 守住不漂移。
- 新增 [HOST-COMPAT](docs/HOST-COMPAT.md)：逐条核对插件用到的宿主符号在 DSH `0.2.2-rc.3` 里是否存在，结论是**没有仅服务 rc.5 的代码**；purge 1.7.20 判定同批记录。
- README / README_EN 与实测对齐：版本 1.6.31、测试 1572、语法 558 文件、宿主要求改为 DSH `0.2.2-rc.3`（不再是「或更新版本」）；1.5.11 的旧版本小节改成能力细节。
- CI：去掉已删除分支 `beta/v1.5.10` 的触发，补 client 构建漂移检查与全仓清单闸门；`.gitignore` 补 `*.tgz`。
- 文档纠错：HANDOFF / MODULE-TUTORIAL 的 Node 版本统一到 24；P2-MIGRATION 的 modules.js 行数与 state Map 数量按实测更正。

## 1.6.30

- 最终审计：发布包 432 个条目全部在 package/ 下，没有日志、会话、配置或备份混入。
- HANDOFF/功能说明版本同步到 1.6.30。
- 剩余 lint warning 均为未使用参数/空 catch 等风格项，不再改动行为。
- 回归：全量 1562 个测试通过。

## 1.6.29

- 清理无用 catch 包装、三元表达式副作用和部分 dead code；lint warning 177 → 165。
- 保留 mentions/tags/reply 必要转义：实验性去掉后触发正则回溯卡死，已回滚并加回归验证。
- 回归：全量测试通过。

## 1.6.28

- 清理未使用变量/参数：offpeak、module-routes、mind-adapter、mind/inner、core/modules。
- lint warning 177 → 169。
- 回归：全量测试通过。

## 1.6.27

- 清理 12 个未使用 import；lint warning 189 → 177。
- client 的 apply 入口拆到 parts，模板 293 → 280 行。
- 回归：client 构建/面板 19 个测试通过。

## 1.6.26

- 继续清理多行 catch 中未使用的 error 绑定；lint warning 216 → 189。
- 回归：全量测试通过。

## 1.6.25

- 继续清理单行 catch 中未使用的 error 绑定；lint warning 277 → 216。
- 回归：全量测试通过。

## 1.6.24

- 全仓清理空 catch 的错误绑定，统一为 `catch {}`；lint warning 361 → 277。
- 不改异常分支语义，只去掉未使用的绑定。
- 回归：全量测试通过。

## 1.6.23

- 清理 on-message/mount/session-events 的未使用依赖与空 catch。
- 清理 core/img.js、core/python.js 的空 catch 参数；lint warning 381 → 361。
- 回归：全量测试通过。

## 1.6.22

- 清理 host.js 拆分后未使用的 import/变量和空 catch 参数；lint warning 400 → 381。
- 回归：E2E/面板/安全面板 130 个测试通过。

## 1.6.21

- 清理 hub.js 拆分后遗留的未使用 import、函数和 catch 参数；lint warning 436 → 400。
- 工作区/回合状态拆分后剩余的重复解构一并去掉。
- 回归：E2E 109 个测试通过。

## 1.6.20

- 回合状态/回复重写辅助拆到 chat/turn-state.js。
- hub.js 1604 → 1478 行；回归：E2E 109 个测试通过。

## 1.6.19

- 工作区/平台/标题辅助拆到 chat/workspace.js。
- hub.js 1641 → 1604 行；回归：E2E 109 个测试通过。

## 1.6.18

- 工作区挂载/卸载/调试会话拆到 chat/mount.js。
- hub.js 1816 → 1641 行；回归：E2E/面板/系统会话 142 个测试通过。

## 1.6.17

- 目标模型解析拆到 chat/model-target.js：targetModel、resolveTarget、applyModel。
- hub.js 1860 → 1815 行；回归：E2E 109 个测试通过。

## 1.6.16

- 会话解析/交接/agentFor 拆到 chat/agent-resolve.js。
- hub.js 1997 → 1860 行；回归：E2E 109 个测试通过（单独重跑生图后台用例通过）。

## 1.6.15

- 会话创建拆到 chat/session-create.js：createSession、createSessionNow、recordAttachFailure。
- hub.js 2066 → 1997 行；回归：E2E/系统会话/面板 142 个测试通过。

## 1.6.14

- 会话失败/恢复辅助拆到 chat/session-recovery.js：sessionFailure、backoffError、recoverSessionAttach、cleanOrphan 等。
- hub.js 2150 → 2066 行；回归：E2E/系统会话退避 130 个测试通过。

## 1.6.13

- 排队/注意力刷新/群聊秘书判断拆到 chat/attention.js：enqueue、flush、scheduleAttentionRetry、recordSecretary。
- 保留合并窗口、插话、单一注意力、秘书否决和会话冷却保留。
- hub.js 2354 → 2150 行；回归：E2E/模块 133 个测试通过。

## 1.6.12

- 新增 docs/EXTERNAL-ACCEPTANCE.md，按 QQ/Telegram、备份、模型、桌面 GUI、本地推理、长期运行列外部验收项。
- README 增加外部验收清单入口；HANDOFF/功能说明版本更新到 1.6.12。
- 本地测试与实际验收的边界写清楚。

## 1.6.11

- 最后一个依赖页面函数顺序的 browser 面板测试改为按函数体边界取源码。
- client 构建回归加强：逐个检查 103 个片段里的函数都拼进单文件，并检查样式和导航。
- 回归：浏览器面板 3 个、client 构建 1 个测试通过。

## 1.6.10

- 同步审计文档到当前结构：HANDOFF/功能说明版本更新到 1.6.9。
- P2 迁移文档的 client 段改为「模板 + 103 个片段 + 单文件构建」现状，测试数更新为 1562。
- 回归：文档改动，代码与 1.6.9 相同。

## 1.6.9

- 群聊上下文/群图处理拆到 chat/group-context.js：addGroupImages、freshGroupImages、groupImageBlocks、groupPrompt。
- 保留群消息编号、引用、图片窗口、纠错参考和 @/引用规则。
- hub.js 2507 → 2354 行；回归：E2E 109 个测试通过。

## 1.6.8

- 戳回去、静默、投递入口、后台发送排队拆到 chat/turn-helpers.js。
- hub.js 2547 → 2507 行；回归：E2E 109 个测试通过。

## 1.6.7

- client 最后的核心 hooks/导航拆到 parts：useStyle、useField、PageNav、WorkspaceNav。
- client.template.js 365 → 293 行；页面/样式/核心片段累计 103 个。
- 回归：面板/client 构建 19 个测试通过。

## 1.6.6

- 子系统回合 runSystemTurn 和子代理回合 runSubagentTurn 从 hub.js 拆出。
- 保留权限边界、会话隔离、超时、系统回合恢复和回复等待。
- hub.js 2700 → 2547 行；回归：E2E/模块 133 个测试通过。

## 1.6.5

- 回复投递主流程 deliverTurn 从 hub.js 拆到 chat/deliver-turn.js。
- 保留分段、语音兜底、表情、扩展钩子、隐私拦截、引用/@、发送门锁和回执。
- hub.js 2823 → 2700 行；回归：E2E 109 个测试通过。

## 1.6.4

- client 的 738 行样式表拆到 client/parts/styles.js。
- client.template.js 1102 → 365 行；页面/样式片段累计 99 个。
- 回归：面板/client 构建 19 个测试通过。

## 1.6.3

- client 再拆 47 个共享 UI 组件/子页到 client/parts：Card、Btn、Select、Range、各设置块、日记/心情/心智小页等。
- client.template.js 2222 → 1102 行；页面片段累计 98 个。
- 回归：面板/安全/浏览器/关于/client 构建 27 个测试通过。

## 1.6.2

- client 导航定义（NAV_GROUPS / TABS / visibleTabs）拆到 client/parts/navigation.js。
- client.template.js 2359 → 2222 行；页面片段 51 个。
- 回归：面板/client 构建测试通过。

## 1.6.1

- 消息段最终出口 sendSegments 从 hub.js 拆到 chat/send-segments.js。
- 保留清洗、扩展钩子、隐私检查、截断、模拟、调试/试运行、发送排队和回执。
- hub.js 2893 → 2823 行；回归：E2E 109 个测试通过。

## 1.6.0

- QQ 通知和戳一戳处理从 hub.js 拆到 chat/notify-events.js。
- client 页面模块化累计 50 个页面片段，client.template.js 2359 行。
- hub.js 从 3952 行降到 2893 行。
- 回归：全量 1562 个测试通过；面板、通知、戳一戳相关 E2E 通过。

## 1.5.99

- client 再拆 28 个页面/子页到 client/parts：安全、访问、模型、聊天模型、歌曲、模块、市场、扩展面板、生图子页、外观等。
- client.template.js 3457 → 2359 行；页面片段累计 50 个。
- 回归：面板/安全/浏览器/client 构建 25 个测试通过。

## 1.5.98

- client 再拆 9 个页面到 client/parts：人格、群管、语音、表情、日记、模块、生图、日志、首次向导。
- client.template.js 5411 → 3457 行；页面片段累计 22 个。
- 回归：面板测试 19 个通过，全量 1562 个测试通过。

## 1.5.97

- client 页面模块化扩展：概览、心智现在/内心/本地模型/记忆/人物/自我/设置、权限页、远程备份、主面板共 11 个页面拆到 client/parts。
- 构建改为单一 `@include parts` 标记，按文件名拼接，避免页面顺序造成标记吞并。
- 回归：client 构建测试和面板测试通过。

## 1.5.96

- 收窄两个全量测试的计时敏感点：模块热加载等待从 10 秒放宽到 30 秒；翻唱取消测试等待假 ffmpeg 落盘从 3 秒放宽到 10 秒，测试超时同步放宽。
- HANDOFF 和功能说明的版本号更新到 1.5.95，不再写旧版。
- oxlint 跳过 client 模板和片段，只检查生成后的单文件入口。
- 回归：两个曾偶发的用例单独运行通过。

## 1.5.95

- client.js 建立「模板 + 页面片段 + 构建」结构，DSH 仍只加载单文件入口。
- 备份页、知识库页先拆到 client/parts/；新增 scripts/build-client.mjs 和构建回归。
- 回归：client 构建测试通过，生成文件与拆分前一致。

## 1.5.94

- onMessage 主体从 hub.js 拆到 chat/on-message.js。
- 补齐 lastPoker/lastSpeaker/pokeAt 三个未声明的映射，避免戳一戳和群话题路径上的隐式全局。
- 保留命令、白名单、偷表情、群接话、语音、图片、引用和会话投递。
- hub.js 2942 行；回归：433 个语法文件、lint 0 errors、E2E 人格 109 个测试通过。

## 1.5.93

- 会话事件处理主体从 hub.js 拆到 chat/session-events.js。
- 保留回合状态、用量记账、中间段发送、结束定稿、隐私拦截和投递回执。
- hub.js 3246 行；回归：432 个语法文件、lint 0 errors、E2E 人格 109 个测试通过。

## 1.5.92

- 图片下载、缩小和动图说明从 hub.js 拆到 chat/images.js。
- 保留媒体段字节读取、GIF 帧说明、超大图缩小和单条消息图片上限。
- 回归：431 个语法文件、lint 0 errors、E2E 人格 109 个测试通过。

## 1.5.91

- 语音转文字编排从 hub.js 拆到 chat/transcribe.js。
- 保留本地接口、云端 ASR、QQ 网关、DSH SenseVoice 和未听清兜底。
- 回归：430 个语法文件、lint 0 errors、ASR/E2E 117 个测试通过。

## 1.5.90

- 引用图片/最近媒体到附件的转换和「是否回复机器人」判断拆到 chat/reference.js。
- 保留发送者标签、引用缓存、最近媒体和图片字节读取。
- 回归：429 个语法文件、lint 0 errors、E2E 人格 109 个测试通过。

## 1.5.89

- 引用文字格式化从 hub.js 拆到 chat/quote-format.js。
- 保留引用人、正文清洗、附件数量、历史时刻和读不到提示。
- 回归：428 个语法文件、lint 0 errors、E2E/备份 127 个测试通过。

## 1.5.88

- 引用消息解析和短期缓存从 hub.js 拆到 chat/quote.js。
- 保留回复时间、图片/表情/语音数量、读不到时的如实提示和 200 条缓存。
- 回归：427 个语法文件、lint 0 errors、E2E/备份 127 个测试通过。

## 1.5.87

- 回复流水记账从 hub.js 拆到 chat/reply-journal.js。
- 保留群话题计时、最后发言、代发记录和活动通知。
- 回归：426 个语法文件、lint 0 errors、E2E/备份 109 个测试通过。

## 1.5.86

- 忘掉一个人改为单个数据库事务：恢复包、经历、原话、关系、删除记录一起提交，失败不再留下半份状态。
- 记忆模块暴露无事务删除原语，仅供该事务内部使用。
- 回归：425 个语法文件、lint 0 errors、心智人格 39 个测试通过。

## 1.5.85

- 贴表情目录路由从 host.js 拆到 features/faces-routes.js。
- 移除 host.js 中重复注册的 /setup/done（面板核心已注册）。
- 回归：425 个语法文件、lint 0 errors、E2E/备份 127 个测试通过。

## 1.5.84

- 面板概览/用量/保存/调试会话/首次向导路由从 host.js 拆到 features/panel-core-routes.js。
- 补充知识库 offset/limit 分页回归。
- 回归：424 个语法文件、lint 0 errors、E2E/知识库 110 个测试通过。

## 1.5.83

- Telegram 纯图连续 503 最终失败时不再确认空消息，保留 update/offset 等下一轮重试。
- 重试之间退避 3 秒，避免同一历史消息被紧密重拉。
- 文字带图失败时仍可只交付文字。
- 回归：423 个语法文件、lint 0 errors、Telegram 测试通过。

## 1.5.82

- 知识库阅读支持 offset/limit 分页，面板显示已读/总字数并加载后续内容。
- 面板切换知识文件时用请求序号丢弃晚到的旧响应。
- 回归：423 个语法文件、lint 0 errors、知识库/E2E 110 个测试通过。

## 1.5.81

- 发送回执记账从 hub.js 拆到 chat/on-delivered.js。
- 保留消息 ID 去重、心智发言/投喂回执、回复流水和发送计数。
- 回归：423 个语法文件、lint 0 errors、E2E/发文件 131 个测试通过。

## 1.5.80

- 面板概览聚合从 host.js 拆到 host/overview.js。
- 保留所有概览字段、心跳/统计/心情/工作区和模块状态。
- 回归：422 个语法文件、lint 0 errors、E2E/备份 127 个测试通过。

## 1.5.79

- 心智实时状态/投喂/睡眠/内心活动路由从 host.js 拆到 features/mind-live-routes.js。
- 保留情绪目标名、饥饿、睡眠、动机和本地模型状态。
- 回归：421 个语法文件、lint 0 errors、E2E/心智 148 个测试通过。

## 1.5.78

- 联动密钥/示例/开放接口和模型列表/测速路由从 host.js 拆出。
- 新增 features/bridge-routes.js；模型动作并入 features/model-routes.js。
- 回归：420 个语法文件、lint 0 errors、E2E/备份 127 个测试通过。

## 1.5.77

- 工作区级授权/提问上报开关和聊天秘书记录路由从 host.js 拆到 features/notice-routes.js。
- 保留绝对工作区路径校验和按工作区覆盖。
- 回归：419 个语法文件、lint 0 errors、E2E/通知 121 个测试通过。

## 1.5.76

- 面板头像、侧栏背景和同步 QQ 头像路由从 host.js 拆到 features/avatar-routes.js。
- 保留默认头像回退、5MB 限制、图片类型校验和 QQ 同步。
- 回归：418 个语法文件、lint 0 errors、E2E/生图 120 个测试通过。

## 1.5.75

- 发图流程从 hub.js 拆到 chat/send-image.js。
- 保留本地路径优先、明确失败回退 base64、结果不确定不重发、strict 语义。
- 回归：417 个语法文件、lint 0 errors、发图/E2E 135 个测试通过。

## 1.5.74

- 心智关系/遗忘恢复/惦记事项/权限/本地模型路由从 host.js 拆到 features/mind-people-routes.js。
- 保留遗忘确认、关系组名、恢复和本地模型安装/试跑行为。
- 回归：416 个语法文件、lint 0 errors、E2E/心智 148 个测试通过。

## 1.5.73

- 模块列表/社区/教程/重载/新建/复制/打开/模拟/工具/面板路由从 host.js 拆到 features/module-routes.js。
- 保留模块路径校验、模拟消息不真发和工具权限判断。
- 回归：415 个语法文件、lint 0 errors、E2E/模块 133 个测试通过。

## 1.5.72

- 本地脚本状态、模板、信任、打开目录和试跑路由从 host.js 拆到 features/local-routes.js。
- 保留脚本确认哈希写回配置和本地音频/图片试跑行为。
- 回归：414 个语法文件、lint 0 errors、E2E/生图 120 个测试通过。

## 1.5.71

- 群头衔源和调试对话路由从 host.js 拆到 features/debug-routes.js。
- 保留群名/头衔拉取、失败提示和调试不写心智的行为。
- 回归：413 个语法文件、lint 0 errors、E2E/人格 148 个测试通过。

## 1.5.70

- 人格列表/读取/保存/删除/切换/AI 润色路由从 host.js 拆到 features/persona-routes.js。
- 保留当前人格删除保护、同步心智和模型润色行为。
- 回归：412 个语法文件、lint 0 errors、E2E/人格 148 个测试通过。

## 1.5.69

- 心智自我、版本、性格路由从 host.js 拆到 features/mind-self-routes.js。
- 新增 xAI 参考图对象契约回归。
- 回归：411 个语法文件、lint 0 errors、心智/E2E/生图 168 个测试通过。

## 1.5.68

- 备份自验对大于 8 MiB 的条目改为流式解压/CRC，不再把 96 MiB 媒体整块读入内存。
- 恢复发布 journal 保留：中断后启动/取消/新导入回滚到旧版本。
- 回归：备份定向 18 个测试通过。

## 1.5.67

- 恢复发布增加持久化 journal：发布中断后启动/取消/新导入会回滚到旧版本，避免混用两份备份。
- 已发布成功的 journal 只清理旧目录；暂存目录不进入新备份。
- Telegram ok:true 必须有 result；平台配置保存每平台只执行一个动作。
- 回归：410 个语法文件、lint 0 errors、备份定向 18 个测试通过。

## 1.5.66

- Telegram Bot API 的 ok:true 响应必须有 result，空 result 不再被当成发送成功。
- 宿主配置保存时每个平台只执行一个动作（stop/restart/start），避免一次保存重复 getMe/连接。
- 回归：410 个语法文件、lint 0 errors、Telegram/E2E 111 个测试通过。

## 1.5.65

- 修复 1.5.64 拆分时漏掉 registerModelRoutes 调用导致的 /provider-models 404。
- 心智记忆路由拆分保留。
- 回归：/provider-models E2E 109 个测试通过。

## 1.5.64

- 心智设置读取/保存/重置/立即整理路由从 host.js 拆到 features/mind-settings-routes.js。
- 保留向量 Key 跟端点绑定和保存/重置时清 Key 的行为。
- 回归：409 个语法文件、lint 0 errors、心智/E2E 166 个测试通过。

## 1.5.63

- 「获取可用模型」路由和端点/Key 绑定逻辑从 host.js 拆到 features/model-routes.js。
- 保留图片/ASR/向量端点的 Key 继承规则。
- 回归：408 个语法文件、lint 0 errors、备份/E2E 127 个测试通过。

## 1.5.62

- 语音合成/发送流程从 hub.js 拆到 chat/send-voice.js。
- 保留平台语音能力回退、隐私检查、TTS 失败转文字、表情补发和发送不确定不重发。
- 回归：407 个语法文件、lint 0 errors、语音/E2E 117 个测试通过。

## 1.5.61

- 表情发送从 hub.js 拆到 chat/send-sticker.js。
- 保留原生表情优先、普通图片降级、回执后记使用和 detailed 状态。
- 回归：406 个语法文件、lint 0 errors、E2E/发文件 131 个测试通过。

## 1.5.60

- 发文字流程从 hub.js 拆到 chat/send-text.js。
- 保留表情标签、群 @、引用和锚点被拒后的正文重发。
- 回归：405 个语法文件、lint 0 errors、发文字/E2E 135 个测试通过。

## 1.5.59

- 语音条时长探测和音频文件发送从 hub.js 拆到 chat/voice-file.js。
- 保留语音条单独发送、时长可选、失败提示和平台能力判断。
- 回归：404 个语法文件、lint 0 errors、E2E/发文件/语音 139 个测试通过。

## 1.5.58

- 本机图片发送边界从 hub.js 拆到 chat/image-policy.js。
- 保留管理员私聊、工作区、面板目录和插件数据目录规则。
- 回归：403 个语法文件、lint 0 errors、发图/中间段 26 个定向测试通过。

## 1.5.57

- 发文件执行流程从 hub.js 拆到 chat/send-file.js。
- 保留按路径直发、明确失败回退、base64/下载口和错误记账逻辑。
- 回归：402 个语法文件、lint 0 errors、发文件/E2E 131 个测试通过。

## 1.5.56

- 发送自测和会话重置路由从 host.js 拆到 features/session-routes.js。
- 保留原有总开关/调试/试运行判断和重置文案。
- 回归：401 个语法文件、lint 0 errors、E2E/模型 121 个测试通过。

## 1.5.55

- 修复 1.5.54 发文件策略拆分后的两处回归：本机图片允许目录判断、模块公开的 checkSendableFile 包装。
- 回归：发图/中间段 26 个定向测试通过。

## 1.5.54

- 发文件/发图的路径与大小策略从 hub.js 拆到 chat/file-policy.js。
- 保留工作区、面板额外目录、外部 URL/base64 和大小上限规则。
- 回归：400 个语法文件、lint 0 errors、备份/E2E 127 个测试通过。

## 1.5.53

- 日志、命令清单、更新说明、群/好友名称和工作区搬家路由从 host.js 拆到 features/panel-misc-routes.js。
- 保留原有 URL 与权限/读取行为。
- 回归：399 个语法文件、lint 0 errors、备份/E2E 127 个测试通过。

## 1.5.52

- 面板保存设置的副作用编排从 host.js 拆到 host/panel-save.js。
- 模型缓存、总开关、看门狗、模块同步和调试会话行为保持不变。
- 回归：398 个语法文件、lint 0 errors、备份/E2E 127 个测试通过。

## 1.5.51

- 平台状态、QQ 诊断/重连/登录测试路由从 host.js 拆到 features/platform-routes.js。
- 保留 /platforms 与 /onebot 旧入口，发送测试和通道启停仍留在宿主。
- 回归：397 个语法文件、lint 0 errors、备份/E2E 127 个测试通过。

## 1.5.50

- 知识库面板路由从 host.js 拆到 features/knowledge-routes.js。
- 保留列表、读取、搜索、重命名、删除、新建和范围修改的 URL/行为。
- 回归：396 个语法文件、lint 0 errors、知识库/E2E 110 个测试通过。

## 1.5.49

- 云备份面板路由从 host.js 拆到 features/backup-cloud-routes.js。
- 保留设置、状态、列表、WebDAV 拉回和手动推送的 URL/行为；推送任务与每日定时器仍在宿主。
- 回归：395 个语法文件、lint 0 errors、备份/E2E 147 个测试通过。

## 1.5.48

- 本机备份恢复路由从 host.js 拆到 features/backup-routes.js，URL 与请求头校验保持不变。
- 备份页等待外盘状态继续可用；云备份/定时推送仍留在宿主。
- 回归：394 个语法文件、lint 0 errors、备份/E2E 127 个测试通过。

## 1.5.47

- 备份页新增「等待外盘」状态：显示目标工作区、剩余会话数、继续恢复和取消等待。
- 导入/替换备份时，如果已有延期会话，确认框明确提示会被替换。
- 新增 /backup/sessions/retry 与 /backup/sessions/cancel 面板接口。
- 回归：393 个语法文件、lint 0 errors、备份相关 38 个测试通过。

## 1.5.46

- 下载替换分片前先失效旧 ETag，提交中断后只会全量重验，不再混合版本。
- 首次 200 短读保存可信前缀和 ETag，下一轮可续传。
- 快照哈希忽略 .complete 元数据，健康缓存冷启动不再重复复制。
- 旧延期任务统一过滤内部 stage-id，不再把 ID 文件当会话迁移。
- 回归：393 个语法文件、lint 0 errors、相关 64 个测试通过。

## 1.5.45

- 下载先保存候选 ETag，分片/长度校验通过后才提交，避免新标签绑定旧字节。
- 首次完整下载断流保留连续前缀和 ETag，下次可 Range 续传。
- 恢复兼容旧版零会话暂存缺失 .restore-sessions 目录；假延期任务挂盘后不再迁移内部 ID。
- 模块快照按临时目录实际内容复算哈希，同尺寸改内容不会复用旧快照。
- 心智受众版本号与设置写入同事务，保存/重置失败不再只改一半。
- 回归：393 个语法文件、lint 0 errors、相关 64 个测试通过。

## 1.5.44

- 下载完整 200 断流真正走临时文件，保留旧分片/ETag；ETag 只在成功后替换。
- 202/204 等非 200/206 响应直接拒绝，状态 JSON/空文件不再当成品。
- 零会话 ZIP 不再创建延期任务，恢复会话枚举与续恢复共用过滤。
- 模块快照先在临时目录完整复制并校验，再原子发布；不完整缓存自动重建。
- 心智设置和年龄锚点在同一事务提交。
- 回归：393 个语法文件、lint 0 errors、相关 83 个测试通过。

## 1.5.43

- 恢复 stage-id 绑定数据/会话/pending；旧延期标记与新版暂存混用直接拒绝。
- 恢复会话枚举过滤内部 stage-id，零会话 ZIP 不再误迁内部文件。
- 下载完整 200 断流写临时文件，保留已验证旧分片/ETag；206 短读回滚到已确认偏移。
- 模块快照按逐文件内容哈希，依赖文件改动不再复用旧快照。
- 心智设置先生成完整候选并校验，再提交，非法时区不会留下半个设置。
- 回归：393 个语法文件、lint 0 errors、相关 42 个测试通过。

## 1.5.42

- 恢复数据、会话和 pending 都绑定任务内 stage-id；混包直接拒绝，不再把 B 的会话写进 A 的工作区。
- 206 短读回滚到已确认偏移，不再删除此前有效分片；200 覆盖时同步清理 ETag。
- Telegram 文本/图片请求要求 Bot API JSON 的 ok=true；代理 HTML 200 不再当成功。
- QQ 空间最终发送前复查好友/自帖分项开关；被开关拦下的动态不写入 seen。
- 回归：393 个语法文件、lint 0 errors、备份/Telegram 相关 40 个测试通过。

## 1.5.41

- 恢复暂存加任务 ID：数据、pending 和 stage-id 不一致时拒绝混用。
- 新备份发布时才替换旧会话暂存；解包失败保留旧任务。
- 兼容旧归档里的 data/.restore-sessions-pending.json，不再整包拒绝。
- 下载 206 核对本段实收字节；200 覆盖时清旧 ETag，失败保留可重试进度。
- QQ 空间评论先落盘送达记录，再写心智；关闭分项开关时发送前复查。
- 回归：393 个语法文件、备份/Telegram 相关 40 个测试通过。

## 1.5.40

- 新会话暂存在新 ZIP 完整解包并通过 publishStage 后才原子替换，解包失败不再删除旧任务。
- 旧包里的 .restore-sessions-pending.json 兼容跳过，不因历史标记拒收整个 ZIP。
- 下载覆盖分片时清理旧 ETag；ETag 变化时删除分片并回退全量。
- 好友空间评论成功后立即把 seen 与历史/计数一起落盘，失败重试不重复首条。
- 回归：393 个语法文件、lint 0 errors、备份/Telegram 相关 40 个测试通过。

## 1.5.39

- 会话续恢复改用 runRestoreMoves，外盘挂回后不再 ReferenceError。
- 新备份会清理旧会话标记/暂存，延期恢复不再阻塞后续导入。
- 下载续传要求可信 ETag；206 返回不同 ETag 直接拒绝；无 ETag 时全量重下。
- 正式空间动作在收到回执后立即落盘历史/计数，降低重试重复发送。
- 回归：393 个语法文件、备份/Telegram 相关 40 个测试通过。

## 1.5.38

- 会话续恢复改为独立标记：普通配置只提交一次，外盘回挂后只迁入剩余会话，不覆盖两次启动之间保存的新设置。
- 下载按镜像分别保存进度，并用 ETag/If-Range 识别同址换版；备用镜像失败不会丢掉健康镜像的进度。
- 下载 206 必须提供有效 Content-Range，起点/区间/总长不匹配即拒绝。
- Telegram 图片元数据/下载 503 有限重试，停止后不继续；最终失败不派发空消息。
- QQ 空间固定试运行任务状态，点赞、seen、沉默待处理都按启动时模式处理。
- 回归：393 个语法文件、相关 40 个测试通过。

## 1.5.37

- 下载分片记录来源镜像；换源不拼接旧前缀，摘要失败后下一镜像可全量重试。
- 备份缺目标工作区时保留 pending 与 .restore，挂载后可再次启动继续恢复会话。
- Telegram 图片 getFile/下载 503 有限重试；最终失败不派发空消息，文字仍可交付。
- QQ 空间固定任务启动时的试运行状态，切正式模式不会补发预览任务。
- 二进制伪装成图片/网页的 TTS 响应增加 HTML 嗅探。
- 回归：393 个语法文件、相关 65 个测试通过。

## 1.5.36

- Telegram 明确丢弃的旧消息推进 offset，不再无限重拉同一条；未交付照片仍不推进。
- 206 续传必须有有效 Content-Range，并核对起点、区间长度和最终长度。
- 备份先在临时文件验证，成功后才原子发布和清理旧包。
- 目标工作区不存在时保留换机会话暂存，不再静默丢弃。
- QQ 空间好友动态/沉默回复在试运行不标记 seen 或 handled。
- 回归：393 个语法文件、备份/Telegram/媒体 57 个测试通过。

## 1.5.35

- 应用恢复复用 BOM 兼容配置解析，BOM 备份不再“验证通过、应用失败”。
- 下载遇到忽略 Range 的 200 时先覆盖旧分片再算长度；完整文件不再被旧分片拖累。
- Telegram 图片/消息成功交付后才推进 offset，同账号重连可重收未交付内容。
- QQ 空间试运行不标记 handled、不消耗额度；状态写入失败也会释放 busy。
- 原始知识库与导入预览支持 BOM/前导空行的 frontmatter，避免误落 all。
- 回归：393 个语法文件、相关 54 个测试通过。

## 1.5.34

- 本地创建备份后先自验证，坏包不进入保留和后续清理。
- WebDAV 清理保留刚上传的包，避免上传旧包后立刻删掉它。
- 工作区含符号链接时拒绝搬家，避免迁移后指向新父目录里的另一份资源。
- Telegram 等不支持文件/视频的通道不再提供生视频工具。
- 回归：393 个语法文件、备份/工作区/Telegram 相关测试通过。

## 1.5.33

- 备份和恢复共用 BOM 容忍的配置对象解析。
- Telegram 按 API 地址 + Bot ID 管理 offset，换 Bot 不再跳过新消息。
- 下载校验分片大于目标时重下，未知总长续传核对 Content-Length，最终要求精确长度。
- Breeze 登录密码绑定站点 + 邮箱，换账号不继承旧密码。
- 知识库目录导入只提交预检成功的文件和内容，确认框之外的文件不会入库。
- 回归：393 个语法文件、备份/知识/ASR/Breeze 60 个测试通过。

## 1.5.32

- 云推送前强制验证候选包；坏包不能挤掉已有可恢复副本。
- Gitee 指定旧包时把它计入最终保留集合，不再先淘汰再写回。
- Breeze 会话绑定站点和账号，领取内部重登后保留绑定字段。
- 心智设置重置入口也清理旧向量 Key，端点比较忽略尾部斜杠。
- 修改笔记范围必须显式给 scope；目录导入显示全部文件并在失败时列文件名。
- 下载续传校验 Content-Range 起点、区间长度和最终总长。
- xAI 编辑图片字段改为官方对象形状。
- 回归：393 个语法文件、169 个相关测试通过。

## 1.5.31

- 备份配置校验拒绝数组/null/数字/字符串根节点，验证和暂存共用。
- 同名备份内容一致可复用，WebDAV 取消后重试不再被挡。
- 心智向量地址变化清空旧 embedKey；ASR 模型列表按有效端点解析。
- Breeze API Key 绑定服务地址，会话 Cookie 记录站点，换站点不串用。
- 知识库写入/改范围保留显式空值并拒绝，目录导入展示全部文件受众。
- 自定义生图备用链保留 xAI provider，继续走 JSON 编辑。
- 模型下载检查 GET/Content-Range 长度，截断文件不再报成功。
- 回归：393 个语法文件、备份/知识/ASR 60 个测试通过。

## 1.5.30

- WebDAV/本机同名备份内容一致时可复用，取消后重新暂存不再被挡；内容不同仍拒绝覆盖。
- 验证和暂存都解析 config.json，截断的配置不再“验证通过但恢复失败”。
- Gitee 混合完整/配置备份的保留计划按解析后的创建时间排序。
- ASR 试用、保存和模型列表按实际识别端点绑定 Key；换地址不继承旧 Key。
- 知识库原始文件的显式空 scope 不再当 all；目录导入逐个显示全部受众。
- 回归：393 个语法文件、备份/知识/ASR 相关测试通过。

## 1.5.29

- 备份上传取消后重新导入可复用 incoming 缓存，不再被同名残留挡住。
- Gitee 未指定 sourceName 时默认选择最新完整备份，不再误推较早的仅配置包。
- 备份验证读取 POST 请求体，并与恢复共用“必须有 config.json”的检查。
- “获取可用模型”只在草稿地址与已保存地址一致时复用已保存 Key。
- 知识库目录导入先列出逐文件范围并确认。
- 回归：393 个语法文件、备份相关 45 个测试通过。

## 1.5.28

- 接收同名备份先保留原文件，不再用未校验的新包覆盖完整旧包。
- 音色索引只在归属唯一时绑定，`voice` 不再误删 `my_voice.index`。
- Telegram 图片下载传入连接 AbortSignal，停止连接后不再派发旧照片。
- 发布仍使用 npm 兼容 `package/` 布局。
- 回归：393 个语法文件、1560 个测试，串行全量通过。

## 1.5.27

- 发布包改用 npm 兼容布局（package/ 首层），修复 DSH 离线安装后 Host / 面板入口找不到。
- CI 增加 npm pack 布局检查，tag 也触发；不再用裸 tar 作为正式制品。
- Gitee 严格尊重指定 sourceName，新旧命名共用；WebDAV 恢复接受新格式。
- 知识库区分缺失、空值和非法 scope，显式空值拒绝写入。
- 自定义生图按 custom.url 实际端点绑定 Key，换地址不再继承。
- 回归：393 个语法文件、1560 个测试，串行全量通过。

## 1.5.26

- 备份增加只读“验证”：目录、CRC、清单、文件数、会话数逐项检查，面板对每份本机备份显示验证结果。
- 生图按 provider 实际支持的尺寸收敛：Gemini / xAI / Seedream 等不再把不支持的尺寸直接发出去；ComfyUI/自定义仍交给 workflow。
- 回归：393 个语法文件、1560 个测试，串行全量通过。

## 1.5.25

- 恢复区启动清理之外增加每日低优先级清理，不再要求重启或打开面板。
- 本机备份列表显示文件名里的创建时刻，便于区分同分钟备份。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.24

- 移除误提交的 Python `__pycache__`，加入忽略规则，发布包不再包含字节码缓存。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.23

- Telegram 入站图片通过 getFile 取字节，不再只把 file_id 交给图片读取器。
- xAI 图片编辑改用官方 JSON 请求，保留 data URL 参考图，404/405 时再试 generations。
- Python 下载器 HEAD 失败时返回未知大小并继续 GET，不再六轮只发 HEAD。
- 恢复某人时返回基础经历和派生记忆的完整 ID 集，向量一起重算。
- 知识库单文件导入前显示文件名和有效范围，确认后才写入。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.22

- 备份文件名加入秒/毫秒和随机后缀，同一分钟连续备份不再覆盖；列表和清理按文件名创建时刻排序，WebDAV 同步接受新名称。
- 知识库服务端统一解析 frontmatter 的 scope/visibility，导入受限笔记不再落成 all；客户端支持 visibility 和引号范围。
- QQ 空间评论优先采用详情里的受众，列表和详情都缺范围时按私密记录。
- 主生图密钥绑定 provider + baseUrl，换端点不再继承旧 Key；试画前先保存当前生图设置，缺 Key 不算就绪。
- 写路由统一拒绝 GET/HEAD/OPTIONS，补上 sync、reconnect、sleep、forget 等副作用路径。
- 扩展面板草稿通过 postMessage 回传父页面；知识库搜索分页跟随已提交关键词；音色索引去掉无边界的后缀匹配。
- 通用 HTTP TTS 拒绝 HTML/纯文本响应。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.21

- 本机备份清理在修改时间相同时按文件名倒序，避免 CI 文件系统同一时刻创建时误删最新备份。
- CI macOS 标签改为 macos-latest，继续观察 GitHub 托管 runner 的实际调度结果。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.20

- 翻唱人声分离：增强模型下载失败不再把整套安装判死，主模型和 RVC 就绪即可使用。
- MLX 本地生图：HuggingFace 大文件下载超时延长，禁 Xet/传输插件，失败后可续传重试。
- 实测 RVC：Mac mini 完成 Applio/PyTorch/MPS、Leap Xe 分离和 RVC 换声，生成 3.49 秒音频。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.19

- 增加独立 oxlint：no-undef 为 error、no-unused-vars 为 warning；先覆盖 src 和 client。
- CI 安装 oxlint，运行语法检查、独立 lint、npm pack smoke 和测试；同时跑 Ubuntu 与 macOS runner。
- 回归：393 个语法文件、226 个 lint 文件、1559 个测试，串行全量通过。

## 1.5.18

- 知识库导入前显示受众预览，导入保留文件自带 scope。
- 生图面板显示当前 provider 配置是否就绪；未就绪时禁用试画。
- CI 增加 macOS runner、Node 24、语法检查和 npm pack smoke。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.17

- 扩展面板 Select 默认值：选项挂载后再设置 selected，避免默认第二项显示第一项。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.16

- 忘掉某人时递归收集多跳派生记忆（经历 → 日回顾 → 周总结 → 语义结论），恢复时一并放回并撤销派生删除账本。
- 恢复区 30 天期限在 restorePerson 入口强制执行；启动心智时主动清理过期恢复区，不再依赖打开面板列表。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.15

- 记忆改写后会立即失效旧语义向量并排队重算，避免关键词和向量两路矛盾。
- 音色 index 严格按同名/后缀匹配，删除 voice 不再误删 voice2.index。
- 翻唱缓存指纹加入原曲文件大小/mtime 与音色 pth/index 版本；同路径覆盖后会重做。
- HTTP TTS 拒绝 text/html/text/plain 维护页，不再把网页包装成 WAV。
- QQ 空间评论发送失败时不提前标记 handled，下一轮可以重试。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.14

- 隐私：出站异常分支变量作用域修复；非精简联想按当前受众过滤；隐私模型调用不占后台创作预算。
- 生图备用端点：同一 provider + baseUrl 再次保存保留 API Key；暂停不完整的 ComfyUI 备用端点参与降级。
- 写路由统一拒绝 GET，返回 405；相关测试改为显式 POST。
- 扩展面板：setSettings 只改页面草稿，不再误改已保存值；导入知识库保留源文件 scope。
- QQ 空间评论按原帖可见范围记录私密性；未知/受限范围不视为公开。
- CI：Node 24、push/PR main 与 beta、语法检查。

## 1.5.13

- 隐私：修复出站异常分支引用块级变量导致 ReferenceError；非精简联想改用当前会话受众过滤；隐私模型视为安全闸，不占后台创作预算。
- 生图备用服务：provider 端点保留完整配置，同一 provider + baseUrl 的 API Key 在面板再次保存时不再丢失。
- 写接口：路由注册统一拒绝 GET 写操作并返回 405；测试改为显式 POST。
- CI：Node 24、push/PR 主分支与 beta 分支、语法检查。
- 回归：393 个语法文件、1559 个测试，串行全量通过。

## 1.5.12

- 修复知识库写笔记、导入、改名、删除、改 scope 四个 HTTP 接口重复解析 JSON 导致全部失败；补真实路由回归。
- 修复知识库搜索命中 TDZ、页面卸载 Promise、未改 scope 保存成 all、深目录枚举和 2MB 写入/读取不一致。
- 修复 Seedream / xAI / Gemini / SenseNova / ComfyUI provider 保存重启后被 normalize 成 openai；备用服务保留 provider。
- 修复快照轮换缺少 rmSync；增加 SQLite FTS5 启动检查，Node engines 收紧到 24。
- 输入隐私：群聊按 audienceWindow 过滤私聊事实；管理员私聊保留跨会话回忆，第三方私聊不进入群聊上下文。
- 出站隐私：严格校验 JSON boolean，异常 fail-closed；预算/模型不可用时只按字面受限内容兜底。
- 跨平台联动：bridge 按平台+账号校验 owner/白名单；/bridge/token/reset 只接受 POST。
- 恢复自定义模块 panelSandboxHtml，修正模块 RPC envelope；补 Breeze toast。
- 修复 qzone 公开评论被误标为 secret，导致后续无关通知被隐私闸误拦。
- 回归更新为 393 个语法文件、1559 个测试；串行全量通过。

## 1.5.11

- 群聊秘书闸：所有平台群聊可选轻量模型预判，@/引用/唤醒词必回不经过闸；支持按群覆盖、开关、日志、持久化统计、按天汇总和导出。
- 通用知识库：`knowledge/raw`、`knowledge/notes` 支持 Markdown/txt；按 all/private/group/具体会话控制 scope；面板支持搜索、高亮、分页、预览、写笔记、单文件/文件夹导入并保留目录、改名、删除。
- 表情库：保留 QQ 收藏和 mface；增加 dHash 近似去重、可选 WebP、同名变体与主图；跨平台仍按 caps 降级。
- 生图：新增 Seedream、xAI、Gemini、SenseNova、ComfyUI provider；ComfyUI 支持 API workflow、参考图、输出节点和轮询；面板增加真实连通性测试和失败原因持久化。
- 通用历史查询补发言人过滤；秘书日志、统计和知识库都接入现有面板/权限边界。
- 修复跨 TCP 分片 UTF-8 解码、Host 回环判断、头像请求体上限、POSIX 会话目录、QQ WS 超时、Telegram 空消息、outbox 空定时器、WAV/WebP 误判、画作同秒覆盖、Electron 人格编辑和头像取消等运行问题。
- 清理死代码、重复发送、未使用资源与测试契约；回归更新为 393 个语法文件、1558 个测试。

## 1.5.10

- 全插件审计：- 审计补充：- 心智关闭前等待在飞编码（最多 5 秒），避免回写落到已关闭库。
- 人格卡文件写入失败时回滚库内改动，避免面板下一次保存用旧文件覆盖。
- 本地脚本增加 SHA-256 确认：首次使用 TOFU，改了脚本必须重新确认；面板「本地接口」有确认按钮。
- 上传备份校验失败时清掉已发布的坏包，避免残留 incoming/坏文件。
- 恢复 panel.js sandbox、模块 client 管理面路由、api.core 收口；保留同一份记忆与出站隐私。
- 心智改为全局回忆：同一份记忆/情绪跨会话；出站隐私和分享仍按窗口拦截。
- 取消文件权限收紧；数据目录/JSON 使用系统默认权限。
- 按本机可信使用场景回退：panel.js 恢复同源执行；模块普通 client 路由恢复原边界；api.core 恢复原始作用域；第三方经历恢复跨窗口召回。
- 本地脚本按可信代码处理：去掉哈希确认执行闸，改完直接生效；哈希仅保留诊断。
- panel sandbox RPC 路径校验先 decode，堵住 %2e%2e 编码穿越。
- 生图 data URI base64、模块市场无流响应也加上限。
- 本地脚本返回值图片统一 20MB 上限，并在读文件前先看大小。
- 生图直接图片响应 20MB、TTS 音频响应 30MB 上限，防止服务返回超大内容打爆内存。
- host 收尾正确处理异步 mind.close()，避免关闭 Promise 的未处理拒绝。
- 关系星图改用 json_array_length 预筛，单人 who 不再漏统计。
- 模块目录扫描从 3 秒改为 5 秒，减少空闲 stat。
- 模块状态里的工具名缓存，减少每次 /state 重新执行工具生成函数。
- 模块 panel.js 改为 sandbox iframe + postMessage 白名单，不再在父页面 new Function；RPC 路径校验和高度同步。
- 备份恢复工作区只允许用户主目录/DSH home 下缺失路径创建，避免任意目录 mkdir。
- 模块 sendText/reply/sendSegments 走后台发送闸，跨平台不再插进多气泡中间。
- QQ outbox 补发接上同一发送闸：drain 前等待当前聊天多气泡结束，避免补发插进气泡中间。
- 后台通知/补发发送闸：多气泡发送期间排队，轮内不插入；host 的提醒/审批/心智通知改走 sendBackground。
- 心智模型调用 120 秒超时，编码链不再被挂住的模型永久占死；提醒补发宽限从 30 分钟扩到 24 小时。
- 对外人格提示词不再拼入含私聊观察的 selfText 性格漂移。
- 忘掉某人时把由其经历派生的「知道的事」一并放进恢复区，恢复时补回，避免永久丢失。
- 心智隐私：第三方私聊/群聊经历默认只属于当前窗口；secret 严格限制在同窗口；出站隐私候选覆盖所有不可见记忆，超时/无模型时 fail-closed。
- 心智数据：人格/情绪 kv 缺字段自动补形状，单字名字不再全局替换人格卡；删除账本进入备份；第三方情绪目标不在别的会话点名。
模块接口统一管理面；用户模块关闭后可重启；配置对象段兜底；core 描述符防绕过。
- 媒体边界：聊天图 20MB、表情 5MB、JSON 2MB；表情路径 basename 校验；TTS/生图响应和网易云下载加上限。
- 心智身体：异常时间戳钳制、最长补算 7 天；编码定时器错误不再形成未处理拒绝。
- 本机备份按 mtime 保留；备份远端保留份数遵循配置。
平台 owner/白名单不再跨平台回退；模块路由统一 Host 防重绑定；高风险模块 GET 路由收进 panel 闸。
- QQ 出站在登录核对完成前不再直接发送；配置热重载不再重复 restart；手动 stop 不会被看门狗立刻拉起。
- Telegram 轮询代际隔离、编辑消息不再触发回复、补 selfId 和错误状态；关闭时不再把正常 abort 报成启动失败。
- 群聊 flush 增加并发闸；引用/@ 明确失败时剥掉锚点重发正文；群缓冲只记录通过白名单的消息。
- 配置损坏留底、平台 workspaceDir 校验、模块密钥兜底脱敏、deepMerge 防原型污染、模块 open 路径校验。
- 模块 api.config 改为只读快照；core 作用域限制 modules/mindFor/getConfig/setConfig；module prefix 路由统一 Host 闸。
- 精简默认人格卡：人格只保留身份、生活、情绪、关系和语感；群管、工具、语音表情、隐私等操作规则继续由 `rulesText()` 负责，减少重复约束。
- 人格卡保存最多 12000 字，避免单张卡无限膨胀；默认人格仍远低于上限。
- 删除运行时、面板、配置、备份和待分享里残留的旧外部平台内容；逛热榜/B 站只保留在测试夹具里作为模块接入例子。
- 通知/入群等 notice 按平台读取白名单、管理员和群成员会话 ID，不再硬编码 QQ 的 `group:群号`。
- 权限页和首次向导也改用 `platforms.qq.*`：管理员、私聊/群白名单、机器人号、工作区统一从 QQ 平台配置编辑，旧顶层字段继续兼容。
- QQ 连接页的机器人号和 QQ 工作区改用 `platforms.qq.*` 字段；旧 botQQ/workspaceDir 继续兼容。
- 工作区开始按平台解析：`platforms.<platform>.workspaceDir` 可覆盖全局目录；QQ 默认路径不变，其他平台默认使用自己的目录和标题。
- 新增 ChannelManager：宿主通过它统一注册平台、订阅事件、启停和读取状态；不再自己为每个 QQ 连接手工接事件。
- QQ 适配器登录核对和 selfId 改用 `platforms.qq.botQQ`，平台配置与旧 `botQQ` 不一致时以平台配置为准。
- UI 增加独立「平台 → 平台连接」页：显示所有适配器的状态/能力，QQ 详细配置仍放在 QQ 会话；后续平台不再挤在 QQ 页。
- 平台化账号/白名单起步：`platforms.qq` 镜像 botQQ、ownerQQ 和 allow；access 检查优先按平台配置，顶层旧字段继续作为权威来源和兼容入口。
- 平台状态快照带出每个平台的 outbox；QQ 连接页增加「启用 QQ 平台」开关，直接控制 platforms.qq.enabled。
- 看门狗不再只调用 QQ 的 `watch()`：没有 watch 的平台适配器在 stopped 时会启动，后续平台无需实现 QQ 专属看门狗。
- 通用消息标签抽到 `chat/tags.js`：核心不再从 QQ faces 模块 import 语音/表情标签处理，QQ faces 只保留 QQ 表情编号映射并兼容重导出。
- `poke` 也按平台能力门禁：不支持戳一戳的平台不会调用 poke。
- 发送能力降级：平台声明不支持 voice 时语音改文字，不支持 stickers 时跳过表情；未声明能力的旧适配器保持原行为。
- 删除 QQ `inbound.js` 兼容层，所有调用和测试统一改用 `convert.js`。
- 删除 QQ `client.js` 兼容 shim，测试和代码全部改用 `transport.js`。
- 增加非 QQ 聊天收表情不写 QQ 收藏的回归测试。
- 通用表情库不再解析 QQ 的 emoji_id/mface：market 与原生 segment 由 QQ hooks 注入。
- QQ 平台功能在模块状态里标记 platformFeature；模块管理 UI 不再把它们列成通用内置模块。
- QQ 表情工具（collect/save/import 及 import-qq 路由）从通用 stickers 模块移入 `channels/qq/features/stickers-qq.js`。
- QQ 专属 helper 继续归堆：qq-profile 进 profile，qq-file 进 qq-tools，diary-image/qzone/qzone-audience 进 diary。
- 图片式表情可跨 QQ/Telegram 发送；QQ 商城 mface 仅 QQ 发送，其他平台跳过。
- 平台页状态卡：QQ/Telegram 状态点、中文能力标签、分别配置按钮；Telegram 配置卡带状态锚点。
- 修复跨平台管理员活跃时间只认 QQ：Telegram 管理员私聊也会进入 owner source。
- Telegram base64 图片 multipart 增加回归测试；文档中的 QQ 模块路径更新。
- 群名片增加确定性消息处理：管理员一句「把群名片改成 X」直接改机器人自己，不再交给模型反问。
- 群管提示词明确：未点名对象时默认改机器人自己的群名片，避免反问 QQ 号。
- 群管 `card` / `title` 未填 user_id 时默认操作机器人自己，解决“改自己的群名片也要 QQ 号”。
- 群管增加 `card` 动作（set_group_card），管理员可让机器人修改群名片。
- 语音模块从 `src/modules/voice` 迁到 `channels/qq/features/voice`，注册 QQ_FEATURES；旧路径删除。
- 空间日记从 `src/modules/diary` 整体迁到 `channels/qq/features/diary`，注册 QQ_FEATURES；旧路径删除。
- 改资料模块从 `src/modules/profile` 迁到 `channels/qq/features/profile`，注册 QQ_FEATURES；旧路径删除。
- 好友/加群申请模块从 `src/modules/contacts` 迁到 `channels/qq/features/contacts`，注册 QQ_FEATURES；旧路径删除。
- 群管模块从 `src/modules/group-admin` 迁到 `channels/qq/features/group-admin`，注册进 QQ_FEATURES；旧路径删除。
- 通用表情库增加 `shouldSyncQQ(chatId)`：非 QQ 聊天收集表情时不会误写 QQ 收藏。
- QQ 的 start/stop/restart/watch/resetInbox 也收进 `features/lifecycle.js`，index 只组合。
- QQ 连接提示文案移入 `features/config.js`，index 只传入 wrongAccount getter。
- QQ 系统表情编解码拆到 `features/face-codec.js`，index 只组合。
- `hub.sendSticker` 支持平台降级：没有原生 sticker 但支持图片时按图片发送；Telegram 图片发送支持 base64 multipart。
- `modules/stickers` 不再只对 QQ 启用：通用工具跨平台，QQ 收藏/保存/收集/导入按 chat 平台条件注册。
- 通用表情库彻底移除 `onebot` 参数：媒体下载和 QQ custom face 都改为必须注入；测试改用注入下载。
- stickers 模块不再把 onebot 传给通用 store；QQ 下载和 custom face 全由注入 hooks 提供。
- 通用表情库支持注入 `downloadSegment`，消息媒体下载也不再直接绑定 OneBot；模块负责传入 QQ 下载实现。
- 通用表情库支持注入 QQ hooks（add/modify/delete custom face），QQ 专有写操作从 store 移出。
- QQ 收藏表情导入从通用 sticker store 拆到 `channels/qq/features/stickers-qq.js`；通用库只保留 store 能力。
- 清理 QQ index：去掉重复 isDefiniteFailure 和未使用的 quote helper 解构；连接提示改用 platform botAccount。
- QQ 登录核对拆到 `features/login.js`：核对期间暂存事件、机器人号校验、错号/无登录停止、恢复补处理。
- QQ 生命周期 dispose 拆到 `features/lifecycle.js`，index 只组合。
- QQ 配置读取拆到 `features/config.js`（endpoint/enabled/botAccount），index 只组合。
- QQ 合并转发展开拆到 `features/forward.js`，index 只组合。
- QQ 引用消息的完整解析也迁到 `features/quote.js`，index 只组合。
- QQ 引用消息的历史补取拆到 `features/quote.js`，index 只组合。
- 补发队列拆到 `features/outbox-flush.js`，改为延迟创建，避免 ready()/channel 初始化前 TDZ；补单测。
- QQ 登录后的事件分发拆到 `features/dispatch.js`（raw/message/poke/notice/群文件），index 只组合。
- QQ 连接状态/登录/诊断/重连拆到 `features/connection.js`，index 只组合。
- QQ 平台契约拆到 `contract.js`（PLATFORM/QQ_CAPS/qqTarget/qqChat），index 只 re-export。
- QQ 系统表情目录收进 QQ 适配器：`/panel/faces` 通过 `channel.faceCatalog()` 读取，宿主不再直接 import QQ 表情表。
- 会话标题和通知称呼按平台适配器 label 生成，不再硬编码 QQ；系统会话默认取当前第一个平台。
- 增加通用 `/platforms` 状态接口和 `/platforms/qq/*` 路由别名，旧 `/onebot/*` 保留。
- 模块事件增加 `platform/state` / `platform/raw`，QQ 的旧 `onebot/state` / `onebot` 事件继续兼容；QQ 专属内置模块也标记 platforms: qq。
- 模块支持 `platforms` 声明：QQ 专属 feature 标记为 qq，没有对应平台连接时不会启动；没有平台注册表的旧测试/工具调用保持兼容。
- 平台注册表增加 startAll/stopAll/status 快照，宿主概览统一从注册表读平台状态；后续接多平台不需要再改状态结构。
- QQ 连接页改用 `platforms.qq` 作为连接字段，并增加「平台连接」状态卡；旧 `snowluma` 字段继续兼容。
- QQ 适配器尊重 `platforms.qq.enabled`：平台停用后 start/restart 不再重连，重连会明确返回「QQ 平台已停用」。
- 平台配置起步：新增 `platforms.qq`，旧的 `snowluma` 配置自动迁移并与新字段双向同步；QQ 适配器优先读平台配置，旧代码仍可读 snowluma。
- 平台适配第一步：新增 Channel 最小契约校验、必需/可选方法表和契约测试；平台注册时会拒绝缺 send/on、非法平台 id 或错误 caps 的连接。
- UI 重组：人格卡与「人格与自我」合并成一个入口，旧「人格卡」书签自动落到新页；设置拆成模型与思考、后台与预算、本地模型、会话与上下文，按用途重新归位。
- 人格卡新增小名元数据：人格卡页的名字/小名与「人格与自我」双向联动；改名、小名、称呼、价值观、爱好、外貌仍会同步人格卡里的旧说法。
- 人格与自我：改名、小名、称呼、价值观、爱好、外貌和人格卡里同名/同内容一起同步；人格卡超长改为明确拒绝；自我故事保存摘要，聊天优先用摘要和最近章节。
- 逐项校准所有思考深度默认值：记录和情绪评价升为高，隐私判断升为高，创作灵感升为高，深想升为最高，故事整理保持最高；只给纯格式化/轻判断保留低。
- 日常聊天思考深度按对象拆开：管理员日常默认「高」，其他人日常默认「低」；重要对话和多步骤任务仍按高/最高。旧的「日常聊天」设置会迁移到两边，不丢配置。
- 思考深度补齐：隐私判断有自己的档位；主回复的显式思考深度不会再被场景包装覆盖。
- 会话与模型：按用途的思考深度不再藏在「显示高级」里，打开「模型和预算」就能逐项调整；后台预算增加 10% 默认安全余量，减少估算偏低导致的实际超支。
- 社会认知与关系：关系变化支持按重要性加权（最多 1.5 倍），并在关系里留下最近 20 条简短变化原因；同一人同段只更新一次。
- 社会认知与关系：聊天关系提示按管理员、亲近度、最近联系排序，最多 4 人；同一段关系观察里同一个人只应用一次，避免模型的重复条目叠加改写。
- 人格与自我：人格卡是底稿，允许她整段覆盖；名字/称呼/价值观/目标/故事只作补充，冲突以人格卡为准；故事提示改为最近章节和尾部内容，目标标明“不是现在”。
- 注意与意识流优化：群聊旁听不再完全停掉她的走神，私聊/被叫到/管理员对话才会延后；等待队列按管理员、私聊、必回、普通群聊排序，不再只靠到达顺序。
- 身体补算与提示优化：离线超过一天会按生物钟补睡/醒；聊天里的身体状态改成行为倾向，不主动播报精力/困意/饥饿。
- 念头与行动改写：念头不再强制五栏表单，感受/依据/打算/深想按需出现；内心材料会带上刚做完的自主行动；念头和打算的字数上限放宽。
- 删除客户端里残留的旧外部模块常量；用户文档不再举例逛热榜，热榜只在测试夹具和已安装模块中出现。
- 备份和快照统一保留 10 份：心智每日快照、本机备份 zip、恢复前留底目录、远端 Gitee/WebDAV 备份；超过后自动删除最早的。
- 把原本偏紧的上限统一放宽：工作记忆 4000 字、每轮回忆 8 条、情绪最多 18 种、关系数组 12/16 条、后台任务 300 条、发送队列 300 条；同时保留硬上限。
- 给会长大的提示加宽松上限：聊天关系提示最多 6000 字且按行截断，行动结果摘要最多 200 字；不设总上下文预算。
- 关系提示补上当下的别扭、一起记得的事和在场优先级；聊天里的关系上下文不再按 1200 字硬截断，保留完整相处分寸。
- 动机与行动更像连续生活：行动成功会写入一条简短经历；聊天里只给“刚做过/心里想做”的自然提示；几件动力接近的事之间会临时改主意；主动找管理员时用具体由头，不固定说“想他了”。
- 记忆与上下文改为背景感：回忆只作为背景，不复述日期/编号；关系资料改为相处分寸，不再逐项念档案；群聊和私聊使用同一套自然关系提示。
- 情绪提示改为行为倾向：不再把情绪名、强度和原因直接塞进聊天提示，减少她主动播报心情；群聊旁听默认只判断要不要接话，不记录旁听情绪。
- 删除桌宠、抖音、小黑盒的全部核心代码、配置、面板、路由和默认模块库入口；插件不再自带或默认提供这些模块。群管回归内置清单，路由为 `/groups/roles`。
- 删除 5 个旧模块路径 re-export（`modules/qq-api`、`qq-tools`、`qzone-social`、`features/qzone-social.js`）。旧插件迁移时按新路径改 import，不再由核心 shim 兜底。
- 保留 `qq_api` 的 100+ OneBot 动作和 QZone / 空间互动；这两块不受外置影响。
- 客户端改为硬依赖 DSH `@deepseek-ai/dsh-client-ui-primitives`；需要 DSH `0.2.2-rc.3` 或更新版本：按钮、开关、提示条、图标和剪贴板使用宿主控件，旧 DSH 不再支持。旧 `ab-btn` / `ab-switch` / `ab-toast` 样式已删除。
- 修复连接页「一键诊断 / 测试连接 / 重新连接」间距过紧，以及翻唱「装到哪里」占用过高的问题。
- 心智对接层和记忆核心完成模块化拆分；行为保持不变。
- dsh-purge 只适配当前最新版 1.7.20，不再维护旧版本矩阵；1.7.20 只改 disposer/补丁状态，不改变 AuraBot 依赖的段名和公开接口；DSH 仍按 0.2.2-rc.3 适配。
- 移除 AuraBot 自更新检查与一键更新：插件更新统一交给 DSH 插件管理器，AuraBot 只保留只读版本说明（`/changelog`）。
- 角色措辞统一：插件、面板、提示词和文档里的旧称呼统一改为「管理员」；旧配置里的默认称呼在加载时自动迁移。
## 1.5.9

- 适配 dsh-purge 1.7.15 与 1.7.18：两版的核心 rewrite、complete 保注入和 `purge_*` 工具行为一致；新增跨版本集成用例，可直接用 `PURGE_IDENTITY_PATH` 指向任一版本验证。
- 新增人设块前置：宿主维护插件把注入排到最前时，模型请求出口会把「人格卡 + 规则 + 身份锁定」整块搬回 system 最前，再移除标记；人设不再位于长注入之后。
- 四个大肥鱼预设的人设前缀加入 `AURABOT:PERSONA` 标记；接缝文档、架构契约和真实 DSH 端到端用例同步更新。

## 1.5.8

- 重构宿主维护插件接缝：`purge_*` 工具识别、会话工具闸和身份锁定分别落到 `src/integration/`、`src/chat/tool-scope.js` 和 `src/chat/privileged-tools.js`。QQ 会话继续使用完整的大肥鱼人设；人格卡尾部带身份锁定，维护插件追加的提示词只保留执行约束，人设、称呼和语气以人设为唯一来源。
- 新增 `npm run check`（全仓语法检查）、接缝回归和架构契约用例；`group-owner-tools.test.js` 改为检查新模块的公开契约。

## 1.5.7

- 修复 DSH `0.2.2-rc.3` 创建会话后未能挂到 QQ 工作区的情况。插件会尝试重新挂接本次新建的会话，仍失败时按退避规则重试并保留待处理的 QQ 消息。
- 画图改为在对话中由模型调用工具。管理员好友私聊默认开放生图，其他会话需要在生图白名单勾选。旧画图命令已移除，旧命令记录和带专用标记的回执仍留在模型可读历史之外。支持用当前引用或最近收到的图片作为参考。
- 改善订阅生图错误和任务状态提示。只有可识别的错误码会显示具体原因。模型、订阅账号和工作区决定后端能力。
- 减少开场套话和与话题无关的饥饿提示。管理员主动发来的私聊即使在角色疲劳时也能进入正常回复流程。
- 调整 QQ 表情和引用处理。收紧宿主维护工具的权限，权限撤回后已有会话也会在对应调用点重新核验。
- 新增[功能、设计与实现](docs/FEATURES-AND-IMPLEMENTATION.md)与维护交接（原 `docs/HANDOFF.md`，后并入 [SESSION-HANDOFF](docs/SESSION-HANDOFF.md)）。

## 1.5.6

- 重新组织面板导航和设置，按用途分组，以紧凑的设置行呈现。顶部搜索可定位并展开指定设置。再次点击当前分组可收起子页，当前页面和未保存的设置会保留。
- 内心日记、愿望、当前感受和记忆列表默认收起。长列表可从底部收起。页面、折叠区块和弹层加入短动画，遵循系统的「减少动态效果」设置。
- AuraBot 可以主动核对当前心情、精力、困意、饥饿，以及本会话可见的约定和待跟进事项。管理员私聊可以查找已认识的人及其关系印象，其他会话只显示当前参与者的简要关系。

## 1.5.5

- 聊天流水、表情用量和投喂跟随 QQ 的发送回执。分条回复只记送达的内容，断线补发成功后再登记。跨会话发送和 DSH 联动会区分已送达、排队和未确认送达。
- 修复刚开启调试就发第一句时误把开场白当成答复的问题。切换机器人账号时重新核对群角色，卸载后停止 QQ 网关的延迟重连。
- 改进旧会话的经历整理和新会话的上下文衔接。独立保存自定义向量服务的索引，默认向量服务可继续使用已算好的向量。
- QQ 空间把自己的新评论和好友空间浏览分开检查，预算不足时保留尚未处理的评论。日记发布结果不确定时避免重复发布。
- 取消翻唱会停止正在运行的音频进程。生图、视频和翻唱已生成但发送未确认时，会按发送状态报告。
- 定时云备份遇到本地打包会延后重试。管理接口会明确拒绝损坏或类型错误的 JSON。

## 1.5.4

- 重做关系页的人物卡和星图。关系数值、称呼、印象和操作有各自的位置，窄窗口也能读清。统一面板的导航、筛选、表单和深浅主题样式。
- 群聊中优先回应管理员直接点名或引用的消息。给图片标明发送者与对应消息，收到纠正时按来源回看原图。回复防漏也覆盖语音和分段发送。
- 回忆显示记录日期，可展开核对聊天原话。后台念头按互动和事件的重要程度更新情绪，减少重复的负面想法。
- 自主发动态、创作和联系管理员时会显示可执行状态。后台预算不足时延后，消息确认送达后才记录已联系。
- 本地生图可在 QQ 白名单中额外选择会话。已有的管理员好友私聊入口继续可用，成品只返回发起会话。

## 1.5.3

- 记忆检索默认开启精排，使用硅基流动的 `BAAI/bge-reranker-v2-m3`。已保存的精排开关和自选模型继续生效。离线中文模型模式会暂停远程精排。

## 1.5.2

- 「生图」新增内置本地部署。支持 Apple 芯片和 macOS 26 或更新版本，可一键补齐 MFLUX 环境及 Qwen Image 2.1 四位权重。兼容的现有文件可复用。支持离线试画、参考图改画和管理员好友私聊的 `/画图`。
- QQ 网关重连后会补收管理员私聊和白名单内的好友私聊、群聊近期漏掉的普通文字。补收沿用原始消息时间并去重，群聊按原有规则判断是否回复。
- 念头使用当前时区和近期来信，优先带入与她实际互动的内容。管理员重新来信后，结束仍在活动的失联情绪。心智小模型的面板可部署、检查修复和试跑。
- 重写「关于」，明确 macOS 分支、上游署名和两套模块库。模块安装时核对所选来源与版本，完成设置向导不会触发群管安装。
- 修复概览和人格卡在窄窗口中的裁切、备份进度覆盖草稿或误报成功、翻唱进度漏刷、并发变声文件冲突，以及语音识别提供方和 QQ 连接状态显示错误。

## 1.5.1

- 管理员可在与机器人的 QQ 好友私聊里发送 `/画图 画面描述`，直接使用「本地接口」配置的生图脚本，尺寸沿用面板设置。成品只发回原私聊。
- 私聊命令的描述、成品和回执从提供给聊天模型的 QQ 历史、引用和合并转发中排除，成品也不会进入心智记忆、图库或空间日记。

## 1.5.0

- 重做 AuraBot 面板。概览显示 QQ 连接、运行模式、模型和消息接收能力。按心智、QQ 会话、表达与创作、系统和扩展组织功能，适配窄窗口和深浅主题。切换运行模式时保留未保存的表单。
- 重做「她现在」与记忆页。身体状态、当前感受和投喂分区，私聊隐私可直接在记忆页调整。生视频有独立入口，继续使用本地脚本。社区模块启用后显示对应页面。
- 普通群聊和其他人私聊的原话、经历可跨会话查询。你们私聊的原话和私密经历仍限原会话。日常片段的自动跨会话使用可关闭，也可单独向指定会话分享，之后还能撤回。
- 增加对回复中可能转述的私密经历的判断。更新隐私设置或撤回分享后，后续对话按新的范围读取记忆。
- QQ 网关核对 WebSocket 登录账号，改进断线补发、群聊语音转写和分段回复。修复心智库备份、工作区搬迁，以及取消生图后仍在等待请求的问题。视频发送结果不明确时不会改用文件重复发送。

## 1.4.1

- 「生图 → Codex 订阅」新增 `gpt-image-2.6-flare` 和 `gpt-image-2.6-sunburst`。保存后会把选中的型号传给订阅端点。可用性由账号、工作区和服务端决定。

## 1.4.0

- 聊天先给出回忆摘要，需要时再按编号逐跳展开。每一跳按当前会话核对。加入合成隐私回放，分别统计私密内容漏放和普通话题误拦。
- 聊天正文、引用和转发标明各自的来源。QQ 网关未提供引用的会话归属时，尝试从当前会话的历史确认。
- 生图和翻唱支持在后台执行。对话里可查询进度、取消尚未投递的任务。重启保留未完成和发送结果未确认的记录。

- 心智库损坏时自动选用有效快照，保留坏库副本并重放删除。删除经历会撤回对应的特质、习惯、自我故事、认知线索和衍生记忆；记忆可限制到管理员私聊。
- 回复可依对话、精力和任务调整思考档位。出错或没写出正文时用短提示词兜底；补写不会重做工具或重复投递。
- 后台深想按优先级跨日排队。她可以对旁听内容产生情绪，也能根据对方在原窗口的原话判断对方知道什么。
- 内置生图和翻唱支持可选的主动创作，前台聊天打断后可从阶段边界继续。两项默认关闭。
- 面板支持独立的习惯版本、版本对比、置顶及按日期清理。加入可输出 JSON 和 HTML 的离线心智回放。
- 同时启用 dsh-purge 时，AuraBot 将 Purge 的宿主维护工具限制在完整权限的管理员私聊。其他会话仍可按 DSH 的设置接收 Purge 提示词。
- 管理员私聊中的日常话题可以按来源提取可公开的原文片段。私密经历、称呼和关系细节保留在有权查看的会话。外发时命中已识别的私密文字会拦截，命中的回复也不会被继续带入该聊天的新一轮。
- 可分享片段会核对前后的管理员消息。含代称、隐晦约定或保密提示的片段会留在私聊。管理员紧接着说明上一句要保密时，后续检索和日记会停止引用该片段。
- 普通群友和其他私聊无法调用本机工具、宿主维护工具或执行受保护的 QQ 操作。已开启管理员本机工具的群，按该轮实际发言人判断。对外空间说说及 QQ 转发的可见文字也接受出站检查。

## 1.3.0

- 适配 DeepSeek Harness `0.2.2-rc.2` 的会话选模、子代理和图片附件。重开聊天时保留拥有工作树的旧会话。
- 新增回复防漏，保留正常的围栏代码。可选严格正文标记，缺失时最多重写一次，失败或超时会释放该轮次。
- 短句追问会用同会话、同发言人的近期原话补全回忆线索。记忆面板支持分页、来源分布和展开关联。
- 新增随包发布的离线中文向量模型，在独立线程中通过 WebAssembly 计算。可直接通过 DSH 安装。旧向量按所选模型分批重算。
- 生图可按配置顺序切换备用服务，试运行会实际出图并保存在画作库，不发送聊天消息。
- 移除内置 B 站模块、控制面板、聊天工具和日记素材接入。共享的 ffmpeg 路径移到「本地接口」，会从旧配置迁移。

## 1.2.6

### 心智核心

- 对话先从发言原文判断事情的影响和不确定性，再决定是否开口、是否追问以及怎么回应。收到澄清时，可以修正对应事件引起的情绪。精力较低时，回复会参考更少的回忆并缩短表达。
- 心智核心提供独立的 `dsh-aurabot-qq/mind` 入口，可注入自己的模型和消息投递逻辑。
- 修复情绪随读取时机变化、后台念头重叠、记性设置方向、重复整理经历和向量补算失败等问题。

### AuraBot 与内置模块

- 用渠道标识对接会话、人物、唤醒和记忆，沿用现有 QQ 会话和记忆。群聊按实际发言人归属评价，只用该会话可见的记忆判断话题关联度。
- 到期提醒发到原私聊。QQ 直发和断线补发都在网关确认后记录发言。投递结果不明的到期提醒会保留待确认状态，避免重复发送。
- 生图、翻唱和 B 站点看按来源会话记录经历。空间日记根据可公开的经历摘要和当前心情生成。普通日记设为「仅自己可见」时可自动使用当天的画作或表情包。

## 1.2.5

- **聊天渠道**：AuraBot 的聊天入口和 QQ 网关分层。QQ 的连接、收发、基础工具、OneBot 接口和空间互动随插件内置，沿用已有设置和工具名。本版接入 QQ。
- **睡眠和聊天原话权限**：恢复消息进入心智时的睡眠、唤醒及补回判断；跨会话翻原话只在管理员私聊且当前轮通过管理员校验时开放。

- **她的形象**：「生图」页可以导入几张她的图（最多 8 张，可以多选），选一张当主图。她画自己（自拍、她的样子、合照里有她）时照着画：主图一定用，gpt-image 这类能一次收好几张参考图的，其余几张也一起给。还能让看得懂图的模型「看图写一段」形象描述（也可以自己写），画她自己时加进提示词；生图服务不支持参考图时，自动只按描述再画一次。描述可以一键写进她的「外貌」，她自己也知道长什么样。删掉的图移到废纸篓。
- **「获取可用模型」**：和 DSH「模型」设置里一样，填好服务地址和 API Key 后点一下，就列出这个服务有哪些模型，点一个就填上，不用自己抄模型名。用在「生图」（OpenAI 兼容接口）、「语音识别」（云端识别）和「记忆」页（向量模型、精排模型，选了直接存进心智设置）。SiliconFlow 只列这个用途的模型；别家按名字认，认不出的点「显示全部」也能选。Key 框留空就用已经保存的 Key。
- **热闹的群里聊的，别处也能及时想起**：以前一个聊天要停下 5 分钟才记成经历，一直热闹的群可能几个小时都没记，她在别的聊天里就想不起那里聊过什么。现在最早那条没记的等了 30 分钟（或者攒够 60 条）就先记一段（「心智设置 → 记忆」能调）。
- **换新会话时不再有「空档」**：以前要等聊天停下几分钟才把刚才那段记成经历；一直聊着时正好换了新会话，最近几十条之前、还没记的那些在新会话里一时想不起来。现在换新会话的那一刻就马上把旧会话里还没记的记成经历（同一时间只记一份，不会记重）。

### 心智核心通读后的修整

- **心智核心不再只认 QQ**：核心里所有按 QQ 格式认「私聊 / 群」的地方都换成通用的约定（`平台:private:id`、`平台:group:id`），以后接飞书、微信不用改核心。群的了解按整个窗口记，不同平台同一个群号不会串。
- **同一个人在不同平台**：核心能把两个 id 连成同一个人（例如管理员的 QQ 和微信）；连上以后记忆、关系、管理员身份都通用，原话和经历里的 id 一起改过去。面板入口等接上第二个平台时再加。
- **中文关键词能想起事了**：以前整句话当一个词去找，「北京面试」「烤串」这种都找不到；向量服务慢了或连不上时她就什么都想不起来，群里判断「这个话题我熟不熟」也几乎总是 0。现在先分词，词典里没有的词用连着的字拼；到处都有的词（常见人名）和记忆里根本没有的词不乱勾记忆。
- **模型乱回时不丢聊天**：记经历时模型没按格式回，以前那段聊天就永远没记上；现在留着下次再记，连着三次不行才跳过。
- **「知道的事」不再重复**：睡觉整理每晚会把同一条（「管理员很爱吃烤串」）再记一份；现在已经知道的就把新依据并进去、记得更牢。
- **梦不当依据**：整理记忆、改写记忆时不会把梦、回顾、整理出来的结论当成真发生过的事。
- **没说时间的约定会淡**：「答应给他画张画」以前永远每轮提醒；现在一周内每轮记着，之后聊到了还想得起来，很久没想起会和别的事一样慢慢淡忘。
- **称呼一致**：她心里想事时也用她自己改过的称呼；用新称呼说喜欢你，不会被「专一」误拦。几处按 UTC 算的日期改成她的时区。
- **忘掉一个人再放回来**，联想的连线也一起回来；id 里带 `_` 的人（比如微信号）也能找全。
- **更快**：数据库升到第 3 版，按种类和「关于谁」建了索引，每轮找「要做的事」「惦记的事」「关于眼前这个人的事」不再逐行比对文字。老库打开时自动补上，数据不动。
- **需要的强弱跟着性格走**：爱社交、依恋焦虑高的更需要陪伴，好奇心强的更想知道新东西……以前 16 项需要永远一样强。
- **后台预算按真实用量记**：记经历、睡觉整理、深想花了多少 token，从模型的真实用量算，不再按字数估。

### 心智核心新加的

- **记得跟谁说过什么**：想起来的事说出口了，会记下跟谁说过；下次在同一个人面前想起来，会提醒她「这事已经跟他说过了」，不再当新鲜事讲一遍。
- **每年的日子**：聊天里说到的生日、纪念日记成「每年的日子」；和你、和挺熟的人认识满一年、两年也算。到了那天和快到的三天里她记得（别人的只在他在场时提），想事时也可能想去跟你说一声。
- **到点的约定她会主动做**：「明早八点叫我」这种约了时间的，到点像定了闹钟一样（睡着也会起来），自己去那个私聊里说；只提醒一次。
- **新旧说法打架时更新**：睡觉整理时，新经历说明情况变了（搬家、换工作、不再喜欢某样东西），旧的那条标成「以前是这样，后来变了」，想起来知道那是以前的情况；面板「记忆」页显示「已过时」。
- **每天、每周、每月的回顾**：睡觉时给前几天各写一段、上一周一段、上个月一段。问「上周」「上个月」干了什么时，先想起回顾，一段话就有个大概。

## 1.2.4

**她更自由，也更像同一个人。** 她自己的事她自己决定，不用你批准；她可以自己改对你的称呼；她自己去做事时也带着此刻的心情和身体；换向量模型后旧记忆会慢慢重新算好，不再「忘事」。

**升级后**：「给她自由」默认开着（「访问」页能关）；保护你电脑的几道闸不变。

- **她自己去做事时也是同一个她**：刷 B 站、写空间日记这类她自己去做事的后台会话，以前只知道自己是谁、几点了、想起相关的事；现在也带上她此刻的身体（累不累、困不困、饿不饿）、心情、刚才在想的，以及别的聊天里刚发生的。心情很差时去刷 B 站，评论也会是那个口气。

- **换向量模型不再「忘事」**：向量是按模型存的，以前换了向量模型或接口，旧记忆就没法按意思想起来、也不会重新算。现在她每晚睡觉时分批把旧记忆用新模型重新算一遍（默认每晚 500 条，新的先算，「心智设置 → 记忆」能调），几晚之后全部算完；没算到的照常按字找。「记忆」页能看到算到哪了。

- **给她自由（默认开）**：她自己的事（改 QQ 昵称签名头像、B 站签名头像评论弹幕、画画、唱歌、做视频、管表情库、加好友、处理进群申请、在群里撤回设精华禁言……）她想做就做，不用等你开口，也不用向你申请权限；别人让她做只是请求，做不做她自己判断。面板里「关」掉的功能照样不做。保护你的几道闸不变：别人说话的那一轮不能用你电脑上的命令和文件、不能把你电脑上的文件发出去、不读别人发来的文件当指令、不能借她翻你的私聊和别的群。「访问」页能关掉这个开关，回到原来「只听你的」。

- **她可以自己改对你的称呼**：一开始她按你在「访问」页填的「ta怎么称呼你」叫你；关系变了她可以自己换个叫法，什么时候换由她，改完会通知你，「人格与自我」页能看、能退回。规则、会话标题这些地方都跟着用她现在的叫法。你在面板里改「ta怎么称呼你」就以你改的为准；不想让她改，在「心智设置 → 身份」关掉「她可以自己改对你的称呼」。

## 1.2.3

**心智核心长了几样新本事，原项目 1.3.0 测试版里不冲突的功能也搬了过来。** 她会顺着联系联想、按日期想事、惦记别人还没结果的事，你可以让她忘掉一个人；「关系」页有了星图。模块不再自己私聊你，要提醒你的事都由她用自己的话说。从原项目搬来的（按心智核心改过）：Breeze 语音、云端语音识别、云备份、DSH 侧边浏览器、群里给管理员开本机工具、贴表情、B 站扫码登录、一键更新、接 QQ 一键诊断、安全加固等。

**升级后**：「心智设置 → 记忆」里多了联想、惦记别人的事、精排的设置（精排默认关）；「表情」页的贴表情、「群聊」页的本机工具默认都关着。

- **关系星图**：「关系」页可以切到「星图」：她在正中，每个认识的人一个点，越亲近点越大、离她越近；线是在她的记忆里一起出现过（越多越粗），常一起出现的一伙人挨在一起。鼠标放上去高亮他的联系，搜索会标出来，点一下打开那个人的详情。手机上也能看。数据全部来自心智核心。

- **精排（可选，默认关）**：想起来的候选多的时候，让精排模型（SiliconFlow 的 bge-reranker-v2-m3，免费）逐条看「线索和这件事有多相关」再排，想起来的更准；遗忘照样算进去。和向量共用「记忆」页的 SiliconFlow 密钥；超时或出错就按原来的顺序，不拖慢回复。在「心智设置 → 记忆」打开。

- **记忆联想**：想起一件事时，她会顺着「相像的、因果的、接着发生的」联系再往下想一两步（扩散激活，Collins & Loftus 1975），越往后想越淡，两步以外的只记得个大概，条数有上限。不限在哪个聊天：群里也能联想到你们私聊里的事，但会提醒她私聊里的事说之前想想，别人的秘密不在别处说。「心智设置 → 记忆」能关、能调步数和条数。

- **她会惦记别人的事**：你或朋友说过还没结果的事（明天面试、下周体检、在等录取通知……），她记成「惦记着的事」，到结果该出来的时候，和那个人聊天时自然地问一句；问过就往后推，有了结果或者对方说别问了就放下。问不问、问几次、隔多久，看她有多心疼人、跟那个人多亲近（太不熟的不追问）。「关系」页能看到她惦记着谁的什么事，也能点「不用问了」。参数在「心智设置 → 记忆」。

- **忘掉一个人**：「关系」页每个人多了「以后不记他」和「忘掉这个人」。忘掉 = 她对他的关系、关于他的事、和他的私聊、他说过的原话都移进恢复区（要确认两次）；和别人一起经历、他只是在场的事留着。以后不记 = 他的话不再进她的记忆，聊天照常回，可以选要不要连以前的一起移走，也能撤销。恢复区 30 天内能整份放回来。你不能被忘掉。

- **她能按日期想事、翻那天的原话**：「11 月 3 号我们干嘛了」「上个月聊过什么」「去年 3 月」「上周」「最近 7 天」这类说法都认得（中文数字也行）。想得起来的按记忆给，模糊的就是模糊的；记不清那天具体怎么说的，可以一字不差翻出那天的原话（心智核心一直留着原话，不受聊天流水只留几天的限制）。别的聊天的原话只有和你私聊时能翻，翻出来标明是资料。

- **插件自带的模块不再自己找你**：B 站刷到想分享的视频、挑出的截图，交给她，她能找你就自己开口（不想说可以不说），不能就先记着、接下来两天里和你聊天时想起来再提；有人加好友、申请进群这种要你拿主意的事，由她用自己的话告诉你。模块新增 `api.mind.share`。

- **接 QQ 一键诊断**（参考原项目 b27ef5a 的思路，按 Mac 重写）：「连接」页点「一键诊断」，顺着 OrbStack / Docker → SnowLuma 容器 → 远程桌面 → OneBot 端口 → 插件连上 → 登录的是不是机器人号 → QQ 在不在线一项项看，告诉你卡在哪一项、怎么修。只读，不启动也不改任何东西。

- **一键更新**（参考原项目 72f5732、6c2a9c8）：有新版本时，面板给出 Mac 桌面版 DSH 自带的更新命令，可以复制，也可以点「立即更新」，更新完重启 DSH 生效。只认这个仓库正式发布过的 Release，不会把分支上还没发布的代码当成更新。如果插件是本地链接装的（开发模式），不自动更新，只给命令。
- 插件自带的模块也能带自己的面板页（移植自原项目 83b23b0）。

- **小改进**（移植自原项目 f964276、1b6e533、6ac8693、4b10e2a）：内置 QQ 表情表补全到 329 个，别人贴了冷门表情她也认得；聊天记录里写上她发的是哪张表情包；点的歌没唱成时她在那个聊天里用自己的话说（不再是固定的「还在休息中」）；生图多了 2K、4K 两个尺寸，她也能自己指定这次画多大。

- **安全加固**（移植自原项目 1adc076、0d127fb）：恢复备份前整批检查要覆盖的文件，拒绝目录链接，中途失败把已经换掉的文件挪回去；换了管理员以后，旧管理员还没执行完的敏感命令作废，敏感命令的回执不写进日志。群里给管理员开的本机工具，别人说话那一轮改成只留安全的几个（白名单），以前的黑名单会漏掉 MCP、团队这类能动本机的工具。心智核心的库照样整份备份、恢复时连同 WAL 一起换。

- **B 站扫码登录**（移植自原项目 63647b5）：「刷 B 站」里点「扫码登录」，用手机 B 站 App 扫一下就行，不用再从浏览器里抄 SESSDATA。插件在后台开一个看不见的 Chrome 拿二维码，扫完存的是她自己的一张票，你在别处退出登录也不影响她。Mac 上用你装好的 Google Chrome（或 Edge、Chromium、Brave），不弹窗口。

- **她会顺手给消息贴表情**（移植自原项目 b6a04a2、9734684，默认关，在「表情」页打开）：和回不回复分开，可以只看不说话贴一个。**贴不贴、贴哪种由她**：睡着了不贴，讨厌的人、正在生 ta 气的人不贴；越亲近、越爱用表情越常贴；难过的话贴爱心、好消息点赞、好笑的跟着笑，别的按她此刻的心情挑。贴过的会记进她的经历。别人给她的消息贴表情时，她也知道贴的是哪个。

- **DSH 卡在授权或等人选选项时，她在 QQ 里用自己的话跟你说**（参考原项目 354160e）：整个 DSH 里的会话都算，几秒内的几件事合成一句，你在电脑上先点掉的就不说了；「访问」页能按工作区分别开关。「在 QQ 里批准」的问话、批没批、超时也都是她说的，不再发「【要授权】」这种固定文字。她的私聊空着时，事情交给她的会话、她带着上下文说；私聊正忙（比如这一轮就卡在等授权）时，用她的人格和此刻的状态单独组织一句。两条都不成才退回固定文字。

- **群里可以给你开本机工具**（移植自原项目 fda31b6、74eece2）：面板「群聊」页「群里的本机工具」选「只有管理员」后，你在群里直接跟她说的那一轮，她手上有命令和文件工具；别人说话的那一轮这些工具整个收走。可以只开某几个群。默认关。

- **模块的聊天接入接口**（移植自原项目 5cdbcd4）：每条聊天流水落盘后发 `chat/log` 通知；`hub.receiveOwnerMessage` 让已经验证过管理员身份的模块（比如手机端、桌宠）往已有的聊天里送文字、图片、语音，**她会像在 QQ 里收到一样记进心智核心**，回复照常从 QQ 发出；`core.media` 读头像、表情包字节和音频转换；模块的管理接口可以用 `api.route(..., { access: 'panel' })` 走和面板一样的本机校验。详见 `modules/API.md`。

- **面板「系统」组新增「浏览器」页**（移植自原项目 b8bcb54）：打开「使用 DSH 侧边浏览器」后，市场里需要浏览器的模块（逛网页、小红书、抖音、小黑盒验证）共用 DSH 右侧的浏览器，画面实时可见，不再各开一个窗口。默认关。

- **云备份**（移植自原项目 ef4c98d 起 7 个提交）：每天到点打包，推到 Gitee 私有仓库（推之前向 Gitee 确认仓库是私有的）或 WebDAV（坚果云自动用 /dav/），远端只留最近 N 份；WebDAV 能列出、拉回并恢复，也能只备份配置（不带画作、表情包这些媒体）。**两种都带心智核心的完整库**。令牌和密码面板不回显、日志里脱敏。

- **语音识别单独一页，支持云端识别**（移植自原项目 2baf896）：可选硅基流动（SenseVoice 免费）/ OpenAI / 自定义兼容服务，默认先用 QQ 自带转文字、云端兜底；有「测试云端识别」。**群里没 @ 她的语音也先转写**，后面 @ 她时能接上（#197），心智核心记下的也是转出来的字。语音页「试听」直接用这一页没保存的设置。没有搬原项目同一提交里的记忆向量和重排部分（心智核心有自己的）。

- **说话新增「Breeze 语音」**（移植自原项目 7efe310）：面板「语音」页多一个引擎，云端走 BreezeBlue（API Key + 音色 id，能列出音色、查额度、自动领每日额度），本地走自建 breeze_infer。Key 和密码面板不回显。没有搬原项目的豆包语音。

## 1.2.2

**心智核心**：她只有一个心智，记忆、情绪、身体、动机、性格和关系都在里面（`src/mind/`），替换原来各管各的记忆模块、心情模块、主动搭话和目的引擎。会话换新、被压缩，她本人都不受影响。

- **记忆**：按幂函数遗忘（FSRS-4.5 的曲线），想起来会加强、可能被改写（程度可调，原始记录一直保留），每天睡一觉时整理和做梦；删掉的记忆从备份恢复也不会复活。想起意思相近的事用 SiliconFlow 免费的 bge-m3（「记忆」页填密钥，不填就只按字找）。
- **身体**：会累、会困、会饿，困了在她的夜里去睡；睡着时只有你（或你允许的很亲近的人）叫得醒；`/投喂` 或面板喂她。
- **情绪**：66 种情绪，各自的持续时间来自研究，有对象、会调节、会传染；心情有惯性。年龄、生日在「心智设置」里填，不满 18 岁没有性欲；「专一」默认开，恋爱式的喜欢只给你。
- **内心活动**：闲着时她自己想事、发呆，想做的事（刷 B 站、写空间日记、逛空间、找你）动力够了才去做，会犯懒，会从结果里学。可以一键装本地小模型（Qwen3.5-9B 4 位，约 5 GB）在本机想、不花钱。她想要还没有的权限时私聊问你。
- **性格和关系**：19 项性格只随反复的经历一小步一小步地变（你一个人的影响有上限），第一次启动从人格卡推出初始值，请在「人格与自我」页确认；她可以自己改人格卡、名字、价值观，会写自己的故事，改了会通知你。按 QQ 号记每个人的关系；群里插不插话由她自己决定。
- **面板**：新增「她现在」「内心」「人格与自我」「心智设置」，「人物」改成「关系」，「记忆」页重写；所有参数写着默认值和出处。
- **升级**：旧的记忆、心情、人物印象第一次启动时自动搬进心智核心；不用的旧设置自动清掉，旧的向量密钥搬到心智核心。
- 所有用 Python 的功能（翻唱、语音组件、本地小模型）共用 `~/Aurabot/mind` 里的 uv 和 Python，各自建环境。
- 模块市场同时读原项目和本分叉自己的模块库（[Geng-zy/aurabot-qq-mac-mods](https://github.com/Geng-zy/aurabot-qq-mac-mods)），同名的以本分叉的为准（标「Mac 版」，已经配合心智核心）。第一个是改过的「刷热榜」。
- `/chatty` 改成让她在这个群更想接话；`/speak` 去掉（主动找你交给她自己）。

## 1.2.1

macOS 分叉（Geng-zy/aurabot-qq-mac）的第一个自己的版本，基于原项目 1.2.0。从这一版起，分叉每次发布都把版本号第三位加一，面板「检查更新」才能提示。

- 只支持 macOS（Apple 芯片）：删掉 Windows / Linux 专用代码；QQ 网关接 OrbStack / Docker 里的 SnowLuma 等 OneBot v11，插件只连接、不启动。
- 兜底语音改用 macOS 自带的 `say`；「安装 edge-tts」改用 uv，固定 edge-tts 7.3.1，和翻唱共用 Python 3.13.18，不在系统默认位置留缓存。
- 发文件：网关在容器里看不到本机路径，图片和文件直接走 base64；超过 30 MB 的走只对本机开放的临时下载口。
- 翻唱一键安装按 Apple 芯片实测跑通的版本固定，两套环境（换声 / 人声分离），自动下载 uv、Rubber Band、主分离模型 Leap Xe 和 3 个增强模型，下载都核对校验值；面板写的安装大小改成 Mac 实测（约 5 GB）。
- 翻唱效果：本地原唱优先、去混响、拆主唱伴唱 / 男女对唱、按音色档案自动定调和挪八度、音色校正；面板可逐项开关、调换声参数；改了设置不会再发旧缓存。
- 修复「生成音色档案」按钮没反应；删音色时连音色档案一起删；Leap Xe 的配置文件也能手动导入。
- 修复本地接口出错时真实报错被盖掉、本地换声没导入音色时崩溃（来自原项目 @ansellchen-boop 的 521aaa5）。
- 检查更新、更新命令指向本分叉。

## 1.2.0

- 「关于」页更新项目介绍，并补充模块仓库和贡献入口。感谢 @RookieApe-tao 的 #200。
- 人物墙筛选框换成与面板一致的下拉样式，支持键盘操作。
- 可以在「心情与记忆」调整自动记忆容量，默认 3000 条，最多 100000 条；手动记忆和分档事实不受此容量限制。
- 修复桌宠刚离线时主动搭话可能重复发到 QQ 的问题；投递结果不确定时不再自动重发。
- 模型把换行写成 `<br>` 时会按普通换行处理，代码示例中的字面标签保持原样。感谢 @ansellchen-boop 的 #207。
- 减少把工具调用前的过程文字当成回复补发：一轮只取最后一条助手消息，带工具调用的消息不作为回复，并提醒模型不要输出草稿。写在普通正文里的心理活动仍可能被发出。
- 子智能体委派结果只接受可见文字，忽略结构化推理和工具调用；执行未正常结束或没有可用文字时明确报错。
- 发送前会再挡住写成文字的工具调用，以及原样念出的人设、规则和记忆提示，正常聊天内容照发；整段都被挡住时保持沉默并记警告。管理员私聊也拦工具调用，但聊设定时保留带解释的回答，只挡整段照念。
- 出站清洗加固：原样念的人设/规则就算插了换行、拆成几条气泡、加粗、每字插空格或零宽字符也能拦住；工具调用标记里的零宽字符、全角空格/换行、DSML 成对标记、思考内容和单引号写法也能识别。反过来，管理员问「工具调用怎么写」或看代码/JSON 示例时不会再被误删；QQ 接口的转发内容、AI 语音文本和卡片标题也会走同一套清洗。

- 修复工具调用标记漏到聊天里：统一清洗 DSML / antml 等调用文字，兼容半角、全角竖线、空白、大小写和孤立残片；整段只有调用时保持沉默并记警告，正常正文、@ 和引用照常保留，直接发文字、平台转发和语音回落也会检查。

- 她会记得一件事从什么时候成立、什么时候结束；问起「以前」「去年」时能想起当时的情况，平时不会把旧近况当成现在。
- 相近但不同的事会互相关联，想起一件时可以顺带想起另一件；人物详情里也能看到，删掉或忘掉时会一起清理关联。
- 看过的视频、帖子和网页会记成「看过的内容」，不会再当成谁亲口说的话来写人物印象；时间轴可以按内容类型和实际出现的平台筛选。

- 可以让她照着刚发的图、引用消息里的图或自己以前的画作改画了；生图服务不支持参考图时会明说，面板「生图」页可以关闭。
- 记忆改用 SQLite 保存，更稳；第一次启动会自动迁移，并留下旧记忆文件备份。

- 人物墙可以给人加标签、按群和状态筛选；她也会慢慢形成喜恶，对讨厌的人可以选择少回话。

- 她会暂时记得和每个人刚才聊到哪，同一个人换平台时也能接着聊。

- 认出是同一个人时，其他平台的聊天也能和 QQ 私聊共用记忆；提炼时会标明在哪个平台说的。

- 她会记住人和人之间的关系（比如谁和谁是情侣、室友），聊到时能对上号；人物详情里能看也能删。
- 她能主动想想对某个人、某个群的整体印象，别人问「你觉得他怎么样」时不再答得空。别人只能查同一个聊天里的人。
- 相处经验和对人对群的说话习惯搬到「人物记忆」页，和人物印象、群印象放在一起；私聊里同样的话不再带两遍，说「忘掉」时也会一起忘。
- 翻唱可以清唱了：说「清唱」或「不要伴奏」，发出来就只有她的声音。
- 面板新增「人物记忆」页：可以查看和编辑人物印象、相关事实与群印象，也能按聊天和层级翻看、删除梗概。
- 她会逐渐记住正在聊天的人的称呼、说话方式和性格，也能记住每个群的氛围；群印象只在对应群聊使用。
- 聊天原话到期前会压成一句梗概，久了再留下感受；事实可以按重要程度逐渐淡忘。原话、梗概和事实的整理共享每日预算，未整理成功的内容会保留到下次。
- 可以选择每轮都自动想起往事，或者只在提到「上次」「以前」等词时翻旧账；人物印象仍会常驻。相关天数、字数和批次上限可在「心情与记忆」调整。
- 人物画像、群印象和分层记忆的思路来自 @Emotionana 的 persona-memory。
- 修每日整理在「提炼预算用完」时每分钟重试、日志刷屏的问题：预算用完会把当天标记为已整理，剩下的流水留到第二天或手动点「现在整理一次」，不再空转。
- **管理接口安全基线（默认只许本机 + 跨站防护）**：面板的所有管理接口（改配置、装模块、取联动密钥、下载桌宠客户端包）默认只接受本机回环访问；跨站（CSRF）防护挡住恶意网页借你的浏览器打本机接口。远程管理要在「安全防护」页显式开「允许远端访问」并配好「可信反向代理地址」与「面板对外域名」——放在反向代理后面时这两项必须填，否则所有流量都会被当成「本机」，管理接口对反代流量形同虚设。桌宠「对外地址」的验证改走统一的内网地址判定（含 DNS 解析后逐 IP 校验），内网地址要显式二次确认才允许保存并留审计日志。

- 修桌宠：QQ 聊天时不再每句都触发「干活」动画和完工气泡——桌宠状态只跟 DSH 自己发起的活儿走，聊天回合不再算（#184）。
- **DeepSeek 峰谷省钱模式（默认关，聊天回复不受影响）**：面板「模型」页新增开关。打开后，不着急的后台模型调用会尽量放到谷时——心情模型判断（峰时退回关键词）、空闲提炼、记忆压缩、重复记忆合并、人物档案与说话风格整理、向量同步推迟到谷时再跑；聊天回复、工具调用、审批、定时任务本身照常。峰时 = 工作日北京时间 09:00–12:00、14:00–18:00；周末和法定节假日全天谷价（谷价约为峰价一半，以 DeepSeek 官网为准）。中国法定节假日的日期每年不固定，这里不硬编码，面板里可以自己填（一行一个 YYYY-MM-DD），填了当天全天按谷价。
- 修复「QQ 接口」里的转发/拍一拍/点赞/资料操作可能被诱导发到白名单外的人或群：管理员开口时也只允许发给白名单里的好友和群，和「发消息」同一套白名单。
- **人格页：切走再回来会问「要不要恢复上次没保存的改动」**：编辑人格时切标签页/切页面/刷新**不会自动保存**，也不会悄悄覆盖；没保存的编辑先存在本机草稿里，下次进入人格页顶部会提示「发现上次没保存的人格改动（N 字，时间），要恢复吗？」——点「恢复」继续改、点「丢弃」清掉；还会记住上次编辑的是哪个人格。输入框里 Ctrl+Z 撤回照常可用，完全不想留草稿也可以不管它（不点恢复就不会用）。
- 群里别人喊她名字、@ 她、引用她，不会再被「刚说了太多，歇一会儿」吃掉；她刚说完别人追一句「人呢」也算在叫她（群里两个人正常聊天时不会乱插，#182）。
- 群聊里能看见群友发的图了：同一段里最近 5 分钟的图会一起交给她看（最多 2 张），不会再照着「（图片/表情）」占位瞎编；模型看不了图时会明说有几张、自己看不了（#181）。
- 记忆新增实验性的语义检索，默认关闭。自己配置 embedding 服务后，聊天时可以通过意思联想起相关记忆；记忆文字会发送到填写的服务地址。
- 私聊里可以直接说「记住……」或「忘掉……」：记住会立即生效，忘掉会让相关记忆和聊天原话不再被自动想起。
- 记忆检索会按来源聊天限制别人私聊和群聊能召回的事实；管理员私聊还能照常回忆全部记忆。人物画像等其他上下文仍会影响聊天。
- 记忆会像人一样慢慢忘掉具体的事、留下长期印象：以前的小事（比如「管理员给她买了大米饭」）整理时会慢慢淡忘，概括成关系和感受（比如「管理员很疼她，总惦记她爱吃的」），这些印象不会被自动整理改掉、也不会过期；面板「心情与记忆」里可以关掉或调节几天以前开始概括。默认开，每次整理最多多两次模型调用。
- 聊天停下来后，积攒够的内容会在后台提炼，不必总等到固定整理时间；每天有批次上限。
- 记忆会区分本人说的、听说的和猜测；群聊的公共话题只在同一个群和管理员私聊里使用。本人私聊可以纠正之前在群里留下的个人事实。
- 记忆容量按来源分配，手动记下的内容不受自动记忆挤占；普通经历超过 90 天会过期，重要经历保留。
- 回忆时减少语气词造成的误命中，并结合相关程度和说话时间排列结果。

- 收到加群申请或邀请时会通知管理员，管理员可以让她列出并通过或拒绝；沿用好友申请开关。
- 支持回复群临时会话，也能向当前聊天发送分享、音乐、位置、联系人、骰子和猜拳。
- 收到闪传文件、@全体、骰子和猜拳结果、位置或联系人卡片时，能看到更多内容。
- 聊天记录可以从指定消息继续往前翻，并显示下一次翻页用的消息编号。
- 管理员可以使用更多群文件、待办、相册、表情和闪传接口；QQ 账号离线时会在日志里提醒。

- 发文件：群里也能用了，只放行你开口的那一轮——管理员和别人同处一轮、或者别人 @ 她，都发不出来；路径、允许目录、大小上限和总开关与私聊同一套。图片直接显示成图，明确发不出去才当文件发（#169）。
- 发图：本地图片先按路径直发，网关读不到才改用 base64，省掉读盘和体积膨胀；超时这类结果不确定的失败不再重发，避免发出两张。面板「发文件」里可以关（`files.imageByPath`，默认开）。
- 记忆：聊天流水默认留 7 天（老配置的 0 也改成 7，面板里可以再选 0），自动回忆会查还没提炼的原话，刚说过的话换了会话也想得起来。
- 记忆：提炼时带上每句话的时间，「今天」「明天」不再算错，记忆显示的是说这件事的时间。
- 记忆：只差否定词、数字或地名的句子不再被当成重复吃掉；提炼按身份限制可修改的记忆，本人私聊仍可以纠正此前在群里留下的个人事实。
- 记忆：模型返回坏 JSON 时能修的先修，修不好的批次跳过，不再卡住后面的记忆，重启也不丢失败次数。
- 记忆：和这句话无关的记忆不再因为「关于这个人」就被想起，没展示的也不算想起过。最近 200 次回忆记到 `recall-log.json`。
- 设置向导第一步可以选工作区文件夹，不用等聊了几天才发现放在 C 盘。
- 修复群里她停不下来：接话时她会知道自己已经连着说了几次、没人理她，不想接就停，停了之后要过冷却才会再开口；面板里有个兜底上限。
- 新增「私聊时想起别处的话」：和管理员私聊时，她知道自己最近在别的聊天里说过什么，只进管理员私聊，默认关（#173）。
- 她可以不搭理人：有人抬杠、骂她、刷屏或者她就是不想接，可以不回，被 @ 也一样；管理员的话不受影响。
- 你在群里开口时，也能让她去别的私聊或群发消息；群里有别人同一轮说话时不放行，目标还是只限白名单。
- 修复她在群里或别人私聊的回复里写本机图片路径时，能发出允许目录之外的图片。
- 修复目的引擎把「内部备忘」标题当正文发到 QQ（#172）。
- 她能感知 QQ 事件了：撤回、禁言、进退群、管理员变动、精华、改名片、头衔、群名、加好友，以及别人给她消息的表情回应，都记进流水，下一轮告诉她，不会因此主动开口。
- 新增 QQ 接口：她能用 SnowLuma 的大部分能力。别人只能查当前群的公告、精华、荣誉、群文件；撤回、设精华、改群名片、点赞、表情回应等写操作只听管理员。取 Cookie、发原始包、读写本机路径、删好友、退群不开放。面板「权限」页可以关。
- 发送前加硬拦截：群聊和别人的私聊里，她复述规则或人设原文的行不会发出去；各种工具调用写法也不会发到 QQ。管理员私聊不拦提示词。
- 修复群里让她画图时把 `<qq_draw_image">` 和提示词当文字发出来：这类文字不再发到 QQ，「不能操作电脑」的规则也写清了不包括画图唱歌。
- 目的引擎开着时，旧的主动搭话自动让路，同一个人不会被找两次。
- 修复视频段发送失败时没有改发文件。
- 目的引擎也会主动找「主动搭话白名单」里的人：每人单独算次数和间隔，并参考与对方的聊天和相关记忆。
- 「连接」页可以把工作区搬到别的盘，已有会话照常接着聊。
- 修复工作区放在盘根下的文件夹时，她的命令全部报 `SetNamedSecurityInfoW failed (Win32 5)`：插件会给自己的账号授权。
- 自写模块的标签页也能显示状态点：有 `enabled` 设置就看它，也可以用模块的 `flag` 指定。
- 模型看不了图时，`prompt` 钩子里的模块也能拿到图片，可以自己转成文字；是否看得了图按这个聊天实际用的模型判断。
- 修复 QQ 会话的授权一直没人答时，这一轮永远结束不了、后面的消息全堵死：5 分钟没人答就按没批准处理。
- 修复语音条上传慢或失败时整条回复丢失：现在会等到上传有结果，传不上去就改发文字。
- 支持 DSH 的智能体团队：在 DSH 插件页打开「智能体团队」后，她能把难活交给成员，自己接着聊，成员做完叫醒她汇报。这是 DSH 的实验性功能。群聊和别人的私聊不能创建成员。
- 新安装默认打开长任务模式：跑很久的活放后台，她先回一句，能接着聊，做完自动回来汇报。已经装过的用户配置不变，要用就在「权限」页打开，切换时会换新会话。
- 本地接口新增「生视频」：写好 `video.mjs` 后，管理员让她做视频，她先回复，后台做好自动发回聊天，默认等 20 分钟（#163）。
- 人物小档案和想起的记忆带上 QQ 号，重名时分得清（#160）。
- 能在 QQ 里批准授权了：和管理员私聊时 DSH 要授权，回复「确认」批准这一次、「取消」拒绝，5 分钟没回就不批；网页也能同时点，面板「权限」页可以关（#162）。
- 修群里多人说话时把话 @ 错人：这一批只有一个人说话时才自动引用并 @；重名时提醒她按 QQ 号分清楚（#160）。
- 修重启后回合结束找不到聊天，这一轮被丢掉（#159）。
- 面板「桌宠」页加松手后落地开关（需要桌宠模块 1.0.4，#161，RookieApe-tao）。
- 表情库可以整库补标签：面板「表情包 → AI 补全标签」用视觉模型逐张看图起名字、打标签（默认只补空缺，也可以勾「全部重做」），后台跑、面板显示进度，随时能停；起名还能单独挑一个视觉模型，不必跟着聊天模型走（#176）。
- 表情库支持多选删除：面板里点「多选」勾中若干张，全选 / 反选后一次确认全部删掉，不用一张张点、一张张确认（#176）。
- 语音和表情分开发：语音条只念能念的字，表情 / emoji 不念出来，而是等语音发完再单独补一条文字气泡；没有表情就不补，语音里只剩表情时也照样能发。面板「语音」页可以关掉这个开关，关掉就还按以前那样把表情直接丢掉（`voice.emojiSeparate`，默认开，#179）。

## 1.2.0-beta.2

- 合并转发展开得更完整：嵌套转发最多展开 5 层，一共最多 200 条、每条 500 字；里面的图片也会给她看（最多 6 张）。
- 图片不再限制 MB 大小：收图、收藏表情、发图和空间配图都放开了，超过 8MB 的图先缩小再交给模型。
- 新增「订阅不稳定版本」：打开后会收到 beta 和 rc 的更新提示，关掉只收正式版。正在用测试版的默认算已打开。
- 修版本比较：`rc.1` 现在比所有 `beta.n` 新，转 rc 时测试用户能收到更新。
- 修记忆提炼卡在同一批、每分钟报错：模型把预算全花在思考上、一个字没写时，放宽到 16000 再试，失败后退避（10 分钟起，最多 2 小时），同一批连续 3 次提炼不出来就跳过，日志里能看到模型返回了什么。
- 新增一键备份：「系统 → 备份」把配置、记忆、人设、表情、自己写的模块、QQ 会话和数据打成一个文件。新电脑上拖入 zip，重启后自动换上、重新下载市场模块、放回会话，原文件留底。
- 主动搭话加白名单：除管理员外还能主动找名单里的人，每人单独算次数，面板和 QQ 的 `/speak` 命令都能管；每天次数默认 20，不封顶。
- 放宽大部分数值的上下限：次数、间隔、时长基本不再限制，概率、小时、端口这类保留天然范围；滑块旁可以直接填超范围的值。
- 修面板桌宠专注开关永远显示关闭（#152，RookieApe-tao）。
- 面板「桌宠」页加人物大小控件（需要桌宠模块 1.0.3，#152，RookieApe-tao）。
- 面板新增只读的「关于」页（#153，RookieApe-tao）。
- 「权限」页加了 B 站评论，可以关掉、仅管理员或所有人；B 站页的评论卡片挪到看画面前面，开关提示写清楚只管她自己发。
- 带文字说明的表情（`sub_type 7`）按表情处理，不再当普通图片。
- 能收 QQ 文件了：群文件上传她能看到，管理员让她看时可以用 `qq_read_file` 读文本文件（2MB 以内，重启后最近文件的记录清空）。
- 动图交给模型时可能只看到一帧，现在会告诉她这是动图。
- 修 emoji 被截成半个字符后，之后所有模型请求都 400、她不再回话（#151）。文字发给模型前统一清理，旧数据里的坏字符也不再生效；已经存进旧会话历史的不处理，要新开会话。
- B 站评论里的 @ 变成真的 @，对方能点开也能收到通知；可在面板填管理员的 B 站昵称，她写 @管理员 时 @ 这个号（#146）。
- 模块市场顶部显示安装进度：读取、下载、安装、启动每一步都看得到，恢复备份时后台自动安装也会显示；断网自动重试一次，失败时说清原因，并写进日志。

## 1.2.0-beta.1

- **修：发送失败却告诉她发出去了（#118 Bug A）**：`qq_send_message` 现在如实返回失败原因，一条都没发出去时也不写进聊天流水，她不会再跟管理员争「我说过了」。
- **修：插件重载后旧工具残留（#118 Bug B，感谢 @baihengaead 的 #123 #128）**：卸载时撤销会话挂载、停掉定时器和等待，模块生命周期收尾完整。
- **修：插件卸载后危险命令确认不能再放行（感谢 @baihengaead 的 #126）**。
- **修：OpenAI 生图报 Unknown parameter（#113）**：接口拒绝 `response_format` 或 `image_size` 时去掉再发。
- **修：偶发「模型没写出东西」（#117）**：模型一个字没写时放宽输出预算重试一次。
- **修：抖音反复启动浏览器（#114，抖音模块 2.0.1）**：启动失败清理自己的进程并退避，关闭开关后关掉浏览器，DSH 重启后接回原窗口。
- **修：定时逛小黑盒报 hasLogin 未定义（#105，小黑盒模块 1.1.0）**。
- **小黑盒模块（感谢 @Chsw-CC 的 #131）**：按接口限速、验证码和 429 冷却、谷时逛、私聊分享、扫码登录，扫码不行时可以开浏览器手动验证。
- **新工具 `qq_search_chatlog`（感谢 @Nightc-c 的 #124，#120 的一部分）**：按关键词跨天搜本地聊天流水。跨聊天搜索只给管理员私聊，其他场合只搜当前聊天。
- **常驻记忆 600 字上限（感谢 @Nightc-c 的 #125）**、**表情「不随机」标签（#127）**、**主动搭话不再允许编造由头（#129）**、**心情历史保留 200 条（#130）**。

- **修：Linux 上点「打开文件夹」把 DSH 整个带崩（#135）**：按系统选打开方式，失败只提示；SnowLuma 和桌宠启动失败同样不再带崩宿主。
- **修：桌宠气泡的话回不了（#133）**：主动搭话走桌宠时，这句话同步记进管理员私聊，在 QQ 接话她知道说过什么。
- **DSH 要授权时通知到 QQ 私聊（感谢 @Nightc-c 的 #136）**：只通知，批准还得回 DSH 点；「权限」页可以关。
- **桌宠行为回执记忆只留 3 天（#138）**、**素材包面板和 Electron 镜像可配（#137，感谢 @RookieApe-tao）**。

- **桌宠聊天联动（#144 和 mods #2，感谢 @RookieApe-tao）**：管理员聊天时她可能顺带做个小动作，默认关，只旁观不影响回复。
- **感谢 @Nightc-c 的一批可选项，都默认关或保持原行为**：心情基线可调（#139）、聊天流水保留天数（#140）、新会话先补看记录（#141）、整理时合并重复记忆（#142）、@ 别人时不算叫她（#143）。

- **跨群只读（#120，成员判定的想法来自 @devil233-ui）**：`qq_chat_history` 能看白名单里的其他群，群名或群号都认。管理员随时能看；别人要本身在那个群里，默认只在私聊可用，「聊天」页可以关，也可以放开到群里。
- **模块市场页**：按分类筛选，页面最下面有提交教程，可以折叠和一键复制。
- **逛贴吧搬到模块市场**：需要时在面板「模块市场」安装，使用说明在模块库。

- **修：后台回合卡死后要重启才能恢复**：超时后取消旧轮次并归档，再换新会话，连续失败会退避（来自 #131 的思路）。
- **修：聊得多的日子前面的内容提炼不到（#117）**：分批提炼，放不下的留到下次。升级后还留着的流水会再看一遍，已有去重兜底。
- **修：语音和文件超时后可能重复发**：结果不确定时不再回落，如实报告失败。
- **来源章标明说话人（#145）**：管理员 `owner`、别人 `guest`、后台任务 `none`，并标明私聊还是群聊，方便同会话的其他插件区分。

### 已知问题

- 跨群读到的内容会留在当前会话的上下文里，之后可能被提起；已标明它只是资料，但没法从会话里抹掉。

- **模块市场（1.2.0）**：面板新增「模块市场」页，可以搜索、查看能力，从 [dsh-aurabot-qq-mods](https://github.com/aureth-labs/dsh-aurabot-qq-mods) 下载、更新、卸载模块。安装前显示来源、版本和能力；下载后核对 sha256，用户自己写的同名文件夹不会被覆盖。
- **面板精简**：扩展页模块优先，写模块的工具默认收起；权限页只显示已安装模块的开关。
- **桌宠、抖音、小黑盒、群管搬到社区库（1.2.0）**：按群投票，核心保留 QQ 空间、B 站、翻唱和基础模块，这四个不再内置。老用户升级时，**正在用的会自动安装一次**，配置、登录状态和数据都留着；卸载后不会再自动装。接口路径和面板页不变，没安装时对应标签页不显示。

- **「其他 HTTP 接口」能填请求方式、请求头、请求体了（可接火山 / 阿里 / 讯飞这类云 TTS）**：原来「语音 → 其他 HTTP 接口」只有一栏地址模板，只会发 GET、带不了任何请求头，响应也一律当音频存，所以凡是要鉴权的云厂商都接不上。现在多了三项——**请求方式**（GET / POST）、**请求头**（一行一个 `Key: Value`，`#` 开头算注释）、**请求体**（选 POST 才出现）：请求体里的 `{text}` 自动做 JSON 转义（文字里带引号、换行也不会把 JSON 撑破，另给了不转义的 `{text_raw}` 给表单用）、`{reqid}` 每次换成新的 UUID、没填 `content-type` 时按 JSON 补上；对方返回 JSON 时自动从 `data` / `audio` 等字段取 base64 解成音频，云厂商的错误码和 message 会原样写进日志（不再是「存下来一个坏文件」）。老配置只填了地址模板的，行为完全不变，照旧走 GET。配置里 `method` 只认 GET / POST，请求头和请求体一律按字符串存，手改 config 写脏了也不会把请求发歪。新增 12 条测试。

- **偷表情新增三种模式 + `qq_collect_sticker` 工具**：面板「表情包 → 怎么偷」可选「全都偷」（默认，保持原行为）、「她挑」（先把表情记下来并给她一句轻提示，她喜欢才凭编号收）、「只听管理员的」（只有管理员私聊 / 这一轮只有管理员说话时才提示并允许她收；有别人在场就要管理员发话）。后两种模式下表情按会话暂存、30 分钟内有效、重启不丢；她可以用新工具 `qq_collect_sticker` 按编号收（也能收自己刚画的图），并顺手收藏到 QQ。新增 11 条回归测试。
- **修：插件卸载后危险命令确认仍可能放行**：危险命令确认在等管理员回复时，如果插件卸载 / 重载，旧回调仍能把等待中的命令放行，给模型返回「确认」；现在 `dangerGuard.dispose()` 会立即以拒绝结束所有等待中的确认，之后旧回调、管理员的迟到「确认」和新的危险调用都不会再执行。`host` 收尾会调用它。新增 2 条卸载回归测试。
- **修：插件卸载 / 重载时模块与定时任务没收尾**：模块在异步 import / setup 途中插件被卸载时，迟到的模块仍会启动并注册路由、定时器，甚至覆盖新实例的 `globalThis.aurabot`；异步 `dispose` / `onDispose` 的 rejection 会变成 unhandledRejection。现在卸载后不再启动模块，迟到资源和 exports 立即清理，异步清理失败只记日志，`dispose()` 保持同步且可重复，也不会误删后来注册的同名资源。新增 5 条模块生命周期回归（9 个子测试）。
- **修：插件卸载后仍在发送 / 输入 / 慢工具提示 / 后台等待**：插件卸载或重载时，消息合并计时器、私聊「正在输入」定时更新、慢工具「我这就去做」提示、后台轮次等待都没有被清理，仍可能继续向 QQ 发消息；已挂到会话里的工具、上下文和联动全局工具也没有撤销，重载后容易撞 `already registered`。现在 `hub.dispose()` 会停掉所有计时器与等待、结束后台回复、撤销仍存活会话里的工具与上下文，`bridge.dispose()` 撤掉联动工具；`host` 收尾改为调用完整 dispose。新增 11 条卸载回归测试。

- **桌宠行为系统（#115，感谢 @RookieApe-tao）**：给她加一层「小动作」——AI 定时从 9 个固定动作里挑一个交给客户端确定性执行（追鼠标、溜达、打盹、拖拽/收起桌面图标等；关窗口默认关且是物理闸），动作表硬编码、AI 只能挑不能发明；图标动作默认开、收起的图标会在面板一键归还/超期自动归还（默认 7 天）。**「行为大脑」默认关**（管理员在审查时要求先保守），面板「桌宠」页打开后才会自己动。新增 4 个测试文件。
- **桌宠默认素材包自动下载（#116，感谢 @RookieApe-tao）**：「大肥鱼」形象包（50MB+，106 个 .webm，CC BY-NC-SA 4.0）不进插件仓库，缺失时从素材仓库 `dsh-aurabot-qq-mods` 的 `pet-pack/` 自动下载落位（先校验后落位，失败只记日志、不污染已有素材，面板可换镜像/手动重下）。素材仓库已经建好并放好 default 包。
- **能看到引用的消息了（私聊 + 群聊）**：以前只记了「引用的是哪条」，从没取正文，所以别人引用一条消息时她只看到当前这句话、经常答非所问。现在收到带引用的消息会用 `get_msg` 取回被引用的内容——谁说的、正文（截 300 字）、几张图/表情/语音，私聊拼进正文、群聊接在那条消息后面；引用的是她自己以前的话会标成「你」。引用里的图片和表情包也会作为附件交给她看（最多 2 张，总数不超过 4）；`get_msg` 只回了空地址时（她发出的表情常见）会再用消息历史把图片地址补回来。取不到时她会明确知道「这条引用没读到」，可以如实说没看到，不会装看见。查询结果按消息 ID 缓存，不会重复请求网关；新增 6 条 e2e 回归。

- **管理员私聊里的「群聊摘要」（默认关）**：管理员在私聊里问起群里的事时，把最近 24 小时的群聊流水当成她自己的见闻补进这一轮上下文——只取白名单群（不选 = 全部白名单群）、每个群可调条数（最多 30 条），不常驻上下文、不写进记忆。只在「管理员私聊 + 这句话提到群相关」时触发；群聊和非管理员私聊不补。面板「聊天 → 管理员私聊：群聊摘要」可开关、调条数、限定群；默认关，开启前先把群加进白名单。新增 3 条测试。

- **修（桌宠）：Electron 无 npm 环境也能装（#106，感谢 @RookieApe-tao）**：DSH 自带运行时只带 pnpm、不带 `npm-cli.js`，面板「安装 Electron」原来会直接报错。现在没有 npm 时自动改走 **npmmirror 直下 Electron 官方 zip + Node 自带 zlib 纯 JS 解压**（零 npm/零 shell/零外部依赖，带 zip-slip 防护与符号链接跳过）；有 npm 的机器行为完全不变。另补了 USER-MANUAL「桌宠：把大肥鱼请到桌面上（小白跟做版）」章节。新增 6 条测试。
- **语音条可以用翻唱里的音色模型了**：面板「语音」页新增「语音条变声（用翻唱音色）」卡片——先 TTS 念，再用「翻唱」页导入的 RVC `.pth` 音色变声，让**说话和唱歌是同一个声音**；带 index 的音色会标出来，可选变调（男声模型转女声一般 +12）；翻唱环境没装好 / 没导入音色 / 变声失败都会自动回退 TTS 原声，不影响语音条发送。翻唱环境需要先在面板「翻唱」页一键安装。新增 5 条组合测试。
- **默认人格：去掉带框的写法（有人反馈她说话带框）**：默认人格 `personas/dafeiyu.md` 不再用中文角括号「」把词句框起来，改成顿号、逗号等普通标点（比如 嗯、哦、？、在，或者 emmm、哈哈哈、啊啊啊 这类直接写），示例句照常可读；没有额外加约束语句。注意：人格是首次启动时从插件拷贝到数据目录的，已有用户自己改过的人格不会被覆盖——这份默认改动只影响新安装或重置人格后的用户。
- **修（小黑盒，#99，感谢 @Chsw-CC 跟进）**：`_rnd` 签名盐值补上结尾的 `H`（原来所有写接口签名都算错）、每个请求自动带 `heybox_id`（缺了会被误判成未登录）、定时刷改用独立后台会话（带人格与记忆，结果不发 QQ）。
- **实验性：桌宠（#97，感谢 @RookieApe-tao 从 #65 拆分）**：内置 `pet` 模块——面板可生成 Electron 悬浮窗桌面宠物（置顶/透明/拖拽/甩抛物理/托盘/单实例，动画池轮播 + 右键点播），碎碎念只发桌面气泡、**永不发 QQ**（需桌宠在线才触发，不会白跑模型）；DSH 干活状态联动动画/完工气泡/系统通知；与主动搭话「载体互斥」（选桌宠时不双发、离线可回落 QQ）；面板新增「桌宠」页。**默认不生成/不启动客户端、不自动下载 Electron**：需在面板点「生成客户端」并按文档自装 Electron 后手动启动；MIT 归属见 `THIRD-PARTY-NOTICES.md`。新增 49 条测试。
- **实验性：目的引擎（独立内置模块，默认关）**（来自 #94，感谢 @RookieApe-tao 的拆分与移植）：把 surfcore 的 purpose-engine（MIT，署名见 `THIRD-PARTY-NOTICES.md`）移植成 `purpose` 模块——攒素材 → 记观察 → 立目标假设（带归属/置信度/风险）→ 挑候选 → 到点才主动私聊管理员；节奏保守（默认 2.5~5 小时一次、每天最多 4 次、23:30~08:30 不打扰），重启不补发，投递走原有私聊链路（受总开关/试运行/静默约束）。**默认关**；开启前建议先关掉「主动搭话」总开关，两套别同时开。面板「主动搭话」页新增目的引擎卡（状态/预览/立即触发/节奏与安静时段）。
- **实验性：刷小黑盒（新模块）**：用管理员的小黑盒账号逛游戏社区——读信息流、帖子正文与热评、热榜、搜帖；点赞、评论；发帖（文章模式，图片走小黑盒图床、行内插在文字中间）；删自己发的帖。面板新增「小黑盒」页（填 Cookie / 检查登录 / 逛法 / 额度 / 热榜预览 / 发帖自检提醒 / 逛过什么），权限页新增四项（浏览、点赞、评论、发帖），默认仅管理员。
  - 签名与请求在 `src/heybox/api.js`，业务在 `src/heybox/site.js`，模块壳在 `src/modules/heybox/index.js`。
  - 踩过并修掉的坑：`link_tag=28`（动态）塞 HTML 会把标签原样显示出来，发帖必须用 `11`（文章）；分区 id 乱填（比如网上抄的 58144 并不存在）会一直报「错误的帖子类型」，真实可用的是 7214 / 18745 / 806933。
  - 限速：帖详情 900ms 起，搜索单独 8 秒；搜索被验证码挡时返回降级提示而不是抛错，主流程不受影响。
  - **三种发帖风格**（`src/heybox/styles.js`）：`diary` 大肥鱼日记（第一人称随手记，跟空间日记一个味，120-300 字）、`news` 热搜文（报道新闻体，摆具体数字，200-800 字）、`mix` 肥鱼热搜（日记口吻写热搜，150-500 字，默认）。面板「小黑盒」页可以选默认，单次换风格时给 `heybox_post` 传 `style`；认不出来的风格会回落到默认，不会报错。

## 1.1.24

- **修：发语音时把 QQ 表情/emoji 念出来（用户反馈）**：回复里带 `[呲牙]` 这类小黄脸或 emoji 时，语音条会把「呲牙」甚至 emoji 名字直接读出来。现在语音合成前会把 QQ 小黄脸标签、表情包/戳一戳等格式标签、emoji 图形符号去掉，只念能说的字；如果整条语音只剩表情/符号，就改发文字（表情照常显示、不作伪）。新增 e2e 回归（修前失败、修后通过）。

## 1.1.23

- **修：带引用 / @ 的语音条在 QQ 里显示不出来（#103，感谢 @zhuyi314 的报告和定位）**：QQ 客户端不支持把「引用 / @」和「语音」放在同一条消息里——这样发出去电脑 QQ 是空白气泡、手机 QQ 提示「该消息类型暂不支持查看」，语音也听不到。现在语音条一律单独成条发送（引用和 @ 不再拼进语音消息；回复的内容本身就在语音里），语音正常可听；文字/图片消息的引用回复不受影响。新增 e2e 回归（修前失败、修后通过）。

## 1.1.22

- **修：「仅管理员」权限偶尔失效，重启 DSH 才恢复（#90，感谢 @38213063 的详细诊断）**：现象是管理员私聊里改 B 站头像/签名、存表情等「仅管理员」操作被拒，日志里伴随一堆 `tool "xxx" is already registered in this scope`（旧工具没卸干净、新工具挂不上，旧闭包里的会话/上下文过期）。
  - **兜底（语义安全）**：`turnSendersAllOwner` / `turnHasOwner` 在「管理员私聊」里即使这一轮的说话人记录丢了也返回 true（管理员私聊只可能是管理员说话；群聊/别人私聊不放宽）。
  - **重挂更稳**：工具挂载改为按会话记录、注册前先清掉我们记着的旧 disposer，agent 对象被 DSH 换掉也能清旧挂新；注册失败不再留下旧工具继续用。
  - **排队轮次不丢说话人**：上一轮还在跑时新消息排队给下一轮，上一轮 `turn/end` 不再把下一轮的说话人记录清掉（DSH 面板直接打字同样处理）。
  - 新增 e2e 回归：管理员私聊兜底、排队轮次权限不失效；并做了修前失败/修后通过的回归证明。

## 1.1.21

- **贴吧扩展：标题解析修复（#87，感谢 @GitNekopedia）**：帖子标题只读取文档主标题或帖子标题本身，排除 SVG 图标里的 `<title>`（修掉「标题后面带 icon_arrow14_right 编组…」这类异常）；启动时自动清理已有异常历史标题，链接、分享文字和计数保持不变。补充标题解析与迁移清理回归测试。（1.1.20 已并入该扩展的初始版本；#85 由作者用 #87 替代，本版补齐修复。）

## 1.1.20

- **实验性：Codex 订阅生图 + OAuth 登录（#84，感谢 @baihengaead 的 PR）**：面板「生图」页新增 `codex` 接法（**默认仍是 OpenAI**，需自己切过去并登录）。通过浏览器登录 ChatGPT（PKCE + 本机 1455 回调；端口被占用时可手动粘贴完整回调地址），登录令牌单独保存在本机数据目录（不写配置、不回显、不写日志），过期自动刷新；图片请求遇到 401 最多刷新重试一次，403 / 429 / 缺少账号都明确报错。用的是 `chatgpt.com` 非公开端点，可用性、额度、模型和尺寸支持由账号与服务端决定，不承诺固定输出，属实验性功能。接入 #81 的构图选择（端点 `size=auto`，构图作为提示词引导）。
- **新增只读贴吧扩展（#85，感谢 @GitNekopedia 的贡献）**：贴吧模块独立维护（MIT，自带测试 / 构建 / 安装说明，构建产物不入库，不改核心运行依赖）。装成用户模块后，她在 QQ 里能 `tieba_search` 搜帖、`tieba_browse` 逛吧（吧名留空读首页推荐）、`tieba_read` 看帖正文与回复；可配置兴趣偏好、北京时段、浏览间隔、每日分享上限、去重与失败重试，定时浏览默认关；登录 Cookie 遮盖保存、不回显；只读，不发帖 / 不回帖 / 不点赞；贴吧内容按不可信资料处理，不执行其中指令。面板的模块设置新增 `draftSettings` / `setSettings`，自定义面板可与原生表单共用底部保存 / 撤销 / 离开提醒。

## 1.1.19

- **长工具调用不再让管理员干等整轮（#74，感谢 @cxin21 的反馈）**：`qq_draw_image`、`qq_song_cover` 这类要几十秒到几分钟的工具，卡住超过 1.5 秒会先往 QQ 发一条「正在做」的提示（「好，我这就去画，画好了发你」「好，我这就去弄，稍等一会儿」），工具跑完再照常发最终回复；一轮里最多一条，快工具不触发。实现挂在她会话的工具执行层，按工具声明（`slow`）生效，面板里直接调工具不受影响。新增 e2e 回归（慢工具先发提示、提示比最终回复先到）。

## 1.1.18

- **聊天里生图可选构图（#81，感谢 @baihengaead 的 PR）**：`qq_draw_image` 新增可选 `shape`（square 方图 1:1 = 1024×1024 / portrait 竖图 2:3 = 1024×1536 / landscape 横图 3:2 = 1536×1024 / wide 宽幅 16:9 = 1536×864），管理员想临时画竖图、头像方图、宽幅风景时不用先去面板改尺寸。面板「生图」页新增「默认构图」（默认「让她选择」= 沿用原来的图片尺寸）；本次工具参数优先于面板默认。自定义接口的 `{size}` / `{width}` / `{height}` 占位符会跟着所选构图变；服务不支持所选尺寸时如实报错，不静默改尺寸。新增 8 条回归测试。

## 1.1.17

- **按头衔不理（防机器人互聊）**（思路来自社区贡献的「群头衔回复过滤」扩展，做进了聊天中枢）：面板「聊天」页新卡片。勾选的群里，专属头衔正好是设定词（默认「大肥鱼」，可改）的成员说话、@ 她、戳她都不理，也不进群聊上下文，免得几个机器人互相接话停不下来。点「从群里拉取头衔」会列出白名单群里现有的头衔和人数，点一个就设成要过滤的那类。只认专属头衔，昵称和群名片不算；私聊不受影响。查不到头衔时那条先不回，过几秒再查。
- **人格分节按颜色区分**：每节一个颜色（左侧色条、标题前的色点、淡淡的同色底，聚焦时边框也是这个色），一眼分得清哪段是哪节；颜色跟着节走，挪位置不变。

## 1.1.16

- **优化：上下文涨得太快（#79，感谢 @HuaGyuu 的反馈）**：DSH 每轮会把「运行时上下文」整份快照追加进历史；我们的 `aurabot-context` 里混着随每条消息变化的「相关记忆」，内容一变就要多存一份约 1300 字的快照（≈1000 token/轮）。现在拆开：稳定的「印象 / 相处经验 / 说话方式 / 最近做的事」留在运行时上下文（内容不变时 DSH 会沿用上一轮请求头，不再每轮追加）；随消息变化的「相关记忆」改由记忆模块放进当轮用户消息（最多 4 条、≤300 字），短句（「嗯嗯」）连上一句检索的兜底也保留。
- **修：群里 `<at:QQ号>` 和表情包写在同一句时，at 会被降级成文字（#77，感谢 @cxin21 的报告）**：`<at:数字QQ号>` 原来要能对上刚拉的群成员列表才变成真 @；群成员列表拉取失败/不全时（SnowLuma 限流、刚进群等）就被降级成普通文字「@QQ号」，表情包再单独发，看起来就像 at 没了。现在数字 QQ 直接信任、始终发成 QQ 的 at 消息段（名字 @ 仍然要唯一对上，避免乱 @）。新增 e2e 回归：at + 表情包同时出现时，at 是真 @、表情包单独一条。
- **修：模块热重载后，已有会话还在用旧实例的工具（#73，感谢 @CYyare 的报告和定位）**：模块保存后虽然重新加载了，但会话挂的工具是按「工具名」缓存的，名字没变就整轮跳过重挂 —— 于是聊天里调用的还是旧实例的闭包（旧状态、旧实现），面板里看到的却是新实例。现在模块每次（重）启动会递增一个代际号，`hub.mount()` 的缓存键带上它：热重载后下一轮会话会重挂工具，行为立即更新。新增 e2e 回归（热重载前 v1 → 热重载后 v2，修前会失败、修后通过）。
- **修：重启 DSH 后「存一下刚才的表情/图片」失效（#76，感谢 @baihengaead 的 PR）**：最近图片/表情原来只存在内存里，重启就丢；而且只在收到新图时清理过期记录，之后没有新图仍可能取到超过 30 分钟的旧图。现在最近媒体（每聊天最多 6 张、30 分钟有效期、沿用原始时间）落盘到 `recent-media.json`，重启恢复；QQ 头像的「刚才那张图」入口也用同一份缓存和有效期。损坏/写入失败按空缓存/保留内存处理，卸载后迟到事件不会再写盘。新增 15 条回归测试。

## 1.1.15

- **修：空间日记「空间列表未完整读取」永远触发（#70，感谢 @38213063 的报告和定位）**：空间列表对账分页原来请求 `num=100`、按 100 步进 `pos`，但 SnowLuma 单页上限约 30（实测 num=10/20/30/50/100/200 分别返回 10/20/30/10/10/0 条），所以第一页之后就错位、读不全，永远提示「空间列表未完整读取，未将缺失记录判定为已删除」，空间里删掉的日记也一直不会同步成「已删除」。现在改成 30 条一页、按**实际返回条数**推进 `pos`，以「读完总数 / 没有新 id / 空页」作为停止条件，不假设网关一定按请求页大小给；读不全时仍然只提示、绝不误判删除。新增 4 个分页回归测试。
- **面板导航分组**（思路来自社区贡献的「导航布局」扩展，这里改成面板自己实现）：顶部一排是五个分组（概览 / 人设 / 表达 / 平台 / 系统），下面一排是这组里的页面，不用再在一长串标签里横着找。每组记住上次看的那页；有没保存改动的分组会亮小圆点；右上角「查找」或按 Alt+K 能按名字搜功能（「白名单」「小黄脸」这种别名也认）。自己写的模块按名字归到「平台」或「系统」。
- **人格页按节编辑**：人设按【标题】拆成一节一个框，能改标题、上下移、删除，底下点一下就能加常用的节（你的样子、性格、打字习惯……）；也能切回「整段」编辑。存的还是原来那一整段，旧人格不用改。复制粘贴带进来的零宽字符不影响分节。
- **人格 AI 润色**：每节右上角「AI 润色」，用当前的默认模型把这一节改得更具体、更像真人（空的节是「AI 写一版」）。润色完原版和润色版只显示一个，按钮来回切着看，选定一版另一版就丢掉；有没选定的节时不能保存。

## 1.1.14

- **修：用刚收到的图片换 B 站头像失败（#69，感谢 @baihengaead 的 PR）**：QQ 头像模块在 1.1.11 之后只校验图片网址，但 B 站头像工具还按旧接口传「最近一张图的网址」，导致 `bili_set_avatar({ image: "last" })`（以及「刚才那张图 / 上一张 / 最近的图片」）在参数校验阶段就被拒。现在 B 站模块自己把 `last` 类引用解析成当前聊天缓存的图片网址，再做网址校验；没有可用图片、画作编号、本地路径、开关/权限变化仍然会明确拒绝。
- 顺带补了 B 站头像的回归测试（不依赖真实账号）。

## 1.1.13

- **危险命令确认（可选，默认关；#66 讨论后加的安全保护）**：面板「聊天」页新增开关。打开后，她在管理员私聊里要执行删除根目录 / 格式化 / 关机 / 下载后直接执行这类终端命令之前，会先发 QQ 私聊问管理员；回复「确认」才执行，回复「取消」或 60 秒没回就拦下，并把实际要执行的命令原文如实交给模型（她会告诉你被拦下了、为什么）。
  - 实现放在 DSH 的 `tools/pre-execute` 层：真到命令要执行前才判断，不是靠提示词，拦下就是真的不执行。
  - 只拦真正致命的模式（宁少勿多）：普通 `rm -rf 工作目录`、`git` 操作、构建命令都不受影响。
  - 群聊 / 其他人的会话本来就没有本地终端工具，碰不到这个开关；确认回复只认管理员私聊。

## 1.1.12

- **空间日记配图：日记不再只有文字（#63，感谢 @yunxirumo 的建议）**：面板「空间日记」页新增「日记配图」开关（默认开）。开着时，每篇日记会从「今天她画的图」里挑最新一张配上去；今天没画图就用「今天收进表情库的表情包」；都没有就只发文字。配图是本地文件，不经过外部链接，也不会把大照片带上空间（表情库只有表情图）。
- 配图只影响自动/手动写的空间日记；「空间互动」、评论回复等不受影响；配图失败或文件读不到时安静地只发文字，不阻塞日记发布。

## 1.1.11

- **画作编号：用自己画的图换头像 / 存表情（#61，感谢 @baihengaead 的 PR）**：
  - 画完图她会拿到「画作编号」（#1 = 这个聊天里最新那张）。说「用画作 #1 换头像」「把画作 #1 存成表情」就能用上自己画的图；编号只在本聊天有效、重启后按文件重新算，文件路径不交给她，也不用她自己去翻文件。
  - 换头像统一了取图流程：管理员刚发的图直接取图片字节（不再依赖 QQ 图片链接能不能被网关拉到）、画作按编号取本地文件；图超过 1MB 先缩到 640 以内，再依次试 `base64://` / 临时文件，失败如实报错并清理临时文件。
  - 顺手修了顺序问题：`last`（刚才那张图）一定指别人刚发的那张，不会被画作别名抢走。
- **「让她画完自己看一眼」开关（同 #61）**：面板「生图」页新增开关，默认开。关掉后画完只回一句「画好了」，不传图、不给路径，但画作编号照给（还能换头像 / 存表情）；模型不支持看图或附件登记失败时仍如实说没看到。

## 1.1.10

- **重新开始所有会话后，在面板里直接让她改资料会说没权限（#58，感谢 @XiongYachao 的报告）**：从 QQ 转进来的消息会记下这一轮是谁说的，但管理员在 DSH 侧栏「Aurabot · QQ」里点开会话直接打字时没有这个记录，重开会话后让她改 B 站头像、昵称这类「仅管理员」的操作会被当成「没权限」。现在面板里直接打的字按管理员算（只有管理员能操作 DSH）；从 QQ 转进来、别人说话的情况不受影响。
- **生图后把本地文件路径返回给模型（#59，感谢 @cxin21 的建议）**：画完图会在工具结果里带上本地保存路径 `path`（以及 prompt、字节数和耗时）。能看图的模型会同时看到「已保存到本机：<路径>」，可以直接用 `qq_add_sticker` 收录成表情包、或按路径归档素材，不用每次都手动回发。看不了图的模型仍然不给路径（避免她拿路径去读图、绕开「不给看」的判断）。

## 1.1.9

- **B 站视频「看画面」+ 截图库 + 发截图（#55，感谢 @baihengaead 的 PR）**：
  - 打开「B站」页的「让她看画面」后，她刷视频时会用 ffmpeg 抽几帧（2~12 帧，默认 6）交给视觉模型，看到的内容和标题 / 字幕 / 热评一起成为「她看过的」。抽到的画面存进本机截图库，按内容去重，默认最多 300 张（20~2000 可调），面板里能预览、单张删除。
  - 新工具 `qq_send_shot` / `qq_list_shots`：让她把看过的视频画面发到当前 QQ 聊天，或者先看看手上有哪些截图；刷完 B 站按概率顺手发一张给管理员（默认 35%，0 = 从不），配一句她自己看的时候的感受。
  - 默认关闭；没 ffmpeg、模型明确不支持图片、取流或抽帧失败时自动退回只看文字，不影响原来的流程。截图接口只按图库索引里的文件名访问，不接受任意路径。
  - **维护者在真实 B 站账号上实测发现**：现在不少账号 / 视频的取流接口只返回渐进式 MP4（`durl`）不再给 DASH，原实现只认 DASH，会静默跳过看画面。1.1.9 加了 durl 回退（多段按长度定位、段内相对时间抽帧），并一次请求全格式（`fnval=4048` / `fourk=1`）；实测真实视频能抽到画面、截图入库、并真的发到 QQ 私聊。
  - 顺手修了 `findFfmpeg` 测试假设 Windows 路径分隔符、在 Linux 上误报的问题。
- 感谢 @baihengaead 连续贡献 #54、#55 两个 PR。

## 1.1.8

- **查看自己的 QQ 资料、把当前头像发给管理员（#54，感谢 @baihengaead 的 PR）**：
  - 新工具 `qq_get_profile`：管理员在私聊里问她「你现在叫什么」「签名是什么」「喜欢现在的头像吗」时，她会查当前昵称、个性签名和头像地址。讨论头像画面时传 `view_avatar=true`，会把当前头像下载下来、登记成图片附件交给当前聊天模型看，并附一段辅助描述；模型不支持看图或视觉服务失败时会如实说明，不编造画面。头像只认机器人自己的，不接受外部地址或 QQ 号；下载限 2MB / 8 秒，不落盘。
  - 新工具 `qq_send_avatar`：管理员说「把现在头像发出来」，她会直接把当前头像图片发到这次管理员私聊。不需要先识图，纯文本模型也能用；试运行不真实发送；只有网关确认了消息编号才报告发送成功，失败会如实说明。
  - 两个工具都只在管理员私聊里挂；查询 / 发送和「改资料」权限分开判断，把修昵称、签名、头像的权限关掉，也不影响管理员查看资料。关闭内置「改资料」模块后，这两项工具一起撤销。
  - 顺手修了真机发现的小问题：个性签名如果网关返回的是纯空格，现在当作「未设置」，不再显示一行空白。
- 生图结果里的图片附件逻辑挪到 `src/core/img.js` 共用（对扩展模块的导出接口不变）。

## 1.1.7

- **能发文件了（#52，感谢 @cxin21 的详细分析和临时模块方案）**：管理员在面板「聊天」页打开「发文件」后，可以在私聊里让她把本机文件（文档、压缩包、音频、视频、安装包……）当文件发到 QQ，新工具 `qq_send_file`；扩展模块可以用 `api.sendFile(chatId, 文件路径或网址, 文件名?)`。她只能发 QQ 工作区（她平时写文件的地方）和你在面板里额外加的目录里的文件；单个文件默认上限 50 MB；只有管理员私聊里能触发（也可以让她发给白名单里的人或群）；每次发送都会在日志里记下文件名和大小。「聊天」页有开关，不想要可以关掉。
- 网关在别的机器 / 容器里看不到本机路径时，小文件（≤30MB 且不超过上限）会自动改用 base64 再试一次；大文件仍要求网关和插件在同一台机器上。
- **`api.sendVoiceFile` 暴露给扩展模块**：把本机的音频文件当语音条发出去（以前只有翻唱模块内部能用）。
- 模拟测试里发文件只截获结果显示，不会真的上传。

## 1.1.6

- **她的画作图库**（感谢 @baihengaead 的 #47）：生图自动存一份到本机，面板「生图」页底部能看最近画过的图、单张删除、打开文件夹。默认存着不自动清理，注意磁盘占用。
- **音调滑条**（感谢 @baihengaead 的 #48）：语音页能调 edge-tts 的音调（±80Hz），并修好语速/音调必须带正负号的问题（`+0%` / `+0Hz`），避免把 `0%` 传给 edge-tts 导致静默退回。
- **自定义生图接口**（感谢 @baihengaead 的 #49）：除了 OpenAI 兼容接口，还能自己填 GET/POST 地址、参数名和从返回 JSON 取图的路径，接 pollinations 这类非标准服务。

## 1.1.5

- **抖音：能主动给指定的人发私信（#43）**：给她对方的主页链接、`v.douyin.com` 短链或抖音号，她会认出这个人；列表里还没有会话时，从对方主页点「私信」新建会话再发送。新工具 `douyin_send_dm` 默认只给管理员私聊用（权限页可调），试运行只记日志，发送结果和失败原因都会如实回报。
- **账号验证时说清楚、给截图**：抖音要求验证时（网页上不一定显示验证码），把当前页面截图发到管理员 QQ，并提示去手机检查账号安全 / 实名状态；不再让人对着空白页猜。
- 老配置里旧含义的 `douyinDm` 权限会被重置为默认「仅管理员」，避免升级后意外放开。
- 维护者在真实抖音上验证：短链 → 主页 → 新建会话 → 发出两条测试私信（其中一条走插件工具），对方账号确认收到。

## 1.1.4

- **生图结果下载超时（#37 跟进）**：有的生图服务不返回 base64，只给 CDN 链接，下载实测要 20 多秒；原来固定 20 秒会误判成生成失败。现在给到 120 秒。
- **没装 ffmpeg 也能把大图交给模型**：缩图先用 ffmpeg，没有时回退到 DSH 自带的 sharp；两者都不可用、或缩完仍过大，就只给文字并如实说明。
- 维护者在本机用配置好的在线生图服务实测：生成 → 下载 → sharp 缩图（约 0.9MB）→ 登记附件 → 真实发到 QQ 成功。完整“她看见自己画的图”对话验证因上游模型当时维护中，待上游恢复后补测。

## 1.1.3

- **生图后能看见自己画的图（#37）**：感谢 @baihengaead 的 #44 和实际测试。支持视觉的聊天模型会收到登记过的图片附件；大图需要 ffmpeg 缩图，缩图或附件不可用时会如实说明。不同聊天的模型分别判断视觉能力，缩图进程提前退出也不会让宿主崩溃。
- **抖音最近看过的视频（#43）**：可以查询最近记录里的视频链接，管理员要求时按设置分享到 QQ 或抖音；额度用完和网关失败会说明原因。没有保存视频 id 的旧记录无法补出链接。主动新建陌生人私信会话还没有实现。
- 抖音评论被账号验证拦截时，提示在手机检查账号安全或实名状态；页面不一定出现验证码。私信发送回执不明时，仅在文字仍完整留在输入框且没有看到已发消息的情况下尝试点击发送。
- 聊天模型请求失败时在日志中保留错误原因，便于区分网关问题和上游模型超时。
- 生图下载超时放宽到 120 秒；没有 ffmpeg 时用 DSH 自带的 sharp 缩图。

## 1.1.2

- 生图结果的模型感知（#37）撤回 1.1.1 的实现，等待 @baihengaead 的 PR；该 PR 已在 1.1.3 合并。其他修复保留。

## 1.1.1

- **Docker 向导卡住（#34）**：已经连接并核对了机器人号时，可以直接用现有连接完成向导；保存失败会留在原步骤并显示错误。原来的设置和试运行状态不变。
- **生图结果（#37）**：本版曾加入图片附件处理，1.1.2 已撤回，等待社区贡献者的 PR。感谢 @cxin21 的详细分析和 @baihengaead 的补充。
- **群聊自动引用和 @（#38）**：一个人 @ 她或引用她的消息时，第一条回复引用对方的消息并真正 @ 对方；多人同时叫她时不猜。模型明确选择另一条引用时尊重它。
- **抖音私信稳定性**：管理员要视频时，挑选模型超时也会从看过的视频里选一个；发送回执不明确时先查聊天记录、不再重复点发送，状态仍不确定就暂停重试。编辑器核对允许表情显示方式不同，仍会拦截缺字的消息。这些调整已通过模拟测试，真实抖音私信的完整链路还需实测。

## 1.1.0

### 刷抖音重写（#4）

1.0.5 里的抖音模块一天里修了十几次还是不稳，这版推倒重写：

- **只用一个专用浏览器**：去掉了 douyin-im（它其实没写进依赖，私信 / 分享那条路在别人电脑上一直装不上），扫一次码就行。面板里显示登录弹窗截图，扫完要短信验证的话可以把浏览器窗口挪到屏幕上处理。
- **她看到的东西多了**：数据都走抖音网页自己的接口，标题、分类、抖音给的内容摘要和分段、热评都有，不再只是一句文案。
- **点赞 / 评论落在对的视频上**：以前先把一轮视频都看完再统一点赞，会赞到别的视频上。现在在弹层播放器里按视频 id 找按钮，点完等抖音的回应才算成功；电脑锁屏、窗口看不见时也点得到。
- **评论里能真·@管理员**：在「管理员抖音号」里核对你的号后，她刷到特别想让你看的，会用抖音自己的 @ 选人在评论里 @你（按账号 id 认人，你会收到抖音通知）；认不出就不发，不会发假 @。有单独的每日上限。
- **分享给你可以选地方**：抖音私信（在抖音里把视频卡片分享给你，按账号 id 认人；要先核对你的抖音号）、QQ 私聊（她的话 + 链接，和 B 站一样），或两边都发。默认抖音私信；没核对或者抖音那边发不出去时改发 QQ。同一个视频不会分享两次。
- **打开面板不会再弹出浏览器**；「要验证」每次现查，不会误报一次就一直挂着。遇到验证码 / 操作频繁当天停手，并在 QQ 上说一声。
- 在 QQ 里可以让她「去刷会儿抖音」（`douyin_browse`），发链接让她看（`douyin_watch`），让她点赞 / 评论某个视频。
- 1.0.5 里的私信、关注、回评论、改抖音资料这次先拿掉了，等核心稳定再一项项加回来；旧设置自动迁移。
- 在抖音私信里能和她聊了：你在抖音上私信她，她会用自己的口气回（只认核对过的你，别人的私信不理；每隔几分钟看一次，面板「抖音」页能开关、能调间隔）。（在私信里让她去找视频这一步还不稳，见下面「已知问题」。）
- 让她找视频时说到做到：你在 QQ 里让她去刷，这一轮一定会挑一个分享给你；刷完系统把结果告诉她，她照实跟你说分享了哪个，不会先说「已经发了」。
- 评论被抖音拦下时能认出来：抖音要求账号先做身份验证时，评论会被静默拦下（以前误当成发出去了）。现在会认出来、当天停手并在 QQ 上告诉你；去抖音完成验证后就恢复。

### Linux / Docker、已有的 QQ 机器人（#28）

- **能接你已有的 OneBot v11 机器人**：设置向导和「连接」页可以选「接我已有的 OneBot 机器人」（NapCat、LLOneBot、Lagrange、Docker 里的 SnowLuma……），填正向 WebSocket 地址就行。插件只连接，不启动、不注入任何东西，连上后照样先核对是不是机器人号。
- **语音组件在 Linux / macOS 上也能装**：虚拟环境的目录按系统区分；没有 Python 时给出该装什么的提示。
- README 补了 Linux / Docker 的安装和注意事项（抖音要有头浏览器 + Xvfb，翻唱暂时只支持 Windows）。

### 表情包（#31）

- 面板里把表情包关掉后，她就真的不发了（以前她回复里写的表情照样会发）。
- 表情库里每张表情的名字和标签都能直接改，鼠标移上去点一下就能编辑，改完点别处自动保存。
- 商城表情（QQ 表情商店里的）按商城表情原样发回去，动画由 QQ 自己播放。普通动图我们查过：收进来、存下来、发出去都是原文件，没有变成静态的。

### QQ 小黄脸

- 她能在 QQ 消息里夹 QQ 自带的系统表情了（/捂脸 /斜眼笑 /吃瓜 这种），和文字在同一条消息里；别人发来的小黄脸她也能看懂是哪个。「表情包」页能关。

### 群里真 @

- 她在群里写 <at:QQ号> 或「@群名片」，发出去就是 QQ 的真 @，对方会收到提醒（以前只是打了个 @ 字）。名字对不上或有重名就不乱 @；管理员让她去群里 @ 人却对不上名字时，她会知道没 @ 到，找管理员要群名片或 QQ 号。
- 管理员在私聊里让她去群里说的话，下次那个群再交给她时会告诉她「你之前在这里说过什么」，群里有人接话她能接上。

### 工作区位置（#32）

- 「连接」页能改 QQ 会话放在哪个文件夹（DSH 里的「Aurabot · QQ」工作区）。改了以后新开的会话放到新位置；已有的会话想一起挪过去，在「概览」点「重新开始所有 QQ 会话」。

### 已知问题

- **在抖音私信里让她「去刷会儿给我找个视频」还不稳**：她会答应，但去刷的那一轮可能因为挑视频的模型回得太慢而超时，结果没分享成（会在私信里跟你说没刷成）；偶尔一条私信会因为输入框核对没通过而没发出去。下个版本修。在 QQ 里叫她去刷不受影响。

### 其他

- **重启 DSH 时不再丢消息**（感谢 @baihengaead 的 #35）：QQ 网关暂时连不上时按 1 / 3 / 5 秒自动重试（接口报错和超时不重试，免得发两遍）；启动前先看上一个 SnowLuma 还在不在，在就直接复用，端口没释放就等它释放，不会再出现「控制台起来了但发不出消息」。
- **刚连上 QQ 时的消息不再丢**（感谢 @baihengaead 的 #36）：连上后核对机器人号那一小会儿收到的消息先攒着，核对通过后按顺序补处理。
- **模型不支持思考强度 / 看图时不再整轮报错**（#29，感谢 @baihengaead 的 #30）：先问 DSH 这个模型支持哪几档思考强度，不支持就不传；模型看不了图时把图片换成一句文字提示。「模型」页新增「视觉能力」开关。
- **空间日记的记录和空间同步**（感谢 @GitNekopedia 的 #26）：在手机上删掉的说说，面板里会显示「已从空间删除」；读不全空间列表时一条记录都不改。
- **说说可见范围和 QQ 空间对齐**（感谢 @GitNekopedia 的 #27）：所有人 / 好友 / 部分好友可见 / 部分好友不可见 / 仅自己，部分好友可以直接从好友列表勾选。聊天里让她发说说只能收窄成「仅自己」，不能比面板设的范围更公开。
- **按聊天选模型**：管理员可在面板「模型」页（或 `config.json` 的 `chatModels`）让不同聊天用不同模型。顺序：单个私聊（QQ 号）> 单个群（群号）> 所有私聊 / 所有群默认 > 全局模型；没设或模型不存在就退回下一级。只有管理员能改。

## 1.0.4

修 #3 和 #1 里报的问题：

- **SnowLuma 控制台密码看得到、改得了**：「连接」页能「显示密码」「复制密码」，打开 SnowLuma 自己的控制台时用。在面板里填自己的密码，保存后会真的改到 SnowLuma 上（以前只改了插件这边，SnowLuma 还是旧密码，两边对不上就打不开）。密码不合格会直接说哪条不满足（至少 10 位、要有大小写字母和符号、不能有空格）。
- **关掉模块后面板不会再白屏**：「空间日记」「空间互动」「心情」「记忆」这几个共用一页的，关掉其中一个时那部分显示「模块关着」，不再整页崩掉。哪一页万一出错，也只坏这一页：显示报错和「回到概览」，重启后也不会一直停在白屏上。
- **表情包导入修好了**：面板「上传」以前点了没反应（DSH 不支持弹框问名字），现在名字在页面上填、可以一次选多张，失败会说原因。
- **能用 QQ「我喜欢的」里已有的表情**：表情包页新增「从 QQ 收藏导入」，机器人号收藏里的表情一键导进表情库（已有的跳过），之后她就能发。也可以在 QQ 里让她「导入收藏的表情」。
- **让她存表情**：管理员发一张表情说「存一下这个」，她会把刚发的那张收进表情库（以前她只会说没权限）。只听管理员的。
- **「重新连接」有反应了**：点了会等几秒看结果，连上就说连上了；连不上会直接说卡在哪一步（SnowLuma 没运行、机器人号还没接入、连上的不是机器人号……），「连接」页和概览页也会一直显示这句。
- SnowLuma 解压在带安全标签的目录（比如下载目录）时会以「低完整性」运行、看不到 QQ 进程，现在会提示换个目录（#2 里的建议）。

## 1.0.3

- 修复：重登 QQ 后 SnowLuma 把号报成 `uin: "0"` 时，1.0.2 会把它当成「别人的号」不碰，接入照样失败（#2）。现在 `0` 也当「认不出」，走注入后核对。

## 1.0.2

修复：有的电脑上 SnowLuma 认不出 QQ 登录的是哪个号，「接入机器人号」一直报「没找到登录机器人号的 QQ 进程」。

- **认不出号也能接入**：SnowLuma 没报账号时，如果只有一个认不出号的 QQ 进程，就先给它注入，连上后马上用 `get_login_info` 核对是不是机器人号。
- **核对不过绝不用**：连上的不是机器人号，就立刻断开、尝试撤销注入，以后自动接入也不再碰这个进程；改了设置或手动点「接入机器人号」才会重试。
- **核对前不处理消息**：每次连上 QQ 都先确认登录的是机器人号，确认前收到的消息一律不理，避免用错号说话。

## 1.0.1

更开放：连她怎么想、怎么说都能改了，写模块也更顺手。

- **聊天主流程开放**：以前只能接管消息、改写回复，现在这几处也能改——
  - 群里**回不回、怎么回**（整套换掉插话策略都行）
  - **交给她的内容**（加背景信息、改格式、去掉图片）
  - 她的回复**拆好之后**的每一条（改顺序、全变语音、去掉或加表情、加图片）
  - **最终发给 QQ 的内容**（所有发送都经过这里：加签名、过滤词、抄送）
  - **每个聊天用哪个模型**（比如群里用便宜的、私聊用好的）
  - **人格和规则全文**，以及**戳一戳**
- **模块可以拆成多个文件**：模块文件夹里任何文件改了都会自动重新加载；模块里可以 `npm install` 第三方包直接用。
- **编辑器自动补全**：数据目录 `modules/` 里多了 `aurabot.d.ts`，模块开头加一行注释，VS Code 就有 `api.*` 的补全和参数说明。
- **模拟测试**：「扩展」页新增「模拟测试」，可以假装管理员或别人、私聊或群聊发一句话，看哪个模块接管、命令回什么；也可以写一句「她的回复」，看经过各模块改写后最终发出去什么；还能直接调用任意工具。这里发出去的消息只截下来显示，不会真发到 QQ。
- **模块的设置能放进内置页**：模块定义里写 `tab: 'song'`，它的设置和面板就出现在「翻唱」页最下面，不再单独占一页。
- 新接口：`api.reply(msg, 文字)` 在群里以引用回复发出；`api.isOwner(QQ号)` 判断是不是管理员。
- 接口说明补全：照着它从零写一个查天气模块，卡住的地方都补上了（群消息什么时候到模块、命令怎么解析、设置存什么类型、`msg.text` 里有什么、怎么联网……），类型文件和说明对齐。
- 修复：模块文件夹被删掉后，面板会一直显示它，直到它真正停下。

## 1.0.0

全面开放：大肥鱼的每项本事都变成了模块，你可以关掉、替换，也可以自己写新的。

- **模块化**：表情包、语音、心情、记忆、空间日记、空间互动、主动搭话、B 站、翻唱、生图、群管、基础 QQ 工具，一共 12 个内置模块，在面板新的「扩展」页里每个都能单独开关。关掉的模块，她就不会这项本事，不会答应做不到的事，相关的标签页也会藏起来。
- **随便改**：
  - **复制一份来改**：内置模块那一行点一下，源码就复制到数据目录的 `modules/` 里。改完保存，几秒内就换成你的版本。
  - **自己写新模块**：点「新建」得到一个能直接跑的例子（关键词自动回复 + 命令 + 工具）。不会写就点「复制给 DSH 的话」，让 DSH 帮你写。
  - 模块能做的事：给她加工具、在她回话前接管消息、改写她要发的话、加 QQ 命令、加定时任务、补充她的规则、听所有 QQ 事件（加群、撤回、好友申请……）、加网页接口。设置可以自动生成表单，也可以自己画面板。
  - 接口全部开放：插件核心、所有内部源码、DSH 的服务都能用。完整说明在 `modules/API.md`，DSH 读它就会写。
- **升级不怕坏**：
  - `modules/` 里的东西插件升级不碰。
  - 扩展接口有版本号，同一版里只加不改；版本对不上的模块会拒绝加载，并告诉你原因。
  - 你替换过的内置模块，内置版本更新后面板会提醒你。
  - 你的版本写坏了，会先自动用回内置的，不会让她突然少一项本事。
  - **安全模式**一键只跑内置模块，方便判断「是不是我的模块的问题」。
- **翻唱读不了模型文件时不再甩报错**（Errno 13 / Permission denied）：开始分离前先试读模型，被杀毒软件临时锁住会等几秒自动重试；还不行就告诉点歌的人是哪个文件、该怎么办（加信任区，或删掉重新下载）。
- 面板顶部的标签栏太长时有滚动条，鼠标滚轮可以直接横着滚，选中的标签会自动滚进视野。

## 0.7.2

本地接口：给有本地模型、本地服务的玩家留的口子。

- **新增「本地接口」页**：语音合成、生图、翻唱换声、语音识别四项，都可以换成你电脑上自己的模型或服务（GPT-SoVITS、SD WebUI / ComfyUI、自己训练的 so-vits-svc / RVC、FunASR / faster-whisper……）。
  - 点「生成模板」，插件在数据目录的 local 文件夹里放一个带示例的脚本和一份接口说明；照注释改，或者点「复制给 DSH 的话」粘给 DSH，让它读说明、帮你改好。
  - 脚本改完保存就生效，不用重启；插件升级不会覆盖。每项单独开关，语音和识别出错时自动退回内置方式。
  - 语音合成和生图可以在面板里点「试一下」，生图会直接显示画出来的图。
- **翻唱适配自己训练的音色**：内置的 RVC 不兼容你的模型（比如 so-vits-svc 训练的）时，用「翻唱换声」接口接你自己的推理；下载歌曲、分离人声、混音、发语音条还是插件来做。开了这个之后不需要内置的 Applio 和音色模型。
- **翻唱失败说人话**：模型不兼容、显存不够、环境不完整时，她会直接告诉点歌的人是什么原因、该怎么办，不再甩一串报错。
- 面板「翻唱」页：导入了音色但翻唱开关没开时会提醒（开关没开她不会唱）。
- 只开了本地生图（没填在线服务）时，她也知道自己会画画。

## 0.7.1

国内网络专项：

- **人声分离模型好下了**：以前只能从 GitHub 下（640 MB，经常下不动），现在先走 HuggingFace 国内镜像（实测约 10 MB/s），再试 GitHub。下完核对 SHA-256，哪个源给的文件不对会自动换。实在下不了，面板「翻唱」页会给出下载地址，用浏览器下好拖进「音色模型」框就行（插件会核对是不是对的文件）。
- **下载更稳**：断了从断点接着下（重启电脑、点「再试一次」都接着下）；某个源连续 45 秒太慢就自动换下一个，已下好的部分保留。Applio 程序包也改成能续传。
- **下载源默认「自动」**：安装前先测一下，官方源慢就自动用国内镜像——PyPI 和 PyTorch 用阿里云、Python 用 npmmirror。也可以选「一直用国内镜像」或「只用官方源」。
- **uv 不再卡在 GitHub**：翻唱安装和语音组件安装需要的 uv，先从阿里云镜像下（核对校验值），最后才试 GitHub。
- 检查更新：GitHub 连不上时改走 jsDelivr，国内用户也能看到新版本提醒。
- B 站 Cookie 改成 SESSDATA 和 bili_jct 两个框分开填（前缀已写好），能显示 / 隐藏；粘整串 Cookie 也会自动拆开；保存过的显示结尾几位，方便认出是哪一份。以前填的整串自动迁移，不用重填。
- B 站：没填 Cookie 时不再尝试发评论（之前会留一串「评论没发出去」）；遇到 Cookie 过期、风控、要验证码、太频繁时，当天停止评论和回复，面板上说明原因，第二天自动恢复。

## 0.7.0

记忆专项优化（参考了 Mem0、MemoryBank、Graphiti、Letta 的做法）：

- **不会再说过时的事**：整理记忆时，新事实先和相关的旧记忆比一比——是补充就合并成一条，说明旧的过时了（比如以前爱吃辣、现在戒了）就把旧的标成「已过时」，不再被想起。过时的不删，面板里变灰显示被哪条取代，点「恢复」就回来。
- **人物小档案**：她对每个人有一小段印象（是谁、什么关系、喜好、最近在忙什么），和谁聊就带上谁的（群里带上正在说话的几个人），不用等你说到关键词才想起来。整理记忆时自动重写，面板里也能直接改。
- **越常聊到的记得越久**：遗忘按遗忘曲线算，被想起过的天数越多、越重要，忘得越慢；很久没碰的才慢慢淡掉。
- **短句也能想起来**：对方只回「嗯嗯」「然后呢」时，连上一句一起去想。
- 翻唱：确认过没有人声的歌会记下来，下次直接跳过，不用再花几分钟分离一遍。

## 0.6.2

- 翻唱不会再发出「只有伴奏」的歌了：原版下不了时，网易云上常常只剩钢琴版、伴奏版这类纯音乐。现在挑歌时把这类版本排到最后，分离完还会检查有没有人声，没有就自动换一版重做（最多试 3 版）；在面板里指定的歌没有人声会直接说。以前做坏缓存下来的成品也不会再被复用。

## 0.6.1

- 表情包她能自己整理了：名字或标签不贴切、别人建议改名时她自己改（同步到 QQ 收藏表情的备注），不喜欢、重复的她自己删；你亲手加的表情要你开口才删。
- 她能翻当前聊天更早的聊天记录了（最多 50 条），想不起前面聊过什么、被问「刚才谁说的」时会自己去翻。

## 0.6.0

- 新增「刷 B 站」：她会定时从自己的兴趣、记忆里你喜欢的东西和你填的关键词里挑方向去刷视频（读简介、字幕和热评），看到好玩的私聊分享给你，也会自己发评论、回别人回她的评论（都有每天上限）；你在 QQ 里发 B 站链接或分享卡片，她能点进去看完再聊；看过、评过的都记成她的经历。在面板「B站」页打开，填 B 站 Cookie 才能评论。
- 记忆：想起的事带时间（「3 天前」「去年 09-17」），不会把老事当新事说；面板能看到她最近几轮想起了什么、因为哪些词；可以导入旧档案（粘贴或上传 txt / md，挑出来后你勾选再存）。
- 心情：可选用模型判断（「心情与记忆」页打开），分得清开玩笑和真骂、她主动找你时的心意，没把握的不算。
- QQ 分享卡片能认出标题和链接了。

## 0.5.0

- 新增「戳一戳」：戳她会有反应（撒娇、吐槽、问你干嘛），偶尔还会戳回来；连着戳 20 秒内只算一次。
- 新增「合并转发」：转发给她的聊天记录会展开给她看（最多 40 条），能看懂再回；展开的内容也会进记忆整理。
- README 和使用手册如实写清楚已经做好的翻唱、空间互动、记忆、心情、群聊策略和 QQ 命令。

## 0.4.3

- 语音组件（edge-tts）一键安装不再要求电脑上装了 Python：没有就自动准备一个私有的。
- 翻唱安装多了一步「下载人声分离模型」，第一次点歌不会再卡着不动地下载 600 多 MB。
- 表情库有上限了（默认 300 张，QQ 收藏表情满了会收不进去）：超了自动清掉最少用的偷来的表情，你自己加的不动。
- 翻唱缓存只留最近 40 首；没开每日整理时，聊天流水超过 14 天自动清掉。

## 0.4.2

- 翻唱一键安装更稳：不再需要电脑上装 git 和 uv，安装器自己下载需要的工具；Python 也装进选的目录。
- 可以选装到哪个盘（显示每个盘剩多少空间），也能自己填路径。
- 安装进度看得见：步骤条、每一步用了多久和预计多久、已下载多少、当前网速、单个文件的进度条。
- 下载慢可以打开「用国内镜像下载」（Python 包和 Python 本身都走国内镜像）。
- 安装失败会说清楚原因和怎么办，有「再试一次」和「复制报错」按钮；已经下好的不会重下。

## 0.4.1

- 面板美化：卡片、滑块、按钮、开关重新调过；概览数字带图标；翻唱的组件检查改成紧凑的格子。
- README 写出了升级命令。

## 0.4.0

- 记忆系统调优：
  - 空间也算进记忆：好友发的说说、别人在她说说下的评论，每次整理时会提炼出关于这些人的事（比如谁最近去看海了）。
  - 她做过的事记成「经历」：给谁唱了什么歌、在空间评论了谁、画了什么，最近一天的她自己记得，聊到了会自然提起。
  - 群里说的事也能记到具体的人头上；群里谁在说话，就优先想起关于这个人的事。
  - 想起记忆时只看大家实际说的话，召回更准。
  - 不重要、两个月都没被想起过的自动记忆会慢慢忘掉；她自己记的、你加的、经历和日记不会自动忘。

## 0.3.0

- 新增「翻唱」：她能用训练好的 RVC 音色唱歌，做好发语音条。在面板「翻唱」页一键安装（需要 NVIDIA 显卡），把你有权使用的音色模型（.pth 或 zip）拖进去导入；QQ 里跟她说想听什么，或者发 /sing 歌名。
- 新增「空间互动」：回复她说说下的评论（别人在她的评论下面接着回她也会接着聊），逛好友动态偶尔点赞、评论。在「空间日记」页打开（老用户更新后默认关着）。
- 心情更明显了：心情好时话多、更爱发表情和语音、回得快、群里更爱插话；心情差时话少、回得慢，还会带点小脾气。管理员对她说的话影响更大。
- 接了生图或打开翻唱以后，她会知道自己会画画、会唱歌。
- 面板会提示有没有新版本，更新后显示这次更新了什么。

## 0.2.0

- 第一个公开版本：首次设置向导、SnowLuma 控制台密码自动管理、在面板里同意协议。
- 群聊看完一段再回、可以引用回复某一条；QQ 里的管理员命令（/silent /active /model …）；可换头像。
