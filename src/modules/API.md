# Kith 扩展接口说明（插件 v{{VERSION}} · 扩展接口 v{{API}}）

> 这个文件由插件维护，每次启动都会更新成当前版本，**别改它**（改了也会被覆盖）。
> 你自己写的模块放在和它同一个文件夹（`modules/`）里，插件升级不会动。

她的每项本事都是一个**模块**：表情包、语音、空间日记、翻唱、生图……（她的记忆、情绪、身体、性格和关系不是模块，在心智核心里，见下面「心智核心」一节）
你可以：

- **加新模块**：给她新本事（查天气、接智能家居、关键词回复、对接自己的服务……）
- **关掉内置模块**：面板「扩展 → 模块管理」一个开关
- **替换内置模块**：写一个**同名**的模块，内置的就不加载了，用你的
- **复制内置模块来改**：面板「扩展 → 模块管理」点「复制一份来改」，内置模块的源码会复制到 `modules/<id>/`，改完保存就生效

## 目录

1. [最小的模块](#最小的模块)
2. [模块定义](#模块定义)
3. [api：模块能用的东西](#api模块能用的东西)
4. [事件](#事件)
5. [工具](#工具)
6. [面板](#面板)
7. [内置模块和它们导出的东西](#内置模块和它们导出的东西)
8. [替换内置模块](#替换内置模块)
9. [测试](#测试)
10. [内部源码](#内部源码)
11. [升级会不会坏](#升级会不会坏)
12. [排查问题](#排查问题)

## 最小的模块

`modules/hello/index.mjs`：

```js
/** @type {import('../kith').KithModule} */   // 有这一行，编辑器就有补全（类型在 modules/kith.d.ts）
export default {
  id: 'hello',          // 和文件夹名一样
  name: '打招呼',
  api: 1,
  setup(api) {
    api.on('message', async (msg) => {
      if (msg.text !== '你好') return false
      await api.send(msg.chatId, '你好呀～')
      return true        // 这条我处理了，她不再回
    })
  },
}
```

保存后几秒内自动加载，不用重启。面板「扩展 → 模块管理」能看到它在不在跑、有没有报错。

- 入口文件叫 `index.mjs`（或 `index.js`，但要是 ES 模块写法）
- 文件夹名以 `_` 或 `.` 开头的不加载（可以拿来放草稿）
- **可以拆成多个文件**：`import { x } from './util.mjs'`、子文件夹都行。模块文件夹里**任何文件**改了、加了、删了，几秒内整个模块重新加载
  （插件每次把文件夹拍一份快照到 `modules/<id>/.kith-cache/` 再加载；这个文件夹别动，也别往里写东西）
- 读模块自带的数据文件用 `join(api.dir, 'data.json')`（`api.dir` 是模块文件夹；`import.meta.url` 指向的是快照）。要写的数据放 `api.dataDir()`

### 用 npm 包

在模块文件夹里装，和普通 Node 项目一样：

```bash
cd ~/.dsh/plugins-data/kith/modules/weather
npm init -y
npm install cheerio
```

然后 `import * as cheerio from 'cheerio'` 就能用（`node_modules` 不会被拍进快照，但快照在模块文件夹里面，Node 往上找得到）。
Node 自带的 `fetch`、`node:fs` 这些直接用，不用装。

## 模块定义

```js
export default {
  id: 'weather',              // 必填：小写字母开头，小写字母 / 数字 / -，2~40 个字；和文件夹名一样
  name: '查天气',             // 面板上显示的名字
  version: '0.1.0',           // 你自己的版本号，随便写
  api: 1,                     // 按哪一版扩展接口写的（现在是 {{API}}）
  description: '一句话说明',
  defaults: { city: '北京' }, // 设置的默认值
  settings: [                 // 面板自动生成设置表单（见「面板」）
    { key: 'city', label: '城市', type: 'text' },
  ],
  panel: 'panel.js',          // 可选：自己画面板（见「面板」）
  tab: 'song',                // 可选：设置和面板放进哪个内置标签页（不写就单独一页，见「面板」）
  setup(api) {                // 必填：启动时调用一次，可以是 async
    // 在这里注册事件、工具、命令、定时任务……
    return { /* 导出给别的模块用的东西 */ }
  },
}
```

`setup` 返回的对象就是这个模块的**导出**。别的模块 `api.use('weather')` 拿到它。
导出里有 `dispose()` 的话，模块停下时会调用。

## api：模块能用的东西

另外 `api.id`（模块 id）、`api.source`（`builtin` / `user`）、`api.version`（插件版本）、`api.apiVersion`（扩展接口版本）可以直接读。

**配置**

| | |
|---|---|
| `api.config()` | 插件的整份配置（只读，看 `~/.dsh/plugins-data/kith/config.json`；跨平台管理员 ID 见 `api.isOwner` / `api.core.channels`） |
| `api.setConfig(patch)` | 改配置：传对象就深合并，传函数 `(cfg) => 新cfg` 就整个换 |
| `api.settings()` | 这个模块的设置（`defaults` + 面板里填的） |
| `api.saveSettings(patch)` | 改这个模块的设置 |
| `api.dir` | 模块自己的文件夹（读自带的数据文件用） |
| `api.dataDir(...路径)` | 这个模块专用的数据文件夹（`plugins-data/kith/modules-data/<id>/`），自动建好 |
| `api.log.info / warn / error / debug(...)` | 写日志（面板「日志」页能看，自动脱敏） |
| `api.features(ref)` / `api.can(ref, cap)` / `api.require(ref, cap, reason?)` | 跨平台 L2 能力矩阵查询与校验：传入 `chatId` / `personId` / 平台名，检查 `quote` / `markdown` / `threads` / `qrLogin` / `audioNative` / `files` 等能力，缺失时 `require` 抛出 `FeatureUnavailableError` |

**发消息**（总开关、试运行照常管着：关着 / 试运行时只写日志）

| | |
|---|---|
| `api.send(chatId, text)` | 用她平时的方式发：会拆条，能带 `<voice>…</voice>`、`<sticker:名字>`、`<poke>`，会经过 `reply` 事件 |
| `api.sendText(chatId, text)` | 原样发一条文字 |
| `api.reply(msg, text)` | **回某一条消息**：群里以「引用回复」发出（大家能看出在回谁），私聊直接发 |
| `api.sendImage(chatId, 图片路径或网址)` | 发图 |
| `api.sendFile(chatId, 文件路径或网址, 文件名?)` | 把文件（文档、压缩包、音频、视频……）当文件发过去。要先在面板「聊天」页打开「发文件」；本机文件给**绝对路径**，而且只能在 QQ 工作区或管理员在面板里加的目录里；单个文件有大小上限（默认 50 MB）。网关在别的机器 / 容器里看不到本机路径时，小文件会自动改用 base64 再试一次 |
| `api.sendVoiceFile(chatId, 音频文件, 日志备注?)` | 把本机一个音频文件当语音条发出去（不走「念文字」） |
| `api.sendSegments(chatId, [OneBot 消息段], 日志备注)` | 发任意 OneBot 消息段 |
| `api.onebot(action, params)` | 直接调 OneBot（SnowLuma）的任意 API，比如 `api.onebot('get_group_member_list', { group_id: 123 })` |

`chatId` 的格式：`qq:private:号码`、`qq:group:群号`、`telegram:private:...`、`feishu:group:...` 等带渠道前缀的规范格式（历史裸 `private:`/`group:` 向后兼容；她后台自省会话为 `system:名字`）。

判断是不是管理员：`api.isOwner(msg)` 或 `api.isOwner(personId)`（支持带平台前缀的跨平台管理员判定，以及已绑定的管理员身份）。

**用模型**

| | |
|---|---|
| `api.ask({ system, text, maxTokens })` 或 `api.ask('一句话')` | 直接问一次模型（不带人格、不进会话），返回文字 |
| `api.think(prompt, { title, timeoutMs })` | 让**她**（带人格、记忆）想一想，返回她的回答（不会自动发出去；默认最多等 3 分钟） |

**联网**：直接用 Node 自带的 `fetch`（会走系统代理），记得加超时：`fetch(url, { signal: AbortSignal.timeout(8000) })`。插件不另外提供代理设置。

**往插件里加东西**（模块停下时自动撤掉，都返回一个「撤掉」函数）

| | |
|---|---|
| `api.on(事件, fn)` | 听事件（见下一节） |
| `api.emit(事件, ...参数)` | 发事件给别的模块 |
| `api.tool(fn 或 工具)` | 给她加工具（见「工具」） |
| `api.defineTool({ name, description, properties, required, execute })` | 做一个工具 |
| `api.context(({ chat, sessionId }) => '文字')` | 每轮聊天前塞进她上下文的话（比如「现在北京 20 度」）；返回空串就不塞 |
| `api.rule((kind, cfg) => '一条规则')` | 补一条她的规则（会放进系统提示词；kind 是 `private` 管理员私聊 / `social` 群聊和别人）。告诉她「你会查天气，用 xxx 工具」就写在这里。可以直接给字符串、也可以返回多条（数组）；函数**每一轮都会重新调用**，所以里面可以拼当前设置 |
| `api.command({ name, aliases, desc, run(arg, msg) })` | 管理员在 QQ 里发 `/name 参数` 时调用，`run` 返回的文字直接回到**发命令的那个聊天**（群里发就回群里）。名字可以是中文（`name: '天气'`），中文命令后面可以不加空格（`/天气北京`）；`arg` 是命令名后面剩下的全部文字，已经去掉首尾空格。**只认管理员**：别人发 `/xxx` 当普通消息处理。和内置命令同名时你的优先 |
| `api.every(毫秒, fn, 名字?)` | 定时任务（名字用在出错日志里）。查新消息、整理缓存这类后台活可以用；**她自己会去做的事（逛、刷、写）别用它定时替她做**，交给 `api.mind.offer` 由她决定 |
| `api.later(毫秒, fn)` | 过一会儿做一次 |
| `api.route('/路径', async (req, res) => 返回值, options?)` | 加一个网页接口：地址是 `/kith/api/ext/<id>/路径`；返回对象就当 JSON 回；要自己回（比如图片）就用 `api.core.http.send(res, 200, buf, 'image/png')`。所有模块接口默认都是管理面，统一经过宿主回环/可信代理、Host 与 CSRF 闸；外部程序请走 bridge 的 `/open/*` Bearer 接口，不要假设模块路由可匿名跨机访问 |
| `api.onDispose(fn)` | 模块停下时要做的收尾 |

QQ 管理员命令的参数或回执涉及隐私时，可用 `api.command({ name: 'private-query', sensitive: true, run })`。宿主的命令日志只记命令名，回执发送失败时结束本次发送。
宿主在执行敏感命令和发送回执前复核管理员及授权代次。模块可以按需限制为管理员私聊，并单独处理模拟命令。

**别的模块和插件内部**（全开放）

| | |
|---|---|
| `api.use('stickers')` | 拿到某个模块**现在**的导出；模块没在跑返回 `null`。不要在 setup 里拿了存着，用的时候再拿（对方可能被关掉、被替换） |
| `api.lazy('stickers')` | 一个代理，每次访问都去找当时在跑的那个模块：`const stickers = api.lazy('stickers'); stickers.match?.('开心')`（模块没在跑时属性是 undefined，所以用 `?.`） |
| `api.has('stickers')` | 某个模块在不在跑 |
| `api.mind` | 心智核心给模块的接口（见下面「心智核心」）；心智核心没起来时是 `null`，所以用 `api.mind?.` |
| `api.core` | 插件核心，见下 |
| `api.dsh` | DSH 给插件的 `ctx`：`api.dsh.get('服务名')` 能拿到 DSH 的任何服务（`llm`、`speechToText`、`tools`……） |
| `api.lib('features/imagegen.js')` | 插件里任何一个源码文件导出的全部东西（见「内部源码」） |

`api.core` 里有：

| | |
|---|---|
| `hub` | 聊天中枢：`deliver(chatId, text)` `sendText` `sendVoice(chatId, 文字)` `sendVoiceFile(chatId, 音频文件)` `sendImage` `sendSticker(chatId, 名字)` `sendSegments` `runSystemTurn(名字, 标题, 提示词)` `pushToSession(...)` `resetChat(chatId)` `groupName(群号)` `turnHasOwner(sessionId)`（只表示本轮有人是管理员，别拿它做权限门，用下面的 `turnSendersAllOwner`） `turnSendersAllOwner(sessionId)` `referenceImage(chat, 'last' 或 'quote')`（取当前聊天最近收到 / 引用的图，返回 Buffer，沿用短期缓存） `chatOfSession(sessionId)` `stats()` `sessions()` `chatLogOf(日期)` `lastChatAt` `lastOwnerChatAt` …… |
| `media` | 通用媒体读取与转换辅助：`mimeOf(bytes)`、`avatar()`、`sticker(md5)`、`ffmpegPath()`、`parseWav(bytes)`、`toMono16k(bytes)`，详见下文（1.2.3 起） |
| `onebot` | QQ 网关：`call(action, params, { timeoutMs })`、`state` |
| `channels` | 平台连接与 L2 能力矩阵：`get(platform)`、`list()`、`of(chatId/personId)`、`features(ref)`、`can(ref, cap)`、`require(ref, cap, reason?)`；新模块可直接用 `api.features` / `api.can` / `api.require`（缺失能力时抛出 `FeatureUnavailableError`） |
| `qr` | 统一扫码会话管理器（按模块/渠道隔离，禁止跨 provider 读取与向前端泄露 `credential`）：`create(provider, opts)`、`poll(provider, id)`、`get(provider, id)`、`cancel(provider, id)`、`list(provider)`、`dispose()` |
| `groupRoles` | 她在各群的身份：`get(群号)` `canManage(role)` `label(role)` |
| `mutes` | 闭嘴状态：`muted(chatId)` `set(chatId, 分钟)` `clear(chatId)` |
| `ask(opts)` | 同 `api.ask` |
| `listModels()` / `defaultModel()` | DSH 里的模型 |
| `http` | 写接口用的小工具：`body(req)` 读 JSON、`raw(req, 最大字节)` 读原始内容、`query(req)` 读网址参数、`send(res, 状态码, 内容, 类型)` |
| `personas` | 人格：`list()` `read(id)` `current()` |
| ~~`modules`~~ | 不向模块暴露内核控制面；需要统计请用 `api.settings()` / 宿主接口 |
| `getConfig()` / `setConfig(cfg)` | 同 `api.config` / 整份替换配置 |
| `logger` | 插件的日志器（`logger.child('名字')` 拿一个分类） |
| `root` | 插件自己的安装目录 |

### 已有聊天的外部管理员入口（1.2.3 起）

`api.core.hub.sessions()` 返回现有聊天映射（含 `sessionId/title`）；`chatLogDays()` 返回已有流水日期，按 `YYYY-MM-DD` 升序排列；`chatLogOf(day)` 返回当天流水。这些查询复用原数据，不创建平台专用的会话或历史副本。流水可能含系统消息；模块展示时自己过滤，不把管理视角给未验证身份的人。流水只是近几天的工作文件，她的完整经历在心智核心里（`api.mind`）。

`await api.core.hub.receiveOwnerMessage(chatId, { text?, image?, wav?, via?, originId?, assertAuthorized? })` 用于**模块已经验证为管理员**的输入。它不是公开匿名接口；模块必须保护自己的网络边界和设备凭据。只接受 `sessions()` 已存在的 private/group 会话，遵守总开关、聊天白名单和暂停状态；不会新建其他聊天。`image` 为图片 Buffer，`wav` 为 PCM WAV Buffer，沿用本体缩图、模型视觉降级及本地/云端/DSH 转写。来源 `via` 默认 `external`，最多 40 字，用于提示与原流水来源；`originId` 是不透明的来源端标记，仅进入实时事件，不落盘。这句话（语音是转出来的字）和 QQ 里收到的一样记进心智核心的感知、聊天流水和原会话，`originId` 同时作为她感知记录里的消息编号（`via:originId`），同一条不会记两次；群会话保留 social 权限，回复仍经原 QQ 出口。

`assertAuthorized` 是同步函数，凭据被撤销时抛错。在入口、媒体准备完成和模型投递前均会再次检查，同时重新检查管理员身份及聊天是否仍然开放。模块停止后应让此函数拒绝仍在途的请求。`pushToSession` 也接受此检查作为可选参数；未提供时保持原行为。输入被其他模块的 `prompt` 拦截时沿用其原语义，不保证模型会回复。

`api.core.media.avatar()` 返回当前自定义头像，缺省用插件默认头像；`sticker(md5)` 从**当前运行**的 `stickers` 模块读取精确匹配素材。返回 `{ bytes: Buffer, type: string }`，缺失或非图片返回 `null`，不暴露数据目录或素材路径。`api.use('stickers')?.library()` 继续提供素材列表与名称。`mimeOf(bytes)` 按文件头识别类型；`ffmpegPath()` 复用现有 ffmpeg 配置和本机探测；`parseWav(bytes)` 返回 `{ rate, channels, data }`，`toMono16k(bytes)` 转为单声道 16 kHz WAV。解码进程、时长与上传限制由调用模块负责。

## 事件

`api.on(名字, fn)`：

| 事件 | 参数 | 说明 |
|---|---|---|
| `message` | `msg` | 收到一条**她会处理的**消息（白名单内、不是管理员命令、总开关开着、没闭嘴）。**群里每一条都会来，在「回不回」的决定之前**——所以没人 @ 她的消息你也能接管。**返回 true = 你接管了**，她不再处理；返回 false 或不返回 = 不管；多个模块按加载顺序问，第一个返回 true 的接管 |
| `poke` | 原始戳一戳事件 | 有人戳她。返回 true = 你接管了 |
| `reply` | `text, { chatId, userText }` | 她要发一段话之前。**返回新文字 = 改写**；返回 `null` = 这次不发；不返回 = 不改 |

**改她怎么想、怎么说**（下面这些都是「改写」：返回新值就换掉，返回 `null` 就拦下，不返回就不改；多个模块按顺序一个接一个改）：

| 事件 | 参数 | 改的是什么 |
|---|---|---|
| `group/decide` | `decision, { msg, policy, recentTexts, memScore }` | 群里这条消息（没被 `message` 接管的）她**回不回、怎么回**。没人叫她时插不插话本来由她自己（心智核心按她的性格、心情、话题、在场的人算），`policy.interjectChance` 就是这次她想接话的程度。返回 `null` 在这里无效（等于不改）。`decision` 是 `{ reply, mode, reason }`，mode 是 `must`（被叫到）/ `engaged`（正在参与话题）/ `interject`（插话）。返回 `{ reply: true, mode: 'must' }` 就让她必回，`{ reply: false }` 就让她不理。想整套换掉插话策略就在这里写 |
| `prompt` | `content, { chat, senderId, queryText, recentMessages }` | **交给她的内容**：`[{ type: 'text', text }, { type: 'image', … }]`。可以加背景信息、改格式、去掉图片；返回 `null` 这次不交给她。面板「给扩展提供近期私聊线索」打开后，已获管理员身份的当前管理员私聊可提供最近的 `recentMessages`，格式为 `{ speakerId, at, text }[]`。其他情况为空。 |
| `reply/items` | `items, { chatId, text, userText }` | 她的回复**拆好之后**（哪条发语音、配不配表情都已经决定了）：每条 `{ kind: 'text' \| 'voice' \| 'sticker' \| 'poke' \| 'image', value, replyTo }`。可以改顺序、全部变语音、去掉表情、加图片 |
| `send` | `message, { chatId, note, force }` | **最终发给 QQ 的消息段**（OneBot 格式）。所有发出去的消息都经过这里：她的回复、命令回复、模块发的。加签名、过滤词、抄送到别处都在这里 |
| `model` | `selection, chat` | **这个聊天用哪个模型**（同步，不能 async）：返回 `{ provider, model, reasoningEffort }`。比如群里用便宜的、私聊用好的。`selection` 是面板选的（没选时是 DSH 默认，拿不到时是 `null`），管理员在面板里「按聊天选模型」设过的话，已经按那个聊天算好了；模块在它之后还可以再改。换了之后从这个聊天的下一条消息起生效 |
| `persona` | `text` | **她是谁**全文（同步）：心智核心给的当前版本人格卡 + 她自己写的价值观等 + 自我故事摘要 + 不知不觉的变化。返回新文字就换掉这一轮看到的（不会改心智核心里的版本） |
| `rules` | `text, kind` | **她的规则**全文（同步，kind 是 `private` / `social`） |

例子：群里只在被 @ 时说话，私聊用另一个模型，所有回复末尾加个尾巴：

```js
api.on('group/decide', (d, { msg }) => (msg.mentioned ? { reply: true, mode: 'must' } : { reply: false, reason: '只在被 @ 时说话' }))
api.on('model', (sel, chat) => (chat.kind === 'private' ? { provider: 'deepseek', model: 'deepseek-chat' } : undefined))
api.on('reply/items', (items) => [...items, { kind: 'text', value: '—— 大肥鱼' }])
```

**只看不改的**：

| 事件 | 参数 | 说明 |
|---|---|---|
| `chat/log` | `{ t, chatId, who, text, uid?, via?, originId? }` | 1.2.3 起，每条流水成功落盘后的只读快照，包括经 `deliver` 记账的回复 / 模块发送及已确认身份的外部输入。文字沿用原流水的脱敏和 500 字上限；`originId` 只在通知中存在。调试模式不写流水，也不产生通知。监听失败不影响消息与落盘，不是发送前的拦截器 |
| `activity` | `{ kind: 'in' \| 'out', chatId, userId, nickname, text, reply, direct, owner }` | 收到的消息 / 她发出去的话（只看不拦） |
| `onebot` | 原始 OneBot 事件 | **所有**事件：消息、加群、退群、撤回、好友申请、戳一戳……（只看不拦；不管白名单） |
| `onebot/state` | `'connected'` 等 | QQ 网关连上 / 断开（旧事件） |
| `platform/state` | `{ platform, state }` | 任意平台连接状态变化 |
| `platform/raw` | `{ platform, event }` | 任意平台的原始事件 |
| `config` | `新配置, 旧配置` | 配置改了 |
| `module/start` / `module/stop` | 模块 id | 有模块启动 / 停下 |
| `song/sung` | `{ title, chatId }` | 翻唱模块唱完一首 |
| 你自己 `api.emit` 的 | 随你 | 模块之间互相通知 |

`chat/log` 跟随原流水的记账边界：正常模型回复和 `api.send()` 由 `hub.deliver()` 统一记账；底层 `sendText()` / `sendSegments()` 仅负责发送，不自动新增流水或此事件。分条、语音等出口不另行重复记账。验证回复通知时，应走 `deliver()` 并核对实际发送与落盘记录。

`msg` 长这样（`text` 是纯文字：@ 她的那段去掉了，@ 别人的写成「@昵称」，图片 / 表情 / 文件写成「[图片]」这类占位；引用的那条消息的文字**不在**里面，要的话用 `replyId` 去 `api.onebot('get_msg', { message_id })` 拿）：

```js
{
  kind: 'private' | 'group',
  chatId: 'private:123' | 'group:456',
  userId: '123', groupId: '456', nickname: '昵称（群名片优先）', role: 'owner' | 'admin' | 'member' | '' /* 在群里的身份 */
  text: '纯文字内容', messageId: '…', mentioned: true /* @了她 */, replyId: '…' /* 引用的消息 */,
  images: [...], stickers: [...], records: [...] /* 语音 */, forwards: [...] /* 合并转发 */,
  raw: { /* 原始 OneBot 事件 */ },
}
```

## 工具

工具是**她自己决定什么时候用**的能力（和命令不同，命令是管理员手动发）。

```js
api.tool(({ chat, level, sessionId }) => {
  // chat：当前聊天 { chatId, kind: 'private' | 'group' | 'system', userId, groupId }
  // level：'full' 管理员私聊（完整权限）/ 'social' 群聊和别人 / 'chat'（没有工具）
  if (chat.kind === 'system') return []         // 不给就返回 []
  return api.defineTool({
    name: 'weather_now',                         // 字母、数字、_，别和别的工具重名
    description: '查某个城市现在的天气。别人问天气时用。',
    properties: { city: { type: 'string', description: '城市名' } },
    required: ['city'],
    execute: async ({ city }) => {
      // 返回 { ok, message }：message 是给她看的结果
      return { ok: true, message: `${city} 晴 20 度` }
    },
  })
})
```

- 可以返回一个工具或一组工具；不给就返回 `[]`（`null` 也行）
- `required` 不写就是都可选；`execute` 的第二个参数是 DSH 传来的执行信息（一般用不到）
- 返回 `{ ok: false, message: '原因' }` 时，她会看到失败原因，通常会用自己的话告诉对方没成功；抛出的错误也会变成这样
- 工具的生成函数每次挂工具时调用（会话第一次用到、工具清单变化时），不是每次调用工具都调
- 只想给管理员用：在 `execute` 里判断 `api.core.hub.turnSendersAllOwner(sessionId)`（这一轮说话的人**全是管理员**才放行；管理员私聊会自动放行）。别用 `turnHasOwner`——它只表示本轮「有人是管理员」，管理员和群友同轮时别人能借权（H01 的教训）。
- 工具的名字和描述尽量别经常改：改一次，DeepSeek 的缓存就失效一次
- 想让她**知道**自己有这个本事，再加一条 `api.rule(() => '你会查天气：别人问天气时用 weather_now')`

## 面板

**自动表单**：写了 `settings`，面板会多一个这个模块的标签页，自动生成设置表单，用户改完点保存。
定义里写了 `tab: '内置标签页'`（`voice` `stickers` `imagegen` `song` `video` `bili` `local` `group` `model` `persona` `access` `platforms` `platform:qq` `overview` 等），设置和面板就放进那一页的最下面，不单独占一页。比如给翻唱加功能的模块写 `tab: 'song'`。

```js
settings: [
  { key: 'city', label: '城市', type: 'text', hint: '下面的小字说明', placeholder: '北京' },
  { key: 'times', label: '每天几次', type: 'number', min: 0, max: 10, step: 1 },
  { key: 'on', label: '开关', type: 'switch' },
  { key: 'mode', label: '模式', type: 'select', options: [{ value: 'a', label: '模式 A' }, { value: 'b', label: '模式 B' }] },   // 也可以直接 ['a', 'b']
  { key: 'list', label: '多行', type: 'textarea' },
  { key: 'apiKey', label: 'API Key', type: 'password' },   // 密码：面板不回显，日志里自动打码
]
```

存下来的类型：`number` 是数字、`switch` 是 `true / false`，其余是字符串。改了设置**不用重载模块**，`api.settings()` 每次读的都是最新的（别在 setup 里读一次存着）。

**安全边界：`panel.js` 在 sandbox iframe 里执行。** 面板只通过 `postMessage` 白名单调用 `call/save/toast/reload`，无法直接访问父页面 DOM、`localStorage` 或管理接口。它仍能调用本模块自己的 `api.route` 和保存本模块设置；只安装你信任的模块，不要把管理员凭据写进 panel.js。

**自己画面板**：模块文件夹里放 `panel.js`，定义里写 `panel: 'panel.js'`（写 `true` 也是找 `panel.js`；不写就没有自定义面板）。它是一段函数体，面板会这样执行：

```js
// panel.js —— 拿到 React、h（React.createElement）、ui（面板自带的组件）、call（调你的接口）
// 最后 return 一个 React 组件
const { useState } = React
return function Panel({ settings, save, toast }) {
  const [n, setN] = useState(0)
  return h(ui.Card, { title: '我的面板' },
    h('p', null, '城市：' + settings.city),
    h(ui.Btn, { onClick: async () => { const r = await call('/hi'); toast(r.message || 'ok') } }, '调一下接口'))
}
```

- `call(路径, 请求体?)`：调你用 `api.route` 加的接口（不带请求体就是 GET）
- `settings` 是当前设置，`save(patch)` 保存设置，`toast(文字)` 弹提示
  - `draftSettings` 是页面尚未保存的设置；`setSettings(patch)` 只更新当前模块的页面草稿，不立即写入。使用这两个属性可与原生表单共用底部“保存设置”、撤销和离开提醒。`settings` 与 `save` 仍保留原行为，兼容已有面板。
- `ui` 里有：`Card` `Btn` `Switch` `Row` `Empty` `Select`；样式类名可以用面板的 `ab-input` `ab-note` `ab-muted` `ab-small` 等
- 改了 panel.js 回到面板切一下标签页就是新的

## 内置模块和它们导出的东西

| id | 名字 | 导出（`api.use(id)` 拿到的） |
|---|---|---|
| `stickers` | 表情包 | `library()` `match(名字)` `pickForReply(文字)` `collect(消息段, chatId)` `addFromBuffer(buf, { name, tags })` `rename(md5, 名字, 标签)` `remove(md5)` `segmentFor(item)` |
| `voice` | 语音 | `speak(文字) → { file, engine }`、`edgeInstalled()` |
| `imagegen` | 生图 | `enabled()` `generate(描述) → Buffer`（注册 `draw_image` 工具；模块模拟测试器兼容 `qq_draw_image` 别名） |
| `song` | 翻唱 | `request({ song, pitch, chatId })` `search(关键词)` `status()` `install()`（注册 `song_cover` 工具；模拟测试器兼容 `qq_song_cover` 别名） |
| `video-understand` | 视频理解 | `understand(input)` `extractFrames(opts)` `clearCache()` `stats()` |
| `video` | 生视频 | 注册 `generate_video` 工具（MiniMax Hailuo / 自定义 HTTP + 确认门控 + 4 帧自检；模拟测试器兼容 `qq_generate_video` 别名） |
| `bili` | Bilibili | `status()` `inspectVideo(idOrUrl)` `client` `gallery` `formatDurationSec` `canonicalVideoUrl`（工具：`bili_inspect_video`/`bili_search`/`bili_share`/`bili_dynamic`） |
| `image-recovery` | 图片上下文恢复 | `status()` `recoverInput(session, event)`；图片拒收或整轮输入被拒时保留文字与原记录，防止会话死锁 |
| `input-rejection-notice` | 连续输入拒绝提醒 | `status()`；同一会话连续两轮出现 `SensitiveContentDetected` 输入拒绝时提醒管理员 |
| `diary` | 空间日记 | QQ 渠道模块：`writeDiary()` `post(正文, { images, visibility })` `remove(tid)` `history()` `nextTime()` |
| `group-admin` | 群管 | QQ 渠道模块：无对外导出；注册 `group_admin` 工具（模拟测试器兼容 `qq_group_admin`）、群身份上下文与 `/groups/roles` |

> 群管 `group-admin` 默认优先内置版：老数据目录里残留的同名模块不会覆盖它。要改群管，请在「模块管理」点「复制一份来改」，生成的用户版会优先于内置版。

QQ 渠道随壳提供基础 QQ 工具（`qq-tools`）、OneBot 接口（`qq-api`）和空间互动（`qzone-social`）。实现位于 `src/channels/qq/features/`，沿用原有设置和模块 id。空间互动仍可用 `api.use('qzone-social')` 调用 `run({ force })`、`state()`。

## 心智核心

她只有一个心智：记忆、情绪、性格都在心智核心里（`src/mind/`），不在任何模块里。模块**不能**替她做决定、不能改她的人格、不能自己另存一份她的记忆；
模块能做的是：把她做过、看过、想给管理员看的事告诉心智核心，查她记得的事，把她能做的事交给她。都通过 `api.mind`：

| | |
|---|---|
| `api.mind.experience({ text, kind, about, importance, tags, meta, chatId, emotion, effort, secret, publicSummary })` | 记下她实际经历的事。来自聊天时带上 `chatId`，可以用带渠道的账号或本会话的裸账号填写 `about`，私聊未指定时用会话对方。`secret` 标记受限内容。只有无聊天来源且可公开的经历才能提供 `publicSummary`。`kind` 支持 `event`、`seen` 和 `own-post`。`meta` 记录出处。`emotion` 提供 `{ name, intensity }`，`effort` 是 0～0.3 的精力消耗，`importance` 是 0～1 的重要度。调试中或涉及设置了「以后不记」的私聊时返回 `null`。 |
| `await api.mind.recall(线索, { limit })` | 查可共享的经历：`[{ at, text, level, kind }]`。私聊、秘密及其受限的衍生记录只在来源会话使用。`level` 为 `clear`、`vague` 或 `tip`。 |
| `api.mind.recent({ hours, tag, limit, publicOnly })` | 最近可共享的经历，可以按 `tags` 里的标签筛。`publicOnly: true` 只返回标明可对外发布的摘要，适合写公开日记。 |
| `api.mind.now()` | 她现在的时间（按她的时区） |
| `api.mind.awake()` | 她醒着没有。睡着时模块别替她做事、别替她看消息 |
| `api.mind.offer({ id, label, needs, effort, delayHours, cooldownMinutes, payoff, keywords, available, run })` | 把一件她能做的事交给她，**由她自己决定什么时候做**（模块不再自己定时去做）。`needs` 是这件事满足哪些基本需要（`fun` 新鲜和乐趣、`curiosity` 好奇、`beauty` 美、`companion` 陪伴、`recognition` 被认可、`meaning` 意义……），0～1；`effort` 多费力（0～1）；`delayHours` 回报要等多久；`available()` 返回 `true` 或者做不了的原因（面板里的开关、每天上限照旧在这里判断）；`run()` 返回 `{ ok, summary, outcome }`，`outcome` 0～1 是她做完有多满意，她会按它学下次还想不想做。模块停了，交出去的事自动撤掉 |
| `await api.mind.share({ text, url, hint })` | 刷到 / 做了想给管理员看的东西。**模块只提供手，别自己私聊管理员**：交给她，她现在能找管理员（不在勿扰时段、今天还没找够、上次找他他回了）就自己开口，不想说可以不说；不能就先记着，接下来两天里和管理员私聊时她会想起来。`text` 是什么、她觉得怎么样；`url` 链接；`hint` 她要发的话怎么发（比如「用附件工具发图」） |
| `api.mind.granted(名字)` | 管理员有没有批准她这项权限。她通过 QQ 私聊向管理员申请，只有管理员本人在私聊里说「同意 #编号」才算 |

看见的内容（`seen`）只是她看过，不是作者对她说的话。真实聊天平台上和人的对话不要用 `experience`，那是她的感知，由聊天中枢交给心智核心。

聊天中枢需要的时候会去找 `stickers`（发表情、偷表情）、`voice`（发语音）。心情、精力、困、饿都在心智核心里，模块不能改，只能通过 `experience` 告诉心智核心她做了什么、花了多少力气。
这几个被关掉，对应的事就不做（想发语音时改发文字）；被替换，就用你的——所以替换时**导出的函数名要和上表一样**。

## 社区模块

只安装 [macOS 分支模块库](https://github.com/Geng-zy/kith-mac-mods) 的模块；[上游社区模块库](https://github.com/aureth-labs/dsh-kith-mods) 只读参考，不兼容本分支，不能直接安装。安装后保存在 `modules/<id>/`，`.kith-source.json` 记录来源与版本。为本分支投稿请参见 [模块教程](../../docs/MODULE-TUTORIAL.md)。

## 替换内置模块

1. 面板「扩展 → 模块管理」，在要替换的内置模块那一行点「复制一份来改」
2. `modules/<id>/` 里出现 `index.mjs` 和它用到的实现文件（比如 `qzone.js`），开头注释写着从哪个版本复制的
3. 改，保存。几秒内面板显示「用的是你的版本」
4. 想临时用回内置的：那一行的「用内置的」开关；想彻底不要了：删掉文件夹

复制出来的文件里，原来指向插件其他文件的 `import`，改成了 `const { … } = __lib('core/store.js')` 的写法（`globalThis.kith.lib`），所以放在 `modules/` 里也能找到插件的源码。

**你的版本加载失败时，会先自动用回内置的**（面板上能看到报错），所以写坏了不会让她突然少一项本事。

## 测试

不用上 QQ 也能试：面板「扩展 → 模块管理」的「模拟测试」——

- **模拟一条消息**：选你是管理员还是别人、私聊还是群聊，写一句话，看它会被哪个模块接管、命令回了什么；再写一句「她的回复」，看经过各个模块改写后最后会发出去什么
- 你的模块加的 `/命令` 在模拟里**会执行**（看 `run` 回了什么）
- **调用工具**：选一个工具、填参数（JSON），直接调用，看返回值
- 这期间**发出去的消息只截下来显示，不会真发到 QQ**。但模块直接调 `api.onebot(...)` 的操作（禁言、发空间……）不在此列，是真的会执行的
- 内置命令（`/off` 这些会改设置的）模拟里不执行

## 内部源码

`api.lib('路径')` 能拿到下面任何一个文件导出的全部东西（路径相对插件的 `src/`）：

{{LIB}}

这些是插件内部的实现，**全开放，但不保证**：升级时函数名、参数可能变。
写模块尽量用 `api.*` 和内置模块的导出（上面的表），那些会尽量保持不变。

## 升级会不会坏

- **你的文件**：`modules/` 里的东西插件升级不碰
- **`api.*` 和内置模块导出表**：同一个扩展接口版本（现在是 v{{API}}）里**只加不改**。哪天不得不改，接口版本升到 2，更新说明里写清楚怎么迁移；插件会拒绝加载版本对不上的模块，并在面板上告诉你原因，不会默默出错
- **`api.core`、`api.lib`、`api.dsh`**：插件内部和 DSH 的东西，全开放但可能随版本变。用了它们的模块，升级后留意面板「扩展 → 模块管理」的报错
- **复制出来改的内置模块**：是你的分叉。内置的版本更新了，面板会提示「内置版本更新了」，你可以对照着把新改动合进去，或者删掉文件夹用回内置的

## 排查问题

- 面板「扩展 → 模块管理」：每个模块在不在跑、用的是内置的还是你的、启动报错、运行中最近的报错
- 面板「日志」页：模块的日志按模块 id 分类
- **安全模式**：「扩展 → 模块管理」打开后，你写的模块一个都不加载，内置的全部恢复。用来判断「是我的模块的问题还是插件的问题」
- 不会写？在「扩展 → 模块管理」点「复制给 DSH」，粘给 DSH，写上你想要什么，它会读这份说明帮你写
