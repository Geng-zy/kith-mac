// Kith · 网页半边：DSH 侧栏入口和 Kith 工作台。
// 只读写宿主半边的 /kith/api/* 接口，不直接碰会话和 QQ。
// 工作台使用独立配色，随 DSH 切换浅色和深色。

window.__ModuleLoader__.load({
  id: 'dsh-kith',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    "use strict";
    var __create = Object.create;
    var __defProp = Object.defineProperty;
    var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
    var __getOwnPropNames = Object.getOwnPropertyNames;
    var __getProtoOf = Object.getPrototypeOf;
    var __hasOwnProp = Object.prototype.hasOwnProperty;
    var __export = (target, all) => {
      for (var name in all)
        __defProp(target, name, { get: all[name], enumerable: true });
    };
    var __copyProps = (to, from, except, desc) => {
      if (from && typeof from === "object" || typeof from === "function") {
        for (let key of __getOwnPropNames(from))
          if (!__hasOwnProp.call(to, key) && key !== except)
            __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
      }
      return to;
    };
    var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
      // If the importer is in node compatibility mode or this is not an ESM
      // file that has been converted to a CommonJS file using a Babel-
      // compatible transform (i.e. "__esModule" has not been set), then set
      // "default" to the CommonJS "module.exports" for node compatibility.
      isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
      mod
    ));
    var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

    // client/src/index.ts
    var index_exports = {};
    __export(index_exports, {
      KithPage: () => KithPage,
      WhaleIcon: () => WhaleIcon,
      __panelTest: () => __panelTest,
      apply: () => apply,
      inject: () => inject
    });
    module.exports = __toCommonJS(index_exports);

    // client/src/components/FormKit.tsx
    var import_react3 = __toESM(require("react"), 1);

    // client/src/types/api.ts
    function errMsg(err, fallback = "未知错误") {
      if (err instanceof Error) return err.message || fallback;
      if (typeof err === "string") return err || fallback;
      if (err && typeof err === "object" && "message" in err) {
        const m = err.message;
        if (typeof m === "string" && m) return m;
      }
      return fallback;
    }
    function isRecord(v) {
      return Boolean(v) && typeof v === "object" && !Array.isArray(v);
    }

    // client/src/lib/primitives.ts
    var uiPrimitives = null;
    var uiPrimitivesLoaded = false;
    function primitives() {
      if (uiPrimitivesLoaded && uiPrimitives) return uiPrimitives;
      uiPrimitivesLoaded = true;
      try {
        if (typeof require === "function") {
          uiPrimitives = require("@deepseek-ai/dsh-client-ui-primitives") || null;
        }
      } catch {
        uiPrimitives = null;
      }
      if (!uiPrimitives || !uiPrimitives.Button || !uiPrimitives.Switch || !uiPrimitives.Toast) {
        throw new Error("Kith 需要 DSH 的 client-ui-primitives 才能显示界面");
      }
      return uiPrimitives;
    }
    function isMacLike() {
      try {
        if (typeof require === "function") {
          const p = require("@deepseek-ai/dsh-client-ui-primitives");
          if (p && typeof p.isDarwinDesktop === "function") return Boolean(p.isDarwinDesktop());
        }
      } catch {
      }
      return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
    }

    // client/src/lib/api.ts
    var inject = ["slots"];
    var PANEL_ID = "kith";
    var API = "/kith/api";
    var PROJECT_REPO = "https://github.com/Geng-zy/kith-mac";
    var UPSTREAM_REPO = "https://github.com/aureth-labs/dsh-aurabot-qq";
    var MODULE_REPOS = {
      mac: "Geng-zy/kith-mac-mods",
      upstream: "aureth-labs/dsh-aurabot-qq-mods"
    };
    function requestJson(p, init) {
      return fetch(API + p, init).then((r) => r.json()).catch((e) => ({
        ok: false,
        aborted: Boolean(e && typeof e === "object" && "name" in e && e.name === "AbortError"),
        message: "连不上插件：" + errMsg(e)
      }));
    }
    var get = (p, o = {}) => requestJson(p, o?.signal ? { cache: "no-store", signal: o.signal } : { cache: "no-store" });
    var post = (p, body, o = {}) => requestJson(p, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body || {}),
      ...o.signal ? { signal: o.signal } : {}
    });
    var postRuntime = (p, body, o = {}) => requestJson(p, {
      method: "POST",
      headers: { "content-type": "application/json", "x-kith-runtime": "1" },
      body: JSON.stringify(body || {}),
      ...o.signal ? { signal: o.signal } : {}
    });
    var clipboard = async (text) => {
      const p = primitives();
      return p.writeClipboard?.(text);
    };
    var HOST = { home: "" };
    var exPath = (rel) => (HOST.home || "/Users/你") + "/" + rel;
    var avatarSrc = (st) => API + "/avatar?v=" + (st?.avatar?.at || 0);

    // client/src/lib/format.ts
    var clone = (o) => o === void 0 ? o : JSON.parse(JSON.stringify(o));
    var getPath = (obj, path) => path.split(".").reduce((o, k) => o && typeof o === "object" ? o[k] : void 0, obj);
    var setPath = (obj, path, value) => {
      const next = clone(obj);
      let cur = next;
      const ks = path.split(".");
      for (let i = 0; i < ks.length - 1; i++) {
        const key = ks[i];
        if (!key) continue;
        const child = cur[key];
        cur = child && typeof child === "object" ? child : cur[key] = {};
      }
      const last = ks[ks.length - 1];
      if (last) cur[last] = value;
      return next;
    };
    var cx = (...a) => a.filter(Boolean).join(" ");
    var fmtTokens = (n) => {
      const v = Math.round(Number(n) || 0);
      if (v < 1e3) return String(v);
      if (v < 1e6) return (v / 1e3).toFixed(v < 1e5 ? 1 : 0) + "K";
      if (v < 1e9) return (v / 1e6).toFixed(v < 1e7 ? 2 : 1) + "M";
      return (v / 1e9).toFixed(2) + "B";
    };
    var fmtCost = (n, currency = "元") => {
      const v = Number(n) || 0;
      const text = v === 0 ? "0" : v < 0.01 ? v.toFixed(4).replace(/0+$/, "").replace(/\.$/, "") : v.toFixed(2);
      return /[\u3400-\u9fff]/.test(String(currency)) ? text + " " + currency : String(currency) + text;
    };
    var chatLabel = (k) => {
      if (!k || k === "（未知）") return "其他后台任务";
      const [kind, id] = String(k).split(":");
      if (kind === "group") return "群 " + id;
      if (kind === "private") return "私聊 " + id;
      if (kind === "system") return "后台 · " + String(id || "").replace(/^ext-/, "");
      return String(k);
    };
    var BJ_OFFSET = 8 * 36e5;
    var pad2 = (n) => String(n).padStart(2, "0");
    var bjPartsOf = (ms) => {
      const d = new Date(ms + BJ_OFFSET);
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay() };
    };
    var fmtNextChange = (at, now) => {
      const bj = new Date(at + BJ_OFFSET);
      const hm = pad2(bj.getUTCHours()) + ":" + pad2(bj.getUTCMinutes());
      const a = bjPartsOf(at);
      const n = bjPartsOf(now);
      const days = Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(n.y, n.m - 1, n.d)) / 864e5);
      if (days <= 0) return hm;
      if (days === 1) return "明天 " + hm;
      return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][a.dow] + " " + hm;
    };
    var pct = (v) => Math.round((Number(v) || 0) * 100);
    var REACT_MOOD_BANDS = [
      ["85 以上", 1.6],
      ["70–84", 1.25],
      ["50–69", 1],
      ["35–49", 0.5],
      ["35 以下", 0.3]
    ];
    var pitchNum = (s) => {
      const m = /^([+-]?\d+)Hz$/i.exec(String(s || ""));
      return m ? Math.max(-80, Math.min(80, Number(m[1]))) : 0;
    };
    var pitchText = (n) => (n < 0 ? "-" : "+") + Math.abs(n) + "Hz";
    var pitchLabel = (n) => n === 0 ? "正常（+0Hz）" : (n > 0 ? "+" : "") + n + " Hz";
    var timeAgo = (t) => {
      if (!t) return "—";
      const s = Math.round((Date.now() - t) / 1e3);
      if (s < 60) return "刚刚";
      if (s < 3600) return Math.floor(s / 60) + " 分钟前";
      if (s < 86400) return Math.floor(s / 3600) + " 小时前";
      return new Date(t).toLocaleDateString();
    };
    var runMode = (cfg) => cfg?.debug ? "调试模式" : cfg?.dryRun ? "试运行" : "正式模式";
    var personaDraftKey = (id) => "kith.persona.draft." + id;
    var copy = (text, toast, msg) => {
      Promise.resolve().then(() => clipboard(text)).then(
        () => {
          if (msg) toast(msg, "ok");
        },
        () => toast("复制失败，手动选中复制吧", "err")
      );
    };
    var MIND_KIND = {
      event: "经历",
      experience: "看过的",
      fact: "知道的事",
      hearsay: "听说的",
      belief: "我觉得",
      intention: "要做的事",
      semantic: "整理出来的",
      noted: "特意记下的",
      "public-note": "可聊的片段",
      "shared-note": "允许分享的片段",
      dream: "梦",
      "own-post": "自己发过的",
      pending: "惦记别人的事",
      date: "每年的日子",
      "day-summary": "那天的回顾",
      "week-summary": "那一周的回顾",
      "month-summary": "那个月的回顾"
    };
    var MIND_LEVEL = {
      clear: "记得清楚",
      vague: "只记得大概",
      tip: "要很强的线索才想得起"
    };
    var mindDay = (at) => {
      if (!at) return "时间未知";
      const d = new Date(at);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    };
    var AUDIENCE_OPTIONS = [
      { value: "all", label: "所有人可见" },
      { value: "friends", label: "好友可见" },
      { value: "selected", label: "部分好友可见" },
      { value: "excluded", label: "部分好友不可见" },
      { value: "self", label: "仅自己可见" }
    ];
    var AUDIENCE_LABEL = Object.fromEntries(AUDIENCE_OPTIONS.map((o) => [o.value, o.label]));
    var SOCIAL_KIND = { reply: "回复评论", comment: "评论", like: "点赞" };
    var PSEC_HEAD = /^【([^】\n]{1,30})】\s*$/;
    var PSEC_SUGGEST = ["你的样子", "性格", "打字习惯", "情绪是活的", "你的生活", "和管理员的关系", "绝对禁止"];
    var PSEC_COLORS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => "var(--ab-psec-" + n + ")");
    var psecSeq = 0;
    var psec = (title, text) => ({ k: ++psecSeq, title, text });
    var splitPersona = (body) => {
      const first = psec(null, "");
      const out = [first];
      let cur = first;
      let buf = [];
      const flush = () => {
        cur.text = buf.join("\n").replace(/^\n+/, "").replace(/\s+$/, "");
        buf = [];
      };
      for (const line of String(body || "").replace(/\r\n/g, "\n").split("\n")) {
        const m = PSEC_HEAD.exec(line.replace(/[\u200B-\u200D\uFEFF]/g, "").trim());
        if (m) {
          flush();
          cur = psec((m[1] || "").trim(), "");
          out.push(cur);
        } else {
          buf.push(line);
        }
      }
      flush();
      return out;
    };
    var joinPersona = (secs) => secs.map((s) => s.title === null ? s.text.trim() : "【" + (s.title.trim() || "未命名") + "】\n" + s.text.replace(/\s+$/, "")).filter(Boolean).join("\n\n");
    var autoRows = (text) => Math.min(22, Math.max(3, String(text || "").split("\n").length + 1));
    var fmtBytes = (n) => n >= 1024 ** 3 ? (n / 1024 ** 3).toFixed(2) + " GB" : (n / 1024 ** 2).toFixed(n >= 100 * 1024 ** 2 ? 0 : 1) + " MB";
    var fmtDur = (ms) => {
      const sec = Math.max(0, Math.round(ms / 1e3));
      return sec >= 60 ? Math.floor(sec / 60) + " 分 " + sec % 60 + " 秒" : sec + " 秒";
    };
    var isEnterSubmit = (e) => {
      const composing = Boolean(e.nativeEvent?.isComposing ?? e.isComposing);
      const keyCode = e.nativeEvent?.keyCode ?? e.keyCode;
      return e.key === "Enter" && !composing && keyCode !== 229;
    };

    // client/src/components/Primitives.tsx
    var import_react2 = __toESM(require("react"), 1);

    // client/src/lib/toastBus.ts
    var listeners = /* @__PURE__ */ new Set();
    var hosted = false;
    var current = null;
    var timer = null;
    var emit = () => {
      for (const fn of listeners) fn(current);
    };
    var AB_TOAST = {
      publish(text, kind) {
        const spoken = String(text || "");
        if (!spoken) return;
        current = { text: spoken, kind: kind || "" };
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          current = null;
          emit();
        }, 3200);
        emit();
      },
      clear() {
        current = null;
        if (timer) clearTimeout(timer);
        emit();
      },
      current: () => current,
      subscribe(fn) {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      claimHost() {
        hosted = true;
      },
      hosted: () => hosted
    };

    // client/src/lib/confirmBus.ts
    var state = null;
    var resolver = null;
    var listeners2 = /* @__PURE__ */ new Set();
    var emit2 = () => {
      for (const fn of listeners2) fn(state);
    };
    var AB_CONFIRM = {
      ask(question, opts = {}) {
        if (resolver) {
          const prev = resolver;
          resolver = null;
          prev(false);
        }
        state = {
          question,
          hint: opts.hint || "",
          confirmLabel: opts.confirmLabel || "继续",
          cancelLabel: opts.cancelLabel || "取消",
          options: opts.options || null
        };
        emit2();
        const { promise, resolve } = Promise.withResolvers();
        resolver = resolve;
        return promise;
      },
      answer(value) {
        const done = resolver;
        resolver = null;
        state = null;
        emit2();
        done?.(value);
      },
      current: () => state,
      subscribe(fn) {
        listeners2.add(fn);
        return () => {
          listeners2.delete(fn);
        };
      }
    };
    function useConfirm() {
      return { ask: (question, opts) => AB_CONFIRM.ask(question, opts), node: null };
    }

    // client/src/lib/navData.tsx
    var import_react = __toESM(require("react"), 1);

    // client/src/lib/platforms.ts
    var AUTH_LABELS = {
      "onebot-ws": "OneBot 网关",
      "bot-token": "Bot Token",
      qr: "扫码登录",
      webhook: "Webhook 回调",
      oauth: "OAuth 长连接",
      bridge: "标准 Bridge"
    };
    var STATE_LABELS = {
      connected: "已连接",
      connecting: "连接中",
      stopped: "未启动",
      paused: "已暂停",
      disconnected: "已断开",
      error: "异常"
    };
    var PLATFORM_CATALOG = [
      {
        id: "qq",
        label: "QQ",
        authType: "onebot-ws",
        badge: "OneBot v11 · 空间日记",
        configPath: "platforms.qq",
        configSection: "qq",
        navTarget: "platform:qq",
        description: "通过 OneBot v11 正向 WebSocket / HTTP 连接 QQ 网关（SnowLuma、NapCat、LLOneBot），集成空间日记与互动。",
        docsHint: "填写网关 WS/HTTP 地址与令牌，并在「QQ 空间」分栏管理日记与空间互动。",
        capPreview: ["文字与引用", "表情包/小黄脸", "语音条/戳一戳", "群管与 QQ 空间"],
        search: "QQ SnowLuma NapCat LLOneBot OneBot 网关 QQ空间 说说 日记"
      },
      {
        id: "telegram",
        label: "Telegram",
        authType: "bot-token",
        badge: "长轮询 Bot API",
        configPath: "platforms.telegram",
        configSection: "telegram",
        description: "长轮询 Bot API，免公网端口；支持私聊与群组文本、话题线程、引用回复及图片收发。",
        docsHint: "在 @BotFather 创建 Bot 后填写 Token 与白名单 ID。",
        capPreview: ["私聊与群组", "Markdown 与引用", "话题线程", "图片收发"],
        search: "Telegram TG 电报 BotFather Token 长轮询"
      },
      {
        id: "feishu",
        label: "飞书 / Lark",
        authType: "oauth",
        badge: "PBBP2 长连接 / Webhook",
        configPath: "platforms.feishu",
        configSection: "feishu",
        description: "优先使用飞书官方 WebSocket 长连接事件订阅（免公网 IP），支持私聊/群聊、引用回复、图片与文件收发。",
        docsHint: "在飞书开放平台创建企业自建应用，开启机器人并选择长连接或加密 Webhook。",
        capPreview: ["PBBP2 长连接", "引用与 Markdown", "图片/文件", "加密 Webhook"],
        search: "飞书 Lark Feishu PBBP2 AppID 长连接 字节 办公"
      },
      {
        id: "qqbot",
        label: "QQ 官方 Bot",
        authType: "oauth",
        badge: "Gateway / Ed25519",
        configPath: "platforms.qqbot",
        configSection: "qqbot",
        description: "接入腾讯开放平台 QQ 官方机器人，支持 WebSocket Gateway 长连接与 Ed25519 签名 Webhook，支持沙箱测试。",
        docsHint: "在 QQ 开放平台获取 AppID 与 ClientSecret，开启单聊/群 @ 机器人消息能力。",
        capPreview: ["C2C 与群 @", "Markdown 排版", "文件/图文", "Ed25519 验签"],
        search: "QQ 官方 Bot 腾讯开放平台 AppID Ed25519 Gateway"
      },
      {
        id: "dingtalk",
        label: "钉钉",
        authType: "oauth",
        badge: "Stream / Webhook",
        configPath: "platforms.dingtalk",
        configSection: "dingtalk",
        description: "接入钉钉企业内部机器人，优先采用官方 Stream Mode 长连接（免公网 IP）与 sessionWebhook 快速回复。",
        docsHint: "在钉钉开放平台创建应用机器人并开启 Stream 模式，填写 Client ID 与 Client Secret。",
        capPreview: ["Stream 长连接", "sessionWebhook", "Markdown 排版", "加签 Webhook"],
        search: "钉钉 DingTalk Stream ClientID 阿里 企业内部机器人"
      },
      {
        id: "wecom",
        label: "企业微信",
        authType: "webhook",
        badge: "AES Webhook / WS",
        configPath: "platforms.wecom",
        configSection: "wecom",
        description: "接入企业微信自建应用，支持 AES-256-CBC 加密 Webhook（含 GET echostr 核验）与可选 WebSocket 中继。",
        docsHint: "在企业微信管理后台创建应用并配置接收消息服务器（Token + EncodingAESKey）。",
        capPreview: ["AES-256-CBC 加密", "echostr 校验", "图片与文件", "可选 WS 中继"],
        search: "企业微信 WeCom CorpID AgentID EncodingAESKey Webhook 微信企业"
      },
      {
        id: "wechat-clawbot",
        label: "微信 ClawBot",
        authType: "qr",
        badge: "扫码登录 · iLink",
        configPath: "platforms.wechat-clawbot",
        configSection: "wechat-clawbot",
        description: "接入微信 ClawBot / iLink 个人微信号通道，支持面板直接扫码登录、0o600 本机凭据隔离与语音降级转码。",
        docsHint: "点击下方生成二维码，用微信扫码授权即可，无需公网域名。",
        capPreview: ["二维码扫码授权", "引用回复", "图片与文件", "语音降级/转码"],
        qrRoutes: {
          startPath: "/platforms/wechat-clawbot/qr/start",
          pollPath: "/platforms/wechat-clawbot/qr/poll",
          cancelPath: "/platforms/wechat-clawbot/qr/cancel",
          logoutPath: "/platforms/wechat-clawbot/qr/logout"
        },
        search: "微信 WeChat ClawBot iLink 扫码 二维码 个人微信"
      },
      {
        id: "bridge",
        label: "通用 Bridge",
        authType: "bridge",
        badge: "WS / HMAC-SHA256",
        configPath: "platforms.bridge",
        configSection: "bridge",
        description: "通过标准 JSON 协议接入任意外部消息网关（支持出站 WebSocket 客户端与 HMAC 防重放 Webhook + HTTP POST）。",
        docsHint: "适合接入自定义桥接服务或第三方协议网关，支持图文、引用、话题线程与文件。",
        capPreview: ["出站 WebSocket", "HMAC-SHA256 防重放", "图文与文件", "话题线程"],
        search: "Bridge 通用桥接 JSON Webhook WebSocket HMAC 自定义协议"
      }
    ];
    var CATALOG_MAP = new Map(PLATFORM_CATALOG.map((p) => [p.id, p]));
    function resolvePlatformMeta(id, st) {
      const base = CATALOG_MAP.get(id) || {
        id,
        label: id,
        authType: "custom",
        badge: "自定义通道",
        configPath: `platforms.${id}`,
        configSection: id,
        description: "",
        capPreview: [],
        search: id
      };
      const runtime = (st?.channels || []).find((c) => c.platform === id);
      return {
        ...base,
        ...runtime?.meta,
        label: runtime?.meta?.label || runtime?.label || base.label,
        badge: base.badge,
        capPreview: base.capPreview,
        search: base.search
      };
    }
    function asMap(v) {
      return v && typeof v === "object" && !Array.isArray(v) ? v : {};
    }
    function nonEmpty(v) {
      return typeof v === "string" && v.trim().length > 0;
    }
    function hasPlatformCredentials(cfg, id) {
      if (!cfg) return false;
      const platforms = asMap(cfg.platforms);
      const p = asMap(platforms[id]);
      if (id === "qq") {
        const snow = asMap(cfg.snowluma);
        return Boolean(
          nonEmpty(p.wsUrl) || nonEmpty(p.httpUrl) || nonEmpty(p.wsToken) || nonEmpty(p.httpToken) || p.wsTokenSet || p.httpTokenSet || nonEmpty(p.botQQ) || nonEmpty(snow.wsUrl) || nonEmpty(snow.httpUrl) || nonEmpty(snow.wsToken) || nonEmpty(snow.httpToken) || snow.wsTokenSet || snow.httpTokenSet || nonEmpty(cfg.botQQ)
        );
      }
      if (id === "telegram") return Boolean(nonEmpty(p.token) || p.tokenSet);
      if (id === "feishu") return Boolean(nonEmpty(p.appId) || nonEmpty(p.appSecret) || p.appSecretSet || p.encryptKeySet || p.verificationTokenSet);
      if (id === "qqbot") return Boolean(nonEmpty(p.appId) || nonEmpty(p.clientSecret) || p.clientSecretSet);
      if (id === "dingtalk") return Boolean(nonEmpty(p.clientId) || nonEmpty(p.clientSecret) || p.clientSecretSet);
      if (id === "wecom") return Boolean(nonEmpty(p.corpId) || nonEmpty(p.wsUrl) || p.secretSet || p.tokenSet || p.encodingAesKeySet);
      if (id === "wechat-clawbot") return Boolean(nonEmpty(p.botToken) || p.botTokenSet);
      if (id === "bridge") return Boolean(nonEmpty(p.wsUrl) || nonEmpty(p.httpPostUrl) || p.accessTokenSet || p.webhookSecretSet);
      return false;
    }
    function isPlatformAdded(cfg, st, id) {
      const ch = (st?.channels || []).find((c) => c.platform === id);
      if (ch && (ch.state === "connected" || ch.ready === true || Boolean(ch.login))) return true;
      if (id === "qq" && st?.onebot?.state === "connected") return true;
      const platforms = asMap(cfg?.platforms);
      const entry = asMap(platforms[id]);
      if (entry.enabled === true) return true;
      return hasPlatformCredentials(cfg, id);
    }
    function addedPlatformItems(cfg, st) {
      const fromCatalog = PLATFORM_CATALOG.filter((p) => isPlatformAdded(cfg, st, p.id));
      const extraIds = (st?.channels || []).map((c) => c.platform).filter((id) => !CATALOG_MAP.has(id) && isPlatformAdded(cfg, st, id));
      return [...fromCatalog, ...extraIds.map((id) => resolvePlatformMeta(id, st))];
    }
    function unaddedPlatformItems(cfg, st) {
      return PLATFORM_CATALOG.filter((p) => !isPlatformAdded(cfg, st, p.id));
    }
    var CLEARED_SAVE_FIELDS = {
      qq: { enabled: false, wsUrl: "", httpUrl: "", wsToken: null, httpToken: null, botQQ: "" },
      telegram: { enabled: false, token: null, ownerId: "", ownerQQ: "", allow: { private: [], groups: [] } },
      feishu: { enabled: false, appId: "", appSecret: null, encryptKey: null, verificationToken: null, ownerId: "", ownerQQ: "", allow: { private: [], groups: [] } },
      qqbot: { enabled: false, appId: "", clientSecret: null, ownerId: "", ownerQQ: "", allow: { private: [], groups: [] } },
      dingtalk: { enabled: false, clientId: "", clientSecret: null, robotCode: "", ownerId: "", ownerQQ: "", allow: { private: [], groups: [] } },
      wecom: { enabled: false, corpId: "", agentId: "", secret: null, token: null, encodingAesKey: null, wsUrl: "", ownerId: "", ownerQQ: "", allow: { private: [], groups: [] } },
      "wechat-clawbot": { enabled: false, botToken: null, ownerId: "", ownerQQ: "", allow: { private: [], groups: [] } },
      bridge: { enabled: false, wsUrl: "", httpPostUrl: "", accessToken: null, webhookSecret: null, ownerId: "", ownerQQ: "", allow: { private: [], groups: [] } }
    };
    var ADDED_DEFAULTS = {
      qq: { enabled: true },
      telegram: { enabled: true, apiBase: "https://api.telegram.org" },
      feishu: { enabled: true, mode: "ws", domain: "feishu" },
      qqbot: { enabled: true, mode: "ws", sandbox: false },
      dingtalk: { enabled: true, mode: "stream" },
      wecom: { enabled: true, mode: "webhook" },
      "wechat-clawbot": { enabled: true, apiBase: "https://ilinkai.weixin.qq.com", botType: "3" },
      bridge: { enabled: true, mode: "ws" }
    };
    function buildAddedPlatformDraft(draft, id) {
      const next = clone(draft);
      const platforms = next.platforms || {};
      const cur = platforms[id] || {};
      platforms[id] = { ...ADDED_DEFAULTS[id], ...cur, enabled: true };
      next.platforms = platforms;
      return next;
    }
    function restorePlatformDraft(draft, savedCfg, id) {
      const next = clone(draft);
      const platforms = next.platforms || {};
      const savedEntry = savedCfg?.platforms?.[id];
      if (savedEntry) platforms[id] = clone(savedEntry);
      else delete platforms[id];
      next.platforms = platforms;
      return next;
    }
    function buildClearedPlatformSavePatch(savedCfg, id) {
      const nextPlatforms = clone(savedCfg.platforms || {});
      const cur = nextPlatforms[id] && typeof nextPlatforms[id] === "object" ? nextPlatforms[id] : {};
      const cleared = CLEARED_SAVE_FIELDS[id] || { enabled: false, allow: { private: [], groups: [] } };
      nextPlatforms[id] = { ...cur, ...clone(cleared) };
      const patch = { platforms: nextPlatforms };
      if (id === "qq") {
        patch.botQQ = "";
        patch.snowluma = { ...savedCfg.snowluma, wsUrl: "", httpUrl: "", wsToken: null, httpToken: null };
      }
      return patch;
    }
    function webhookEndpointUrl(platformId) {
      const origin = typeof window !== "undefined" && window.location?.origin ? window.location.origin : "http://127.0.0.1";
      return `${origin}/kith/api/webhook/${encodeURIComponent(platformId)}`;
    }
    function platformNavId(id) {
      return `platform:${id}`;
    }
    function findChannelStatus(st, id) {
      return (st?.channels || []).find((c) => c.platform === id);
    }

    // client/src/lib/navData.tsx
    var NAV_GROUPS = [
      { id: "home", label: "概览", icon: "home", pages: [
        { id: "overview", label: "概览", search: "首页 状态 接收能力 转发 视频 用量 费用" }
      ] },
      { id: "mind", label: "心智与人格", icon: "mind", pages: [
        { id: "mind", label: "状态与日记", search: "她现在 心情 情绪 精力 困 饿 投喂 睡觉 叫醒 身体 念头与行动 内心 日记 生活日志 生活线索 持续关心 欲望 动力 犯懒 主动找 权限 申请" },
        { id: "memory", label: "记忆与知识", search: "记忆 梦 遗忘 隐私 私聊 保密 跨会话 分享 向量 精排 视觉记忆 短视频 关键帧 知识库 资料 笔记 Markdown scope 文件" },
        { id: "people", label: "关系", search: "人物 亲近 信任 喜欢 亲密 激情 承诺 老梗 群 关系星图 惦记 跨平台" },
        { id: "selfmind", label: "人格与自我", search: "人格卡 人设 头像 名字 小名 称呼 性格 特质 本来的样子 习惯 版本 退回 自我故事 价值观 爱好 影子模式" },
        { id: "mindsettings", label: "心智参数", search: "参数 记性 遗忘 改写 情绪 后台预算 时区 年龄 生日 思考深度 周末 午睡 小憩 作息 主动关心 生活线索 每日上限 破冰 熟人 B站 自主" }
      ] },
      { id: "platforms", label: "平台", icon: "puzzle", pages: [
        { id: "platforms", label: "平台总览", search: "QQ Telegram 飞书 QQ 官方 Bot 钉钉 企业微信 微信 ClawBot Bridge 多平台 添加 适配器 状态 能力" }
      ] },
      { id: "qq", label: "会话", icon: "chat", pages: [
        { id: "access", label: "权限与白名单", search: "白名单 管理员 群管 改资料 QQ 命令 好友申请 生图白名单 授权 通知" },
        { id: "group", label: "回复规则", search: "群聊 私聊 插话 连发 合并 转发 唤醒词 撤回 正在输入 去人机味 自检 霸总 套话" },
        { id: "model", label: "聊天模型", search: "AI 大模型 视觉 看图 图片 思考强度 长会话压缩" }
      ] },
      { id: "media", label: "创作与媒体", icon: "sparkles", pages: [
        { id: "audio", label: "语音与翻唱", modules: ["voice", "song"], search: "语音合成 TTS 说话 音色 Edge Breeze 豆包 火山 Fish Audio 语音识别 听语音 转文字 ASR 翻唱 唱歌 RVC 点歌" },
        { id: "visual", label: "视觉创作", modules: ["imagegen", "video", "stickers"], search: "生图 画图 图片 Codex 图库 自拍 生视频 MiniMax 海螺 HTTP ComfyUI 视频生成 视频理解 表情包 小黄脸 GIF 商城表情" },
        { id: "bili", label: "Bilibili", modules: ["bili"], search: "B站 哔哩哔哩 扫码 登录 BV 弹幕 截图 相册 群分享" }
      ] },
      { id: "system", label: "系统", icon: "settings", pages: [
        { id: "runtime", label: "安全与本地运行", search: "安全防护 SSRF 内网 联网搜索 读网页 SearXNG 远端管理 浏览器 侧边栏 本地小模型 一键安装 MLX Python 本地接口 脚本 FFmpeg SD SoVITS ComfyUI 运行环境 磁盘 占用 缓存 清理 卸载 uv venv" },
        { id: "extensions", label: "扩展与模块", search: "已安装 模块管理 模块库 插件 社区 下载 安装 外部模块 自己写 模板 安全模式" },
        { id: "backup", label: "备份与恢复", search: "换电脑 迁移 导入 导出 WebDAV Gitee 全新开养 重置心智 清空记忆" },
        { id: "logs", label: "日志", search: "诊断 报错" },
        { id: "about", label: "关于", search: "版本 更新 镜像 仓库 手册 许可 鸣谢 开源 检查新版本 升级 重启" }
      ] }
    ];
    var LEGACY_TAB_MAP = {
      now: { id: "mind", subTab: "now" },
      inner: { id: "mind", subTab: "inner" },
      mood: { id: "memory", subTab: "memory" },
      knowledge: { id: "memory", subTab: "knowledge" },
      persona: { id: "people" },
      character: { id: "selfmind" },
      voice: { id: "audio", subTab: "tts" },
      asr: { id: "audio", subTab: "asr" },
      song: { id: "audio", subTab: "song" },
      imagegen: { id: "visual", subTab: "imagegen" },
      video: { id: "visual", subTab: "video" },
      stickers: { id: "visual", subTab: "stickers" },
      security: { id: "runtime", subTab: "security" },
      browser: { id: "runtime", subTab: "security", section: "security-browser" },
      local: { id: "runtime", subTab: "local" },
      modules: { id: "extensions", subTab: "installed" },
      market: { id: "extensions", subTab: "market" },
      connect: { id: "platform:qq", subTab: "connect" },
      diary: { id: "platform:qq", subTab: "diary" }
    };
    function normalizeTabRoute(id, target) {
      const mapped = LEGACY_TAB_MAP[id];
      if (!mapped) return { id, target };
      const merged = {
        ...mapped.subTab ? { subTab: mapped.subTab } : {},
        ...mapped.section ? { section: mapped.section } : {},
        ...target
      };
      return { id: mapped.id, target: Object.keys(merged).length ? merged : void 0 };
    }
    var DEDUPED_MIND_SETTING_KEYS = /* @__PURE__ */ new Set([
      "memory.ownerEverydayExcerpts",
      "memory.embedModel",
      "memory.rerankModel",
      "memory.rerank",
      "memory.followup"
    ]);
    var TABS = NAV_GROUPS.flatMap((group) => group.pages.map((page) => ({ ...page, group: group.id })));
    var FIND_SECTIONS = {
      platforms: [["platforms-status", "平台状态", "QQ Telegram 飞书 适配器 能力 连接"]],
      overview: [["overview-logs", "最近日志", "近期报错 运行状态"]],
      connect: [["qq-workspace", "工作区与会话维护", "归档 重开 重置 搬家 目录 所有会话"], ["qq-endpoint", "QQ 网关配置", "WebSocket HTTP 令牌 OneBot 机器人号"]],
      access: [
        ["qq-allowlist", "私聊与群白名单", "加好友 接待 谁可以聊天 群号 QQ 号"],
        ["qq-draw-allow", "生图白名单", "画图权限 会话生图 谁能请求画图"],
        ["qq-owner", "管理员与私聊权限", "管理员 QQ号 给她自由 完整 受限 纯聊天 称呼"],
        ["qq-notices", "DSH 授权与通知", "审批 批准 提问 工作区"],
        ["qq-host-tools", "本机工具与发文件", "群里的本机工具 终端 文件 下载口 长任务 子智能体"],
        ["qq-profile", "改资料与名单", "头像 昵称 签名 好友申请 改白名单 外部模块权限"],
        ["qq-group-admin", "群管权限", "禁言 公告 踢人 群主 头衔"],
        ["qq-commands", "QQ 命令", "斜杠 命令列表"]
      ],
      group: [
        ["qq-wake", "群聊回应与唤醒词", "群聊必回 群里必回 引用 艾特 @ 别名 叫法 接话"],
        ["qq-secretary", "群聊秘书闸", "便宜模型 判断 接话 主模型"],
        ["qq-merge", "连发合并", "多条消息 等待 攒消息"],
        ["qq-history", "跨群阅读与会话上下文", "跨群 看别的群 历史 接上聊天 扩展线索"],
        ["qq-reply-output", "回复正文与超时", "思考 内心 外泄 回复防漏 严格正文 每段都发 回合时限 撤回 撤回消息 识趣回应 正在输入"],
        ["qq-humanize", "发前去人机味自检", "去人机味 人机味 女频 装深沉 霸总 套话 自检 改写 DeepSeek Flash 思考等级"],
        ["qq-interject", "群聊插话与限制", "主动接话 插嘴 频率 冷却 群限制"],
        ["qq-brakes", "安全刹车", "限速 互聊 防刷屏"],
        ["qq-group-overrides", "按群单独设置", "单独一个群 主动插话"],
        ["qq-title-filter", "按头衔不理", "机器人互聊 过滤 专属头衔"]
      ],
      model: [["qq-chat-models", "按会话选模型", "默认 私聊模型 群模型 单独切换 思考强度"], ["qq-model-speed", "模型列表与测速", "延迟 测试 可用模型"]],
      mind: [
        ["mind-feelings", "此刻的感受", "当前情绪 心情 感受 她现在"],
        ["mind-journal", "内心日记", "念头记录 深想记录 念头与行动"],
        ["mind-life-journal", "生活日志", "B站 饮食 梦境 画画 翻唱 念头 生活日志"],
        ["mind-threads", "持续关心的近况", "生活线索 主动关心 进展 跟进"],
        ["mind-wants", "她想要的", "愿望 基本需要 帮她放下"],
        ["mind-actions", "能做的事", "待行动 动力 主动行为"],
        ["mind-outreach", "主动找你", "主动联系 搭话 勿扰 熟人 破冰"],
        ["mind-grants", "权限申请", "批准 收回 授权"]
      ],
      memory: [
        ["memory-entries", "她记得的事", "经历 搜索记忆 记忆列表"],
        ["memory-privacy", "私聊隐私", "跨会话 片段 保护 保密 共享"],
        ["memory-vectors", "向量检索与精排", "embedding BGE-M3 rerank 精排 向量重算 相似 本地 离线"],
        ["memory-visual", "视觉记忆", "视觉记忆 看图 图片记忆 短视频 关键帧 空间配图 每日上限"],
        ["memory-chat-log", "聊天流水保留", "原话 保存几天 流水"],
        ["memory-dreams", "最近的梦", "做梦 睡眠 整理"],
        ["knowledge-files", "知识库文件", "资料 笔记 Markdown 知识 scope"]
      ],
      people: [["people-cross-platform", "跨平台身份关联", "QQ Telegram 合并 绑定码 解绑 交接"]],
      selfmind: [["self-persona", "人格卡与头像", "人设 头像 名字 小名 人格卡"], ["self-versions", "人格卡的版本", "回滚 还原 退回 人格历史"], ["self-traits", "性格（19 项）", "大五 气质 基线 影子模式"], ["self-versions-manage", "版本对比与清理", "删除 清理 对比 版本"]],
      diary: [["diary-write", "现在写日记", "立即发布 私密日记 写一篇"], ["diary-history", "日记发布历史", "写过的日记 说说 记录"], ["diary-rich", "图文日记与预览", "预览 配图 日记图片"], ["diary-archive", "按日期归档浏览图", "归档 图片目录"], ["diary-social", "空间互动", "说说 点赞 评论 回复 好友空间"]],
      audio: [
        ["voice-rvc", "语音条变声", "RVC 说话音色 翻唱音色 语音克隆"],
        ["song-effects", "翻唱效果", "混音 伴唱 人声 特征检索"],
        ["song-netease", "网易云音乐", "Cookie MUSIC_U 登录 版权"]
      ],
      visual: [
        ["image-fallbacks", "备用生图服务", "降级 后备"],
        ["image-appearance", "她的形象", "自拍 参考图 形象描述"],
        ["image-library", "她的画作", "图库 历史图片"],
        ["video-backend", "生视频后端", "MiniMax 海螺 自定义 HTTP 本地脚本 确认 扩写 自检"],
        ["video-understand", "视频理解管线", "字幕 ASR VLM 抽帧 缓存"]
      ],
      bili: [["bili-account", "Bilibili 扫码登录", "扫码 二维码 Cookie 暂停"], ["bili-settings", "B站分享与解析", "群分享 队列 弹幕 字幕 视觉"], ["bili-gallery", "B站截图相册", "封面 截图 分页"]],
      runtime: [
        ["security-remote", "远端管理", "反代 可信代理 主机名 外部访问"],
        ["security-download", "SSRF 防护", "内网 下载 安全策略"],
        ["security-web", "联网搜索与读网页", "联网搜索 读网页 web_search web_read SearXNG 热点 天气 查证"],
        ["security-browser", "DSH 侧边浏览器", "浏览器 侧边栏 Ego 共享 独立窗口"],
        ["mind-local-model", "本地小模型", "一键安装 本地念头 MLX Python"],
        ["local-ffmpeg", "FFmpeg 工具管理", "Apple Silicon 托管 安装 下载 探测"],
        ["local-interface", "本地接口", "脚本 模板 GPT-SoVITS SD ComfyUI 本地服务"],
        ["runtime-base", "共享底座与空间总览", "Python uv FFmpeg Rubber Band 磁盘 占用 模型 搬迁"],
        ["runtime-venvs", "托管运行环境", "venv 虚拟环境 检查 修复 卸载 mind imagegen song voice"],
        ["runtime-caches", "缓存与临时文件", "uv hf 下载 缓存 清理 释放空间"]
      ],
      extensions: [["modules-simulate", "模拟测试", "扩展模块 接线 工具调试"], ["modules-create", "新建一个模块", "自定义 模板 插件"]],
      backup: [
        ["backup-cloud", "云备份", "WebDAV Gitee 自动 定时"],
        ["backup-restore", "从备份恢复", "导入 换电脑 还原"],
        ["backup-mind-reset", "全新开养", "重置心智 清空记忆 重新开始 快照"]
      ]
    };
    function sectionSubTabFor(pageId, section) {
      if (pageId === "mind") return section === "mind-feelings" || section === "mood-history" ? "now" : "inner";
      if (pageId === "memory") return section.startsWith("knowledge-") ? "knowledge" : "memory";
      if (pageId === "audio") return section.startsWith("song-") ? "song" : section.startsWith("asr-") ? "asr" : "tts";
      if (pageId === "visual") return section.startsWith("video-") ? "video" : section.startsWith("stickers-") ? "stickers" : "imagegen";
      if (pageId === "runtime") {
        if (section === "mind-local-model") return "localModel";
        if (section.startsWith("local-")) return "local";
        if (section.startsWith("runtime-")) return "env";
        return "security";
      }
      if (pageId === "extensions") return section.startsWith("market-") ? "market" : "installed";
      return void 0;
    }
    function availableSubTabsFor(pageId, st) {
      if (pageId === "mind") return ["now", "inner"];
      if (pageId === "memory") return ["memory", "knowledge"];
      if (pageId === "audio") {
        return [...modOn(st, "voice") ? ["tts", "asr"] : [], ...modOn(st, "song") ? ["song"] : []];
      }
      if (pageId === "visual") {
        return [
          ...modOn(st, "imagegen") ? ["imagegen"] : [],
          ...modOn(st, "video") ? ["video"] : [],
          ...modOn(st, "stickers") ? ["stickers"] : []
        ];
      }
      if (pageId === "runtime") return ["security", "localModel", "local", "env"];
      if (pageId === "extensions") return ["installed", "market"];
      return null;
    }
    function resolveHubSubTab(pageId, st, candidates = []) {
      const avail = availableSubTabsFor(pageId, st);
      if (!avail) return void 0;
      for (const cand of candidates) {
        if (cand && avail.includes(cand)) return cand;
      }
      return avail[0] || "";
    }
    function visibleSectionsFor(pageId, st, subTab) {
      return (FIND_SECTIONS[pageId] || []).filter(([section]) => {
        if (section === "qq-group-admin") return modOn(st, "group-admin");
        if (section.startsWith("diary-")) return modOn(st, section === "diary-social" ? "qzone-social" : "diary");
        if (section.startsWith("voice-") && !modOn(st, "voice")) return false;
        if (section.startsWith("song-") && !modOn(st, "song")) return false;
        if (section.startsWith("image-") && !modOn(st, "imagegen")) return false;
        if (section.startsWith("video-") && !modOn(st, "video")) return false;
        if (subTab !== void 0) {
          const ownerSubTab = sectionSubTabFor(pageId, section);
          if (ownerSubTab !== void 0 && ownerSubTab !== subTab) return false;
        }
        return true;
      });
    }
    var ICONS = {
      home: "M3 10.5 12 3l9 7.5M5.5 9v11.5h13V9M10 20.5v-6h4v6",
      mind: "M12 12.5a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5zM4.5 20.5c.9-3.6 3.9-5.5 7.5-5.5s6.6 1.9 7.5 5.5",
      chat: "M20.5 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.4A8 8 0 1 1 20.5 11.5zM9 11.5h6",
      sparkles: "M12 2.5 14.4 9.6 21.5 12l-7.1 2.4L12 21.5l-2.4-7.1L2.5 12l7.1-2.4zM19 3v4m-2-2h4",
      settings: "M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M15 5v4M9 10v4M17 15v4",
      puzzle: "M4 4h6.5v2a1.5 1.5 0 0 0 3 0V4H20v6.5h-2a1.5 1.5 0 0 0 0 3h2V20h-6.5v-2a1.5 1.5 0 0 0-3 0v2H4v-6.5h2a1.5 1.5 0 0 0 0-3H4Z",
      find: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-5-5",
      next: "M5 12h14m-6-6 6 6-6 6",
      chevron: "m7 10 5 5 5-5",
      close: "m6 6 12 12M18 6 6 18",
      image: "M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01",
      mic: "M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6",
      forward: "M4 5h16v12H9l-5 3zM8 9h8M8 13h5",
      video: "M4 5h16v14H4zM10 9l5 3-5 3z",
      lock: "M5 10h14v10H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v2",
      memory: "M5 4h11a3 3 0 0 1 3 3v13H6a2 2 0 0 1 0-4h13M5 18V6a2 2 0 0 1 2-2m2 5h6",
      pulse: "M3 12h5l2.5-6 3 12 2.5-6H21",
      bolt: "M13.5 2.5 5 14h6l-.5 7.5L19 10h-6z",
      moon: "M20.4 15.3A8.8 8.8 0 0 1 8.7 3.6 9 9 0 1 0 20.4 15.3z",
      meal: "M4 11h16a8 8 0 0 1-16 0zm4 8h8M9 8V4m6 4V3"
    };
    var ICON_COMPONENTS = {
      mind: "IconThinkOutlineRegular",
      sparkles: "IconSparkleRegular",
      settings: "IconSettingsOutlineRegular",
      puzzle: "IconPluginPinwheelOutlineRegular",
      find: "IconSearchOutlineRegular",
      next: "IconChevronRightOutlineRegular",
      chevron: "IconChevronDownOutlineRegular",
      close: "IconCloseOutlineRegular",
      mic: "IconMicrophoneOutlineRegular",
      video: "IconPlayOutlineRegular",
      lock: "IconShieldOutlineRegular",
      memory: "IconDatabaseOutlineRegular",
      pulse: "IconGaugeOutlineRegular",
      bolt: "IconEnhanceOutlineRegular",
      moon: "IconDarkOutlineRegular"
    };
    var modOn = (st, id) => (st?.modules || []).some((m) => m.id === id && Boolean(m.running));
    var visibleTabs = (st, cfg) => {
      const base = TABS.filter((tab) => !tab.modules || tab.modules.some((id) => modOn(st, id)));
      const added = addedPlatformItems(cfg ?? st?.config, st).map((p) => ({
        id: platformNavId(p.id),
        label: p.label,
        group: "platforms",
        platformId: p.id,
        search: [p.label, p.badge, p.description, p.search].filter(Boolean).join(" ")
      }));
      return [...base, ...added];
    };
    var navIcon = (name) => {
      const p = primitives();
      const iconKey = ICON_COMPONENTS[name];
      const component = iconKey && p ? Reflect.get(p, iconKey) : void 0;
      if (typeof component === "function") {
        return import_react.default.createElement(component, { className: "ab-icon" });
      }
      return /* @__PURE__ */ import_react.default.createElement("svg", { className: "ab-icon", viewBox: "0 0 24 24", "aria-hidden": true }, /* @__PURE__ */ import_react.default.createElement("path", { d: ICONS[name] || name }));
    };
    var unsavedDot = () => /* @__PURE__ */ import_react.default.createElement("i", { className: "ab-unsaved-dot", title: "有未保存的设置" });
    var pageNavId = (group, rail) => (rail ? "ab-rail-pages-" : "ab-stage-pages-") + group.id;
    var moduleSearchText = (m) => [m.description, ...(m.settings || []).flatMap((s) => [s.label, s.key, s.hint])].filter(Boolean).join(" ");

    // client/src/components/Primitives.tsx
    var fallbackIdSeq = 0;
    function useSafeId() {
      const reactWithId = import_react2.default;
      if (typeof reactWithId.useId === "function") return reactWithId.useId();
      const ref = (0, import_react2.useRef)(null);
      if (!ref.current) ref.current = "ab-u-" + ++fallbackIdSeq;
      return ref.current;
    }
    function Btn({ kind, small, onClick, disabled, children, title, expanded, controls }) {
      const [busy, setBusy] = (0, import_react2.useState)(false);
      const run = async (e) => {
        if (!onClick) return;
        setBusy(true);
        try {
          await onClick(e);
        } finally {
          setBusy(false);
        }
      };
      const p = primitives();
      return /* @__PURE__ */ import_react2.default.createElement(
        p.Button,
        {
          variant: kind === "primary" ? "primary" : kind === "ghost" ? "ghost" : "outline",
          size: small ? "sm" : "md",
          className: kind === "danger" ? "ab-danger" : void 0,
          title,
          disabled: disabled || busy,
          "aria-expanded": expanded,
          "aria-controls": controls,
          onClick: run
        },
        busy ? [/* @__PURE__ */ import_react2.default.createElement("i", { key: "s", className: "ab-spin" }), " 处理中"] : children
      );
    }
    function Switch({ on, onChange, disabled, title, label }) {
      const p = primitives();
      return /* @__PURE__ */ import_react2.default.createElement(p.Switch, { checked: !!on, onChange, label: label || title || "开关", disabled: !!disabled, title });
    }
    function Card({ title, desc, icon, right, children, className, fold, section, id, onToggle, collapseAtEnd }) {
      if (fold) {
        return /* @__PURE__ */ import_react2.default.createElement("details", { className: cx("ab-card ab-fold", className), id: id ?? "ab-section-" + fold, onToggle }, /* @__PURE__ */ import_react2.default.createElement("summary", { className: "ab-fold-summary" }, navIcon("chevron"), /* @__PURE__ */ import_react2.default.createElement("span", null, icon, title)), /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-fold-body" }, right ? /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-card-head" }, right) : null, desc ? /* @__PURE__ */ import_react2.default.createElement("p", { className: "ab-desc" }, desc) : null, children, collapseAtEnd ? /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-fold-footer" }, /* @__PURE__ */ import_react2.default.createElement(
          Btn,
          {
            small: true,
            kind: "ghost",
            onClick: (e) => {
              const target = e?.currentTarget;
              const card = target?.closest("details");
              const summary = card?.querySelector("summary");
              if (card) card.open = false;
              summary?.focus({ preventScroll: true });
              summary?.scrollIntoView({ block: "nearest" });
            }
          },
          "收起"
        )) : null));
      }
      return /* @__PURE__ */ import_react2.default.createElement(
        "div",
        {
          className: cx("ab-card", section && "ab-anchor", className),
          id: id ?? (section ? "ab-section-" + section : void 0),
          tabIndex: section ? -1 : void 0
        },
        title ? /* @__PURE__ */ import_react2.default.createElement("div", { className: cx("ab-card-head", Boolean(desc) && "with-desc") }, /* @__PURE__ */ import_react2.default.createElement("h3", null, icon || null, title), right || null) : null,
        desc ? /* @__PURE__ */ import_react2.default.createElement("p", { className: "ab-desc" }, desc) : null,
        children
      );
    }
    function Row({ label, hint, details, className, children, error }) {
      const id = useSafeId();
      const hintId = hint ? id + "-hint" : "";
      const errId = error ? id + "-err" : "";
      const described = [hintId, errId].filter(Boolean).join(" ") || void 0;
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: cx("ab-row", className, error && "ab-row-error"), role: "group", "aria-labelledby": id, "aria-describedby": described }, /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-label" }, /* @__PURE__ */ import_react2.default.createElement("b", { id }, label), hint ? /* @__PURE__ */ import_react2.default.createElement("small", { id: hintId }, hint) : null, details), /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-ctl" }, children, error ? /* @__PURE__ */ import_react2.default.createElement("small", { id: errId, className: "ab-row-err", role: "alert" }, error) : null));
    }
    var nextSelectId = 0;
    function Select({ value, options, onChange, placeholder, width, ariaLabel, disabled }) {
      const [open, setOpen] = (0, import_react2.useState)(false);
      const [act, setAct] = (0, import_react2.useState)(-1);
      const ref = (0, import_react2.useRef)(null);
      const listId = (0, import_react2.useRef)(null);
      if (!listId.current) listId.current = "ab-sel-list-" + ++nextSelectId;
      const cur = options.find((o) => o.value === value);
      (0, import_react2.useEffect)(() => {
        if (!open) return;
        const close = (e) => {
          if (ref.current && !ref.current.contains(e.target)) setOpen(false);
        };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
      }, [open]);
      const pick = (o) => {
        if (!disabled) onChange(o.value);
        setOpen(false);
      };
      const openAt = () => {
        setOpen(true);
        setAct(Math.max(0, cur ? options.indexOf(cur) : -1));
      };
      const onKey = (e) => {
        if (e.key === "Escape") {
          setOpen(false);
          return;
        }
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          if (!open) return openAt();
          if (!options.length) return;
          setAct((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
        }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const hit = options[act];
          if (open && hit) pick(hit);
          else openAt();
        }
      };
      let lastGroup = null;
      const items = [];
      options.forEach((o, i) => {
        if (o.group && o.group !== lastGroup) items.push(/* @__PURE__ */ import_react2.default.createElement("div", { key: "g" + i, className: "ab-sel-group" }, o.group));
        lastGroup = o.group || lastGroup;
        items.push(
          /* @__PURE__ */ import_react2.default.createElement(
            "div",
            {
              key: "o" + i,
              id: listId.current + "-" + i,
              role: "option",
              "aria-selected": o.value === value,
              className: cx("ab-sel-opt", o.value === value && "on", i === act && "act"),
              onMouseEnter: () => setAct(i),
              onMouseDown: (e) => e.preventDefault(),
              onClick: () => pick(o)
            },
            /* @__PURE__ */ import_react2.default.createElement("span", { className: "ck" }, o.value === value ? "✓" : ""),
            /* @__PURE__ */ import_react2.default.createElement("span", { className: "tx" }, o.label, o.desc ? /* @__PURE__ */ import_react2.default.createElement("span", { className: "ds" }, o.desc) : null)
          )
        );
      });
      return /* @__PURE__ */ import_react2.default.createElement(
        "div",
        {
          className: cx("ab-sel", open && "open"),
          ref,
          style: width ? { width, minWidth: 0 } : void 0,
          onBlur: (e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
          }
        },
        /* @__PURE__ */ import_react2.default.createElement(
          "button",
          {
            type: "button",
            role: "combobox",
            className: "ab-sel-btn",
            disabled,
            onClick: () => open ? setOpen(false) : openAt(),
            onKeyDown: onKey,
            "aria-label": ariaLabel,
            "aria-haspopup": "listbox",
            "aria-expanded": open,
            "aria-controls": open ? listId.current : void 0,
            "aria-activedescendant": open && act >= 0 ? listId.current + "-" + act : void 0
          },
          /* @__PURE__ */ import_react2.default.createElement("span", { className: "v" }, cur ? cur.label : /* @__PURE__ */ import_react2.default.createElement("span", { className: "ab-muted" }, placeholder || "请选择")),
          /* @__PURE__ */ import_react2.default.createElement("svg", { className: "chev", width: 12, height: 12, viewBox: "0 0 12 12", fill: "none", stroke: "currentColor", strokeWidth: 1.8 }, /* @__PURE__ */ import_react2.default.createElement("path", { d: "M3 4.5 6 7.5 9 4.5" }))
        ),
        open ? /* @__PURE__ */ import_react2.default.createElement("div", { id: listId.current, className: "ab-sel-pop", role: "listbox", "aria-label": ariaLabel }, items) : null
      );
    }
    function Choices({ value, options, onChange }) {
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-choices", role: "radiogroup" }, options.map((o) => /* @__PURE__ */ import_react2.default.createElement(
        "button",
        {
          key: String(o.value),
          type: "button",
          role: "radio",
          "aria-checked": o.value === value,
          className: cx("ab-choice", o.value === value && "on"),
          onClick: () => onChange(o.value)
        },
        /* @__PURE__ */ import_react2.default.createElement("b", null, o.icon || null, o.label),
        o.desc ? /* @__PURE__ */ import_react2.default.createElement("small", null, o.desc) : null
      )));
    }
    var fieldSeq = 0;
    var fieldAnnouncer = { el: null, timer: null };
    function announceFieldError(text) {
      const doc = typeof document !== "undefined" ? document : null;
      if (!doc) return;
      if (!fieldAnnouncer.el) {
        const box = doc.createElement("div");
        box.setAttribute("aria-live", "polite");
        box.className = "ab-sr";
        doc.body.append(box);
        fieldAnnouncer.el = box;
      }
      if (fieldAnnouncer.timer) clearTimeout(fieldAnnouncer.timer);
      fieldAnnouncer.el.textContent = "";
      fieldAnnouncer.timer = setTimeout(() => {
        if (fieldAnnouncer.el) fieldAnnouncer.el.textContent = text;
      }, 500);
    }
    function Field({ label, hint, error, textarea, rows = 4, value, onChange, placeholder, disabled, readOnly, secret, id, inputMode, autoComplete, onBlur }) {
      const auto = useSafeId();
      const fid = id || "ab-field-" + ++fieldSeq + "-" + String(auto).replace(/[^a-zA-Z0-9_-]/g, "");
      const errId = fid + "-err";
      const hintId = fid + "-hint";
      const inputRef = (0, import_react2.useRef)(null);
      const areaRef = (0, import_react2.useRef)(null);
      const [shown, setShown] = (0, import_react2.useState)(false);
      (0, import_react2.useEffect)(() => {
        const el = textarea ? areaRef.current : inputRef.current;
        if (!el) return;
        const sync = (announce) => {
          const invalid = Boolean(el.matches?.(":user-invalid") || error);
          setShown(invalid);
          const ids = [hint ? hintId : "", invalid ? errId : ""].filter(Boolean).join(" ");
          if (ids) el.setAttribute("aria-describedby", ids);
          else el.removeAttribute("aria-describedby");
          if (invalid) {
            el.setAttribute("aria-invalid", "true");
            if (announce) announceFieldError((label ? label + "：" : "") + (error || "这项没填对"));
          } else {
            el.setAttribute("aria-invalid", "false");
          }
        };
        const onLeave = () => sync(true);
        const onInput = () => sync(false);
        el.addEventListener("blur", onLeave, true);
        el.addEventListener("change", onLeave, true);
        el.addEventListener("input", onInput);
        sync(false);
        return () => {
          el.removeEventListener("blur", onLeave, true);
          el.removeEventListener("change", onLeave, true);
          el.removeEventListener("input", onInput);
        };
      }, [error, hint, label, textarea]);
      const common = {
        id: fid,
        value: value ?? "",
        placeholder,
        disabled,
        readOnly,
        "aria-invalid": shown ? "true" : "false",
        "data-error": errId,
        inputMode,
        autoComplete,
        onBlur,
        onChange: (e) => onChange && onChange(e.target.value)
      };
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: cx("ab-field", shown && "bad") }, label ? /* @__PURE__ */ import_react2.default.createElement("label", { htmlFor: fid }, label) : null, textarea ? /* @__PURE__ */ import_react2.default.createElement("textarea", { ...common, ref: areaRef, rows, className: "ab-textarea" }) : /* @__PURE__ */ import_react2.default.createElement("input", { ...common, ref: inputRef, type: secret ? "password" : "text", className: "ab-input" }), hint ? /* @__PURE__ */ import_react2.default.createElement("small", { id: hintId, className: "ab-field-hint" }, hint) : null, /* @__PURE__ */ import_react2.default.createElement("small", { id: errId, className: "ab-field-error" }, error || ""));
    }
    function SaveBar({ state: state2 = "dirty", onSave, onReset, saving, isMac, note }) {
      if (state2 === "saved") {
        return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-savebar saved", role: "status" }, /* @__PURE__ */ import_react2.default.createElement("span", { className: "ab-savebar-dot ok", "aria-hidden": true }), /* @__PURE__ */ import_react2.default.createElement("span", { className: "msg" }, note || "已保存"));
      }
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-savebar", role: "status" }, /* @__PURE__ */ import_react2.default.createElement("span", { className: "ab-savebar-dot", "aria-hidden": true }), /* @__PURE__ */ import_react2.default.createElement("span", { className: "msg" }, note || "有改动还没保存"), /* @__PURE__ */ import_react2.default.createElement("kbd", { className: "ab-kbd" }, isMac ? "⌘ S" : "Ctrl S"), /* @__PURE__ */ import_react2.default.createElement(Btn, { kind: "ghost", disabled: saving, onClick: onReset }, "撤销"), /* @__PURE__ */ import_react2.default.createElement(Btn, { kind: "primary", disabled: saving, onClick: onSave }, saving ? "保存中…" : "保存设置"));
    }
    function Range({ value, min, max, step, onChange, fmt }) {
      const cur = value ?? min;
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-range" }, /* @__PURE__ */ import_react2.default.createElement(
        "input",
        {
          type: "range",
          min,
          max,
          step: step || 1,
          value: cur,
          onChange: (e) => onChange(Number(e.target.value))
        }
      ), /* @__PURE__ */ import_react2.default.createElement("span", { className: "val" }, fmt ? fmt(cur) : cur));
    }
    function Meter({ label, value, hint, warn, compact, icon }) {
      const pctv = Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100);
      if (compact) {
        return /* @__PURE__ */ import_react2.default.createElement("div", { className: cx("ab-vital", warn && "warn") }, /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-vital-label" }, navIcon(icon || "pulse"), /* @__PURE__ */ import_react2.default.createElement("b", null, label), /* @__PURE__ */ import_react2.default.createElement("span", null, pctv + "%")), /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-vital-meter", role: "meter", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pctv }, /* @__PURE__ */ import_react2.default.createElement("i", { style: { width: pctv + "%" } })));
      }
      return /* @__PURE__ */ import_react2.default.createElement(Row, { label, hint }, /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-trait-ctl" }, /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-mood ab-flex-1" }, /* @__PURE__ */ import_react2.default.createElement("i", { style: { width: Math.max(3, pctv) + "%", background: warn ? "var(--ab-warn)" : void 0 } })), /* @__PURE__ */ import_react2.default.createElement("span", { className: "ab-muted ab-small" }, pctv + "%")));
    }
    function Seg({ value, options, onChange, disabled }) {
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-seg" + (disabled ? " off" : "") }, options.map((o) => /* @__PURE__ */ import_react2.default.createElement(
        "button",
        {
          key: String(o.value),
          type: "button",
          className: value === o.value ? "on" : "",
          "aria-pressed": value === o.value,
          disabled: !!disabled,
          onClick: () => {
            if (!disabled) onChange(o.value);
          }
        },
        o.label
      )));
    }
    function ListArea({ value, onChange, placeholder, numbers }) {
      const parse = (t) => t.split(numbers ? /[\n,，;；\s]+/ : /[\n,，;；]+/).map((s) => s.trim()).filter(Boolean);
      const [text, setText] = (0, import_react2.useState)(value.join("\n"));
      const invalidOf = (items) => numbers ? items.filter((x) => !/^\d{4,15}$/.test(x)) : [];
      const bad = invalidOf(parse(text));
      const external = value.join("\n");
      const lastExternal = (0, import_react2.useRef)(external);
      (0, import_react2.useEffect)(() => {
        if (external === lastExternal.current) return;
        lastExternal.current = external;
        if (!invalidOf(parse(text)).length) setText(external);
      }, [external]);
      const commit = (next, { blur = false } = {}) => {
        const items = parse(next);
        const wrong = invalidOf(items);
        onChange(items.filter((x) => !wrong.includes(x)));
        if (blur && !wrong.length) setText(items.join("\n"));
      };
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-listarea" }, /* @__PURE__ */ import_react2.default.createElement(
        "textarea",
        {
          className: cx("ab-textarea ab-listarea-input", bad.length > 0 && "bad"),
          placeholder,
          value: text,
          "aria-invalid": bad.length ? "true" : "false",
          onChange: (e) => {
            setText(e.target.value);
            commit(e.target.value);
          },
          onBlur: () => commit(text, { blur: true })
        }
      ), bad.length ? /* @__PURE__ */ import_react2.default.createElement("small", { className: "ab-row-err", role: "alert" }, "这些不是有效号码，已跳过：" + bad.join("、")) : null);
    }
    function ConfirmInline({ question, hint, confirmLabel = "继续", onConfirm, onCancel, children, tone = "danger", triggerKind }) {
      const [open, setOpen] = (0, import_react2.useState)(false);
      const yesRef = (0, import_react2.useRef)(null);
      (0, import_react2.useEffect)(() => {
        if (!open) return;
        yesRef.current?.focus();
        const onKey = (e) => {
          if (e.key === "Escape") {
            setOpen(false);
            onCancel?.();
          }
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
      }, [open]);
      if (!open) {
        return /* @__PURE__ */ import_react2.default.createElement("span", { className: "ab-confirm" }, /* @__PURE__ */ import_react2.default.createElement(Btn, { small: true, kind: triggerKind ?? (tone === "danger" ? "ghost" : "primary"), onClick: () => setOpen(true) }, children));
      }
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-confirm ab-confirm-open", role: "group", "aria-label": question }, /* @__PURE__ */ import_react2.default.createElement("b", null, question), hint ? /* @__PURE__ */ import_react2.default.createElement("small", null, hint) : null, /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-confirm-actions" }, /* @__PURE__ */ import_react2.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        setOpen(false);
        onCancel?.();
      } }, "取消"), /* @__PURE__ */ import_react2.default.createElement("span", { ref: yesRef, tabIndex: -1, className: "ab-confirm-focus" }, /* @__PURE__ */ import_react2.default.createElement(Btn, { small: true, kind: "primary", onClick: () => {
        setOpen(false);
        onConfirm?.();
      } }, confirmLabel))));
    }
    function GlobalConfirmHost() {
      const [state2, setState] = (0, import_react2.useState)(AB_CONFIRM.current());
      const dialogRef = (0, import_react2.useRef)(null);
      const firstRef = (0, import_react2.useRef)(null);
      const pressedOutsideRef = (0, import_react2.useRef)(false);
      const titleId = useSafeId() + "-confirm-title";
      (0, import_react2.useEffect)(() => AB_CONFIRM.subscribe(setState), []);
      (0, import_react2.useEffect)(() => {
        const dialog = dialogRef.current;
        if (!state2) return;
        if (dialog && typeof dialog.showModal === "function" && !dialog.open) {
          try {
            dialog.showModal();
          } catch {
          }
        } else if (dialog && !dialog.open) {
          dialog.setAttribute("open", "");
        }
        const targetBtn = firstRef.current?.querySelector("button");
        (targetBtn || firstRef.current)?.focus();
        return () => {
          if (dialog && typeof dialog.close === "function" && dialog.open) {
            try {
              dialog.close();
            } catch {
            }
          } else if (dialog) {
            dialog.removeAttribute("open");
          }
        };
      }, [state2]);
      if (!state2) return null;
      const dismissValue = state2.options ? null : false;
      return /* @__PURE__ */ import_react2.default.createElement(
        "dialog",
        {
          ref: dialogRef,
          className: "ab-confirm-sheet",
          "aria-labelledby": titleId,
          onCancel: (e) => {
            e.preventDefault();
            AB_CONFIRM.answer(dismissValue);
          },
          onKeyDown: (e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              AB_CONFIRM.answer(dismissValue);
            }
          },
          onPointerDown: (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            pressedOutsideRef.current = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
          },
          onPointerUp: (e) => {
            if (!pressedOutsideRef.current) return;
            pressedOutsideRef.current = false;
            const rect = e.currentTarget.getBoundingClientRect();
            if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
              AB_CONFIRM.answer(dismissValue);
            }
          }
        },
        /* @__PURE__ */ import_react2.default.createElement("h2", { id: titleId, className: "ab-confirm-title" }, state2.question),
        state2.hint ? /* @__PURE__ */ import_react2.default.createElement("small", null, state2.hint) : null,
        /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-confirm-actions" }, /* @__PURE__ */ import_react2.default.createElement("span", { ref: state2.options ? void 0 : firstRef, tabIndex: -1, className: "ab-confirm-focus" }, /* @__PURE__ */ import_react2.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => AB_CONFIRM.answer(dismissValue) }, state2.cancelLabel)), state2.options ? state2.options.map((o, i) => /* @__PURE__ */ import_react2.default.createElement("span", { key: String(o.value), ref: i === 0 ? firstRef : void 0, tabIndex: -1, className: "ab-confirm-focus" }, /* @__PURE__ */ import_react2.default.createElement(Btn, { small: true, kind: i === 0 ? "primary" : "ghost", onClick: () => AB_CONFIRM.answer(o.value) }, o.label))) : /* @__PURE__ */ import_react2.default.createElement(Btn, { small: true, kind: "primary", onClick: () => AB_CONFIRM.answer(true) }, state2.confirmLabel))
      );
    }
    function Toaster() {
      const [msg, setMsg] = (0, import_react2.useState)(AB_TOAST.current());
      (0, import_react2.useEffect)(() => {
        AB_TOAST.claimHost();
        return AB_TOAST.subscribe(setMsg);
      }, []);
      if (!msg) return null;
      const p = primitives();
      return /* @__PURE__ */ import_react2.default.createElement("div", { className: "ab-toaster" }, /* @__PURE__ */ import_react2.default.createElement(
        p.Toast,
        {
          key: msg.kind + ":" + msg.text,
          text: msg.text,
          tone: msg.kind === "ok" ? "success" : msg.kind === "err" ? "danger" : void 0,
          holdMs: 2200,
          onDone: () => AB_TOAST.clear()
        }
      ));
    }
    function AiButton({ onClick, empty }) {
      const [busy, setBusy] = (0, import_react2.useState)(false);
      return /* @__PURE__ */ import_react2.default.createElement(
        "button",
        {
          type: "button",
          className: "ab-aibtn",
          disabled: busy,
          title: empty ? "让 AI 按这一节的标题先写一版" : "让 AI 把这一节改得更具体、更像真人",
          onClick: async () => {
            setBusy(true);
            try {
              await onClick();
            } finally {
              setBusy(false);
            }
          }
        },
        busy ? /* @__PURE__ */ import_react2.default.createElement("i", { className: "ab-spin" }) : navIcon("M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"),
        /* @__PURE__ */ import_react2.default.createElement("span", null, busy ? "润色中" : empty ? "AI 写一版" : "AI 润色")
      );
    }

    // client/src/components/FormKit.tsx
    function notify(toast, result, fallback = "好了") {
      const ok = Boolean(result && result.ok);
      toast(result && result.message || (ok ? fallback : "没成功"), ok ? "ok" : "err");
      return ok;
    }
    function secretPlaceholder(saved, { savedText = "已保存（不改就留空）", fallback = "没有就留空" } = {}) {
      return saved ? savedText : fallback;
    }
    var strVal = (v) => v == null ? "" : String(v);
    var numInputVal = (v) => typeof v === "number" || typeof v === "string" ? v : "";
    var strList = (v) => Array.isArray(v) ? v.map(String) : [];
    function useField(draft, setDraft) {
      return {
        sw: (path, extra) => /* @__PURE__ */ import_react3.default.createElement(Switch, { on: !!getPath(draft, path), onChange: (v) => setDraft(setPath(draft, path, v)), ...extra || {} }),
        text: (path, props) => /* @__PURE__ */ import_react3.default.createElement(
          "input",
          {
            className: cx("ab-input", props && props.size),
            value: strVal(getPath(draft, path)),
            placeholder: props && props.placeholder,
            type: props && props.type || "text",
            onChange: (e) => setDraft(setPath(draft, path, e.target.value))
          }
        ),
        secret: (path, props = {}) => /* @__PURE__ */ import_react3.default.createElement(
          "input",
          {
            className: cx("ab-input", props.size),
            type: "password",
            name: path,
            autoComplete: "new-password",
            value: strVal(getPath(draft, path)),
            placeholder: secretPlaceholder(getPath(draft, path + "Set"), props),
            onChange: (e) => setDraft(setPath(draft, path, e.target.value))
          }
        ),
        area: (path, props) => /* @__PURE__ */ import_react3.default.createElement(
          "textarea",
          {
            className: cx("ab-input ab-textarea-mono", props && props.size),
            rows: props && props.rows || 3,
            spellCheck: false,
            value: strVal(getPath(draft, path)),
            placeholder: props && props.placeholder,
            onChange: (e) => setDraft(setPath(draft, path, e.target.value))
          }
        ),
        num: (path, props) => {
          const current2 = getPath(draft, path);
          const displayVal = current2 === void 0 && props?.defaultValue !== void 0 ? props.defaultValue : numInputVal(current2);
          return /* @__PURE__ */ import_react3.default.createElement(
            "input",
            {
              className: "ab-input sm",
              type: "number",
              inputMode: props?.inputMode || "numeric",
              "aria-label": props?.ariaLabel,
              min: props && props.min,
              max: props && props.max,
              step: props && props.step || 1,
              value: displayVal,
              onChange: (e) => setDraft(setPath(draft, path, e.target.value === "" ? "" : Number(e.target.value))),
              onBlur: (e) => {
                if (props?.defaultValue === void 0) return;
                const raw = e.target.value.trim();
                if (!raw || !Number.isFinite(Number(raw))) {
                  setDraft(setPath(draft, path, props.defaultValue));
                }
              }
            }
          );
        },
        percent: (path) => /* @__PURE__ */ import_react3.default.createElement(Range, { min: 0, max: 100, value: pct(getPath(draft, path)), onChange: (v) => setDraft(setPath(draft, path, v / 100)), fmt: (v) => v + "%" }),
        range: (path, min, max, step, fmt) => {
          const raw = getPath(draft, path);
          const numVal = typeof raw === "number" ? raw : Number(raw);
          const safeNum = Number.isFinite(numVal) ? numVal : void 0;
          const slider = /* @__PURE__ */ import_react3.default.createElement(Range, { min, max, step, value: safeNum, onChange: (v) => setDraft(setPath(draft, path, v)), fmt });
          if (max <= 1) return slider;
          return /* @__PURE__ */ import_react3.default.createElement("div", { className: "ab-flex" }, slider, /* @__PURE__ */ import_react3.default.createElement(
            "input",
            {
              className: "ab-input sm",
              type: "number",
              step,
              value: numInputVal(raw),
              onChange: (e) => setDraft(setPath(draft, path, e.target.value === "" ? "" : Number(e.target.value)))
            }
          ));
        },
        list: (path, props) => /* @__PURE__ */ import_react3.default.createElement(ListArea, { value: strList(getPath(draft, path)), placeholder: props && props.placeholder, numbers: props && props.numbers, onChange: (v) => setDraft(setPath(draft, path, v)) }),
        select: (path, options, props) => {
          const { defaultValue, ...rest } = props || {};
          return /* @__PURE__ */ import_react3.default.createElement(Select, { value: getPath(draft, path) ?? defaultValue ?? "", options, onChange: (v) => setDraft(setPath(draft, path, v)), ...rest });
        },
        choices: (path, options) => /* @__PURE__ */ import_react3.default.createElement(Choices, { value: getPath(draft, path), options, onChange: (v) => setDraft(setPath(draft, path, v)) })
      };
    }
    function ModelPicker({ kind, baseUrl, apiKey, keyFrom, value, onPick, toast }) {
      const [res, setRes] = (0, import_react3.useState)(null);
      const [busy, setBusy] = (0, import_react3.useState)(false);
      const [all, setAll] = (0, import_react3.useState)(false);
      const [q, setQ] = (0, import_react3.useState)("");
      const load = async () => {
        setBusy(true);
        try {
          const r = await post("/provider-models", { kind, baseUrl: baseUrl || "", apiKey: apiKey || "", keyFrom });
          if (!r || r.ok === false) {
            toast(r && r.message || "没拿到模型列表", "err");
            setRes(null);
            return;
          }
          const models = Array.isArray(r.models) ? r.models : [];
          const others = Array.isArray(r.others) ? r.others : [];
          setRes({ models, others });
          setAll(!models.length);
          if (!models.length && !others.length) toast("服务没有列出任何模型，只能自己填", "err");
        } finally {
          setBusy(false);
        }
      };
      const list = res ? (all ? [...res.models, ...res.others] : res.models).filter((m) => !q || m.toLowerCase().includes(q.toLowerCase())) : [];
      return /* @__PURE__ */ import_react3.default.createElement("div", { className: "ab-model-box" }, /* @__PURE__ */ import_react3.default.createElement("div", { className: "ab-flex ab-model-bar" }, /* @__PURE__ */ import_react3.default.createElement(Btn, { small: true, disabled: busy, onClick: load }, busy ? "获取中…" : res ? "重新获取" : "获取可用模型"), res ? /* @__PURE__ */ import_react3.default.createElement(
        "input",
        {
          className: "ab-input ab-model-filter",
          placeholder: "在 " + (all ? res.models.length + res.others.length : res.models.length) + " 个模型里找",
          value: q,
          onChange: (e) => setQ(e.target.value)
        }
      ) : null, res && res.others.length && res.models.length ? /* @__PURE__ */ import_react3.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setAll(!all) }, all ? "只看像是能用的" : "显示全部（另外 " + res.others.length + " 个）") : null, res ? /* @__PURE__ */ import_react3.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setRes(null) }, "收起") : null), res ? /* @__PURE__ */ import_react3.default.createElement("div", { className: "ab-model-list", role: "listbox", "aria-label": "可用模型列表" }, list.length ? list.slice(0, 200).map((m) => /* @__PURE__ */ import_react3.default.createElement(
        "button",
        {
          key: m,
          type: "button",
          role: "option",
          "aria-selected": m === value,
          onClick: () => {
            onPick(m);
            toast("选了 " + m, "ok");
          },
          className: cx("ab-model-opt", m === value && "on")
        },
        m === value ? "✓ " + m : m
      )) : /* @__PURE__ */ import_react3.default.createElement("div", { className: "ab-muted ab-small ab-model-empty" }, "没有对得上的")) : null);
    }

    // client/src/components/Navigation.tsx
    var import_react5 = __toESM(require("react"), 1);

    // client/src/components/WhaleIcon.tsx
    var import_react4 = __toESM(require("react"), 1);
    function WhaleIcon({ size }) {
      const s = size || 16;
      return /* @__PURE__ */ import_react4.default.createElement("svg", { width: s, height: s, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }, /* @__PURE__ */ import_react4.default.createElement("path", { d: "M3 13c0 3.6 3.3 6 8 6 4.6 0 8.2-2.7 8.7-6.6.1-.8.8-1.4 1.6-1.4H22c-.3-1.6-1.6-2.6-3-2.6-1.8 0-3 1.2-3.6 2.6H9c-3.4 0-6 .4-6 2Z" }), /* @__PURE__ */ import_react4.default.createElement("path", { d: "M7.5 3.5c.8.9.9 2.3.2 3.3M10.5 3.5c-.8.9-.9 2.3-.2 3.3M9 6.8V9" }), /* @__PURE__ */ import_react4.default.createElement("circle", { cx: 7.3, cy: 13.3, r: 0.6, fill: "currentColor" }));
    }

    // client/src/components/Navigation.tsx
    function PageNav({ group, current: current2, go, dirtyOf, expanded, rail }) {
      const Tag = rail ? "div" : "nav";
      return /* @__PURE__ */ import_react5.default.createElement("div", { id: pageNavId(group, rail), className: cx("ab-nav-collapse", rail ? "ab-rail-collapse" : "ab-stage-collapse"), "data-expanded": expanded }, /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-nav-clip", inert: expanded ? void 0 : "inert" }, /* @__PURE__ */ import_react5.default.createElement(Tag, { className: rail ? "ab-rail-pages" : "ab-page-nav", "aria-label": rail ? void 0 : group.label + "页面" }, group.pages.map((t) => /* @__PURE__ */ import_react5.default.createElement("button", { key: t.id, type: "button", "aria-current": current2.id === t.id ? "page" : void 0, onClick: () => go(t.id) }, t.label, dirtyOf(t.id) ? unsavedDot() : null)))));
    }
    function WorkspaceNav({ groups, current: current2, go, dirtyOf, version, collapsedGroup, toggleGroup, hasUpdate, pendingRestart }) {
      return /* @__PURE__ */ import_react5.default.createElement("aside", { className: "ab-rail" }, /* @__PURE__ */ import_react5.default.createElement("button", { type: "button", className: "ab-wordmark", onClick: () => go("overview"), "aria-label": "Kith 概览" }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-brand-mark" }, /* @__PURE__ */ import_react5.default.createElement(WhaleIcon, { size: 20 })), /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-wordmark-text" }, /* @__PURE__ */ import_react5.default.createElement("b", null, "Kith"), /* @__PURE__ */ import_react5.default.createElement("small", { className: "ab-wordmark-sub" }, "工作台"))), /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-rail-caption" }, "工作区"), /* @__PURE__ */ import_react5.default.createElement("nav", { className: "ab-work-nav", "aria-label": "Kith 功能" }, groups.map((g) => {
        const active = current2.group === g.id;
        const hasPages = g.pages.length > 1;
        const expanded = hasPages && active && collapsedGroup !== g.id;
        return /* @__PURE__ */ import_react5.default.createElement("div", { key: g.id }, /* @__PURE__ */ import_react5.default.createElement(
          "button",
          {
            type: "button",
            "aria-current": active ? "true" : void 0,
            "aria-expanded": hasPages ? expanded : void 0,
            "aria-controls": hasPages ? pageNavId(g, true) + (active ? " " + pageNavId(g, false) : "") : void 0,
            className: cx("ab-rail-item", active && "on"),
            onClick: () => {
              const first = g.pages[0];
              if (!active && first) go(first.id);
              else if (hasPages) toggleGroup(g.id);
            }
          },
          navIcon(g.icon),
          /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-rail-label" }, g.label, hasPages ? navIcon("chevron") : null),
          (!active || hasPages && !expanded) && g.pages.some((t) => dirtyOf(t.id)) ? unsavedDot() : null
        ), hasPages ? /* @__PURE__ */ import_react5.default.createElement(PageNav, { group: g, current: current2, go, dirtyOf, expanded, rail: true }) : null);
      })), /* @__PURE__ */ import_react5.default.createElement("button", { type: "button", className: "ab-build", onClick: () => go("about") }, /* @__PURE__ */ import_react5.default.createElement("span", null, version ? `关于 · v${version}` : "关于"), pendingRestart ? /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-badge", style: { marginLeft: 6, background: "var(--ab-warn)", color: "var(--ab-on-accent)", fontSize: 10, padding: "1px 6px", borderRadius: 999 } }, "需重启") : hasUpdate ? /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-badge", style: { marginLeft: 6, background: "var(--ab-sea)", color: "var(--ab-on-accent)", fontSize: 10, padding: "1px 6px", borderRadius: 999 } }, "有更新") : null, navIcon("next")));
    }
    function SectionNav({ pageId, go, sections, activeId, subTab }) {
      const list = (sections || []).filter((s) => s && s[0]);
      if (list.length < 2) return null;
      return /* @__PURE__ */ import_react5.default.createElement("nav", { className: "ab-section-nav", "aria-label": "本页分区" }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-section-nav-label" }, "分区"), list.map(([id, label]) => /* @__PURE__ */ import_react5.default.createElement("button", { key: id, type: "button", "aria-current": activeId === id ? "location" : void 0, onClick: () => go(pageId, subTab ? { section: id, subTab } : { section: id }) }, label)));
    }
    function FeatureFinder({ groups, go, st, embeddedModules }) {
      const [find, setFind] = (0, import_react5.useState)(null);
      const [hi, setHi] = (0, import_react5.useState)(0);
      const [params, setParams] = (0, import_react5.useState)(null);
      const box = (0, import_react5.useRef)(null);
      const dialogRef = (0, import_react5.useRef)(null);
      const trigger = (0, import_react5.useRef)(null);
      const backdropDown = (0, import_react5.useRef)(false);
      const open = find !== null;
      const hasMindSettings = groups.some((g) => g.pages.some((t) => t.id === "mindsettings"));
      const close = () => {
        setFind(null);
        trigger.current?.focus();
      };
      const toggle = () => {
        setFind((f) => f === null ? "" : null);
        setHi(0);
      };
      (0, import_react5.useEffect)(() => {
        const onKey = (e) => {
          if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === "KeyK" || e.key.toLowerCase() === "k")) {
            e.preventDefault();
            if (open) close();
            else toggle();
            return;
          }
          if (!open) return;
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            close();
            return;
          }
          if (e.key === "Tab" && dialogRef.current) {
            const focusables = [...dialogRef.current.querySelectorAll('input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])')];
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (!first || !last) return;
            const active = document.activeElement;
            if (!dialogRef.current.contains(active)) {
              e.preventDefault();
              first.focus();
              return;
            }
            if (e.shiftKey && active === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && active === last) {
              e.preventDefault();
              first.focus();
            }
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, [open]);
      (0, import_react5.useEffect)(() => {
        if (!open) return;
        const onDown = (e) => {
          if (!box.current?.contains(e.target)) close();
        };
        document.addEventListener("mousedown", onDown);
        return () => document.removeEventListener("mousedown", onDown);
      }, [open]);
      (0, import_react5.useEffect)(() => {
        if (!open || !hasMindSettings || params) return;
        let active = true;
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        get("/mind/settings", { signal: controller?.signal }).then((r) => {
          if (active && r.ok) setParams(r.params || []);
        });
        return () => {
          active = false;
          controller?.abort();
        };
      }, [open, hasMindSettings, params]);
      const query = (find || "").trim().toLowerCase();
      const words = query.split(/\s+/).filter(Boolean);
      const visibleCatalog = open ? groups.flatMap((g) => g.pages.flatMap((t) => {
        const path = g.label + " / " + t.label;
        const sectionKeys = t.id === "platform:qq" ? ["connect", "diary"] : [t.id];
        const sections = sectionKeys.flatMap(
          (sk) => visibleSectionsFor(sk, st).map(([section, label, search]) => ({
            id: section,
            tab: t.id,
            label,
            path,
            search,
            section,
            subTab: sk === "diary" ? "diary" : sk === "connect" ? "connect" : sectionSubTabFor(t.id, section)
          }))
        );
        const settings = t.id === "mindsettings" ? (params || []).filter((p) => !DEDUPED_MIND_SETTING_KEYS.has(p.key)).map((p) => ({
          id: p.key,
          tab: t.id,
          label: p.label,
          path,
          search: [p.key, p.hint].join(" "),
          aliases: p.key === "models.backgroundTokensDaily" ? ["后台预算", "后台额度", "每日额度"] : [],
          setting: p
        })) : [];
        const embedded = (embeddedModules[t.id] || []).map((m) => {
          const section = "module-" + m.id;
          return { id: section, tab: t.id, label: m.name, path, search: moduleSearchText(m), section };
        });
        return [{ id: t.id, tab: t.id, label: t.label, path: g.label, search: t.search }, ...sections, ...settings, ...embedded];
      })) : [];
      const unaddedCatalog = open ? unaddedPlatformItems(st.config, st).map((p) => ({
        id: "add-" + p.id,
        tab: platformNavId(p.id),
        label: `+ 添加 ${p.label}`,
        path: "平台 / 按需接入",
        search: [p.label, p.badge, p.description, p.search].filter(Boolean).join(" ")
      })) : [];
      const catalog = [...visibleCatalog, ...unaddedCatalog];
      const hits = words.length ? catalog.flatMap((entry) => {
        const title = entry.label.toLowerCase();
        const haystack = [title, entry.path, entry.search, entry.id, ...entry.aliases || []].join(" ").toLowerCase();
        if (!words.every((word) => haystack.includes(word))) return [];
        const rank = title === query ? 10 : entry.aliases?.includes(query) ? 9 : title.startsWith(query) ? 8 : title.includes(query) ? 6 : entry.search?.toLowerCase().includes(query) ? 4 : 2;
        return [{ entry, rank: rank + (entry.section || entry.setting ? 0.5 : 0) }];
      }).sort((a, b) => b.rank - a.rank).slice(0, 32).map(({ entry }) => entry) : ["platforms", "platform:qq", "qq-allowlist", "group", "model", "memory-vectors", "mindsettings"].flatMap((id) => catalog.filter((entry) => entry.id === id));
      const pick = (entry) => {
        close();
        go(entry.tab, entry);
      };
      return /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-find", ref: box }, /* @__PURE__ */ import_react5.default.createElement("button", { type: "button", className: "ab-find-btn", ref: trigger, "aria-label": "查找功能", "aria-expanded": open, onClick: toggle }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-find-btn-l" }, navIcon("find"), /* @__PURE__ */ import_react5.default.createElement("span", null, "搜索功能或设置")), /* @__PURE__ */ import_react5.default.createElement("kbd", { className: "ab-kbd" }, isMacLike() ? "⌥ K" : "Alt K")), open ? /* @__PURE__ */ import_react5.default.createElement(
        "div",
        {
          className: "ab-finder-backdrop",
          onPointerDown: (e) => {
            backdropDown.current = e.target === e.currentTarget;
          },
          onClick: (e) => {
            if (backdropDown.current && e.target === e.currentTarget) close();
            backdropDown.current = false;
          }
        },
        /* @__PURE__ */ import_react5.default.createElement("div", { ref: dialogRef, className: "ab-finder", role: "dialog", "aria-modal": "true", "aria-label": "快速命令与功能查找" }, /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-finder-head" }, navIcon("find"), /* @__PURE__ */ import_react5.default.createElement(
          "input",
          {
            className: "ab-input",
            autoFocus: true,
            role: "combobox",
            "aria-label": "搜索功能",
            "aria-expanded": true,
            "aria-controls": "ab-finder-list",
            "aria-activedescendant": hits[hi] ? "ab-hit-" + hi : void 0,
            placeholder: "输入关键词直达功能：精排、生图、群聊必回…",
            value: find || "",
            onChange: (e) => {
              setFind(e.target.value);
              setHi(0);
            },
            onKeyDown: (e) => {
              if (e.key === "ArrowDown" && hits.length) {
                e.preventDefault();
                setHi((i) => Math.min(i + 1, hits.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHi((i) => Math.max(i - 1, 0));
              } else if (isEnterSubmit(e)) {
                const picked = hits[hi];
                if (picked) {
                  e.preventDefault();
                  pick(picked);
                }
              }
            }
          }
        ), /* @__PURE__ */ import_react5.default.createElement("button", { type: "button", className: "ab-finder-esc", onClick: close }, "Esc")), /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-finder-list", id: "ab-finder-list", role: "listbox", "aria-label": "功能搜索结果" }, hits.length ? hits.map((entry, i) => /* @__PURE__ */ import_react5.default.createElement(
          "button",
          {
            key: entry.id,
            id: "ab-hit-" + i,
            type: "button",
            role: "option",
            "aria-selected": i === hi,
            className: cx("ab-finder-item", i === hi && "on"),
            onMouseEnter: () => setHi(i),
            onClick: () => pick(entry)
          },
          /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-finder-title" }, entry.label),
          /* @__PURE__ */ import_react5.default.createElement("small", null, entry.path),
          /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-finder-go", "aria-hidden": true }, "↵")
        )) : /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-finder-empty" }, "没有匹配的功能")), /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-finder-foot" }, /* @__PURE__ */ import_react5.default.createElement("span", null, "↑ ↓ 选择 · ↵ 打开 · Esc 关闭"), /* @__PURE__ */ import_react5.default.createElement("span", null, hits.length ? `共 ${hits.length} 项` : "换个关键词试试")))
      ) : null);
    }
    function RunControls({ cfg, busy, onToggle, onMode }) {
      const [open, setOpen] = (0, import_react5.useState)(false);
      const box = (0, import_react5.useRef)(null);
      const trigger = (0, import_react5.useRef)(null);
      (0, import_react5.useEffect)(() => {
        if (!open) return;
        const outside = (e) => {
          if (!box.current?.contains(e.target)) setOpen(false);
        };
        document.addEventListener("mousedown", outside);
        return () => document.removeEventListener("mousedown", outside);
      }, [open]);
      const selected = runMode(cfg);
      const modes = [
        ["正式模式", "正常发送平台回复。"],
        ["试运行", "照常记录记忆，回复只写日志。"],
        ["调试模式", "仅在面板和 DSH 对话，不写长期记忆。"]
      ];
      return /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-run", ref: box, onKeyDown: (e) => {
        if (open && e.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      } }, /* @__PURE__ */ import_react5.default.createElement(
        "button",
        {
          type: "button",
          className: "ab-run-btn",
          ref: trigger,
          "aria-label": "运行模式：" + (cfg.enabled ? selected : "已停用"),
          "aria-expanded": open,
          onClick: () => setOpen(!open)
        },
        /* @__PURE__ */ import_react5.default.createElement("i", { className: cx("ab-dot", cfg.enabled && (cfg.dryRun || cfg.debug ? "warn" : "ok")), "aria-hidden": true }),
        cfg.enabled ? selected : "已停用",
        navIcon("chevron")
      ), open ? /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-run-pop" }, /* @__PURE__ */ import_react5.default.createElement("div", { className: "ab-run-power" }, /* @__PURE__ */ import_react5.default.createElement("b", null, "启用 Kith"), /* @__PURE__ */ import_react5.default.createElement(Switch, { label: "总开关", on: cfg.enabled, disabled: busy, onChange: onToggle })), /* @__PURE__ */ import_react5.default.createElement("div", { role: "group", "aria-label": "运行模式" }, modes.map(([mode, description]) => /* @__PURE__ */ import_react5.default.createElement("button", { key: mode, type: "button", className: "ab-run-option", "aria-pressed": mode === selected, disabled: busy, onClick: () => onMode(mode) }, /* @__PURE__ */ import_react5.default.createElement("span", null, /* @__PURE__ */ import_react5.default.createElement("b", null, mode), /* @__PURE__ */ import_react5.default.createElement("small", null, description)), /* @__PURE__ */ import_react5.default.createElement("span", { className: "ab-mode-indicator", "aria-hidden": true }))))) : null);
    }

    // client/src/components/StateViews.tsx
    var import_react6 = __toESM(require("react"), 1);
    function Empty({ icon, title, text, action, onAction, secondary, onSecondary }) {
      const heading = title || text || "";
      const detail = title ? text : "";
      return /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-empty", role: "status" }, /* @__PURE__ */ import_react6.default.createElement("div", { className: "big", "aria-hidden": "true" }, icon || "🐋"), /* @__PURE__ */ import_react6.default.createElement("b", { className: "ab-empty-title" }, heading), detail ? /* @__PURE__ */ import_react6.default.createElement("p", { className: "ab-empty-desc" }, detail) : null, action || secondary ? /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-empty-actions" }, action ? /* @__PURE__ */ import_react6.default.createElement(Btn, { kind: "primary", small: true, onClick: onAction }, action) : null, secondary ? /* @__PURE__ */ import_react6.default.createElement(Btn, { kind: "ghost", small: true, onClick: onSecondary }, secondary) : null) : null);
    }
    function Skeleton({ kind = "row", rows = 3, label = "正在载入" }) {
      if (kind === "card") {
        return /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-skel-card", role: "status", "aria-busy": "true", "aria-live": "polite" }, /* @__PURE__ */ import_react6.default.createElement("span", { className: "ab-sr" }, label), /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-skel ab-skel-title" }), /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-skel ab-skel-line" }), /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-skel ab-skel-line short" }));
      }
      if (kind === "avatar") {
        return /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-skel ab-skel-avatar", role: "status", "aria-busy": "true" }, /* @__PURE__ */ import_react6.default.createElement("span", { className: "ab-sr" }, label));
      }
      return /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-skel-rows", role: "status", "aria-busy": "true", "aria-live": "polite" }, /* @__PURE__ */ import_react6.default.createElement("span", { className: "ab-sr" }, label), Array.from({ length: rows }, (_, i) => /* @__PURE__ */ import_react6.default.createElement("div", { key: i, className: "ab-skel ab-skel-line" })));
    }
    function ErrorBlock({ title = "这一块没读出来", message = "", hint = "", onRetry, detail = "" }) {
      const [copied, setCopied] = (0, import_react6.useState)(false);
      const copyDiag = async () => {
        try {
          await clipboard([title, message, detail].filter(Boolean).join("\n"));
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
        }
      };
      return /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-errorblock", role: "alert" }, /* @__PURE__ */ import_react6.default.createElement("b", null, title), message ? /* @__PURE__ */ import_react6.default.createElement("p", null, message) : null, hint ? /* @__PURE__ */ import_react6.default.createElement("small", null, hint) : null, /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-errorblock-actions" }, onRetry ? /* @__PURE__ */ import_react6.default.createElement(Btn, { kind: "primary", small: true, onClick: onRetry }, "重试") : null, message || detail ? /* @__PURE__ */ import_react6.default.createElement(Btn, { kind: "ghost", small: true, onClick: copyDiag }, copied ? "已复制" : "复制诊断") : null));
    }
    var ErrorBoundary = class extends import_react6.default.Component {
      constructor(p) {
        super(p);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch() {
        try {
          localStorage.setItem("kith.tab", "overview");
        } catch {
        }
      }
      render() {
        if (!this.state.error) return this.props.children;
        const err = this.state.error;
        const msg = String(err && err.message || err || "未知错误");
        return /* @__PURE__ */ import_react6.default.createElement(Card, { title: this.props.title || "这一块出错了" }, /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-note err" }, msg), /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-small ab-muted ab-tab-hint" }, this.props.hint || "别的页面不受影响。把这段报错截图发给作者就行。"), /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-flex" }, this.props.onHome ? /* @__PURE__ */ import_react6.default.createElement(Btn, { small: true, kind: "primary", onClick: () => {
          this.setState({ error: null });
          this.props.onHome?.();
        } }, "回到概览") : null, /* @__PURE__ */ import_react6.default.createElement(Btn, { small: true, kind: this.props.onHome ? "ghost" : "primary", onClick: () => {
          this.setState({ error: null });
          this.props.onRetry?.();
        } }, "再试一次")));
      }
    };
    var TabBoundary = class extends ErrorBoundary {
    };
    function MissingPrimitivesPage({ error }) {
      const err = error;
      return /* @__PURE__ */ import_react6.default.createElement("div", { className: "ab-missing-page" }, /* @__PURE__ */ import_react6.default.createElement("h1", null, "Kith 界面需要 DSH UI primitives"), /* @__PURE__ */ import_react6.default.createElement("p", null, "当前 DSH 没有提供 ", /* @__PURE__ */ import_react6.default.createElement("code", null, "client-ui-primitives"), "，所以面板不能加载。"), /* @__PURE__ */ import_react6.default.createElement("p", null, "请把 DeepSeek Harness 升级到 ", /* @__PURE__ */ import_react6.default.createElement("b", null, "0.2.2-rc.3 或更新版本"), "，然后重启 DSH。"), /* @__PURE__ */ import_react6.default.createElement("p", { className: "ab-missing-page-err" }, String(err?.message || err || "")));
    }
    function ModOff({ name, go }) {
      return /* @__PURE__ */ import_react6.default.createElement(Card, { title: name }, /* @__PURE__ */ import_react6.default.createElement(
        Empty,
        {
          icon: "🧩",
          title: "「" + name + "」模块关着",
          text: "这一页的内容由「" + name + "」模块提供；打开它以后设置会出现在这里，聊天里对应的能力也一起恢复。",
          action: go ? "去模块管理" : void 0,
          onAction: go ? () => go("extensions") : void 0
        }
      ));
    }

    // client/src/lib/cache.ts
    var STATE_KEY = "kith.recent-state.v1";
    var STATE_TTL_MS = 15e3;
    var SECONDARY_TTL_MS = 3e4;
    var mem = {
      state: null,
      secondary: /* @__PURE__ */ new Map()
    };
    var validState = (data) => {
      if (!data || typeof data !== "object") return false;
      const rec = data;
      return rec.ok !== false && Boolean(rec.config) && Array.isArray(rec.personas);
    };
    var storage = () => typeof sessionStorage !== "undefined" ? sessionStorage : null;
    var readState = (ttl = STATE_TTL_MS) => {
      const now = Date.now();
      if (mem.state && now - mem.state.savedAt <= Math.min(ttl, mem.state.ttl || ttl) && validState(mem.state.data)) {
        return mem.state.data;
      }
      try {
        const raw = storage()?.getItem(STATE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        const limit = Math.min(ttl, Number(parsed?.ttl) || ttl);
        if (!parsed || typeof parsed.savedAt !== "number" || !Number.isFinite(parsed.savedAt) || now - parsed.savedAt > limit || !validState(parsed.data)) {
          storage()?.removeItem(STATE_KEY);
          return null;
        }
        mem.state = { savedAt: parsed.savedAt, ttl: limit, data: parsed.data };
        return parsed.data;
      } catch {
        return null;
      }
    };
    var writeState = (data, ttl = STATE_TTL_MS) => {
      if (!validState(data)) return;
      const entry = { savedAt: Date.now(), ttl, data };
      mem.state = entry;
      try {
        storage()?.setItem(STATE_KEY, JSON.stringify(entry));
      } catch {
      }
    };
    var readSecondary = (key, ttl = SECONDARY_TTL_MS) => {
      const hit = mem.secondary.get(key);
      if (!hit || Date.now() - hit.savedAt > ttl) return null;
      return hit.data;
    };
    var writeSecondary = (key, data) => {
      mem.secondary.set(key, { savedAt: Date.now(), data });
    };
    var PANEL_CACHE = {
      readState,
      writeState,
      readSecondary,
      writeSecondary,
      STATE_TTL_MS,
      SECONDARY_TTL_MS
    };

    // client/src/pages/About.tsx
    var import_react7 = __toESM(require("react"), 1);
    function About({ st, draft, setDraft, toast, updateInfo, onUpdateInfo, reload }) {
      const savedMirror = st?.config?.update?.mirror;
      const activeMirror = draft?.update?.mirror || savedMirror || { mode: "direct", customUrl: "" };
      const [mirrorLocal, setMirrorLocal] = (0, import_react7.useState)(activeMirror);
      const [checking, setChecking] = (0, import_react7.useState)(false);
      const [applying, setApplying] = (0, import_react7.useState)(false);
      const [checkRes, setCheckRes] = (0, import_react7.useState)(null);
      (0, import_react7.useEffect)(() => {
        setCheckRes(null);
      }, [st.version]);
      const rawDisplay = checkRes ?? updateInfo ?? null;
      const displayRes = rawDisplay && (!rawDisplay.currentVersion || rawDisplay.currentVersion === st.version) ? rawDisplay : null;
      const currentMirror = setDraft && draft ? draft.update?.mirror || { mode: "direct", customUrl: "" } : mirrorLocal;
      const updateMirror = (patch) => {
        const next = { mode: currentMirror.mode || "direct", customUrl: currentMirror.customUrl || "", ...patch };
        setMirrorLocal(next);
        if (setDraft && draft) setDraft(setPath(draft, "update.mirror", next));
      };
      const runCheck = async () => {
        setChecking(true);
        try {
          const r = await post("/update/check", { mirror: currentMirror });
          setCheckRes(r);
          onUpdateInfo?.(r);
          if (r.ok === false && r.message) toast?.(r.message, "err");
        } catch (e) {
          const msg = errMsg(e);
          setCheckRes({ ok: false, message: msg });
          toast?.(msg, "err");
        } finally {
          setChecking(false);
        }
      };
      const runApply = async () => {
        setApplying(true);
        try {
          const r = await post("/update/apply", { mirror: currentMirror });
          setCheckRes(r);
          if (r.ok && r.updated) {
            onUpdateInfo?.(null);
            void reload?.();
          }
          toast?.(r.message || (r.ok ? "更新完成" : "未能更新"), r.ok ? "ok" : "err");
        } catch (e) {
          const msg = errMsg(e);
          setCheckRes({ ok: false, message: msg });
          toast?.(msg, "err");
        } finally {
          setApplying(false);
        }
      };
      const link = (label, href, button = false) => /* @__PURE__ */ import_react7.default.createElement("a", { href, className: button ? "ab-link-btn" : void 0, target: "_blank", rel: "noreferrer" }, label);
      const entry = (title, ...content) => /* @__PURE__ */ import_react7.default.createElement("div", { key: title }, /* @__PURE__ */ import_react7.default.createElement("dt", null, title), /* @__PURE__ */ import_react7.default.createElement("dd", null, content));
      return /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react7.default.createElement(Card, { className: "ab-about-project", title: "Kith for macOS", desc: "v" + st.version + " · 面板 API v" + (st.apiVersion || "?") }, st.pendingRestart ? /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-note ab-mb-3", style: { borderColor: "var(--ab-sea)", fontWeight: 600 } }, "已通过 ", /* @__PURE__ */ import_react7.default.createElement("b", null, st.pendingRestart.usedSource), " 更新至 ", /* @__PURE__ */ import_react7.default.createElement("b", null, "v" + st.pendingRestart.toVersion), "，请彻底退出（⌘ + Q）并重新打开 DeepSeek Harness 以生效。") : null, /* @__PURE__ */ import_react7.default.createElement("p", null, "由 Geng-zy 维护的 DeepSeek Harness 多平台 AI 伙伴插件。心智核心管理大肥鱼的记忆、情绪与关系，支持 QQ、Telegram、飞书、钉钉、企业微信、微信等多渠道接入，并可在 Apple Silicon Mac 上部署本地念头、语音与生图/生视频模型。"), /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-note" }, "支持在此通过 GitHub Release 或加速镜像检查与安装更新；若当前以软链接（link）或 Git 仓库方式安装，会自动保护原目录不覆盖。也可继续在 DSH 插件管理器中更新。"), /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-about-links" }, link("项目仓库", PROJECT_REPO, true), link("用户手册", PROJECT_REPO + "/blob/main/docs/USER-MANUAL.md", true), link("发布记录", PROJECT_REPO + "/releases", true), link("提交改动", PROJECT_REPO + "/pulls", true))), /* @__PURE__ */ import_react7.default.createElement(
        Card,
        {
          fold: "about-update",
          title: "检查更新与 GitHub 镜像",
          desc: "为国内网络环境提供 gh-proxy / ghfast / 自定义 HTTPS 镜像加速（同时服务社区模块下载），镜像不可用时自动回退 GitHub 直连。"
        },
        /* @__PURE__ */ import_react7.default.createElement(Row, { label: "下载源 / 镜像", hint: "选择加速代理或保持 GitHub 直连" }, /* @__PURE__ */ import_react7.default.createElement(
          Seg,
          {
            value: currentMirror.mode || "direct",
            onChange: (v) => updateMirror({ mode: v }),
            options: [
              { value: "direct", label: "直连 GitHub" },
              { value: "gh-proxy", label: "gh-proxy" },
              { value: "ghfast", label: "ghfast" },
              { value: "custom", label: "自定义" }
            ]
          }
        )),
        currentMirror.mode === "custom" ? /* @__PURE__ */ import_react7.default.createElement(Row, { label: "自定义镜像前缀", hint: "必须以 https:// 开头，例如 https://mirror.example.com/" }, /* @__PURE__ */ import_react7.default.createElement(
          "input",
          {
            className: "ab-input wide",
            value: currentMirror.customUrl || "",
            placeholder: "https://mirror.example.com/",
            onChange: (e) => updateMirror({ customUrl: e.target.value })
          }
        )) : null,
        /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react7.default.createElement(Btn, { small: true, disabled: checking || applying, onClick: runCheck }, checking ? "正在检查…" : "检查新版本"), /* @__PURE__ */ import_react7.default.createElement(Btn, { small: true, kind: "primary", disabled: checking || applying || displayRes?.hasUpdate === false, onClick: runApply }, applying ? "正在更新…" : "一键更新"), displayRes?.releaseUrl ? /* @__PURE__ */ import_react7.default.createElement("a", { href: displayRes.releaseUrl, className: "ab-link-btn", target: "_blank", rel: "noreferrer" }, "查看 Release") : null),
        displayRes?.updated && displayRes.needsRestart ? /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-note ab-mt-3", style: { borderColor: "var(--ab-sea)", fontWeight: 600 } }, "已更新至 v" + (displayRes.updatedVersion || displayRes.latestVersion || "") + "，请重启 DeepSeek Harness 生效。") : null,
        displayRes ? /* @__PURE__ */ import_react7.default.createElement("div", { className: displayRes.ok === false && !displayRes.preservedLink ? "ab-note warn ab-mt-3" : "ab-note ab-mt-3" }, displayRes.message || (displayRes.hasUpdate ? `发现新版本 v${displayRes.latestVersion}（当前 v${displayRes.currentVersion}，安装方式：${displayRes.installKind || "unknown"}）` : `当前已是最新版本 v${displayRes.currentVersion || st.version}`)) : null,
        displayRes?.releaseNotes || displayRes?.notes ? /* @__PURE__ */ import_react7.default.createElement("pre", { className: "ab-mt-3", style: { maxHeight: 180, overflow: "auto", padding: 10, borderRadius: 8, background: "var(--ab-card-2)", border: "1px solid var(--ab-line-2)", fontSize: 12, whiteSpace: "pre-wrap", wordBreak: "break-word" } }, displayRes.releaseNotes || displayRes.notes) : null,
        displayRes?.cliUpgradeCmd && (displayRes.ok === false || displayRes.preservedLink) ? /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-mt-3", style: { padding: 10, borderRadius: 8, background: "var(--ab-card-2)", border: "1px solid var(--ab-line-2)" } }, /* @__PURE__ */ import_react7.default.createElement("div", { style: { fontSize: 12, marginBottom: 6, color: "var(--ab-sub)" } }, "终端升级命令（退出 DSH Desktop 后执行）："), /* @__PURE__ */ import_react7.default.createElement("div", { style: { display: "flex", alignItems: "center", gap: 8 } }, /* @__PURE__ */ import_react7.default.createElement("code", { style: { flex: 1, fontSize: 11.5, wordBreak: "break-all" } }, displayRes.cliUpgradeCmd), /* @__PURE__ */ import_react7.default.createElement(Btn, { small: true, onClick: () => {
          navigator.clipboard?.writeText(displayRes.cliUpgradeCmd || "").then(() => toast?.("已复制升级命令", "ok")).catch(() => toast?.("复制失败，请手动复制", "err"));
        } }, "复制"))) : null
      ), /* @__PURE__ */ import_react7.default.createElement("div", { className: "ab-grid ab-g2" }, /* @__PURE__ */ import_react7.default.createElement(Card, { title: "模块来源" }, /* @__PURE__ */ import_react7.default.createElement("dl", { className: "ab-about-origin" }, entry("macOS 分支模块库", link(MODULE_REPOS.mac || "", "https://github.com/" + (MODULE_REPOS.mac || ""))), entry("上游模块库（只读参考）", link(MODULE_REPOS.upstream || "", "https://github.com/" + (MODULE_REPOS.upstream || ""))))), /* @__PURE__ */ import_react7.default.createElement(Card, { title: "来源与许可" }, /* @__PURE__ */ import_react7.default.createElement("dl", { className: "ab-about-origin" }, entry("上游项目", link("aureth-labs/dsh-aurabot-qq", UPSTREAM_REPO), " · ", link("上游贡献者", UPSTREAM_REPO + "/graphs/contributors")), entry("许可证", link("MIT（插件代码）", PROJECT_REPO + "/blob/main/LICENSE"), " · ", link("素材和第三方署名", PROJECT_REPO + "/blob/main/THIRD-PARTY-NOTICES.md"))))));
    }

    // client/src/pages/Access.tsx
    var import_react8 = __toESM(require("react"), 1);
    var arrOf = (allow, kind) => Array.isArray(allow?.[kind]) ? allow[kind] : void 0;
    function DrawChatPermissions({ st, draft, setDraft }) {
      const owner = String(draft.platforms?.qq?.ownerQQ || draft.ownerQQ || "");
      const bot = String(draft.platforms?.qq?.botQQ || draft.botQQ || "");
      const [names, setNames] = (0, import_react8.useState)({});
      const savedAllow = st.config?.platforms?.qq?.allow || st.config?.allow;
      (0, import_react8.useEffect)(() => {
        let active = true;
        void get("/access/chat-names").then((result) => {
          if (active && result.ok) setNames(result);
        }).catch(() => {
        });
        return () => {
          active = false;
        };
      }, [savedAllow?.private?.join(","), savedAllow?.groups?.join(",")]);
      const row = (kind, label, ids, fallback) => {
        const selected = arrOf(draft.platforms?.qq?.drawAllow, kind) ?? arrOf(draft.drawAllow, kind) ?? [];
        const kindNames = names[kind] || {};
        return /* @__PURE__ */ import_react8.default.createElement(Row, { label }, ids.length ? ids.map((id) => /* @__PURE__ */ import_react8.default.createElement(
          "button",
          {
            className: cx("ab-chip", selected.includes(id) && "on"),
            key: id,
            type: "button",
            "aria-pressed": selected.includes(id),
            onClick: () => setDraft((prev) => {
              const current2 = arrOf(prev.platforms?.qq?.drawAllow, kind) ?? arrOf(prev.drawAllow, kind) ?? [];
              return setPath(prev, "platforms.qq.drawAllow." + kind, current2.includes(id) ? current2.filter((x) => x !== id) : [...current2, id]);
            })
          },
          kindNames[id] || fallback,
          /* @__PURE__ */ import_react8.default.createElement("span", { className: "n" }, id)
        )) : /* @__PURE__ */ import_react8.default.createElement("span", { className: "ab-muted ab-small" }, "暂无可选会话。"));
      };
      return /* @__PURE__ */ import_react8.default.createElement(Card, { fold: "qq-draw-allow", title: "生图白名单", desc: "生图启用后，管理员有权限画图。其他人只能在这里勾选的会话里请求画图。" }, row("private", "其他好友私聊", ((draft.platforms?.qq?.allow || draft.allow)?.private || []).map(String).filter((id) => id !== owner && id !== bot), "好友"), row("groups", "QQ 群", ((draft.platforms?.qq?.allow || draft.allow)?.groups || []).map(String), "群"));
    }
    function NoticeWorkspaces({ toast }) {
      const [info, setInfo] = (0, import_react8.useState)(null);
      const load = async () => {
        try {
          setInfo(await get("/notice/state"));
        } catch {
          setInfo({ ok: false, workspaces: [] });
        }
      };
      (0, import_react8.useEffect)(() => {
        void load();
      }, []);
      const toggle = async (kind, workspace, value) => {
        try {
          const r = await post("/notice/toggle", { kind, workspace, value });
          if (r && r.ok === false) toast(r.message, "err");
          await load();
        } catch (e) {
          toast(errMsg(e), "err");
        }
      };
      const list = info?.workspaces || [];
      return /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-mt-2" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-small ab-muted ab-my-2" }, "按工作区分开管（点了立刻生效）："), list.length === 0 ? /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-muted ab-small" }, info ? "这个 DSH 里还没有工作区。" : "读取中…") : list.map((w) => /* @__PURE__ */ import_react8.default.createElement(Row, { key: w.path, label: w.name, hint: w.path + (w.sessions ? ` · ${w.sessions} 个会话` : "") }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-flex ab-gap-3" }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "ab-small ab-muted" }, "授权"), /* @__PURE__ */ import_react8.default.createElement(Switch, { on: w.approval, onChange: (v) => toggle("approval", w.path, v) }), /* @__PURE__ */ import_react8.default.createElement("span", { className: "ab-small ab-muted" }, "提问"), /* @__PURE__ */ import_react8.default.createElement(Switch, { on: w.question, onChange: (v) => toggle("question", w.path, v) })))));
    }
    function HostToolPermissions({ draft, setDraft }) {
      const f = useField(draft, setDraft);
      return /* @__PURE__ */ import_react8.default.createElement(Card, { fold: "qq-host-tools", title: "本机工具与发文件" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react8.default.createElement(Card, { title: "发文件", right: f.sw("files.enabled"), desc: "打开后，你可以让ta把本机文件发到 QQ：图片会直接显示成图，其它当文件发。私聊里随时能发，群里只在你自己开口那一轮能发；也能按你说的发给白名单里的人或群。ta只能发 QQ 工作区和下面目录里的文件；单个文件有大小上限；发过什么会记在日志里。" }, /* @__PURE__ */ import_react8.default.createElement(Row, { label: "单个文件最大" }, f.num("files.maxMB", { min: 1, max: 2048 }), /* @__PURE__ */ import_react8.default.createElement("span", { className: "ab-muted" }, " MB")), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "额外允许的目录", hint: "一行一个完整路径。QQ 工作区里的文件一直允许，不用写；留空 = 只能发工作区里的" }, f.list("files.dirs", { placeholder: exPath("Desktop") })), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "图片和文件按路径直发", hint: "网关和插件在同一台机器或共享挂载时，直接把路径交给网关，省掉读盘和 base64 膨胀。Mac 上网关在 Docker / OrbStack 里读不到本机路径，默认关，建议保持关；关着时图片和文件都直接走 base64 / 下载口。" }, f.sw("files.imageByPath")), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "大文件下载口", hint: "网关跑在 Docker / 虚拟机里看不到本机文件时，超过 30 MB 的文件会临时开一个只对本机开放的下载地址让网关来取（随机口令，15 分钟作废）。关掉后这种情况下大文件发不出去" }, f.sw("files.relay")), draft.files.relay !== false ? /* @__PURE__ */ import_react8.default.createElement(Row, { label: "网关访问本机用的地址", hint: "OrbStack、Docker Desktop 都是 host.docker.internal；网关在别的电脑上时这招不管用" }, f.text("files.relayHost", { placeholder: "host.docker.internal" })) : null), /* @__PURE__ */ import_react8.default.createElement(
        Card,
        {
          title: "群里的本机工具",
          right: f.choices("group.ownerTools", [{ value: "off", label: "谁都不行" }, { value: "owner", label: "只有管理员" }]),
          desc: "默认关：群里ta只能聊天，没有任何电脑操作能力。「只有管理员」＝管理员在群里说话的那一轮ta才拿得到命令和文件工具，别人说话时照旧收走。没有「谁问都行」这一档：群里任何人都能远程驱动这台机器，权限面太大。"
        },
        draft.group.ownerTools && draft.group.ownerTools !== "off" ? /* @__PURE__ */ import_react8.default.createElement(Row, { label: "只在这些群生效", hint: "一行一个群号；留空 = 白名单里所有群都生效" }, f.list("group.ownerToolsGroups", { placeholder: "100200300" })) : null
      ), /* @__PURE__ */ import_react8.default.createElement(Card, { title: "工具与任务" }, /* @__PURE__ */ import_react8.default.createElement(Row, { label: "QQ 接口", hint: "让她用 QQ 的其他能力：别人只能查当前群的公告、精华这些；撤回、设精华、改群名片等只听你的。取 Cookie、发原始包、删好友、退群这些不开放。" }, f.sw("qqApi.enabled")), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "长任务模式", hint: "只在「完整」权限下生效。打开后ta能把命令放到后台跑、跑完自动回来告诉你，也能设定时任务；工具多一点，回话会稍慢。切换后同样换新会话。" }, /* @__PURE__ */ import_react8.default.createElement(
        Choices,
        {
          value: draft.longTasks ? "on" : "off",
          onChange: (v) => setDraft(setPath(draft, "longTasks", v === "on")),
          options: [{ value: "off", label: "关", desc: "工具少一点，回话快一点" }, { value: "on", label: "开", desc: "干长活时能接着聊（默认）" }]
        }
      )), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "后台子智能体", hint: "默认关。关着时只有你本人最近 5 分钟内说过话，模块才被允许派子智能体（拿本机命令/文件能力干活动）；打开后，定时任务这类没人应答的后台流程也能派——等于把这份能力也交给后台。" }, /* @__PURE__ */ import_react8.default.createElement(
        Choices,
        {
          value: draft.subagentBackground ? "on" : "off",
          onChange: (v) => setDraft(setPath(draft, "subagentBackground", v === "on")),
          options: [{ value: "off", label: "关", desc: "后台任务不派子智能体（默认）" }, { value: "on", label: "开", desc: "后台任务也可以派子智能体" }]
        }
      )))));
    }
    function ProfilePerms({ draft, setDraft }) {
      const perms = draft.profilePerms;
      const opts = [
        { value: "off", label: "关", desc: "谁说都不改" },
        { value: "owner", label: "仅管理员私聊", desc: "只有你私聊让ta改才改（默认）" },
        { value: "all", label: "所有人", desc: "白名单里的人、群里的人都能让ta改" }
      ];
      const ownerOpts = [...opts.slice(0, 2), { value: "all", label: "管理员私聊或群聊", desc: "这一轮只有管理员发言时可用" }];
      const row = (key, label, hint, options = opts) => /* @__PURE__ */ import_react8.default.createElement(Row, { label, hint }, /* @__PURE__ */ import_react8.default.createElement(Choices, { value: perms[key] || "owner", onChange: (v) => setDraft(setPath(draft, "profilePerms." + key, v)), options }));
      return /* @__PURE__ */ import_react8.default.createElement(Card, { fold: "qq-profile", title: "改资料与名单", desc: "ta能不能听人的话改自己的 QQ 昵称、签名、头像，处理好友申请和改白名单；外部模块的权限在各自模块面板里设置。改 QQ 资料要 SnowLuma 支持。各项默认仅管理员。" }, row("qqNickname", "QQ 昵称", "", ownerOpts), row("qqSignature", "QQ 个性签名", "", ownerOpts), row("qqAvatar", "QQ 头像", "只用网址图片，或「刚才发的那张图」。", ownerOpts), row("qqFriendRequest", "处理好友申请", "让ta通过或拒绝好友申请。处理加群申请须在管理员私聊。", ownerOpts), row("whitelist", "改白名单", "让ta把 QQ 号或群号加进或移出白名单。管理员会保留在白名单中。", ownerOpts));
    }
    function GroupRoles() {
      const [result, setResult] = (0, import_react8.useState)(null);
      const load = () => {
        setResult(null);
        void get("/groups/roles").then(setResult);
      };
      const list = result?.list || [];
      (0, import_react8.useEffect)(load, []);
      return /* @__PURE__ */ import_react8.default.createElement(Card, { fold: "qq-group-admin", title: "群管权限", desc: "ta在群里是群主或群管理员时，管理员才能让ta禁言、踢人、发公告；改专属头衔要群主。按已保存的群白名单查。", right: /* @__PURE__ */ import_react8.default.createElement(Btn, { small: true, kind: "ghost", onClick: load }, "刷新") }, !result ? /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-muted ab-small" }, /* @__PURE__ */ import_react8.default.createElement("i", { className: "ab-spin" }), " 查询中…") : !result.ok ? /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-muted ab-small", role: "status" }, result.message || "暂时查不到群管权限。") : list.length === 0 ? /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-muted ab-small" }, "群白名单是空的。") : /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-scroll-table" }, /* @__PURE__ */ import_react8.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react8.default.createElement("thead", null, /* @__PURE__ */ import_react8.default.createElement("tr", null, ["群", "ta的身份", "群管"].map((x) => /* @__PURE__ */ import_react8.default.createElement("th", { key: x }, x)))), /* @__PURE__ */ import_react8.default.createElement("tbody", null, list.map((g) => /* @__PURE__ */ import_react8.default.createElement("tr", { key: g.groupId }, /* @__PURE__ */ import_react8.default.createElement("td", null, (g.name && g.name !== g.groupId ? g.name + " " : "") + "(" + g.groupId + ")"), /* @__PURE__ */ import_react8.default.createElement("td", null, g.label), /* @__PURE__ */ import_react8.default.createElement("td", null, g.canManage ? /* @__PURE__ */ import_react8.default.createElement("span", { className: "ab-badge" }, "可以") : /* @__PURE__ */ import_react8.default.createElement("span", { className: "ab-muted ab-small" }, "不行"))))))));
    }
    function CommandList() {
      const [list, setList] = (0, import_react8.useState)([]);
      (0, import_react8.useEffect)(() => {
        void get("/commands").then((r) => setList(r.list || []));
      }, []);
      return /* @__PURE__ */ import_react8.default.createElement(Card, { fold: "qq-commands", title: "QQ 命令", desc: "管理员在 QQ 里（私聊或白名单群）直接发这些命令就能管ta，别人发了不算。总开关关着时也能用。" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-scroll-table" }, /* @__PURE__ */ import_react8.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react8.default.createElement("tbody", null, list.map((c) => /* @__PURE__ */ import_react8.default.createElement("tr", { key: c.name }, /* @__PURE__ */ import_react8.default.createElement("td", { className: "ab-nowrap" }, /* @__PURE__ */ import_react8.default.createElement("code", null, "/" + c.name), c.aliases.length ? /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-muted ab-small" }, c.aliases.map((a) => "/" + a).join(" ")) : null), /* @__PURE__ */ import_react8.default.createElement("td", null, c.desc)))))));
    }
    function Access({ st, draft, setDraft, toast, go }) {
      const f = useField(draft, setDraft);
      return /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react8.default.createElement(Card, { section: "qq-allowlist", className: "ab-allowlist", title: "私聊与群白名单", desc: "只有名单里的人和群，ta才会理。一行一个号码。" }, /* @__PURE__ */ import_react8.default.createElement(Row, { label: "私聊白名单", hint: "管理员默认就在里面。" }, f.list("platforms.qq.allow.private", { placeholder: "每行一个 QQ 号", numbers: true })), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "群白名单", hint: "把机器人拉进群后，把群号加到这里。" }, f.list("platforms.qq.allow.groups", { placeholder: "每行一个群号", numbers: true }))), /* @__PURE__ */ import_react8.default.createElement(DrawChatPermissions, { st, draft, setDraft }), /* @__PURE__ */ import_react8.default.createElement(Card, { fold: "qq-owner", title: "管理员与私聊权限", desc: "管理员的 QQ 号。群管、点歌、电脑上的操作只听管理员的。" }, /* @__PURE__ */ import_react8.default.createElement(Row, { label: "管理员 QQ 号" }, f.text("platforms.qq.ownerQQ")), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "对你的称呼", hint: "已收口到「人格与自我 → 自我与性格」统一管理（支持她自行换称呼、查看记录与版本退回）。" }, go ? /* @__PURE__ */ import_react8.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => go("selfmind") }, "前往人格与自我 →") : /* @__PURE__ */ import_react8.default.createElement("span", { className: "ab-muted ab-small" }, draft.ownerName || "管理员")), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "管理员私聊的权限", hint: "群聊永远没有电脑操作权限，这里管不到群。" }, /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-w-full" }, /* @__PURE__ */ import_react8.default.createElement(
        Choices,
        {
          value: draft.ownerLevel,
          onChange: (v) => setDraft(setPath(draft, "ownerLevel", v)),
          options: [
            { value: "full", label: "完整", desc: "私聊里让ta用电脑做事（查文件、跑命令、上网查）也能做" },
            { value: "social", label: "受限", desc: "可用 QQ 和心智工具，例如查关系、回忆经历、看待办。无本机读写权限。" },
            { value: "chat", label: "纯聊天", desc: "什么工具都没有，只聊天" }
          ]
        }
      ), /* @__PURE__ */ import_react8.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "切换后会给管理员私聊换一个新的 DSH 会话（旧的还在侧栏里）。"))), /* @__PURE__ */ import_react8.default.createElement(Row, { label: "给她自由", hint: "开启后，她可以自行决定怎么聊天和创作。修改 QQ 资料、管理好友或群、读写本机文件等操作仍需通过当前会话的管理员权限检查。" }, f.sw("freedom"))), /* @__PURE__ */ import_react8.default.createElement(Card, { fold: "qq-notices", title: "DSH 授权与通知" }, /* @__PURE__ */ import_react8.default.createElement(Row, { label: "DSH 卡住时在 QQ 里说一声", hint: "有会话在等授权、等你选东西时，她用自己的话跟你说一句（不是固定通知）。人不在电脑前也知道。" }, f.sw("notice.enabled")), draft.notice?.enabled === false ? null : [
        /* @__PURE__ */ import_react8.default.createElement(Row, { key: "a", label: "要授权时", hint: "工具卡住、等你点批准的时候" }, f.sw("notice.approval")),
        /* @__PURE__ */ import_react8.default.createElement(Row, { key: "q", label: "要选选项时", hint: "有会话在等你选东西的时候" }, f.sw("notice.question")),
        /* @__PURE__ */ import_react8.default.createElement(NoticeWorkspaces, { key: "w", toast })
      ], /* @__PURE__ */ import_react8.default.createElement(Row, { label: "在 QQ 里批准", hint: "和你私聊时要授权，回复「确认」批准这一次、回复「取消」拒绝，5 分钟没回就不批。只认你本人的私聊回复，DSH 里也能同时点。QQ 号被盗的话，对方也能批，介意就关掉" }, f.sw("approvalViaQQ"))), /* @__PURE__ */ import_react8.default.createElement(HostToolPermissions, { draft, setDraft }), /* @__PURE__ */ import_react8.default.createElement(ProfilePerms, { st, draft, setDraft }), modOn(st, "group-admin") ? /* @__PURE__ */ import_react8.default.createElement(GroupRoles, null) : null, /* @__PURE__ */ import_react8.default.createElement(CommandList, null));
    }

    // client/src/pages/Asr.tsx
    var import_react10 = __toESM(require("react"), 1);

    // client/src/lib/usePolling.ts
    var import_react9 = require("react");
    function usePolling(tick, intervalMs, deps, options = {}) {
      const { enabled = true, immediate = true } = options;
      const tickRef = (0, import_react9.useRef)(tick);
      tickRef.current = tick;
      (0, import_react9.useEffect)(() => {
        if (!enabled) return void 0;
        let alive = true;
        let inFlight = false;
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        let timer2 = null;
        const run = async () => {
          if (!alive || inFlight) return;
          inFlight = true;
          try {
            const result = await tickRef.current(controller?.signal);
            if (result === "stop" && timer2) {
              clearInterval(timer2);
              timer2 = null;
              alive = false;
            }
          } catch {
          } finally {
            inFlight = false;
          }
        };
        timer2 = setInterval(() => {
          void run();
        }, intervalMs);
        if (immediate) void run();
        return () => {
          alive = false;
          if (timer2) clearInterval(timer2);
          controller?.abort();
        };
      }, [enabled, intervalMs, immediate, ...deps]);
    }

    // client/src/pages/Asr.tsx
    function AsrStatus({ toast }) {
      const [s, setS] = (0, import_react10.useState)(null);
      const load = async (signal) => {
        const r = await get("/voice/asr-status", { signal });
        if (!signal?.aborted && !r?.aborted) setS(r);
      };
      usePolling(load, 5e3, []);
      const phaseKey = String(s?.phase || "");
      const active = Boolean(s?.enabled && s.provider);
      const downloading = ["preparing", "downloading"].includes(phaseKey);
      const phaseMap = {
        ready: "已就绪",
        standby: "已就绪（休眠中）",
        idle: "还没下载模型",
        preparing: "正在下载模型…",
        downloading: "正在下载模型…",
        failed: "下载失败",
        error: "下载失败"
      };
      const phase = active ? phaseMap[phaseKey] || s?.phase : null;
      return /* @__PURE__ */ import_react10.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react10.default.createElement("span", { className: "ab-pill" }, /* @__PURE__ */ import_react10.default.createElement("i", { className: cx("ab-dot", active && ["ready", "standby"].includes(phaseKey) ? "ok" : s ? "warn" : "") }), s === null ? "查询中…" : "DSH 识别：" + (phase || s.message || "读取状态失败")), active && !["ready", "standby"].includes(phaseKey) ? /* @__PURE__ */ import_react10.default.createElement(Btn, { small: true, disabled: downloading, onClick: async () => {
        const r = await post("/voice/asr-prepare");
        toast(r.message);
        void load();
      } }, "下载识别模型") : null, active && ["ready", "standby"].includes(phaseKey) ? /* @__PURE__ */ import_react10.default.createElement(Btn, { small: true, onClick: async () => {
        toast("正在测试…");
        const r = await post("/voice/asr-test", { text: "今天想吃白米饭" });
        toast(r.ok ? "念的是「" + (r.said || "") + "」，听成了「" + (r.heard || "") + "」" : r.message);
      } }, "测试一下") : null);
    }
    function Asr({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const a = draft.voice.asrApi;
      const ph = (sf, oa, other) => a.provider === "siliconflow" ? sf : a.provider === "openai" ? oa : other;
      return /* @__PURE__ */ import_react10.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react10.default.createElement(Card, { title: "听语音（语音转文字）", right: f.sw("voice.asr"), desc: "别人发来的语音会先转成文字再交给ta（群里没 @ 她的语音也会转，她能接上话）：本地接口 → QQ 自带转文字 → 云端识别（可选）→ DSH 自带识别，哪一层不行就试下一层。" }, /* @__PURE__ */ import_react10.default.createElement(Row, { label: "云端识别", hint: "可选；不选就按 本地接口 → QQ → DSH 的顺序" }, f.select("voice.asrApi.provider", [
        { value: "", label: "不用云端识别" },
        { value: "siliconflow", label: "硅基流动" },
        { value: "openai", label: "OpenAI" },
        { value: "custom", label: "自定义（OpenAI 兼容）" }
      ], { width: 220 })), a.provider ? [
        /* @__PURE__ */ import_react10.default.createElement(Row, { key: "u", label: "服务地址", hint: "只填到 /v1，不要带 /audio/transcriptions；留空用预置地址" }, f.text("voice.asrApi.baseUrl", { size: "wide", placeholder: ph("https://api.siliconflow.cn/v1", "https://api.openai.com/v1", "http://127.0.0.1:8000/v1") })),
        /* @__PURE__ */ import_react10.default.createElement(Row, { key: "m", label: "模型", hint: "留空用预置：硅基 FunAudioLLM/SenseVoiceSmall（免费），OpenAI whisper-1" }, /* @__PURE__ */ import_react10.default.createElement("div", { className: "ab-flex-1" }, f.text("voice.asrApi.model", { size: "wide", placeholder: ph("FunAudioLLM/SenseVoiceSmall", "whisper-1", "whisper-1") }), /* @__PURE__ */ import_react10.default.createElement(ModelPicker, { kind: "asr", keyFrom: "asr", toast, baseUrl: a.baseUrl || ph("https://api.siliconflow.cn/v1", "https://api.openai.com/v1", ""), apiKey: a.apiKey, value: a.model, onPick: (m) => setDraft(setPath(draft, "voice.asrApi.model", m)) }))),
        /* @__PURE__ */ import_react10.default.createElement(Row, { key: "k", label: "API Key", hint: "只存在本机，面板不回显；本地服务可留空。硅基的 Key 可以和「记忆」页的向量 Key 是同一个" }, f.secret("voice.asrApi.apiKey")),
        /* @__PURE__ */ import_react10.default.createElement(Row, { key: "l", label: "语言", hint: "可留空；只对支持 language 的模型有效" }, f.text("voice.asrApi.language", { placeholder: "zh" })),
        /* @__PURE__ */ import_react10.default.createElement(Row, { key: "p", label: "先用谁", hint: "QQ 自带一般 1~2 秒；硅基 SenseVoice 实测约 14 秒，建议先 QQ" }, f.select("voice.asrApi.prefer", [{ value: "qq", label: "先 QQ 自带（推荐）" }, { value: "cloud", label: "先云端识别" }], { width: 220 })),
        /* @__PURE__ */ import_react10.default.createElement(Row, { key: "t", label: "测试", hint: "先用 macOS 自带语音念一句，再交给云端识别；用这一页现在的设置，没保存也行" }, /* @__PURE__ */ import_react10.default.createElement(Btn, { small: true, onClick: async () => {
          toast("正在念一句再识别，可能要十几秒…");
          const r = await post("/voice/asr-provider-test", { text: "今天天气不错", voice: draft.voice });
          toast(r.ok ? "念的是「" + (r.said || "") + "」，听成了「" + (r.heard || "") + "」（" + (r.ms ?? 0) + " 毫秒）" : r.message);
        } }, "测试云端识别"))
      ] : null, /* @__PURE__ */ import_react10.default.createElement(AsrStatus, { toast })));
    }

    // client/src/pages/Backup.tsx
    var import_react11 = __toESM(require("react"), 1);
    function RemoteBackup({ toast }) {
      const [s, setS] = (0, import_react11.useState)(null);
      const [form, setForm] = (0, import_react11.useState)(null);
      const set = (k) => (e) => setForm((old) => {
        if (!old) return old;
        if (k === "keep") return { ...old, keep: Math.max(1, Math.round(Number(e.target.value) || 1)) };
        if (k === "enabled" || k === "autoCreate" || k === "forceOverwrite" || k === "webdavConfigOnly") {
          return { ...old, [k]: e.target.checked };
        }
        return { ...old, [k]: e.target.value };
      });
      const load = async (refreshForm = false, signal) => {
        const st = await get("/backup/remote/state", { signal });
        if (signal?.aborted || st?.aborted) return;
        if (!st.ok) {
          if (refreshForm) toast(st.message || "读不到云备份设置", "err");
          return;
        }
        setS(st);
        if (!refreshForm) return;
        const v = st.remote || {};
        setForm({
          provider: v.provider === "webdav" ? "webdav" : "gitee",
          enabled: !!v.enabled,
          owner: v.owner || "",
          repo: v.repo || "",
          token: "",
          branch: v.branch || "master",
          time: v.time || "03:30",
          keep: v.keep || 10,
          autoCreate: v.autoCreate !== false,
          forceOverwrite: !!v.forceOverwrite,
          webdavUrl: v.webdav?.url || "",
          webdavUsername: v.webdav?.username || "",
          webdavPassword: "",
          webdavConfigOnly: v.webdav?.configOnly === true
        });
      };
      (0, import_react11.useEffect)(() => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void load(true, controller?.signal);
        return () => controller?.abort();
      }, []);
      const running = Boolean(s && s.job && s.job.running);
      usePolling((signal) => load(false, signal), 1e3, [running], { enabled: running, immediate: false });
      const call = (p, body) => fetch(API + p, { method: "POST", headers: { "x-kith-backup": "1", "content-type": "application/json" }, body: JSON.stringify(body || {}) }).then((r) => r.json()).catch((error) => ({ ok: false, message: "备份请求失败：" + errMsg(error) }));
      const after = (r2, refreshForm = false) => {
        toast(r2.ok ? r2.message || "好了" : r2.message, r2.ok ? "ok" : "err");
        void load(Boolean(r2.ok && refreshForm));
      };
      if (!form) return null;
      const job = s && s.job;
      const webdav = form.provider === "webdav";
      const FieldBox = (label, k, placeholder, type) => /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex-1" }, /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mb-1" }, label), /* @__PURE__ */ import_react11.default.createElement("input", { className: "ab-input ab-w-full", type: type || "text", placeholder, value: String(form[k]), onChange: set(k) }));
      const saveBody = () => {
        const b = { provider: form.provider, enabled: form.enabled, time: form.time, keep: form.keep };
        if (webdav) {
          b.webdav = { url: form.webdavUrl.trim(), username: form.webdavUsername.trim(), configOnly: form.webdavConfigOnly, ...form.webdavPassword ? { password: form.webdavPassword } : {} };
        } else {
          Object.assign(b, { owner: form.owner.trim(), repo: form.repo.trim(), branch: form.branch.trim() || "master", autoCreate: form.autoCreate, forceOverwrite: form.forceOverwrite });
          if (form.token) b.token = form.token;
        }
        return b;
      };
      return /* @__PURE__ */ import_react11.default.createElement(Card, { fold: "backup-cloud", title: "云备份（Gitee / WebDAV）", desc: "每天到点自动打包一份备份，推到你的私有仓库或 WebDAV，换电脑或坏盘时也能找回来。" }, /* @__PURE__ */ import_react11.default.createElement(Seg, { value: form.provider, onChange: (v) => setForm({ ...form, provider: v }), options: [{ value: "gitee", label: "Gitee 私有仓库" }, { value: "webdav", label: "WebDAV" }] }), webdav ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note warn ab-mt-3 ab-mb-3" }, "⚠️ 备份里有全部聊天记录、记忆和账号凭证。WebDAV 请用自己可控的私有网盘，并尽量走 HTTPS；插件会自动创建 kith-backups 文件夹，只把 zip 上传到你的服务器，不会传给第三方。") : /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note warn ab-mt-3 ab-mb-3" }, "⚠️ 仓库必须是「私有」的！备份里有你全部的聊天记录、记忆和账号凭证，推到公开仓库等于把它们挂到网上。推送前会先向 Gitee 核实仓库确实是私有的，公开仓库一律拒绝推。"), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react11.default.createElement("label", { className: "ab-small ab-checkline" }, /* @__PURE__ */ import_react11.default.createElement("input", { type: "checkbox", checked: form.enabled, onChange: set("enabled") }), " 每天自动备份并推送"), form.enabled ? /* @__PURE__ */ import_react11.default.createElement("span", { className: "ab-small ab-muted" }, "下次：" + (s && s.nextAt ? String(s.nextAt).slice(0, 16).replace("T", " ") : "到点就跑")) : null), webdav ? /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-mt-3" }, FieldBox("服务器地址", "webdavUrl", "https://dav.jianguoyun.com/dav/")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-wrap ab-mt-2" }, FieldBox("用户名", "webdavUsername", "坚果云账号邮箱 / WebDAV 用户名"), FieldBox("密码/应用授权码", "webdavPassword", s && s.remote && s.remote.webdav && s.remote.webdav.hasPassword ? "已保存，留空就不改" : "坚果云：账户信息 → 安全选项 → 添加应用密码", "password")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mt-2" }, "会自动在服务器根目录创建 kith-backups 文件夹；填到已有文件夹也可以。"), /* @__PURE__ */ import_react11.default.createElement("label", { className: "ab-small ab-checkline ab-mt-3" }, /* @__PURE__ */ import_react11.default.createElement("input", { type: "checkbox", checked: form.webdavConfigOnly, onChange: set("webdavConfigOnly") }), " 仅备份配置文件（不含画作、表情、截图等媒体）"), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mt-1 ab-prose-hint" }, "勾选后打包 config.json、人格、心智核心（她的记忆、情绪、性格、关系）、日记、模块配置、聊天流水和当前工作区 DSH 会话；不包含画作 imagegen、表情 stickers、旧版截图、外部模块数据、语音缓存、模块库代码、日志和缓存。上传的 zip 会明显更小；远端保留份数对完整备份和仅配置备份分别计算。")) : /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-wrap ab-mt-3" }, FieldBox("Gitee 用户名", "owner", "如 gitee.com/小鱼 里的「小鱼」"), FieldBox("仓库名（私有）", "repo", "如 kith-backup，没有会自动建"), FieldBox("分支（一般不用改）", "branch", "master")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-mt-2" }, FieldBox("Gitee 私人令牌", "token", s && s.remote && s.remote.hasToken ? "已保存，留空就不改" : "下面第 2 步生成的那串", "password")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-wrap ab-mt-2" }, /* @__PURE__ */ import_react11.default.createElement("label", { className: "ab-small ab-checkline" }, /* @__PURE__ */ import_react11.default.createElement("input", { type: "checkbox", checked: form.autoCreate, onChange: set("autoCreate") }), " 仓库不存在时自动建（建的就是私有，推荐开）"), /* @__PURE__ */ import_react11.default.createElement("label", { className: "ab-small ab-checkline" }, /* @__PURE__ */ import_react11.default.createElement("input", { type: "checkbox", checked: form.forceOverwrite, onChange: set("forceOverwrite") }), " 允许覆盖已有内容的仓库"))), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-mt-2" }, FieldBox("每天几点备份", "time", "如 03:30"), FieldBox("远端留几份", "keep", "如 10")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react11.default.createElement("span", { className: "ab-flex" }, /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, kind: "primary", disabled: running, onClick: async () => after(await call("/backup/remote/config", saveBody()), true) }, "保存设置"), /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, disabled: running, onClick: async () => {
        if (!await AB_CONFIRM.ask("现在就把最新备份推到 " + (webdav ? "WebDAV" : "Gitee") + "？", { hint: "不会重新打包，推 backups 里最新的一份。", confirmLabel: "推送" })) return;
        after(await call("/backup/push"));
      } }, running ? "推送中…" : "立即推送"))), job && job.error ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note err ab-mt-3" }, "推送失败：" + job.error) : null, job && job.result ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mt-3" }, "上次推送：" + job.result.message) : null, /* @__PURE__ */ import_react11.default.createElement("details", { className: "ab-details-card" }, /* @__PURE__ */ import_react11.default.createElement("summary", { className: "ab-details-summary" }, webdav ? "📖 WebDAV 怎么填（点这里收起）" : "📖 第一次用？跟着下面 4 步做（点这里收起）"), webdav ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mt-2 ab-prose-hint" }, /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("b", null, "第 1 步 · 服务器地址："), "坚果云填 https://dav.jianguoyun.com/dav/（带 /dav/，只填域名根目录会 HTTP 410）；其他网盘填 WebDAV 根地址。"), /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("b", null, "第 2 步 · 用户名和密码/应用授权码："), "坚果云用户名就是账号邮箱；密码不是登录密码，去网页端「账户信息 → 安全选项 → 添加应用密码」生成一个，填到第二栏。"), /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("b", null, "第 3 步 · 保存并试推："), "点「保存设置」，再点「立即推送」。成功后每天按设置时间自动上传，远端按「留几份」清理旧 zip。"), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-mt-2" }, "插件会自动创建 kith-backups 文件夹；如果服务器不允许根目录建目录，可以先手动建好再把地址填到该文件夹。")) : /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mt-2 ab-prose-hint" }, /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("b", null, "第 1 步 · 注册 Gitee："), "打开 ", /* @__PURE__ */ import_react11.default.createElement("a", { href: "https://gitee.com/signup", target: "_blank", rel: "noreferrer" }, "gitee.com"), " 注册一个账号（手机号或邮箱都行，免费的）。"), /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("b", null, "第 2 步 · 生成令牌："), "登录后点右上角头像 →「设置」→ 左侧「安全设置」→「私人令牌」→「+ 生成新令牌」，勾选 ", /* @__PURE__ */ import_react11.default.createElement("b", null, "projects"), " 权限后提交，把显示出来的那串字符复制粘贴到上面的「Gitee 私人令牌」里（只显示一次，丢了就重新生成一个）。"), /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("b", null, "第 3 步 · 准备 git："), "Mac 上 git 跟着苹果的「命令行开发者工具」一起装：打开「终端」输入 ", /* @__PURE__ */ import_react11.default.createElement("code", null, "git --version"), " 回车，没装的话系统会弹窗问要不要安装，点「安装」等它装完，然后重启 DSH。能显示版本号就说明装过了，跳过这步。"), /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("b", null, "第 4 步 · 填上面的表格："), "「Gitee 用户名」填你个人主页地址 gitee.com/ 后面那串；「仓库名」自己起一个，比如 kith-backup；「私人令牌」粘第 2 步的；勾上「每天自动备份并推送」，点「保存设置」。仓库让插件自动建就行（建出来就是私有的）。如果自己在 Gitee 网页上建，右上角「+」→ 新建仓库时务必选 ", /* @__PURE__ */ import_react11.default.createElement("b", null, "「私有」"), "，不要勾「设置初始化 README」。"), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-mt-2" }, "弄完点一次「立即推送」试试，提示「已推送」就成功了，之后每天都会自动备份。备份超过 95MB 会自动分成若干卷推送（文件名带 .part01、.part02…）；恢复时把各卷按顺序合并回一个 zip 再导入——Windows 命令示例：copy /b kith-backup-xxx.zip.part01+kith-backup-xxx.zip.part02+… 完整的.zip"))), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mt-3" }, webdav ? "WebDAV 密码只存在本机配置里，不会展示；推送由插件直接上传，不经过第三方。" : "令牌只存在本机配置里，不会上传；推送走电脑上装的 git。有报错看上面的红字，一般都是令牌权限没勾对或 git 没装。"));
    }
    function Backup({ toast }) {
      const [s, setS] = (0, import_react11.useState)(null);
      const [path, setPath2] = (0, import_react11.useState)("");
      const [busy, setBusy] = (0, import_react11.useState)(false);
      const [over, setOver] = (0, import_react11.useState)(false);
      const [remoteFiles, setRemoteFiles] = (0, import_react11.useState)(null);
      const [remoteBusy, setRemoteBusy] = (0, import_react11.useState)(false);
      const [checks, setChecks] = (0, import_react11.useState)({});
      const fileRef = (0, import_react11.useRef)(null);
      const [loadErr, setLoadErr] = (0, import_react11.useState)("");
      const [pendingFile, setPendingFile] = (0, import_react11.useState)(null);
      const [pendingRemote, setPendingRemote] = (0, import_react11.useState)("");
      const [confirmCancelSessions, setConfirmCancelSessions] = (0, import_react11.useState)(false);
      const [resetBusy, setResetBusy] = (0, import_react11.useState)(false);
      const [resetSnapshot, setResetSnapshot] = (0, import_react11.useState)("");
      const load = async (signal) => {
        try {
          const r = await get("/backup/state", { signal });
          if (signal?.aborted || r?.aborted) return;
          if (r && r.ok !== false) {
            setS(r);
            setLoadErr("");
          } else {
            setS(null);
            setLoadErr(r?.message || "读不到备份状态");
          }
        } catch (e) {
          if (!signal?.aborted) setLoadErr("连不上插件：" + errMsg(e));
        }
      };
      (0, import_react11.useEffect)(() => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void load(controller?.signal);
        return () => controller?.abort();
      }, []);
      const running = Boolean(s && s.job && s.job.running);
      usePolling(load, 1e3, [running], { enabled: running, immediate: false });
      const call = (p, body) => fetch(API + p, { method: "POST", headers: { "x-kith-backup": "1", "content-type": "application/json" }, body: JSON.stringify(body || {}) }).then((r) => r.json()).catch((error) => ({ ok: false, message: "备份请求失败：" + errMsg(error) }));
      const after = (r) => {
        toast(r.ok ? r.message || "备份已导入（" + String(r.files ?? 0) + " 个文件），重启 DSH 后换上" : r.message, r.ok ? "ok" : "err");
        void load();
      };
      const upload = async (file) => {
        if (file) setPendingFile(file);
      };
      const uploadConfirmed = async () => {
        const file = pendingFile;
        setPendingFile(null);
        if (!file) return;
        setBusy(true);
        try {
          after(await fetch(API + "/backup/upload", { method: "POST", headers: { "x-kith-backup": "1" }, body: file }).then((r) => r.json()));
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy(false);
        }
      };
      const loadRemote = async () => {
        setRemoteBusy(true);
        try {
          const r = await call("/backup/remote/list");
          if (!r.ok) toast(r.message, "err");
          else setRemoteFiles(Array.isArray(r.files) ? r.files : []);
        } finally {
          setRemoteBusy(false);
        }
      };
      const restoreRemote = async (name) => setPendingRemote(name);
      const restoreRemoteConfirmed = async () => {
        const name = pendingRemote;
        setPendingRemote("");
        if (!name) return;
        setBusy(true);
        try {
          after(await call("/backup/remote/restore", { name }));
        } finally {
          setBusy(false);
        }
      };
      const deferredHint = () => s?.deferredSessions?.remaining ? `

    注意：现在还有 ${s.deferredSessions.remaining} 个会话等待工作区「${s.deferredSessions.target || ""}」，导入新备份会替换这个等待任务。` : "";
      const retrySessions = async () => {
        setBusy(true);
        try {
          after(await call("/backup/sessions/retry"));
        } finally {
          setBusy(false);
        }
      };
      const cancelSessions = async () => {
        setConfirmCancelSessions(false);
        setBusy(true);
        try {
          after(await call("/backup/sessions/cancel"));
        } finally {
          setBusy(false);
        }
      };
      const resetMind = async () => {
        setResetBusy(true);
        try {
          const r = await call("/backup/mind-reset", { confirm: true });
          if (r.ok) {
            const snap = r.snapshot || "";
            setResetSnapshot(snap);
            toast(snap ? `已全新开养，旧数据已自动备份至 ${snap}` : r.message || "已清空心智记忆", "ok");
          } else {
            toast(r.message || "重置心智记忆失败", "err");
          }
        } finally {
          setResetBusy(false);
        }
      };
      const size = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.ceil(n / 1024) + " KB";
      const verify = async (name) => {
        setChecks((old) => ({ ...old, [name]: { busy: true } }));
        const r = await call("/backup/verify", { name });
        setChecks((old) => ({ ...old, [name]: r }));
        toast(r.ok ? "备份校验通过" : r.message || "校验失败", r.ok ? "ok" : "err");
      };
      const job = s && s.job;
      const backupRows = s?.list?.length ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-mt-3" }, s.list.slice(0, 8).map((b) => {
        const c = checks[b.name] || {};
        return /* @__PURE__ */ import_react11.default.createElement("div", { key: b.name, className: "ab-small ab-mt-1" }, /* @__PURE__ */ import_react11.default.createElement("div", null, b.name + " · " + size(b.bytes) + (b.createdAt ? " · " + String(b.createdAt).replace(/^(\d{4})(\d{2})(\d{2})-(\d{6}).*$/, "$1-$2-$3 $4") : "")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-gap-1 ab-mt-1" }, /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, disabled: c.busy, onClick: () => verify(b.name) }, c.busy ? "校验中…" : "验证"), c.ok ? /* @__PURE__ */ import_react11.default.createElement("span", { className: "ab-muted" }, `✓ ${String(c.files ?? 0)} 个文件 · ${c.configOnly ? "仅配置" : "完整"} · ${c.version || "版本未知"}${c.sessions ? " · " + c.sessions + " 个会话" : ""}`) : c.message ? /* @__PURE__ */ import_react11.default.createElement("span", { className: "ab-err-text" }, c.message) : null));
      })) : null;
      if (loadErr) return /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react11.default.createElement(ErrorBlock, { title: "读不到备份状态", message: loadErr, hint: "备份目录在数据目录 backups/ 下。", onRetry: () => {
        void load();
      } }));
      if (!s) return /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react11.default.createElement(Skeleton, { kind: "card", label: "正在读备份状态" }), /* @__PURE__ */ import_react11.default.createElement(Skeleton, { kind: "row", rows: 3, label: "正在读备份状态" }));
      return /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react11.default.createElement(Card, { title: "备份", desc: "把配置、记忆、人设、表情、模块和ta的数据打成一个文件，放到新电脑上恢复。" }, /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note warn ab-mb-3" }, "备份文件里有账号凭证和聊天记录，别发给别人，也别传到公开的地方。"), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, kind: "primary", disabled: running, onClick: async () => after(await call("/backup/create")) }, running ? "打包中 " + (job?.done || 0) + " / " + (job?.total || "…") : "立即备份"), /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await call("/backup/open");
        if (!r.ok) toast(r.message);
      } }, "打开备份文件夹")), job && job.error ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note err ab-mt-3" }, "备份失败：" + job.error) : null, job && job.result ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mt-3" }, "刚生成：" + (job.result.name || "") + "，" + (job.result.files ?? 0) + " 个文件" + (job.result.skipped?.length ? "；有 " + job.result.skipped.length + " 个文件没能带上：" + job.result.skipped.slice(0, 5).join("、") : "")) : null, s?.ok === false ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note err", role: "status" }, s.message || "读不到备份状态") : null, backupRows), /* @__PURE__ */ import_react11.default.createElement(RemoteBackup, { toast }), /* @__PURE__ */ import_react11.default.createElement(Card, { fold: "backup-restore", title: "从备份恢复", desc: "在新电脑上先装好 DSH 和 Kith，再把备份拖进来。重启 DSH 后自动换上设置和数据、重新安装模块库里的模块、放回 QQ 会话，原来的文件留在 backups 文件夹。" }, s && s.modules && s.modules.length ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted ab-mb-2" }, "还没装回来的模块：" + s.modules.join("、") + "（下次启动再试）") : null, s && s.deferredSessions ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note warn ab-mb-3" }, "还有 " + s.deferredSessions.remaining + " 个会话等待工作区「" + s.deferredSessions.target + "」；普通数据已经恢复。挂回外盘后可以继续补会话。", /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-mt-2" }, /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, kind: "primary", disabled: busy || !s.deferredSessions.remaining, onClick: retrySessions }, busy ? "处理中…" : "继续恢复会话"), confirmCancelSessions ? /* @__PURE__ */ import_react11.default.createElement(ConfirmInline, { question: "取消等待中的会话恢复？", hint: "已经恢复的普通数据不会撤销。", confirmLabel: "取消等待", onConfirm: cancelSessions, onCancel: () => setConfirmCancelSessions(false) }, "取消等待") : /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, kind: "ghost", disabled: busy, onClick: () => setConfirmCancelSessions(true) }, "取消等待"))) : null, s && s.pending ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note warn" }, "已导入 " + s.pending.files + " 个文件（备份于 " + String(s.pending.createdAt || "").slice(0, 16).replace("T", " ") + "），重启 DSH 后换上。", /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-mt-2" }, /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => after(await call("/backup/cancel")) }, "取消恢复"))) : [
        /* @__PURE__ */ import_react11.default.createElement("input", { key: "f", ref: fileRef, type: "file", accept: ".zip", className: "ab-hidden-input", onChange: (e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        } }),
        /* @__PURE__ */ import_react11.default.createElement(
          "div",
          {
            key: "b",
            className: cx("ab-drop", over && "over"),
            onClick: () => fileRef.current && fileRef.current.click(),
            onDragOver: (e) => {
              e.preventDefault();
              setOver(true);
            },
            onDragLeave: () => setOver(false),
            onDrop: (e) => {
              e.preventDefault();
              setOver(false);
              void upload(e.dataTransfer.files[0]);
            }
          },
          busy ? "导入中…" : "把备份 zip 拖到这里，或点这里选择文件"
        ),
        pendingFile ? /* @__PURE__ */ import_react11.default.createElement(
          ConfirmInline,
          {
            key: "pf",
            question: "导入「" + pendingFile.name + "」并替换本机数据？",
            hint: "重启 DSH 后，这台电脑上的配置、记忆、人设等会被这份备份替换；原来的文件留在 backups 文件夹。" + (deferredHint() ? " 注意：" + String(deferredHint()).trim() : ""),
            confirmLabel: "导入并替换",
            onConfirm: uploadConfirmed,
            onCancel: () => setPendingFile(null)
          },
          "确认导入"
        ) : null,
        /* @__PURE__ */ import_react11.default.createElement("div", { key: "p", className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react11.default.createElement("input", { className: "ab-input", placeholder: "文件很大时填完整路径，如 " + exPath("Desktop/kith-backup.zip"), value: path, onChange: (e) => setPath2(e.target.value) }), path.trim() ? /* @__PURE__ */ import_react11.default.createElement(
          ConfirmInline,
          {
            question: "导入「" + path.trim() + "」并替换本机数据？",
            hint: "重启 DSH 后会替换这台电脑上的配置、记忆与人设。" + (deferredHint() ? " 注意：" + String(deferredHint()).trim() : ""),
            confirmLabel: "导入并替换",
            onConfirm: async () => {
              setBusy(true);
              try {
                after(await call("/backup/restore-path", { path }));
              } finally {
                setBusy(false);
              }
            }
          },
          "导入"
        ) : /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, disabled: true }, "导入")),
        /* @__PURE__ */ import_react11.default.createElement("div", { key: "r", className: "ab-mt-3" }, /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-section-title" }, "从 WebDAV 恢复"), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, disabled: remoteBusy, onClick: loadRemote }, remoteBusy ? "读取中…" : "拉取备份列表")), remoteFiles === null ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "先在「云备份」里切到 WebDAV 并保存设置。") : remoteFiles.length === 0 ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "远端 kith-backups 里还没有备份。") : /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-mt-2" }, remoteFiles.map((name) => /* @__PURE__ */ import_react11.default.createElement("div", { key: name, className: "ab-remote-row" }, /* @__PURE__ */ import_react11.default.createElement("span", { className: "ab-small ab-code-path" }, (name.startsWith("kith-config-") ? "仅配置 · " : "") + name), pendingRemote === name ? /* @__PURE__ */ import_react11.default.createElement(ConfirmInline, { question: "从 WebDAV 拉回「" + name + "」并恢复？", hint: "重启 DSH 后替换本机数据。", confirmLabel: "拉回并恢复", onConfirm: restoreRemoteConfirmed, onCancel: () => setPendingRemote("") }, "拉回并恢复") : /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, disabled: busy, onClick: () => restoreRemote(name) }, "拉回并恢复")))))
      ]), /* @__PURE__ */ import_react11.default.createElement(Card, { section: "backup-mind-reset", title: "全新开养（重置心智记忆）", desc: "会清空历史记忆、人物关系、情绪与生活日志，保留你的人格卡、平台连接、聊天配置与参数设置，并在清空前自动生成一份本地快照供随时反悔恢复。" }, /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note warn ab-mb-3" }, "重置会立刻清空当前心智库中的经历、人物关系、生活线索与内心日志，但不会改动人格卡、平台账号与各项设置；重置前会自动在 ", /* @__PURE__ */ import_react11.default.createElement("code", null, "mind/snapshots/"), " 下保存一份完整的 SQLite 快照。"), /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-flex ab-wrap ab-gap-2" }, resetBusy ? /* @__PURE__ */ import_react11.default.createElement(Btn, { small: true, kind: "danger", disabled: true }, "正在快照并重置…") : /* @__PURE__ */ import_react11.default.createElement(
        ConfirmInline,
        {
          question: "确认清空心智记忆并重新开始？",
          hint: "将自动先生成一份本地快照；人格卡、平台连接、聊天配置与所有参数设置均会完整保留。",
          confirmLabel: "确认清空并全新开养",
          triggerKind: "danger",
          onConfirm: () => {
            void resetMind();
          }
        },
        "清空记忆，全新开养"
      )), resetSnapshot ? /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-note accent ab-mt-3", role: "status" }, "已完成重置并全新开养。重置前的数据已自动保存为本地快照：", /* @__PURE__ */ import_react11.default.createElement("code", null, resetSnapshot)) : null), /* @__PURE__ */ import_react11.default.createElement(Card, { fold: "backup-exclusions", title: "备份范围", desc: "这些要在新电脑上重新弄一下。" }, /* @__PURE__ */ import_react11.default.createElement("div", { className: "ab-small ab-muted" }, "DSH 自己的设置和模型密钥、QQ 网关 SnowLuma 的登录、QQ 工作区以外的 DSH 会话；外部模块的浏览器登录要重新扫码；日志和缓存不备份；翻唱环境和外部桌面模块的 Electron 要重新安装；数据目录以外的路径（比如 ffmpeg、本地图片文件夹）在新电脑上要重新填。")));
    }

    // client/src/pages/Bili.tsx
    var import_react13 = __toESM(require("react"), 1);

    // client/src/components/QrLoginCard.tsx
    var import_react12 = __toESM(require("react"), 1);
    var STATUS_LABELS = {
      pending: "等待扫码",
      scanned: "已扫码，请在手机端确认",
      confirmed: "登录成功",
      expired: "二维码已过期",
      cancelled: "已取消扫码",
      error: "扫码异常"
    };
    function QrLoginCard({
      startPath,
      pollPath,
      cancelPath,
      logoutPath,
      loggedIn = false,
      userLabel = "",
      onLoggedIn,
      onLoggedOut,
      toast
    }) {
      const [session, setSession] = (0, import_react12.useState)(null);
      const [busy, setBusy] = (0, import_react12.useState)(false);
      const mountedRef = (0, import_react12.useRef)(true);
      const activeSessionIdRef = (0, import_react12.useRef)("");
      const sessionId = session?.id || "";
      const sessionStatus = session?.status || "";
      const pollingActive = Boolean(sessionId && (sessionStatus === "pending" || sessionStatus === "scanned"));
      (0, import_react12.useEffect)(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
        };
      }, []);
      (0, import_react12.useEffect)(() => {
        activeSessionIdRef.current = sessionId;
      }, [sessionId]);
      const runPoll = async (id, signal) => {
        if (!id || !mountedRef.current || signal?.aborted) return;
        try {
          const r = await post(pollPath, { id }, { signal });
          if (!mountedRef.current || signal?.aborted || r?.aborted || activeSessionIdRef.current !== id) return;
          if (!r || r.ok === false) return;
          if (r.session) setSession(r.session);
          if (r.session?.status === "confirmed" || r.loggedIn) {
            toast?.("扫码登录成功", "ok");
            onLoggedIn?.();
            return "stop";
          }
        } catch {
        }
      };
      usePolling((signal) => runPoll(sessionId, signal), 2e3, [pollingActive, sessionId, pollPath], { enabled: Boolean(pollingActive && sessionId), immediate: false });
      const startQr = async () => {
        setBusy(true);
        activeSessionIdRef.current = "";
        try {
          const r = await post(startPath, {});
          if (!mountedRef.current) return;
          if (!r?.ok || !r.session) {
            toast?.(r?.message || "获取登录二维码失败", "err");
            return;
          }
          activeSessionIdRef.current = r.session.id || "";
          setSession(r.session);
        } catch (e) {
          if (mountedRef.current) toast?.("获取二维码失败：" + errMsg(e), "err");
        } finally {
          if (mountedRef.current) setBusy(false);
        }
      };
      const cancelQr = async () => {
        if (!session?.id || !cancelPath) {
          activeSessionIdRef.current = "";
          setSession(null);
          return;
        }
        const targetId = session.id;
        setBusy(true);
        activeSessionIdRef.current = "";
        try {
          const r = await post(cancelPath, { id: targetId });
          if (!mountedRef.current) return;
          if (r?.session) setSession(r.session);
          else setSession(null);
        } catch (e) {
          if (mountedRef.current) toast?.(errMsg(e), "err");
        } finally {
          if (mountedRef.current) setBusy(false);
        }
      };
      const doLogout = async () => {
        if (!logoutPath) return;
        setBusy(true);
        activeSessionIdRef.current = "";
        try {
          const r = await post(logoutPath, {});
          if (!mountedRef.current) return;
          if (r?.ok === false) toast?.(r.message || "退出登录失败", "err");
          else {
            setSession(null);
            toast?.(r?.message || "已退出登录并清除本地凭据", "ok");
            onLoggedOut?.();
          }
        } catch (e) {
          if (mountedRef.current) toast?.(errMsg(e), "err");
        } finally {
          if (mountedRef.current) setBusy(false);
        }
      };
      return /* @__PURE__ */ import_react12.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react12.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react12.default.createElement("span", { className: cx("ab-badge", loggedIn ? "ok" : "dim") }, loggedIn ? `已登录${userLabel ? ` · ${userLabel}` : ""}` : "未登录"), /* @__PURE__ */ import_react12.default.createElement(Btn, { small: true, kind: "primary", disabled: busy, onClick: startQr }, busy ? "请稍候…" : session ? "刷新二维码" : loggedIn ? "重新扫码覆盖" : "生成登录二维码"), pollingActive ? /* @__PURE__ */ import_react12.default.createElement(Btn, { small: true, disabled: busy, onClick: () => void runPoll(sessionId) }, "立即检查") : null, pollingActive && cancelPath ? /* @__PURE__ */ import_react12.default.createElement(Btn, { small: true, kind: "ghost", disabled: busy, onClick: cancelQr }, "取消") : null, loggedIn && logoutPath ? /* @__PURE__ */ import_react12.default.createElement(Btn, { small: true, kind: "ghost", disabled: busy, onClick: doLogout }, "退出并清除凭据") : null), session ? /* @__PURE__ */ import_react12.default.createElement("div", { className: "ab-note ab-qr-box", "aria-live": "polite" }, session.qrDataUrl ? /* @__PURE__ */ import_react12.default.createElement("img", { className: "ab-qr-img", src: session.qrDataUrl, alt: "扫码登录二维码" }) : null, /* @__PURE__ */ import_react12.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react12.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react12.default.createElement("span", { className: "ab-upill" }, STATUS_LABELS[session.status] || session.status), session.message ? /* @__PURE__ */ import_react12.default.createElement("span", { className: "ab-small" }, session.message) : null), session.url ? /* @__PURE__ */ import_react12.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react12.default.createElement("span", { className: "ab-small ab-muted ab-flex-1 ab-qr-url" }, session.url), /* @__PURE__ */ import_react12.default.createElement(
        Btn,
        {
          small: true,
          kind: "ghost",
          onClick: () => {
            void clipboard(session.url).then((ok) => toast?.(ok === false ? "复制失败，请手动复制" : "授权链接已复制", ok === false ? "err" : "ok")).catch((e) => toast?.(errMsg(e), "err"));
          }
        },
        "复制链接"
      )) : null)) : null);
    }

    // client/src/pages/Bili.tsx
    function Bili({ st: _st, draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [status, setStatus] = (0, import_react13.useState)(null);
      const [shots, setShots] = (0, import_react13.useState)(null);
      const [page, setPage] = (0, import_react13.useState)(1);
      const [busy, setBusy] = (0, import_react13.useState)(false);
      const [loadErr, setLoadErr] = (0, import_react13.useState)("");
      const mountedRef = (0, import_react13.useRef)(true);
      const shotsSeqRef = (0, import_react13.useRef)(0);
      const loadStatus = async (signal) => {
        try {
          const r = await get("/bili/status", signal ? { signal } : {});
          if (r?.aborted || !mountedRef.current) return;
          if (r && r.ok !== false) {
            setStatus(r);
            setLoadErr("");
          } else {
            setLoadErr(r?.message || "读取 Bilibili 状态失败");
          }
        } catch (e) {
          if (mountedRef.current) setLoadErr("连不上 Bilibili 模块：" + errMsg(e));
        }
      };
      const loadShots = async (targetPage = page, signal) => {
        const seq = ++shotsSeqRef.current;
        try {
          const r = await get(`/bili/shots?page=${targetPage}&pageSize=12`, signal ? { signal } : {});
          if (r?.aborted || !mountedRef.current || seq !== shotsSeqRef.current) return;
          if (r && r.ok !== false) setShots(r);
        } catch {
        }
      };
      const refreshAll = async (targetPage = page, signal) => {
        if (mountedRef.current) setBusy(true);
        try {
          await Promise.all([loadStatus(signal), loadShots(targetPage, signal)]);
        } finally {
          if (mountedRef.current) setBusy(false);
        }
      };
      (0, import_react13.useEffect)(() => {
        mountedRef.current = true;
        const ac = new AbortController();
        void refreshAll(1, ac.signal);
        return () => {
          mountedRef.current = false;
          ac.abort();
        };
      }, []);
      const deleteShot = async (file) => {
        setBusy(true);
        try {
          const r = await post("/bili/shots/delete", { file });
          notify(toast, r);
          await refreshAll(page);
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy(false);
        }
      };
      const clearShots = async () => {
        setBusy(true);
        try {
          const r = await post("/bili/shots/delete", { clearAll: true });
          notify(toast, r);
          setPage(1);
          await refreshAll(1);
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy(false);
        }
      };
      const resumeAccount = async () => {
        setBusy(true);
        try {
          const r = await post("/bili/resume", {});
          notify(toast, r);
          await loadStatus();
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy(false);
        }
      };
      if (loadErr && !status) {
        return /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react13.default.createElement(
          ErrorBlock,
          {
            title: "读不到 Bilibili 状态",
            message: loadErr,
            hint: "确认内置 bili 模块未被关闭。",
            onRetry: () => void refreshAll(page)
          }
        ));
      }
      const acct = status?.account;
      const userLabel = acct?.uname ? `${acct.uname}${acct.mid ? ` (UID ${acct.mid})` : ""}` : acct?.mid ? `UID ${acct.mid}` : "";
      return /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react13.default.createElement(
        Card,
        {
          section: "bili-account",
          title: "Bilibili 账号与扫码登录",
          desc: "通过宿主统一 core.qr 状态机完成 B 站 Web 扫码；凭据仅以 0o600 落盘且绝不回传到前端，遇到 -101 或风控会自动暂停保护。",
          right: f.sw("bili.enabled", { label: "启用 Bilibili 模块" })
        },
        !status ? /* @__PURE__ */ import_react13.default.createElement(Skeleton, { kind: "row", rows: 2, label: "正在读取 Bilibili 登录状态" }) : /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-grid" }, acct?.paused ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-note warn" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "ab-small" }, acct.pauseReason || "账号因鉴权失效或风控已自动暂停。"), /* @__PURE__ */ import_react13.default.createElement(Btn, { small: true, disabled: busy, onClick: resumeAccount }, "恢复状态"))) : null, /* @__PURE__ */ import_react13.default.createElement(
          QrLoginCard,
          {
            startPath: "/bili/qr/start",
            pollPath: "/bili/qr/poll",
            cancelPath: "/bili/qr/cancel",
            logoutPath: "/bili/qr/logout",
            loggedIn: Boolean(acct?.loggedIn),
            userLabel,
            toast,
            onLoggedIn: () => void loadStatus(),
            onLoggedOut: () => void loadStatus()
          }
        ))
      ), /* @__PURE__ */ import_react13.default.createElement(
        Card,
        {
          section: "bili-settings",
          title: "解析、视觉与分享策略",
          desc: "控制工具权限、群聊单队列防刷屏以及视频理解（video-understand）增强选项。改动后点击底部保存生效。"
        },
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "只允许管理员调用", hint: "开启后群里或非管理员私聊不能主动调用 B 站检索与分享工具" }, f.sw("bili.ownerOnly", { label: "只允许管理员调用" })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "允许在群聊分享", hint: "关掉后仅可在私聊解析和分享 B 站视频" }, f.sw("bili.allowGroups", { label: "允许在群聊分享" })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "群聊分享队列上限", hint: "默认 1 条并发防刷屏（1–10），配合冷静期确保群消息秩序" }, f.num("bili.groupQueueLimit", { min: 1, max: 10 })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "群分享冷却时间（秒）", hint: "同一群两次自动分享之间的最短间隔（0–3600 秒）" }, f.num("bili.shareThrottleSec", { min: 0, max: 3600 })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "解析官方字幕", hint: "获取视频官方 CC / AI 字幕要点（自动兼容 WBI 接口）" }, f.sw("bili.includeSubtitles", { label: "解析官方字幕" })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "附带热门弹幕", hint: "抽取代表性弹幕样本，辅助模型把握视频梗点与节奏" }, f.sw("bili.includeDanmaku", { label: "附带热门弹幕" })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "附带热门评论", hint: "私聊解析与分享时补充精选高赞评论摘录" }, f.sw("bili.includeComments", { label: "附带热门评论" })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "启用帧视觉理解", hint: status?.videoUnderstandReady ? "已连接 video-understand 管线，支持抽帧多模态摘要" : "未检测到 video-understand 模块时自动降级为元信息摘要" }, f.sw("bili.visualUnderstand", { label: "启用帧视觉理解" })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "本地截图保留上限", hint: "超出容量或过期 14 天将自动清理旧封面/截图，防止磁盘膨胀" }, f.num("bili.galleryMaxEntries", { min: 8, max: 240 })),
        /* @__PURE__ */ import_react13.default.createElement(Row, { label: "失效/风控主动提醒", hint: "遇到 -101 或风控暂停时给管理员发私聊提醒重新扫码" }, f.sw("bili.pollPausedNotice", { label: "失效/风控主动提醒" }))
      ), /* @__PURE__ */ import_react13.default.createElement(
        Card,
        {
          section: "bili-gallery",
          title: "B 站截图与封面相册",
          desc: "每次解析/分享过的视频封面和抽帧截图按时间倒序保存在此，支持分页浏览与安全删除。",
          right: /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react13.default.createElement("span", { className: "ab-upill" }, `${status?.shotsCount ?? shots?.total ?? 0} / ${status?.maxEntries ?? 48} 张`), /* @__PURE__ */ import_react13.default.createElement(Btn, { small: true, kind: "ghost", disabled: busy || !shots?.items?.length, onClick: clearShots }, "清空相册"))
        },
        !shots ? /* @__PURE__ */ import_react13.default.createElement(Skeleton, { kind: "row", rows: 3, label: "正在加载截图相册" }) : !shots.items.length ? /* @__PURE__ */ import_react13.default.createElement(
          Empty,
          {
            icon: "📺",
            title: "还没有 B 站截图记录",
            text: "在聊天里发一段 BV 号或 B 站链接让模型解析/分享后，视频封面与视觉分析截图会归档在这里。"
          }
        ) : /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-shots" }, shots.items.map((item) => /* @__PURE__ */ import_react13.default.createElement("div", { key: item.file, className: "ab-shot" }, /* @__PURE__ */ import_react13.default.createElement(
          "img",
          {
            src: `/kith/api/bili/shot?file=${encodeURIComponent(item.file)}`,
            alt: item.title || item.bvid,
            loading: "lazy"
          }
        ), /* @__PURE__ */ import_react13.default.createElement("div", { className: "cap" }, `${item.title || item.bvid} · ${timeAgo(item.createdAt)}`), /* @__PURE__ */ import_react13.default.createElement("div", { className: "x" }, /* @__PURE__ */ import_react13.default.createElement(Btn, { small: true, kind: "danger", title: `删除 ${item.title || item.bvid}`, disabled: busy, onClick: () => void deleteShot(item.file) }, "删"))))), shots.totalPages > 1 ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react13.default.createElement(
          Btn,
          {
            small: true,
            disabled: busy || shots.page <= 1,
            onClick: () => {
              const next = Math.max(1, shots.page - 1);
              setPage(next);
              void loadShots(next);
            }
          },
          "上一页"
        ), /* @__PURE__ */ import_react13.default.createElement("span", { className: "ab-small ab-muted" }, `第 ${shots.page} / ${shots.totalPages} 页`), /* @__PURE__ */ import_react13.default.createElement(
          Btn,
          {
            small: true,
            disabled: busy || shots.page >= shots.totalPages,
            onClick: () => {
              const next = Math.min(shots.totalPages, shots.page + 1);
              setPage(next);
              void loadShots(next);
            }
          },
          "下一页"
        )) : null)
      ));
    }

    // client/src/pages/Diary.tsx
    var import_react14 = __toESM(require("react"), 1);
    function QzoneSocial({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [s, setS] = (0, import_react14.useState)(null);
      const load = () => get("/qzone/social/state").then(setS);
      (0, import_react14.useEffect)(() => {
        void load();
      }, []);
      return /* @__PURE__ */ import_react14.default.createElement(Card, { fold: "diary-social", title: "空间互动", right: f.sw("qzoneSocial.enabled"), desc: "她醒着、空闲时会定期检查自己说说下的新评论，并决定是否回复。她想逛好友空间时，也会按设置点赞或评论。" }, /* @__PURE__ */ import_react14.default.createElement(Row, { label: "回复自己说说下的评论" }, f.sw("qzoneSocial.replyOwn")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "评论好友的说说" }, f.sw("qzoneSocial.commentFriends")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "顺手点赞" }, f.sw("qzoneSocial.like")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "好友说说互动概率", hint: "每条说说只判断一次" }, f.percent("qzoneSocial.friendChance")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "你的说说互动概率" }, f.percent("qzoneSocial.ownerChance")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "每天最多评论", hint: "点赞不算" }, f.range("qzoneSocial.maxPerDay", 0, 30, 1, (v) => v + " 条")), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted ab-small" }, s ? "今天评论了 " + (s.count ?? 0) + " 条" + (s.lastReplyCheck ? "，上次检查新评论 " + timeAgo(s.lastReplyCheck) : "") + (s.lastRun ? "，上次逛空间 " + timeAgo(s.lastRun) : "") : ""), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react14.default.createElement(Btn, { small: true, onClick: async () => {
        toast("ta去逛空间了…");
        const r = await post("/qzone/social/run");
        notify(toast, r);
        void load();
      } }, "现在逛一次")), s && s.history && s.history.length ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-list ab-mt-3" }, s.history.map((x, i) => /* @__PURE__ */ import_react14.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "meta" }, timeAgo(x.at), /* @__PURE__ */ import_react14.default.createElement("br", null), SOCIAL_KIND[x.kind] || x.kind), /* @__PURE__ */ import_react14.default.createElement("div", { className: "body" }, /* @__PURE__ */ import_react14.default.createElement("b", null, x.who), x.post ? /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted" }, " 的「" + x.post + "」") : null, x.text ? /* @__PURE__ */ import_react14.default.createElement("div", null, x.text) : null)))) : null);
    }
    function DiaryAudience({ draft, setDraft, toast }) {
      const mode = draft.diary.visibility;
      const partial = mode === "selected" || mode === "excluded";
      const [friends, setFriends] = (0, import_react14.useState)(null);
      const [query, setQuery] = (0, import_react14.useState)("");
      const qqText = draft.diary.audienceQQs || "";
      const selected = Array.from(new Set(String(qqText).split(/[\s,，;；]+/).filter(Boolean)));
      const setList = (list) => setDraft(setPath(draft, "diary.audienceQQs", Array.from(new Set(list)).join("\n")));
      const toggle = (qq) => setList(selected.includes(qq) ? selected.filter((q) => q !== qq) : [...selected, qq]);
      return /* @__PURE__ */ import_react14.default.createElement("div", null, /* @__PURE__ */ import_react14.default.createElement(Row, { label: "谁能看", hint: "和 QQ 空间的可见范围一致" }, /* @__PURE__ */ import_react14.default.createElement(Select, { value: mode, options: AUDIENCE_OPTIONS, width: 170, onChange: (v) => setDraft(setPath(draft, "diary.visibility", v)) })), partial ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-flex ab-gap-2 ab-mb-2" }, /* @__PURE__ */ import_react14.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        try {
          const r = await get("/diary/friends");
          if (!r.ok) {
            toast(r.message || "读取好友失败");
            return;
          }
          setFriends(r.friends || []);
        } catch (e) {
          toast(errMsg(e));
        }
      } }, "从好友列表选择"), /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted ab-small" }, "已选 " + selected.length + " 人，只对之后发的说说生效")), friends ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-mb-2" }, /* @__PURE__ */ import_react14.default.createElement("input", { className: "ab-input", placeholder: "搜索昵称或 QQ 号", value: query, onChange: (e) => setQuery(e.target.value) }), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-scroll-sm ab-mt-2" }, friends.filter((f) => ((f.name || "") + f.qq).toLowerCase().includes(query.toLowerCase())).map((f) => /* @__PURE__ */ import_react14.default.createElement("label", { key: f.qq, className: "ab-checkrow" }, /* @__PURE__ */ import_react14.default.createElement("input", { type: "checkbox", checked: selected.includes(f.qq), onChange: () => toggle(f.qq) }), " " + (f.name || "（无备注）") + "（" + f.qq + "）")))) : null, /* @__PURE__ */ import_react14.default.createElement("textarea", { className: "ab-textarea ab-textarea-sm", placeholder: "也可以直接填 QQ 号，一行一个", value: qqText, onChange: (e) => setDraft(setPath(draft, "diary.audienceQQs", e.target.value)) }), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-muted ab-mt-2" }, mode === "selected" ? "名单为空时不会发布，也不会退回公开。" : "这些好友看不到之后的说说。")) : null);
    }
    function DiaryMedia({ st, draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [preview, setPreview] = (0, import_react14.useState)(null);
      const [busy, setBusy] = (0, import_react14.useState)(false);
      const request = (0, import_react14.useRef)(0);
      const unsaved = JSON.stringify(draft.diary) !== JSON.stringify(st.config.diary);
      (0, import_react14.useEffect)(() => {
        request.current++;
        setPreview(null);
        setBusy(false);
      }, [JSON.stringify(draft.diary)]);
      (0, import_react14.useEffect)(() => () => {
        request.current++;
      }, []);
      const generate = async () => {
        const id = ++request.current;
        setBusy(true);
        setPreview(null);
        try {
          const result = await post("/diary/preview", {});
          if (id !== request.current) return;
          if (!result.ok) {
            toast(result.message || "预览没有生成");
            return;
          }
          setPreview(result);
        } finally {
          if (id === request.current) setBusy(false);
        }
      };
      return /* @__PURE__ */ import_react14.default.createElement(Card, { fold: "diary-rich", title: "图文日记与预览", right: f.sw("diary.rich.enabled"), desc: "默认关闭。开启后围绕公开浏览经历或心情写日记，按备注挑选配图；关闭后沿用原来的日记流程。" }, draft.diary.rich?.enabled ? /* @__PURE__ */ import_react14.default.createElement("div", null, /* @__PURE__ */ import_react14.default.createElement(Row, { label: "表情包", hint: "默认关闭，需管理员单独开启；开启后可能将从群聊收藏的表情图发布到空间" }, f.sw("diary.rich.stickers")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "公开浏览配图", hint: "仅取已浏览作品的公开封面；发布会附原作者和作品链接" }, f.sw("diary.rich.browsing")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "使用指定目录的图片", hint: "只放你允许自动发布到空间的图片；文件内容不会自动识别隐私" }, f.sw("diary.rich.local")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "本地图片目录", hint: "由管理员主动填写完整路径。留空不扫描；不读取桌面或聊天截图" }, f.text("diary.rich.folder", { placeholder: "留空不读取本地图库" })), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "每篇最多配图" }, f.num("diary.rich.maxImages", { min: 1, max: 4 }))) : null, /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-muted ab-my-3" }, "先保存设置再预览。预览不会发布、记入发布历史或消耗当天次数；「现在写一篇」会重新写作，遵守保存的可见范围。"), unsaved ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-warn-text ab-mb-2" }, "日记设置尚未保存，保存后可生成预览。") : null, /* @__PURE__ */ import_react14.default.createElement(Btn, { kind: "ghost", disabled: busy || unsaved, onClick: generate }, busy ? "正在生成预览…" : "生成预览（不发布）"), preview ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-note ab-mt-3" }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-muted" }, "预览 · " + (preview.label || "") + " · 尚未发布"), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-pre-wrap ab-my-2" }, preview.text), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-diary-figs" }, (preview.media || []).map((image) => /* @__PURE__ */ import_react14.default.createElement("figure", { key: image.id, className: "ab-diary-fig" }, /* @__PURE__ */ import_react14.default.createElement("img", { className: "ab-diary-img", src: image.src, alt: image.caption || "日记配图" }), /* @__PURE__ */ import_react14.default.createElement("figcaption", { className: "ab-small ab-muted ab-mt-1" }, image.kind === "browsing" || image.sourceKind === "browsing" ? (image.platform || "") + " · " + (image.title || "") : image.kind === "local" ? "管理员指定图库 · " + (image.caption || "") : "表情包 · " + (image.caption || ""))))), (preview.warnings || []).map((warning, i) => /* @__PURE__ */ import_react14.default.createElement("div", { key: i, className: "ab-small ab-warn-text" }, warning))) : null);
    }
    function DiaryArchive({ st, draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [status, setStatus] = (0, import_react14.useState)(null);
      const [busy, setBusy] = (0, import_react14.useState)(false);
      const unsaved = JSON.stringify(draft.diary.archive) !== JSON.stringify(st.config.diary.archive);
      const load = async (signal) => {
        const r = await get("/diary/archive", { signal });
        if (!signal?.aborted && !r?.aborted) setStatus(r);
      };
      usePolling(load, 15e3, []);
      return /* @__PURE__ */ import_react14.default.createElement(Card, { fold: "diary-archive", title: "按日期归档浏览图", right: f.sw("diary.archive.enabled"), desc: "默认关闭。每五分钟把已有的公开浏览配图保存一份，按浏览日期放入 20261031 这样的文件夹。不截取桌面或聊天。" }, /* @__PURE__ */ import_react14.default.createElement(Row, { label: "归档文件夹", hint: "管理员主动指定的输出目录，留空不保存；每张图附来源说明文件" }, f.text("diary.archive.folder", { placeholder: "请填写完整路径" })), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-muted ab-my-2" }, status ? "已归档 " + (status.count ?? 0) + " 张" + (status.lastAt ? " · 最近收集 " + new Date(status.lastAt).toLocaleString() : "") : "正在读取归档状态…"), status?.error ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-warn-text" }, status.error) : null, /* @__PURE__ */ import_react14.default.createElement(Btn, { kind: "ghost", disabled: busy || unsaved || !draft.diary.archive?.enabled || !draft.diary.archive?.folder, onClick: async () => {
        setBusy(true);
        try {
          const result = await post("/diary/archive/collect", {});
          toast(result.message || "归档完成");
          await load();
        } finally {
          setBusy(false);
        }
      } }, busy ? "正在收集…" : "现在收集浏览图"), /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-muted ab-mt-2" }, "先保存设置。总开关关闭或试运行开启时不保存图片；归档本身不会发布到空间。要用作日记配图，另在上方启用指定图库。"));
    }
    function Diary({ st, draft, setDraft, toast, go }) {
      const f = useField(draft, setDraft);
      const [data, setData] = (0, import_react14.useState)(null);
      const [loadErr, setLoadErr] = (0, import_react14.useState)("");
      const on = modOn(st, "diary");
      const load = () => on ? get("/diary/history").then((r) => {
        if (r && r.ok !== false) {
          setData(r);
          setLoadErr("");
          if (r.warning) toast(r.warning);
        } else {
          setData(null);
          setLoadErr(r?.message || "读不到日记状态");
        }
      }).catch((e) => setLoadErr("连不上插件：" + errMsg(e))) : Promise.resolve();
      (0, import_react14.useEffect)(() => {
        void load();
      }, [on]);
      const confirm = useConfirm();
      const socialOn = modOn(st, "qzone-social");
      const social = socialOn ? /* @__PURE__ */ import_react14.default.createElement(QzoneSocial, { draft, setDraft, toast }) : /* @__PURE__ */ import_react14.default.createElement(ModOff, { name: "空间互动", go });
      const compat = /* @__PURE__ */ import_react14.default.createElement(Card, { title: "QZone Web 兼容模式", right: f.sw("diary.qzoneWebCompat"), desc: "默认关闭，日记和空间互动沿用网关原有的空间接口。只有网关不支持空间接口时才需要开启；开启后通过 OneBot 取登录凭据，直接请求 QQ 空间 Web 接口。" });
      if (!on) return /* @__PURE__ */ import_react14.default.createElement(import_react14.Fragment, null, /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-grid" }, socialOn ? compat : null, /* @__PURE__ */ import_react14.default.createElement(ModOff, { name: "空间日记", go }), social), confirm.node);
      return /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-grid" }, compat, /* @__PURE__ */ import_react14.default.createElement(Card, { title: "空间日记", right: f.sw("diary.enabled"), desc: "她用可公开的经历和当前心情写说说。普通日记只在「仅自己可见」时自动从当天的画作或表情包里配图。" }, /* @__PURE__ */ import_react14.default.createElement(Row, { label: "每天自动发布上限", hint: "设为 0 可暂停自动发布" }, f.num("diary.timesPerDay", { min: 0, max: 6 })), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "日界线", hint: "凌晨算前一天还是新的一天；默认 04:00，填 00:00 按自然日统计" }, f.text("diary.dayStart", { size: "sm", placeholder: "04:00" })), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "自动发布时段", hint: "按心智时区，空闲且有动力时才写" }, f.text("diary.windowStart", { size: "sm" }), /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted" }, "到"), f.text("diary.windowEnd", { size: "sm" })), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "自动发布最短间隔" }, f.num("diary.minGapMinutes", { min: 0 }), /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted" }, "分钟")), /* @__PURE__ */ import_react14.default.createElement(Row, { label: "字数" }, f.num("diary.minChars", { min: 10 }), /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted" }, "到"), f.num("diary.maxChars", { min: 20 }), /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted" }, "字")), /* @__PURE__ */ import_react14.default.createElement(DiaryAudience, { draft, setDraft, toast })), /* @__PURE__ */ import_react14.default.createElement(
        Card,
        {
          section: "diary-write",
          title: "现在写日记",
          right: /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-flex" }, data?.automatic ? /* @__PURE__ */ import_react14.default.createElement("span", { className: "ab-muted ab-small" }, "今天 " + data.automatic.count + "/" + data.automatic.limit + " · " + (data.automatic.reason || "等她空闲时决定")) : null, /* @__PURE__ */ import_react14.default.createElement(Btn, { small: true, kind: "ghost", title: "刷新空间状态", onClick: load }, /* @__PURE__ */ import_react14.default.createElement("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, "aria-hidden": true }, /* @__PURE__ */ import_react14.default.createElement("path", { d: "M20 7v5h-5M4 17v-5h5M6.1 7a7 7 0 0 1 11.6-1L20 9M4 15l2.3 3A7 7 0 0 0 17.9 17" }))), /* @__PURE__ */ import_react14.default.createElement(Btn, { small: true, kind: "primary", onClick: async () => {
            toast("ta在写了…");
            try {
              const r = await post("/diary/run", {});
              const message = r.dryRun ? "写好了（试运行，没真发）" : "发出去了";
              toast(r.ok ? [message, ...r.warnings || []].join("；") : r.message);
            } catch (e) {
              toast(errMsg(e));
            } finally {
              await load();
            }
          } }, "现在写一篇"), /* @__PURE__ */ import_react14.default.createElement(Btn, { small: true, onClick: async () => {
            const r = await post("/diary/run", { visibility: "self" });
            toast(r.message || (r.ok ? "已写入日记" : "日记生成失败"));
            await load();
          } }, "写一篇仅自己可见的日记"))
        }
      ), /* @__PURE__ */ import_react14.default.createElement(DiaryMedia, { st, draft, setDraft, toast }), /* @__PURE__ */ import_react14.default.createElement(DiaryArchive, { st, draft, setDraft, toast }), /* @__PURE__ */ import_react14.default.createElement(Card, { fold: "diary-history", title: "发布历史" }, loadErr ? /* @__PURE__ */ import_react14.default.createElement(ErrorBlock, { title: "读不到日记状态", message: loadErr, hint: "空间日记由 diary 模块提供。", onRetry: load }) : !data ? /* @__PURE__ */ import_react14.default.createElement(Skeleton, { kind: "row", rows: 3, label: "正在读日记状态" }) : !data.items || data.items.length === 0 ? /* @__PURE__ */ import_react14.default.createElement(Empty, { icon: "📔", title: "还没写过日记", text: "到了设定的时段、她又正好有空有动力时会自己写一条；也可以现在让她写一篇试试。" }) : /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-list" }, data.items.map((d, i) => /* @__PURE__ */ import_react14.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "meta" }, new Date(d.at).toLocaleString(), /* @__PURE__ */ import_react14.default.createElement("br", null), d.deletedAt ? "已从空间删除" : d.dryRun ? "试运行" : d.ok ? AUDIENCE_LABEL[d.visibility || ""] || "已发布" : "失败"), /* @__PURE__ */ import_react14.default.createElement("div", { className: "body" }, d.text, (d.warnings || []).map((warning, index) => /* @__PURE__ */ import_react14.default.createElement("div", { key: index, className: "ab-small ab-warn-text" }, warning)), d.error ? /* @__PURE__ */ import_react14.default.createElement("div", { className: "ab-small ab-err-text" }, d.error) : null), d.tid && !d.deletedAt ? /* @__PURE__ */ import_react14.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        if (!await confirm.ask("从 QQ 空间删除这条说说？", { confirmLabel: "删除" })) return;
        try {
          const r = await post("/qzone/delete", { tid: d.tid });
          toast(r.message);
        } catch (e) {
          toast(errMsg(e));
        } finally {
          await load();
        }
      } }, "从空间删除") : null)))), social, confirm.node);
    }

    // client/src/pages/Group.tsx
    var import_react15 = __toESM(require("react"), 1);
    function HumanizeCard({ draft, setDraft }) {
      const f = useField(draft, setDraft);
      const raw = draft.chat?.humanize;
      const h = {
        mode: raw?.mode || "smart",
        modelSource: raw?.modelSource || "auto-flash",
        customModel: {
          provider: raw?.customModel?.provider || "",
          model: raw?.customModel?.model || ""
        },
        effort: raw?.effort || "low",
        timeoutMs: typeof raw?.timeoutMs === "number" ? raw.timeoutMs : 7e3
      };
      const showModelParams = h.mode === "smart" || h.mode === "always";
      const needsCustomModels = showModelParams && h.modelSource === "custom";
      const [modelsState, setModelsState] = (0, import_react15.useState)("idle");
      const [models, setModels] = (0, import_react15.useState)([]);
      const [modelsErr, setModelsErr] = (0, import_react15.useState)("");
      (0, import_react15.useEffect)(() => {
        if (!needsCustomModels) {
          if (modelsState === "error") {
            setModelsState("idle");
            setModelsErr("");
          }
          return;
        }
        if (modelsState !== "idle") return;
        let cancelled = false;
        setModelsState("loading");
        get("/models").then((r) => {
          if (cancelled) return;
          if (r && r.ok !== false) {
            setModels(r.list || []);
            setModelsErr("");
            setModelsState("loaded");
          } else {
            setModels([]);
            setModelsErr(r?.message || "读不到模型列表");
            setModelsState("error");
          }
        }).catch((e) => {
          if (cancelled) return;
          setModels([]);
          setModelsErr("连不上插件：" + errMsg(e));
          setModelsState("error");
        });
        return () => {
          cancelled = true;
        };
      }, [needsCustomModels, modelsState]);
      const patch = (next) => setDraft(setPath(draft, "chat.humanize", { ...h, ...next }));
      const key = (m) => (m.provider || "") + "::" + (m.model || "");
      const customVal = h.customModel.provider && h.customModel.model ? key(h.customModel) : "";
      const baseModelOpts = [
        {
          value: "",
          label: modelsState === "loading" ? "加载模型列表中…" : "未指定（回退自动 Flash）",
          desc: "留空时自动匹配当前渠道的 DeepSeek Flash"
        },
        ...models.map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider }))
      ];
      const modelOpts = customVal && !baseModelOpts.some((o) => o.value === customVal) ? baseModelOpts.concat([{
        value: customVal,
        label: h.customModel.model,
        desc: modelsState === "loading" ? "加载模型列表中…" : modelsState === "error" ? "（模型列表暂不可用）" : "（DSH 里没找到）"
      }]) : baseModelOpts;
      return /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-humanize", title: "发前去人机味自检" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "检测模式", hint: "智能漏斗仅在命中人机味特征或被洗空时触发单次轻改写；自然闲聊 0 延迟、0 额外开销。" }, /* @__PURE__ */ import_react15.default.createElement(
        Select,
        {
          ariaLabel: "检测模式",
          value: h.mode,
          width: 280,
          options: [
            { value: "smart", label: "智能漏斗（推荐，省 token）" },
            { value: "always", label: "每轮必检" },
            { value: "rules-only", label: "仅本地规则（0 token）" },
            { value: "off", label: "关闭" }
          ],
          onChange: (mode) => patch({ mode })
        }
      )), showModelParams ? /* @__PURE__ */ import_react15.default.createElement(import_react15.default.Fragment, null, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "自检模型", hint: "自动模式会优先匹配当前聊天所在渠道的 DeepSeek Flash；仅本地小模型绝不调用远程 API。" }, /* @__PURE__ */ import_react15.default.createElement(
        Select,
        {
          ariaLabel: "自检模型",
          value: h.modelSource,
          width: 280,
          options: [
            { value: "auto-flash", label: "自动优先 DeepSeek Flash（默认）" },
            { value: "custom", label: "指定模型" },
            { value: "local", label: "仅本地小模型" }
          ],
          onChange: (modelSource) => patch({ modelSource })
        }
      )), h.modelSource === "custom" ? /* @__PURE__ */ import_react15.default.createElement(Row, { label: "指定模型", hint: "从 DSH 已配置模型中选择；留空或找不到时自动回退自动 Flash。", error: modelsErr || void 0 }, /* @__PURE__ */ import_react15.default.createElement(
        Select,
        {
          ariaLabel: "指定自检模型",
          value: customVal,
          width: 280,
          options: modelOpts,
          onChange: (v) => {
            const [p = "", ...m] = v.split("::");
            patch({ customModel: v ? { provider: p, model: m.join("::") } : { provider: "", model: "" } });
          }
        }
      )) : null, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "思考等级", hint: "模型不支持思考等级时会自动安全省略，不会报错。" }, /* @__PURE__ */ import_react15.default.createElement(
        Seg,
        {
          value: h.effort,
          onChange: (effort) => patch({ effort }),
          options: [
            { value: "none", label: "不思考" },
            { value: "low", label: "低（推荐）" },
            { value: "medium", label: "中" }
          ]
        }
      )), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "单次超时（毫秒）", hint: "范围 2000–15000，默认 7000；超时自动放行原文。" }, f.num("chat.humanize.timeoutMs", { min: 2e3, max: 15e3, step: 500, defaultValue: 7e3, ariaLabel: "单次超时（毫秒）" }))) : null, /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-note ab-mt-2" }, "命中 DeepSeek 装深沉/网文腔/客服腔时自动补写自然口语发出，绝不吞消息；超时原样放行。上方「自定义套话屏蔽词」也会联动触发改写。"));
    }
    function MemberFilter({ draft, setDraft }) {
      const value = draft.memberFilter || { enabled: true, rules: [] };
      const rules = Array.isArray(value.rules) ? value.rules : [];
      const [input, setInput] = (0, import_react15.useState)("");
      const [selected, setSelected] = (0, import_react15.useState)("");
      const current2 = rules.find((r) => r.userId === selected) || rules[0] || null;
      const qq = input.trim();
      const saveRules = (next) => setDraft(setPath(draft, "memberFilter", { ...value, rules: next }));
      const change = (patch) => {
        if (!current2) return;
        saveRules(rules.map((r) => r.userId === current2.userId ? { ...r, ...patch } : r));
      };
      const valid = /^[1-9]\d{4,11}$/.test(qq) && qq !== String(draft.ownerQQ);
      return /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-member-filter", title: "成员触发限制", right: /* @__PURE__ */ import_react15.default.createElement(Switch, { title: "启用成员限制", on: value.enabled !== false, onChange: (enabled) => setDraft(setPath(draft, "memberFilter", { ...value, enabled })) }), desc: "限制哪些群成员能触发回复（包括 @、引用、戳一戳和模块指令）。私聊和管理员不受影响。" }, !value.enabled ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "ab-note warn" }, "名单已暂停，下面的规则暂不生效。") : null, /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-flex ab-mb-3" }, /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input", "aria-label": "添加受限的 QQ 号", inputMode: "numeric", placeholder: "输入一个 QQ 号", value: input, onChange: (e) => setInput(e.target.value) }), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, disabled: !valid || rules.length >= 100 && !rules.some((r) => r.userId === qq), onClick: () => {
        if (!rules.some((r) => r.userId === qq)) saveRules([...rules, { userId: qq, scope: "groups", groups: [], mode: "observe" }]);
        setSelected(qq);
        setInput("");
      } }, rules.some((r) => r.userId === qq) ? "查看" : "添加")), qq && !valid ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "ab-note warn" }, qq === String(draft.ownerQQ) ? "管理员不会被屏蔽，无需添加。" : "请填一个 5～12 位数字 QQ 号。") : null, rules.length ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-psec-add" }, rules.map((r) => /* @__PURE__ */ import_react15.default.createElement("button", { key: r.userId, type: "button", className: cx("ab-chip", current2 && current2.userId === r.userId && "on"), onClick: () => setSelected(r.userId) }, r.userId, /* @__PURE__ */ import_react15.default.createElement("span", { className: "n" }, r.scope === "all" ? "所有群" : r.groups.length ? r.groups.length + " 个群" : "待选群")))) : null, !current2 ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "ab-muted" }, "名单为空，没有按 QQ 号限制任何人。") : /* @__PURE__ */ import_react15.default.createElement("div", { key: current2.userId, className: "ab-mt-4" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react15.default.createElement("b", null, "QQ " + current2.userId), /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => saveRules(rules.filter((r) => r.userId !== current2.userId)) }, "移出名单")), current2.userId === String(draft.ownerQQ) ? /* @__PURE__ */ import_react15.default.createElement("p", { className: "ab-note" }, "这是当前管理员，规则不会拦截此人。") : null, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "限制方式", hint: current2.mode === "observe" ? "不能主动触发；别人提问时，仍可看到他的文字和图片。" : "不触发，也不把新消息加入聊天背景。" }, /* @__PURE__ */ import_react15.default.createElement(Select, { ariaLabel: "QQ " + current2.userId + " 限制方式", value: current2.mode || "ignore", options: [{ value: "observe", label: "仅禁止触发" }, { value: "ignore", label: "完全忽略" }], onChange: (mode) => change({ mode }) })), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "生效群聊" }, /* @__PURE__ */ import_react15.default.createElement(Select, { ariaLabel: "QQ " + current2.userId + " 限制范围", value: current2.scope, options: [{ value: "groups", label: "仅指定群" }, { value: "all", label: "所有群（含以后加入的群）" }], onChange: (scope) => change({ scope }) })), current2.scope === "groups" ? /* @__PURE__ */ import_react15.default.createElement(Row, { label: "指定群号", hint: "一行一个，也可用逗号分隔。留空不生效，不会自动变成所有群。" }, /* @__PURE__ */ import_react15.default.createElement(ListArea, { value: current2.groups, numbers: true, placeholder: "填写要生效的群号", onChange: (groups) => change({ groups }) })) : null));
    }
    function TitleFilter({ draft, setDraft }) {
      const tf = draft.titleFilter || { enabled: true, groups: [], title: "大肥鱼" };
      const [info, setInfo] = (0, import_react15.useState)(null);
      const [busy, setBusy] = (0, import_react15.useState)(false);
      const set = (p) => setDraft(setPath(draft, "titleFilter", { ...tf, ...p }));
      const pull = async () => {
        setBusy(true);
        const r = await get("/groups/titles");
        setBusy(false);
        if (r.ok) setInfo(r);
        else setInfo({ groups: [], titles: [], message: r.message || "没拉到" });
      };
      (0, import_react15.useEffect)(() => {
        void pull();
      }, []);
      const groups = (draft.allow.groups || []).map(String);
      const nameOf = (gid) => {
        const g = (info && info.groups || []).find((x) => x.groupId === gid);
        return g && g.name && g.name !== gid ? g.name : "";
      };
      const on = (gid) => tf.groups.includes(gid);
      const hit = info && info.titles ? info.titles.find((t) => t.title === tf.title.trim()) : null;
      return /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-title-filter", title: "按头衔不理（防机器人互聊）", right: /* @__PURE__ */ import_react15.default.createElement(Switch, { on: tf.enabled, onChange: (v) => set({ enabled: v }) }), desc: "同一个群里有别的机器人时，给它们挂上同一个专属头衔（比如「大肥鱼」），ta在勾选的群里就不理它们：说话、@ ta、戳ta都不回，免得机器人之间互相接话停不下来。只认专属头衔，昵称和群名片不算；私聊不受影响。" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "要不理的头衔", hint: "一字不差才算。下面列出白名单群里现有的头衔，点一个就填进来。" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-w-full" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input", value: tf.title, maxLength: 30, placeholder: "大肥鱼", onChange: (e) => set({ title: e.target.value }) }), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, onClick: pull, disabled: busy }, busy ? "拉取中…" : "从群里拉取头衔")), info && info.titles ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-psec-add ab-mt-3" }, info.titles.length ? info.titles.slice(0, 30).map((t) => /* @__PURE__ */ import_react15.default.createElement("button", { key: t.title, type: "button", className: cx("ab-chip", t.title === tf.title.trim() && "on"), title: t.members.map((m) => m.name).join("、"), onClick: () => set({ title: t.title }) }, t.title, /* @__PURE__ */ import_react15.default.createElement("span", { className: "n" }, t.count + " 人"))) : /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted ab-small" }, groups.length ? "这些群里还没有人挂专属头衔。" : "群白名单是空的，先在「权限」页加群。")) : null, hit ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-tf-who" }, "挂着「" + hit.title + "」的：" + hit.members.map((m) => m.name + "（" + m.id + "）").join("、") + (hit.count > hit.members.length ? " 等 " + hit.count + " 人" : "")) : null, info && info.message ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, info.message) : null)), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "在哪些群生效", hint: "没勾的群照常回。只列白名单里的群。" }, groups.length ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-flex" }, groups.map((gid) => /* @__PURE__ */ import_react15.default.createElement("button", { key: gid, type: "button", className: cx("ab-chip", on(gid) && "on"), onClick: () => set({ groups: on(gid) ? tf.groups.filter((x) => x !== gid) : [...tf.groups, gid] }) }, (on(gid) ? "✓ " : "") + (nameOf(gid) || "群"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "n" }, gid)))) : /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted ab-small" }, "群白名单是空的。")), /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "查不到某人的头衔时（网关抽风），那条先不回，过几秒再查；成员改了头衔一分钟内生效。"));
    }
    function Group({ draft, setDraft, go }) {
      const f = useField(draft, setDraft);
      const overrides = draft.group.overrides || {};
      const [newGid, setNewGid] = (0, import_react15.useState)("");
      const [secChat, setSecChat] = (0, import_react15.useState)("");
      const [secLog, setSecLog] = (0, import_react15.useState)(null);
      const [secGroupId, setSecGroupId] = (0, import_react15.useState)("");
      const [secGroupProvider, setSecGroupProvider] = (0, import_react15.useState)("");
      const [secGroupModel, setSecGroupModel] = (0, import_react15.useState)("");
      const [secStats, setSecStats] = (0, import_react15.useState)({});
      const loadSecretary = async () => {
        if (!secChat.trim()) {
          setSecLog([]);
          setSecStats({});
          return;
        }
        const r = await get("/chat/secretary?chatId=" + encodeURIComponent(secChat.trim()));
        setSecLog(r.list || []);
        setSecStats(r.stats || {});
      };
      return /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react15.default.createElement(
        Card,
        {
          section: "qq-wake",
          title: "群聊回应与唤醒词",
          desc: "被 @、有人引用回复ta的消息、或者提到下面这些名字时，ta一定会回。",
          right: go ? /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => go("access", { section: "qq-host-tools" }) }, "本机工具与发文件 →") : null
        },
        /* @__PURE__ */ import_react15.default.createElement(Row, { label: "@ 了别人不算叫ta", hint: "有人 @ 别人时顺口提到ta的名字，不算在叫ta；ta还是可以按平时的频率插话。默认关" }, f.sw("group.ignoreAtOthers")),
        /* @__PURE__ */ import_react15.default.createElement(Row, { label: "别的叫法", hint: "她的名字和小名自动算（她改名后跟着变）；这里加别的叫法，一行一个" }, f.list("group.wakeWords", { placeholder: "一行一个" })),
        /* @__PURE__ */ import_react15.default.createElement(Row, { label: "每小时必回上限", hint: "一个群里一小时内因被 @、引用、叫名字而必回的次数最多这么多，超过就不回（管理员说话不受限，也不计入）；小时一过自动恢复。0 = 不限" }, f.range("group.mustMaxPerHour", 0, 100, 5, (v) => v === 0 ? "不限" : v + " 次"))
      ), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-secretary", title: "群聊秘书闸", right: f.sw("chat.secretary.enabled"), desc: "可选：先用便宜的模型判断这段群聊值不值得叫主模型。默认关；@、引用、叫名字的必回不经过这里。" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "秘书模型", hint: "填 provider/model；留空用当前聊天模型。建议用便宜的小模型" }, f.text("chat.secretary.provider", { placeholder: "provider，如 openai" }), f.text("chat.secretary.model", { placeholder: "model，如 gpt-4o-mini" })), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "最多看几条", hint: "最近这么多条群消息 + 本轮合并内容" }, f.num("chat.secretary.maxRecent", { min: 1, max: 100, step: 1 }))), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-secretary-groups", title: "按群秘书覆盖", desc: "只对某个群改秘书模型；没写的群继承上面的全局设置。" }, Object.keys(draft.chat?.secretary?.groups || {}).length === 0 ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-small" }, "还没有单独设置。") : Object.entries(draft.chat.secretary.groups || {}).map(([gid, v]) => /* @__PURE__ */ import_react15.default.createElement(Row, { key: gid, label: "群 " + gid }, /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted" }, `${v.enabled === false ? "关" : "开"} · ${v.provider || "默认"}/${v.model || "默认"}`), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        const groups = { ...draft.chat.secretary.groups, [gid]: { ...v, enabled: v.enabled === false } };
        setDraft(setPath(draft, "chat.secretary.groups", groups));
      } }, v.enabled === false ? "开启" : "关闭"), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        const next = { ...draft.chat.secretary.groups };
        delete next[gid];
        setDraft(setPath(draft, "chat.secretary.groups", next));
      } }, "移除"))), /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-flex ab-gap-1 ab-mt-2" }, /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input sm", placeholder: "群号", value: secGroupId, onChange: (e) => setSecGroupId(e.target.value.replace(/\D/g, "")) }), /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input sm", placeholder: "provider", value: secGroupProvider, onChange: (e) => setSecGroupProvider(e.target.value) }), /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input sm", placeholder: "model", value: secGroupModel, onChange: (e) => setSecGroupModel(e.target.value) }), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, disabled: !secGroupId, onClick: () => {
        const id = secGroupId.startsWith("qq:") ? secGroupId : "qq:group:" + secGroupId;
        const groups = { ...draft.chat?.secretary?.groups, [id]: { enabled: true, provider: secGroupProvider, model: secGroupModel } };
        setDraft(setPath(draft, "chat.secretary.groups", groups));
        setSecGroupId("");
        setSecGroupProvider("");
        setSecGroupModel("");
      } }, "添加"))), /* @__PURE__ */ import_react15.default.createElement(
        Card,
        {
          fold: "qq-secretary-log",
          title: "最近秘书判断",
          desc: "按会话查看最近 20 次秘书闸结果，排查“为什么没回”。",
          right: /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-flex ab-gap-1" }, /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, kind: "ghost", onClick: loadSecretary }, "刷新"), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
            const r = await get("/chat/secretary/export");
            const blob = new Blob([JSON.stringify(r.stats || {}, null, 2)], { type: "application/json" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = "secretary-stats.json";
            a.click();
            URL.revokeObjectURL(a.href);
          } }, "导出"))
        },
        /* @__PURE__ */ import_react15.default.createElement(Row, { label: "会话 ID", hint: "如 qq:group:123456 或 telegram:group:-100…" }, /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input wide", value: secChat, placeholder: "渠道:group:群号", onChange: (e) => setSecChat(e.target.value) })),
        secLog === null ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-small" }, "填会话 ID 后点刷新") : secLog.length === 0 ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-small" }, "还没有记录") : /* @__PURE__ */ import_react15.default.createElement("div", null, /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-small ab-mb-2" }, `累计：放行 ${secStats.allowed || 0}，不接 ${secStats.blocked || 0}；本页最近 ${secLog.length} 次`), /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-scroll-table" }, /* @__PURE__ */ import_react15.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react15.default.createElement("tbody", null, secLog.toReversed().map((x, i) => /* @__PURE__ */ import_react15.default.createElement("tr", { key: i }, /* @__PURE__ */ import_react15.default.createElement("td", null, new Date(x.at).toLocaleString()), /* @__PURE__ */ import_react15.default.createElement("td", null, x.allowed ? "放行" : "不接"), /* @__PURE__ */ import_react15.default.createElement("td", { className: "ab-muted" }, x.reason)))))), secStats.days && Object.keys(secStats.days).length ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-small" }, "按天"), /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-scroll-table" }, /* @__PURE__ */ import_react15.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react15.default.createElement("tbody", null, Object.entries(secStats.days).slice(0, 7).map(([day, n]) => /* @__PURE__ */ import_react15.default.createElement("tr", { key: day }, /* @__PURE__ */ import_react15.default.createElement("td", null, day), /* @__PURE__ */ import_react15.default.createElement("td", null, `放行 ${n.allowed || 0}`), /* @__PURE__ */ import_react15.default.createElement("td", null, `不接 ${n.blocked || 0}`))))))) : null)
      ), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-merge", title: "连发合并", right: f.sw("merge.enabled"), desc: "人常常一口气发好几句。打开后ta会等对方说完再一起回，而不是一句一回。" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "对方停顿多久算说完" }, f.range("merge.waitSec", 0.5, 10, 0.5, (v) => v + " 秒")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "最多等多久", hint: "对方一直在发也最多等这么久" }, f.range("merge.maxSec", 2, 30, 1, (v) => v + " 秒")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "群里停顿多久算一段", hint: "群里大家你一句我一句，多等一会儿把一段话攒齐再回；ta回上一段的时候，新消息也会先攒着" }, f.range("merge.groupWaitSec", 1, 20, 1, (v) => v + " 秒")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "群里最多等多久" }, f.range("merge.groupMaxSec", 3, 60, 1, (v) => v + " 秒"))), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-history", title: "跨群阅读与会话上下文" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "能不能看别的群", hint: "只读白名单里的群，一次最多 50 条，管理员随时能看。开到「群里也行」后，ta在 A 群的回答全群都看得到，里面可能有不在 B 群的人；读到的内容也会留在这个会话里。" }, f.choices("group.crossRead", [{ value: "off", label: "关", desc: "只看当前聊天" }, { value: "private", label: "私聊可以", desc: "管理员，以及私聊里问的人本身在那个群（默认）" }, { value: "group", label: "群里也行", desc: "再加上群里问的人都在那个群" }])), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "新会话先补看聊天记录", hint: "会话第一次开口时先读最近几条，接得上话。默认开" }, f.sw("chat.seedHistory")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "提取群聊长期记忆", hint: "默认关闭：只保留短期会话上下文，不把群友发言自动提炼成长期记忆；也可在下方「按群单独设置」对指定群单独开启" }, f.sw("group.memoryExtract")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "给扩展提供近期私聊线索", hint: "默认关闭。开启后，已安装扩展的提示词钩子可收到当前管理员私聊的近期原话，用于授权的历史资料检索。" }, f.sw("chat.shareRecentWithModules"))), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-reply-output", title: "回复正文与超时" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "每段都发", hint: "一轮里她分几段说，就发几条。私聊多半是闲聊，连着说的几句常常各说各的，关着只发最后一段，看起来就像只回了一个话题；干活时前面多是「我先去查」这类过程话，开着会啰嗦。默认关" }, f.sw("chat.everyStep")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "回复防漏", hint: "过滤明显混进回复的思考和草稿，保留围栏中的代码" }, f.sw("chat.thinkingGuard")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "严格正文标记", hint: "只发送完整标记内的正文。缺失时尝试重写一次" }, f.sw("chat.replyMarker")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "话写在思考里也捞出来", hint: "她偶尔把要说的话全写在思考里，正文是空的，这一轮就什么都发不出去。打开后从思考里找她自己定稿的那段，找不到就不发。默认关" }, f.sw("chat.rescueFromThinking")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "不要说的台词", hint: "一行一条。她整条回复都是这些台词时会改成「嗯」或「啊？」；正常句子里出现不会乱删。" }, f.list("chat.clicheFilters", { placeholder: "一行一条，例如：这句话稳" })), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "对方撤回消息时", hint: "撤回原文仅在短期内存中保留（不落盘、严格按会话隔离）；识趣回应会对轻松口误偶发轻调侃，错别字或敏感内容则体面装作没看见" }, f.select("chat.recallReaction", [
        { value: "tactful", label: "识趣回应（轻松内容偶发调侃，错字/敏感装没看见）" },
        { value: "ignore", label: "完全忽略（一律装作没看见）" }
      ], { width: 380, defaultValue: "tactful", ariaLabel: "对方撤回消息时" })), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "一轮最多等多久（分钟）", hint: "模型或工具卡住时，超过这么多分钟就强制放开，后面的消息正常开新一轮；不然会一直哑着。填 0 不兜底。默认 30" }, f.num("chat.turnTimeoutMinutes", { min: 0, max: 180 }))), /* @__PURE__ */ import_react15.default.createElement(HumanizeCard, { draft, setDraft }), /* @__PURE__ */ import_react15.default.createElement(MemberFilter, { draft, setDraft }), /* @__PURE__ */ import_react15.default.createElement(TitleFilter, { draft, setDraft }), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-brakes", title: "安全刹车", desc: "只防失控（比如和别的机器人聊停不下来）：ta在一个群里短时间说太多就歇一会儿；别人 @ ta、引用 ta、喊 ta 名字或追问 ta 不算主动接话，不会被刹车拦。平时碰不到。" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "连着接话几次", hint: "她会自己判断该不该停，这里只是兜底：没人叫她时最多连着接几次。0 = 不接话" }, f.range("group.engagedMax", 0, 10, 1, (v) => v + " 次")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "最多说几次" }, f.range("group.burstMax", 1, 20, 1, (v) => v + " 次"), /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted" }, "/"), f.range("group.burstWindowSec", 30, 600, 30, (v) => Math.round(v / 6) / 10 + " 分钟"))), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-interject", title: "群聊插话与限制", desc: "没人叫她的时候插不插话由她自己：看她的性格（爱社交那一项）、此刻的心情和精力、群里在聊的和她记得的事、她的爱好有多相关、在场的人和她多亲近；看完群里在聊什么，她也可以决定不说话。睡没睡由她的身体管，不用设静默时段。整体多爱接话、每小时最多几次在「设置 → 社会认知与关系」里调。" }, /* @__PURE__ */ import_react15.default.createElement(Row, { label: "冷却", hint: "两次主动插话至少隔多久" }, f.range("group.cooldownSec", 0, 600, 10, (v) => v + " 秒")), /* @__PURE__ */ import_react15.default.createElement(Row, { label: "群冷清时不插话", hint: "最近几分钟内消息少于这个数就不插" }, f.num("group.minRecentMessages", { min: 0 }), /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted" }, "条 / "), f.num("group.activeWindowSec", { min: 30 }), /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted" }, "秒")), /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-note ab-mt-2" }, "ta被叫到或插上话以后算「加入了话题」：话题还和ta相关、ta 3 分钟内说过话，就会接着聊下去（每次看完群里新说的一段再回），不受冷却限制；话题跑偏或者ta选择不说话就退出。")), /* @__PURE__ */ import_react15.default.createElement(Card, { fold: "qq-group-overrides", title: "按群单独设置", desc: "填 0：这个群里她不主动插话（被叫到还是会回）；填 100：这个群每条消息都给她看一眼（说不说还是她自己定，花钱多）。其他数值不起作用——插不插由她自己定。" }, Object.keys(overrides).length === 0 ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-muted ab-mb-2" }, "还没有单独设置的群。") : Object.entries(overrides).map(([gid, o]) => /* @__PURE__ */ import_react15.default.createElement(Row, { key: gid, label: "群 " + gid }, /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input sm", type: "number", min: 0, max: 100, value: pct(o.interjectChance ?? draft.group.interjectChance), onChange: (e) => setDraft(setPath(draft, "group.overrides", { ...overrides, [gid]: { ...o, interjectChance: Number(e.target.value) / 100 } })) }), /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted" }, "% 插话"), /* @__PURE__ */ import_react15.default.createElement(
        Switch,
        {
          title: "提取群记忆",
          on: typeof o.memoryExtract === "boolean" ? o.memoryExtract : Boolean(draft.group.memoryExtract),
          onChange: (v) => setDraft(setPath(draft, "group.overrides", { ...overrides, [gid]: { ...o, memoryExtract: v } }))
        }
      ), /* @__PURE__ */ import_react15.default.createElement("span", { className: "ab-muted ab-small" }, "提取记忆"), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        const n = { ...overrides };
        delete n[gid];
        setDraft(setPath(draft, "group.overrides", n));
      } }, "移除"))), /* @__PURE__ */ import_react15.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react15.default.createElement("input", { className: "ab-input", placeholder: "群号", value: newGid, onChange: (e) => setNewGid(e.target.value.replace(/\D/g, "")) }), /* @__PURE__ */ import_react15.default.createElement(Btn, { small: true, disabled: !newGid, onClick: () => {
        setDraft(setPath(draft, "group.overrides", { ...overrides, [newGid]: { interjectChance: draft.group.interjectChance } }));
        setNewGid("");
      } }, "添加"))));
    }

    // client/src/pages/HubPages.tsx
    var import_react30 = __toESM(require("react"), 1);

    // client/src/pages/ImageGen.tsx
    var import_react16 = __toESM(require("react"), 1);

    // client/src/lib/localImage.ts
    var FALLBACK_LOCAL_PRESETS = [
      {
        id: "z-image-turbo-4bit",
        label: "Z-Image-Turbo · 4 位（推荐）",
        memoryHint: "16GB 优选 · 中文与自然语言友好",
        sizeGiB: 5.5,
        defaultSteps: 8,
        supportsEdit: false,
        baseModel: "z-image-turbo",
        hfRepo: "filipstrand/Z-Image-Turbo-mflux-4bit",
        revision: "b3a8f31115a11f2f9e2fa0bfbc8d78dcc3e6568b",
        modelscopeRepo: "OsaurusAI/Z-Image-Turbo-mflux-4bit",
        licenseUrl: "https://huggingface.co/filipstrand/Z-Image-Turbo-mflux-4bit",
        installed: false
      },
      {
        id: "flux2-klein-4bit",
        label: "FLUX.2-klein · 4 位（轻快）",
        memoryHint: "16GB 轻快备选 · 4 步极速出图",
        sizeGiB: 4.3,
        defaultSteps: 4,
        supportsEdit: false,
        baseModel: "flux2-klein",
        hfRepo: "mflux-community/flux2-klein-4b-mflux-q4",
        revision: "794cd159538149ad9830848508c31f0ea7088e58",
        modelscopeRepo: "mlx-community/flux2-klein-4b-4bit",
        licenseUrl: "https://huggingface.co/mflux-community/flux2-klein-4b-mflux-q4",
        installed: false
      },
      {
        id: "qwen-image-2.1-4bit",
        label: "Qwen Image 2.1 · 4 位（支持改画）",
        memoryHint: "24GB+ 推荐 · 支持参考图编辑",
        sizeGiB: 9.9,
        defaultSteps: 20,
        supportsEdit: true,
        baseModel: "qwen-image-2.1",
        hfRepo: "OsaurusAI/Qwen-Image-2.1-mflux-4bit",
        revision: "235fd28de40d745382e9d7a33f008c7735ec21c2",
        modelscopeRepo: "OsaurusAI/Qwen-Image-2.1-mflux-4bit",
        licenseUrl: "https://huggingface.co/OsaurusAI/Qwen-Image-2.1-mflux-4bit/blob/235fd28de40d745382e9d7a33f008c7735ec21c2/LICENSE",
        installed: false
      }
    ];
    var FALLBACK_BASE_MODELS = [
      { id: "z-image-turbo", label: "Z-Image-Turbo", defaultSteps: 8, supportsEdit: false },
      { id: "z-image", label: "Z-Image Base", defaultSteps: 25, supportsEdit: false },
      { id: "flux2-klein", label: "FLUX.2-klein", defaultSteps: 4, supportsEdit: false },
      { id: "flux1-schnell", label: "FLUX.1-schnell", defaultSteps: 4, supportsEdit: false },
      { id: "flux1-dev", label: "FLUX.1-dev", defaultSteps: 20, supportsEdit: false },
      { id: "qwen-image", label: "Qwen-Image", defaultSteps: 20, supportsEdit: false },
      { id: "qwen-image-2.1", label: "Qwen-Image 2.1（支持改画）", defaultSteps: 20, supportsEdit: true }
    ];
    var DOWNLOAD_SOURCE_OPTIONS = [
      { value: "auto", label: "自动（国内优先镜像）", desc: "自动测速，国内网络优先走 hf-mirror 镜像" },
      { value: "hf-mirror", label: "hf-mirror 国内镜像", desc: "Hugging Face 国内高速镜像，直连慢或 SSL 异常时推荐" },
      { value: "modelscope", label: "魔搭社区 ModelScope", desc: "阿里魔搭国内直下，稳定不易断连" },
      { value: "huggingface", label: "Hugging Face 直连", desc: "官方源直连（需稳定国际网络或系统代理）" }
    ];
    var CUSTOM_SOURCE_OPTIONS = [
      { value: "modelscope", label: "魔搭社区（ModelScope）", desc: "按仓库 ID 从魔搭下载并缓存到本地" },
      { value: "huggingface", label: "Hugging Face", desc: "按仓库 ID 从 HF 或镜像源下载" },
      { value: "local", label: "本机目录", desc: "直接读取磁盘上已有的 MLX / MFLUX 权重目录" }
    ];
    function customModelPlaceholder(source) {
      if (source === "modelscope") return "例如：OsaurusAI/Z-Image-Turbo-mflux-4bit";
      if (source === "local") return "例如：/Users/yourname/models/my-mflux-model";
      return "例如：filipstrand/Z-Image-Turbo-mflux-4bit";
    }
    function formatPresetLabel(preset) {
      const size = `${preset.sizeGiB.toFixed(1)} GiB`;
      const steps = `${preset.defaultSteps} 步`;
      if (preset.id === "z-image-turbo-4bit") return `Z-Image-Turbo · 4 位（16GB 推荐 · ${size} · ${steps}）`;
      if (preset.id === "flux2-klein-4bit") return `FLUX.2-klein · 4 位（16GB 轻快 · ${size} · ${steps}）`;
      if (preset.id === "qwen-image-2.1-4bit") return `Qwen Image 2.1 · 4 位（支持改画 · 建议 24GB+ · ${size} · ${steps}）`;
      return `${preset.label}（${size} · ${steps}）`;
    }
    function buildPresetOptions(presets) {
      const list = presets.length ? presets : FALLBACK_LOCAL_PRESETS;
      const out = list.map((p) => ({
        value: p.id,
        label: formatPresetLabel(p),
        desc: `${p.memoryHint}${p.installed ? " · 已下载" : ""}`
      }));
      out.push({
        value: "custom",
        label: "自定义模型（魔搭 / Hugging Face / 本地目录）",
        desc: "自由填写仓库 ID 或本机 MFLUX 权重目录，适配动漫画风等社区微调模型"
      });
      return out;
    }
    function parseLoraPathsInput(raw) {
      const out = [];
      const seen = /* @__PURE__ */ new Set();
      for (const part of raw.split(/[\r\n,，]+/)) {
        const clean = part.trim();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
        if (out.length >= 8) break;
      }
      return out;
    }
    var REPO_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
    var PATH_TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/;
    function hasControlChars(s) {
      for (let i = 0; i < s.length; i++) {
        const code = s.charCodeAt(i);
        if (code <= 31 || code === 127) return true;
      }
      return false;
    }
    function isValidLocalPath(raw) {
      const s = String(raw || "").trim();
      if (!s || s.length > 1024) return false;
      if (hasControlChars(s) || PATH_TRAVERSAL_RE.test(s) || s.startsWith("-")) return false;
      return s.startsWith("/");
    }
    function isValidLoraPath(raw) {
      const s = String(raw || "").trim();
      return isValidLocalPath(s) && /\.safetensors$/i.test(s);
    }
    function validateLoraPaths(paths) {
      const valid = [];
      const invalid = [];
      for (const raw of paths) {
        const clean = String(raw || "").trim();
        if (!clean) continue;
        if (isValidLoraPath(clean)) valid.push(clean);
        else invalid.push(clean);
      }
      return { valid, invalid };
    }
    function parseLoraScaleInput(raw) {
      const s = String(raw ?? "").trim();
      if (!s) return null;
      const n = Number(s);
      if (!Number.isFinite(n)) return null;
      return Math.max(0, Math.min(2, n));
    }
    function validateCustomModel(source, raw) {
      const s = String(raw || "").trim();
      if (!s) return "请先填写自定义模型的仓库 ID 或本机权重目录。";
      if (source === "local") {
        return isValidLocalPath(s) ? "" : "本机权重目录需为绝对路径（以 / 开头），且不能包含 ..、控制字符或以 - 开头。";
      }
      if (s.length > 200 || !REPO_ID_RE.test(s)) {
        return "仓库 ID 需为 owner/repo 格式（以字母或数字开头，不能以 - 开头或包含非法字符）。";
      }
      const [owner, repo] = s.split("/");
      if (!owner || !repo || owner === "." || owner === ".." || repo === "." || repo === "..") {
        return "仓库 ID 需为有效的 owner/repo 格式。";
      }
      return "";
    }
    var VALID_PRESET_IDS = ["z-image-turbo-4bit", "flux2-klein-4bit", "qwen-image-2.1-4bit", "custom"];
    var VALID_DOWNLOAD_SOURCES = ["auto", "hf-mirror", "modelscope", "huggingface"];
    var VALID_CUSTOM_SOURCES = ["huggingface", "modelscope", "local"];
    var VALID_BASE_MODELS = [
      "z-image-turbo",
      "z-image",
      "flux2-klein",
      "flux1-schnell",
      "flux1-dev",
      "qwen-image",
      "qwen-image-2.1"
    ];
    function toPresetId(raw) {
      const s = String(raw || "").trim();
      return VALID_PRESET_IDS.find((id) => id === s) ?? "z-image-turbo-4bit";
    }
    function toDownloadSource(raw) {
      const s = String(raw || "").trim();
      return VALID_DOWNLOAD_SOURCES.find((id) => id === s) ?? "auto";
    }
    function toCustomSource(raw) {
      const s = String(raw || "").trim();
      return VALID_CUSTOM_SOURCES.find((id) => id === s) ?? "huggingface";
    }
    function toBaseModelId(raw) {
      const s = String(raw || "").trim();
      return VALID_BASE_MODELS.find((id) => id === s) ?? "z-image-turbo";
    }
    function normLocalFields(ig) {
      const loras = Array.isArray(ig?.loraPaths) ? ig.loraPaths.map((x) => String(x || "").trim()).filter(Boolean) : [];
      const rawSteps = Number(ig?.localSteps);
      const rawScale = Number(ig?.loraScale);
      return {
        provider: String(ig?.provider || "openai"),
        localModelPreset: toPresetId(ig?.localModelPreset),
        downloadSource: toDownloadSource(ig?.downloadSource),
        customSource: toCustomSource(ig?.customSource),
        customModel: String(ig?.customModel || "").trim(),
        customBaseModel: toBaseModelId(ig?.customBaseModel),
        loraPaths: loras,
        loraScale: Number.isFinite(rawScale) ? rawScale : 1,
        localSteps: Number.isFinite(rawSteps) && rawSteps > 0 ? Math.round(rawSteps) : 0
      };
    }
    function buildLocalSavePayload(draftIg, view) {
      const payload = { ...draftIg };
      if (view.showLegacyNotice) {
        delete payload.localModelPreset;
      } else {
        payload.localModelPreset = view.effectivePreset;
      }
      return payload;
    }
    function resolveSelectedLocalView(draftIg, savedIg, status, opts = {}) {
      const presets = status?.presets?.length ? status.presets : FALLBACK_LOCAL_PRESETS;
      const baseModels = status?.baseModels?.length ? status.baseModels : FALLBACK_BASE_MODELS;
      const draftNorm = normLocalFields(draftIg);
      const savedNorm = savedIg ? normLocalFields(savedIg) : null;
      const presetDiffFromSaved = Boolean(savedNorm && draftNorm.localModelPreset !== savedNorm.localModelPreset);
      const explicitPresetChange = Boolean(opts.presetTouched) || presetDiffFromSaved;
      const showLegacyNotice = Boolean(status?.legacyFallback && !explicitPresetChange && status.activePreset);
      const effectivePreset = showLegacyNotice && status?.activePreset ? toPresetId(status.activePreset) : draftNorm.localModelPreset;
      const selectedPreset = effectivePreset === "custom" ? null : presets.find((p) => p.id === effectivePreset) || presets[0] || FALLBACK_LOCAL_PRESETS[0];
      const baseId = selectedPreset ? toBaseModelId(selectedPreset.baseModel) : draftNorm.customBaseModel;
      const selectedBaseModel = baseModels.find((m) => m.id === baseId) || FALLBACK_BASE_MODELS[0];
      const matchesServerModel = Boolean(status) && effectivePreset === status?.activePreset && (effectivePreset !== "custom" || (!savedNorm || draftNorm.customSource === savedNorm.customSource && draftNorm.customModel === savedNorm.customModel && draftNorm.customBaseModel === savedNorm.customBaseModel));
      const supportsEdit = selectedPreset ? selectedPreset.supportsEdit : selectedBaseModel.supportsEdit;
      const recommendedSteps = matchesServerModel && status?.recommendedSteps ? status.recommendedSteps : selectedPreset ? selectedPreset.defaultSteps : selectedBaseModel.defaultSteps;
      const memoryHint = selectedPreset ? selectedPreset.memoryHint : `${selectedBaseModel.label} 架构 · 建议至少 16 GB 统一内存`;
      const licenseUrl = selectedPreset?.licenseUrl || "";
      const hasUnsavedLocalChanges = !savedNorm || Boolean(opts.presetTouched) || JSON.stringify(draftNorm) !== JSON.stringify(savedNorm);
      let downloadLabel = "";
      if (matchesServerModel && status) {
        if (status.remainingBytes && status.remainingBytes > 0) {
          downloadLabel = `约 ${(status.remainingBytes / 1024 ** 3).toFixed(1)} GiB 权重`;
        }
      } else if (selectedPreset && !selectedPreset.installed) {
        downloadLabel = `约 ${selectedPreset.sizeGiB.toFixed(1)} GiB 权重`;
      }
      const selectedReady = Boolean(status?.supported) && (matchesServerModel ? Boolean(status?.ready) : Boolean(status?.python && selectedPreset?.installed));
      return {
        effectivePreset,
        presets,
        baseModels,
        selectedPreset,
        selectedBaseModel,
        memoryHint,
        licenseUrl,
        supportsEdit,
        recommendedSteps,
        downloadLabel,
        showLegacyNotice,
        hasUnsavedLocalChanges,
        selectedReady,
        matchesServerModel
      };
    }

    // client/src/pages/ImageGen.tsx
    function BuiltinLocalImage({
      draft,
      setDraft,
      save,
      toast,
      status,
      setStatus,
      setPresetTouched,
      view
    }) {
      const [busy, setBusy] = (0, import_react16.useState)("");
      const [preview, setPreview] = (0, import_react16.useState)("");
      const [notice, setNotice] = (0, import_react16.useState)(null);
      const statusSeqRef = (0, import_react16.useRef)(0);
      const [loraText, setLoraText] = (0, import_react16.useState)(() => (draft.imageGen.loraPaths || []).join("\n"));
      const loraSyncedRef = (0, import_react16.useRef)((draft.imageGen.loraPaths || []).join("\n"));
      const [loraOpen, setLoraOpen] = (0, import_react16.useState)(() => (draft.imageGen.loraPaths || []).length > 0);
      const prevLoraWarnRef = (0, import_react16.useRef)(false);
      const initialLoraScale = typeof draft.imageGen.loraScale === "number" && Number.isFinite(draft.imageGen.loraScale) ? draft.imageGen.loraScale : 1;
      const [loraScaleText, setLoraScaleText] = (0, import_react16.useState)(() => String(initialLoraScale));
      const loraScaleSyncedRef = (0, import_react16.useRef)(initialLoraScale);
      const [customModelTouched, setCustomModelTouched] = (0, import_react16.useState)(false);
      const externalLora = (draft.imageGen.loraPaths || []).join("\n");
      (0, import_react16.useEffect)(() => {
        if (externalLora === loraSyncedRef.current) return;
        loraSyncedRef.current = externalLora;
        setLoraText(externalLora);
      }, [externalLora]);
      const externalLoraScale = typeof draft.imageGen.loraScale === "number" && Number.isFinite(draft.imageGen.loraScale) ? draft.imageGen.loraScale : 1;
      (0, import_react16.useEffect)(() => {
        if (externalLoraScale === loraScaleSyncedRef.current) return;
        loraScaleSyncedRef.current = externalLoraScale;
        setLoraScaleText(String(externalLoraScale));
      }, [externalLoraScale]);
      const fetchStatus = async (signal) => {
        const seq = ++statusSeqRef.current;
        const next = await get("/image/local/status", { signal }).catch(() => null);
        if (signal?.aborted || seq !== statusSeqRef.current || !next || next.aborted) return null;
        if (typeof next.supported === "boolean") {
          setStatus(next);
        } else if (!status) {
          setStatus(next);
        }
        return next;
      };
      (0, import_react16.useEffect)(() => {
        const ctrl = typeof AbortController === "function" ? new AbortController() : null;
        void fetchStatus(ctrl?.signal);
        return () => {
          ctrl?.abort();
        };
      }, []);
      const pollingActive = busy === "install" || Boolean(status?.running) || (status?.pending ?? 0) > 0;
      usePolling(async (signal) => {
        const next = await fetchStatus(signal);
        if (signal?.aborted || !next) return;
        if (!next.running && (next.pending ?? 0) === 0 && busy !== "install") return "stop";
      }, 1500, [pollingActive], { enabled: pollingActive, immediate: false });
      const presetOptions = buildPresetOptions(view.presets);
      const baseModelOptions = view.baseModels.map((m) => ({
        value: m.id,
        label: m.label,
        desc: `推荐 ${m.defaultSteps} 步${m.supportsEdit ? " · 支持参考图改画" : " · 仅文生图"}`
      }));
      const syncConfigIfNeeded = async () => {
        if (!view.hasUnsavedLocalChanges) return { ok: true, latest: status };
        const igPayload = buildLocalSavePayload(draft.imageGen, view);
        const patch = { imageGen: igPayload };
        if (save) {
          const ok = await save(patch, true);
          if (!ok) return { ok: false, latest: status };
        } else {
          const res = await post("/save", patch);
          if (res.ok === false) {
            const msg = res.message || "保存本地生图配置失败";
            setNotice({ text: msg, err: true });
            toast(msg, "err");
            return { ok: false, latest: status };
          }
        }
        setPresetTouched(false);
        const latest = await fetchStatus();
        return { ok: true, latest };
      };
      const c = draft.imageGen;
      const customSource = c.customSource || "huggingface";
      const customBaseModel = c.customBaseModel || "z-image-turbo";
      const loraList = Array.isArray(c.loraPaths) ? c.loraPaths : [];
      const loraCheck = validateLoraPaths(loraList);
      const hasInvalidLora = loraCheck.invalid.length > 0;
      const customModelErr = view.effectivePreset === "custom" ? validateCustomModel(customSource, c.customModel) : "";
      const showCustomModelErr = Boolean(customModelErr && (customModelTouched || String(c.customModel || "").trim().length > 0));
      const runAction = async (action) => {
        if (hasInvalidLora) {
          const msg = "存在格式不合法的 LoRA 路径（需为绝对路径、不含 .. 或控制字符，且以 .safetensors 结尾），请修正后再继续。";
          setLoraOpen(true);
          setNotice({ text: msg, err: true });
          toast(msg, "err");
          return;
        }
        setNotice(null);
        setBusy(action);
        try {
          const synced = await syncConfigIfNeeded();
          if (!synced.ok) return;
          const latest = synced.latest;
          if (action === "test") {
            if (!latest) {
              const msg = "无法读取本地生图状态，请稍后重试或先检查部署状态。";
              setNotice({ text: msg, err: true });
              toast(msg, "err");
              return;
            }
            if (!latest.ready) {
              const msg = "当前所选模型尚未部署完成，请先点击「一键部署」。";
              setNotice({ text: msg, err: true });
              toast(msg, "err");
              return;
            }
            if ((latest.loraCount ?? 0) > 0 && latest.loraValid === false) {
              const msg = "部分 LoRA 路径不存在或不是有效的 .safetensors 文件，请检查后再试画。";
              setNotice({ text: msg, err: true });
              toast(msg, "err");
              return;
            }
          }
          const endpoint = action === "install" ? "/image/local/install" : "/image/local/test";
          const result = await post(endpoint);
          if (action === "install" && (result.running || typeof result.supported === "boolean")) {
            setStatus(result);
          }
          if (result.image) setPreview(result.image);
          if (result.message) {
            setNotice({ text: result.message, err: result.ok === false });
            notify(toast, result);
          }
          if (action === "install" && !result.running) {
            void fetchStatus();
          }
        } catch (error) {
          const msg = errMsg(error, "操作失败");
          setNotice({ text: msg, err: true });
          toast(msg, "err");
        } finally {
          setBusy("");
        }
      };
      const handleDeployClick = async () => {
        if (view.effectivePreset === "custom" && customModelErr) {
          setCustomModelTouched(true);
          setNotice({ text: customModelErr, err: true });
          toast(customModelErr, "err");
          return;
        }
        if (hasInvalidLora) {
          const msg = "存在格式不合法的 LoRA 路径（需为绝对路径、不含 .. 或控制字符，且以 .safetensors 结尾），请修正后再部署。";
          setLoraOpen(true);
          setNotice({ text: msg, err: true });
          toast(msg, "err");
          return;
        }
        if (!view.selectedReady) {
          const prompt = view.downloadLabel ? `下载 ${view.downloadLabel} 并安装依赖？` : view.effectivePreset === "custom" ? "按当前自定义模型设置部署环境并准备权重？" : "安装缺少的依赖？";
          const hint = view.hasUnsavedLocalChanges ? "将先自动保存当前本地生图设置。继续表示你已查看并同意模型许可。" : "继续表示你已查看并同意模型许可。";
          const ok = await AB_CONFIRM.ask(prompt, { hint, confirmLabel: "开始部署" });
          if (!ok) return;
        }
        await runAction("install");
      };
      const showBackendLoraWarn = Boolean(status && (status.loraCount ?? 0) > 0 && status.loraValid === false && loraList.length > 0);
      const showLoraWarn = hasInvalidLora || showBackendLoraWarn;
      (0, import_react16.useEffect)(() => {
        if (showLoraWarn && !prevLoraWarnRef.current) setLoraOpen(true);
        prevLoraWarnRef.current = showLoraWarn;
      }, [showLoraWarn]);
      const localSteps = Number(c.localSteps) > 0 ? Math.round(Number(c.localSteps)) : 0;
      const statusLabel = status?.running ? status.step || "正在部署…" : !status ? "正在检查…" : status.supported === false ? "此设备不支持" : view.selectedReady ? "已就绪" : status.supported ? "尚未部署" : "状态读取失败";
      const feedbackText = notice?.text || (!status?.running ? status?.message || "" : "");
      const feedbackIsErr = Boolean(
        notice ? notice.err : status && (status.ok === false || /失败|异常|不合法|找不到/.test(feedbackText))
      );
      const loraScale = typeof c.loraScale === "number" && Number.isFinite(c.loraScale) ? c.loraScale : 1;
      return /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-grid ab-gap-0 ab-local-panel" }, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "本地模型", hint: "Apple 芯片 · macOS 26 或更新版本 · 首次部署后可完全离线出图" }, /* @__PURE__ */ import_react16.default.createElement(
        Select,
        {
          value: view.effectivePreset,
          width: 390,
          ariaLabel: "本地模型",
          options: presetOptions,
          onChange: (nextPreset) => {
            setPresetTouched(true);
            setDraft(setPath(draft, "imageGen.localModelPreset", nextPreset));
          }
        }
      )), /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-local-meta" }, /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-badge dim" }, view.memoryHint), /* @__PURE__ */ import_react16.default.createElement("span", { className: view.supportsEdit ? "ab-badge accent" : "ab-badge dim" }, view.supportsEdit ? "支持参考图改画" : "仅文生图"), /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-badge dim" }, `推荐 ${view.recommendedSteps} 步`), view.licenseUrl ? /* @__PURE__ */ import_react16.default.createElement("a", { href: view.licenseUrl, target: "_blank", rel: "noreferrer" }, "模型许可") : null), view.showLegacyNotice ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note accent ab-small ab-mb-2" }, "已自动兼容你本机之前下载的 Qwen Image 2.1 权重；如需换用更省内存的 16GB 推荐模型，直接从上方下拉选择并点「一键部署」即可。") : null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "下载源", hint: "国内网络若直连 Hugging Face 失败或遇 SSL 断连，建议切换 hf-mirror 或魔搭社区" }, /* @__PURE__ */ import_react16.default.createElement(
        Select,
        {
          value: c.downloadSource || "auto",
          width: 280,
          ariaLabel: "下载源",
          options: DOWNLOAD_SOURCE_OPTIONS,
          onChange: (v) => setDraft(setPath(draft, "imageGen.downloadSource", v))
        }
      )), view.effectivePreset === "custom" ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-local-subpanel" }, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "模型来源", hint: "支持魔搭社区、Hugging Face 仓库或本机已下载目录" }, /* @__PURE__ */ import_react16.default.createElement(
        Select,
        {
          value: customSource,
          width: 260,
          ariaLabel: "自定义模型来源",
          options: CUSTOM_SOURCE_OPTIONS,
          onChange: (v) => setDraft(setPath(draft, "imageGen.customSource", v))
        }
      )), /* @__PURE__ */ import_react16.default.createElement(
        Row,
        {
          label: "仓库 ID 或本地目录",
          hint: customSource === "local" ? "填写本机 MLX / MFLUX 权重目录的绝对路径（不得含 ..）" : "填写 owner/repo 格式仓库 ID，部署时自动缓存到 ~/Kith/imagegen/models"
        },
        /* @__PURE__ */ import_react16.default.createElement(
          "input",
          {
            className: "ab-input ab-local-wide-input",
            type: "text",
            "aria-label": "自定义模型仓库 ID 或本地目录",
            spellCheck: false,
            autoCorrect: "off",
            autoCapitalize: "none",
            "aria-invalid": showCustomModelErr ? "true" : "false",
            "aria-describedby": showCustomModelErr ? "ab-local-custom-model-err" : void 0,
            value: c.customModel || "",
            placeholder: customModelPlaceholder(customSource),
            onBlur: () => setCustomModelTouched(true),
            onChange: (e) => setDraft(setPath(draft, "imageGen.customModel", e.target.value))
          }
        )
      ), showCustomModelErr ? /* @__PURE__ */ import_react16.default.createElement("div", { id: "ab-local-custom-model-err", className: "ab-note warn ab-small ab-mb-2", role: "alert" }, customModelErr) : null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "模型架构", hint: "决定推理入口与默认步数，需与自定义权重的底座一致" }, /* @__PURE__ */ import_react16.default.createElement(
        Select,
        {
          value: customBaseModel,
          width: 260,
          ariaLabel: "自定义模型架构",
          options: baseModelOptions,
          onChange: (v) => setDraft(setPath(draft, "imageGen.customBaseModel", v))
        }
      ))) : null, /* @__PURE__ */ import_react16.default.createElement(
        "details",
        {
          className: "ab-details-card ab-local-lora",
          open: loraOpen,
          onToggle: (e) => setLoraOpen(e.currentTarget.open)
        },
        /* @__PURE__ */ import_react16.default.createElement("summary", { className: "ab-details-summary ab-local-lora-summary" }, /* @__PURE__ */ import_react16.default.createElement("span", null, "画风 LoRA（可选）"), /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-flex ab-gap-1" }, showLoraWarn ? /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-badge warn" }, "路径需检查") : null, loraList.length > 0 ? /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-badge accent" }, `已配 ${loraList.length} 个`) : /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-muted ab-small" }, "未配置"))),
        /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-local-lora-body" }, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "LoRA 文件路径", hint: "填本机 .safetensors 绝对路径（支持单路径，或逗号 / 换行分隔多个画风 LoRA，如二次元画风）" }, /* @__PURE__ */ import_react16.default.createElement(
          "textarea",
          {
            className: "ab-input ab-textarea-sm ab-textarea-mono",
            rows: 2,
            "aria-label": "LoRA 文件路径",
            spellCheck: false,
            autoCorrect: "off",
            autoCapitalize: "none",
            "aria-invalid": showLoraWarn ? "true" : "false",
            "aria-describedby": showLoraWarn ? "ab-local-lora-err" : void 0,
            value: loraText,
            placeholder: "/Users/yourname/loras/anime-style.safetensors",
            onChange: (e) => {
              const raw = e.target.value;
              setLoraText(raw);
              const parsed = parseLoraPathsInput(raw);
              loraSyncedRef.current = parsed.join("\n");
              setDraft(setPath(draft, "imageGen.loraPaths", parsed));
            }
          }
        )), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "LoRA 强度", hint: "控制画风融合权重（0–2，默认 1.0；清空失焦后恢复默认 1.0）" }, /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex ab-w-full" }, /* @__PURE__ */ import_react16.default.createElement(
          Range,
          {
            min: 0,
            max: 2,
            step: 0.05,
            value: loraScale,
            onChange: (v) => {
              loraScaleSyncedRef.current = v;
              setLoraScaleText(String(v));
              setDraft(setPath(draft, "imageGen.loraScale", v));
            },
            fmt: (v) => v.toFixed(2)
          }
        ), /* @__PURE__ */ import_react16.default.createElement(
          "input",
          {
            className: "ab-input sm",
            type: "number",
            inputMode: "decimal",
            "aria-label": "LoRA 强度",
            min: 0,
            max: 2,
            step: 0.05,
            value: loraScaleText,
            onChange: (e) => {
              const raw = e.target.value;
              setLoraScaleText(raw);
              const parsed = parseLoraScaleInput(raw);
              if (parsed !== null) {
                loraScaleSyncedRef.current = parsed;
                setDraft(setPath(draft, "imageGen.loraScale", parsed));
              }
            },
            onBlur: () => {
              const parsed = parseLoraScaleInput(loraScaleText);
              const resolved = parsed === null ? 1 : parsed;
              loraScaleSyncedRef.current = resolved;
              setLoraScaleText(String(resolved));
              if (resolved !== loraScale) {
                setDraft(setPath(draft, "imageGen.loraScale", resolved));
              }
            }
          }
        ))), hasInvalidLora ? /* @__PURE__ */ import_react16.default.createElement("div", { id: "ab-local-lora-err", className: "ab-note warn ab-small ab-mt-1", role: "alert" }, `以下 LoRA 路径格式不合法（需为以 / 开头的绝对路径、不含 .. 或控制字符，且以 .safetensors 结尾）：${loraCheck.invalid.slice(0, 3).join("、")}${loraCheck.invalid.length > 3 ? ` 等 ${loraCheck.invalid.length} 项` : ""}`) : showBackendLoraWarn ? /* @__PURE__ */ import_react16.default.createElement("div", { id: "ab-local-lora-err", className: "ab-note warn ab-small ab-mt-1", role: "alert" }, "检测到部分 LoRA 文件不存在、为符号链接或不是 .safetensors 常规文件，请核对路径后再试画或保存。") : null)
      ), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "部署状态" }, /* @__PURE__ */ import_react16.default.createElement("span", { role: "status" }, statusLabel), view.matchesServerModel && (status?.reusedModel || status?.reusedPython) ? /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-muted ab-small" }, status.reusedModel && status.reusedPython ? "复用已有模型和环境" : status.reusedModel ? "复用已有模型" : "复用已有环境") : null, view.downloadLabel && !status?.running ? /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-muted ab-small" }, `待下载 ${view.downloadLabel}`) : null, view.hasUnsavedLocalChanges && !status?.running ? /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-badge warn" }, "未保存（点部署或试画将自动保存）") : null), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "运行环境", hint: "已有文件会复用。新环境装在 ~/Kith/imagegen，部署或试画前会自动保存当前本地生图配置。" }, /* @__PURE__ */ import_react16.default.createElement(
        Btn,
        {
          small: true,
          kind: view.selectedReady ? void 0 : "primary",
          disabled: !status?.supported || Boolean(status.running) || (status.pending ?? 0) > 0 || Boolean(busy),
          onClick: handleDeployClick
        },
        status?.running || busy === "install" ? "正在部署…" : view.selectedReady ? "检查与修复" : "一键部署"
      ), /* @__PURE__ */ import_react16.default.createElement(
        Btn,
        {
          small: true,
          disabled: !view.selectedReady || Boolean(status?.running) || (status?.pending ?? 0) > 0 || Boolean(busy),
          onClick: () => runAction("test")
        },
        busy === "test" ? "正在试画…" : "试画一张"
      )), feedbackText ? /* @__PURE__ */ import_react16.default.createElement("div", { className: feedbackIsErr ? "ab-note err ab-small ab-local-notice ab-pre-wrap" : "ab-note ab-small ab-local-notice ab-pre-wrap", role: feedbackIsErr ? "alert" : "status" }, feedbackText) : null, preview ? /* @__PURE__ */ import_react16.default.createElement("img", { className: "ab-img-preview ab-my-2", src: "data:image/png;base64," + preview, alt: "本地生图试画结果" }) : null, /* @__PURE__ */ import_react16.default.createElement(
        Row,
        {
          label: "生成步数",
          hint: `留空或填 0 时自动跟随当前模型推荐步数（当前推荐 ${view.recommendedSteps} 步）；也可填 4–50 步手动覆盖。`
        },
        /* @__PURE__ */ import_react16.default.createElement(
          "input",
          {
            className: "ab-input ab-local-steps-input",
            type: "number",
            inputMode: "numeric",
            "aria-label": "生成步数",
            min: 0,
            max: 50,
            step: 1,
            value: localSteps > 0 ? localSteps : "",
            placeholder: `自动（当前推荐 ${view.recommendedSteps} 步）`,
            onChange: (e) => {
              const raw = e.target.value.trim();
              if (!raw) {
                setDraft(setPath(draft, "imageGen.localSteps", 0));
                return;
              }
              const parsed = Number(raw);
              if (Number.isFinite(parsed)) {
                setDraft(setPath(draft, "imageGen.localSteps", parsed <= 0 ? 0 : Math.min(50, Math.round(parsed))));
              }
            }
          }
        )
      ));
    }
    function CodexSub({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [status, setStatus] = (0, import_react16.useState)(null);
      const [waiting, setWaiting] = (0, import_react16.useState)(null);
      const [input, setInput] = (0, import_react16.useState)("");
      const [busy, setBusy] = (0, import_react16.useState)(false);
      const refresh = () => get("/image/codex/status").then(setStatus).catch(() => setStatus({ loggedIn: false }));
      (0, import_react16.useEffect)(() => {
        void refresh();
      }, []);
      usePolling(async (signal) => {
        const r = await get("/image/codex/login/status", { signal }).catch(() => null);
        if (signal?.aborted || !r || r.aborted) return;
        if (r.state === "done" || r.state === "error") {
          setWaiting(null);
          setInput("");
          void refresh();
          toast(r.state === "done" ? "登录成功" : r.error || "登录失败");
          return "stop";
        }
      }, 2e3, [Boolean(waiting)], { enabled: Boolean(waiting), immediate: false });
      const act = (path, body = {}) => async () => {
        setBusy(true);
        const r = await post(path, body).catch(() => ({ ok: false, message: "请求失败", url: void 0, needPaste: void 0 }));
        setBusy(false);
        if (!r.ok) {
          toast(r.message || "操作失败");
          return;
        }
        setInput("");
        if (path.endsWith("/login")) setWaiting({ url: r.url || "", needPaste: r.needPaste });
        else {
          setWaiting(null);
          void refresh();
          toast(path.endsWith("/logout") ? "已退出 ChatGPT" : path.endsWith("/cancel") ? "已取消登录" : "登录成功");
        }
      };
      return /* @__PURE__ */ import_react16.default.createElement("div", null, /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note ab-my-2" }, "实验性订阅接法：使用非公开图片端点，可用性和额度由账号、工作区及服务端决定。登录信息仅存本机。"), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "ChatGPT 账号" }, /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-small" }, status === null ? "读取登录状态…" : status.loggedIn ? "已登录：" + (status.email || status.accountId || "") : "尚未登录"), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: act("/image/codex/login"), disabled: busy || Boolean(waiting) }, "登录 ChatGPT"), status?.loggedIn ? /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: act("/image/codex/logout"), disabled: busy }, "退出") : null), waiting ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note" }, /* @__PURE__ */ import_react16.default.createElement("div", null, waiting.needPaste ? "端口 1455 被占用：打开授权链接登录，再粘贴完整回调地址。" : "请在浏览器完成登录。回调成功后自动刷新，也可以手动粘贴完整回调地址。"), /* @__PURE__ */ import_react16.default.createElement("a", { className: "ab-link-url", href: waiting.url, target: "_blank", rel: "noreferrer" }, "打开 ChatGPT 授权页"), /* @__PURE__ */ import_react16.default.createElement("input", { className: "ab-input", value: input, type: "password", autoComplete: "off", placeholder: "粘贴完整回调地址", onChange: (e) => setInput(e.target.value) }), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: act("/image/codex/complete", { input }), disabled: busy || !input.trim() }, "完成登录"), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: act("/image/codex/cancel"), disabled: busy }, "取消登录")) : null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "模型", hint: "可用模型由服务端决定" }, f.select("imageGen.codex.model", ["gpt-image-2", "gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "gpt-image-2.6-flare", "gpt-image-2.6-sunburst"].map((value) => ({ value, label: value })), { width: 260 })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "质量", hint: "所选模型需支持该选项" }, f.select("imageGen.codex.quality", ["auto", "low", "medium", "high", "xhigh", "max"].map((value) => ({ value, label: value })), { width: 180 })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "背景" }, f.select("imageGen.codex.background", ["auto", "opaque", "transparent"].map((value) => ({ value, label: value })), { width: 180 })), /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-muted ab-small" }, "订阅接法通过构图提示引导，实际尺寸由服务端选择。"));
    }
    function ImageFallbacks({ draft, setDraft }) {
      const f = useField(draft, setDraft);
      const rows = draft.imageGen.fallbacks || [];
      const write = (list) => setDraft(setPath(draft, "imageGen.fallbacks", list));
      const move = (index, delta) => {
        const list = [...rows];
        const target = index + delta;
        const entry = list[index];
        const swap = list[target];
        if (!entry || !swap) return;
        list[index] = swap;
        list[target] = entry;
        write(list);
      };
      return /* @__PURE__ */ import_react16.default.createElement(Card, { fold: "image-fallbacks", title: "备用生图服务", right: f.sw("imageGen.fallbackEnabled"), desc: "主服务不可用时按顺序尝试。提示词和参考图会发给尝试的备用服务。试运行会实际生成图片并存入画作库。" }, rows.map((item, index) => {
        const codex = item.provider === "codex";
        const set = (key, value) => write(rows.map((row, i) => i === index ? { ...row, [key]: value } : row));
        const fieldValue = (key) => String(item[key] ?? "");
        const input = (key, props = {}) => /* @__PURE__ */ import_react16.default.createElement("input", { className: "ab-input wide", value: fieldValue(key), onChange: (e) => set(key, e.target.value), ...props });
        return /* @__PURE__ */ import_react16.default.createElement("fieldset", { key: item.id, className: "ab-card ab-fieldset ab-mb-2" }, /* @__PURE__ */ import_react16.default.createElement("legend", null, "备用服务 " + (index + 1)), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "接口格式" }, /* @__PURE__ */ import_react16.default.createElement(
          Select,
          {
            value: item.provider || "openai",
            onChange: (v) => set("provider", v),
            options: [{ value: "openai", label: "OpenAI 兼容" }, { value: "seedream", label: "豆包 Seedream" }, { value: "xai", label: "xAI" }, { value: "gemini", label: "Gemini" }, { value: "sensenova", label: "SenseNova" }, { value: "codex", label: "已登录的 Codex 订阅" }]
          }
        )), !codex ? /* @__PURE__ */ import_react16.default.createElement(Row, { label: "服务地址" }, input("baseUrl", { placeholder: "https://example.com/v1" })) : null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "模型" }, input("model")), !codex ? /* @__PURE__ */ import_react16.default.createElement(Row, { label: "API Key" }, input("apiKey", { type: "password", placeholder: secretPlaceholder(item.apiKeySet, { savedText: "已保存", fallback: "可留空" }) }), item.apiKeySet ? /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: () => set("apiKey", null) }, item.apiKey === null ? "保存后清空" : "清空") : null) : null, /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, disabled: index === 0, onClick: () => move(index, -1) }, "上移"), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, disabled: index === rows.length - 1, onClick: () => move(index, 1) }, "下移"), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "danger", onClick: () => write(rows.filter((_, i) => i !== index)) }, "移除")));
      }), rows.length < 5 ? /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: () => write([...rows, {
        id: globalThis.crypto?.randomUUID?.() || "fallback-" + Date.now() + "-" + Math.random().toString(36).slice(2),
        provider: "openai",
        baseUrl: "",
        apiKey: "",
        model: ""
      }]) }, "添加备用服务") : null);
    }
    function AppearanceCard({ draft, toast }) {
      const [d, setD] = (0, import_react16.useState)(null);
      const [busy, setBusy] = (0, import_react16.useState)("");
      const [desc, setDesc] = (0, import_react16.useState)(null);
      const fileRef = (0, import_react16.useRef)(null);
      const load = () => get("/image/appearance").then((r) => {
        setD(r);
        setDesc(null);
      }).catch(() => setD({ ok: false, list: [] }));
      (0, import_react16.useEffect)(() => {
        void load();
      }, []);
      const upload = async (files) => {
        setBusy("upload");
        let n = 0;
        try {
          for (const file of Array.from(files || [])) {
            const r = await fetch(API + "/image/appearance/upload", { method: "POST", body: file }).then((x) => x.json()).catch((e) => ({ ok: false, message: errMsg(e) }));
            if (r && r.ok) n++;
            else toast((file.name || "图片") + "：" + (r && r.message || "没导入成功"), "err");
          }
          if (n) toast("导入了 " + n + " 张", "ok");
        } finally {
          setBusy("");
          if (fileRef.current) fileRef.current.value = "";
          void load();
        }
      };
      const act = async (path, body, ok) => {
        const r = await post(path, body);
        notify(toast, r, ok);
        void load();
      };
      const describe = async () => {
        setBusy("describe");
        try {
          const r = await post("/image/appearance/describe", {});
          if (r.ok) {
            toast("写好了", "ok");
            void load();
          } else toast(r.message, "err");
        } finally {
          setBusy("");
        }
      };
      const list = d && d.list || [];
      const img2imgOff = draft.imageGen && draft.imageGen.img2img === false;
      const text = desc === null ? d && d.description || "" : desc;
      return /* @__PURE__ */ import_react16.default.createElement(Card, { fold: "image-appearance", title: "她的形象", desc: "导入几张她的图（最多 " + (d && d.max || 8) + " 张）。她画自己（自拍、她的样子、合照里有她）时会照着画：主图一定用，能一次收好几张参考图的生图服务（gpt-image 系列）其余几张也一起用。下面的形象描述也会加进提示词。" }, img2imgOff ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note warn ab-mb-2" }, "「参考图」现在关着：她画自己时只用形象描述，不用这些图。") : null, /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex ab-gap-2 ab-mb-2" }, /* @__PURE__ */ import_react16.default.createElement("input", { ref: fileRef, type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", multiple: true, className: "ab-hidden-input", onChange: (e) => upload(e.target.files) }), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "primary", disabled: busy === "upload", onClick: () => fileRef.current && fileRef.current.click() }, busy === "upload" ? "导入中…" : "导入图片（可以多选）")), !d ? /* @__PURE__ */ import_react16.default.createElement(Empty, { icon: "⏳", text: "加载中…" }) : !list.length ? /* @__PURE__ */ import_react16.default.createElement(Empty, { icon: "🪞", text: "还没导入。导入以后，让她发自拍、画她自己时就会照着画。" }) : /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-shots" }, list.map((it) => {
        const src = API + "/image/appearance/image?file=" + encodeURIComponent(it.file);
        return /* @__PURE__ */ import_react16.default.createElement("div", { key: it.file, className: "ab-shot" }, /* @__PURE__ */ import_react16.default.createElement("a", { href: src, target: "_blank", rel: "noreferrer" }, /* @__PURE__ */ import_react16.default.createElement("img", { src, alt: "她的形象", loading: "lazy" })), /* @__PURE__ */ import_react16.default.createElement("div", { className: "cap" }, it.primary ? "★ 主图" : /* @__PURE__ */ import_react16.default.createElement("button", { type: "button", className: "ab-link", onClick: () => act("/image/appearance/primary", { file: it.file }, "设成主图了") }, "设为主图")), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "danger", title: "移到废纸篓", onClick: async () => {
          if (await AB_CONFIRM.ask("把这张移到废纸篓？", { confirmLabel: "移到废纸篓" })) await act("/image/appearance/delete", { file: it.file }, "移到废纸篓了");
        } }, "✕"));
      })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "形象描述", hint: "画她自己时加进提示词。可以点「看图写一段」让能看图的模型写，也可以自己写、改" }, /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex-1" }, /* @__PURE__ */ import_react16.default.createElement("textarea", { className: "ab-input ab-w-full", rows: 4, value: text, placeholder: "比如：银白色长发、蓝眼睛、常穿水手服……", onChange: (e) => setDesc(e.target.value) }), /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex ab-gap-1 ab-mt-2" }, /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, disabled: !list.length || busy === "describe", onClick: describe }, busy === "describe" ? "正在看图…" : "看图写一段"), desc !== null ? /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "primary", onClick: () => act("/image/appearance/description", { text: desc }, "存好了") }, "保存描述") : null, text ? /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        const r = await post("/mind/self/change", { what: "looks", content: text, why: "管理员导入了她的形象图" });
        toast(r && r.message || "好了", r && r.ok === false ? "err" : "ok");
      } }, "也写进她的「外貌」") : null))));
    }
    function PaintCell({ it, onDelete }) {
      const src = API + "/image/gallery/image?file=" + encodeURIComponent(it.file);
      const cap = it.prompt ? "「" + it.prompt + "」" : "画作";
      const when = it.at ? timeAgo(it.at) : "";
      return /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-shot" }, /* @__PURE__ */ import_react16.default.createElement("a", { href: src, target: "_blank", rel: "noreferrer" }, /* @__PURE__ */ import_react16.default.createElement("img", { src, alt: cap, loading: "lazy" })), /* @__PURE__ */ import_react16.default.createElement("div", { className: "cap", title: cap }, cap + (when ? "　" + when : "")), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "danger", title: "删除", onClick: onDelete }, "✕"));
    }
    function PaintGallery({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const shown = Math.min(50, Math.max(1, Number(draft.imageGen && draft.imageGen.galleryShown) || 20));
      const [data, setData] = (0, import_react16.useState)(null);
      const load = async () => {
        const r = await get("/image/gallery?limit=" + shown).catch(() => null);
        setData(r && r.ok ? r : { items: [], total: 0, dir: "" });
      };
      (0, import_react16.useEffect)(() => {
        void load();
      }, [shown]);
      const del = async (file) => {
        if (!await AB_CONFIRM.ask("删掉这张画？", { hint: file, confirmLabel: "删掉" })) return;
        const r = await post("/image/gallery/delete", { file }).catch(() => ({ ok: false }));
        notify(toast, r, "删掉了");
        void load();
      };
      const galleryItems = data?.items || [];
      return /* @__PURE__ */ import_react16.default.createElement(
        Card,
        {
          fold: "image-library",
          title: "她的画作" + (data ? "（显示最近 " + galleryItems.length + " 张 / 共 " + (data.total ?? 0) + " 张）" : ""),
          desc: "ta画过的图都存在本机（不会自动删），这里只是面板里显示多少张。想看全部或者清理，点「打开文件夹」。",
          right: /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "ghost", onClick: load }, "刷新"), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => post("/image/open-folder").then((r) => notify(toast, r)).catch(() => toast("打不开文件夹", "err")) }, "打开文件夹"))
        },
        /* @__PURE__ */ import_react16.default.createElement(Row, { label: "面板显示最近", hint: "最多 50 张；只影响面板显示，不删文件" }, f.num("imageGen.galleryShown", { min: 1, max: 50 }), /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-muted" }, "张")),
        data && data.dir ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-muted ab-small ab-mt-1 ab-mb-2 ab-pre-wrap" }, "存图目录：" + data.dir) : null,
        !data ? /* @__PURE__ */ import_react16.default.createElement(Empty, { icon: "⏳", text: "加载中…" }) : galleryItems.length === 0 ? /* @__PURE__ */ import_react16.default.createElement(Empty, { icon: "🎨", text: "ta还没画过图。在聊天里说「画一张……」，画好的图会出现在这里。" }) : /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-shots" }, galleryItems.map((it) => /* @__PURE__ */ import_react16.default.createElement(PaintCell, { key: it.file, it, onDelete: () => del(it.file) })))
      );
    }
    function ImageGen({ st, draft, setDraft, save, toast }) {
      const f = useField(draft, setDraft);
      const [imageTest, setImageTest] = (0, import_react16.useState)(null);
      const [testingImage, setTestingImage] = (0, import_react16.useState)(false);
      const [lastImageError, setLastImageError] = (0, import_react16.useState)(null);
      const [statusErr, setStatusErr] = (0, import_react16.useState)("");
      const [localStatus, setLocalStatus] = (0, import_react16.useState)(null);
      const [localPresetTouched, setLocalPresetTouched] = (0, import_react16.useState)(false);
      const savedImageGen = st?.config?.imageGen;
      const savedImageGenSig = JSON.stringify(savedImageGen ?? null);
      (0, import_react16.useEffect)(() => {
        setLocalPresetTouched(false);
      }, [savedImageGenSig, draft.imageGen.provider]);
      const loadStatus = () => get("/image/status").then((r) => {
        if (r && r.ok !== false) {
          setLastImageError(r.lastError || null);
          setStatusErr("");
        } else setStatusErr(r?.message || "读不到生图状态");
      }).catch((e) => setStatusErr("连不上插件：" + errMsg(e)));
      (0, import_react16.useEffect)(() => {
        void loadStatus();
      }, []);
      const c = draft.imageGen;
      const localView = c.provider === "local" ? resolveSelectedLocalView(c, savedImageGen, localStatus, { presetTouched: localPresetTouched }) : null;
      const testImage = async () => {
        if (!await AB_CONFIRM.ask("画一张测试图？", { hint: "会先保存当前生图设置，再调用当前服务画一张，可能消耗额度。", confirmLabel: "继续" })) return;
        setTestingImage(true);
        setImageTest(null);
        try {
          const igPayload = localView ? buildLocalSavePayload(draft.imageGen, localView) : draft.imageGen;
          if (save) {
            const ok = await save({ imageGen: igPayload }, true);
            if (!ok) {
              setImageTest({ ok: false, message: "保存生图设置失败" });
              return;
            }
          } else {
            const saved = await post("/save", { imageGen: igPayload });
            if (!saved.ok) {
              setImageTest({ ok: false, message: saved.message || "保存生图设置失败" });
              return;
            }
          }
          setLocalPresetTouched(false);
          const r = await post("/image/test");
          setImageTest(r.ok ? { ok: true, image: r.image, message: r.message } : { ok: false, message: r.message || "试画失败" });
        } catch (e) {
          setImageTest({ ok: false, message: errMsg(e) });
        } finally {
          setTestingImage(false);
        }
      };
      const custom = c.custom || {};
      const readyNow = (() => {
        if (c.provider === "local" || c.provider === "codex") return true;
        if (c.provider === "custom") return Boolean(custom.url);
        if (c.provider === "comfyui") return Boolean(c.comfy?.workflow && c.comfy?.baseUrl);
        const needsKey = ["openai", "seedream", "xai", "gemini", "sensenova"].includes(c.provider);
        return Boolean(c.baseUrl || ["seedream", "xai", "gemini", "sensenova"].includes(c.provider)) && (!needsKey || c.apiKey || c.apiKeySet);
      })();
      const isCustom = c.provider === "custom";
      const isCodex = c.provider === "codex";
      const isLocal = c.provider === "local";
      const isComfy = c.provider === "comfyui";
      const isPost = custom.method === "POST";
      const params = Array.isArray(custom.params) ? custom.params : [];
      const setParams = (next) => setDraft(setPath(draft, "imageGen.custom.params", next));
      const setP = (i, k, v) => setParams(params.map((p, j) => j === i ? { ...p, [k]: v } : p));
      return /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-grid" }, statusErr ? /* @__PURE__ */ import_react16.default.createElement(ErrorBlock, { title: "读不到生图状态", message: statusErr, onRetry: loadStatus }) : null, /* @__PURE__ */ import_react16.default.createElement(Card, { title: "让ta画图", right: f.sw("imageGen.enabled"), desc: "选择生图方式。自定义生图脚本可在「系统 → 本地接口」管理。" }, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "生图方式" }, /* @__PURE__ */ import_react16.default.createElement(
        Select,
        {
          value: c.provider || "openai",
          width: 270,
          onChange: (v) => setDraft(setPath(draft, "imageGen.provider", v)),
          options: [{ value: "openai", label: "OpenAI 格式" }, { value: "seedream", label: "豆包 Seedream" }, { value: "xai", label: "xAI" }, { value: "gemini", label: "Gemini" }, { value: "sensenova", label: "SenseNova" }, { value: "comfyui", label: "ComfyUI" }, { value: "custom", label: "自定义接口" }, { value: "codex", label: "Codex 订阅（实验性）" }, { value: "local", label: "本地部署" }]
        }
      )), isLocal && localView ? /* @__PURE__ */ import_react16.default.createElement(
        BuiltinLocalImage,
        {
          draft,
          setDraft,
          save,
          toast,
          status: localStatus,
          setStatus: setLocalStatus,
          setPresetTouched: setLocalPresetTouched,
          view: localView
        }
      ) : isCodex ? /* @__PURE__ */ import_react16.default.createElement(CodexSub, { draft, setDraft, toast }) : isComfy ? /* @__PURE__ */ import_react16.default.createElement("div", null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "ComfyUI 地址", hint: "只填到主机和端口，不要带 /prompt" }, f.text("imageGen.comfy.baseUrl", { size: "wide", placeholder: "http://127.0.0.1:8188" })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "API workflow", hint: "ComfyUI「Save (API Format)」导出的 JSON；没有提示词节点时用 __PROMPT__ 占位，参考图用 __IMAGE__" }, /* @__PURE__ */ import_react16.default.createElement("textarea", { className: "ab-input wide", rows: 5, value: c.comfy?.workflow || "", placeholder: '{"6":{"class_type":"CLIPTextEncode","inputs":{"text":"__PROMPT__"}}}', onChange: (e) => setDraft(setPath(draft, "imageGen.comfy.workflow", e.target.value)) })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "提示词节点", hint: "可选，如 6；填了就直接改这个节点的 inputs.text" }, f.text("imageGen.comfy.promptNode", { placeholder: "6" })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "参考图节点", hint: "可选，LoadImage 节点编号；用参考图时必须填" }, f.text("imageGen.comfy.imageNode", { placeholder: "10" })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "输出节点", hint: "可选，只从这个节点的 images 取图" }, f.text("imageGen.comfy.outputNode", { placeholder: "9" })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "轮询间隔", hint: "默认 1000ms" }, f.num("imageGen.comfy.pollMs", { min: 200, max: 1e4, step: 100 }))) : isCustom ? /* @__PURE__ */ import_react16.default.createElement("div", null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "请求方式", hint: "GET 把参数都拼在地址上；POST 放进请求体" }, /* @__PURE__ */ import_react16.default.createElement(Seg, { value: isPost ? "POST" : "GET", onChange: (v) => setDraft(setPath(draft, "imageGen.custom.method", v)), options: [{ value: "GET", label: "GET" }, { value: "POST", label: "POST" }] })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "接口地址", hint: "可以用 {prompt} {model} {size} {width} {height} {image}（参考图 base64）" }, f.text("imageGen.custom.url", { size: "wide", placeholder: "https://image.pollinations.ai/prompt/{prompt}" })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "API Key", hint: "会以 Authorization: Bearer 发出；不需要就留空" }, f.secret("imageGen.apiKey")), /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-label ab-mt-3" }, /* @__PURE__ */ import_react16.default.createElement("b", null, isPost ? "请求体参数" : "URL 参数"), /* @__PURE__ */ import_react16.default.createElement("small", null, "参数名和值都自己填；值里可以用 ", "{prompt}", "、", "{image}", "（参考图 base64）；参考图需配置 ", "{image}", " 才能使用")), (params || []).length ? params.map((p, i) => /* @__PURE__ */ import_react16.default.createElement("div", { key: i, className: "ab-flex ab-gap-1 ab-mb-2" }, /* @__PURE__ */ import_react16.default.createElement("input", { className: "ab-input ab-input-sm", value: p.key || "", placeholder: "参数名，如 model", onChange: (e) => setP(i, "key", e.target.value) }), /* @__PURE__ */ import_react16.default.createElement("input", { className: "ab-input ab-flex-1", value: p.value || "", placeholder: "值，可以用 {prompt}", onChange: (e) => setP(i, "value", e.target.value) }), /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: () => setParams(params.filter((_, j) => j !== i)) }, "删"))) : /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-muted ab-small ab-mb-2" }, "还没有参数 —— 比如 model=flux-anime、width=1080、height=1920、nologo=true"), /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex ab-mb-3" }, /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, onClick: () => setParams([...params, { key: "", value: "" }]) }, "＋ 加一个参数")), isPost ? /* @__PURE__ */ import_react16.default.createElement(Row, { label: "请求体格式" }, /* @__PURE__ */ import_react16.default.createElement(Seg, { value: custom.bodyType === "form" ? "form" : "json", onChange: (v) => setDraft(setPath(draft, "imageGen.custom.bodyType", v)), options: [{ value: "json", label: "JSON" }, { value: "form", label: "表单" }] })) : null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "取值路径", hint: "接口直接回图片就留空；回 JSON 时填地址字段" }, f.text("imageGen.custom.responsePath", { size: "wide", placeholder: "如 data.0.url（留空自动找）" }))) : /* @__PURE__ */ import_react16.default.createElement("div", null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "服务地址", hint: "一般以 /v1 结尾" }, f.text("imageGen.baseUrl", { size: "wide", placeholder: "https://api.siliconflow.cn/v1" })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "API Key", hint: "只存在本机，不会显示出来" }, f.secret("imageGen.apiKey")), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "模型" }, /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-flex-1" }, f.text("imageGen.model", { size: "wide", placeholder: "例如 Kwai-Kolors/Kolors" }), /* @__PURE__ */ import_react16.default.createElement(ModelPicker, { kind: "image", keyFrom: "imageGen", toast, baseUrl: (draft.imageGen || {}).baseUrl, apiKey: (draft.imageGen || {}).apiKey, value: (draft.imageGen || {}).model, onPick: (m) => setDraft(setPath(draft, "imageGen.model", m)) })))), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "默认构图", hint: isLocal ? "本地模型最长边为 1024 像素，按构图比例缩放。" : isCodex ? "通过构图提示引导，实际尺寸由服务端选择，不保证严格比例" : "聊天工具可指定本次构图。服务不支持所选尺寸时会报告失败，请换一种构图；自定义接口需使用尺寸占位符" }, f.select("imageGen.shape", [
        { value: "her", label: "让ta选择", desc: isCodex ? "未指定时由服务端选择" : "未指定时沿用图片尺寸" },
        { value: "square", label: isCodex ? "方图 1:1" : "方图 1:1（1024 × 1024）" },
        { value: "portrait", label: isCodex ? "竖图 2:3" : "竖图 2:3（1024 × 1536）" },
        { value: "landscape", label: isCodex ? "横图 3:2" : "横图 3:2（1536 × 1024）" },
        { value: "wide", label: isCodex ? "宽幅 16:9" : "宽幅 16:9（1536 × 864）" }
      ], { width: 260 })), !isCodex && (!c.shape || c.shape === "her") ? /* @__PURE__ */ import_react16.default.createElement(Row, { label: "图片尺寸", hint: isCustom ? "接口地址 / 参数里可以用 {size} 或 {width}/{height}" : "未指定构图时沿用这个尺寸" }, f.select("imageGen.size", [
        { value: "1024x1024", label: "1024 × 1024", desc: "方图" },
        { value: "768x1024", label: "768 × 1024", desc: "竖图" },
        { value: "1024x768", label: "1024 × 768", desc: "横图" },
        { value: "512x512", label: "512 × 512", desc: "小图，更快" },
        { value: "2048x2048", label: "2K · 2048 × 2048", desc: "2K 方图" },
        { value: "4096x4096", label: "4K · 4096 × 4096", desc: "4K 方图" }
      ].filter((size) => !isLocal || Number(size.value.split("x")[0]) <= 1024), { width: 230 })) : null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "固定风格", hint: "每次画都会加在描述前面" }, f.text("imageGen.stylePrompt", { size: "wide", placeholder: "例如：日系二次元，柔和光线，蓝白配色" })), /* @__PURE__ */ import_react16.default.createElement(Row, { label: "允许参考图改画", hint: "默认开启，只接受当前聊天收到的图、引用图或图库文件名；Codex 订阅会走图片编辑端点" }, f.sw("imageGen.img2img")), isLocal && c.img2img !== false && localView && !localView.supportsEdit ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note ab-small ab-mb-2" }, "当前本地模型仅支持文生图，收到参考图时将自动按文生图处理；如需参考图改画可切回 Qwen Image 2.1。") : null, !isCustom && !isCodex && !isLocal ? /* @__PURE__ */ import_react16.default.createElement(Row, { label: "允许按需生成 GIF", hint: "接口需支持 GIF。明确说“动图”或“动起来”时才用，普通画图保持静态；默认生成约 1.6 秒短循环，可能更慢、更费额度。" }, f.sw("imageGen.allowGif", { title: "允许按需生成 GIF" })) : null, /* @__PURE__ */ import_react16.default.createElement(Row, { label: "让ta画完自己看一眼", hint: "开着才把画好的图传给ta看（模型不支持看图时自动不传）；关掉就只回一句「画好了」，不传图" }, f.sw("imageGen.seeOwn")), isLocal ? null : /* @__PURE__ */ import_react16.default.createElement(Row, { label: "连通性测试", hint: "会真的调用当前生图服务画一张 512×512 测试图，可能消耗额度" }, /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, disabled: testingImage || !readyNow, onClick: testImage }, testingImage ? "试画中…" : "试画一张"), /* @__PURE__ */ import_react16.default.createElement("span", { className: readyNow ? "ab-badge" : "ab-muted ab-small" }, readyNow ? "配置就绪" : "还缺端点配置"), imageTest ? /* @__PURE__ */ import_react16.default.createElement("span", { className: "ab-muted ab-small" }, imageTest.message || (imageTest.ok ? "成功" : "失败")) : null), !isLocal && imageTest?.image ? /* @__PURE__ */ import_react16.default.createElement("img", { className: "ab-img-preview ab-mt-2", src: "data:image/png;base64," + imageTest.image, alt: "生图测试结果" }) : null, lastImageError ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note ab-mt-2" }, `上次失败（${new Date(lastImageError.at).toLocaleString()}，${lastImageError.provider || "未知服务"}）：${lastImageError.message}`, /* @__PURE__ */ import_react16.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        await post("/image/status/clear");
        setLastImageError(null);
      } }, "清除")) : null, isCustom ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note ab-mt-3" }, "例子：地址填 https://image.pollinations.ai/prompt/", "{prompt}", "，再加 model=flux-anime、width=1080、height=1920、nologo=true 四个参数，GET 就会请求 …/prompt/<提示词>?model=flux-anime&width=1080&…") : null, !c.enabled ? /* @__PURE__ */ import_react16.default.createElement("div", { className: "ab-note ab-mt-3" }, isLocal ? "部署完成后，打开右上角开关并保存。" : "填好接口信息后，打开右上角开关并保存。") : null), isLocal ? null : /* @__PURE__ */ import_react16.default.createElement(ImageFallbacks, { draft, setDraft }), /* @__PURE__ */ import_react16.default.createElement(AppearanceCard, { draft, toast }), /* @__PURE__ */ import_react16.default.createElement(PaintGallery, { draft, setDraft, toast }));
    }

    // client/src/pages/Knowledge.tsx
    var import_react17 = __toESM(require("react"), 1);
    function Knowledge({ toast }) {
      const [list, setList] = (0, import_react17.useState)(null);
      const [edit, setEdit] = (0, import_react17.useState)({});
      const [open, setOpen] = (0, import_react17.useState)(null);
      const readSeq = (0, import_react17.useRef)(0);
      const [q, setQ] = (0, import_react17.useState)("");
      const [hits, setHits] = (0, import_react17.useState)([]);
      const [hasMore, setHasMore] = (0, import_react17.useState)(false);
      const [submittedQ, setSubmittedQ] = (0, import_react17.useState)("");
      const [renaming, setRenaming] = (0, import_react17.useState)(null);
      const [folderFilter, setFolderFilter] = (0, import_react17.useState)("");
      const [note, setNote] = (0, import_react17.useState)({ title: "", content: "", scope: "all" });
      const [loadErr, setLoadErr] = (0, import_react17.useState)("");
      const confirm = useConfirm();
      const load = () => get("/knowledge/list").then((r) => {
        if (r && r.ok !== false) {
          setList(r.list || []);
          setLoadErr("");
        } else {
          setList([]);
          setLoadErr(r?.message || "读不到知识库");
        }
      }).catch((e) => {
        setList([]);
        setLoadErr("连不上插件：" + errMsg(e));
      });
      (0, import_react17.useEffect)(() => {
        void load();
      }, []);
      const mark = (text) => {
        const needle = String(submittedQ || q || "").trim();
        if (!needle) return text;
        const safe = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return String(text || "").split(new RegExp("(" + safe + ")", "ig")).map((part, i) => part.toLowerCase() === needle.toLowerCase() ? /* @__PURE__ */ import_react17.default.createElement("mark", { key: i }, part) : part);
      };
      const preview = async (path) => {
        const seq = ++readSeq.current;
        setOpen({ path, text: "加载中…" });
        const r = await get("/knowledge/read?path=" + encodeURIComponent(path) + "&offset=0&limit=30000");
        if (seq !== readSeq.current) return;
        setOpen(r.ok ? { path, text: r.text || "", total: r.total, truncated: r.truncated, offset: String(r.text || "").length } : { path, text: r.message || "读取失败" });
      };
      const loadMore = async () => {
        if (!open?.path || open.truncated === false) return;
        const seq = ++readSeq.current;
        const r = await get("/knowledge/read?path=" + encodeURIComponent(open.path) + "&offset=" + encodeURIComponent(open.offset || 0) + "&limit=30000");
        if (seq !== readSeq.current) return;
        if (!r.ok) {
          toast(r.message || "读取失败", "err");
          return;
        }
        setOpen({ ...open, text: open.text + (r.text || ""), total: r.total, truncated: r.truncated, offset: (open.offset || 0) + String(r.text || "").length });
      };
      const importScope = (text) => {
        const clean = String(text || "").replace(/^\uFEFF/, "").replace(/^\s*?(?=---\s*\n)/u, "");
        const m = /^---\s*\n([\s\S]*?)\n---/u.exec(clean);
        const line = m?.[1]?.split(/\r?\n/).find((x) => /^\s*(scope|visibility)\s*:/i.test(x));
        if (!line) return note.scope || "all";
        return line.replace(/^\s*(scope|visibility)\s*:\s*/i, "").trim().replace(/^['"]|['"]$/g, "");
      };
      const importFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const scope = importScope(text);
          if (!await confirm.ask("导入「" + file.name + "」？", { hint: "可见范围：" + (scope || "（空，服务端会拒绝）"), confirmLabel: "写入知识库" })) return;
          const r = await post("/knowledge/note", { title: file.name.replace(/\.[^.]+$/, ""), content: text, scope });
          toast(r.ok ? "导入了" : r.message || "导入失败", r.ok ? "ok" : "err");
          if (r.ok) void load();
        } catch (error) {
          toast("读取文件失败：" + errMsg(error), "err");
        }
        e.target.value = "";
      };
      const search = async (reset = true) => {
        const needle = reset ? q.trim() : submittedQ.trim();
        if (!needle) {
          setHits([]);
          setHasMore(false);
          return;
        }
        if (reset) setSubmittedQ(needle);
        const offset = reset ? 0 : hits.length;
        const r = await get("/knowledge/search?q=" + encodeURIComponent(needle) + "&limit=30&offset=" + offset);
        const next = r.list || [];
        setHits(reset ? next : [...hits, ...next]);
        setHasMore(Boolean(r.hasMore));
      };
      const importFolder = async (e) => {
        const files = [...e.target.files || []].filter((f) => /\.(md|txt)$/i.test(f.name));
        if (!files.length) {
          toast("文件夹里没有 .md / .txt", "err");
          return;
        }
        const previews = [];
        const ready = [];
        const preFailed = [];
        for (const file of files) {
          try {
            const text = await file.text();
            const scope = importScope(text);
            if (!scope) {
              preFailed.push(`${file.name}: scope 为空`);
              continue;
            }
            ready.push({ file, text, scope });
            previews.push(`${file.name} → ${scope}`);
          } catch (error) {
            preFailed.push(`${file.name}: ${errMsg(error)}`);
          }
        }
        if (!await confirm.ask("导入 " + ready.length + " 份文件？", { hint: (previews.join("\n") + (preFailed.length ? "\n不会提交：" + preFailed.join("\n") : "")).slice(0, 400), confirmLabel: "写入知识库" })) {
          e.target.value = "";
          return;
        }
        let ok = 0;
        const failed = [...preFailed];
        for (const { file, text, scope } of ready) {
          try {
            const rel = "webkitRelativePath" in file ? String(file.webkitRelativePath || "") : "";
            const folder = String(rel || file.name).split("/").slice(0, -1).join("/");
            const r = await post("/knowledge/note", { title: file.name.replace(/\.[^.]+$/, ""), content: text, scope, folder });
            if (r.ok) ok++;
            else failed.push(`${file.name}: ${r.message || "失败"}`);
          } catch (error) {
            failed.push(`${file.name}: ${errMsg(error)}`);
          }
        }
        toast(`导入 ${ok}/${files.length}${failed.length ? "；失败：" + failed.slice(0, 3).join("；") : ""}`, ok ? "ok" : "err");
        void load();
        e.target.value = "";
      };
      const save = async (path) => {
        const current2 = list?.find((f) => f.path === path)?.scope;
        const scope = edit[path] ?? current2;
        if (!scope) {
          toast("scope 不能为空", "err");
          return;
        }
        const r = await post("/knowledge/scope", { path, scope });
        toast(r.ok ? "改好了" : r.message || "没改成", r.ok ? "ok" : "err");
        if (r.ok) void load();
      };
      const folders = list ? [...new Set(list.map((f) => f.path.split("/").slice(0, -1).join("/")).filter(Boolean))] : [];
      const shown = list ? folderFilter ? list.filter((f) => f.path.split("/").slice(0, -1).join("/") === folderFilter) : list : null;
      const rows = shown ? shown.map((f) => /* @__PURE__ */ import_react17.default.createElement("tr", { key: f.path }, /* @__PURE__ */ import_react17.default.createElement("td", null, renaming && renaming.path === f.path ? /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-flex ab-gap-1" }, /* @__PURE__ */ import_react17.default.createElement("input", { className: "ab-input sm", value: renaming.value, onChange: (e) => setRenaming({ path: f.path, value: e.target.value }) }), /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await post("/knowledge/rename", { path: f.path, title: renaming.value });
        toast(r.ok ? "改好了" : r.message || "没改成", r.ok ? "ok" : "err");
        if (r.ok) {
          setRenaming(null);
          void load();
        }
      } }, "保存"), /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setRenaming(null) }, "取消")) : /* @__PURE__ */ import_react17.default.createElement("div", null, /* @__PURE__ */ import_react17.default.createElement("button", { type: "button", className: "ab-link", onClick: () => preview(f.path) }, /* @__PURE__ */ import_react17.default.createElement("b", null, f.title)), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-muted ab-small" }, f.path))), /* @__PURE__ */ import_react17.default.createElement("td", null, /* @__PURE__ */ import_react17.default.createElement(
        "input",
        {
          className: "ab-input",
          value: edit[f.path] ?? f.scope,
          placeholder: "all / private / group / qq:group:9",
          onChange: (e) => setEdit({ ...edit, [f.path]: e.target.value })
        }
      )), /* @__PURE__ */ import_react17.default.createElement("td", { className: "ab-right" }, /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, onClick: () => save(f.path) }, "保存"), /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setRenaming({ path: f.path, value: f.title }) }, "改名"), /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, kind: "danger", onClick: async () => {
        if (!await confirm.ask("删掉这个知识库文件？", { confirmLabel: "删掉" })) return;
        const r = await post("/knowledge/delete", { path: f.path });
        toast(r.ok ? "删掉了" : r.message || "删不掉", r.ok ? "ok" : "err");
        if (r.ok) void load();
      } }, "删除")))) : [];
      return /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react17.default.createElement(
        Card,
        {
          section: "knowledge-files",
          title: "知识库文件",
          desc: "data/knowledge 下的 Markdown / 文本。scope 控制哪些会话能读。",
          right: /* @__PURE__ */ import_react17.default.createElement("span", { className: "ab-flex ab-gap-1" }, /* @__PURE__ */ import_react17.default.createElement(Select, { value: folderFilter, onChange: setFolderFilter, width: 170, options: [{ value: "", label: "全部目录" }, ...folders.map((f) => ({ value: f, label: f }))] }), /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, kind: "ghost", onClick: load }, "刷新"))
        },
        loadErr ? /* @__PURE__ */ import_react17.default.createElement(ErrorBlock, { title: "读不到知识库", message: loadErr, hint: "知识库文件在数据目录 knowledge/ 下。", onRetry: load }) : !list ? /* @__PURE__ */ import_react17.default.createElement(Skeleton, { kind: "row", rows: 4, label: "正在读知识库" }) : list.length === 0 ? /* @__PURE__ */ import_react17.default.createElement(
          Empty,
          {
            icon: "📚",
            title: "知识库还是空的",
            text: "把资料放进数据目录的 knowledge/raw（支持 Markdown 与纯文本），或者在这一页直接写一篇笔记。",
            action: "写第一篇笔记",
            onAction: () => {
              const box = document.getElementById("ab-knowledge-new");
              box?.scrollIntoView({ block: "center" });
              box?.querySelector("input,textarea")?.focus();
            }
          }
        ) : /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-scroll-table" }, /* @__PURE__ */ import_react17.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react17.default.createElement("tbody", null, rows)))
      ), /* @__PURE__ */ import_react17.default.createElement(Card, { title: "全文搜索", desc: "在 knowledge/raw 和 notes 里按关键词搜，返回命中的文件和片段。" }, /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-flex ab-gap-2" }, /* @__PURE__ */ import_react17.default.createElement("input", { className: "ab-input ab-flex-1", value: q, placeholder: "搜资料、笔记、设定…", onChange: (e) => setQ(e.target.value), onKeyDown: (e) => {
        if (isEnterSubmit(e)) void search();
      } }), /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, onClick: () => search(true) }, "搜索")), hits.length ? /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-mt-2" }, hits.map((x, i) => /* @__PURE__ */ import_react17.default.createElement("button", { key: i, type: "button", className: "ab-link ab-link-hit", onClick: () => preview(x.path) }, /* @__PURE__ */ import_react17.default.createElement("b", null, x.path), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-muted ab-small" }, mark(x.snippet))))) : null, hasMore ? /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-mt-2" }, /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, onClick: () => search(false) }, "加载更多")) : null), /* @__PURE__ */ import_react17.default.createElement(Card, { id: "ab-knowledge-new", title: "写一篇笔记", desc: "写进 knowledge/notes，之后可以检索。scope 控制哪些会话能读。" }, /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-note ab-mb-2" }, `导入范围预览：${note.scope || "all"}（文件自带 scope 优先；导入前可在下面修改）`), /* @__PURE__ */ import_react17.default.createElement(Row, { label: "标题" }, /* @__PURE__ */ import_react17.default.createElement("input", { className: "ab-input wide", value: note.title, placeholder: "例如：九群设定", onChange: (e) => setNote({ ...note, title: e.target.value }) })), /* @__PURE__ */ import_react17.default.createElement(Row, { label: "scope" }, /* @__PURE__ */ import_react17.default.createElement("input", { className: "ab-input wide", value: note.scope, placeholder: "all / private / group / qq:group:9", onChange: (e) => setNote({ ...note, scope: e.target.value }) })), /* @__PURE__ */ import_react17.default.createElement(Row, { label: "正文" }, /* @__PURE__ */ import_react17.default.createElement("textarea", { className: "ab-input wide", rows: 5, value: note.content, placeholder: "Markdown 正文", onChange: (e) => setNote({ ...note, content: e.target.value }) })), /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-flex ab-mt-2 ab-wrap" }, /* @__PURE__ */ import_react17.default.createElement("label", { className: "ab-file-btn" }, "导入文件", /* @__PURE__ */ import_react17.default.createElement("input", { type: "file", accept: ".md,.txt,text/markdown,text/plain", className: "ab-hidden-input", onChange: importFile })), /* @__PURE__ */ import_react17.default.createElement("label", { className: "ab-file-btn" }, "导入文件夹", /* @__PURE__ */ import_react17.default.createElement("input", { type: "file", webkitdirectory: "", multiple: true, className: "ab-hidden-input", onChange: importFolder })), /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await post("/knowledge/note", note);
        toast(r.ok ? "写好了" : r.message || "没写成", r.ok ? "ok" : "err");
        if (r.ok) {
          setNote({ title: "", content: "", scope: "all" });
          void load();
        }
      } }, "写入知识库"))), open ? /* @__PURE__ */ import_react17.default.createElement(Card, { title: open.path, right: /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        readSeq.current++;
        setOpen(null);
      } }, "关闭") }, /* @__PURE__ */ import_react17.default.createElement("pre", { className: "ab-pre-scroll" }, open.text), open.total ? /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-small ab-muted ab-mt-2" }, `已显示 ${String(open.text || "").length} / ${open.total} 字` + (open.truncated ? "，还有后续内容" : "，已到结尾")) : null, open.truncated ? /* @__PURE__ */ import_react17.default.createElement("div", { className: "ab-mt-2" }, /* @__PURE__ */ import_react17.default.createElement(Btn, { small: true, onClick: loadMore }, "加载更多")) : null) : null, confirm.node);
    }

    // client/src/pages/LocalApi.tsx
    var import_react18 = __toESM(require("react"), 1);
    var SOURCE_LABELS = {
      config: "配置路径",
      managed: "托管目录（~/Kith/bin）",
      path: "系统 PATH",
      homebrew: "Homebrew",
      "usr-local": "/usr/local",
      missing: "未找到"
    };
    function ManagedFfmpegCard({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [ff, setFf] = (0, import_react18.useState)(null);
      const [installing, setInstalling] = (0, import_react18.useState)(false);
      const load = () => get("/local/ffmpeg/status").then((r) => {
        if (r && r.ok !== false) setFf(r);
      }).catch(() => {
      });
      (0, import_react18.useEffect)(() => {
        void load();
      }, [draft.local?.ffmpegPath]);
      const install = async () => {
        setInstalling(true);
        try {
          const r = await post("/local/ffmpeg/install", {});
          notify(toast, r);
          if (r.status) setFf(r.status);
          else await load();
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setInstalling(false);
        }
      };
      return /* @__PURE__ */ import_react18.default.createElement(
        Card,
        {
          section: "local-ffmpeg",
          title: "FFmpeg 工具管理（Apple Silicon macOS）",
          desc: "视频抽帧理解、音轨转码、表情包缩放与翻唱混音共用，按「配置 → ~/Kith/bin/ffmpeg → PATH → Homebrew」顺序自动探测。",
          right: /* @__PURE__ */ import_react18.default.createElement("span", { className: cx("ab-badge", ff?.found ? "on" : "") }, ff?.found ? "已就绪" : "缺失")
        },
        /* @__PURE__ */ import_react18.default.createElement(Row, { label: "探测状态" }, /* @__PURE__ */ import_react18.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react18.default.createElement("span", { className: cx("ab-small", ff?.found ? "ab-ok-text" : "ab-muted") }, ff ? `${SOURCE_LABELS[ff.source || "missing"] || ff.source}${ff.path ? ` · ${ff.path}` : ""}` : "正在探测…"), /* @__PURE__ */ import_react18.default.createElement(
          Btn,
          {
            small: true,
            kind: ff?.found ? void 0 : "primary",
            disabled: installing || ff?.supported === false,
            onClick: install
          },
          installing ? "校验安装中…" : ff?.source === "managed" ? "检查与修复" : "一键安装（SHA256 校验）"
        ))),
        /* @__PURE__ */ import_react18.default.createElement(Row, { label: "ffmpeg 路径", hint: "留空时优先使用托管目录 ~/Kith/bin/ffmpeg 与系统探测" }, f.text("local.ffmpegPath", { placeholder: "/opt/homebrew/bin/ffmpeg" }))
      );
    }
    function LocalApi({ draft, setDraft, toast, slot }) {
      const f = useField(draft, setDraft);
      const [st, setSt] = (0, import_react18.useState)(null);
      const [busy, setBusy] = (0, import_react18.useState)("");
      const [img, setImg] = (0, import_react18.useState)("");
      const [loadErr, setLoadErr] = (0, import_react18.useState)("");
      const load = () => get("/local/status").then((r) => {
        if (r && r.ok !== false) {
          setSt(r);
          setLoadErr("");
        } else {
          setSt(null);
          setLoadErr(r?.message || "读不到本地接口状态");
        }
      }).catch((e) => setLoadErr("连不上插件：" + errMsg(e)));
      (0, import_react18.useEffect)(() => {
        void load();
      }, []);
      const act = async (path, target, label) => {
        setBusy(target + label);
        try {
          const r = await post(path, { slot: target });
          notify(toast, r);
          if (r.image) setImg(r.image);
          await load();
        } catch (error) {
          toast(errMsg(error), "err");
        } finally {
          setBusy("");
        }
      };
      if (loadErr) return /* @__PURE__ */ import_react18.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react18.default.createElement(ErrorBlock, { title: "读不到本地接口状态", message: loadErr, hint: "脚本放在数据目录 local/，改完即生效。", onRetry: load }));
      const items = st ? (st.list || []).filter((x) => !slot || x.slot === slot) : [];
      return /* @__PURE__ */ import_react18.default.createElement("div", { className: "ab-grid" }, slot === "video" ? /* @__PURE__ */ import_react18.default.createElement(Card, { title: "本地视频脚本", desc: "生成视频需要可用的本机服务和接入脚本。" }) : slot ? null : /* @__PURE__ */ import_react18.default.createElement(import_react18.default.Fragment, null, /* @__PURE__ */ import_react18.default.createElement(ManagedFfmpegCard, { draft, setDraft, toast }), /* @__PURE__ */ import_react18.default.createElement(Card, { section: "local-interface", title: "本地接口", desc: "想用自己电脑上的模型或服务（GPT-SoVITS 语音、SD WebUI / ComfyUI 画图、自己训练的 so-vits-svc 音色、本地语音识别……）？在这里生成一个脚本模板，照注释改，或者点「复制给 DSH」粘给 DSH，让它帮你改。脚本放在插件数据目录的 local 文件夹里，插件升级不会覆盖；改完保存就生效，不用重启。每一项要打开开关才会用，出错时语音和识别会自动退回内置方式。" }, /* @__PURE__ */ import_react18.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react18.default.createElement("code", { className: "ab-small ab-code-path" }, st ? st.dir : "…"), /* @__PURE__ */ import_react18.default.createElement(Btn, { small: true, onClick: () => post("/local/open").then((r) => toast(r.message)) }, "打开文件夹")))), !st ? /* @__PURE__ */ import_react18.default.createElement(Skeleton, { kind: "row", rows: 3, label: "正在读本地接口" }) : items.length === 0 ? /* @__PURE__ */ import_react18.default.createElement(Empty, { icon: "🧰", title: "还没有本地脚本", text: "语音、生图、翻唱换声、语音识别都能换成自己电脑上的模型：在这一页生成带示例的脚本，放进数据目录 local/ 后立刻生效。" }) : items.map((x) => /* @__PURE__ */ import_react18.default.createElement(Card, { key: x.slot, title: x.title + "（" + x.file + "）", right: f.sw("local." + x.slot) }, /* @__PURE__ */ import_react18.default.createElement("div", { className: "ab-flex ab-mb-2" }, /* @__PURE__ */ import_react18.default.createElement("span", { className: cx("ab-small", x.active ? "ab-ok-text" : "ab-muted") }, x.active ? "● 正在由本地脚本接管" : !x.exists ? "还没有这个脚本" : x.exists && !x.approved ? "脚本还没确认（不会执行）" : !x.enabled ? "脚本已经有了，开关没开（用内置方式）" : "用内置方式"), x.last ? /* @__PURE__ */ import_react18.default.createElement("span", { className: cx("ab-small", x.last.ok ? "ab-ok-text" : "ab-err-text") }, " · 上次" + (x.last.ok ? "成功，" + (x.last.message || "") : "出错：" + (x.last.message || ""))) : null), /* @__PURE__ */ import_react18.default.createElement("div", { className: "ab-flex" }, x.exists ? x.approved ? null : /* @__PURE__ */ import_react18.default.createElement(Btn, { small: true, kind: "primary", disabled: !!busy, onClick: () => act("/local/trust", x.slot, "t") }, "确认这个脚本") : /* @__PURE__ */ import_react18.default.createElement(Btn, { small: true, kind: "primary", disabled: !!busy, onClick: () => act("/local/template", x.slot, "t") }, "生成模板"), /* @__PURE__ */ import_react18.default.createElement(Btn, { small: true, onClick: () => {
        void clipboard(x.prompt || "").then(() => toast("修改提示词复制好了，粘给 DSH，再把【】里那句换成你的情况", "ok"), () => toast("复制失败，手动选中复制吧", "err"));
      } }, "复制给 DSH"), x.exists && (x.slot === "tts" || x.slot === "image") ? /* @__PURE__ */ import_react18.default.createElement(Btn, { small: true, disabled: !!busy, onClick: () => act("/local/test", x.slot, "x") }, busy === x.slot + "x" ? "正在试…" : "试一下") : null), x.slot === "video" ? /* @__PURE__ */ import_react18.default.createElement(Row, { label: "最多等多久", hint: "生视频很慢，超过这个时间算失败" }, f.num("local.videoTimeoutMin", { min: 1 }), /* @__PURE__ */ import_react18.default.createElement("span", { className: "ab-muted" }, "分钟")) : null, x.slot === "image" && img ? /* @__PURE__ */ import_react18.default.createElement("img", { className: "ab-img-preview ab-mt-3", src: "data:image/png;base64," + img, alt: "本地生图脚本测试" }) : null)));
    }

    // client/src/pages/Market.tsx
    var import_react19 = __toESM(require("react"), 1);
    var CAP_LABEL = {
      network: "联网",
      filesystem: "读写本机文件",
      process: "启动其他程序",
      "dynamic-code": "动态执行代码",
      "plugin-config": "读写插件配置（含账号 Cookie）",
      "plugin-internals": "使用插件内部接口"
    };
    var CATEGORY_LABEL = {
      platform: "逛平台",
      social: "聊天互动",
      creative: "创作",
      desktop: "桌面",
      manage: "管理",
      tool: "工具"
    };
    var capText = (m) => (m.capabilities || []).map((c) => CAP_LABEL[c] || c);
    var TUTORIAL_URL = PROJECT_REPO + "/blob/main/docs/MODULE-TUTORIAL.md";
    function ModuleTutorial({ toast, go }) {
      const [text, setText] = (0, import_react19.useState)("");
      const [err, setErr] = (0, import_react19.useState)("");
      const open = (e) => {
        if (!e.currentTarget.open || text) return;
        get("/modules/tutorial").then((r) => r.ok ? setText(r.text || "") : setErr(r.message || ""));
      };
      return /* @__PURE__ */ import_react19.default.createElement("details", { className: "ab-card", onToggle: open }, /* @__PURE__ */ import_react19.default.createElement("summary", { className: "ab-details-summary" }, "想自己写一个模块？"), /* @__PURE__ */ import_react19.default.createElement("p", { className: "ab-desc ab-mt-2" }, "从零写一个模块，或者改现有模块。不会写代码也行：复制教程给 DSH，告诉它你想要什么。"), /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-flex ab-mb-3 ab-wrap" }, /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "primary", disabled: !text, onClick: () => copy(text, toast, "写模块教程复制好了") }, "复制教程"), /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => go("extensions", { subTab: "installed", section: "modules-create" }) }, "去新建一个模块 →"), /* @__PURE__ */ import_react19.default.createElement("a", { className: "ab-small", href: TUTORIAL_URL, target: "_blank", rel: "noreferrer" }, "在 GitHub 上看")), err ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-note warn" }, err) : null, text ? /* @__PURE__ */ import_react19.default.createElement("pre", { className: "ab-pre-scroll" }, text) : err ? null : /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-small ab-muted" }, "加载中…"));
    }
    function Market({ st, toast, reload, go }) {
      const [data, setData] = (0, import_react19.useState)(null);
      const [busy, setBusy] = (0, import_react19.useState)("");
      const [prog, setProg] = (0, import_react19.useState)(null);
      const [q, setQ] = (0, import_react19.useState)("");
      const [show, setShow] = (0, import_react19.useState)("all");
      const [cat, setCat] = (0, import_react19.useState)("");
      const [loadErr, setLoadErr] = (0, import_react19.useState)("");
      const load = (force) => get("/modules/community" + (force ? "?force=1" : "")).then((r) => {
        if (r && r.ok !== false) {
          setData(r);
          setLoadErr("");
        } else {
          setData(r || null);
          setLoadErr(r?.message || "读不到模块库");
        }
      }).catch((e) => setLoadErr("连不上插件：" + errMsg(e)));
      (0, import_react19.useEffect)(() => {
        void load();
      }, []);
      const wasProgressRef = import_react19.default.useRef(false);
      usePolling(async (signal) => {
        const r = await get("/modules/community/progress", { signal });
        if (signal?.aborted || !r || r.aborted) return;
        const now = r.progress || null;
        setProg(now);
        if (wasProgressRef.current && !now) void load();
        wasProgressRef.current = Boolean(now);
      }, busy ? 300 : 1e3, [busy]);
      const percent = prog && prog.total ? Math.min(100, Math.round(prog.received / prog.total * 100)) : 0;
      const stageText = (cur) => {
        if (cur.stage === "index") return "读取模块列表…";
        if (cur.stage === "install") return "解压安装…";
        if (cur.stage === "start") return "启动模块…";
        return "下载中 " + (cur.total ? percent + "%" : Math.round(cur.received / 1024) + " KB");
      };
      const progText = (word2) => prog ? stageText(prog) : word2 + "中…";
      const STAGE_BAR = { index: 10, install: 90, start: 95 };
      const progBar = prog ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-card ab-mb-3" }, /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-flex ab-between" }, /* @__PURE__ */ import_react19.default.createElement("b", null, "正在安装「" + (prog.name || prog.id) + "」"), /* @__PURE__ */ import_react19.default.createElement("span", { className: "ab-muted ab-small" }, stageText(prog))), /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-market-bar" }, /* @__PURE__ */ import_react19.default.createElement("i", { style: { width: (STAGE_BAR[prog.stage || ""] || Math.max(12, 10 + percent * 0.8)) + "%" } }))) : null;
      const done = async (r) => {
        notify(toast, r);
        await load();
        reload();
      };
      const [pending, setPending] = (0, import_react19.useState)(null);
      const askInstall = (m) => {
        const caps = capText(m).join("、") || "无";
        setPending({
          kind: m.installed ? "update" : "install",
          m,
          why: "来源：" + (MODULE_REPOS[m.registry] || m.registry) + " · 版本：" + (m.version || "") + " · 作者：" + (m.author || "") + " · 能力：" + caps + (m.replacesBuiltin ? " · 会替换同名内置模块" : "") + "。能力声明不是沙箱：模块和插件在同一进程里运行。"
        });
      };
      const doInstall = async () => {
        const m = pending?.m;
        setPending(null);
        if (!m) return;
        setBusy(m.id);
        try {
          await done(await post("/modules/community/install", { id: m.id, registry: m.registry, version: m.version, confirmReplace: Boolean(m.replacesBuiltin) }));
        } finally {
          setBusy("");
        }
      };
      const askRemove = (m) => setPending({ kind: "uninstall", m });
      const doRemove = async (purge) => {
        const m = pending?.m;
        setPending(null);
        if (!m) return;
        setBusy(m.id);
        try {
          await done(await post("/modules/community/remove", { id: m.id, purge: Boolean(purge) }));
        } finally {
          setBusy("");
        }
      };
      const list = data && data.list || [];
      const counts = {
        all: list.length,
        installed: list.filter((m) => m.installed).length,
        update: list.filter((m) => m.update).length
      };
      const word = q.trim().toLowerCase();
      const cats = [...new Set(list.map((m) => m.category).filter((c) => Boolean(c)))];
      const shown = list.filter((m) => (!cat || m.category === cat) && (show === "all" || show === "installed" && m.installed || show === "update" && m.update) && (!word || (m.name + " " + m.id + " " + (m.description || "") + " " + (m.tags || []).join(" ")).toLowerCase().includes(word)));
      const openSettings = (m) => {
        const running = (st.modules || []).find((x) => x.id === m.id);
        return running && running.tab ? () => go(running.tab) : null;
      };
      const chip = (id, label) => /* @__PURE__ */ import_react19.default.createElement("button", { key: id, type: "button", className: cx("ab-chip", show === id && "on"), onClick: () => setShow(id) }, label, /* @__PURE__ */ import_react19.default.createElement("span", { className: "n" }, counts[id]));
      const card = (m) => {
        const settings = m.installed ? openSettings(m) : null;
        const otherSource = m.installedRegistry && m.installedRegistry !== m.registry;
        const originNote = otherSource ? `当前安装来自 ${MODULE_REPOS[m.installedRegistry || ""] || m.installedRegistry}。` + (m.switchSource ? `更新将切换到 ${MODULE_REPOS[m.registry] || m.registry}。` : "") : "";
        const note = [m.delisted ? "已从市场下架" : "", m.foreign ? "有同名的自己写的文件夹，不会覆盖" : "", originNote, m.blocked].filter(Boolean).join(" · ");
        return /* @__PURE__ */ import_react19.default.createElement("div", { key: m.id, className: "ab-card ab-market-card" }, /* @__PURE__ */ import_react19.default.createElement("h3", null, m.name, MODULE_REPOS[m.registry] ? /* @__PURE__ */ import_react19.default.createElement("span", { className: "ab-badge", title: MODULE_REPOS[m.registry] }, m.registry === "mac" ? "macOS 模块库" : "上游参考") : null, m.update ? /* @__PURE__ */ import_react19.default.createElement("span", { className: "ab-badge" }, "可更新") : null), /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-small ab-muted" }, "v" + (m.installed || m.version || "") + (m.update ? " → v" + (m.version || "") : "") + (CATEGORY_LABEL[m.category || ""] ? " · " + CATEGORY_LABEL[m.category || ""] : "") + (m.author ? " · " + m.author : "") + (m.license ? " · " + m.license : "")), /* @__PURE__ */ import_react19.default.createElement("p", { className: "ab-desc ab-my-2" }, m.description), capText(m).length ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-small ab-muted ab-mb-3" }, "会用到：" + capText(m).join("、")) : null, note ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-note warn ab-mb-3" }, note) : null, /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-flex ab-market-foot" }, !m.installed && !m.foreign && !m.delisted ? /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "primary", disabled: Boolean(busy || m.blocked), onClick: () => askInstall(m) }, busy === m.id ? progText("安装") : "安装") : null, m.update ? /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "primary", disabled: Boolean(busy || m.blocked), onClick: () => askInstall(m) }, busy === m.id ? progText("更新") : "更新") : null, settings ? /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, onClick: settings }, "去设置") : null, m.installed ? /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "ghost", disabled: Boolean(busy), onClick: () => askRemove(m) }, "卸载") : null));
      };
      if (loadErr) {
        return /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react19.default.createElement(ErrorBlock, { title: "读不到模块库", message: loadErr, hint: "模块库来自 GitHub；没网络时不影响已经装好的模块。", onRetry: () => load(true) }));
      }
      return /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-grid" }, pending ? /* @__PURE__ */ import_react19.default.createElement(Card, { title: pending.kind === "uninstall" ? "卸载「" + pending.m.name + "」" : (pending.kind === "update" ? "更新「" : "安装「") + pending.m.name + "」" }, /* @__PURE__ */ import_react19.default.createElement("p", { className: "ab-muted ab-small ab-mb-2" }, pending.why || "装好以后可以在「模块管理」里开关它。"), pending.kind === "uninstall" ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-flex ab-gap-2 ab-wrap" }, /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "primary", onClick: () => doRemove(false) }, "卸载，保留数据"), /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, onClick: () => doRemove(true) }, "卸载并清掉数据"), /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setPending(null) }, "取消")) : /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-flex ab-gap-2" }, /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "primary", onClick: doInstall }, pending.kind === "update" ? "更新" : "安装"), /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setPending(null) }, "取消"))) : null, data === null ? /* @__PURE__ */ import_react19.default.createElement(Skeleton, { kind: "row", rows: 4, label: "正在读模块库" }) : null, progBar, /* @__PURE__ */ import_react19.default.createElement(
        Card,
        {
          title: "Kith 模块库",
          desc: "这里装的是 Kith 自己的 .mjs 模块，不是 DSH 插件；DSH 插件请用 DSH 的插件市场管理。只安装本分支模块库；上游模块只读参考，不能安装。安装前请核对来源和能力，模块会与插件在同一进程运行。",
          right: /* @__PURE__ */ import_react19.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => load(true) }, "刷新")
        },
        /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react19.default.createElement("input", { className: "ab-input", placeholder: "搜模块", value: q, onChange: (e) => setQ(e.target.value) }), chip("all", "全部"), chip("installed", "已安装"), chip("update", "可更新")),
        cats.length > 1 ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-flex ab-mt-3" }, [""].concat(cats).map((c) => /* @__PURE__ */ import_react19.default.createElement("button", { key: c || "any", type: "button", className: cx("ab-chip", cat === c && "on"), onClick: () => setCat(c) }, c ? CATEGORY_LABEL[c] || c : "全部分类"))) : null,
        (data && data.revoked || []).map((r) => /* @__PURE__ */ import_react19.default.createElement("div", { key: r.id, className: "ab-note err ab-mt-3" }, "「" + r.id + "」" + r.version + " 已撤回：" + r.reason + "。建议关闭或卸载。"))
      ), !data ? /* @__PURE__ */ import_react19.default.createElement(Empty, { icon: "⏳", text: "加载中…" }) : null, data && data.ok === false ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-note warn" }, "模块库打不开：" + data.message) : null, data?.partial ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-note warn" }, "部分模块库暂时无法访问，当前列表可能不完整。") : null, data?.referenceUnavailable ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "上游参考库暂时读不到，不影响本分支模块安装。") : null, data && data.ok !== false && !shown.length ? /* @__PURE__ */ import_react19.default.createElement(Empty, { icon: "🐟", text: list.length ? "没有符合条件的模块" : "市场里还没有模块" }) : null, shown.length ? /* @__PURE__ */ import_react19.default.createElement("div", { className: "ab-grid ab-market-grid" }, shown.map(card)) : null, /* @__PURE__ */ import_react19.default.createElement(ModuleTutorial, { toast, go }));
    }

    // client/src/pages/MindInner.tsx
    var import_react20 = __toESM(require("react"), 1);
    var JOURNAL_KIND_META = {
      bili: { label: "B 站", cls: "accent" },
      meal: { label: "饮食", cls: "dim" },
      dream: { label: "梦境", cls: "accent" },
      art: { label: "画画", cls: "accent" },
      song: { label: "翻唱", cls: "accent" },
      thought: { label: "念头", cls: "dim" }
    };
    var THREAD_SCOPE_LABEL = {
      owner_private: "管理员私聊",
      person_private: "好友私聊",
      group: "群聊"
    };
    function journalKindBadge(kind) {
      return JOURNAL_KIND_META[kind] || { label: kind || "日常", cls: "dim" };
    }
    function journalStatusBadge(entry) {
      if (entry.sharedAt) return { label: "已分享", cls: "ok" };
      if (entry.visibility === "private") return { label: "私密", cls: "dim" };
      return { label: "可分享", cls: "accent" };
    }
    function MindLocalModel({ toast, usage, settings }) {
      const [status, setStatus] = (0, import_react20.useState)(null);
      const [busy, setBusy] = (0, import_react20.useState)("");
      const [result, setResult] = (0, import_react20.useState)(null);
      const load = () => get("/mind/local/install/status").then(setStatus);
      (0, import_react20.useEffect)(() => {
        void load();
      }, [settings]);
      (0, import_react20.useEffect)(() => {
        if (!status?.running) return;
        let cancelled = false;
        let timer2;
        const poll = async () => {
          const next = await get("/mind/local/install/status");
          if (cancelled) return;
          if (typeof next.running === "boolean") setStatus(next);
          if (next.running !== false) timer2 = setTimeout(poll, 1e3);
        };
        timer2 = setTimeout(poll, 1e3);
        return () => {
          cancelled = true;
          if (timer2) clearTimeout(timer2);
        };
      }, [status?.running]);
      const act = async (action) => {
        setBusy(action);
        setResult(null);
        try {
          const response = await post("/mind/local/" + action);
          if (action === "install" && response.ok) {
            setStatus((current2) => ({ ...current2, running: true, step: "", log: [], message: "" }));
            return;
          }
          setResult(response);
          notify(toast, response);
          await load();
        } finally {
          setBusy("");
        }
      };
      const local = status?.local;
      const canInstall = status?.supported !== false;
      const notice = status?.running ? "" : result?.message || status?.message || local?.lastError;
      const pathRow = (label, path) => path ? /* @__PURE__ */ import_react20.default.createElement(Row, { label }, /* @__PURE__ */ import_react20.default.createElement("code", { className: "ab-small ab-code-path" }, path)) : null;
      return /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-local-model", title: "本地小模型", desc: "处理日常念头。已有模型和 Python 环境会直接复用，约占 6 GB 内存，闲置后自动停止。" }, /* @__PURE__ */ import_react20.default.createElement(Row, { label: "状态" }, !status ? "读取中…" : !local ? status.message || "心智核心未就绪" : local.configured ? local.running ? "已就绪 · 运行中" : "已就绪 · 用时启动" : local.reason || "尚未安装"), pathRow("实际模型路径", local?.modelDir || status?.paths?.model), pathRow("实际 Python 路径", local?.python || status?.paths?.python), usage ? /* @__PURE__ */ import_react20.default.createElement(Row, { label: "今日后台用量" }, Math.round((usage.tokens || 0) / 1e3) + "K token") : null, status?.running || busy === "install" ? /* @__PURE__ */ import_react20.default.createElement(
        Row,
        {
          label: "安装进度",
          hint: [
            status?.downloadedBytes ? `已下载 ${status.downloadedBytes >= 1024 ** 3 ? (status.downloadedBytes / 1024 ** 3).toFixed(2) + " GB" : (status.downloadedBytes / 1024 ** 2).toFixed(1) + " MB"}` : "",
            status?.progressDetail || (status?.log || []).at(-1) || ""
          ].filter(Boolean).join(" · ")
        },
        status?.step || "正在检查本地环境…"
      ) : null, notice && busy !== "install" ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-small", role: "status" }, notice) : null, local ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-flex ab-gap-2" }, /* @__PURE__ */ import_react20.default.createElement(
        Btn,
        {
          small: true,
          kind: local.configured ? void 0 : "primary",
          disabled: !canInstall || status.running || Boolean(busy),
          onClick: async () => {
            if (local.configured || await AB_CONFIRM.ask("安装到 ~/Kith/mind？", { hint: "已有文件会复用。缺少模型时会下载约 18 GB 的原版权重并在本机转换。", confirmLabel: "安装" })) await act("install");
          }
        },
        status.running ? "正在检查或安装…" : local.configured ? "检查与修复" : "一键下载安装"
      ), /* @__PURE__ */ import_react20.default.createElement(Btn, { small: true, disabled: !local.configured || status.running || Boolean(busy), onClick: () => act("test") }, busy === "test" ? "正在测试…" : "试一下")) : null, local && !canInstall ? /* @__PURE__ */ import_react20.default.createElement("p", { className: "ab-muted ab-small" }, "一键安装需要 Apple 芯片 Mac。") : null);
    }
    function MindInner({ toast, go }) {
      const [d, setD] = (0, import_react20.useState)(null);
      const [busy, setBusy] = (0, import_react20.useState)("");
      const [err, setErr] = (0, import_react20.useState)("");
      const load = async (signal) => {
        try {
          const r = await get("/mind/inner", { signal });
          if (signal?.aborted || r?.aborted) return;
          if (r && r.ok !== false) {
            setD(r);
            setErr("");
          } else {
            setD(r || null);
            setErr(r?.message || "读不到内心");
          }
        } catch (e) {
          if (!signal?.aborted) setErr("连不上插件：" + errMsg(e));
        }
      };
      usePolling(load, 3e4, []);
      if (err) return /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react20.default.createElement(ErrorBlock, { title: "读不到内心活动", message: err, hint: "内心活动跟着心智核心走，稍后会自动刷新。", onRetry: () => {
        void load();
      } }));
      if (!d) return /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react20.default.createElement(Skeleton, { kind: "card", label: "正在读内心活动" }), /* @__PURE__ */ import_react20.default.createElement(Skeleton, { kind: "row", rows: 3, label: "正在读内心活动" }));
      if (!d.ok) {
        return /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react20.default.createElement(
          Empty,
          {
            icon: "💭",
            title: "心智核心没起来",
            text: d.message || "念头、愿望和主动行为都读不到；去「模块管理」看看心智核心在不在跑。",
            action: "重新读取",
            onAction: () => {
              void load();
            }
          }
        ));
      }
      const act = async (path, body, label) => {
        setBusy(label || path);
        try {
          const r = await post(path, body || {});
          notify(toast, r);
          void load();
        } finally {
          setBusy("");
        }
      };
      const m = d.motivation || {};
      const motivesByWant = /* @__PURE__ */ new Map();
      for (const motive of d.motives || []) {
        for (const id of motive.wantIds || []) {
          const previous = motivesByWant.get(id);
          if (!previous || !previous.available && motive.available) motivesByWant.set(id, motive);
        }
      }
      const grants = d.grants || {};
      const outreach = d.outreach || {};
      const socialOutreach = d.socialOutreach;
      const pending = (grants.requests || []).filter((r) => r.status === "pending");
      const grantedKeys = Object.keys(grants.granted || {});
      const diary = (d.diary || []).slice(0, 40);
      const lifeJournal = (d.journal || []).slice(0, 30);
      const threads = (d.threads || []).slice(0, 20);
      const wants = m.wants || [];
      const diaryTime = new Intl.DateTimeFormat("zh-CN", { timeZone: d.timezone, month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
      const resolveThread = async (thread) => {
        const key = "thread:" + thread.id;
        setBusy(key);
        try {
          const r = await post("/mind/thread/resolve", { id: thread.id });
          notify(toast, r);
          if (r.ok) {
            setD((prev) => prev ? { ...prev, threads: (prev.threads || []).filter((item) => item.id !== thread.id) } : prev);
          }
          void load();
        } finally {
          setBusy("");
        }
      };
      return /* @__PURE__ */ import_react20.default.createElement(import_react20.Fragment, null, /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-journal", title: "内心日记（最近 " + diary.length + " 条）", collapseAtEnd: diary.length > 5, desc: "她醒着、空闲时，会结合各会话近况和回忆想一会儿。每条左侧是实际生成时间，正文是她的念头。标有「深想」的是她进一步思考后的结果。" + ((d.boredom ?? 0) >= 0.5 ? "　现在有点无聊。" : "") }, diary.length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list" }, diary.map((x, i) => /* @__PURE__ */ import_react20.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, diaryTime.format(x.at) + " · " + timeAgo(x.at) + (x.by === "local" ? " · 本地" : " · 聊天模型") + (x.repeated ? " · 在重复，放空了" : "")), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, x.thought, x.feel?.name ? /* @__PURE__ */ import_react20.default.createElement("span", { className: "ab-muted ab-small" }, "  （" + x.feel.name + "）") : null, x.plan ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-small" }, "想去：" + x.plan) : null, x.deep ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-note ab-mt-1" }, "深想（" + (x.deep.reason || "") + "）：" + (x.deep.thought || "")) : null)))) : /* @__PURE__ */ import_react20.default.createElement(Empty, { text: "还没想过什么" })), /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-life-journal", title: "生活日志（最近 " + lifeJournal.length + " 条）", collapseAtEnd: lifeJournal.length > 5, desc: "记录她屏幕外的自主生活：逛 B 站、三餐饮食、记得的梦境、自主画画翻唱与新鲜念头。私密条目绝不跨会话外泄。" }, lifeJournal.length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list" }, lifeJournal.map((entry) => {
        const kindMeta = journalKindBadge(entry.kind);
        const statusMeta = journalStatusBadge(entry);
        const ownerOnly = Boolean(entry.meta && entry.meta.ownerOnly);
        return /* @__PURE__ */ import_react20.default.createElement("div", { key: entry.id, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, /* @__PURE__ */ import_react20.default.createElement("div", null, diaryTime.format(entry.at) + " · " + timeAgo(entry.at)), /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-flex ab-wrap ab-gap-1 ab-mt-1" }, /* @__PURE__ */ import_react20.default.createElement("span", { className: "ab-badge " + kindMeta.cls }, kindMeta.label), /* @__PURE__ */ import_react20.default.createElement("span", { className: "ab-badge " + statusMeta.cls }, statusMeta.label), ownerOnly ? /* @__PURE__ */ import_react20.default.createElement("span", { className: "ab-badge warn" }, "仅管理员") : null)), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, entry.text));
      })) : /* @__PURE__ */ import_react20.default.createElement(Empty, { text: "还没有记录生活日志；她自主逛 B 站、吃饭、做梦或创作后会自动记在这里。" })), /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-threads", title: "持续关心的近况（" + threads.length + " 项）", collapseAtEnd: threads.length > 5, desc: "她记在心里的持续近况（考试、项目、出差、追番、约定等），到时间后聊天有空档会自然顺口关心一句。已完结的事可以随时帮她放下。" }, threads.length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list" }, threads.map((th) => {
        const scopeText = THREAD_SCOPE_LABEL[th.scope] || th.scope || "私聊";
        const nextText = th.nextCheckAt ? "下次关心：" + diaryTime.format(th.nextCheckAt) : "更新于 " + timeAgo(th.updatedAt);
        const busyKey = "thread:" + th.id;
        return /* @__PURE__ */ import_react20.default.createElement("div", { key: th.id, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, /* @__PURE__ */ import_react20.default.createElement("div", null, (th.personName ? th.personName + " · " : "") + scopeText), /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-mt-1" }, nextText)), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, /* @__PURE__ */ import_react20.default.createElement("b", null, th.topic), th.detail ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-muted ab-small ab-mt-1" }, th.detail) : null), /* @__PURE__ */ import_react20.default.createElement(
          Btn,
          {
            small: true,
            disabled: Boolean(busy),
            title: "将「" + th.topic + "」标为已完结",
            onClick: () => resolveThread(th)
          },
          busy === busyKey ? "处理中…" : "放下"
        ));
      })) : /* @__PURE__ */ import_react20.default.createElement(Empty, { text: "目前没有正在持续跟进的生活线索。" })), /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-wants", title: "她想要的（" + wants.length + " 项）", collapseAtEnd: wants.length > 5, desc: "这些念头会影响她的动力。醒着、空闲时，她会从能做的事里选一件。" }, wants.length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list ab-mb-3" }, wants.map((w) => {
        const motive = motivesByWant.get(w.id);
        const status = motive?.why || (motive ? motive.motive < (d.actThreshold ?? 0) ? "动力还不够" : "等她空闲时决定" : "没有对应的动作");
        return /* @__PURE__ */ import_react20.default.createElement("div", { key: w.id, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, timeAgo(w.at)), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, w.text, /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-muted ab-small" }, motive ? motive.label + " · " + status : status)), /* @__PURE__ */ import_react20.default.createElement(Btn, { small: true, onClick: () => act("/mind/want/close", { id: w.id }) }, "帮她放下"));
      })) : /* @__PURE__ */ import_react20.default.createElement("p", { className: "ab-muted" }, "现在没什么特别想要的"), (m.needs || []).filter((n) => n.deficit >= 0.05).sort((a, b) => b.deficit - a.deficit).slice(0, 8).map((n) => /* @__PURE__ */ import_react20.default.createElement(Meter, { key: n.id, label: n.name, value: n.deficit, warn: n.deficit >= 0.7 }))), /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-actions", title: "能做的事", desc: "模块交给她的事，什么时候做由她决定：动力 ≈ 觉得能做成 × 有多想要 ÷（1 + 容易分心 × 回报要等多久），再看费不费力、精力和心情。动力没过门槛就犯懒不做。做完按结果学：比预想的开心，下次更想做。" }, (d.motives || []).length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list" }, (d.motives || []).map((x) => {
        const learned = m.learned?.[x.id];
        return /* @__PURE__ */ import_react20.default.createElement("div", { key: x.id, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, "动力 " + x.motive.toFixed(2) + (x.why ? " · " + x.why : "") + (learned ? " · 以前做了 " + learned.runs + " 次，满意度 " + Math.round(learned.expect * 100) + "%" : "")), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, x.label, x.wants.length ? /* @__PURE__ */ import_react20.default.createElement("span", { className: "ab-muted ab-small" }, "  惦记着：" + x.wants.join("、")) : null), /* @__PURE__ */ import_react20.default.createElement(Btn, { small: true, disabled: !x.available || Boolean(busy), onClick: () => act("/mind/act", { id: x.id }, x.id) }, busy === x.id ? "在做…" : "让她现在去"));
      })) : /* @__PURE__ */ import_react20.default.createElement(Empty, { text: "还没有模块交给她事情做" }), (m.log || []).length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react20.default.createElement("b", null, "最近做过的"), /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list" }, (m.log || []).slice(0, 10).map((x, i) => /* @__PURE__ */ import_react20.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, timeAgo(x.at)), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, (x.ok ? "" : "没做成：") + (x.label || "") + (x.summary ? "——" + x.summary : "")))))) : null), /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-outreach", title: "主动找你", desc: "想你了、有事想分享、答应你的事做好了、要申请权限时，她自己决定找不找你。你没回之前她不会追着发；一直没回她会有点失落。勿扰时段和每天上限在「设置 → 动机与行动」里设（默认不设，由她自己拿捏）。" }, socialOutreach ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-small ab-muted ab-mb-2" }, "熟人冷场破冰：" + (socialOutreach.enabled ? `已开启（今日 ${socialOutreach.todayCount} / ${socialOutreach.dailyCap} 次）` : "未开启（可在「心智参数 → 动机与行动」按需开启）")) : null, outreach.pending ? /* @__PURE__ */ import_react20.default.createElement("p", null, "刚找过你，还在等你回：" + (outreach.pending.reason || "")) : null, (outreach.log || []).length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list" }, (outreach.log || []).slice(0, 10).map((x, i) => /* @__PURE__ */ import_react20.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, timeAgo(x.at) + (x.kind === "permission" ? " · 申请权限" : "")), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, x.reason)))) : /* @__PURE__ */ import_react20.default.createElement("p", { className: "ab-muted" }, "还没主动找过你")), /* @__PURE__ */ import_react20.default.createElement(Card, { fold: "mind-grants", title: "权限申请", desc: "她想要一项还没有的权限时会私聊问你，说清楚要什么、为什么。你在 QQ 私聊里回「同意 #编号」或「不同意 #编号」就行（群里有人替你说不算），这里也能批。批过的随时可以收回。" }, pending.length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-list" }, pending.map((r) => /* @__PURE__ */ import_react20.default.createElement("div", { key: r.n, className: "ab-li" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "meta" }, "#" + r.n + " · " + timeAgo(r.at)), /* @__PURE__ */ import_react20.default.createElement("div", { className: "body" }, r.what, r.why ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-muted ab-small" }, "因为：" + r.why) : null), /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-flex ab-gap-1" }, /* @__PURE__ */ import_react20.default.createElement(Btn, { small: true, kind: "primary", onClick: () => act("/mind/permission/decide", { n: r.n, yes: true }) }, "批准"), /* @__PURE__ */ import_react20.default.createElement(Btn, { small: true, onClick: () => act("/mind/permission/decide", { n: r.n, yes: false }) }, "不批"))))) : /* @__PURE__ */ import_react20.default.createElement("p", { className: "ab-muted" }, "没有等你批的"), grantedKeys.length ? /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react20.default.createElement("b", null, "已经批过的"), /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-flex ab-wrap ab-gap-1 ab-mt-2" }, grantedKeys.map((k) => /* @__PURE__ */ import_react20.default.createElement(Btn, { key: k, small: true, onClick: async () => {
        if (await AB_CONFIRM.ask("收回「" + k + "」？", { confirmLabel: "收回" })) await act("/mind/permission/revoke", { key: k });
      } }, k + " ✕")))) : null), /* @__PURE__ */ import_react20.default.createElement("div", { className: "ab-note ab-flex ab-between ab-wrap" }, /* @__PURE__ */ import_react20.default.createElement("span", null, "本地小模型安装与状态已收口到「安全与本地运行 → 本地小模型」" + (d.usage ? `（今日后台用量 ${Math.round((d.usage.tokens || 0) / 1e3)}K token）` : "") + "。"), go ? /* @__PURE__ */ import_react20.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => go("runtime", { subTab: "localModel" }) }, "前往本地小模型 →") : null));
    }

    // client/src/pages/MindNow.tsx
    var import_react21 = __toESM(require("react"), 1);
    function MindNow({ toast }) {
      const [d, setD] = (0, import_react21.useState)(null);
      const [food, setFood] = (0, import_react21.useState)("");
      const [err, setErr] = (0, import_react21.useState)("");
      const load = async (signal) => {
        try {
          const r = await get("/mind/now", { signal });
          if (signal?.aborted || r?.aborted) return;
          if (r && r.ok !== false) {
            setD(r);
            setErr("");
          } else {
            setD(r || null);
            setErr(r?.message || "读不到她的状态");
          }
        } catch (e) {
          if (!signal?.aborted) setErr("连不上插件：" + errMsg(e));
        }
      };
      usePolling(load, 3e4, []);
      if (err) return /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react21.default.createElement(ErrorBlock, { title: "读不到她的状态", message: err, hint: "心智核心会在插件启动后几秒内就绪。", onRetry: () => {
        void load();
      } }));
      if (!d) return /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react21.default.createElement(Skeleton, { kind: "card", label: "正在读她的状态" }), /* @__PURE__ */ import_react21.default.createElement(Skeleton, { kind: "row", rows: 3, label: "正在读她的状态" }));
      if (!d.ok) {
        return /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react21.default.createElement(
          Empty,
          {
            icon: "🧠",
            title: "心智核心没起来",
            text: d.message || "她的身体与心情读不到；去「模块管理」看看心智核心在不在跑。",
            action: "重新读取",
            onAction: () => {
              void load();
            }
          }
        ));
      }
      const b = d.body || {};
      const mood = d.mood || {};
      const act = async (path, body) => {
        const r = await post(path, body || {});
        notify(toast, r);
        void load();
        return r;
      };
      const feed = async () => {
        if (!food.trim()) return toast("填一个吃的");
        const r = await act("/mind/feed", { food: food.trim() });
        if (r.ok) setFood("");
      };
      const deg = (i) => i >= 0.75 ? "很" : i >= 0.45 ? "有些" : "一点";
      const emotions = (d.emotions || []).filter((e) => (e.intensity ?? 0) >= 0.05);
      const bodyState = b.asleep ? "睡着了" : b.groggy ? "刚睡醒" : "醒着";
      const details = [
        ["愉快度", Math.round((mood.v ?? 0) * 100)],
        ["活跃度", Math.round((mood.a ?? 0) * 100)]
      ];
      return /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-now" }, /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-now-lead" }, /* @__PURE__ */ import_react21.default.createElement("section", { className: "ab-now-mood" }, /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-now-heading" }, navIcon(b.asleep ? "moon" : "pulse"), /* @__PURE__ */ import_react21.default.createElement("h1", null, "她现在")), /* @__PURE__ */ import_react21.default.createElement("p", { className: "ab-now-date" }, d.now, b.shift ? " · 时差 " + b.shift + " 小时" : ""), /* @__PURE__ */ import_react21.default.createElement("p", { className: "ab-now-label" }, "当前心情", /* @__PURE__ */ import_react21.default.createElement("strong", null, mood.label)), /* @__PURE__ */ import_react21.default.createElement("dl", { "aria-label": "心情指标，范围为负 100 到正 100" }, details.map(([label, value]) => /* @__PURE__ */ import_react21.default.createElement("div", { key: label }, /* @__PURE__ */ import_react21.default.createElement("dt", null, label), /* @__PURE__ */ import_react21.default.createElement("dd", null, value > 0 ? "+" + value : value))))), /* @__PURE__ */ import_react21.default.createElement("section", { className: "ab-card ab-body-state" }, /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-section-heading" }, /* @__PURE__ */ import_react21.default.createElement("h2", null, "身体状态"), /* @__PURE__ */ import_react21.default.createElement("span", null, bodyState, b.asleep && b.sleepAt ? " · " + timeAgo(b.sleepAt) : "")), /* @__PURE__ */ import_react21.default.createElement(Meter, { compact: true, icon: "bolt", label: "精力", value: b.energy, warn: (b.energy ?? 1) < 0.25 }), /* @__PURE__ */ import_react21.default.createElement(Meter, { compact: true, icon: "moon", label: "困意", value: b.sleepiness, warn: (b.sleepiness ?? 0) >= 0.6 }), d.hunger ? /* @__PURE__ */ import_react21.default.createElement(Meter, { compact: true, icon: "meal", label: "饥饿", value: b.hunger, warn: (b.hunger ?? 0) >= 0.6 }) : /* @__PURE__ */ import_react21.default.createElement("p", { className: "ab-small ab-muted" }, "「会饿」已关闭"), /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-body-foot" }, b.lastSleep ? /* @__PURE__ */ import_react21.default.createElement("span", null, `上一觉 ${b.lastSleep.hours ?? 0} 小时 · 睡眠质量 ${Math.round((b.lastSleep.quality ?? 0) * 100)}%` + (b.lastSleep.wokenBy ? " · 被叫醒" : "")) : null, b.asleep ? /* @__PURE__ */ import_react21.default.createElement(Btn, { small: true, onClick: () => act("/mind/wake") }, "叫醒她") : /* @__PURE__ */ import_react21.default.createElement(Btn, { small: true, onClick: async () => {
        if (await AB_CONFIRM.ask("让她现在去睡？", { confirmLabel: "让她睡" })) await act("/mind/sleepnow");
      } }, "让她睡吧")))), /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-now-detail" }, /* @__PURE__ */ import_react21.default.createElement(Card, { fold: "mind-feelings", title: "此刻的感受（" + emotions.length + " 项）", className: "ab-feelings", collapseAtEnd: emotions.length > 5 }, emotions.length ? /* @__PURE__ */ import_react21.default.createElement("ul", { className: "ab-feeling-list" }, emotions.map((e, i) => /* @__PURE__ */ import_react21.default.createElement("li", { key: i }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "ab-feeling-mark" }, navIcon("pulse")), /* @__PURE__ */ import_react21.default.createElement("div", null, /* @__PURE__ */ import_react21.default.createElement("b", null, deg(e.intensity ?? 0) + e.name), /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-muted ab-small" }, "起于 " + timeAgo(e.at) + (e.targetName ? " · 对" + e.targetName : "") + (e.source === "thought" ? " · 源自念头" : e.source === "deep" ? " · 源自深想" : e.source === "recall" ? " · 回忆唤起" : "") + (e.hidden ? " · 没表现出来" : "")), e.why && !(e.source === "thought" && e.why === "想着想着") ? /* @__PURE__ */ import_react21.default.createElement("p", null, e.why) : null)))) : /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-quiet" }, navIcon("pulse"), /* @__PURE__ */ import_react21.default.createElement("span", null, "此刻没有明显的情绪"))), /* @__PURE__ */ import_react21.default.createElement(Card, { title: "投喂", desc: "虚拟投喂，不涉及任何付款。", className: "ab-feed" }, /* @__PURE__ */ import_react21.default.createElement("div", { className: "ab-feed-form" }, /* @__PURE__ */ import_react21.default.createElement(
        "input",
        {
          className: "ab-input",
          "aria-label": "想投喂的食物",
          placeholder: "例如 奶茶",
          value: food,
          onChange: (e) => setFood(e.target.value),
          onKeyDown: (e) => {
            if (isEnterSubmit(e)) void feed();
          }
        }
      ), /* @__PURE__ */ import_react21.default.createElement(Btn, { kind: "primary", onClick: feed, disabled: !food.trim() }, "投喂")), b.lastMeal ? /* @__PURE__ */ import_react21.default.createElement("p", { className: "ab-small ab-muted" }, "上次吃东西 · ", timeAgo(b.lastMeal.at), b.lastMeal.by === "self" || !b.lastMeal.by ? "，自己吃的" : "，" + (b.lastMeal.by === "qq:" + (d.ownerQQ || "") ? "你" : b.lastMeal.by.replace(/^qq:/, "")) + "喂的", b.lastMeal.food ? "：" + b.lastMeal.food : "") : null, /* @__PURE__ */ import_react21.default.createElement("details", { className: "ab-feed-help" }, /* @__PURE__ */ import_react21.default.createElement("summary", null, "怎么投喂"), /* @__PURE__ */ import_react21.default.createElement("ul", null, /* @__PURE__ */ import_react21.default.createElement("li", null, "在 QQ 里直接说「这块蛋糕给你」，也可以配一张食物图。"), /* @__PURE__ */ import_react21.default.createElement("li", null, "在 QQ 发送 ", /* @__PURE__ */ import_react21.default.createElement("code", null, "/投喂 食物名"), " 或 ", /* @__PURE__ */ import_react21.default.createElement("code", null, "/喂 食物名"), "。"), /* @__PURE__ */ import_react21.default.createElement("li", null, "在这里填食物，点「投喂」。")), /* @__PURE__ */ import_react21.default.createElement("p", null, d.feedOnlyByOwner ? "「只靠管理员投喂」已开启。她饿了会来找你。" : "她饿了也会自己找吃的。")))), (d.history || []).length ? /* @__PURE__ */ import_react21.default.createElement(Card, { fold: "mood-history", title: "最近的情绪变化", className: "ab-emotion-history" }, /* @__PURE__ */ import_react21.default.createElement("ol", null, (d.history || []).slice(0, 15).map((x, i) => /* @__PURE__ */ import_react21.default.createElement("li", { key: i }, /* @__PURE__ */ import_react21.default.createElement("span", null, timeAgo(x.at)), /* @__PURE__ */ import_react21.default.createElement("b", null, deg(x.i ?? x.intensity ?? 0) + x.name), x.why ? /* @__PURE__ */ import_react21.default.createElement("small", null, x.why) : null)))) : null);
    }

    // client/src/pages/Modules.tsx
    var import_react22 = __toESM(require("react"), 1);
    function isSandboxMessage(v) {
      return isRecord(v) && typeof v["token"] === "string" && typeof v["type"] === "string";
    }
    function panelSandboxHtml(token, source, settings, draft) {
      const safe = (v) => JSON.stringify(v ?? null).replace(/</g, "\\u003c");
      const shim = [
        "(function(){",
        "const TOKEN=" + safe(token) + ";",
        "const SOURCE=" + safe(source) + ";",
        "const SETTINGS=" + safe(settings) + ";",
        "const DRAFT=" + safe(draft) + ";",
        "const root=document.getElementById('root');",
        "let seq=0,current=SETTINGS,draft=DRAFT,hooks=[],hookPos=0,effects=[],pending=new Map();",
        "function post(type,payload){parent.postMessage({token:TOKEN,type:type,payload:payload},'*')}",
        "function rpc(type,payload){return new Promise(function(resolve){var id=++seq;pending.set(String(id),resolve);post('rpc',{id:id,type:type,payload:payload})})}",
        "window.addEventListener('message',function(e){var d=e.data;if(!d||d.token!==TOKEN||d.type!=='rpc-result')return;var f=pending.get(String(d.id));if(f){pending.delete(String(d.id));f(d.result)}});",
        "function call(path,body){return rpc('call',{path:path,body:body})}",
        "function save(patch){return rpc('save',{patch:patch})}",
        "function toast(text,kind){post('toast',{text:text,kind:kind})}",
        "function reload(){post('reload')}",
        "function setSettings(patch){draft=Object.assign({},draft,patch||{});post('draft',{patch:patch||{}});render()}",
        "function h(type,props){var children=[];for(var i=2;i<arguments.length;i++)children.push(arguments[i]);return{type:type,props:props||{},children:children}}",
        "function flatten(v,out){if(Array.isArray(v)){v.forEach(function(x){flatten(x,out)})}else if(v!==null&&v!==undefined&&v!==false&&v!==true){out.push(v)}return out}",
        "function mount(v,parent){if(v===null||v===undefined||v===false||v===true)return;if(Array.isArray(v)){v.forEach(function(x){mount(x,parent)});return}if(typeof v==='string'||typeof v==='number'){parent.appendChild(document.createTextNode(String(v)));return}if(typeof v.type==='function'){mount(v.type(Object.assign({},v.props,{children:flatten(v.children,[]).concat(flatten(v.props.children,[]))})),parent);return}var tag=v.type==='Fragment'?'div':String(v.type);var el=document.createElement(tag);var p=v.props||{};Object.keys(p).forEach(function(k){var val=p[k];if(k==='children'||val===null||val===undefined)return;if(k==='className'){el.className=val;return}if(k==='style'&&typeof val==='object'){Object.assign(el.style,val);return}if(k==='value'||k==='checked'||k==='selected'||k==='disabled'||k==='placeholder'||k==='type'||k==='title'){el[k]=val;return}if(k.slice(0,2)==='on'&&typeof val==='function'){var ev=k.slice(2).toLowerCase();el.addEventListener(ev,function(e){if(k==='onChange'&&(e.target.type==='checkbox'||e.target.type==='radio')){val(e.target.checked)}else{val(e)}});return}if(k==='html'){el.innerHTML=val;return}try{el.setAttribute(k,val)}catch(e){}});flatten(v.children,[]).concat(flatten(p.children,[])).forEach(function(c){mount(c,el)});parent.appendChild(el)}",
        "function useState(init){var i=hookPos++;if(!(i in hooks))hooks[i]=typeof init==='function'?init():init;return[hooks[i],function(v){hooks[i]=typeof v==='function'?v(hooks[i]):v;schedule()}]}",
        "function useEffect(fn,deps){var i=hookPos++;var prev=hooks[i];if(!prev||!deps||!prev.deps||deps.some(function(x,j){return x!==prev.deps[j]})){hooks[i]={deps:deps,fn:fn};effects.push(fn)}}",
        "function useMemo(fn,deps){var i=hookPos++;var prev=hooks[i];if(!prev||!deps||!prev.deps||deps.some(function(x,j){return x!==prev.deps[j]})){hooks[i]={deps:deps,value:fn()}}return hooks[i].value}",
        "function useRef(v){var i=hookPos++;if(!(i in hooks))hooks[i]={current:v};return hooks[i]}",
        "function useCallback(fn,deps){return useMemo(function(){return fn},deps)}",
        "function schedule(){if(schedule.pending)return;schedule.pending=true;setTimeout(function(){schedule.pending=false;render()},0)}",
        "function render(){hookPos=0;effects=[];root.innerHTML='';try{var node=C({settings:current,draftSettings:draft,setSettings:setSettings,save:save,toast:toast,reload:reload});mount(node,root);effects.forEach(function(fn){try{fn()}catch(e){console.error(e)}});post('height',{height:document.body.scrollHeight+20})}catch(e){root.textContent='面板出错了：'+String(e&&e.message||e);post('error',{message:String(e&&e.message||e)})}}",
        "var React={createElement:h,Fragment:'div',useState:useState,useEffect:useEffect,useMemo:useMemo,useRef:useRef,useCallback:useCallback};",
        "var ui={Card:function(p){return h('section',{className:'card'},p.title?h('h3',null,p.title):null,p.desc?h('p',{className:'muted'},p.desc):null,p.right?h('div',{className:'right'},p.right):null,p.children)},Btn:function(p){return h('button',{className:'btn '+(p.kind||'')+(p.small?' small':''),disabled:p.disabled,onClick:p.onClick},p.children)},Switch:function(p){return h('input',{type:'checkbox',checked:!!p.value,onChange:p.onChange})},Row:function(p){return h('div',{className:'row'},p.label?h('label',null,p.label):null,h('div',null,p.children))},Empty:function(p){return h('div',{className:'empty'},p.text||'暂无')},Select:function(p){return h('select',{value:p.value,onChange:function(e){p.onChange&&p.onChange(e.target.value)}}, (p.options||[]).map(function(o){var v=typeof o==='string'?o:o.value;var l=typeof o==='string'?o:o.label;return h('option',{value:v,key:v,selected:String(v)===String(p.value)},l)}))},Seg:function(p){return h('div',{className:'seg'},p.children)},Range:function(p){return h('input',{type:'range',min:p.min,max:p.max,step:p.step,value:p.value,onChange:function(e){p.onChange&&p.onChange(Number(e.target.value))}})}};",
        "var C;try{C=new Function('React','h','ui','call','save','toast','reload','settings','draftSettings','setSettings',SOURCE)(React,h,ui,call,save,toast,reload,current,draft,setSettings);if(typeof C!=='function')throw new Error('panel.js 最后要 return 一个组件（函数）')}catch(e){root.textContent='面板加载失败：'+String(e&&e.message||e);post('error',{message:String(e&&e.message||e)});throw e}",
        "render();post('ready',{});",
        "})();"
      ].join("\n");
      return '<!doctype html><html><head><meta charset="utf-8"><style>body{font:13px/1.5 system-ui,sans-serif;margin:0;padding:8px;color:#ddd;background:transparent}.card{border:1px solid #333;border-radius:8px;padding:10px;margin:8px 0}.muted{color:#999;font-size:12px}.btn{border:1px solid #444;background:#222;color:#eee;border-radius:6px;padding:4px 10px;cursor:pointer}.btn.primary{background:#3b6ea8}.btn.small{padding:2px 7px;font-size:12px}.row{display:flex;gap:8px;align-items:center;margin:6px 0}.row>label{min-width:90px;color:#aaa}.right{float:right}.empty{color:#888;padding:12px}.seg{display:flex;gap:4px}select,input{background:#1c1c1c;color:#eee;border:1px solid #444;border-radius:4px;padding:3px}</style></head><body><div id="root"></div><script>' + shim + "<\/script></body></html>";
    }
    var PanelBoundary = class extends import_react22.default.Component {
      constructor(p) {
        super(p);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      render() {
        if (!this.state.error) return this.props.children;
        const err = this.state.error;
        return /* @__PURE__ */ import_react22.default.createElement(
          ErrorBlock,
          {
            title: "这个模块的面板出错了",
            message: errMsg(err),
            hint: "只影响这个模块；右侧「模块管理」里能看到它的报错记录，也可以临时关掉它。",
            onRetry: () => this.setState({ error: null })
          }
        );
      }
    };
    function ExtPanel({ m, settings, draftSettings, setSettings, toast, reload }) {
      const [src, setSrc] = (0, import_react22.useState)(null);
      const [err, setErr] = (0, import_react22.useState)("");
      const [height, setHeight] = (0, import_react22.useState)(160);
      const frame = (0, import_react22.useRef)(null);
      const token = (0, import_react22.useMemo)(() => "panel-" + m.id + "-" + Date.now() + "-" + Math.random().toString(36).slice(2), [m.id, m.startedAt]);
      (0, import_react22.useEffect)(() => {
        let alive = true;
        fetch(API + "/modules/panel?id=" + encodeURIComponent(m.id) + "&t=" + Date.now(), { cache: "no-store" }).then((r) => r.ok ? r.text() : Promise.reject(new Error("读不到 panel.js"))).then((text) => {
          if (alive) setSrc(text);
        }).catch((e) => {
          if (alive) setErr(errMsg(e));
        });
        return () => {
          alive = false;
        };
      }, [m.id, m.startedAt]);
      const doc = (0, import_react22.useMemo)(
        () => src ? panelSandboxHtml(token, src, settings, draftSettings) : "",
        [token, src, JSON.stringify(settings), JSON.stringify(draftSettings)]
      );
      (0, import_react22.useEffect)(() => {
        const base = m.routesAtRoot ? "" : "/ext/" + m.id;
        const allowedRootRoutes = m.routesAtRoot ? new Set(Array.isArray(m.routes) ? m.routes : []) : null;
        const onMessage = async (event) => {
          if (event.origin !== "null") return;
          if (!frame.current || event.source !== frame.current.contentWindow) return;
          const data = event.data;
          if (!isSandboxMessage(data) || data.token !== token) return;
          const rawPayload = isRecord(data.payload) ? data.payload : null;
          if (data.type === "rpc" && rawPayload && rawPayload["id"] !== void 0) {
            let result = null;
            try {
              const rpcType = typeof rawPayload["type"] === "string" ? rawPayload["type"] : "";
              const rpcArgs = isRecord(rawPayload["payload"]) ? rawPayload["payload"] : {};
              if (rpcType === "call") {
                const p = String(rpcArgs["path"] || "");
                let decoded = p;
                try {
                  decoded = decodeURIComponent(p);
                } catch {
                }
                if (!p.startsWith("/") || p.startsWith("//") || decoded.includes("..") || decoded.includes("\\") || decoded.includes("://")) {
                  throw new Error("panel 接口路径不合法");
                }
                const u = new URL(p, "http://localhost");
                if (u.origin !== "http://localhost") throw new Error("panel 接口路径不合法");
                if (allowedRootRoutes && !allowedRootRoutes.has(u.pathname)) {
                  throw new Error("panel 接口路径不合法");
                }
                const safePath = u.pathname + u.search;
                result = rpcArgs["body"] === void 0 ? await get(base + safePath) : await post(base + safePath, rpcArgs["body"]);
              } else if (rpcType === "save") {
                result = await post("/save", { ext: { [m.id]: rpcArgs["patch"] } });
              }
            } catch (error) {
              result = { ok: false, message: errMsg(error) };
            }
            frame.current.contentWindow?.postMessage({ token, type: "rpc-result", id: rawPayload["id"], result }, "*");
          } else if (data.type === "draft") {
            const rawPatch = rawPayload?.["patch"];
            setSettings?.(isRecord(rawPatch) ? rawPatch : {});
          } else if (data.type === "toast") {
            const kind = rawPayload?.["kind"] === "err" ? "err" : "ok";
            toast?.(rawPayload?.["text"] || "", kind);
          } else if (data.type === "height") {
            setHeight(Math.max(80, Math.min(2e3, Number(rawPayload?.["height"]) || 160)));
          } else if (data.type === "reload") {
            reload?.();
          } else if (data.type === "error") {
            const msg = rawPayload?.["message"];
            setErr(typeof msg === "string" && msg ? msg : "panel.js 出错");
          }
        };
        window.addEventListener("message", onMessage);
        return () => window.removeEventListener("message", onMessage);
      }, [token, m.id, m.startedAt, m.routesAtRoot, toast, reload]);
      if (err) return /* @__PURE__ */ import_react22.default.createElement(ErrorBlock, { title: "面板加载失败", message: err, hint: "模块的 panel.js 没读出来；它自己的功能可能仍然正常。" });
      if (!src) return /* @__PURE__ */ import_react22.default.createElement(Skeleton, { kind: "card", label: "正在加载模块面板" });
      return /* @__PURE__ */ import_react22.default.createElement(PanelBoundary, null, /* @__PURE__ */ import_react22.default.createElement(
        "iframe",
        {
          ref: frame,
          sandbox: "allow-scripts",
          srcDoc: doc,
          title: m.name || m.id,
          className: "ab-panel-iframe",
          style: { height }
        }
      ));
    }
    function ExtPage({ st, draft, setDraft, toast, reload, mod, embedded }) {
      const m = mod ? (st.modules || []).find((x) => x.id === mod) : void 0;
      const f = useField(draft, setDraft);
      if (!m) return /* @__PURE__ */ import_react22.default.createElement(Empty, { icon: "🧩", text: "这个模块没在跑了" });
      const base = "ext." + m.id + ".";
      const settings = { ...m.defaults, ...st.config.ext?.[m.id] };
      const draftSettings = { ...m.defaults, ...draft.ext?.[m.id] };
      const setSettings = (patch) => setDraft((previous) => ({
        ...previous,
        ext: { ...previous.ext, [m.id]: { ...(previous.ext || {})[m.id], ...patch } }
      }));
      const field = (s) => {
        const p = base + s.key;
        if (s.type === "switch") return f.sw(p);
        if (s.type === "number") return f.num(p, { min: s.min, max: s.max, step: s.step });
        if (s.type === "select") return f.select(p, (s.options || []).map((o) => typeof o === "string" ? { value: o, label: o } : { value: String(o.value), label: o.label }));
        if (s.type === "textarea") {
          return /* @__PURE__ */ import_react22.default.createElement(
            "textarea",
            {
              className: "ab-textarea",
              value: String(getPath(draft, p) ?? ""),
              placeholder: s.placeholder,
              onChange: (e) => setDraft(setPath(draft, p, e.target.value))
            }
          );
        }
        if (s.type === "password") return f.secret(p, { fallback: s.placeholder || "" });
        return f.text(p, { placeholder: s.placeholder });
      };
      return /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-grid" }, (m.settings || []).length || (m.errors || []).length || !m.panel ? /* @__PURE__ */ import_react22.default.createElement(
        Card,
        {
          title: m.name,
          desc: m.description,
          right: /* @__PURE__ */ import_react22.default.createElement("span", { className: "ab-badge mine" }, embedded ? "扩展模块 · " + m.id : m.id)
        },
        (m.settings || []).map((s) => /* @__PURE__ */ import_react22.default.createElement(Row, { key: s.key, label: s.label || s.key, hint: s.hint }, field(s))),
        (m.settings || []).length ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-small ab-muted" }, "改完点下面的「保存设置」。") : null,
        (m.errors || []).length ? /* @__PURE__ */ import_react22.default.createElement("details", { className: "ab-param-details ab-mt-2" }, /* @__PURE__ */ import_react22.default.createElement("summary", null, "最近 " + (m.errors || []).length + " 条报错"), /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-list" }, (m.errors || []).slice(0, 5).map((e, i) => {
          const at = typeof e !== "string" ? e.at : void 0;
          const msg = typeof e === "string" ? e : e.message || "";
          return /* @__PURE__ */ import_react22.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react22.default.createElement("div", { className: "meta" }, at ? new Date(at).toLocaleString("zh-CN") : ""), /* @__PURE__ */ import_react22.default.createElement("div", { className: "body" }, msg.slice(0, 400)));
        }))) : null
      ) : null, m.panel ? /* @__PURE__ */ import_react22.default.createElement(ExtPanel, { m, settings, draftSettings, setSettings, toast, reload }) : null);
    }
    var MOD_STATE = (m) => {
      if (m.safeSkipped) return { cls: "dim", text: "安全模式，没加载" };
      if (!m.enabled) return { cls: "dim", text: "关着" };
      if (m.running === "user" && m.builtin) return { cls: "mine", text: "用的是你的版本" };
      if (m.running === "user") return { cls: "mine", text: "在跑" };
      if (m.running === "builtin" && m.fallback) return { cls: "warn", text: "你的版本没加载成功，先用内置的" };
      if (m.running === "builtin") return { cls: "", text: "在跑" };
      return { cls: "err", text: m.error ? "没加载成功" : "没在跑" };
    };
    function ModuleRow({ m, draft, setModules, toast, reload }) {
      const s = MOD_STATE(m);
      const [open, setOpen] = (0, import_react22.useState)(false);
      const setMod = async (patch) => {
        const prev = draft.modules?.[m.id];
        const prevObj = typeof prev === "object" && prev !== null ? prev : {};
        const r = await post("/save", { modules: { [m.id]: { ...prevObj, ...patch } } });
        if (r.ok === false) return toast(r.message, "err");
        toast(patch.enabled === false ? `「${m.name}」关掉了` : patch.enabled ? `「${m.name}」打开了` : "好了", "ok");
        if (r.modules) setModules(r.modules);
        reload();
      };
      const act = async (path, body, okMsg) => {
        const r = await post(path, body);
        toast(r.message || okMsg, r.ok === false ? "err" : "ok");
        if (r.list) setModules(r.list);
        if (r.prompt && r.ok) copy(r.prompt, toast);
        reload();
        return r;
      };
      const what = [
        (m.tools || []).length ? "工具：" + (m.tools || []).join("、") : "",
        (m.commands || []).length ? "命令：" + (m.commands || []).map((c) => "/" + c).join(" ") : ""
      ].filter(Boolean).join("　");
      const normalizedErrors = (m.errors || []).map((e) => typeof e === "string" ? { message: e } : { at: e.at, label: e.label, message: e.message || "" });
      const errs = [
        ...m.error ? [{ label: "加载", message: m.error }] : [],
        ...normalizedErrors
      ];
      return /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-mod" }, /* @__PURE__ */ import_react22.default.createElement("div", { className: "main" }, /* @__PURE__ */ import_react22.default.createElement("div", { className: "nm" }, m.name, /* @__PURE__ */ import_react22.default.createElement("code", null, m.id), /* @__PURE__ */ import_react22.default.createElement("span", { className: cx("ab-badge", s.cls) }, s.text), m.outdated ? /* @__PURE__ */ import_react22.default.createElement("span", { className: "ab-badge warn", title: "你复制 / 替换时内置的是 " + (m.forkedFrom || "") + "，现在是 " + (m.builtinVersion || "") }, "内置版本更新了") : null), m.description ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ds" }, m.description) : null, what ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "what" }, what) : null, errs.length ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-note err ab-mt-2" }, /* @__PURE__ */ import_react22.default.createElement("button", { type: "button", className: "ab-link ab-mod-err", onClick: () => setOpen(!open) }, (open ? "▾ " : "▸ ") + errs.length + " 条报错：" + String(errs[0]?.message || "").split("\n")[0]?.slice(0, 120)), open ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-code" }, errs.map((e) => (e.at ? new Date(e.at).toLocaleTimeString() + " " : "") + (e.label || "") + "：" + (e.message || "")).join("\n\n")) : null) : null, /* @__PURE__ */ import_react22.default.createElement("div", { className: "acts" }, m.builtin && !m.hasUser ? /* @__PURE__ */ import_react22.default.createElement(
        Btn,
        {
          small: true,
          onClick: () => act("/modules/fork", { id: m.id }, "复制好了"),
          title: "把这个内置模块的源码复制到 modules/" + m.id + "/，改了就替换内置的"
        },
        "复制一份来改"
      ) : null, m.hasUser ? /* @__PURE__ */ import_react22.default.createElement(Btn, { small: true, onClick: () => post("/modules/open?id=" + encodeURIComponent(m.id)).then((r) => toast(r.message)) }, "打开文件夹") : null, m.hasUser ? /* @__PURE__ */ import_react22.default.createElement(
        Btn,
        {
          small: true,
          onClick: () => get("/modules/prompt?id=" + encodeURIComponent(m.id)).then((r) => copy(r.prompt || "", toast, "修改提示词复制好了，粘给 DSH，把【】里那句换成你想要的"))
        },
        "复制给 DSH"
      ) : null, m.hasUser && !m.safeSkipped ? /* @__PURE__ */ import_react22.default.createElement(Btn, { small: true, onClick: () => act("/modules/reload", { id: m.id }, "重新加载好了") }, "重新加载") : null)), /* @__PURE__ */ import_react22.default.createElement("div", { className: "side" }, /* @__PURE__ */ import_react22.default.createElement(Switch, { on: Boolean(m.enabled), onChange: (v) => setMod({ enabled: v }), title: m.enabled ? "关掉这个模块" : "打开这个模块" }), m.builtin && m.hasUser ? /* @__PURE__ */ import_react22.default.createElement("label", { className: "ab-small ab-muted ab-checkline" }, "用内置的", /* @__PURE__ */ import_react22.default.createElement(Switch, { on: Boolean(m.useBuiltin), onChange: (v) => setMod({ useBuiltin: v }) })) : null));
    }
    function Simulate({ toast }) {
      const [as, setAs] = (0, import_react22.useState)("owner");
      const [kind, setKind] = (0, import_react22.useState)("private");
      const [text, setText] = (0, import_react22.useState)("");
      const [reply, setReply] = (0, import_react22.useState)("");
      const [out, setOut] = (0, import_react22.useState)(null);
      const [tools, setTools] = (0, import_react22.useState)([]);
      const [tool, setTool] = (0, import_react22.useState)("");
      const [args, setArgs] = (0, import_react22.useState)("{}");
      const [tout, setTout] = (0, import_react22.useState)(null);
      (0, import_react22.useEffect)(() => {
        void get("/modules/tools?as=" + as + "&kind=" + kind).then((r) => {
          const l = r.list || [];
          setTools(l);
          if (!l.some((t) => t.name === tool)) setTool(l[0] ? l[0].name : "");
        });
      }, [as, kind]);
      const cur = tools.find((t) => t.name === tool);
      const run = async () => {
        const r = await post("/modules/simulate", { as, kind, text, reply });
        if (r.ok === false) return toast(r.message, "err");
        setOut(r);
      };
      const call = async () => {
        let a;
        try {
          a = JSON.parse(args || "{}");
        } catch {
          return toast('参数要是 JSON，比如 {"city":"北京"}', "err");
        }
        const r = await post("/modules/tool", { as, kind, name: tool, args: a });
        if (r.ok === false) return toast(r.message, "err");
        setTout(r);
      };
      const sentList = (sent) => sent && sent.length ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-code" }, sent.map((s) => "→ " + s.chatId + "：" + s.text).join("\n")) : /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-small ab-muted ab-mt-2" }, "没有发出任何消息");
      return /* @__PURE__ */ import_react22.default.createElement(
        Card,
        {
          fold: "modules-simulate",
          title: "模拟测试",
          desc: "不用上 QQ 就能试模块：这里发出去的消息只截下来显示，不会真发到 QQ。（模块直接调 api.onebot 的操作，比如禁言、发空间，是真的会执行的；会改设置的内置命令不执行。）"
        },
        /* @__PURE__ */ import_react22.default.createElement(Row, { label: "假装是", hint: "谁在说话、在哪儿说" }, /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react22.default.createElement(Seg, { value: as, options: [{ value: "owner", label: "管理员" }, { value: "other", label: "别人" }], onChange: setAs }), /* @__PURE__ */ import_react22.default.createElement(Seg, { value: kind, options: [{ value: "private", label: "私聊" }, { value: "group", label: "群聊" }], onChange: setKind }))),
        /* @__PURE__ */ import_react22.default.createElement(Row, { label: "发一条消息", hint: "看哪个模块接管、命令回什么（/开头是命令）" }, /* @__PURE__ */ import_react22.default.createElement("input", { className: "ab-input", value: text, placeholder: "比如：早安，或 /weather 北京", onChange: (e) => setText(e.target.value) })),
        /* @__PURE__ */ import_react22.default.createElement(Row, { label: "ta的回复", hint: "可选：假设ta这样回，看经过各个模块改写后最后发出去什么（可以用 ||| 分条、<voice>…</voice>）" }, /* @__PURE__ */ import_react22.default.createElement("input", { className: "ab-input", value: reply, placeholder: "比如：早呀|||今天也要加油", onChange: (e) => setReply(e.target.value) })),
        /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react22.default.createElement(Btn, { kind: "primary", small: true, disabled: !text.trim() && !reply.trim(), onClick: run }, "模拟")),
        out ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-mt-2" }, (out.steps || []).map((s, i) => /* @__PURE__ */ import_react22.default.createElement("div", { key: i, className: "ab-small" }, "· " + s)), sentList(out.sent || [])) : null,
        /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-section-title" }, "调用工具"),
        tools.length ? /* @__PURE__ */ import_react22.default.createElement("div", null, /* @__PURE__ */ import_react22.default.createElement(Row, { label: "工具", hint: cur ? cur.description : "" }, /* @__PURE__ */ import_react22.default.createElement(
          Select,
          {
            value: tool,
            options: tools.map((t) => ({ value: t.name, label: t.name })),
            onChange: (v) => {
              setTool(v);
              setArgs("{}");
              setTout(null);
            }
          }
        )), cur && cur.parameters && Object.keys(cur.parameters.properties || {}).length ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-small ab-muted ab-mb-2" }, "参数：" + Object.entries(cur.parameters.properties || {}).map(([k, v]) => k + (v.description ? "（" + v.description + "）" : "")).join("；")) : null, /* @__PURE__ */ import_react22.default.createElement(
          "textarea",
          {
            className: "ab-textarea ab-textarea-mono",
            value: args,
            onChange: (e) => setArgs(e.target.value)
          }
        ), /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-flex ab-mt-2" }, /* @__PURE__ */ import_react22.default.createElement(Btn, { small: true, onClick: call, disabled: !tool }, "调用")), tout ? /* @__PURE__ */ import_react22.default.createElement("div", null, /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-code" }, JSON.stringify(tout.result, null, 2)), sentList(tout.sent || [])) : null) : /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-small ab-muted" }, "这个场合没有工具")
      );
    }
    function Modules({ st, draft, toast, reload, go }) {
      const [data, setData] = (0, import_react22.useState)(null);
      const [newId, setNewId] = (0, import_react22.useState)("");
      const [newName, setNewName] = (0, import_react22.useState)("");
      const [loadErr, setLoadErr] = (0, import_react22.useState)("");
      const load = () => get("/modules").then((r) => {
        if (r && r.ok !== false) {
          setData(r);
          setLoadErr("");
        } else setLoadErr(r?.message || "读不到模块列表");
      }).catch((e) => setLoadErr("连不上插件：" + errMsg(e)));
      (0, import_react22.useEffect)(() => {
        void load();
      }, []);
      (0, import_react22.useEffect)(() => {
        if (data && st.modules) setData((d) => ({ ...d, list: st.modules }));
      }, [JSON.stringify(st.modules)]);
      const setModules = (list2) => list2 && setData((d) => ({ ...d, list: list2 }));
      if (loadErr) return /* @__PURE__ */ import_react22.default.createElement(ErrorBlock, { title: "读不到模块列表", message: loadErr, onRetry: load });
      if (!data) return /* @__PURE__ */ import_react22.default.createElement(Skeleton, { kind: "card", label: "正在读模块列表" });
      const list = data.list || [];
      const platformFeatures = list.filter((m) => m.platformFeature);
      const builtin = list.filter((m) => m.builtin && !m.platformFeature);
      const mine = list.filter((m) => !m.builtin && !m.community);
      const fromCommunity = list.filter((m) => m.community);
      const props = { draft, setModules, toast, reload: () => {
        reload();
        void load();
      } };
      const create = async () => {
        const r = await post("/modules/create", { id: newId.trim(), name: newName.trim() });
        if (!r.ok) return toast(r.message, "err");
        setNewId("");
        setNewName("");
        if (r.list) setModules(r.list);
        copy(r.prompt || "", toast, "建好了，修改提示词已复制，粘给 DSH 让它帮你写");
        reload();
      };
      return /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react22.default.createElement(
        Card,
        {
          title: "已安装",
          right: /* @__PURE__ */ import_react22.default.createElement(Btn, { small: true, kind: "primary", onClick: () => go("extensions", { subTab: "market" }) }, "逛模块库"),
          desc: "ta的每项本事都是一个模块：能单独关掉；能复制一份来改，改了就替换内置的；也能自己写新模块，让ta学会你想要的任何事。自己写的东西放在下面这个文件夹，插件升级不会动；改完保存几秒内自动生效，不用重启。不会写代码？点「复制给 DSH」，粘给 DSH，说你想要什么。"
        },
        /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react22.default.createElement("code", { className: "ab-small ab-code-path" }, data.dir), /* @__PURE__ */ import_react22.default.createElement(Btn, { small: true, onClick: () => post("/modules/open").then((r) => toast(r.message)) }, "打开文件夹"), /* @__PURE__ */ import_react22.default.createElement(Btn, { small: true, onClick: () => copy(data.prompt || "", toast, "修改提示词复制好了，粘给 DSH，把【】里那句换成你想要的") }, "复制给 DSH"), /* @__PURE__ */ import_react22.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
          const r = await post("/modules/reload", {});
          if (r.list) setModules(r.list);
          toast(r.message);
        } }, "重新检查")),
        /* @__PURE__ */ import_react22.default.createElement(Row, { label: "安全模式", hint: "打开后你写的模块一个都不加载，内置的全部恢复。出了问题先开它，看是不是你的模块引起的。" }, /* @__PURE__ */ import_react22.default.createElement(
          Switch,
          {
            on: st.config.safeMode,
            onChange: async (v) => {
              const r = await post("/save", { safeMode: v });
              toast(v ? "安全模式开了：只跑内置模块" : "安全模式关了", "ok");
              if (r.modules) setModules(r.modules);
              reload();
            }
          }
        )),
        st.config.safeMode ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-note warn" }, "安全模式开着：你写的模块现在都没加载。") : null
      ), fromCommunity.length ? /* @__PURE__ */ import_react22.default.createElement(Card, { title: "从市场装的（" + fromCommunity.length + "）" }, /* @__PURE__ */ import_react22.default.createElement("div", null, fromCommunity.map((m) => /* @__PURE__ */ import_react22.default.createElement(ModuleRow, { key: m.id, m, ...props })))) : null, mine.length ? /* @__PURE__ */ import_react22.default.createElement(Card, { title: "自己写的（" + mine.length + "）" }, /* @__PURE__ */ import_react22.default.createElement("div", null, mine.map((m) => /* @__PURE__ */ import_react22.default.createElement(ModuleRow, { key: m.id, m, ...props })))) : null, platformFeatures.length ? /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-note ab-mb-1" }, "QQ 平台功能（群管、联系人、资料、空间日记、语音、基础 QQ 工具）随 QQ 连接加载，不再作为通用模块显示；相关开关在 QQ 页面。") : null, /* @__PURE__ */ import_react22.default.createElement(
        Card,
        {
          title: "内置模块（" + builtin.length + "）",
          desc: "关掉的模块：ta就没有这项本事，相关的标签页也会藏起来。连接、权限、人格、聊天这些是核心，不能关。"
        },
        /* @__PURE__ */ import_react22.default.createElement("div", null, builtin.map((m) => /* @__PURE__ */ import_react22.default.createElement(ModuleRow, { key: m.id, m, ...props })))
      ), /* @__PURE__ */ import_react22.default.createElement("details", { className: "ab-card" }, /* @__PURE__ */ import_react22.default.createElement("summary", { className: "ab-details-summary" }, "写模块的工具"), /* @__PURE__ */ import_react22.default.createElement("p", { className: "ab-desc ab-mt-2" }, "自己写模块或排查问题时才用得上。"), /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react22.default.createElement(
        Card,
        {
          fold: "modules-create",
          title: "新建一个模块",
          desc: "从模板建一个能直接跑的例子（关键词自动回复 + 一个命令 + 一个工具），在它上面改。id 用小写英文，比如 weather。想改内置的本事，用下面内置模块那一行的「复制一份来改」。"
        },
        /* @__PURE__ */ import_react22.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react22.default.createElement("input", { className: "ab-input ab-input-mid", placeholder: "id，如 weather", value: newId, onChange: (e) => setNewId(e.target.value.toLowerCase()) }), /* @__PURE__ */ import_react22.default.createElement("input", { className: "ab-input", placeholder: "名字，如 查天气", value: newName, onChange: (e) => setNewName(e.target.value) }), /* @__PURE__ */ import_react22.default.createElement(Btn, { kind: "primary", small: true, disabled: !newId.trim(), onClick: create }, "新建"))
      ), /* @__PURE__ */ import_react22.default.createElement(Simulate, { toast }))));
    }

    // client/src/pages/Mood.tsx
    var import_react23 = __toESM(require("react"), 1);
    function MindMemory({ toast, privacy }) {
      const [state2, setState] = (0, import_react23.useState)(null);
      const [items, setItems] = (0, import_react23.useState)(null);
      const [q, setQ] = (0, import_react23.useState)("");
      const [status, setStatus] = (0, import_react23.useState)("live");
      const [kind, setKind] = (0, import_react23.useState)("");
      const [sleeping, setSleeping] = (0, import_react23.useState)(false);
      const [next, setNext] = (0, import_react23.useState)(null);
      const [loading, setLoading] = (0, import_react23.useState)(false);
      const [error, setError] = (0, import_react23.useState)("");
      const [sources, setSources] = (0, import_react23.useState)([]);
      const [relation, setRelation] = (0, import_react23.useState)(null);
      const [share, setShare] = (0, import_react23.useState)(null);
      const [sharing, setSharing] = (0, import_react23.useState)(false);
      const pageTicket = (0, import_react23.useRef)(0);
      const relatedTicket = (0, import_react23.useRef)(0);
      const sourceLabel = (id) => id === "qq" ? "QQ" : id || "未标平台";
      const load = async (offset = 0) => {
        const ticket = ++pageTicket.current;
        setLoading(true);
        setError("");
        const r = await get("/mind/memories?status=" + status + "&kind=" + encodeURIComponent(kind) + "&q=" + encodeURIComponent(q) + "&limit=40&offset=" + offset);
        if (ticket !== pageTicket.current) return;
        setLoading(false);
        if (!r.ok) {
          setError(r.message || "记忆读取失败");
          return;
        }
        const nextItems = r.items || [];
        setItems((old) => offset ? [...old || [], ...nextItems.filter((item) => !old?.some((x) => x.id === item.id))] : nextItems);
        if (!offset) setSources(r.sources || []);
        setNext(r.next ?? null);
      };
      const toggleRelated = async (id) => {
        const ticket = ++relatedTicket.current;
        if (relation?.id === id) {
          setRelation(null);
          return;
        }
        setRelation({ id, loading: true });
        const r = await get("/mind/memory/related?id=" + encodeURIComponent(id));
        if (ticket === relatedTicket.current) setRelation({ id, items: r.items || [], error: r.ok ? "" : r.message || "关联读取失败" });
      };
      const loadState = () => get("/mind/state").then(setState);
      (0, import_react23.useEffect)(() => {
        void loadState();
      }, []);
      (0, import_react23.useEffect)(() => {
        setItems(null);
        setNext(null);
        setRelation(null);
        setSources([]);
        const timer2 = setTimeout(() => {
          void load();
        }, 250);
        return () => {
          clearTimeout(timer2);
          pageTicket.current++;
          relatedTicket.current++;
        };
      }, [q, status, kind]);
      const confirm = useConfirm();
      if (state2 && !state2.ok) {
        return /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react23.default.createElement(
          Empty,
          {
            icon: "🧠",
            title: "心智核心没起来",
            text: state2.message || "记忆库读不到；去「模块管理」看看心智核心在不在跑。",
            action: "去模块管理",
            onAction: () => {
              try {
                location.assign("#modules");
              } catch {
              }
            }
          }
        ));
      }
      const counts = state2?.status?.counts || {};
      const mem2 = counts.memory || {};
      const usage = state2?.usage;
      const act = async (path, id, ask) => {
        if (ask && !await confirm.ask(ask, { confirmLabel: "继续" })) return;
        const r = await post(path, { id });
        notify(toast, r);
        relatedTicket.current++;
        setRelation(null);
        void load();
        void loadState();
      };
      const sleepNow = async () => {
        if (!await confirm.ask("现在就让她睡一觉整理记忆？", { hint: "会调用模型、花 token（按睡觉整理的思考深度），一般几十秒到几分钟。", confirmLabel: "让她睡" })) return;
        setSleeping(true);
        const r = await post("/mind/sleep", {});
        setSleeping(false);
        notify(toast, r, "整理完了");
        void load();
        void loadState();
      };
      const last = state2?.sleep;
      const saveShare = async () => {
        if (!share) return;
        setSharing(true);
        try {
          const r = await post("/mind/memory/share", { ...share, audience: share.kind + ":" + share.target.trim() });
          toast(r.message);
          if (r.ok) {
            setShare(null);
            void load();
          }
        } finally {
          setSharing(false);
        }
      };
      return /* @__PURE__ */ import_react23.default.createElement(import_react23.Fragment, null, /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-memory-head" }, /* @__PURE__ */ import_react23.default.createElement(Card, { title: "记忆概况", className: "ab-memory-summary" }, /* @__PURE__ */ import_react23.default.createElement("dl", { className: "ab-metrics ab-memory-totals" }, [
        ["记得的经历", state2?.ok ? mem2.live ?? 0 : "—"],
        ["已淡忘的经历", state2?.ok ? mem2.archived ?? 0 : "—"],
        ["看到和说过的原话", counts.perception ?? "—"],
        ["今日后台用量", usage ? fmtTokens(usage.tokens) : "—"]
      ].map(([label, value]) => /* @__PURE__ */ import_react23.default.createElement("div", { key: String(label), className: "ab-metric" }, /* @__PURE__ */ import_react23.default.createElement("dt", null, label), /* @__PURE__ */ import_react23.default.createElement("dd", null, value)))), /* @__PURE__ */ import_react23.default.createElement(
        Row,
        {
          label: "上次睡觉整理",
          hint: last ? mindDay(last.at || 0) + (last.report ? " · " + Object.entries(last.report).map(([k, v]) => k + "：" + (typeof v === "object" && v ? JSON.stringify(v) : v)).join("，").slice(0, 200) : "") : "还没整理过"
        },
        /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, onClick: sleepNow, disabled: sleeping }, sleeping ? "正在整理…" : "现在整理一次")
      ), state2?.pending ? /* @__PURE__ */ import_react23.default.createElement("p", { className: "ab-muted ab-small" }, state2.pending + " 个聊天有还没记下的新消息（停下几分钟后自动记）") : null, state2?.deferredThoughts ? /* @__PURE__ */ import_react23.default.createElement("p", { className: "ab-muted ab-small" }, state2.deferredThoughts + " 件事排到后面的日子继续想。") : null, state2?.status?.recovered ? /* @__PURE__ */ import_react23.default.createElement("p", { className: "ab-note warn" }, "数据库曾损坏，已从完好的快照恢复。快照之后的部分数据可能需要补回。") : null), privacy), /* @__PURE__ */ import_react23.default.createElement(Card, { fold: "memory-entries", title: "她记得的事", collapseAtEnd: (items?.length || 0) > 5 }, /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-flex ab-gap-2 ab-mb-3 ab-wrap" }, /* @__PURE__ */ import_react23.default.createElement("input", { className: "ab-input ab-grow-sm", placeholder: "按字找（大意、细节、原始记录）", value: q, onChange: (e) => setQ(e.target.value) }), /* @__PURE__ */ import_react23.default.createElement(Seg, { value: status, onChange: setStatus, options: [{ value: "live", label: "记得的" }, { value: "archived", label: "想不起来的" }] }), /* @__PURE__ */ import_react23.default.createElement(Select, { value: kind, onChange: setKind, options: [{ value: "", label: "全部种类" }, ...Object.entries(MIND_KIND).map(([value, label]) => ({ value, label }))] })), sources.length ? /* @__PURE__ */ import_react23.default.createElement("p", { className: "ab-muted ab-small" }, "来源分布 · " + sources.map((s) => sourceLabel(s.platform) + " " + s.count).join(" · ")) : null, error ? /* @__PURE__ */ import_react23.default.createElement("p", { className: "ab-muted" }, error) : null, error ? /* @__PURE__ */ import_react23.default.createElement(ErrorBlock, { title: "读不到记忆", message: error, onRetry: () => load() }) : !items ? /* @__PURE__ */ import_react23.default.createElement(Skeleton, { kind: "row", rows: 5, label: "正在读记忆" }) : !items.length ? /* @__PURE__ */ import_react23.default.createElement(
        Empty,
        {
          icon: q ? "🔍" : "🌱",
          title: q ? "没有匹配的记忆" : status === "archived" ? "暂时没有淡忘的经历" : "还没有记下的经历",
          text: q ? "换个词试试，或者把筛选切到「全部状态」。" : "她会在聊天和睡觉整理时自己记；也可以在这一页手动添加一条。",
          action: q ? "清空搜索" : void 0,
          onAction: q ? () => {
            setQ("");
          } : void 0
        }
      ) : /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-list" }, items.map((m) => /* @__PURE__ */ import_react23.default.createElement("div", { key: m.id, className: "ab-li" }, /* @__PURE__ */ import_react23.default.createElement("div", { className: "meta" }, mindDay(m.at), " · ", sourceLabel(m.platform), " · ", MIND_KIND[m.kind || ""] || m.kind || "", " · ", MIND_LEVEL[m.level || ""] || "想不起来了", m.emotion?.name ? " · " + m.emotion.name : "", m.outdated ? " · 已过时：" + (m.outdated.now || "") : ""), /* @__PURE__ */ import_react23.default.createElement("div", { className: "body" }, m.gist, m.detail ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-muted ab-small" }, m.detail) : null, m.original ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-muted ab-small", title: "她看不到原始记录；这里给你对照" }, "原来记的：" + (m.original.gist || "")) : null), /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-flex ab-gap-1" }, /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, onClick: () => toggleRelated(m.id) }, relation?.id === m.id ? "收起关联" : "查看关联"), /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, onClick: () => act("/mind/memory/boost", m.id) }, "加强"), m.canShare ? /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, onClick: () => setShare({ id: m.id, text: "", kind: "group", target: "" }), disabled: sharing }, "允许分享") : null, m.shareWith?.length ? /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, onClick: () => act("/mind/memory/share/revoke", m.id, "撤回这个会话的分享？"), kind: "danger" }, "撤回分享") : null, /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await post("/mind/memory/private", { id: m.id, enabled: !m.privateOnly });
        toast(r.message);
        void load();
      } }, m.privateOnly ? "取消仅私聊" : "仅在私聊提"), /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, kind: "danger", onClick: () => act("/mind/memory/delete", m.id, "删掉这条记忆？由它整理出来的「知道的事」会跟着删或重算。从备份恢复后也不会复活。") }, "删除")), m.shareWith?.length ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-muted ab-small" }, "分享对象：" + m.shareWith.map((id) => id.replace(/^qq:group:/, "QQ群 ").replace(/^qq:private:/, "QQ 私聊 ")).join("、")) : null, share?.id === m.id ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-note" }, /* @__PURE__ */ import_react23.default.createElement(Row, { label: "可以聊的内容", hint: "只填你允许这个会话知道的细节" }, /* @__PURE__ */ import_react23.default.createElement("textarea", { className: "ab-textarea", maxLength: 300, value: share.text, disabled: sharing, onChange: (e) => setShare({ ...share, text: e.target.value }) })), /* @__PURE__ */ import_react23.default.createElement(Row, { label: "分享给" }, /* @__PURE__ */ import_react23.default.createElement(Select, { value: share.kind, options: [{ value: "group", label: "QQ群" }, { value: "private", label: "QQ 私聊" }], onChange: (k) => setShare({ ...share, kind: k }), disabled: sharing }), /* @__PURE__ */ import_react23.default.createElement("input", { className: "ab-input", inputMode: "numeric", placeholder: share.kind === "group" ? "群号" : "对方 QQ 号", value: share.target, disabled: sharing, onChange: (e) => setShare({ ...share, target: e.target.value }) })), /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, kind: "primary", disabled: sharing || !share.text.trim() || !/^\d+$/.test(share.target.trim()), onClick: saveShare }, sharing ? "正在保存…" : "保存分享"), /* @__PURE__ */ import_react23.default.createElement(Btn, { small: true, disabled: sharing, onClick: () => setShare(null) }, "取消")) : null, relation?.id === m.id ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-muted ab-small" }, relation.loading ? "读取关联…" : relation.error || ((relation.items || []).length ? (relation.items || []).map((item) => /* @__PURE__ */ import_react23.default.createElement("div", { key: item.id }, mindDay(item.at), " · ", sourceLabel(item.platform), " · ", { source: "来源", similar: "相近", cause: "因果", followup: "后续" }[item.relation] || item.relation, " · ", item.gist)) : "暂无关联")) : null))), next !== null ? /* @__PURE__ */ import_react23.default.createElement(Btn, { onClick: () => load(next), disabled: loading }, loading ? "读取中…" : "加载更多") : null, error && next === null ? /* @__PURE__ */ import_react23.default.createElement(Btn, { onClick: () => load(), disabled: loading }, "重试") : null), /* @__PURE__ */ import_react23.default.createElement(Card, { fold: "memory-dreams", title: "最近的梦", desc: "睡觉整理时做的梦。大部分醒来就忘；情绪强的、被叫醒的会记得，记得的才会变成她的记忆（梦不会被当成真发生过的事）。" }, (state2?.dreams || []).length ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-list" }, (state2?.dreams || []).map((d, i) => /* @__PURE__ */ import_react23.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react23.default.createElement("div", { className: "meta" }, mindDay(d.at), d.remembered ? " · 她记得" : " · 醒来忘了"), /* @__PURE__ */ import_react23.default.createElement("div", { className: "body" }, d.text)))) : /* @__PURE__ */ import_react23.default.createElement(Empty, { text: "还没做过梦" })), confirm.node);
    }
    function Mood({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const mc = draft.mind || {};
      const [vp, setVp] = (0, import_react23.useState)(null);
      const [ms, setMs] = (0, import_react23.useState)(null);
      const [savingPrivacy, setSavingPrivacy] = (0, import_react23.useState)(false);
      const [savingRerank, setSavingRerank] = (0, import_react23.useState)(false);
      const loadMs = () => get("/mind/settings").then((r) => setMs(r && r.ok ? r.values || null : null)).catch(() => {
      });
      const shareEveryday = "memory.ownerEverydayExcerpts";
      const setPrivacy = async (value) => {
        setSavingPrivacy(true);
        try {
          const r = await post("/mind/settings/save", { patch: { [shareEveryday]: value } });
          if (!r.ok) {
            toast(r.message || "隐私设置保存失败", "err");
            return;
          }
          setMs(r.values || null);
          toast("已保存隐私设置", "ok");
        } finally {
          setSavingPrivacy(false);
        }
      };
      const setRerank = async (value) => {
        setSavingRerank(true);
        try {
          const r = await post("/mind/settings/save", { patch: { "memory.rerank": value } });
          if (!r.ok) {
            toast(r.message || "精排开关保存失败", "err");
            return;
          }
          setMs(r.values || null);
          toast(value ? "已开启记忆精排" : "已关闭记忆精排", "ok");
        } finally {
          setSavingRerank(false);
        }
      };
      const backend = mc.embedBackend || "remote";
      const offline = backend === "local";
      (0, import_react23.useEffect)(() => {
        void loadMs();
      }, []);
      usePolling(async (signal) => {
        const r = await get("/mind/vectors", { signal });
        if (!signal?.aborted && r && !r.aborted) setVp(r.ok ? r : null);
      }, 5e3, [backend]);
      const pickMind = async (key, m) => {
        const r = await post("/mind/settings/save", { patch: { [key]: m } });
        if (r && r.ok === false) toast(r.message, "err");
        void loadMs();
      };
      const privacy = typeof ms?.[shareEveryday] === "boolean" ? /* @__PURE__ */ import_react23.default.createElement(Card, { section: "memory-privacy", title: "私聊隐私", className: "ab-privacy" }, /* @__PURE__ */ import_react23.default.createElement(Row, { className: "ab-param-row", label: "跨会话使用日常片段", hint: "你们的私聊原话和私密经历留在原会话。关掉后，日常片段也留在原会话。你指定会话的分享仍然有效。" }, /* @__PURE__ */ import_react23.default.createElement(Switch, { label: "跨会话使用日常片段", on: Boolean(ms[shareEveryday]), disabled: savingPrivacy, onChange: setPrivacy }))) : null;
      return /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react23.default.createElement(MindMemory, { toast, privacy }), /* @__PURE__ */ import_react23.default.createElement(Card, { fold: "memory-vectors", title: "向量检索与精排", desc: "向量可用来找措辞不同但意思相近的记忆。切换方式并保存后，旧记忆会在睡眠整理时分批重算。" }, /* @__PURE__ */ import_react23.default.createElement(Row, { label: "向量后端" }, f.select("mind.embedBackend", [
        { value: "remote", label: "兼容接口", desc: "用设置的接口计算向量" },
        { value: "local", label: "离线中文模型", desc: "在本机计算，暂停远程精排" }
      ])), offline ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-muted ab-small" }, vp?.backend !== "local" ? "保存设置后切换到离线模型。" : vp.error || "本机模型 bge-small-zh-v1.5 已就绪。") : null, !offline ? /* @__PURE__ */ import_react23.default.createElement(Row, { label: "向量服务密钥", hint: "只存在本机，不会显示出来。按意思想起相近的事（向量）和下方精排都用它" }, f.secret("mind.embedKey")) : null, !offline && ms ? /* @__PURE__ */ import_react23.default.createElement(Row, { label: "向量模型", hint: "现在用的：" + String(ms["memory.embedModel"] || "—") + "。换了以后，旧记忆她每晚睡觉时分批重新算" }, /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-flex-1" }, /* @__PURE__ */ import_react23.default.createElement(ModelPicker, { kind: "embedding", keyFrom: "mind", toast, baseUrl: String(ms["memory.embedUrl"] || ""), apiKey: mc.embedKey, value: String(ms["memory.embedModel"] || ""), onPick: (m) => pickMind("memory.embedModel", m) }))) : null, !offline && ms && typeof ms["memory.rerank"] === "boolean" ? /* @__PURE__ */ import_react23.default.createElement(Row, { className: "ab-param-row", label: "启用精排", hint: "候选记忆较多时用交叉编码器重新排序；请求失败或超时会沿用原排序，离线中文模型模式会自动暂停远程精排。" }, /* @__PURE__ */ import_react23.default.createElement(Switch, { label: "启用精排", on: Boolean(ms["memory.rerank"]), disabled: savingRerank, onChange: setRerank })) : null, !offline && ms ? /* @__PURE__ */ import_react23.default.createElement(Row, { label: "精排模型", hint: "现在用的：" + String(ms["memory.rerankModel"] || "—") + (ms["memory.rerank"] ? "" : "（上方精排开关未开）") }, /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-flex-1" }, /* @__PURE__ */ import_react23.default.createElement(ModelPicker, { kind: "rerank", keyFrom: "mind", toast, baseUrl: String(ms["memory.embedUrl"] || ""), apiKey: mc.embedKey, value: String(ms["memory.rerankModel"] || ""), onPick: (m) => pickMind("memory.rerankModel", m) }))) : null, vp && vp.backend === backend && vp.total ? /* @__PURE__ */ import_react23.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, (vp.done ?? 0) >= vp.total ? "全部 " + vp.total + " 条记忆都算好了（" + (vp.model || "") + "）。" : "已经按意思算好 " + (vp.done ?? 0) + " / " + vp.total + " 条（" + (vp.model || "") + "）。换过向量模型或刚填密钥时，剩下的她每晚睡觉时分批算，没算到的照常按字找。") : null), /* @__PURE__ */ import_react23.default.createElement(Card, { fold: "memory-visual", title: "视觉记忆", desc: "后台为聊天收到的图片、短视频关键帧与 QQ 空间好友配图生成简短中文摘要，并严格按当前会话隔离存储。" }, /* @__PURE__ */ import_react23.default.createElement(Row, { label: "每日视觉记忆上限", hint: "范围 0–200，默认 30；设为 0 仅停止后台视觉记忆入库，不影响聊天当轮正常看图与短视频抽帧" }, f.num("mind.visualMemoryDailyCap", { min: 0, max: 200, step: 1, defaultValue: 30, ariaLabel: "每日视觉记忆上限" }), /* @__PURE__ */ import_react23.default.createElement("span", { className: "ab-muted" }, "条 / 天"))), /* @__PURE__ */ import_react23.default.createElement(Card, { fold: "memory-chat-log", title: "聊天流水保留", desc: "聊天中枢自己的近几天流水（空间日记等功能会看今天的）。她的完整经历在心智核心里，和这个无关。" }, /* @__PURE__ */ import_react23.default.createElement(Row, { label: "聊天流水留多久", hint: "超过的按天移到废纸篓（不直接删）；-1 = 一直留；0 = 只留今天" }, f.num("memory.keepChatlogDays", { min: -1, max: 3650 }))));
    }

    // client/src/pages/RuntimeEnv.tsx
    var import_react24 = __toESM(require("react"), 1);

    // client/src/lib/runtimeEnv.ts
    var BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];
    function formatDiskBytes(bytes) {
      const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
      if (safe < 1024) return `${Math.round(safe)} B`;
      let val = safe;
      let idx = 0;
      while (val >= 1024 && idx < BYTE_UNITS.length - 1) {
        val /= 1024;
        idx++;
      }
      const decimals = idx <= 1 ? val >= 100 ? 0 : 1 : val >= 100 ? 0 : val >= 10 ? 1 : 2;
      return `${val.toFixed(decimals)} ${BYTE_UNITS[idx]}`;
    }
    function summarizePackages(packages, maxShown = 4) {
      if (!packages.length) return "独立环境（按项目需求清单托管）";
      const head = packages.slice(0, maxShown).join(" · ");
      const rest = packages.length - maxShown;
      return rest > 0 ? `${head} 等共 ${packages.length} 项` : head;
    }
    function venvStatusMeta(v) {
      if (v.busy) return { label: "运行中", tone: "warn" };
      if (!v.exists) return { label: "未安装", tone: "dim" };
      if (v.healthy) return { label: "已就绪", tone: "ok" };
      return { label: "异常", tone: "err" };
    }
    var BINARY_SOURCE_LABELS = {
      managed: "Kith 托管",
      config: "配置路径",
      path: "系统 PATH",
      homebrew: "Homebrew",
      "usr-local": "/usr/local",
      missing: "未检测到"
    };
    function binarySourceLabel(source) {
      return BINARY_SOURCE_LABELS[source] || source || "未知来源";
    }
    function totalCacheBytes(caches) {
      return caches.reduce((sum, item) => sum + (item.exists && item.bytes > 0 ? item.bytes : 0), 0);
    }

    // client/src/pages/RuntimeEnv.tsx
    function RuntimeEnv({ toast }) {
      const [data, setData] = (0, import_react24.useState)(null);
      const [loadErr, setLoadErr] = (0, import_react24.useState)("");
      const [refreshing, setRefreshing] = (0, import_react24.useState)(false);
      const [acting, setActing] = (0, import_react24.useState)("");
      const mountedRef = (0, import_react24.useRef)(true);
      const hasDataRef = (0, import_react24.useRef)(false);
      const loadSeqRef = (0, import_react24.useRef)(0);
      const loadCtrlRef = (0, import_react24.useRef)(null);
      const load = async (refresh = false) => {
        loadCtrlRef.current?.abort();
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        loadCtrlRef.current = controller;
        const seq = ++loadSeqRef.current;
        if (refresh && mountedRef.current) setRefreshing(true);
        try {
          const res = await get(
            refresh ? "/runtime/overview?refresh=1" : "/runtime/overview",
            { signal: controller?.signal }
          );
          if (!mountedRef.current || controller?.signal.aborted || res?.aborted || seq !== loadSeqRef.current) return;
          if (res.ok === false || !res.sharedBase) {
            const msg = res.message || res.error || "读取运行环境状态失败";
            if (hasDataRef.current) toast(msg, "err");
            else setLoadErr(msg);
            return;
          }
          hasDataRef.current = true;
          setData(res);
          setLoadErr("");
        } catch (error) {
          if (!mountedRef.current || controller?.signal.aborted || seq !== loadSeqRef.current) return;
          const msg = "连不上插件：" + errMsg(error);
          if (hasDataRef.current) toast(msg, "err");
          else setLoadErr(msg);
        } finally {
          if (mountedRef.current && refresh && seq === loadSeqRef.current) setRefreshing(false);
        }
      };
      (0, import_react24.useEffect)(() => {
        mountedRef.current = true;
        void load(false);
        return () => {
          mountedRef.current = false;
          loadCtrlRef.current?.abort();
        };
      }, []);
      const onInstallFfmpeg = async (repairRoute) => {
        if (acting) return;
        setActing("ffmpeg");
        try {
          const res = await post(repairRoute || "/local/ffmpeg/install", {});
          if (!mountedRef.current) return;
          const ok = res.ok !== false;
          toast(res.message || res.error || (ok ? "FFmpeg 已就绪" : "FFmpeg 安装失败"), ok ? "ok" : "err");
          await load(true);
        } catch (error) {
          if (mountedRef.current) toast("FFmpeg 安装失败：" + errMsg(error), "err");
        } finally {
          if (mountedRef.current) setActing("");
        }
      };
      const onRepairVenv = async (v) => {
        if (acting) return;
        setActing(`repair:${v.id}`);
        try {
          const res = await post(v.repairRoute, {});
          if (!mountedRef.current) return;
          const ok = res.ok !== false;
          toast(
            res.message || res.error || (ok ? `已触发「${v.label}」检查与修复` : `触发「${v.label}」修复失败`),
            ok ? "ok" : "err"
          );
          await load(true);
        } catch (error) {
          if (mountedRef.current) toast(`触发「${v.label}」修复失败：` + errMsg(error), "err");
        } finally {
          if (mountedRef.current) setActing("");
        }
      };
      const onUninstallVenv = async (v) => {
        if (acting) return;
        setActing(`uninstall:${v.id}`);
        try {
          const res = await postRuntime("/runtime/env/uninstall", {
            id: v.id,
            confirm: true
          });
          if (!mountedRef.current) return;
          if (res.ok) {
            const freed = res.freedBytes ? `，已释放 ${formatDiskBytes(res.freedBytes)}` : "";
            toast(`${res.message || `已卸载 ${v.label}`}${freed}`, "ok");
          } else {
            toast(res.message || res.error || `卸载 ${v.label} 失败`, "err");
          }
          await load(true);
        } catch (error) {
          if (mountedRef.current) toast(`卸载 ${v.label} 失败：` + errMsg(error), "err");
        } finally {
          if (mountedRef.current) setActing("");
        }
      };
      const onClearCache = async (target, label) => {
        if (acting) return;
        setActing(`cache:${target}`);
        try {
          const res = await postRuntime("/runtime/cache/clear", { target });
          if (!mountedRef.current) return;
          if (res.ok) {
            const freed = res.freedBytes > 0 ? `，已释放 ${formatDiskBytes(res.freedBytes)}` : "（当前无需清理）";
            toast(`${label}清理完成${freed}`, "ok");
          } else {
            toast(res.message || res.error || `清理${label}失败`, "err");
          }
          await load(true);
        } catch (error) {
          if (mountedRef.current) toast(`清理${label}失败：` + errMsg(error), "err");
        } finally {
          if (mountedRef.current) setActing("");
        }
      };
      if (loadErr && !data) {
        return /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react24.default.createElement(
          ErrorBlock,
          {
            title: "读不到运行环境状态",
            message: loadErr,
            hint: "盘点过程为只读异步扫描，不会影响正在运行的任务。",
            onRetry: () => void load(true)
          }
        ));
      }
      if (!data) {
        return /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react24.default.createElement(Skeleton, { kind: "card", rows: 4, label: "正在扫描运行环境与磁盘占用" }));
      }
      const { sharedBase, venvs = [], models = [], caches = [] } = data;
      const cacheTotal = totalCacheBytes(caches);
      const modelTotal = models.reduce((sum, m) => sum + (m.exists && m.bytes > 0 ? m.bytes : 0), 0);
      return /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-grid", "aria-busy": Boolean(acting) || refreshing }, /* @__PURE__ */ import_react24.default.createElement(
        Card,
        {
          section: "runtime-base",
          title: "共享底座与空间总览",
          desc: "统一盘点 Kith 托管的共享底座、虚拟环境、模型权重与缓存占用；所有统计基于只读异步扫描并去重汇总。",
          right: /* @__PURE__ */ import_react24.default.createElement(Btn, { small: true, disabled: refreshing || Boolean(acting), onClick: () => void load(true) }, refreshing ? "扫描中…" : "重新扫描")
        },
        /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-summary" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-summary-main" }, /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-summary-label" }, "受管空间总占用"), /* @__PURE__ */ import_react24.default.createElement("strong", { className: "ab-rt-total" }, formatDiskBytes(data.totalBytes))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-summary-meta" }, /* @__PURE__ */ import_react24.default.createElement("span", null, "底座根目录"), /* @__PURE__ */ import_react24.default.createElement("code", { className: "ab-rt-inline-code" }, sharedBase.runtimeRoot), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-dot-sep", "aria-hidden": "true" }, "·"), /* @__PURE__ */ import_react24.default.createElement("span", null, "上次扫描：", timeAgo(data.scannedAt)))),
        sharedBase.legacyPending ? /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-note accent ab-mt-3", role: "status" }, "检测到历史底座目录仍在旧路径下，将在下次触发本地运行环境时自动搬迁至 ~/Kith/runtime 并原地修正虚拟环境链接，无需手动重装。") : null,
        /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-grid ab-mt-3" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-item" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-head" }, /* @__PURE__ */ import_react24.default.createElement("b", null, "uv ", sharedBase.uv.version), /* @__PURE__ */ import_react24.default.createElement("span", { className: cx("ab-badge", sharedBase.uv.installed ? "ok" : "dim") }, sharedBase.uv.installed ? "已就绪" : "未安装"), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(sharedBase.uv.bytes))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-path" }, sharedBase.uv.path)), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-item" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-head" }, /* @__PURE__ */ import_react24.default.createElement("b", null, "Python ", sharedBase.python.version), /* @__PURE__ */ import_react24.default.createElement("span", { className: cx("ab-badge", sharedBase.python.installed ? "ok" : "dim") }, sharedBase.python.installed ? "已就绪" : "未安装"), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(sharedBase.python.bytes))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-path" }, sharedBase.python.path)), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-item" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-head" }, /* @__PURE__ */ import_react24.default.createElement("b", null, "FFmpeg"), /* @__PURE__ */ import_react24.default.createElement("span", { className: cx("ab-badge", sharedBase.ffmpeg.ready ? "ok" : "warn") }, sharedBase.ffmpeg.ready ? binarySourceLabel(sharedBase.ffmpeg.source) : "缺失"), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(sharedBase.ffmpeg.bytes))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-path" }, sharedBase.ffmpeg.path), !sharedBase.ffmpeg.ready || sharedBase.ffmpeg.source === "managed" ? /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-act" }, /* @__PURE__ */ import_react24.default.createElement(
          Btn,
          {
            small: true,
            kind: sharedBase.ffmpeg.ready ? void 0 : "primary",
            disabled: Boolean(acting),
            onClick: () => void onInstallFfmpeg(sharedBase.ffmpeg.repairRoute)
          },
          acting === "ffmpeg" ? "安装中…" : sharedBase.ffmpeg.ready ? "检查与修复 FFmpeg" : "安装 FFmpeg"
        )) : null), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-item" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-base-head" }, /* @__PURE__ */ import_react24.default.createElement("b", null, "Rubber Band ", sharedBase.rubberband.version), /* @__PURE__ */ import_react24.default.createElement("span", { className: cx("ab-badge", sharedBase.rubberband.ready ? "ok" : "dim") }, sharedBase.rubberband.ready ? binarySourceLabel(sharedBase.rubberband.source) : "未安装"), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(sharedBase.rubberband.bytes))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-path" }, sharedBase.rubberband.path))),
        /* @__PURE__ */ import_react24.default.createElement("details", { className: "ab-details-card ab-mt-3" }, /* @__PURE__ */ import_react24.default.createElement("summary", { className: "ab-details-summary ab-rt-models-summary" }, /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-models-title" }, navIcon("chevron"), /* @__PURE__ */ import_react24.default.createElement("span", null, "模型权重占用（只读 · 不会随卸载自动删除）")), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(modelTotal))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-models-body" }, models.length === 0 ? /* @__PURE__ */ import_react24.default.createElement(Empty, { icon: "📦", title: "暂无已登记模型目录", text: "部署本地小模型、生图模型或导入 RVC 音色后，这里会显示实际磁盘占用。" }) : /* @__PURE__ */ import_react24.default.createElement("ul", { className: "ab-rt-list", role: "list" }, models.map((m) => /* @__PURE__ */ import_react24.default.createElement("li", { key: m.id, className: "ab-rt-item ab-rt-item-compact" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-item-main" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-item-head" }, /* @__PURE__ */ import_react24.default.createElement("b", null, m.label), m.userOwned ? /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-badge accent" }, "用户自管 · 不会自动删除") : null, !m.exists ? /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-badge dim" }, "未下载") : null), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-path" }, m.path)), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(m.bytes)))))))
      ), /* @__PURE__ */ import_react24.default.createElement(
        Card,
        {
          section: "runtime-venvs",
          title: "托管运行环境",
          desc: "5 套独立 Python 虚拟环境按上游依赖冲突隔离，共享公共包利用 macOS APFS 零拷贝缓存节省空间。卸载仅移除虚拟环境本身，绝不删除模型权重与心智数据。"
        },
        venvs.length === 0 ? /* @__PURE__ */ import_react24.default.createElement(Empty, { icon: "🧪", title: "暂无托管运行环境", text: "启用本地小模型、本地生图、翻唱或语音模块后，这里会展示对应虚拟环境状态。" }) : /* @__PURE__ */ import_react24.default.createElement("ul", { className: "ab-rt-list", role: "list" }, venvs.map((v) => {
          const st = venvStatusMeta(v);
          const busyOrActing = v.busy || Boolean(acting);
          return /* @__PURE__ */ import_react24.default.createElement("li", { key: v.id, className: "ab-rt-item" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-item-main" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-item-head" }, /* @__PURE__ */ import_react24.default.createElement("b", null, v.label), /* @__PURE__ */ import_react24.default.createElement("span", { className: cx("ab-badge", st.tone) }, st.label), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(v.bytes))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-path" }, v.path), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-pkgs" }, summarizePackages(v.packages)), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-note" }, v.isolationNote), v.busy && v.busyReason ? /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-busy", role: "status" }, v.busyReason, "（任务期间暂停卸载）") : null), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-actions" }, /* @__PURE__ */ import_react24.default.createElement(
            Btn,
            {
              small: true,
              disabled: busyOrActing,
              title: `检查与修复 ${v.label}`,
              onClick: () => void onRepairVenv(v)
            },
            acting === `repair:${v.id}` ? "处理中…" : /* @__PURE__ */ import_react24.default.createElement(import_react24.default.Fragment, null, "检查与修复", /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-sr" }, " ", v.label))
          ), v.exists ? busyOrActing ? /* @__PURE__ */ import_react24.default.createElement(
            Btn,
            {
              small: true,
              kind: "danger",
              disabled: true,
              title: v.busy ? v.busyReason : "请等待当前操作完成"
            },
            "卸载环境",
            /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-sr" }, " ", v.label)
          ) : /* @__PURE__ */ import_react24.default.createElement(
            ConfirmInline,
            {
              triggerKind: "danger",
              tone: "danger",
              question: `卸载「${v.label}」虚拟环境？`,
              hint: "仅删除该 Python 虚拟环境，不删模型权重、心智记忆与配置。",
              confirmLabel: "确认卸载",
              onConfirm: () => void onUninstallVenv(v)
            },
            "卸载环境",
            /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-sr" }, " ", v.label)
          ) : null));
        }))
      ), /* @__PURE__ */ import_react24.default.createElement(
        Card,
        {
          section: "runtime-caches",
          title: "缓存与临时文件",
          desc: "仅清理白名单内的下载临时文件与包管理缓存，绝不触碰心智数据库（mind.sqlite）、人格卡、配置文件、聊天记录、模型权重与虚拟环境。",
          right: /* @__PURE__ */ import_react24.default.createElement(
            Btn,
            {
              small: true,
              kind: cacheTotal > 0 ? "primary" : void 0,
              disabled: cacheTotal <= 0 || Boolean(acting),
              title: "清理全部白名单缓存",
              onClick: () => void onClearCache("all", "全部缓存")
            },
            acting === "cache:all" ? "清理中…" : `一键清理全部缓存（${formatDiskBytes(cacheTotal)}）`
          )
        },
        caches.length === 0 ? /* @__PURE__ */ import_react24.default.createElement(Empty, { icon: "🧹", title: "暂无缓存目录", text: "下载或安装本地依赖后产生的缓存会在此汇总并支持安全清理。" }) : /* @__PURE__ */ import_react24.default.createElement("ul", { className: "ab-rt-list", role: "list" }, caches.map((c) => {
          const emptyDir = !c.exists || c.bytes <= 0;
          return /* @__PURE__ */ import_react24.default.createElement("li", { key: c.id, className: "ab-rt-item" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-item-main" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-item-head" }, /* @__PURE__ */ import_react24.default.createElement("b", null, c.label), /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-rt-size" }, formatDiskBytes(c.bytes))), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-note" }, c.description), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-path" }, c.path)), /* @__PURE__ */ import_react24.default.createElement("div", { className: "ab-rt-actions" }, /* @__PURE__ */ import_react24.default.createElement(
            Btn,
            {
              small: true,
              disabled: emptyDir || Boolean(acting),
              title: `清理 ${c.label}`,
              onClick: () => void onClearCache(c.id, c.label)
            },
            acting === `cache:${c.id}` ? "清理中…" : /* @__PURE__ */ import_react24.default.createElement(import_react24.default.Fragment, null, "清理", /* @__PURE__ */ import_react24.default.createElement("span", { className: "ab-sr" }, " ", c.label))
          )));
        }))
      ));
    }

    // client/src/pages/Security.tsx
    var import_react25 = __toESM(require("react"), 1);
    function Security({ st: _st, draft, setDraft }) {
      const f = useField(draft, setDraft);
      const mode = draft.security && draft.security.ssrfMode || "strict";
      const browserOn = (draft.browser && draft.browser.useDshSidebar) === true;
      const webCfg = draft.web || { enabled: true, searchUrl: "", maxResults: 5, timeoutSec: 10 };
      const webOn = webCfg.enabled !== false;
      const rawSearchUrl = String(webCfg.searchUrl || "").trim();
      const searchUrlErr = (() => {
        if (!rawSearchUrl) return "";
        try {
          const u = new URL(rawSearchUrl);
          if (u.protocol !== "http:" && u.protocol !== "https:") return "仅支持 http:// 或 https:// 开头的公网地址。";
          if (u.username || u.password) return "不支持在搜索地址中携带用户名或密码凭据。";
          return "";
        } catch {
          return "自定义搜索地址格式不合法，保存时将被忽略并回落内置搜索。";
        }
      })();
      return /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react25.default.createElement(
        Card,
        {
          title: "危险命令确认",
          right: f.sw("security.dangerConfirm"),
          desc: "打开后，ta在私聊里要执行终端危险命令（删根目录、格式化、关机、下载后直接执行等）之前，会先发 QQ 私聊问你；你回复「确认」才执行，回复「取消」或 60 秒没回就拦下。默认关。只拦真正致命的命令，普通删除/构建/改文件不受影响。"
        }
      ), /* @__PURE__ */ import_react25.default.createElement(
        Card,
        {
          fold: "security-download",
          title: "SSRF 防护",
          desc: "限制 ta 下载图片、语音时能访问哪些地址 —— 防止有人用一条链接诱导 ta 去访问你电脑或内网里的服务（路由器管理页、云服务器的 169.254.169.254、本机端口之类）。"
        },
        /* @__PURE__ */ import_react25.default.createElement(Row, { label: "防护强度", hint: "部署在服务器上、或者群里有陌生人时，用「严格」" }, /* @__PURE__ */ import_react25.default.createElement(
          Seg,
          {
            value: mode,
            onChange: (v) => setDraft(setPath(draft, "security.ssrfMode", v)),
            options: [{ value: "strict", label: "严格" }, { value: "loose", label: "宽松" }]
          }
        )),
        mode === "strict" ? /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-note" }, "严格：解析结果里只要有一个地址落在内网段（10./127./169.254./172.16-31/192.168./100.64-127/fd00::/8 等）就拒绝。最安全；但如果你的代理 DNS 会给公网域名塞一条 IPv6 假地址，正常图片也会被拦下来。") : /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-note warn" }, "宽松：只有解析结果全部是内网才拒绝。适合本机开着 fake-ip 代理、DNS 会给公网域名同时返回公网地址和 IPv6 ULA（fd00::/8）的情况。代价是「公网 + 内网混合返回」的域名会被放行 —— 别在服务器上开。"),
        /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "严格模式下图片老是下不来时，先查一下这个域名是不是解析出了内网地址：nslookup -type=AAAA multimedia.nt.qq.com.cn")
      ), /* @__PURE__ */ import_react25.default.createElement(
        Card,
        {
          fold: "security-web",
          title: "联网搜索与读网页",
          right: /* @__PURE__ */ import_react25.default.createElement(
            Switch,
            {
              title: "启用联网搜索与读网页",
              on: webOn,
              onChange: (v) => setDraft(setPath(draft, "web.enabled", v))
            }
          ),
          desc: "开启后为允许使用工具的会话提供纯只读的 web_search 与 web_read，用于查证实时热点、天气或网页正文；所有请求强制经过 SSRF 护栏、体积与频控限制，并附带防提示词注入边界。"
        },
        webOn ? /* @__PURE__ */ import_react25.default.createElement(import_react25.default.Fragment, null, /* @__PURE__ */ import_react25.default.createElement(
          Row,
          {
            label: "自定义搜索地址（可选）",
            hint: "留空使用内置免 Key 轻量搜索；仅支持公网 HTTP/HTTPS 地址（如自建 SearXNG JSON 接口），受 SSRF 防护约束"
          },
          /* @__PURE__ */ import_react25.default.createElement(
            "input",
            {
              className: "ab-input wide",
              type: "url",
              "aria-label": "自定义搜索地址",
              "aria-invalid": searchUrlErr ? "true" : "false",
              "aria-describedby": searchUrlErr ? "ab-web-search-url-err" : void 0,
              spellCheck: false,
              autoCorrect: "off",
              autoCapitalize: "none",
              placeholder: "https://searx.example.com/search",
              value: webCfg.searchUrl || "",
              onChange: (e) => setDraft(setPath(draft, "web.searchUrl", e.target.value))
            }
          )
        ), searchUrlErr ? /* @__PURE__ */ import_react25.default.createElement("div", { id: "ab-web-search-url-err", className: "ab-note warn ab-small ab-mb-2", role: "alert" }, searchUrlErr) : null, /* @__PURE__ */ import_react25.default.createElement(Row, { label: "最大结果数", hint: "单次联网搜索最多返回的条数（1–8，默认 5）" }, f.num("web.maxResults", { min: 1, max: 8, step: 1, defaultValue: 5, ariaLabel: "最大结果数" }), /* @__PURE__ */ import_react25.default.createElement("span", { className: "ab-muted" }, "条")), /* @__PURE__ */ import_react25.default.createElement(Row, { label: "请求超时（秒）", hint: "单次搜索或读取网页的最长等待时间（3–25 秒，默认 10 秒）" }, f.num("web.timeoutSec", { min: 3, max: 25, step: 1, defaultValue: 10, ariaLabel: "请求超时（秒）" }), /* @__PURE__ */ import_react25.default.createElement("span", { className: "ab-muted" }, "秒"))) : /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-note" }, "已关闭：不会向任何会话暴露 web_search 与 web_read 工具。")
      ), /* @__PURE__ */ import_react25.default.createElement(
        Card,
        {
          fold: "security-remote",
          title: "远端管理（反代部署）",
          desc: "默认只有本机能打开面板、调管理接口——能改配置、装模块、取联动密钥，所以默认不外放。要做远端管理必须在这里显式打开，并且务必在反向代理层再加一道认证（Basic Auth / OAuth）。"
        },
        /* @__PURE__ */ import_react25.default.createElement(Row, { label: "允许远端访问管理接口", hint: "⚠ 打开后任何能连到插件端口的人都能改你的配置。只在反代已加认证时才开" }, /* @__PURE__ */ import_react25.default.createElement(
          Switch,
          {
            on: (draft.security && draft.security.panelRemoteAccess) === true,
            onChange: (v) => setDraft(setPath(draft, "security.panelRemoteAccess", v))
          }
        )),
        (draft.security && draft.security.panelRemoteAccess) === true ? /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-note warn" }, "已允许远端管理。请确认反向代理上已经加了认证，否则等于把管理权交给任何扫到你端口的人。") : /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-note" }, "只允许本机访问。直接连公网或经反代进来都会被 403 挡下。"),
        /* @__PURE__ */ import_react25.default.createElement(
          Row,
          {
            label: "可信反向代理地址",
            hint: "放在反代后面才需要填。填反代自己的地址（127.0.0.1 = 本机 nginx，172.17.0.1 = 容器网关），多个用逗号分隔"
          },
          /* @__PURE__ */ import_react25.default.createElement(
            "input",
            {
              className: "ab-input",
              value: draft.security && draft.security.trustedProxy || "",
              placeholder: "127.0.0.1",
              onChange: (e) => setDraft(setPath(draft, "security.trustedProxy", e.target.value))
            }
          )
        ),
        /* @__PURE__ */ import_react25.default.createElement(
          Row,
          {
            label: "面板对外域名（反代部署）",
            hint: "面板经反代对外时填域名（如 panel.example.com）。跨站防护把这个域名发来的请求也算「同源」，不然从远端打开面板一保存就会被 403"
          },
          /* @__PURE__ */ import_react25.default.createElement(
            "input",
            {
              className: "ab-input",
              value: draft.security && draft.security.publicHostname || "",
              placeholder: "panel.example.com",
              onChange: (e) => setDraft(setPath(draft, "security.publicHostname", e.target.value))
            }
          )
        ),
        /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "插件判断「请求从哪来」只看 TCP 连接的对端地址——X-Forwarded-For 是客户端自己就能写的头，不能信。 放在反代后面时连接对端永远是反代自己，所以要把反代地址填进上面，插件才会采信 X-Forwarded-For 的最后一跳。 留空 = 从不相信任何转发头（最安全，适合直连暴露或纯同机）。")
      ), /* @__PURE__ */ import_react25.default.createElement(Card, { fold: "security-basics", title: "其它内置防护", desc: "这些是固定行为，暂时没有开关。" }, /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-muted ab-small ab-pre-wrap" }, [
        "· 只下载 http / https，并限制单张图片大小",
        "· 只从白名单里的会话收表情",
        "· 群管操作只认管理员，对象不能是管理员自己",
        "· 联动（bridge）默认关闭，开放时必须带密钥",
        "· 表情的改名 / 删除只对管理员开放"
      ].join("\n"))), /* @__PURE__ */ import_react25.default.createElement(
        Card,
        {
          fold: "security-browser",
          title: "使用 DSH 侧边浏览器",
          desc: "打开后，ta 需要浏览器的功能都连 DSH 的共享浏览器（侧边浏览器）：画面在 DSH 右侧「Agent 浏览器」里实时可见、可直接接手点按；不再为逛网页 / 平台验证各开一个独立窗口。关掉则回到原来的专用浏览器（每模块独立窗口、独立登录资料）。"
        },
        /* @__PURE__ */ import_react25.default.createElement(Row, { label: "使用 DSH 侧边浏览器", hint: "共享一个浏览器实例；切换过去后各平台要在共享浏览器里重新登录一次" }, /* @__PURE__ */ import_react25.default.createElement(Switch, { on: browserOn, onChange: (v) => setDraft(setPath(draft, "browser.useDshSidebar", v)) })),
        browserOn ? /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-note" }, "已启用：共享浏览器没在跑时会自动拉起；这些功能「关闭浏览器」只断开连接，不会关掉 DSH 的共享窗口。") : /* @__PURE__ */ import_react25.default.createElement("div", { className: "ab-note" }, "当前走各模块的专用浏览器：每个模块一个独立窗口、独立登录资料。")
      ));
    }

    // client/src/pages/Song.tsx
    var import_react26 = __toESM(require("react"), 1);
    var SONG_PARTS = [
      ["python", "Python 环境"],
      ["applio", "Applio（RVC 推理引擎）"],
      ["separator", "人声分离"],
      ["ffmpeg", "ffmpeg（混音）"],
      ["weights", "预训练文件（音高、音色特征）"],
      ["separatorModel", "人声分离模型"]
    ];
    function RootPicker({ draft, setDraft, s }) {
      const val = draft.song.root || "";
      const cur = val || s.defaultRoot;
      const [chk, setChk] = (0, import_react26.useState)(null);
      (0, import_react26.useEffect)(() => {
        const t = setTimeout(() => {
          void get("/song/root/check?path=" + encodeURIComponent(cur)).then(setChk);
        }, 300);
        return () => clearTimeout(t);
      }, [cur]);
      const pick = (root) => setDraft(setPath(draft, "song.root", root === s.defaultRoot ? "" : root));
      return /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-w-full" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-gap-2 ab-w-full" }, /* @__PURE__ */ import_react26.default.createElement("input", { className: "ab-input ab-grow-wide", value: val, placeholder: "留空 = 默认位置（" + s.defaultRoot + "）", onChange: (e) => setDraft(setPath(draft, "song.root", e.target.value)) }), /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, kind: val ? "ghost" : "primary", onClick: () => pick(s.defaultRoot) }, val ? "用默认位置" : "默认位置")), chk ? /* @__PURE__ */ import_react26.default.createElement("div", { className: cx("ab-small ab-mt-1", !chk.ok || chk.warn ? "ab-warn-text" : "ab-sub-text") }, !chk.ok ? chk.message : ["装在 " + cur, chk.freeGB !== null && chk.freeGB !== void 0 ? "这个磁盘还剩 " + chk.freeGB + " GB" : "", chk.warn].filter(Boolean).join("；")) : null, val && val !== s.root && s.voices.length ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-muted ab-small ab-mt-1" }, "换位置后，已导入的音色要重新导入（或把原来的 models 文件夹搬过去）") : null);
    }
    function InstallProgress({ inst }) {
      const pr = inst.progress;
      const now = Date.now();
      const steps = inst.steps || [];
      return /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-install" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-install-steps" }, steps.map((name, i) => /* @__PURE__ */ import_react26.default.createElement("div", { key: i, className: cx("st", i < inst.stepIndex && "done", i === inst.stepIndex && "on"), title: name }, /* @__PURE__ */ import_react26.default.createElement("i", null, i < inst.stepIndex ? "✓" : i + 1), /* @__PURE__ */ import_react26.default.createElement("span", null, name.replace(/（.*?）/g, ""))))), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react26.default.createElement("i", { className: "ab-spin" }), /* @__PURE__ */ import_react26.default.createElement("b", null, "第 " + (inst.stepIndex + 1) + " / " + steps.length + " 步：" + (inst.step || "")), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react26.default.createElement("span", { className: "ab-muted ab-small" }, "这一步 " + fmtDur(now - inst.stepAt) + " · 总共 " + fmtDur(now - inst.startedAt))), inst.stepHint ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-muted ab-small ab-mt-1" }, "预计：" + inst.stepHint) : null, pr && pr.kind === "download" ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-install-dl" }, /* @__PURE__ */ import_react26.default.createElement("div", null, /* @__PURE__ */ import_react26.default.createElement("small", null, "已下载"), /* @__PURE__ */ import_react26.default.createElement("b", null, fmtBytes(pr.done))), /* @__PURE__ */ import_react26.default.createElement("div", null, /* @__PURE__ */ import_react26.default.createElement("small", null, "当前网速"), /* @__PURE__ */ import_react26.default.createElement("b", { className: pr.speed < 20 * 1024 ? "ab-warn-text" : void 0 }, fmtBytes(pr.speed) + "/s")), pr.speed < 20 * 1024 ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-small ab-warn-text ab-grow-wide" }, "很慢的话：打开「用国内镜像下载」后重新点安装（已下好的不会重下），或者开着代理") : null) : null, pr && pr.kind === "file" && pr.total ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-small" }, /* @__PURE__ */ import_react26.default.createElement("span", null, pr.name), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react26.default.createElement("span", null, fmtBytes(pr.done) + " / " + fmtBytes(pr.total) + "（" + Math.round(pr.done / pr.total * 100) + "%）")), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-mood ab-mt-1" }, /* @__PURE__ */ import_react26.default.createElement("i", { style: { width: Math.round(pr.done / pr.total * 100) + "%" } }))) : null);
    }
    function VoiceImport({ s, toast, onChange }) {
      const [over, setOver] = (0, import_react26.useState)(false);
      const [busy, setBusy] = (0, import_react26.useState)("");
      const [profFor, setProfFor] = (0, import_react26.useState)("");
      const [profDir, setProfDir] = (0, import_react26.useState)("");
      const confirm = useConfirm();
      const buildProfile = async (id) => {
        const folder = profDir.trim();
        if (!folder) {
          toast("先填数据集文件夹的完整路径", "err");
          return;
        }
        const r = await post("/song/voice/profile", { id, folder });
        notify(toast, r);
        if (r.ok) {
          setProfFor("");
          setProfDir("");
        }
        onChange();
      };
      const upload = async (files) => {
        if (!files) return;
        for (const file of files) {
          if (!/\.(zip|pth|index|ckpt|yaml)$/i.test(file.name)) {
            toast("「" + file.name + "」不是 .zip / .pth / .index / .ckpt / .yaml", "err");
            continue;
          }
          setBusy("正在导入「" + file.name + "」（" + Math.round(file.size / 1024 / 1024) + "MB）…");
          const r = await fetch(API + "/song/import?name=" + encodeURIComponent(file.name), { method: "POST", body: file }).then((x) => x.json()).catch((e) => ({ ok: false, message: "上传失败：" + errMsg(e) }));
          notify(toast, r);
        }
        setBusy("");
        onChange();
      };
      const pick = () => {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.multiple = true;
        inp.accept = ".zip,.pth,.index,.ckpt,.yaml";
        inp.onchange = () => inp.files && void upload(inp.files);
        inp.click();
      };
      return /* @__PURE__ */ import_react26.default.createElement(import_react26.Fragment, null, /* @__PURE__ */ import_react26.default.createElement(Card, { title: "音色模型", desc: "插件不自带音色。把你有权使用的 RVC 模型导进来：.pth（可以带 .index），或者装着它们的 zip。只存在本机。自己训练的是 so-vits-svc 之类别的模型、或者想用自己的推理参数？去「本地接口」页接「翻唱换声」。" }, /* @__PURE__ */ import_react26.default.createElement(
        "div",
        {
          className: "ab-drop" + (over ? " over" : ""),
          role: "button",
          tabIndex: 0,
          onClick: pick,
          onKeyDown: (e) => (e.key === "Enter" || e.key === " ") && pick(),
          onDragOver: (e) => {
            e.preventDefault();
            setOver(true);
          },
          onDragLeave: () => setOver(false),
          onDrop: (e) => {
            e.preventDefault();
            setOver(false);
            void upload(e.dataTransfer.files);
          }
        },
        busy ? /* @__PURE__ */ import_react26.default.createElement("span", null, /* @__PURE__ */ import_react26.default.createElement("i", { className: "ab-spin" }), " " + busy) : /* @__PURE__ */ import_react26.default.createElement("span", null, "把 .zip / .pth / .index 拖到这里，或者点击选择文件")
      ), s.parts && !s.parts.separatorModel && (s.separatorLinks || []).length ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-note ab-mt-3" }, /* @__PURE__ */ import_react26.default.createElement("b", null, "人声分离模型下不动？"), " 安装时会自动试好几个源（断了能接着下，太慢会换源）。实在不行，用浏览器或下载工具把下面还缺的文件下好（同一个文件名的几个地址是同一个文件，任选一个），拖进上面这个框就行，插件会核对文件对不对：", (s.separatorLinks || []).map((u) => /* @__PURE__ */ import_react26.default.createElement("div", { key: u, className: "ab-flex ab-mt-1" }, /* @__PURE__ */ import_react26.default.createElement("code", { className: "ab-small ab-code-path" }, u), /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        void clipboard(u).then(() => toast("复制了", "ok"), () => toast("复制失败，手动选中复制吧", "err"));
      } }, "复制")))) : null, s.voices.length && !s.enabled ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-note warn ab-mt-3" }, "音色导入好了，但翻唱开关还没开（这一页最上面），打开并保存后ta才会唱。") : null, s.profileJob ? /* @__PURE__ */ import_react26.default.createElement("div", { className: cx("ab-note ab-mt-3", s.profileJob.ok === false && "err") }, (s.profileJob.running ? "⏳ " : "") + "音色档案「" + (s.profileJob.id || "") + "」：" + (s.profileJob.message || "")) : null, s.voices.length === 0 ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "还没有音色。") : /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-list ab-mt-3" }, s.voices.map((v) => /* @__PURE__ */ import_react26.default.createElement(import_react26.Fragment, { key: v.id }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-li" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "body" }, /* @__PURE__ */ import_react26.default.createElement("b", null, v.id), v.hasIndex ? /* @__PURE__ */ import_react26.default.createElement("span", { className: "ab-muted ab-small" }, " · 带 index") : null, /* @__PURE__ */ import_react26.default.createElement("span", { className: cx("ab-small", v.hasProfile ? "ab-ok-text" : "ab-sub-text") }, v.hasProfile ? " · 有音色档案" : " · 没有音色档案（不定调、不校正音色）")), /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, kind: "ghost", disabled: Boolean(s.profileJob && s.profileJob.running), onClick: () => {
        setProfFor(profFor === v.id ? "" : v.id);
        setProfDir("");
      } }, profFor === v.id ? "收起" : v.hasProfile ? "重新生成档案" : "生成音色档案"), /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        if (!await confirm.ask("删掉音色「" + v.id + "」？", { hint: "连同它的 index 和音色档案一起删。", confirmLabel: "删掉" })) return;
        const r = await post("/song/voice/delete", { id: v.id });
        notify(toast, r);
        onChange();
      } }, "删除")), profFor === v.id ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-mt-2 ab-mb-3" }, /* @__PURE__ */ import_react26.default.createElement(
        "input",
        {
          className: "ab-input ab-flex-1",
          value: profDir,
          placeholder: "「" + v.id + "」的数据集文件夹完整路径（本人的干声录音，wav / flac / mp3），如 " + exPath("Downloads/数据集"),
          onChange: (e) => setProfDir(e.target.value),
          onKeyDown: (e) => {
            if (isEnterSubmit(e)) void buildProfile(v.id);
          }
        }
      ), /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, kind: "primary", disabled: Boolean(s.profileJob && s.profileJob.running), onClick: () => buildProfile(v.id) }, "开始生成")) : null)))), confirm.node);
    }
    function Song({ st, draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [s, setS] = (0, import_react26.useState)(st.song);
      const [q, setQ] = (0, import_react26.useState)("");
      const [found, setFound] = (0, import_react26.useState)(null);
      const [pitch, setPitch] = (0, import_react26.useState)(0);
      const [acct, setAcct] = (0, import_react26.useState)(null);
      const [loadErr, setLoadErr] = (0, import_react26.useState)("");
      const reqSeqRef = (0, import_react26.useRef)(0);
      const mountedRef = (0, import_react26.useRef)(true);
      const load = async (signal) => {
        const seq = ++reqSeqRef.current;
        try {
          const r = await get("/song/status", { signal });
          if (!mountedRef.current || seq !== reqSeqRef.current || signal?.aborted || r?.aborted) return;
          if (r && r.ok !== false) {
            setS(r);
            setLoadErr("");
          } else setLoadErr(r?.message || "读不到翻唱环境");
        } catch (e) {
          if (mountedRef.current && seq === reqSeqRef.current && !signal?.aborted) setLoadErr("连不上插件：" + errMsg(e));
        }
      };
      (0, import_react26.useEffect)(() => {
        mountedRef.current = true;
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void load(controller?.signal);
        return () => {
          mountedRef.current = false;
          controller?.abort();
        };
      }, []);
      const songBusy = Boolean(s && (s.install.running || s.profileJob?.running || s.current || s.queue.length));
      usePolling(load, 3e3, [songBusy], { enabled: songBusy, immediate: false });
      if (loadErr) return /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react26.default.createElement(ErrorBlock, { title: "读不到翻唱环境", message: loadErr, hint: "翻唱环境装在本机数据目录；装没装都能在这一页查看。", onRetry: () => {
        void load();
      } }));
      if (!s) return /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react26.default.createElement(Skeleton, { kind: "card", label: "正在检查翻唱环境" }), /* @__PURE__ */ import_react26.default.createElement(Skeleton, { kind: "row", rows: 4, label: "正在检查翻唱环境" }));
      const search = async () => {
        if (!q.trim()) return;
        setFound(null);
        const r = await get("/song/search?q=" + encodeURIComponent(q));
        setFound(r.list || []);
        if (!r.ok) toast(r.message, "err");
      };
      const sing = async (song) => {
        const r = await post("/song/request", { songId: song.id, song: song.name, pitch });
        notify(toast, r);
        void load();
      };
      const voices = s.voices.map((v) => ({ value: v.id, label: v.id, desc: v.hasIndex ? "带 .index" : "" }));
      return /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react26.default.createElement(Card, { title: "翻唱", right: f.sw("song.enabled"), desc: "让ta用自己的声音唱歌：点歌 → 从网易云下载 → 分离人声和伴奏 → 用 RVC 换成ta的声音 → 混音 → 发语音条。管理员在 QQ 里说「唱首歌」，或者发 /sing 歌名 都行。" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: cx("ab-note", s.ready ? "" : "warn") }, s.message), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-checks ab-mt-3" }, SONG_PARTS.map(([k, label]) => /* @__PURE__ */ import_react26.default.createElement("div", { key: k, className: cx("ab-check", s.parts[k] && "done") }, /* @__PURE__ */ import_react26.default.createElement("i", null, s.parts[k] ? "✓" : "·"), label)), /* @__PURE__ */ import_react26.default.createElement("div", { className: cx("ab-check", s.voices.length > 0 && "done"), title: s.voices.map((v) => v.id).join("、") }, /* @__PURE__ */ import_react26.default.createElement("i", null, s.voices.length ? "✓" : "·"), s.voices.length ? "音色模型 ×" + s.voices.length : "音色模型（在下面导入）")), s.install.running ? null : /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react26.default.createElement(Row, { className: "ab-block", label: "装到哪里", hint: "装完约 5 GB，音色模型也放这里。改了要先保存设置再点安装" }, /* @__PURE__ */ import_react26.default.createElement(RootPicker, { draft, setDraft, s })), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "下载源", hint: "自动：安装前先测一下，官方源慢就用国内镜像（阿里云 / 南京大学 / npmmirror）" }, /* @__PURE__ */ import_react26.default.createElement(Select, { value: draft.song.pypiMirror || "auto", width: 220, onChange: (v) => setDraft(setPath(draft, "song.pypiMirror", v)), options: [{ value: "auto", label: "自动（推荐）" }, { value: "cn", label: "一直用国内镜像" }, { value: "off", label: "只用官方源" }] }))), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react26.default.createElement(Btn, { kind: "primary", small: true, disabled: s.install.running || (draft.song.root || "") !== (st.config.song.root || ""), onClick: async () => {
        const r = await post("/song/install");
        toast(r.message);
        setTimeout(load, 800);
      } }, s.install.running ? /* @__PURE__ */ import_react26.default.createElement(import_react26.Fragment, null, /* @__PURE__ */ import_react26.default.createElement("i", { className: "ab-spin" }), " 正在安装…") : Object.values(s.parts).every(Boolean) ? "重新检查 / 修复安装" : "一键安装"), /* @__PURE__ */ import_react26.default.createElement("span", { className: "ab-muted ab-small" }, (draft.song.root || "") !== (st.config.song.root || "") ? "安装位置改了，先保存设置" : "Apple 芯片用 MPS 加速（Intel Mac 只能用 CPU，会很慢）；装在 " + s.root)), s.install.running ? /* @__PURE__ */ import_react26.default.createElement(InstallProgress, { inst: s.install }) : null, s.install.ok === true && !s.install.running ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-note ab-mt-2" }, "✓ " + s.install.message) : null, s.install.log.length ? /* @__PURE__ */ import_react26.default.createElement("details", { className: "ab-mt-2" }, /* @__PURE__ */ import_react26.default.createElement("summary", { className: "ab-muted ab-small ab-clickable" }, "详细日志"), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-logs ab-sec-logs" }, s.install.log.slice(-20).join("\n"))) : null, s.install.ok === false && !s.install.running ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-note err ab-mt-2" }, /* @__PURE__ */ import_react26.default.createElement("div", null, s.install.message), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-mt-2" }, /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, kind: "primary", onClick: async () => {
        const r = await post("/song/install");
        toast(r.message);
        setTimeout(load, 800);
      } }, "再试一次"), /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, onClick: () => {
        void clipboard(["Kith " + st.version + " 翻唱安装失败", s.install.message, "", s.install.error || "", "", ...(s.install.log || []).slice(-30)].join("\n")).then(() => toast("报错复制好了，发给作者就行", "ok"), () => toast("复制失败，展开「详细日志」手动复制吧", "err"));
      } }, "复制报错"), /* @__PURE__ */ import_react26.default.createElement("span", { className: "ab-muted ab-small" }, "已经下好的部分不会重下"))) : null), /* @__PURE__ */ import_react26.default.createElement(VoiceImport, { s, toast, onChange: load }), /* @__PURE__ */ import_react26.default.createElement(Card, { title: "声音", desc: "用哪个音色唱、默认变调和语音条的长度。" }, /* @__PURE__ */ import_react26.default.createElement(Row, { label: "音色" }, voices.length ? /* @__PURE__ */ import_react26.default.createElement(Select, { value: draft.song.voice || voices[0] && voices[0].value, options: voices, onChange: (v) => setDraft(setPath(draft, "song.voice", v)) }) : /* @__PURE__ */ import_react26.default.createElement("span", { className: "ab-muted" }, "还没有模型")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "默认变调", hint: "ta自己点歌时会按原唱男声 / 女声定，这里是你在面板里试唱时的默认值" }, f.range("song.pitch", -12, 12, 1, (v) => (v > 0 ? "+" : "") + v + " 半音")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "先找本地原唱", hint: "点歌时先在本地音乐文件夹里找（文件名「歌名 - 歌手[专辑]」，网易云下载的默认格式），找到就不去网易云下；歌名对上就用" }, f.sw("song.localMusic")), draft.song.localMusic !== false ? /* @__PURE__ */ import_react26.default.createElement(Row, { label: "本地音乐文件夹", hint: "留空 = 用户目录下的「音乐 / Music」，会往下找 3 层" }, f.text("song.localMusicDir", { size: "wide", placeholder: exPath("Music") })) : null, /* @__PURE__ */ import_react26.default.createElement(Row, { label: "语音条最长", hint: "歌比这个长就截一段" }, f.range("song.maxVoiceSec", 30, 300, 10, (v) => v + " 秒")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "截哪一段" }, f.choices("song.clipStart", [{ value: "auto", label: "副歌附近", desc: "从全曲大约 30% 的地方开始" }, { value: "head", label: "从头开始" }])), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "人声音量" }, f.range("song.vocalVolume", 0.2, 2, 0.05, (v) => Math.round(v * 100) + "%")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "伴奏音量" }, f.range("song.instVolume", 0.1, 2, 0.05, (v) => Math.round(v * 100) + "%")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "只有管理员能点歌" }, f.sw("song.ownerOnly"))), /* @__PURE__ */ import_react26.default.createElement(Card, { fold: "song-effects", title: "翻唱效果", right: f.sw("song.enhance.enabled"), desc: "换声前后的处理。关掉总开关就是最简单的「整条人声换一遍」。自动定调和音色校正要这个音色有「音色档案」（上面音色列表里生成）。本地接口接管翻唱时，这里的设置不起作用。" }, draft.song.enhance && draft.song.enhance.enabled !== false ? /* @__PURE__ */ import_react26.default.createElement(import_react26.Fragment, null, /* @__PURE__ */ import_react26.default.createElement(Row, { label: "去混响", hint: "分离出的人声先去掉混响、回声再换声；去完反而变噪的段落自动换回原人声" }, f.sw("song.enhance.dereverb")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "拆主唱和伴唱", hint: "两个人同时唱（和声、合唱）时各自换声再合起来，不容易破音；多花两三分钟" }, f.sw("song.enhance.splitBacking")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "对唱时分男女声", hint: "点歌说了「对唱」时，先把男声、女声分开各自换，换人处不破音（会先确认真的是男女对唱）" }, f.sw("song.enhance.duetSplit")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "自动定调、挪八度", hint: "按音色档案里的音域整首挪调（伴奏跟着挪，要装 rubberband），离音域太远的段落（比如对唱里的男声）挪整八度" }, f.sw("song.enhance.autoKey")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "音色校正", hint: "按音色档案里本人的声音逐首校正频段（换声出来常常发闷）" }, f.sw("song.enhance.toneMatch")), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "伴唱音量跟原来走", hint: "0 = 完全跟原来的音量（背景和声、戏腔原本很轻，换完不会变得和主唱一样响）" }, f.range("song.enhance.backEnvelope", 0, 1, 0.05, (v) => v.toFixed(2)))) : null, /* @__PURE__ */ import_react26.default.createElement(Row, { label: "特征检索比例", hint: "越高越像模型里的音色，太高可能含糊；没有 .index 时不起作用" }, f.range("song.indexRate", 0, 1, 0.05, (v) => v.toFixed(2))), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "音量包络", hint: "0 = 跟原唱的音量起伏，1 = 用换声出来的" }, f.range("song.volumeEnvelope", 0, 1, 0.05, (v) => v.toFixed(2))), /* @__PURE__ */ import_react26.default.createElement(Row, { label: "清辅音保护", hint: "保护「s、sh、呼吸声」不被换得发怪；0.5 = 不保护" }, f.range("song.protect", 0, 0.5, 0.01, (v) => v.toFixed(2)))), /* @__PURE__ */ import_react26.default.createElement(Card, { fold: "song-netease", title: "网易云音乐", desc: "不登录也能唱免费歌；会员歌、版权歌要填网易云的 Cookie。" }, /* @__PURE__ */ import_react26.default.createElement(Row, { label: "Cookie（MUSIC_U）", hint: "电脑浏览器登录 music.163.com → F12 → 应用 / 存储 → Cookie → 复制 MUSIC_U 的值。只存在本机，不显示" }, f.secret("song.neteaseCookie", { size: "wide" })), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-mt-2" }, /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await get("/song/account");
        setAcct(r);
      } }, "检查登录"), acct ? /* @__PURE__ */ import_react26.default.createElement("span", { className: cx("ab-small", acct.ok ? "ab-ok-text" : "ab-warn-text") }, acct.ok ? "已登录：" + acct.nickname + (acct.vip ? "（会员）" : "（不是会员，只能下免费歌）") : acct.message) : null)), /* @__PURE__ */ import_react26.default.createElement(Card, { title: "试唱", desc: "搜一首歌让ta唱，做好会发到你的 QQ 私聊。" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-flex ab-wrap" }, /* @__PURE__ */ import_react26.default.createElement("input", { className: "ab-input ab-grow-wide", placeholder: "歌名，可以带歌手：小幸运 田馥甄", value: q, onChange: (e) => setQ(e.target.value), onKeyDown: (e) => {
        if (isEnterSubmit(e)) void search();
      } }), /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, onClick: search, disabled: !q.trim() }, "搜索"), /* @__PURE__ */ import_react26.default.createElement("span", { className: "ab-muted ab-small" }, "变调"), /* @__PURE__ */ import_react26.default.createElement("input", { className: "ab-input sm", type: "number", min: -24, max: 24, value: pitch, onChange: (e) => setPitch(Number(e.target.value) || 0) })), found === null ? null : found.length === 0 ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-muted ab-mt-2" }, "没搜到") : /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-scroll-table ab-mt-3" }, /* @__PURE__ */ import_react26.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react26.default.createElement("tbody", null, found.map((x) => /* @__PURE__ */ import_react26.default.createElement("tr", { key: x.id }, /* @__PURE__ */ import_react26.default.createElement("td", null, x.name, x.vip ? /* @__PURE__ */ import_react26.default.createElement("span", { className: "ab-badge ab-ml-1" }, "会员") : null), /* @__PURE__ */ import_react26.default.createElement("td", { className: "ab-muted" }, x.artists), /* @__PURE__ */ import_react26.default.createElement("td", { className: "ab-muted" }, Math.floor(x.durationSec / 60) + ":" + String(x.durationSec % 60).padStart(2, "0")), /* @__PURE__ */ import_react26.default.createElement("td", null, /* @__PURE__ */ import_react26.default.createElement(Btn, { small: true, kind: "primary", disabled: !s.ready || !draft.song.enabled, onClick: () => sing(x) }, "唱给我听"))))))), !draft.song.enabled ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "先打开上面的「翻唱」开关并保存。") : null, s.current ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-note ab-mt-3" }, /* @__PURE__ */ import_react26.default.createElement("i", { className: "ab-spin" }), " 正在唱「" + s.current.title + "」：" + s.current.stage + (s.queue.length ? "（后面还有 " + s.queue.length + " 首）" : "")) : null, s.history.length ? /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-list ab-mt-3" }, s.history.map((x, i) => /* @__PURE__ */ import_react26.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "meta" }, timeAgo(x.at)), /* @__PURE__ */ import_react26.default.createElement("div", { className: "body" }, (x.ok ? "✓ " : "✗ ") + x.title + (x.voice ? " · " + x.voice + (x.pitch ? " " + (x.pitch > 0 ? "+" : "") + x.pitch : "") : ""), /* @__PURE__ */ import_react26.default.createElement("div", { className: "ab-muted ab-small" }, x.message))))) : null));
    }

    // client/src/pages/Stickers.tsx
    var import_react27 = __toESM(require("react"), 1);
    var QFACE_IMG = (id) => "https://koishi.js.org/QFace/assets/qq_emoji/" + id + "/png/" + id + ".png";
    var STICKER_PAGE_SIZE = 60;
    function FaceMapCard() {
      const [data, setData] = (0, import_react27.useState)(null);
      const [q, setQ] = (0, import_react27.useState)("");
      const [kind, setKind] = (0, import_react27.useState)("all");
      const [copied, setCopied] = (0, import_react27.useState)("");
      (0, import_react27.useEffect)(() => {
        let alive = true;
        get("/panel/faces").then((r) => {
          if (alive && r && r.ok !== false) setData(r);
        }).catch(() => {
        });
        return () => {
          alive = false;
        };
      }, []);
      const faces = data ? data.faces || [] : [];
      const emojis = data ? data.emojis || [] : [];
      const all = [
        ...faces.map((x) => ({ kind: "face", name: String(x.name), id: String(x.id), label: String(x.name) })),
        ...emojis.map((x) => ({ kind: "emoji", name: String(x.name), id: String(x.id), label: x.char + " " + x.name }))
      ];
      const key = String(q || "").trim().toLowerCase();
      const rows = all.filter((x) => (kind === "all" || x.kind === kind) && (!key || x.name.toLowerCase().includes(key) || x.id.includes(key) || x.label.toLowerCase().includes(key)));
      const doCopy = (x) => {
        void clipboard(x.id).catch(() => {
        });
        setCopied(x.id);
        setTimeout(() => setCopied(""), 1200);
      };
      return /* @__PURE__ */ import_react27.default.createElement(Card, { title: "可用映射" + (all.length ? "（" + all.length + " 条）" : ""), desc: "两种编号混着用都行。点一行复制编号，填进贴表情或让她自己挑。" }, /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-flex ab-gap-2 ab-mb-2 ab-wrap" }, /* @__PURE__ */ import_react27.default.createElement(
        Seg,
        {
          value: kind,
          options: [{ value: "all", label: "全部" }, { value: "face", label: "QQ 表情 " + faces.length }, { value: "emoji", label: "emoji " + emojis.length }],
          onChange: setKind
        }
      ), /* @__PURE__ */ import_react27.default.createElement("input", { className: "ab-input ab-input-sm", placeholder: "搜名字或编号", value: q, onChange: (e) => setQ(e.target.value) }), copied ? /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-small ab-ok-text" }, "已复制 " + copied) : null), data === null ? /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-muted ab-small" }, "正在读表情目录…") : rows.length === 0 ? /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-muted ab-small" }, "没有匹配的") : /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-emoji-grid" }, rows.map((x) => /* @__PURE__ */ import_react27.default.createElement(
        "button",
        {
          key: x.kind + x.id,
          type: "button",
          className: "ab-emoji-chip",
          title: "复制 " + x.id,
          onClick: () => doCopy(x)
        },
        /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-emoji-name" }, x.kind === "face" ? /* @__PURE__ */ import_react27.default.createElement(
          "img",
          {
            className: "ab-emoji-icon",
            src: QFACE_IMG(x.id),
            alt: "",
            width: 18,
            height: 18,
            loading: "lazy",
            onError: (e) => {
              e.currentTarget.style.visibility = "hidden";
            }
          }
        ) : null, /* @__PURE__ */ import_react27.default.createElement("span", null, x.kind === "emoji" ? x.label : x.name)),
        /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-emoji-code" }, x.id)
      ))));
    }
    function StickerCell({ it, onChanged, toast, picking, selected, onToggle }) {
      const [name, setName] = (0, import_react27.useState)(it.name || "");
      const tagText = (it.tags || []).join(" ");
      const [tags, setTags] = (0, import_react27.useState)(tagText);
      (0, import_react27.useEffect)(() => {
        setName(it.name || "");
      }, [it.name]);
      (0, import_react27.useEffect)(() => {
        setTags((it.tags || []).join(" "));
      }, [(it.tags || []).join(" ")]);
      const save = async (body, label) => {
        const r = await post("/sticker/rename", { md5: it.md5, ...body });
        toast(r.ok ? label + "改好了" : "没改成：" + (r.message || "找不到这张表情"), r.ok ? "ok" : "err");
        if (r.ok) onChanged();
      };
      const confirm = useConfirm();
      return /* @__PURE__ */ import_react27.default.createElement(
        "div",
        {
          className: cx("ab-sticker", picking && "pick", selected && "on"),
          onClick: picking ? () => onToggle(it.md5) : void 0,
          title: picking ? selected ? "再点一下取消选中" : "点一下选中这张" : void 0
        },
        /* @__PURE__ */ import_react27.default.createElement("img", { src: API + "/sticker/image?md5=" + it.md5, alt: it.name || "表情", loading: "lazy" }),
        it.variantOf ? /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-badge ab-sticker-tag-left", title: "同名表情的变体" }, "变体") : null,
        picking ? /* @__PURE__ */ import_react27.default.createElement("span", { className: "ck" }, selected ? "✓" : "") : null,
        it.primary ? /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-badge ab-sticker-tag-right", title: "同名表情的主图" }, "主图") : null,
        /* @__PURE__ */ import_react27.default.createElement(
          "input",
          {
            className: "nm",
            value: name,
            placeholder: "未命名（点这里改）",
            title: "名字 / 备注，最多 12 字",
            maxLength: 12,
            readOnly: Boolean(picking),
            tabIndex: picking ? -1 : void 0,
            onChange: (e) => setName(e.target.value),
            onBlur: () => {
              if (!picking && name !== (it.name || "")) void save({ name }, "名字");
            }
          }
        ),
        /* @__PURE__ */ import_react27.default.createElement(
          "input",
          {
            className: "tg",
            value: tags,
            placeholder: "加标签，空格隔开",
            title: "标签，空格或逗号隔开，最多 5 个",
            readOnly: Boolean(picking),
            tabIndex: picking ? -1 : void 0,
            onChange: (e) => setTags(e.target.value),
            onBlur: () => {
              if (!picking && tags.trim() !== tagText) {
                void save({ tags: tags.split(/[\s,，、#]+/).map((x) => x.trim()).filter(Boolean).slice(0, 5) }, "标签");
              }
            }
          }
        ),
        picking ? null : /* @__PURE__ */ import_react27.default.createElement(Btn, { small: true, kind: "danger", title: "删除", onClick: async () => {
          if (!await confirm.ask("删掉这张表情？", { hint: "QQ 收藏里也会删。", confirmLabel: "删掉" })) return;
          await post("/sticker/delete", { md5: it.md5 });
          onChanged();
        } }, "✕"),
        !picking && it.name ? /* @__PURE__ */ import_react27.default.createElement(Btn, { small: true, kind: "ghost", title: "同名表情默认发这张", onClick: async () => {
          const r = await post("/sticker/primary", { md5: it.md5 });
          notify(toast, r, "设为主图了");
          if (r.ok) onChanged();
        } }, "主图") : null,
        confirm.node
      );
    }
    function Stickers({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [items, setItems] = (0, import_react27.useState)(null);
      const fileRef = (0, import_react27.useRef)(null);
      const [loadErr, setLoadErr] = (0, import_react27.useState)("");
      const mountedRef = (0, import_react27.useRef)(true);
      const load = async (signal) => {
        try {
          const r = await get("/stickers", { signal });
          if (!mountedRef.current || signal?.aborted || r?.aborted) return;
          if (r && r.ok !== false) {
            setItems(r.items || []);
            setLoadErr("");
          } else {
            setItems([]);
            setLoadErr(r?.message || "读不到表情库");
          }
        } catch (e) {
          if (mountedRef.current && !signal?.aborted) {
            setItems([]);
            setLoadErr("连不上插件：" + errMsg(e));
          }
        }
      };
      (0, import_react27.useEffect)(() => {
        mountedRef.current = true;
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void load(controller?.signal);
        return () => {
          mountedRef.current = false;
          controller?.abort();
        };
      }, []);
      const [newName, setNewName] = (0, import_react27.useState)("");
      const [models, setModels] = (0, import_react27.useState)(null);
      (0, import_react27.useEffect)(() => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void get("/models", { signal: controller?.signal }).then((r) => {
          if (!controller?.signal.aborted && !r?.aborted) setModels(r.list || []);
        }).catch(() => {
          if (!controller?.signal.aborted) setModels([]);
        });
        return () => controller?.abort();
      }, []);
      const cm = draft.stickers && draft.stickers.captionModel || {};
      const cmKey = cm.provider && cm.model ? cm.provider + "::" + cm.model : "";
      const cmHit = cmKey && models ? models.find((m) => m.provider + "::" + m.model === cmKey) : null;
      const pickCaptionModel = (v) => {
        const [p = "", ...rest] = String(v || "").split("::");
        setDraft(setPath(setPath(draft, "stickers.captionModel.provider", v ? p : ""), "stickers.captionModel.model", v ? rest.join("::") : ""));
      };
      const [picking, setPicking] = (0, import_react27.useState)(false);
      const [pickedSet, setPickedSet] = (0, import_react27.useState)(() => /* @__PURE__ */ new Set());
      const [page, setPage] = (0, import_react27.useState)(0);
      const [dropQQ, setDropQQ] = (0, import_react27.useState)(true);
      const [job, setJob] = (0, import_react27.useState)(null);
      const [redoAll, setRedoAll] = (0, import_react27.useState)(false);
      const shown = (0, import_react27.useRef)(0);
      const jobRunning = Boolean(job && job.running);
      const confirm = useConfirm();
      (0, import_react27.useEffect)(() => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void get("/sticker/caption-status", { signal: controller?.signal }).then((r) => {
          if (!controller?.signal.aborted && !r?.aborted && r && r.running) {
            shown.current = r.done || 0;
            setJob(r);
          }
        });
        return () => controller?.abort();
      }, []);
      usePolling(async (signal) => {
        const r = await get("/sticker/caption-status", { signal });
        if (!mountedRef.current || signal?.aborted || !r || r.aborted || r.ok === false) return;
        setJob(r);
        if (!r.running) {
          void load(signal);
          toast(r.message || "整理完了", r.failed ? "err" : "ok");
          return "stop";
        }
        if ((r.done || 0) - shown.current >= 5) {
          shown.current = r.done || 0;
          void load(signal);
        }
      }, 2e3, [jobRunning], { enabled: jobRunning, immediate: false });
      const startCaption = async () => {
        const r = await post("/sticker/caption-all", { all: redoAll });
        if (!r.ok) {
          toast(r.message || "没开始", "err");
          return;
        }
        toast(r.message || "开始了");
        if (!r.total) return;
        shown.current = 0;
        setJob({ running: true, total: r.total, done: 0, ok: 0, failed: 0, skipped: 0, last: "" });
      };
      const toggle = (md5) => setPickedSet((cur) => {
        const next = new Set(cur);
        if (next.has(md5)) next.delete(md5);
        else next.add(md5);
        return next;
      });
      const allPicked = Boolean(items && items.length && pickedSet.size === items.length);
      const dropPicked = async () => {
        if (!pickedSet.size) return;
        const n = pickedSet.size;
        const ask = dropQQ ? "删掉选中的 " + n + " 张表情？（QQ 收藏里也会一起删）" : "删掉选中的 " + n + " 张表情？（只删本地库，QQ 收藏保留）";
        if (!await confirm.ask(ask, { confirmLabel: "继续" })) return;
        const r = await post("/sticker/delete-batch", { md5s: [...pickedSet], fromQQ: dropQQ });
        notify(toast, r, "删掉了 " + n + " 张");
        setPickedSet(/* @__PURE__ */ new Set());
        void load();
      };
      const upload = async (files) => {
        const list = [...files || []];
        if (!list.length) return;
        let ok = 0;
        const errs = [];
        for (const file of list) {
          if (file.size > 5 * 1024 * 1024) {
            errs.push(file.name + " 超过 5MB");
            continue;
          }
          try {
            const data = await new Promise((res, rej) => {
              const fr = new FileReader();
              fr.onload = () => res(String(fr.result || ""));
              fr.onerror = () => rej(new Error("读不了这个文件"));
              fr.readAsDataURL(file);
            });
            const r = await post("/sticker/upload", { data, name: list.length === 1 ? newName.trim().slice(0, 12) : "" });
            if (r.ok) ok++;
            else errs.push(file.name + "：" + (r.reason || r.message || "没加成功"));
          } catch (e) {
            errs.push(file.name + "：" + errMsg(e));
          }
        }
        setNewName("");
        toast(errs.length ? (ok ? `加好 ${ok} 张；` : "") + errs.join("；") : `加好了 ${ok} 张`, errs.length ? "err" : "ok");
        void load();
      };
      const bar = picking ? [
        /* @__PURE__ */ import_react27.default.createElement("span", { key: "n", className: "ab-muted ab-small" }, "已选 " + pickedSet.size + " 张"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "all", small: true, kind: "ghost", onClick: () => setPickedSet(allPicked ? /* @__PURE__ */ new Set() : new Set((items || []).map((i) => i.md5))) }, allPicked ? "全不选" : "全选"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "inv", small: true, kind: "ghost", onClick: () => setPickedSet((cur) => new Set((items || []).map((i) => i.md5).filter((md5) => !cur.has(md5)))) }, "反选"),
        /* @__PURE__ */ import_react27.default.createElement("label", { key: "qq", className: "ab-small ab-muted", title: "取消勾选就只删本地库，QQ 收藏里的表情留着" }, /* @__PURE__ */ import_react27.default.createElement("input", { type: "checkbox", checked: dropQQ, onChange: (e) => setDropQQ(e.target.checked) }), " 连 QQ 收藏一起删"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "del", small: true, kind: "danger", disabled: !pickedSet.size, onClick: dropPicked }, "删除所选"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "end", small: true, kind: "ghost", onClick: () => {
          setPicking(false);
          setPickedSet(/* @__PURE__ */ new Set());
        } }, "取消多选")
      ] : [
        /* @__PURE__ */ import_react27.default.createElement("input", { key: "file", ref: fileRef, type: "file", accept: "image/*", multiple: true, className: "ab-hidden-input", onChange: (e) => {
          void upload(e.target.files);
          e.target.value = "";
        } }),
        /* @__PURE__ */ import_react27.default.createElement("input", { key: "name", className: "ab-input ab-input-sm", placeholder: "名字（可不填）", value: newName, onChange: (e) => setNewName(e.target.value) }),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "up", small: true, onClick: () => fileRef.current && fileRef.current.click() }, "＋ 上传"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "imp", small: true, title: "把机器人号 QQ「我喜欢的」里已有的表情导进来", onClick: async () => {
          toast("正在从 QQ 收藏导入…");
          const r = await post("/sticker/import-qq");
          toast(r.message, r.ok === false ? "err" : "ok");
          void load();
        } }, "从 QQ 收藏导入"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "ai", small: true, kind: "primary", disabled: jobRunning, title: "用「起名用的模型」看图（默认跟随聊天模型），给还没有名字或标签的表情起名字、打标签（后台跑，可以关掉面板）", onClick: startCaption }, "AI 补全标签"),
        /* @__PURE__ */ import_react27.default.createElement("label", { key: "redo", className: "ab-small ab-muted ab-checkline", title: "勾上以后连已经有名字的也重新起一遍（会重新花模型调用）" }, /* @__PURE__ */ import_react27.default.createElement("input", { type: "checkbox", checked: redoAll, onChange: (e) => setRedoAll(e.target.checked) }), " 全部重做"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "pick", small: true, kind: "ghost", onClick: () => {
          setPicking(true);
          setPickedSet(/* @__PURE__ */ new Set());
        } }, "多选"),
        /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "reload", small: true, kind: "ghost", onClick: () => {
          void load();
        } }, "刷新")
      ];
      const totalPages = items ? Math.max(1, Math.ceil(items.length / STICKER_PAGE_SIZE)) : 1;
      const safePage = Math.min(page, totalPages - 1);
      const visibleItems = items ? items.slice(safePage * STICKER_PAGE_SIZE, (safePage + 1) * STICKER_PAGE_SIZE) : [];
      const reactBase = Number(draft.stickers.reactChance ?? 0.12) || 0;
      return /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react27.default.createElement(Card, { title: "表情包", right: f.sw("stickers.enabled"), desc: "回复里写 <sticker:名字> 就会发对应的表情；也会按概率自动配一张。" }, /* @__PURE__ */ import_react27.default.createElement(Row, { label: "自动配表情的概率", hint: "默认 12%，仅在标签/语义或当前情绪匹配时附带，无匹配不盲抽" }, f.percent("stickers.autoChance")), /* @__PURE__ */ import_react27.default.createElement(Row, { label: "夹 QQ 小黄脸", hint: "回复里能夹 QQ 自带的系统表情（/捂脸 /斜眼笑 这种），和文字在同一条消息里" }, f.sw("stickers.faces")), /* @__PURE__ */ import_react27.default.createElement(Row, { label: "偷表情", hint: "别人发的表情包会被收藏（普通照片不收）。" }, f.sw("stickers.collect"), /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-muted" }, "从群里"), f.sw("stickers.fromGroups"), /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-muted" }, "从私聊"), f.sw("stickers.fromPrivate")), draft.stickers.collect ? /* @__PURE__ */ import_react27.default.createElement(Row, { label: "怎么偷", hint: "「ta挑」只递给ta看，喜欢才收；「只听管理员的」只在管理员私聊 / 这一轮只有管理员时ta才可自己收，有别人在场要管理员发话" }, f.choices("stickers.collectMode", [
        { value: "auto", label: "全都偷", desc: "看到就收，不用ta同意（默认，保持原行为）" },
        { value: "ask", label: "ta挑", desc: "先记着，给ta一句轻提示，喜欢才凭编号收" },
        { value: "owner", label: "只听管理员的", desc: "只有管理员私聊 / 只有管理员时ta才可自己收；别人在场要管理员发话" }
      ])) : null, /* @__PURE__ */ import_react27.default.createElement(Row, { label: "每小时最多收" }, f.num("stickers.maxPerHour", { min: 0 }), /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-muted" }, "张")), /* @__PURE__ */ import_react27.default.createElement(Row, { label: "表情库最多存", hint: "QQ 收藏表情有数量上限，满了就收不进去了。超过这个数会自动清掉最少用的偷来的表情（你自己加的不会动）" }, f.num("stickers.maxLibrary", { min: 20, max: 2e3 }), /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-muted" }, "张")), /* @__PURE__ */ import_react27.default.createElement(Row, { label: "看图起名", hint: "收下后让模型看图起个 12 字以内的备注；库里已有的名字可以点右边「AI 补全标签」批量补" }, f.sw("stickers.caption")), /* @__PURE__ */ import_react27.default.createElement(Row, { label: "起名用的模型", hint: "AI 补全标签 / 看图起名都要看图：留空就用「模型」页那个聊天模型，也可以单独挑一个 DSH 里已经接好的视觉模型。" }, /* @__PURE__ */ import_react27.default.createElement(
        Select,
        {
          value: cmKey,
          width: 320,
          options: [{ value: "", label: "跟随聊天模型", desc: "和「模型」页选的一样" }].concat((models || []).map((m) => ({
            value: m.provider + "::" + m.model,
            label: m.name + (m.vision === true ? "（能看图）" : m.vision === false ? "（不看图）" : ""),
            desc: m.provider,
            group: m.provider
          }))),
          onChange: pickCaptionModel
        }
      ), models === null ? /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-muted ab-small" }, " 正在查模型…") : null, cmHit && cmHit.vision === false ? /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-small ab-warn-text" }, " 这个模型看不了图，起名会被跳过") : null)), /* @__PURE__ */ import_react27.default.createElement(Card, { title: "表情库" + (items ? "（" + items.length + " 张）" : ""), right: /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-flex" }, bar) }, job ? /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-flex ab-mb-3" }, job.running ? /* @__PURE__ */ import_react27.default.createElement("i", { key: "s", className: "ab-spin" }) : /* @__PURE__ */ import_react27.default.createElement("span", { key: "k", className: job.failed ? "ab-warn-text" : "ab-ok-text" }, "✓"), /* @__PURE__ */ import_react27.default.createElement("span", { key: "t", className: "ab-small" }, job.running ? "AI 起名中 " + (job.done || 0) + " / " + (job.total || 0) + (job.model ? "（" + job.model + "）" : "") + (job.last ? "，刚起好「" + job.last + "」" : "") : job.message || "整理完了"), job.running ? /* @__PURE__ */ import_react27.default.createElement("div", { key: "bar", className: "ab-progress" }, /* @__PURE__ */ import_react27.default.createElement("i", { style: { width: Math.round((job.done || 0) / Math.max(job.total || 1, 1) * 100) + "%" } })) : null, job.running ? /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "stop", small: true, kind: "ghost", onClick: async () => {
        const r = await post("/sticker/caption-stop", {});
        toast(r.message || "停了");
      } }, "停") : /* @__PURE__ */ import_react27.default.createElement(Btn, { key: "ok", small: true, kind: "ghost", onClick: () => setJob(null) }, "知道了")) : null, loadErr ? /* @__PURE__ */ import_react27.default.createElement(ErrorBlock, { title: "读不到表情库", message: loadErr, hint: "表情存在数据目录 stickers/ 下。", onRetry: () => {
        void load();
      } }) : items === null ? /* @__PURE__ */ import_react27.default.createElement(Skeleton, { kind: "row", rows: 4, label: "正在读表情库" }) : items.length === 0 ? /* @__PURE__ */ import_react27.default.createElement(Empty, { icon: "🐳", title: "表情库还是空的", text: "别人在群里发真表情包时她会自己收；也可以点右上角上传，或者「从 QQ 收藏导入」机器人号已经收藏的表情。" }) : /* @__PURE__ */ import_react27.default.createElement("div", null, /* @__PURE__ */ import_react27.default.createElement("div", { className: cx("ab-stickers", picking && "picking") }, visibleItems.map((it) => /* @__PURE__ */ import_react27.default.createElement(StickerCell, { key: it.md5, it, onChanged: () => {
        void load();
      }, toast, picking, selected: pickedSet.has(it.md5), onToggle: toggle }))), items.length > STICKER_PAGE_SIZE ? /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-flex ab-between ab-mt-3" }, /* @__PURE__ */ import_react27.default.createElement("span", { className: "ab-small ab-muted" }, `第 ${safePage + 1} / ${totalPages} 页 · 共 ${items.length} 张`), /* @__PURE__ */ import_react27.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react27.default.createElement(Btn, { small: true, kind: "ghost", disabled: safePage <= 0, onClick: () => setPage((p) => Math.max(0, p - 1)) }, "上一页"), /* @__PURE__ */ import_react27.default.createElement(Btn, { small: true, kind: "ghost", disabled: safePage >= totalPages - 1, onClick: () => setPage((p) => Math.min(totalPages - 1, p + 1)) }, "下一页"))) : null)), /* @__PURE__ */ import_react27.default.createElement(Card, { title: "贴表情", right: f.sw("stickers.react"), desc: "默认开。通过群聊与心智门禁并经拟人阅读停顿后，按语境与心情给消息贴表情（抱怨、难过、求助与严肃提问自动避让）。emoji 直接给 Unicode 码点（🍬 127852、👍 128077），QQ 老表情是另一套编号（❓ 10068）。" }, /* @__PURE__ */ import_react27.default.createElement(Row, { label: "主动贴表情的概率", hint: "默认 12%，和「表情包」那张卡里的自动配表情各算各的，互不影响；心情好会更频繁" }, /* @__PURE__ */ import_react27.default.createElement(Range, { min: 0, max: 100, value: pct(draft.stickers.reactChance ?? 0.12), onChange: (v) => setDraft(setPath(draft, "stickers.reactChance", v / 100)), fmt: (v) => v + "%" })), /* @__PURE__ */ import_react27.default.createElement(Row, { label: "概率表", hint: "实际概率 = 拖拽条的值 × 心情系数（心情越高越爱贴；超过 100% 就是必贴）" }, /* @__PURE__ */ import_react27.default.createElement("table", { className: "ab-mood-table" }, /* @__PURE__ */ import_react27.default.createElement("thead", null, /* @__PURE__ */ import_react27.default.createElement("tr", null, /* @__PURE__ */ import_react27.default.createElement("td", null, "心情"), /* @__PURE__ */ import_react27.default.createElement("td", { className: "ab-right" }, "系数"), /* @__PURE__ */ import_react27.default.createElement("td", { className: "ab-right" }, "实际概率"))), /* @__PURE__ */ import_react27.default.createElement("tbody", null, REACT_MOOD_BANDS.map(([label, mult]) => /* @__PURE__ */ import_react27.default.createElement("tr", { key: label }, /* @__PURE__ */ import_react27.default.createElement("td", null, label), /* @__PURE__ */ import_react27.default.createElement("td", { className: "ab-right" }, mult + "×"), /* @__PURE__ */ import_react27.default.createElement("td", { className: "ab-right" }, Math.min(100, Math.round(reactBase * mult * 1e3) / 10) + "%")))))), /* @__PURE__ */ import_react27.default.createElement(Row, { label: "每小时上限", hint: "每个会话单独算，免得在热闹的群里刷屏" }, f.range("stickers.reactMaxPerHour", 0, 60, 1, (v) => v + " 次"))), /* @__PURE__ */ import_react27.default.createElement(FaceMapCard, null), confirm.node);
    }

    // client/src/pages/Video.tsx
    var import_react28 = __toESM(require("react"), 1);
    var PROVIDER_OPTS = [
      { value: "local", label: "本地脚本" },
      { value: "minimax", label: "MiniMax 海螺" },
      { value: "custom", label: "自定义 HTTP" }
    ];
    var RESOLUTION_OPTS = [
      { value: "1080P", label: "1080P 高清" },
      { value: "768P", label: "768P 标准" }
    ];
    var DURATION_OPTS = [
      { value: 6, label: "6 秒" },
      { value: 10, label: "10 秒" }
    ];
    var METHOD_OPTS = [
      { value: "POST", label: "POST" },
      { value: "GET", label: "GET" }
    ];
    function Video({ draft, setDraft, toast, go }) {
      const f = useField(draft, setDraft);
      const [st, setSt] = (0, import_react28.useState)(null);
      const [vu, setVu] = (0, import_react28.useState)(null);
      const [localVideo, setLocalVideo] = (0, import_react28.useState)(null);
      const [busy, setBusy] = (0, import_react28.useState)("");
      const [testResult, setTestResult] = (0, import_react28.useState)(null);
      const load = () => {
        void get("/video/status").then((r) => {
          if (r && r.ok !== false) setSt(r);
        }).catch(() => {
        });
        void get("/video/understand/status").then((r) => {
          if (r && r.ok !== false) setVu(r);
        }).catch(() => {
        });
        void get("/local/status").then((r) => {
          if (r && r.ok !== false) {
            const hit = (r.list || []).find((x) => x.slot === "video") || null;
            setLocalVideo(hit);
          }
        }).catch(() => {
        });
      };
      (0, import_react28.useEffect)(() => {
        load();
      }, []);
      const provider = String(draft.video?.provider || "local");
      const pending = Array.isArray(st?.pending) ? st.pending : [];
      const runTest = async () => {
        setBusy("test");
        setTestResult(null);
        try {
          const r = await post("/video/test", { video: draft.video });
          setTestResult({ ok: Boolean(r.ok), message: String(r.message || (r.ok ? "连通测试通过" : "连通检查未通过")) });
          notify(toast, r, "连通测试通过");
        } catch (e) {
          const msg = errMsg(e);
          setTestResult({ ok: false, message: msg });
          toast(msg, "err");
        } finally {
          setBusy("");
        }
      };
      const handleConfirm = async (id, action) => {
        setBusy(id + action);
        try {
          const r = await post("/video/confirm", { id, action });
          notify(toast, r);
          load();
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy("");
        }
      };
      const clearUnderstandCache = async () => {
        setBusy("clear-vu");
        try {
          const r = await post("/video/understand/cache/clear", {});
          notify(toast, r);
          load();
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy("");
        }
      };
      return /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react28.default.createElement(
        Card,
        {
          section: "video-backend",
          title: "生视频后端",
          desc: "支持本机 ComfyUI/脚本、MiniMax Hailuo 官方接口与通用异步 HTTP 轮询后端。统一提供跨平台工具 generate_video 与兼容别名 qq_generate_video。",
          right: /* @__PURE__ */ import_react28.default.createElement("span", { className: cx("ab-badge", st?.active ? "on" : "") }, st?.running ? "正在生成" : st?.active ? "已就绪" : "未就绪")
        },
        /* @__PURE__ */ import_react28.default.createElement(Row, { label: "生成方式", hint: "远程接口默认先在聊天里让对方回复「确认」再发起计费生成" }, /* @__PURE__ */ import_react28.default.createElement(
          Seg,
          {
            value: provider,
            options: PROVIDER_OPTS,
            onChange: (val) => setDraft(setPath(draft, "video.provider", String(val)))
          }
        )),
        provider === "minimax" ? /* @__PURE__ */ import_react28.default.createElement(import_react28.default.Fragment, null, /* @__PURE__ */ import_react28.default.createElement(Row, { label: "API 地址", hint: "海外默认 https://api.minimax.io，国内可用 https://api.minimaxi.com" }, f.text("video.minimax.baseUrl", { placeholder: "https://api.minimax.io" })), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "API Key", hint: "仅用于服务端 Bearer 鉴权，面板不回显原文" }, f.secret("video.minimax.apiKey")), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "模型", hint: "推荐 MiniMax-Hailuo-2.3 或 Hailuo-2.3-Fast" }, f.text("video.minimax.model", { placeholder: "MiniMax-Hailuo-2.3" })), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "默认时长与清晰度" }, /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react28.default.createElement(
          Seg,
          {
            value: Number(draft.video?.minimax?.duration) === 10 ? 10 : 6,
            options: DURATION_OPTS,
            onChange: (val) => setDraft(setPath(draft, "video.minimax.duration", Number(val)))
          }
        ), /* @__PURE__ */ import_react28.default.createElement(
          Seg,
          {
            value: draft.video?.minimax?.resolution === "768P" ? "768P" : "1080P",
            options: RESOLUTION_OPTS,
            onChange: (val) => setDraft(setPath(draft, "video.minimax.resolution", String(val)))
          }
        )))) : null,
        provider === "custom" ? /* @__PURE__ */ import_react28.default.createElement(import_react28.default.Fragment, null, /* @__PURE__ */ import_react28.default.createElement(Row, { label: "创建任务 URL", hint: "只允许公网 HTTP/HTTPS；支持 {prompt}、{seconds}、{reqid}" }, f.text("video.custom.createUrl", { placeholder: "https://api.example.com/v1/videos" })), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "请求方式与 API Key" }, /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react28.default.createElement(
          Seg,
          {
            value: draft.video?.custom?.createMethod === "GET" ? "GET" : "POST",
            options: METHOD_OPTS,
            onChange: (val) => setDraft(setPath(draft, "video.custom.createMethod", String(val)))
          }
        ), f.secret("video.custom.apiKey"))), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "创建请求头", hint: "一行一个 Header；可用 {{apiKey}} 占位符" }, f.area("video.custom.createHeaders", { rows: 2, placeholder: "Authorization: Bearer {{apiKey}}" })), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "创建请求体", hint: "JSON 模板；{prompt} 会自动转义" }, f.area("video.custom.createBody", { rows: 3, placeholder: '{"prompt":{prompt},"seconds":{seconds}}' })), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "轮询 URL", hint: "支持 {taskId}；与 taskIdPath、videoUrlPath 配合完成异步轮询" }, f.text("video.custom.pollUrl", { placeholder: "https://api.example.com/v1/videos/{taskId}" })), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "JSON 取值路径", hint: "taskId / status / videoUrl（点分路径）" }, /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex" }, f.text("video.custom.taskIdPath", { size: "sm", placeholder: "task_id" }), f.text("video.custom.statusPath", { size: "sm", placeholder: "status" }), f.text("video.custom.videoUrlPath", { size: "sm", placeholder: "video_url" }))), /* @__PURE__ */ import_react28.default.createElement("details", { className: "ab-param-details ab-mt-2" }, /* @__PURE__ */ import_react28.default.createElement("summary", null, "轮询与状态判定高级参数"), /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-grid ab-mt-2" }, /* @__PURE__ */ import_react28.default.createElement(Row, { label: "轮询请求头", hint: "留空则沿用创建请求头；支持 {{apiKey}} 占位符" }, f.area("video.custom.pollHeaders", { rows: 2, placeholder: "Authorization: Bearer {{apiKey}}" })), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "成功/失败状态值", hint: "逗号分隔的状态匹配词（不区分大小写）" }, /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex" }, f.text("video.custom.successValues", { placeholder: "Success,success,completed,succeeded,done" }), f.text("video.custom.failValues", { placeholder: "Fail,fail,failed,error,cancelled" }))), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "轮询间隔与超时（毫秒）", hint: "起始退避间隔 500–30000 ms；最长等待 10000–1800000 ms" }, /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex" }, f.num("video.custom.pollIntervalMs", { min: 500, max: 3e4, step: 500 }), f.num("video.custom.maxPollMs", { min: 1e4, max: 18e5, step: 1e4 })))))) : null,
        /* @__PURE__ */ import_react28.default.createElement(Row, { label: "生成前确认门控", hint: "开启后在聊天触发远程计费后端生成前需明确回复「确认」或在此放行，防止误扣费（local 本地脚本直接运行）" }, f.sw("video.confirmBeforeGenerate")),
        /* @__PURE__ */ import_react28.default.createElement(Row, { label: "自动提示词扩写", hint: "用模型把简短想法润色成带镜头语言的分镜描述，失败自动退回原句" }, f.sw("video.expandPrompt")),
        /* @__PURE__ */ import_react28.default.createElement(Row, { label: "生成后 4 帧自检", hint: "调用可复用视频理解模块抽取 4 个时间点，交给 VLM 检查画面质量" }, f.sw("video.selfCheck")),
        /* @__PURE__ */ import_react28.default.createElement(Row, { label: "连通性校验" }, /* @__PURE__ */ import_react28.default.createElement(Btn, { small: true, kind: "primary", disabled: Boolean(busy), onClick: runTest }, busy === "test" ? "正在检查…" : "测试连通性"), testResult ? /* @__PURE__ */ import_react28.default.createElement("span", { role: "status", "aria-live": "polite", className: cx("ab-small", testResult.ok ? "ab-ok-text" : "ab-err-text") }, testResult.message) : null)
      ), pending.length > 0 ? /* @__PURE__ */ import_react28.default.createElement(Card, { id: "video-confirm-queue", title: "待确认的生成请求", desc: "以下请求等待发起方回复「确认」或由面板放行，5 分钟未答将自动作废。" }, pending.map((item) => /* @__PURE__ */ import_react28.default.createElement(Row, { key: item.id, label: `${item.provider} · ${item.chatId}`, hint: `单号 ${item.id} · ${item.prompt}` }, /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react28.default.createElement(Btn, { small: true, kind: "primary", disabled: Boolean(busy), onClick: () => handleConfirm(item.id, "confirm") }, "确认生成"), /* @__PURE__ */ import_react28.default.createElement(Btn, { small: true, kind: "ghost", disabled: Boolean(busy), onClick: () => handleConfirm(item.id, "cancel") }, "取消"))))) : null, /* @__PURE__ */ import_react28.default.createElement(Card, { section: "video-understand", title: "视频理解管线与缓存", desc: "三级渐进分析（字幕直读 → 音轨 ASR → FFmpeg 抽帧 VLM），内置内容哈希缓存与体积/时长限制。" }, /* @__PURE__ */ import_react28.default.createElement(Row, { label: "抽帧与理解能力" }, /* @__PURE__ */ import_react28.default.createElement("span", { className: cx("ab-small", vu?.ffmpegReady ? "ab-ok-text" : "ab-muted") }, vu?.ffmpegReady ? "● ffmpeg 已就绪，可解析音轨与抽取关键帧" : "未检测到 ffmpeg（仅支持外挂字幕）")), /* @__PURE__ */ import_react28.default.createElement(Row, { label: "哈希缓存条目" }, /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react28.default.createElement("span", { className: "ab-small" }, `${vu?.entries ?? 0} / ${vu?.maxEntries ?? 64} 条`), /* @__PURE__ */ import_react28.default.createElement(Btn, { small: true, disabled: Boolean(busy), onClick: clearUnderstandCache }, "清空缓存"))), st?.lastJob ? /* @__PURE__ */ import_react28.default.createElement(Row, { label: "最近一次任务", hint: `${st.lastJob.provider} · ${timeAgo(st.lastJob.at)}` }, /* @__PURE__ */ import_react28.default.createElement("span", { className: cx("ab-small", st.lastJob.ok ? "ab-ok-text" : "ab-err-text") }, st.lastJob.ok ? `生成成功${st.lastJob.selfCheck?.summary ? " · 自检：" + st.lastJob.selfCheck.summary : ""}` : `失败：${st.lastJob.error || "未知原因"}`)) : null), provider === "local" ? /* @__PURE__ */ import_react28.default.createElement(Card, { id: "video-local-summary", title: "本地视频脚本", desc: "本地视频脚本的模板生成、确认、开关与超时已收口到「安全与本地运行 → 本地接口与 FFmpeg」。" }, /* @__PURE__ */ import_react28.default.createElement(
        Row,
        {
          label: "脚本状态",
          hint: localVideo?.last ? "上次" + (localVideo.last.ok ? "成功：" + (localVideo.last.message || "") : "出错：" + (localVideo.last.message || "")) : void 0
        },
        /* @__PURE__ */ import_react28.default.createElement("div", { className: "ab-flex ab-wrap" }, /* @__PURE__ */ import_react28.default.createElement("span", { className: cx("ab-small", localVideo?.active ? "ab-ok-text" : "ab-muted") }, !localVideo ? "正在读取本地脚本状态…" : localVideo.active ? "● 正在由本地脚本接管" : !localVideo.exists ? "尚未生成本地视频脚本" : !localVideo.approved ? "脚本尚未确认（不会执行）" : !localVideo.enabled ? "脚本已就绪，开关未开启" : "未就绪"), go ? /* @__PURE__ */ import_react28.default.createElement(Btn, { small: true, kind: "primary", onClick: () => go("runtime", { subTab: "local" }) }, "前往本地接口配置 →") : null)
      )) : null);
    }

    // client/src/pages/Voice.tsx
    var import_react29 = __toESM(require("react"), 1);
    function BreezeVoices({ b, draft, setDraft }) {
      const [list, setList] = (0, import_react29.useState)(null);
      const [err, setErr] = (0, import_react29.useState)("");
      const [busy, setBusy] = (0, import_react29.useState)(false);
      const load = async () => {
        setBusy(true);
        setErr("");
        try {
          const r = await get("/voice/breeze-voices");
          if (r && r.ok) setList(r.voices || []);
          else setErr(r?.message || "拉不到音色列表");
        } catch (e) {
          setErr(errMsg(e));
        } finally {
          setBusy(false);
        }
      };
      const cur = String(b?.voiceId || "");
      const opts = (list || []).map((v) => ({ value: v.id, label: v.name || v.id, desc: [v.origin === "cloned" ? "克隆" : v.origin, v.desc].filter(Boolean).join(" · ") || void 0 }));
      if (list && cur && !opts.some((o) => o.value === cur)) opts.unshift({ value: cur, label: cur, desc: "当前配置里的音色（不在列表里）" });
      return /* @__PURE__ */ import_react29.default.createElement("div", null, /* @__PURE__ */ import_react29.default.createElement(Row, { label: "Breeze 音色", hint: list ? "共 " + list.length + " 个，选一个就填进上面的音色 id" : "点「列出音色」从 Breeze 拉列表，选中自动填 id，不用去官网抄" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex" }, list ? /* @__PURE__ */ import_react29.default.createElement(Select, { width: 340, value: cur, options: opts, onChange: (v) => setDraft(setPath(draft, "voice.breeze.voiceId", v)) }) : null, /* @__PURE__ */ import_react29.default.createElement(Btn, { small: true, kind: "ghost", disabled: busy, onClick: load }, busy ? "拉取中…" : list ? "刷新" : "列出音色"))), err ? /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-note warn ab-mt-2" }, err) : null);
    }
    function BreezeQuota({ b, toast }) {
      const [st, setSt] = (0, import_react29.useState)(null);
      const [busy, setBusy] = (0, import_react29.useState)("");
      const load = () => get("/voice/breeze-status").then((r) => setSt(r && r.ok !== false ? r : null)).catch(() => setSt(null));
      (0, import_react29.useEffect)(() => {
        void load();
      }, [b?.mode, b?.keySet, b?.emailSet, b?.autoClaim]);
      const claim = async () => {
        setBusy("claim");
        try {
          const r = await post("/voice/breeze-claim", {});
          notify(toast, r, "领完了");
          void load();
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy("");
        }
      };
      if (b?.mode === "local") return /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-muted ab-small" }, "本地自建模式：不查额度，也不用登录。");
      const when = st?.lastClaimAt ? new Date(st.lastClaimAt).toLocaleString() : "";
      return /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-note ab-mt-2" }, st ? [
        /* @__PURE__ */ import_react29.default.createElement("div", { key: "a" }, st.online ? "云端在线" + (st.balance == null ? "" : "（额度 " + st.balance + "）") : "云端离线" + (st.note ? "：" + st.note : "")),
        when ? /* @__PURE__ */ import_react29.default.createElement("div", { key: "b", className: "ab-muted ab-small" }, "上次领取：" + when + (st.lastTier ? "（" + st.lastTier + "）" : "")) : null,
        !st.emailSet ? /* @__PURE__ */ import_react29.default.createElement("div", { key: "c", className: "ab-muted ab-small" }, "填了邮箱密码才能自动领每日额度。") : null
      ] : /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-muted ab-small" }, "正在查额度…"), /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-mt-2" }, /* @__PURE__ */ import_react29.default.createElement(Btn, { small: true, disabled: busy === "claim" || !st?.emailSet, onClick: claim }, busy === "claim" ? "领取中…" : "领取今日额度")));
    }
    function DoubaoSection({ draft, setDraft, toast, onPreview }) {
      const f = useField(draft, setDraft);
      const [presets, setPresets] = (0, import_react29.useState)([]);
      const [query, setQuery] = (0, import_react29.useState)("");
      const [ver, setVer] = (0, import_react29.useState)("all");
      (0, import_react29.useEffect)(() => {
        void get("/voice/doubao-voices").then((r) => {
          if (r && Array.isArray(r.voices)) setPresets(r.voices);
        }).catch(() => {
        });
      }, []);
      const q = query.trim().toLowerCase();
      const filtered = presets.filter((v) => (ver === "all" || v.version === ver) && (!q || v.name.toLowerCase().includes(q) || v.id.toLowerCase().includes(q) || v.desc.toLowerCase().includes(q)));
      const currentVoice = String(draft.voice.doubao?.voiceType || "");
      return /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react29.default.createElement(Row, { label: "服务地址", hint: "默认火山豆包 v3 单向流式接口" }, f.text("voice.doubao.url", { size: "wide", placeholder: "https://openspeech.bytedance.com/api/v3/tts/unidirectional" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "API Key", hint: "新版控制台单串密钥（X-Api-Key），已保存不回显" }, f.secret("voice.doubao.apiKey", { size: "wide" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "或 AppID / Token", hint: "若使用旧版 AppID + Access Token 鉴权，两项填全即可" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex" }, f.text("voice.doubao.appId", { placeholder: "App ID" }), f.secret("voice.doubao.accessToken", { fallback: "Access Token" }))), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "模型代次", hint: "auto 按音色名后缀自动匹配 seed-tts-2.0 / seed-tts-1.0，避免 55000000 资源不匹配" }, /* @__PURE__ */ import_react29.default.createElement(
        Seg,
        {
          value: draft.voice.doubao?.modelVersion || "auto",
          options: [{ value: "auto", label: "自动匹配" }, { value: "2.0", label: "Seed 2.0" }, { value: "1.0", label: "Seed 1.0" }],
          onChange: (v) => setDraft(setPath(draft, "voice.doubao.modelVersion", String(v)))
        }
      )), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "音色 ID", hint: "可直接选下方预置音色，或填写自定义 S_ 声音复刻 ID" }, f.text("voice.doubao.voiceType", { size: "wide", placeholder: "zh_female_vv_uranus_bigtts" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "预置音色检索", hint: `匹配 ${filtered.length} / ${presets.length} 个核验音色` }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react29.default.createElement("search", null, /* @__PURE__ */ import_react29.default.createElement(
        "input",
        {
          className: "ab-input",
          type: "search",
          value: query,
          placeholder: "搜音色名或 ID",
          onChange: (e) => setQuery(e.target.value)
        }
      )), /* @__PURE__ */ import_react29.default.createElement(
        Seg,
        {
          value: ver,
          options: [{ value: "all", label: "全部" }, { value: "2.0", label: "2.0" }, { value: "1.0", label: "1.0" }],
          onChange: (v) => setVer(String(v))
        }
      )), filtered.length ? /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react29.default.createElement(
        Select,
        {
          width: 320,
          value: filtered.some((p) => p.id === currentVoice) ? currentVoice : "",
          options: filtered.map((p) => ({ value: p.id, label: `${p.name}（${p.version}）`, desc: p.desc })),
          onChange: (val) => setDraft(setPath(draft, "voice.doubao.voiceType", val))
        }
      ), /* @__PURE__ */ import_react29.default.createElement(
        Btn,
        {
          small: true,
          onClick: () => {
            const chosen = filtered.find((p) => p.id === currentVoice) || filtered[0];
            if (!chosen) return;
            const next = setPath(draft, "voice.doubao.voiceType", chosen.id);
            setDraft(next);
            void onPreview(chosen.id).catch((e) => toast(errMsg(e), "err"));
          }
        },
        "试听所选"
      )) : /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-small ab-muted" }, "没有匹配的预置音色，可在上方输入框手填自定义 ID。"))), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "语速倍率" }, f.range("voice.doubao.speedRatio", 0.5, 2, 0.1, (v) => v.toFixed(1) + "x")), /* @__PURE__ */ import_react29.default.createElement("details", { className: "ab-param-details ab-mt-2" }, /* @__PURE__ */ import_react29.default.createElement("summary", null, "更多豆包参数（资源 ID / 编码 / 音量 / 音调）"), /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-grid ab-mt-2" }, /* @__PURE__ */ import_react29.default.createElement(Row, { label: "覆盖 Resource ID", hint: "留空按模型代次自动选择 seed-tts-2.0 / seed-tts-1.0；声音复刻可填 seed-icl-2.0" }, f.text("voice.doubao.resourceId", { placeholder: "自动匹配，留空即可" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "音频编码格式" }, f.select("voice.doubao.encoding", [
        { value: "mp3", label: "mp3" },
        { value: "wav", label: "wav" },
        { value: "ogg_opus", label: "ogg_opus" },
        { value: "pcm", label: "pcm" }
      ], { width: 160 })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "音量倍率" }, f.range("voice.doubao.volumeRatio", 0.1, 3, 0.1, (v) => v.toFixed(1) + "x")), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "音调倍率" }, f.range("voice.doubao.pitchRatio", 0.1, 3, 0.1, (v) => v.toFixed(1) + "x")))));
    }
    function FishSection({ draft, setDraft, toast }) {
      const f = useField(draft, setDraft);
      const [bal, setBal] = (0, import_react29.useState)(null);
      const [busy, setBusy] = (0, import_react29.useState)(false);
      const refresh = async () => {
        setBusy(true);
        try {
          const r = await get("/voice/fish-balance");
          setBal(r);
          if (!r.ok && r.note) toast(r.note, "err");
        } catch (e) {
          toast(errMsg(e), "err");
        } finally {
          setBusy(false);
        }
      };
      (0, import_react29.useEffect)(() => {
        void get("/voice/fish-balance").then(setBal).catch(() => {
        });
      }, [draft.voice.fish?.apiKeySet, draft.voice.fish?.keysSet]);
      const pool = bal?.poolStatus;
      return /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react29.default.createElement(Row, { label: "服务地址" }, f.text("voice.fish.url", { size: "wide", placeholder: "https://api.fish.audio" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "模型版本", hint: "通过 Fish API 的 model 请求头指定" }, f.select("voice.fish.model", [
        { value: "s2.1-pro", label: "s2.1-pro（推荐）" },
        { value: "s2.1-pro-free", label: "s2.1-pro-free" },
        { value: "s2-pro", label: "s2-pro" },
        { value: "drama-3", label: "drama-3" },
        { value: "speech-1.6", label: "speech-1.6" },
        { value: "speech-1.5", label: "speech-1.5" }
      ], { width: 240 })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "音色 reference_id", hint: "在 Fish Audio 音色库复制 32 位参考 ID；留空用默认" }, f.text("voice.fish.referenceId", { size: "wide", placeholder: "例如 933563129e564b19a115bedd57b7406a" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "多 Key 轮询池", hint: "每行或逗号分隔多个 API Key；遇到限流/402 自动冷却并切换下一把。已保存不回显，留空保留原池" }, /* @__PURE__ */ import_react29.default.createElement(
        "textarea",
        {
          className: "ab-input ab-textarea-mono",
          rows: 3,
          spellCheck: false,
          value: draft.voice.fish?.keys || "",
          placeholder: secretPlaceholder(draft.voice.fish?.keysSet, { savedText: "已保存多 Key 池（留空保持不变，填入则整体替换）", fallback: "每行一把 API Key…" }),
          onChange: (e) => setDraft(setPath(draft, "voice.fish.keys", e.target.value))
        }
      )), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "账户额度与 Key 池" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-note" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react29.default.createElement("span", { className: "ab-small" }, bal?.ok ? `可用额度：${bal.credit ?? "未知"}` : bal?.hasKey ? bal.note || "暂时连不上余额接口" : "尚未配置 Fish Audio API Key"), pool ? /* @__PURE__ */ import_react29.default.createElement("span", { className: "ab-upill" }, `Key 池 ${pool.available}/${pool.total} 可用${pool.cooling ? `（${pool.cooling} 冷却中）` : ""}`) : null, /* @__PURE__ */ import_react29.default.createElement(Btn, { small: true, disabled: busy, onClick: refresh }, busy ? "查询中…" : "刷新余额")), pool?.items?.length ? /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex ab-mt-2" }, pool.items.map((item) => /* @__PURE__ */ import_react29.default.createElement("span", { key: item.mask, className: "ab-upill" }, `${item.mask}${item.cooling ? " · 冷却" : item.failures ? ` · 失败${item.failures}` : " · 健康"}`))) : null)), /* @__PURE__ */ import_react29.default.createElement("details", { className: "ab-param-details ab-mt-2" }, /* @__PURE__ */ import_react29.default.createElement("summary", null, "更多 Fish 参数（单 Key 备选 / 账户 ID / 采样格式）"), /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-grid ab-mt-2" }, /* @__PURE__ */ import_react29.default.createElement(Row, { label: "单 API Key（备选）", hint: "如仅用单把 Key 可填这里；会与上方多 Key 池合并调度" }, f.secret("voice.fish.apiKey", { size: "wide" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "账户 User ID", hint: "用于查询 API 额度（默认 self）" }, f.text("voice.fish.userId", { placeholder: "self" })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "音频格式与采样率" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex" }, f.select("voice.fish.format", [
        { value: "mp3", label: "mp3" },
        { value: "wav", label: "wav" },
        { value: "opus", label: "opus" }
      ], { width: 120 }), f.select("voice.fish.sampleRate", [
        { value: 24e3, label: "24000 Hz" },
        { value: 32e3, label: "32000 Hz" },
        { value: 44100, label: "44100 Hz" },
        { value: 16e3, label: "16000 Hz" }
      ], { width: 140 }))))));
    }
    function VoiceSongModel({ draft, setDraft }) {
      const [s, setS] = (0, import_react29.useState)(null);
      const f = useField(draft, setDraft);
      (0, import_react29.useEffect)(() => {
        void get("/voice/song-voices").then(setS).catch(() => setS({ ok: false, voices: [], message: "没查到翻唱音色" }));
      }, []);
      const voices = s && s.voices || [];
      return /* @__PURE__ */ import_react29.default.createElement(Card, { fold: "voice-rvc", title: "语音条变声（RVC）", desc: "把ta说话的声音也换成「翻唱」页导入的 RVC 音色模型：先 TTS 念出来，再用同一个音色变声。默认不变声，直接用 TTS 原声；变声失败会自动回退原声，不影响发送。" }, /* @__PURE__ */ import_react29.default.createElement(Row, { label: "翻唱音色", hint: s && s.available === false ? s.message || "翻唱环境还没装好，装好并导入音色后才能选" : "只列「翻唱」页导入过的 .pth 音色（带 index 的会标出来）" }, f.select("voice.songVoice", [{ value: "", label: "不变声（TTS 原声）" }, ...voices.map((v) => ({ value: v.id, label: v.id + (v.hasIndex ? "（有 index）" : "") }))], { width: 280 })), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "变调", hint: "模型是男声训练的、想变成女声一般 +12；不确定就 0" }, f.num("voice.songPitch", { min: -24, max: 24 }), /* @__PURE__ */ import_react29.default.createElement("span", { className: "ab-muted" }, " 半音")), /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-muted ab-small" }, !s ? "正在查翻唱音色…" : s.available ? "变声要跑一次 RVC，会比普通语音慢几秒；单次变声失败会自动用原声。" : s.message || "翻唱环境还没装好（面板「翻唱」页一键安装、导入音色后才能给语音条变声）"));
    }
    function Voice({ st, draft, setDraft, toast, reload }) {
      const f = useField(draft, setDraft);
      const voiceDirty = Boolean(st && st.config) && JSON.stringify(draft.voice) !== JSON.stringify(st.config.voice);
      const [txt, setTxt] = (0, import_react29.useState)("晚安啦，今天也辛苦了，明天见～");
      const noEngine = Boolean(st && st.voice) && !st.voice?.edgeInstalled && !(st.voice?.custom && st.voice.custom.url);
      const [src, setSrc] = (0, import_react29.useState)("");
      const b = draft.voice.breeze;
      const miss = b.mode === "local" ? !String(b.url || "").trim() ? ["服务地址"] : [] : [!String(b.key || "").trim() && !b.keySet ? "API Key" : "", !String(b.voiceId || "").trim() ? "音色 id" : ""].filter(Boolean);
      const localDown = b.mode === "local" && !String(b.url || "").trim();
      return /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-grid" }, noEngine ? /* @__PURE__ */ import_react29.default.createElement(
        Empty,
        {
          icon: "🔈",
          title: "还没有可用的语音引擎",
          text: "装一个语音组件（edge-tts，会建在插件自己的 Python 环境里），或者在下面填一个你自己的 HTTP 语音接口；装好后再打开开关。",
          action: "安装语音组件",
          onAction: async () => {
            toast("正在安装，装完这里会自己变");
            await post("/voice/install", {});
            if (reload) reload();
          }
        }
      ) : null, /* @__PURE__ */ import_react29.default.createElement(Card, { title: "说话（文字转语音）", right: f.sw("voice.enabled"), desc: "回复里写了 <voice>…</voice> 的部分会变成 QQ 语音条；对方明确要语音时一定发语音；短回复也有一定概率整条变语音。" }, voiceDirty ? /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-note" }, "语音设置有没保存的改动：点「生成」试听会直接用这一页现在的设置；真正聊天要点底部「保存设置」后才生效。") : null, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-mt-1 ab-mb-3" }, f.choices("voice.engine", [
        { value: "auto", label: "自动", desc: "edge-tts 优先，不行用 macOS 自带语音" },
        { value: "edge", label: "微软 edge-tts", desc: st.voice?.edgeInstalled ? "在线，音色自然（已装好）" : "在线，音色自然（还没装）" },
        { value: "doubao", label: "火山豆包 TTS", desc: "Seed-TTS 1.0/2.0，海量自然音色 + 复刻" },
        { value: "fish", label: "Fish Audio", desc: "多 Key 轮询冷却池与余额查询" },
        { value: "cosyvoice", label: "本地 CosyVoice", desc: "自己部署的 CosyVoice 服务，可克隆音色" },
        { value: "gptsovits", label: "本地 GPT-SoVITS", desc: "GPT-SoVITS api_v2，用参考音频定音色" },
        { value: "breeze", label: "Breeze 语音", desc: "BreezeBlue 云端或自建，填 Key + 音色 id" },
        { value: "http", label: "其他 HTTP 接口", desc: "任意返回音频的地址" },
        { value: "system", label: "macOS 自带", desc: "离线可用，机械感重一些" }
      ])), draft.voice.engine === "doubao" ? /* @__PURE__ */ import_react29.default.createElement(
        DoubaoSection,
        {
          draft,
          setDraft,
          toast,
          onPreview: async (voiceType) => {
            setSrc("");
            const previewDraft = voiceType ? setPath(draft, "voice.doubao.voiceType", voiceType) : draft;
            const r = await post("/voice/test", { text: txt, voice: previewDraft.voice });
            if (r.ok) setSrc("data:" + (r.mime || "audio/mpeg") + ";base64," + (r.data || ""));
            else toast(r.message);
          }
        }
      ) : null, draft.voice.engine === "fish" ? /* @__PURE__ */ import_react29.default.createElement(FishSection, { draft, setDraft, toast }) : null, ["auto", "edge"].includes(draft.voice.engine) ? [
        !st.voice?.edgeInstalled ? /* @__PURE__ */ import_react29.default.createElement(Row, { key: "i", label: "edge-tts", hint: "装在插件自己的 Python 环境里，不影响系统" }, /* @__PURE__ */ import_react29.default.createElement(Btn, { small: true, onClick: async () => {
          toast("正在安装，可能要一两分钟…");
          const r = await post("/voice/install");
          toast(r.message);
          reload?.();
        } }, "安装 edge-tts")) : null,
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "v", label: "音色" }, f.select("voice.voice", [
          { value: "zh-CN-XiaoyiNeural", label: "晓伊", desc: "活泼女声", group: "普通话" },
          { value: "zh-CN-XiaoxiaoNeural", label: "晓晓", desc: "温柔女声", group: "普通话" },
          { value: "zh-CN-YunxiNeural", label: "云希", desc: "少年男声", group: "普通话" },
          { value: "zh-CN-liaoning-XiaobeiNeural", label: "晓北", desc: "东北女声", group: "方言" },
          { value: "zh-CN-shaanxi-XiaoniNeural", label: "晓妮", desc: "陕西女声", group: "方言" },
          { value: "zh-TW-HsiaoChenNeural", label: "曉臻", desc: "台湾女声", group: "方言" }
        ], { width: 220 })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "r", label: "语速" }, f.select("voice.rate", [{ value: "-20%", label: "慢一点" }, { value: "-10%", label: "稍慢" }, { value: "+0%", label: "正常" }, { value: "+10%", label: "稍快" }, { value: "+20%", label: "快一点" }], { width: 140 })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "p", label: "音调", hint: "拖动调整，±80Hz 为上限（实测再往上 edge-tts 会静默夹住）；只对 edge-tts 有效" }, /* @__PURE__ */ import_react29.default.createElement(Range, { min: -80, max: 80, step: 10, value: pitchNum(draft.voice.pitch), fmt: pitchLabel, onChange: (v) => setDraft(setPath(draft, "voice.pitch", pitchText(v))) }))
      ] : null, draft.voice.engine === "cosyvoice" ? [
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "u", label: "服务地址", hint: "CosyVoice 自带 runtime/python/fastapi/server.py" }, f.text("voice.cosyvoice.url", { size: "wide", placeholder: "http://127.0.0.1:50000" })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "m", label: "模式" }, f.select("voice.cosyvoice.mode", [{ value: "sft", label: "预置音色（sft）" }, { value: "instruct", label: "带语气指令（instruct）" }], { width: 220 })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "s", label: "音色 ID", hint: "例如 中文女、中文男" }, f.text("voice.cosyvoice.spkId")),
        draft.voice.cosyvoice.mode === "instruct" ? /* @__PURE__ */ import_react29.default.createElement(Row, { key: "i", label: "语气指令", hint: "例如：用甜美撒娇的语气说" }, f.text("voice.cosyvoice.instruct", { size: "wide" })) : null,
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "r", label: "采样率", hint: "CosyVoice 1 是 22050，CosyVoice 2 是 24000" }, f.select("voice.cosyvoice.sampleRate", [{ value: 22050, label: "22050 Hz" }, { value: 24e3, label: "24000 Hz" }], { width: 160 }))
      ] : null, draft.voice.engine === "gptsovits" ? [
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "u", label: "服务地址", hint: "GPT-SoVITS 的 api_v2.py" }, f.text("voice.gptsovits.url", { size: "wide", placeholder: "http://127.0.0.1:9880" })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "a", label: "参考音频路径", hint: "服务那台电脑上的路径" }, f.text("voice.gptsovits.refAudio", { size: "wide" })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "p", label: "参考音频的文字" }, f.text("voice.gptsovits.promptText", { size: "wide" }))
      ] : null, draft.voice.engine === "breeze" ? [
        miss.length ? /* @__PURE__ */ import_react29.default.createElement("div", { key: "miss", className: "ab-note warn ab-mb-2" }, "还差：" + miss.join("、") + "。不填的话说话会退回 macOS 自带语音（照常发声，只是不是 Breeze 的音色）。", localDown ? "本地模式要先把 breeze_infer 跑起来，地址填它的 /v1 前缀（例如 http://127.0.0.1:7860）。" : "") : null,
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "mode", label: "模式", hint: "云端走 BreezeBlue 官方接口；本地走自己跑的 breeze_infer" }, /* @__PURE__ */ import_react29.default.createElement(
          Select,
          {
            width: 240,
            value: draft.voice.breeze?.mode || "cloud",
            options: [{ value: "cloud", label: "云端（BreezeBlue）" }, { value: "local", label: "本地自建（breeze_infer）" }],
            onChange: (v) => {
              const cur = String(draft.voice.breeze?.url || "").trim();
              const defaults = ["", "https://api.breeze.blue", "http://127.0.0.1:7860"];
              const url = defaults.includes(cur) ? v === "local" ? "http://127.0.0.1:7860" : "https://api.breeze.blue" : cur;
              setDraft(setPath(setPath(draft, "voice.breeze.mode", v), "voice.breeze.url", url));
            }
          }
        )),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "u", label: "服务地址", hint: "云端填 https://api.breeze.blue；自建就填自己的地址" }, f.text("voice.breeze.url", { size: "wide", placeholder: "https://api.breeze.blue" })),
        draft.voice.breeze?.mode === "local" ? null : /* @__PURE__ */ import_react29.default.createElement(Row, { key: "k", label: "API Key", hint: "Breeze 控制台 → API Keys 生成，brz_ 开头；已保存就不回显" }, f.secret("voice.breeze.key", { savedText: "已保存", fallback: "brz_…", size: "wide" })),
        draft.voice.breeze?.mode === "local" ? null : /* @__PURE__ */ import_react29.default.createElement(Row, { key: "v", label: "音色 id", hint: "云端只用这个 id（不发描述，音色最稳）；也可以点下面的「列出音色」直接挑" }, f.text("voice.breeze.voiceId", { size: "wide", placeholder: "voc_…" })),
        draft.voice.breeze?.mode === "local" ? null : /* @__PURE__ */ import_react29.default.createElement(BreezeVoices, { key: "voices", b: draft.voice.breeze, draft, setDraft }),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "m", label: "模型", hint: "默认 breeze-tts-2" }, f.text("voice.breeze.model", { placeholder: "breeze-tts-2" })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "l", label: "语种" }, f.text("voice.breeze.languageCode", { placeholder: "zh" })),
        draft.voice.breeze?.mode === "local" ? /* @__PURE__ */ import_react29.default.createElement(Row, { key: "i", label: "语气说明", hint: "本地模式用：这段描述就是音色设计（voice design），不填就用模型默认声音" }, f.text("voice.breeze.instructions", { size: "wide", placeholder: "清亮柔软、略带奶气的普通话少女音" })) : null,
        draft.voice.breeze?.mode === "local" ? /* @__PURE__ */ import_react29.default.createElement(Row, { key: "g", label: "指令遵循强度", hint: "本地模式的 cfg_scale，越大越贴着描述走（默认 4）" }, f.range("voice.breeze.guidanceScale", 0, 10, 0.5, (v) => String(v || "4"))) : null,
        draft.voice.breeze?.mode === "local" ? null : /* @__PURE__ */ import_react29.default.createElement(Row, { key: "em", label: "账号邮箱", hint: "填了才能自动领每日额度（免费额度约 250 句短话）" }, f.text("voice.breeze.email", { size: "wide", placeholder: "you@example.com" })),
        draft.voice.breeze?.mode === "local" ? null : /* @__PURE__ */ import_react29.default.createElement(Row, { key: "pw", label: "账号密码", hint: "存在本机 config.json（和别的密钥一样，面板里不回显）；留空 = 用已保存的" }, f.secret("voice.breeze.password", { savedText: "已保存", fallback: "不填就不自动领额度" })),
        draft.voice.breeze?.mode === "local" ? null : /* @__PURE__ */ import_react29.default.createElement(Row, { key: "ac", label: "自动领每日额度", hint: "每小时醒一次，一天最多领一次；失败只记日志" }, f.sw("voice.breeze.autoClaim")),
        draft.voice.breeze?.mode === "local" ? null : /* @__PURE__ */ import_react29.default.createElement(BreezeQuota, { key: "quota", b: draft.voice.breeze, toast })
      ] : null, draft.voice.engine === "http" ? [
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "u", label: "接口地址", hint: "GET：地址里带 {text}；POST：填接口地址就行" }, f.text("voice.http.urlTemplate", { size: "wide", placeholder: "https://openspeech.bytedance.com/api/v1/tts" })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "m", label: "请求方式" }, f.select("voice.http.method", [{ value: "GET", label: "GET" }, { value: "POST", label: "POST" }], { width: 140 })),
        /* @__PURE__ */ import_react29.default.createElement(Row, { key: "h", label: "请求头", hint: "一行一个。多个头就多写几行" }, f.area("voice.http.headers", { size: "wide", rows: 2, placeholder: "Authorization: Bearer;你的token" })),
        String((draft.voice.http || {}).method || "GET").toUpperCase() !== "GET" ? /* @__PURE__ */ import_react29.default.createElement(Row, { key: "b", label: "请求体", hint: "{text} 换成要念的话（自动转义），{reqid} 换成每次不同的随机串" }, f.area("voice.http.body", { size: "wide", rows: 6, placeholder: '{"app":{"appid":"你的appid","token":"随便填","cluster":"volcano_tts"},"user":{"uid":"kith"},"audio":{"voice_type":"zh_female_wanwanxiaohe_moon_bigtts","encoding":"mp3"},"request":{"reqid":"{reqid}","text":"{text}"}}' })) : null
      ] : null, /* @__PURE__ */ import_react29.default.createElement(Row, { label: "短回复变语音的概率", hint: "默认 10%；回复中存在非代码短气泡时可单条转语音，保留其余文字/表情" }, f.percent("voice.autoChance")), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "多短算短回复", hint: "默认 65 字以内才可能自动转成短语音" }, f.range("voice.autoMaxChars", 10, 200, 5, (v) => v + " 字")), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "表情和语音分开发", hint: "语音条里的表情 / emoji 不念出来，语音发完再单独补一条文字发出去（没有表情就不补）；关掉 = 表情直接丢掉，不补发" }, f.sw("voice.emojiSeparate")), /* @__PURE__ */ import_react29.default.createElement(Row, { label: "试听", hint: "用这一页现在的设置试听（没保存也行；本地接口不会把这里顶掉）" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react29.default.createElement("input", { className: "ab-input", value: txt, onChange: (e) => setTxt(e.target.value) }), /* @__PURE__ */ import_react29.default.createElement(Btn, { small: true, onClick: async () => {
        setSrc("");
        const r = await post("/voice/test", { text: txt, voice: draft.voice });
        if (r.ok) setSrc("data:" + (r.mime || "audio/mpeg") + ";base64," + (r.data || ""));
        else toast(r.message);
      } }, "生成")), src ? /* @__PURE__ */ import_react29.default.createElement("audio", { key: src, className: "ab-audio-ctl", src, controls: true, autoPlay: true }) : null)), /* @__PURE__ */ import_react29.default.createElement(VoiceSongModel, { draft, setDraft }));
    }

    // client/src/pages/HubPages.tsx
    function readStoredSubTab(pageId) {
      try {
        return localStorage.getItem("kith.subtab." + pageId) || "";
      } catch {
        return "";
      }
    }
    function writeStoredSubTab(pageId, subTab) {
      try {
        localStorage.setItem("kith.subtab." + pageId, subTab);
      } catch {
      }
    }
    function HubTabs({
      pageId,
      ariaLabel,
      tabs,
      jump,
      sectionToTab,
      defaultTab,
      emptyTitle = "相关模块尚未启用",
      emptyText = "去「扩展与模块」启用对应模块后，这里会自动显示对应功能标签。",
      onOpenExtensions,
      onSubTabChange
    }) {
      const resolveTarget = (target, available) => {
        if (target?.subTab && available.some((t) => t.id === target.subTab)) return target.subTab;
        if (target?.section && sectionToTab) {
          const mapped = sectionToTab(target.section);
          if (mapped && available.some((t) => t.id === mapped)) return mapped;
        }
        return "";
      };
      const [activeId, setActiveId] = (0, import_react30.useState)(() => {
        const fromJump = resolveTarget(jump, tabs);
        if (fromJump) return fromJump;
        const stored = readStoredSubTab(pageId);
        if (stored && tabs.some((t) => t.id === stored)) return stored;
        if (defaultTab && tabs.some((t) => t.id === defaultTab)) return defaultTab;
        return tabs[0]?.id || "";
      });
      const tabRefs = (0, import_react30.useRef)([]);
      const idsKey = tabs.map((t) => t.id).join("|");
      (0, import_react30.useEffect)(() => {
        const fromJump = resolveTarget(jump, tabs);
        if (fromJump) {
          setActiveId(fromJump);
          writeStoredSubTab(pageId, fromJump);
          return;
        }
        if (!tabs.some((t) => t.id === activeId)) {
          const next = defaultTab && tabs.some((t) => t.id === defaultTab) ? defaultTab : tabs[0]?.id || "";
          setActiveId(next);
        }
      }, [jump, idsKey]);
      const current2 = tabs.find((t) => t.id === activeId) || tabs[0];
      const resolvedActiveId = current2?.id || "";
      (0, import_react30.useEffect)(() => {
        onSubTabChange?.(pageId, resolvedActiveId, false);
      }, [pageId, resolvedActiveId, onSubTabChange]);
      if (!tabs.length || !current2) {
        return /* @__PURE__ */ import_react30.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react30.default.createElement(
          Empty,
          {
            icon: "🧩",
            title: emptyTitle,
            text: emptyText,
            action: onOpenExtensions ? "前往扩展与模块" : void 0,
            onAction: onOpenExtensions
          }
        ));
      }
      const pick = (id) => {
        setActiveId(id);
        writeStoredSubTab(pageId, id);
        onSubTabChange?.(pageId, id, true);
      };
      const onKeyDown = (e, idx) => {
        let nextIdx = -1;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
        else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = tabs.length - 1;
        if (nextIdx < 0) return;
        e.preventDefault();
        const target = tabs[nextIdx];
        if (!target) return;
        pick(target.id);
        const btn = tabRefs.current[nextIdx];
        btn?.focus();
        btn?.scrollIntoView({ block: "nearest", inline: "nearest" });
      };
      return /* @__PURE__ */ import_react30.default.createElement("div", { className: "ab-hub" }, /* @__PURE__ */ import_react30.default.createElement("div", { className: "ab-hub-tabs", role: "tablist", "aria-label": ariaLabel }, tabs.map((item, idx) => {
        const selected = item.id === current2.id;
        return /* @__PURE__ */ import_react30.default.createElement(
          "button",
          {
            key: item.id,
            ref: (el) => {
              tabRefs.current[idx] = el;
            },
            id: `ab-hubtab-${pageId}-${item.id}`,
            type: "button",
            role: "tab",
            "aria-selected": selected,
            tabIndex: selected ? 0 : -1,
            className: cx("ab-hub-tab", selected && "on"),
            onClick: () => pick(item.id),
            onKeyDown: (e) => onKeyDown(e, idx)
          },
          item.label
        );
      })), /* @__PURE__ */ import_react30.default.createElement("div", { className: "ab-hub-panel", role: "tabpanel", "aria-labelledby": `ab-hubtab-${pageId}-${current2.id}` }, current2.render()));
    }
    function MindHub(props) {
      const tabs = (0, import_react30.useMemo)(() => [
        { id: "now", label: "她现在", render: () => /* @__PURE__ */ import_react30.default.createElement(MindNow, { toast: props.toast }) },
        { id: "inner", label: "念头与行动", render: () => /* @__PURE__ */ import_react30.default.createElement(MindInner, { toast: props.toast, go: props.go }) }
      ], [props.toast, props.go]);
      return /* @__PURE__ */ import_react30.default.createElement(
        HubTabs,
        {
          pageId: "mind",
          ariaLabel: "状态与日记分区",
          tabs,
          jump: props.jump,
          defaultTab: "now",
          sectionToTab: (sec) => sectionSubTabFor("mind", sec),
          onSubTabChange: props.onSubTabChange
        }
      );
    }
    function MemoryHub(props) {
      const tabs = (0, import_react30.useMemo)(() => [
        { id: "memory", label: "记忆", render: () => /* @__PURE__ */ import_react30.default.createElement(Mood, { draft: props.draft, setDraft: props.setDraft, toast: props.toast }) },
        { id: "knowledge", label: "知识库", render: () => /* @__PURE__ */ import_react30.default.createElement(Knowledge, { toast: props.toast }) }
      ], [props.draft, props.setDraft, props.toast]);
      return /* @__PURE__ */ import_react30.default.createElement(
        HubTabs,
        {
          pageId: "memory",
          ariaLabel: "记忆与知识分区",
          tabs,
          jump: props.jump,
          defaultTab: "memory",
          sectionToTab: (sec) => sectionSubTabFor("memory", sec),
          onSubTabChange: props.onSubTabChange
        }
      );
    }
    function AudioHub(props) {
      const voiceOn = modOn(props.st, "voice");
      const songOn = modOn(props.st, "song");
      const tabs = (0, import_react30.useMemo)(() => {
        const out = [];
        if (voiceOn) {
          out.push({ id: "tts", label: "语音合成", render: () => /* @__PURE__ */ import_react30.default.createElement(Voice, { st: props.st, draft: props.draft, setDraft: props.setDraft, toast: props.toast }) });
          out.push({ id: "asr", label: "语音识别", render: () => /* @__PURE__ */ import_react30.default.createElement(Asr, { draft: props.draft, setDraft: props.setDraft, toast: props.toast }) });
        }
        if (songOn) {
          out.push({ id: "song", label: "翻唱", render: () => /* @__PURE__ */ import_react30.default.createElement(Song, { st: props.st, draft: props.draft, setDraft: props.setDraft, toast: props.toast }) });
        }
        return out;
      }, [voiceOn, songOn, props.st, props.draft, props.setDraft, props.toast]);
      return /* @__PURE__ */ import_react30.default.createElement(
        HubTabs,
        {
          pageId: "audio",
          ariaLabel: "语音与翻唱分区",
          tabs,
          jump: props.jump,
          sectionToTab: (sec) => sectionSubTabFor("audio", sec),
          onSubTabChange: props.onSubTabChange,
          emptyTitle: "语音与翻唱模块均未启用",
          emptyText: "在「扩展与模块」中开启语音（voice）或翻唱（song）模块后即可使用。",
          onOpenExtensions: () => props.go("extensions", { subTab: "installed" })
        }
      );
    }
    function VisualHub(props) {
      const imageOn = modOn(props.st, "imagegen");
      const videoOn = modOn(props.st, "video");
      const stickersOn = modOn(props.st, "stickers");
      const tabs = (0, import_react30.useMemo)(() => {
        const out = [];
        if (imageOn) out.push({ id: "imagegen", label: "生图", render: () => /* @__PURE__ */ import_react30.default.createElement(ImageGen, { st: props.st, draft: props.draft, setDraft: props.setDraft, save: props.save, toast: props.toast }) });
        if (videoOn) out.push({ id: "video", label: "生视频", render: () => /* @__PURE__ */ import_react30.default.createElement(Video, { draft: props.draft, setDraft: props.setDraft, toast: props.toast, go: props.go }) });
        if (stickersOn) out.push({ id: "stickers", label: "表情包", render: () => /* @__PURE__ */ import_react30.default.createElement(Stickers, { draft: props.draft, setDraft: props.setDraft, toast: props.toast }) });
        return out;
      }, [imageOn, videoOn, stickersOn, props.st, props.draft, props.setDraft, props.toast, props.go]);
      return /* @__PURE__ */ import_react30.default.createElement(
        HubTabs,
        {
          pageId: "visual",
          ariaLabel: "视觉创作分区",
          tabs,
          jump: props.jump,
          sectionToTab: (sec) => sectionSubTabFor("visual", sec),
          onSubTabChange: props.onSubTabChange,
          emptyTitle: "视觉创作模块均未启用",
          emptyText: "在「扩展与模块」中开启生图（imagegen）、生视频（video）或表情包（stickers）模块后即可使用。",
          onOpenExtensions: () => props.go("extensions", { subTab: "installed" })
        }
      );
    }
    function RuntimeHub(props) {
      const tabs = (0, import_react30.useMemo)(() => [
        { id: "security", label: "安全与浏览器", render: () => /* @__PURE__ */ import_react30.default.createElement(Security, { st: props.st, draft: props.draft, setDraft: props.setDraft }) },
        { id: "localModel", label: "本地小模型", render: () => /* @__PURE__ */ import_react30.default.createElement(MindLocalModel, { toast: props.toast, usage: props.st.mind?.usage }) },
        { id: "local", label: "本地接口与 FFmpeg", render: () => /* @__PURE__ */ import_react30.default.createElement(LocalApi, { draft: props.draft, setDraft: props.setDraft, toast: props.toast }) },
        { id: "env", label: "运行环境", render: () => /* @__PURE__ */ import_react30.default.createElement(RuntimeEnv, { toast: props.toast }) }
      ], [props.st, props.draft, props.setDraft, props.toast]);
      return /* @__PURE__ */ import_react30.default.createElement(
        HubTabs,
        {
          pageId: "runtime",
          ariaLabel: "安全与本地运行分区",
          tabs,
          jump: props.jump,
          defaultTab: "security",
          sectionToTab: (sec) => sectionSubTabFor("runtime", sec),
          onSubTabChange: props.onSubTabChange
        }
      );
    }
    function ExtensionsHub(props) {
      const tabs = (0, import_react30.useMemo)(() => [
        { id: "installed", label: "已安装", render: () => /* @__PURE__ */ import_react30.default.createElement(Modules, { st: props.st, draft: props.draft, toast: props.toast, reload: props.reload, go: props.go }) },
        { id: "market", label: "模块库", render: () => /* @__PURE__ */ import_react30.default.createElement(Market, { st: props.st, toast: props.toast, reload: props.reload, go: props.go }) }
      ], [props.st, props.draft, props.setDraft, props.toast, props.reload, props.go]);
      return /* @__PURE__ */ import_react30.default.createElement(
        HubTabs,
        {
          pageId: "extensions",
          ariaLabel: "扩展与模块分区",
          tabs,
          jump: props.jump,
          defaultTab: "installed",
          sectionToTab: (sec) => sectionSubTabFor("extensions", sec),
          onSubTabChange: props.onSubTabChange
        }
      );
    }

    // client/src/pages/Identity.tsx
    var import_react33 = __toESM(require("react"), 1);

    // client/src/components/MindVersions.tsx
    var import_react31 = __toESM(require("react"), 1);
    function MindVersions({ versions, restore, load, toast }) {
      const [kind, setKind] = (0, import_react31.useState)("traits");
      const [first, setFirst] = (0, import_react31.useState)("");
      const [second, setSecond] = (0, import_react31.useState)("");
      const [from, setFrom] = (0, import_react31.useState)("");
      const [through, setThrough] = (0, import_react31.useState)("");
      const [comparison, setComparison] = (0, import_react31.useState)(null);
      const [extra, setExtra] = (0, import_react31.useState)([]);
      const [hasMore, setHasMore] = (0, import_react31.useState)(true);
      const [loading, setLoading] = (0, import_react31.useState)(false);
      const confirm = useConfirm();
      const kinds = [{ value: "traits", label: "性格" }, { value: "habits", label: "习惯" }, { value: "persona", label: "人格卡" }, { value: "self", label: "自我" }];
      const rows = [...versions[kind] || [], ...extra];
      const more = async () => {
        const last = rows.at(-1);
        if (!last) return;
        setLoading(true);
        try {
          const r = await get("/mind/version/list?kind=" + kind + "&before=" + last.id);
          if (r.ok) {
            setExtra([...extra, ...r.items || []]);
            setHasMore(Boolean(r.hasMore));
          } else toast(r.message, "err");
        } finally {
          setLoading(false);
        }
      };
      const options = [{ value: "", label: "选一个版本" }, ...rows.map((v) => ({ value: String(v.id), label: "#" + v.id + " · " + mindDay(v.at) + (v.pinned ? " · 已标记" : "") }))];
      const selected = rows.find((v) => String(v.id) === first);
      const change = async (path, body) => {
        const r = await post(path, body);
        if (r.message) notify(toast, r);
        setComparison(null);
        setExtra([]);
        setHasMore(true);
        setFirst("");
        setSecond("");
        load();
      };
      const compare = async () => {
        const r = await get("/mind/version/compare?first=" + encodeURIComponent(first) + "&second=" + encodeURIComponent(second));
        if (r.ok) setComparison(r.versions || []);
        else toast(r.message, "err");
      };
      const bulk = async () => {
        const start = (/* @__PURE__ */ new Date(from + "T00:00:00")).getTime();
        const end = /* @__PURE__ */ new Date(through + "T00:00:00");
        end.setDate(end.getDate() + 1);
        if (await confirm.ask("清理这段日期内的版本？", { hint: "会保留标记的重要版本和最新版本。", confirmLabel: "清理" })) {
          await change("/mind/version/delete", { kind, from: start, through: end.getTime() });
        }
      };
      const content = (v) => {
        const data = v.data || {};
        if (v.kind === "persona") return [data.name, data.card].filter(Boolean).join("\n");
        if (v.kind === "habits") return (data.habits || []).filter((x) => x.active).map((x) => x.sit + "时，" + x.act).join("\n") || "没有已经形成的习惯";
        if (v.kind === "traits") return Object.entries(data.cur || {}).map(([key, value]) => key + " · " + Math.round(Number(value) * 100)).join("\n");
        return [data.before, data.after].filter(Boolean).join("\n\n");
      };
      return /* @__PURE__ */ import_react31.default.createElement(import_react31.Fragment, null, /* @__PURE__ */ import_react31.default.createElement(Card, { fold: "self-versions-manage", title: "版本对比与清理" }, /* @__PURE__ */ import_react31.default.createElement(Row, { label: "类别" }, /* @__PURE__ */ import_react31.default.createElement(Select, { value: kind, options: kinds, onChange: (value) => {
        setKind(value);
        setFirst("");
        setSecond("");
        setComparison(null);
        setExtra([]);
        setHasMore(true);
      }, disabled: loading })), /* @__PURE__ */ import_react31.default.createElement(Row, { label: "两个版本" }, /* @__PURE__ */ import_react31.default.createElement(Select, { value: first, options, onChange: (value) => {
        setFirst(value);
        setComparison(null);
      } }), /* @__PURE__ */ import_react31.default.createElement(Select, { value: second, options, onChange: (value) => {
        setSecond(value);
        setComparison(null);
      } }), /* @__PURE__ */ import_react31.default.createElement(Btn, { small: true, disabled: !first || !second || first === second, onClick: compare }, "对比")), hasMore && rows.length >= (kind === "persona" ? 30 : 50) ? /* @__PURE__ */ import_react31.default.createElement(Btn, { small: true, disabled: loading, onClick: more }, loading ? "读取中…" : "加载更早的版本") : null, comparison ? /* @__PURE__ */ import_react31.default.createElement("div", { className: "ab-version-grid" }, comparison.map((v) => /* @__PURE__ */ import_react31.default.createElement("div", { key: v.id }, /* @__PURE__ */ import_react31.default.createElement("b", null, "#" + v.id + " · " + mindDay(v.at)), /* @__PURE__ */ import_react31.default.createElement("p", { className: "ab-small" }, v.reason), /* @__PURE__ */ import_react31.default.createElement("pre", { className: "ab-pre-scroll" }, content(v))))) : null, selected ? /* @__PURE__ */ import_react31.default.createElement(Row, { label: "第一个版本" }, /* @__PURE__ */ import_react31.default.createElement(Btn, { small: true, onClick: () => change("/mind/version/pin", { id: selected.id, pinned: !selected.pinned }) }, selected.pinned ? "取消标记" : "标记重要"), kind === "habits" ? /* @__PURE__ */ import_react31.default.createElement(Btn, { small: true, onClick: () => restore(kind, selected.id) }, "退回习惯版本") : null, /* @__PURE__ */ import_react31.default.createElement(Btn, { small: true, onClick: async () => {
        if (await confirm.ask("删除所选版本？", { confirmLabel: "删除" })) void change("/mind/version/delete", { id: selected.id }).then(() => setFirst(""));
      } }, "删除版本")) : null, /* @__PURE__ */ import_react31.default.createElement(Row, { label: "按日期清理" }, /* @__PURE__ */ import_react31.default.createElement("input", { type: "date", className: "ab-input", value: from, "aria-label": "起始日期", onChange: (e) => setFrom(e.target.value) }), /* @__PURE__ */ import_react31.default.createElement("input", { type: "date", className: "ab-input", value: through, "aria-label": "结束日期", onChange: (e) => setThrough(e.target.value) }), /* @__PURE__ */ import_react31.default.createElement(Btn, { small: true, disabled: !from || !through || from > through, onClick: bulk }, "清理范围"))), confirm.node);
    }

    // client/src/components/PersonaEditor.tsx
    var import_react32 = __toESM(require("react"), 1);
    async function pickAvatar(toast, reload) {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.accept = "image/png,image/jpeg,image/gif,image/webp";
      const file = await new Promise((res) => {
        inp.onchange = () => res(inp.files && inp.files[0] || null);
        inp.oncancel = () => res(null);
        inp.click();
      });
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        toast("图片太大了，最多 5MB", "err");
        return;
      }
      const data = await new Promise((res) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result || ""));
        fr.readAsDataURL(file);
      });
      const r = await post("/avatar/upload", { data });
      notify(toast, r);
      reload();
    }
    function AvatarCard({ st, toast, reload }) {
      const custom = st.avatar && st.avatar.custom;
      return /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-card ab-avatar-card" }, /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-flex ab-gap-3" }, /* @__PURE__ */ import_react32.default.createElement("img", { className: "ab-avatar-img", src: avatarSrc(st), alt: "头像" }), /* @__PURE__ */ import_react32.default.createElement("div", null, /* @__PURE__ */ import_react32.default.createElement("b", null, "头像"), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-muted ab-small" }, custom ? "用的是你上传的图片" : "默认的大肥鱼"))), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-flex ab-wrap ab-mt-3" }, /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, kind: "primary", onClick: () => pickAvatar(toast, reload) }, "换一张"), custom ? /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        const r = await post("/avatar/reset");
        toast(r.message, "ok");
        reload();
      } }, "恢复默认") : null, /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        if (!await AB_CONFIRM.ask("把这张图设成机器人号的 QQ 头像？", { confirmLabel: "同步" })) return;
        const r = await post("/avatar/sync-qq");
        notify(toast, r);
      } }, "同步成 QQ 头像")), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "这是面板里显示的头像；点「同步成 QQ 头像」才会改机器人号在 QQ 上的头像。"));
    }
    function PersonaSection({ sec, lead, first, last, onChange, onMove, onDelete, onPolish, pending, onPick, onFlip }) {
      const showing = pending ? pending.view === "new" ? pending.text : sec.text : sec.text;
      const color = lead ? "var(--ab-sea)" : PSEC_COLORS[sec.k % PSEC_COLORS.length];
      return /* @__PURE__ */ import_react32.default.createElement("div", { className: cx("ab-psec", lead && "lead", pending && "cmp"), style: { "--c": color } }, /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-psec-head" }, lead ? /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-psec-fixed" }, "开场", /* @__PURE__ */ import_react32.default.createElement("small", null, "ta是谁，一两段话")) : /* @__PURE__ */ import_react32.default.createElement("input", { className: "ab-psec-title", value: sec.title || "", placeholder: "这一节叫什么", maxLength: 30, onChange: (e) => onChange({ title: e.target.value.replace(/[【】\n]/g, "") }) }), /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-psec-n" }, showing.length + " 字"), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-psec-act" }, lead ? null : /* @__PURE__ */ import_react32.default.createElement("button", { type: "button", className: "ab-ibtn", title: "往上移", disabled: first || !!pending, onClick: () => onMove(-1) }, navIcon("M12 19V5M6 11l6-6 6 6")), lead ? null : /* @__PURE__ */ import_react32.default.createElement("button", { type: "button", className: "ab-ibtn", title: "往下移", disabled: last || !!pending, onClick: () => onMove(1) }, navIcon("M12 5v14M6 13l6 6 6-6")), lead ? null : /* @__PURE__ */ import_react32.default.createElement("button", { type: "button", className: "ab-ibtn danger", title: "删掉这一节", disabled: !!pending, onClick: onDelete }, navIcon("M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"))), pending ? null : /* @__PURE__ */ import_react32.default.createElement(AiButton, { onClick: onPolish, empty: !sec.text.trim() })), /* @__PURE__ */ import_react32.default.createElement(
        "textarea",
        {
          value: showing,
          rows: autoRows(showing),
          readOnly: !!pending,
          placeholder: lead ? "你是「…」，一个真实存在的人，正在用手机 QQ 和对面聊天。" : "- 一条一行，短句就好",
          onChange: (e) => onChange({ text: e.target.value })
        }
      ), pending ? /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-compare" }, /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-compare-tag" }, pending.view === "new" ? "AI 润色版" : "原版"), /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-muted ab-small" }, pending.view === "new" ? "和原版比：" + (pending.text.length - sec.text.length >= 0 ? "多 " : "少 ") + Math.abs(pending.text.length - sec.text.length) + " 字" : "还没改过的样子"), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react32.default.createElement("button", { type: "button", className: "ab-chip solid", onClick: onFlip }, pending.view === "new" ? "看原版" : "看润色版"), /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, kind: "primary", onClick: () => onPick(pending.view) }, pending.view === "new" ? "用润色版" : "保留原版")) : null);
    }
    function Persona({ st, toast, reload }) {
      const [list, setList] = (0, import_react32.useState)(st.personas || []);
      const [current2, setCurrent] = (0, import_react32.useState)(st.config.persona.current);
      const [sel, setSel] = (0, import_react32.useState)(() => {
        try {
          return localStorage.getItem("kith.persona.sel") || st.config.persona.current;
        } catch {
          return st.config.persona.current;
        }
      });
      const [edit, setEdit] = (0, import_react32.useState)(null);
      const [dirty, setDirty] = (0, import_react32.useState)(false);
      const [pending, setPending] = (0, import_react32.useState)({});
      const [whole, setWhole] = (0, import_react32.useState)(() => {
        try {
          return localStorage.getItem("kith.persona.whole") === "1";
        } catch {
          return false;
        }
      });
      const [restore, setRestore] = (0, import_react32.useState)(null);
      const [loadErr, setLoadErr] = (0, import_react32.useState)("");
      const confirm = useConfirm();
      (0, import_react32.useEffect)(() => {
        try {
          localStorage.setItem("kith.persona.sel", sel);
        } catch {
        }
      }, [sel]);
      const load = async (id) => {
        try {
          const r = await get("/persona/get?id=" + encodeURIComponent(id));
          if (!r || !r.ok || !r.persona) {
            setEdit(null);
            setDirty(false);
            setRestore(null);
            setPending({});
            setLoadErr(r?.message || "读不到人格卡");
            return;
          }
          setLoadErr("");
          const server = { id: r.persona.id, name: r.persona.name, nickname: r.persona.nickname || "", tags: (r.persona.tags || []).join("，"), secs: splitPersona(r.persona.body) };
          let draft = null;
          try {
            const raw = localStorage.getItem(personaDraftKey(id));
            if (raw) {
              const d = JSON.parse(raw);
              if (d && d.id === id && typeof d.body === "string" && d.body !== r.persona.body) {
                draft = { body: d.body, name: d.name, nickname: d.nickname, tags: d.tags, at: d.at || 0 };
              }
            }
          } catch {
          }
          setEdit(server);
          setDirty(false);
          setRestore(draft);
          setPending({});
        } catch (e) {
          setEdit(null);
          setDirty(false);
          setRestore(null);
          setPending({});
          setLoadErr("连不上插件：" + errMsg(e));
        }
      };
      (0, import_react32.useEffect)(() => {
        void load(sel);
      }, [sel]);
      (0, import_react32.useEffect)(() => {
        if (!edit || !dirty) return;
        const t = setTimeout(() => {
          try {
            localStorage.setItem(personaDraftKey(edit.id), JSON.stringify({ id: edit.id, name: edit.name, nickname: edit.nickname, tags: edit.tags, body: joinPersona(edit.secs), at: Date.now() }));
          } catch {
          }
        }, 200);
        return () => clearTimeout(t);
      }, [edit, dirty]);
      const restoreDraft = () => {
        if (!restore || !edit) return;
        setEdit({ ...edit, name: restore.name ?? edit.name, nickname: restore.nickname ?? edit.nickname, tags: restore.tags ?? edit.tags, secs: splitPersona(restore.body) });
        setDirty(true);
        setRestore(null);
        toast("已恢复上次的改动（还没保存，确认后点「保存人格」）", "ok");
      };
      const discardDraft = () => {
        if (edit) {
          try {
            localStorage.removeItem(personaDraftKey(edit.id));
          } catch {
          }
        }
        setRestore(null);
        toast("已丢弃上次没保存的改动");
      };
      const refresh = async () => {
        const r = await get("/personas");
        if (r.ok) {
          setList(r.list || []);
          if (r.current) setCurrent(r.current);
        }
      };
      const body = edit ? joinPersona(edit.secs) : "";
      const waiting = Object.keys(pending).length;
      const save = async () => {
        if (!edit) return;
        const r = await post("/persona/save", { id: edit.id, name: edit.name, nickname: edit.nickname || "", tags: edit.tags.split(/[,，\s]+/).filter(Boolean), body });
        notify(toast, r, "保存好了");
        if (r.ok) {
          setDirty(false);
          setRestore(null);
          try {
            localStorage.removeItem(personaDraftKey(edit.id));
          } catch {
          }
          void refresh();
        }
      };
      const patch = (p) => {
        if (!edit) return;
        setEdit({ ...edit, ...p });
        setDirty(true);
      };
      const setSecs = (secs) => patch({ secs });
      const updSec = (k, p) => {
        if (edit) setSecs(edit.secs.map((s) => s.k === k ? { ...s, ...p } : s));
      };
      const moveSec = (i, d) => {
        if (!edit) return;
        const n = edit.secs.slice();
        const [x] = n.splice(i, 1);
        if (!x) return;
        n.splice(i + d, 0, x);
        setSecs(n);
      };
      const delSec = async (s) => {
        if (!edit) return;
        if (s.text.trim() && !await confirm.ask("删掉「" + (s.title || "未命名") + "」这一节？", { confirmLabel: "删掉" })) return;
        setSecs(edit.secs.filter((x) => x.k !== s.k));
      };
      const addSec = (title) => {
        if (edit) setSecs([...edit.secs, psec(title, "")]);
      };
      const polish = async (s) => {
        if (!edit) return;
        const r = await post("/persona/polish", { name: edit.name, title: s.title === null ? "" : s.title, text: s.text, others: edit.secs.filter((x) => x.k !== s.k).map((x) => x.title === null ? "开场" : x.title) });
        if (!r.ok || typeof r.text !== "string") {
          toast(r.message || "润色没成功", "err");
          return;
        }
        if (!s.text.trim()) {
          updSec(s.k, { text: r.text });
          toast("写好了，不满意就接着改", "ok");
          return;
        }
        setPending({ ...pending, [s.k]: { text: r.text, view: "new" } });
      };
      const pick = (s, view) => {
        const curPending = pending[s.k];
        const next = { ...pending };
        delete next[s.k];
        setPending(next);
        if (view === "new" && curPending) updSec(s.k, { text: curPending.text });
      };
      const flip = (s) => {
        const curPending = pending[s.k];
        if (!curPending) return;
        setPending({ ...pending, [s.k]: { ...curPending, view: curPending.view === "new" ? "old" : "new" } });
      };
      const setMode = (w) => {
        if (w && waiting) {
          toast("先把 AI 润色的那几节选定一版", "err");
          return;
        }
        setWhole(w);
        try {
          localStorage.setItem("kith.persona.whole", w ? "1" : "0");
        } catch {
        }
      };
      const titles = edit ? edit.secs.map((s) => s.title) : [];
      const suggest = PSEC_SUGGEST.filter((t) => !titles.includes(t));
      return /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-persona" }, /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-plist" }, list.map((p) => /* @__PURE__ */ import_react32.default.createElement("button", { key: p.id, type: "button", className: cx("ab-pitem", sel === p.id && "on"), onClick: () => setSel(p.id) }, /* @__PURE__ */ import_react32.default.createElement("div", { className: "nm" }, p.name, p.id === current2 ? /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-badge" }, "正在用") : null), /* @__PURE__ */ import_react32.default.createElement("div", { className: "tg" }, (p.tags || []).join(" · ") || p.id + " · " + p.chars + " 字"))), /* @__PURE__ */ import_react32.default.createElement(Btn, { kind: "ghost", onClick: () => {
        const id = "persona-" + Date.now().toString(36);
        setEdit({ id, name: "新人格", nickname: "", tags: "", secs: splitPersona("你是……\n\n【打字习惯】\n- 短句、口语，一次只说一两句。") });
        setSel(id);
        setDirty(true);
        setPending({});
      } }, "＋ 新建人格"), /* @__PURE__ */ import_react32.default.createElement(AvatarCard, { st, toast, reload })), edit ? /* @__PURE__ */ import_react32.default.createElement(
        Card,
        {
          title: "编辑人格",
          desc: "人格写在系统提示词的最前面，按节写更好改。离开不会自动保存；切标签/切页面会先记住草稿，下次进来会问你要不要恢复；输入框里 Ctrl+Z 可撤回。保存后大肥鱼下一轮回复起就按新的来。",
          right: /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-flex" }, edit.id !== current2 ? /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, onClick: async () => {
            const r = await post("/persona/use", { id: edit.id });
            toast(r.message);
            void refresh();
            reload();
          } }, "设为当前") : null, edit.id !== current2 ? /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, kind: "danger", onClick: async () => {
            if (!await confirm.ask("删掉这个人格？", { confirmLabel: "删掉" })) return;
            const r = await post("/persona/delete", { id: edit.id });
            if (r.ok) {
              try {
                localStorage.removeItem(personaDraftKey(edit.id));
              } catch {
              }
              setList(r.list || []);
              setSel(current2);
            } else toast(r.message);
          } }, "删除") : null)
        },
        restore ? /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-flex ab-restore-banner" }, /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-small" }, "发现上次没保存的人格改动（" + String(restore.body || "").length + " 字" + (restore.at ? "，" + new Date(restore.at).toLocaleString() : "") + "）。要恢复吗？"), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, kind: "primary", onClick: restoreDraft }, "恢复"), /* @__PURE__ */ import_react32.default.createElement(Btn, { small: true, kind: "ghost", onClick: discardDraft }, "丢弃")) : null,
        /* @__PURE__ */ import_react32.default.createElement(Row, { label: "名字", hint: "当前启用人格卡的名字会与「自我与性格」及唤醒词双向同步" }, /* @__PURE__ */ import_react32.default.createElement("input", { className: "ab-input", value: edit.name, onChange: (e) => patch({ name: e.target.value }) })),
        /* @__PURE__ */ import_react32.default.createElement(Row, { label: "小名", hint: "保存当前人格卡后会同步到「自我与性格」与群聊唤醒词" }, /* @__PURE__ */ import_react32.default.createElement("input", { className: "ab-input", value: edit.nickname || "", onChange: (e) => patch({ nickname: e.target.value }) })),
        /* @__PURE__ */ import_react32.default.createElement(Row, { label: "标签", hint: "用逗号隔开" }, /* @__PURE__ */ import_react32.default.createElement("input", { className: "ab-input", value: edit.tags, onChange: (e) => patch({ tags: e.target.value }) })),
        /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react32.default.createElement(Seg, { value: whole ? "whole" : "secs", onChange: (v) => setMode(v === "whole"), options: [{ value: "secs", label: "分节" }, { value: "whole", label: "整段" }] }), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-muted ab-small" }, edit.secs.length - 1 + " 节 · " + body.length + " 字")),
        whole ? /* @__PURE__ */ import_react32.default.createElement("textarea", { className: "ab-textarea ab-persona-whole", value: body, onChange: (e) => setSecs(splitPersona(e.target.value)) }) : /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-psecs" }, edit.secs.map((s, i) => /* @__PURE__ */ import_react32.default.createElement(
          PersonaSection,
          {
            key: s.k,
            sec: s,
            lead: s.title === null,
            first: i <= 1,
            last: i === edit.secs.length - 1,
            pending: pending[s.k],
            onChange: (p) => updSec(s.k, p),
            onMove: (d) => moveSec(i, d),
            onDelete: () => delSec(s),
            onPolish: () => polish(s),
            onPick: (v) => pick(s, v),
            onFlip: () => flip(s)
          }
        )), /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-psec-add" }, /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-muted ab-small" }, "加一节："), suggest.map((t) => /* @__PURE__ */ import_react32.default.createElement("button", { key: t, type: "button", className: "ab-chip", onClick: () => addSec(t) }, t)), /* @__PURE__ */ import_react32.default.createElement("button", { type: "button", className: "ab-chip solid", onClick: () => addSec("") }, "＋ 自己起名"))),
        /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-flex ab-mt-3" }, waiting ? /* @__PURE__ */ import_react32.default.createElement("span", { className: "ab-muted ab-small" }, "还有 " + waiting + " 节 AI 润色没选定，选好再保存") : null, /* @__PURE__ */ import_react32.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react32.default.createElement(Btn, { kind: "primary", disabled: !dirty || !!waiting, onClick: save }, dirty ? "保存人格" : "已保存"))
      ) : loadErr ? /* @__PURE__ */ import_react32.default.createElement(Card, null, /* @__PURE__ */ import_react32.default.createElement(ErrorBlock, { title: "读不到人格卡", message: loadErr, onRetry: () => void load(sel) })) : /* @__PURE__ */ import_react32.default.createElement(Card, null, /* @__PURE__ */ import_react32.default.createElement(Empty, { icon: "⏳", text: "加载中…" })), confirm.node);
    }

    // client/src/pages/Identity.tsx
    function MindSelf({ toast, onEditPersona }) {
      const [d, setD] = (0, import_react33.useState)(null);
      const [draft, setDraft] = (0, import_react33.useState)(null);
      const [busy, setBusy] = (0, import_react33.useState)(false);
      const [edit, setEdit] = (0, import_react33.useState)(null);
      const [loadErr, setLoadErr] = (0, import_react33.useState)("");
      const [editErr, setEditErr] = (0, import_react33.useState)("");
      const confirm = useConfirm();
      const load = () => get("/mind/self").then((r) => {
        if (r && r.ok !== false) {
          setD(r);
          setLoadErr("");
          setDraft(Object.fromEntries((r.personality?.traits || []).map((t) => [t.id, t.base])));
        } else {
          setD(r || null);
          setLoadErr(r?.message || "读不到她的人格与自我");
        }
      }).catch((e) => setLoadErr("连不上插件：" + errMsg(e)));
      (0, import_react33.useEffect)(() => {
        void load();
      }, []);
      if (loadErr) return /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react33.default.createElement(ErrorBlock, { title: "读不到她的人格与自我", message: loadErr, hint: "人格卡和特质都跟着心智核心走。", onRetry: load }));
      if (!d) return /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react33.default.createElement(Skeleton, { kind: "card", label: "正在读人格与自我" }), /* @__PURE__ */ import_react33.default.createElement(Skeleton, { kind: "row", rows: 4, label: "正在读人格与自我" }));
      if (!d.ok) {
        return /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react33.default.createElement(
          Empty,
          {
            icon: "🪞",
            title: "心智核心没起来",
            text: d.message || "人格卡、特质和习惯都读不到；去「模块管理」看看心智核心在不在跑。",
            action: "重新读取",
            onAction: load
          }
        ));
      }
      const ps = d.personality || {};
      const profile = d.profile || {};
      const identity = d.identity || {};
      const story = profile.story || {};
      const versions = d.versions || {};
      const groups = [["E", "外向"], ["A", "宜人"], ["C", "尽责"], ["N", "情绪敏感"], ["O", "开放"], ["H", "诚实谦逊"], ["AT", "依恋"], ["X", "表达"]];
      const restore = async (kind, id) => {
        if (!await confirm.ask("退回到这个版本？", { hint: "会新存一个版本，写明是退回。", confirmLabel: "退回" })) return;
        const r = await post("/mind/self/restore", { kind, id });
        notify(toast, r, "退回了");
        void load();
      };
      const infer = async () => {
        if (ps.confirmed && !await confirm.ask("重新从人格卡推一份？", { hint: "只是给你参考，确认之前不会改她本来的样子。", confirmLabel: "推算" })) return;
        setBusy(true);
        const r = await post("/mind/traits/infer", {});
        setBusy(false);
        toast(r.message);
        void load();
      };
      const confirmBase = async () => {
        const r = await post("/mind/traits/confirm", { base: draft });
        toast(r.message);
        void load();
      };
      const changeSelf = (what, label, multiline) => {
        const cur = what === "values" || what === "hobbies" || what === "looks" ? profile[what] : what === "story" ? story.text : what === "name" ? identity.name : what === "ownerCall" ? d.ownerCall : identity.nickname;
        setEdit({ what, label, multiline: Boolean(multiline), value: cur || "" });
      };
      const saveSelf = async () => {
        if (!edit) return;
        if (!String(edit.value || "").trim()) {
          setEditErr("这一段不能空着");
          return;
        }
        setEditErr("");
        const r = await post("/mind/self/change", { what: edit.what, content: edit.value, why: "管理员在面板里改的" });
        toast(r.message);
        setEdit(null);
        void load();
      };
      const unread = (ps.alerts || []).filter((a) => !a.read);
      const BY = { owner: "你", self: "她自己", sleep: "睡觉时", migration: "迁移" };
      return /* @__PURE__ */ import_react33.default.createElement(import_react33.Fragment, null, edit ? /* @__PURE__ */ import_react33.default.createElement(Card, { title: "改" + edit.label, desc: "会存一个版本；长文字建议在「人设」页改。" }, /* @__PURE__ */ import_react33.default.createElement(
        Field,
        {
          label: edit.label,
          textarea: true,
          rows: edit.multiline ? 6 : 2,
          value: edit.value,
          error: editErr,
          hint: "空着不保存；改完会在「性格的版本」里留一条记录。",
          onChange: (v) => {
            setEdit({ ...edit, value: v });
            if (editErr && v.trim()) setEditErr("");
          }
        }
      ), /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-flex ab-gap-1" }, /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, kind: "primary", onClick: saveSelf }, "保存"), /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => setEdit(null) }, "取消"))) : null, unread.length ? /* @__PURE__ */ import_react33.default.createElement(Card, { title: "提醒", right: /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: async () => {
        await post("/mind/traits/alerts/read", {});
        void load();
      } }, "知道了") }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-list" }, unread.map((a, i) => /* @__PURE__ */ import_react33.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "meta" }, mindDay(a.at)), /* @__PURE__ */ import_react33.default.createElement("div", { className: "body" }, a.text, /* @__PURE__ */ import_react33.default.createElement("span", { className: "ab-muted ab-small" }, "  看下面「性格的版本」里的理由，必要时退回")))))) : null, /* @__PURE__ */ import_react33.default.createElement(
        Card,
        {
          fold: "self-traits",
          title: "性格（19 项）",
          desc: "「本来的样子」相当于她的天生气质，从第一版人格卡推出来、由你确认，她改人格卡不会动它。「现在」随经历慢慢变：同一种表现要在不同的日子里出现够多次才走一小步，每晚睡觉时检查。数值只给你看，她看到的是每一档对应的那句话。" + (ps.shadowMode ? " 影子模式开着：变化只计算、不生效。" : ""),
          right: /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-flex ab-gap-1" }, /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: infer, disabled: busy }, busy ? "推算中…" : "从人格卡推一份"), /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, kind: "primary", onClick: confirmBase }, ps.confirmed ? "保存本来的样子" : "确认这就是她"))
        },
        !ps.confirmed ? /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-note ab-mb-2" }, ps.inferred ? "下面「本来的样子」是从人格卡推出来的，括号里是依据。看看像不像她，不像就拖一下，再点「确认这就是她」。" : "还没推过：点「从人格卡推一份」（会调用一次模型），或者直接拖滑块设好再确认。") : null,
        groups.map(([g, label]) => /* @__PURE__ */ import_react33.default.createElement("div", { key: g, className: "ab-mb-2" }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-muted ab-small ab-mt-1 ab-mb-1" }, label), (ps.traits || []).filter((t) => t.group === g).map((t) => /* @__PURE__ */ import_react33.default.createElement(
          Row,
          {
            key: t.id,
            label: t.label,
            hint: "现在：" + (t.text || "") + (t.band !== t.baseBand ? `（从第 ${t.baseBand} 档变到第 ${t.band} 档）` : "") + (ps.inferred && ps.inferred.why && ps.inferred.why[t.id] ? "　依据：" + ps.inferred.why[t.id] : "")
          },
          /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-trait-ctl" }, /* @__PURE__ */ import_react33.default.createElement(Range, { value: draft ? draft[t.id] ?? t.base : t.base, min: 0.02, max: 0.98, step: 0.01, onChange: (v) => setDraft({ ...draft, [t.id]: v }), fmt: (v) => "本来 " + Math.round(v * 100) }), /* @__PURE__ */ import_react33.default.createElement("span", { className: "ab-small", title: "现在的值" }, "现在 " + Math.round(t.cur * 100) + (t.shadow !== null && t.shadow !== void 0 && t.shadow !== t.cur ? "（影子 " + Math.round(t.shadow * 100) + "）" : "")))
        ))))
      ), /* @__PURE__ */ import_react33.default.createElement(Card, { fold: "self-habits", title: "小习惯", desc: "同一类场合里反复出现、又被正面回应的反应会变成习惯；被冷落、被责怪的慢慢消失。" }, (ps.habits || []).length ? /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-list" }, (ps.habits || []).map((x) => /* @__PURE__ */ import_react33.default.createElement("div", { key: x.id || `${x.sit}-${x.act}`, className: "ab-li" }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "meta" }, (x.active ? "已经是习惯" : "还在形成") + " · 出现过 " + (x.count ?? 0) + " 次"), /* @__PURE__ */ import_react33.default.createElement("div", { className: "body" }, x.sit + "时，" + x.act)))) : /* @__PURE__ */ import_react33.default.createElement(Empty, { text: "还没有" })), /* @__PURE__ */ import_react33.default.createElement(Card, { title: "她自己写下的", desc: "她想通了可以随时改这些（人格卡、名字、价值观、爱好、外貌、自我故事、想变成的样子），改完会给你发通知（「心智参数 → 身份」里可以关），不需要你同意。年龄、生日、「专一」只有你能改。名字与小名在「人格卡与头像」中统一编辑并双向同步。" }, /* @__PURE__ */ import_react33.default.createElement(Row, { label: "名字与小名", hint: `名字：${identity.name || "（没有）"} · 小名：${identity.nickname || "（没有）"}（在「人格卡与头像」保存后会双向同步）` }, onEditPersona ? /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, kind: "ghost", onClick: onEditPersona }, "去人格卡修改 →") : null), /* @__PURE__ */ import_react33.default.createElement(Row, { label: "价值观", hint: profile.values || "（没写）" }, /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => changeSelf("values", "价值观") }, "改")), /* @__PURE__ */ import_react33.default.createElement(Row, { label: "爱好", hint: (profile.hobbies || "（没写）") + "（群里聊到这些，她更想接话）" }, /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => changeSelf("hobbies", "爱好") }, "改")), /* @__PURE__ */ import_react33.default.createElement(Row, { label: "外貌", hint: profile.looks || "（没写）" }, /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => changeSelf("looks", "外貌") }, "改")), /* @__PURE__ */ import_react33.default.createElement(Row, { label: "对你的称呼", hint: "她现在叫你「" + (d.ownerCall || "管理员") + "」" + (profile.ownerCall ? "" : "（你一开始设的）") + "。" + (d.ownerCallOk === true ? "她可以自己换个叫法，会通知你。" : "她现在不能自己改：" + d.ownerCallOk + "。") + "开关在「心智参数 → 身份」。" }, /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => changeSelf("ownerCall", "对你的称呼") }, "改")), /* @__PURE__ */ import_react33.default.createElement(Row, { label: "想变成的样子", hint: (profile.goals || []).length ? (profile.goals || []).map((g) => g.text).join("；") : "（没有）" }, (profile.goals || []).length ? /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: async () => {
        const g = profile.goals?.[0];
        if (!g) return;
        if (!await confirm.ask("删掉「" + g.text + "」？", { confirmLabel: "删掉" })) return;
        await post("/mind/self/goal/drop", { text: g.text });
        void load();
      } }, "删一个") : null)), /* @__PURE__ */ import_react33.default.createElement(Card, { fold: "self-story", title: "她的故事", desc: "她用自己的话写的「我是怎么变成现在这样的」（叙事身份，McAdams）；有重要的经历时，睡觉整理会更新，重要的经历成为新的一章。", right: /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => changeSelf("story", "她的故事", true) }, "改") }, story.text ? /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-small ab-pre-wrap" }, story.text) : /* @__PURE__ */ import_react33.default.createElement(Empty, { text: "还没写" }), (story.chapters || []).length ? /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-muted ab-small ab-mt-2" }, "章节：" + (story.chapters || []).map((c) => mindDay(c.at || 0).slice(0, 10) + " " + (c.title || "")).join(" · ")) : null), /* @__PURE__ */ import_react33.default.createElement(Card, { fold: "self-versions", title: "人格卡的版本", desc: "谁改的、为什么改。退回会新存一个版本。人格卡原文在「人设」页编辑。" }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-list" }, (versions.persona || []).map((v, i) => /* @__PURE__ */ import_react33.default.createElement("div", { key: v.id, className: "ab-li" }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "meta" }, mindDay(v.at) + " · " + (BY[v.by || ""] || v.by || "") + " · " + (v.data?.chars ?? 0) + " 字" + (v.data?.name ? " · " + v.data.name : "")), /* @__PURE__ */ import_react33.default.createElement("div", { className: "body" }, v.reason || "（没写理由）"), i > 0 ? /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => restore("persona", v.id) }, "退回") : /* @__PURE__ */ import_react33.default.createElement("span", { className: "ab-muted ab-small" }, "现在用的"))))), /* @__PURE__ */ import_react33.default.createElement(Card, { fold: "self-changes", title: "她改过自己的记录" }, (versions.self || []).length ? /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-list" }, (versions.self || []).map((v) => /* @__PURE__ */ import_react33.default.createElement("div", { key: v.id, className: "ab-li" }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "meta" }, mindDay(v.at) + " · " + (BY[v.by || ""] || v.by || "")), /* @__PURE__ */ import_react33.default.createElement("div", { className: "body" }, v.reason, v.data && v.data.what !== "persona" && v.data.what !== "story" ? /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-muted ab-small" }, (v.data.before ? "「" + String(v.data.before).slice(0, 60) + "」→ " : "") + "「" + String(v.data.after || "").slice(0, 80) + "」") : null), v.data && v.data.what !== "goal" ? /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => restore("self", v.id) }, "退回这一项") : null))) : /* @__PURE__ */ import_react33.default.createElement(Empty, { text: "还没改过" })), /* @__PURE__ */ import_react33.default.createElement(Card, { fold: "self-trait-versions", title: "性格的版本", desc: "每次不知不觉走了一步、你确认或退回，都存一个版本，写着理由。" }, (versions.traits || []).length ? /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-list" }, (versions.traits || []).map((v, i) => /* @__PURE__ */ import_react33.default.createElement("div", { key: v.id, className: "ab-li" }, /* @__PURE__ */ import_react33.default.createElement("div", { className: "meta" }, mindDay(v.at) + " · " + (BY[v.by || ""] || v.by || "")), /* @__PURE__ */ import_react33.default.createElement("div", { className: "body ab-small" }, v.reason), i > 0 ? /* @__PURE__ */ import_react33.default.createElement(Btn, { small: true, onClick: () => restore("traits", v.id) }, "退回") : null))) : /* @__PURE__ */ import_react33.default.createElement(Empty, { text: "还没有" })), /* @__PURE__ */ import_react33.default.createElement(MindVersions, { versions, restore, load, toast }), /* @__PURE__ */ import_react33.default.createElement(Card, { fold: "self-prompt", title: "她看到的「她是谁」", desc: "每轮放在系统提示词开头的内容（人格卡 + 她自己写的 + 故事摘要 + 不知不觉的变化）。很少变，所以大多数时候能命中缓存。" }, /* @__PURE__ */ import_react33.default.createElement("pre", { className: "ab-pre-scroll" }, d.prompt)), confirm.node);
    }
    function Identity({ st, toast, reload, jump }) {
      const [mode, setMode] = (0, import_react33.useState)(() => {
        try {
          return localStorage.getItem("kith.identity.mode") || "self";
        } catch {
          return "self";
        }
      });
      (0, import_react33.useEffect)(() => {
        if (jump?.section === "self-persona") setMode("persona");
      }, [jump]);
      const pick = (v) => {
        setMode(v);
        try {
          localStorage.setItem("kith.identity.mode", v);
        } catch {
        }
      };
      return /* @__PURE__ */ import_react33.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react33.default.createElement(Card, { title: "人格与自我", desc: "人格卡是叙述底稿；名字、小名、自我描述和故事是她的自我记录。改名字/小名会双向同步。" }, /* @__PURE__ */ import_react33.default.createElement(Seg, { value: mode, onChange: pick, options: [{ value: "self", label: "自我与性格" }, { value: "persona", label: "人格卡与头像" }] })), mode === "persona" ? /* @__PURE__ */ import_react33.default.createElement(Persona, { st, toast, reload }) : /* @__PURE__ */ import_react33.default.createElement(MindSelf, { toast, onEditPersona: () => pick("persona") }));
    }

    // client/src/pages/Logs.tsx
    var import_react35 = __toESM(require("react"), 1);

    // client/src/components/LogsView.tsx
    var import_react34 = __toESM(require("react"), 1);
    function logEntryKey(e, seen) {
      const base = `${e.time}\0${e.level}\0${e.area}\0${e.text}`;
      const count = (seen.get(base) || 0) + 1;
      seen.set(base, count);
      return count === 1 ? base : `${base}#${count}`;
    }
    function LogLine({ e }) {
      return /* @__PURE__ */ import_react34.default.createElement("div", { className: cx("ab-log", e.level) }, /* @__PURE__ */ import_react34.default.createElement("span", { className: "t" }, e.time), /* @__PURE__ */ import_react34.default.createElement("span", { className: "a" }, e.area), /* @__PURE__ */ import_react34.default.createElement("span", { className: "m" }, e.text));
    }
    function RecentLogs({ go }) {
      const [items, setItems] = (0, import_react34.useState)(null);
      const [open, setOpen] = (0, import_react34.useState)(false);
      usePolling(async (signal) => {
        const r = await get("/logs?limit=8&level=info", { signal });
        if (!signal?.aborted && r && !r.aborted) setItems(r.entries || []);
      }, 5e3, [open], { enabled: open });
      const seen = /* @__PURE__ */ new Map();
      return /* @__PURE__ */ import_react34.default.createElement(
        Card,
        {
          fold: "overview-logs",
          title: "最近日志",
          className: "ab-recent",
          onToggle: (e) => setOpen(e.currentTarget.open),
          right: /* @__PURE__ */ import_react34.default.createElement(Btn, { kind: "ghost", small: true, onClick: () => go("logs") }, "全部日志 →")
        },
        items === null ? /* @__PURE__ */ import_react34.default.createElement(Empty, { icon: "⏳", text: "加载中…" }) : items.length === 0 ? /* @__PURE__ */ import_react34.default.createElement("p", { className: "ab-muted ab-small" }, "暂无日志") : /* @__PURE__ */ import_react34.default.createElement("div", { className: "ab-logs compact" }, items.toReversed().map((e) => /* @__PURE__ */ import_react34.default.createElement(LogLine, { key: logEntryKey(e, seen), e })))
      );
    }

    // client/src/pages/Logs.tsx
    var LEVEL_OPTIONS = [
      { value: "debug", label: "全部" },
      { value: "info", label: "一般" },
      { value: "warn", label: "警告" },
      { value: "error", label: "错误" }
    ];
    var AREA_OPTIONS = [
      { value: "", label: "所有模块" },
      { value: "core", label: "核心" },
      { value: "chat", label: "聊天" },
      { value: "onebot", label: "QQ 网关" },
      { value: "snowluma", label: "SnowLuma" },
      { value: "sticker", label: "表情" },
      { value: "qzone", label: "空间" },
      { value: "voice", label: "语音" },
      { value: "imagegen", label: "生图" },
      { value: "mind", label: "心智" }
    ];
    function Logs() {
      const [items, setItems] = (0, import_react35.useState)(null);
      const [level, setLevel] = (0, import_react35.useState)("info");
      const [area, setArea] = (0, import_react35.useState)("");
      const [auto, setAuto] = (0, import_react35.useState)(true);
      const [err, setErr] = (0, import_react35.useState)("");
      const reqSeqRef = (0, import_react35.useRef)(0);
      const load = (0, import_react35.useCallback)(async (signal) => {
        const seq = ++reqSeqRef.current;
        try {
          const r = await get("/logs?limit=400&level=" + level + "&area=" + area, { signal });
          if (seq !== reqSeqRef.current || signal?.aborted || r?.aborted) return;
          if (r && r.ok !== false) {
            setItems(r.entries || []);
            setErr("");
          } else {
            setItems([]);
            setErr(r?.message || "读不到日志");
          }
        } catch (e) {
          if (seq === reqSeqRef.current && !signal?.aborted) {
            setItems([]);
            setErr("连不上插件：" + errMsg(e));
          }
        }
      }, [level, area]);
      (0, import_react35.useEffect)(() => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void load(controller?.signal);
        return () => controller?.abort();
      }, [load]);
      usePolling(load, 3e3, [load], { enabled: auto, immediate: false });
      const seen = /* @__PURE__ */ new Map();
      return /* @__PURE__ */ import_react35.default.createElement(
        Card,
        {
          title: "日志",
          desc: "所有后台动作都在这里，令牌和密码已自动打码。完整日志文件在 ~/.dsh/plugins-data/kith/logs/。",
          right: /* @__PURE__ */ import_react35.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react35.default.createElement(Select, { value: level, onChange: setLevel, width: 110, options: LEVEL_OPTIONS }), /* @__PURE__ */ import_react35.default.createElement(Select, { value: area, onChange: setArea, width: 130, options: AREA_OPTIONS }), /* @__PURE__ */ import_react35.default.createElement("span", { className: "ab-switch-row" }, /* @__PURE__ */ import_react35.default.createElement(Switch, { on: auto, onChange: setAuto }), /* @__PURE__ */ import_react35.default.createElement("span", { className: "ab-muted ab-small" }, "自动刷新")))
        },
        err ? /* @__PURE__ */ import_react35.default.createElement(ErrorBlock, { title: "读不到日志", message: err, onRetry: () => {
          void load();
        } }) : items === null ? /* @__PURE__ */ import_react35.default.createElement(Skeleton, { kind: "row", rows: 6, label: "正在读日志" }) : items.length === 0 ? /* @__PURE__ */ import_react35.default.createElement(Empty, { icon: "🗒️", title: "没有符合条件的日志", text: "换个级别或模块看看；「全部」会显示 debug 级别的细节。", action: "看全部级别", onAction: () => {
          setLevel("debug");
          setArea("");
        } }) : /* @__PURE__ */ import_react35.default.createElement("div", { className: "ab-logs" }, items.toReversed().map((e) => /* @__PURE__ */ import_react35.default.createElement(LogLine, { key: logEntryKey(e, seen), e })))
      );
    }

    // client/src/pages/MindPeople.tsx
    var import_react36 = __toESM(require("react"), 1);
    function StarMap({ onPick, q }) {
      const [g, setG] = (0, import_react36.useState)(
        () => PANEL_CACHE.readSecondary("peopleGraph", 15e3)
      );
      const [hover, setHover] = (0, import_react36.useState)("");
      (0, import_react36.useEffect)(() => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        void get("/mind/people/graph", { signal: controller?.signal }).then((r) => {
          if (r?.aborted) return;
          if (r && r.ok !== false) PANEL_CACHE.writeSecondary("peopleGraph", r);
          setG(r);
        }).catch(() => setG({ ok: false }));
        return () => controller?.abort();
      }, []);
      const computed = (0, import_react36.useMemo)(() => {
        if (!g || !g.ok || !(g.people || []).length) return null;
        const people = (g.people || []).slice(0, 120);
        const byId = new Map(people.map((p) => [p.id, p]));
        const w2 = /* @__PURE__ */ new Map();
        for (const e of g.edges || []) {
          w2.set(e.a + "|" + e.b, e.n);
          w2.set(e.b + "|" + e.a, e.n);
        }
        const S2 = g.layout?.size || 600;
        const C2 = S2 / 2;
        const R2 = S2 / 2 - 40;
        let order2;
        let pos2;
        if (Array.isArray(g.layout?.order) && g.layout?.positions) {
          order2 = g.layout.order.map((id) => byId.get(id)).filter((p) => Boolean(p));
          const positions = g.layout.positions;
          pos2 = new Map(order2.map((p) => {
            const pt = positions[p.id] || { x: C2, y: C2 };
            return [p.id, { x: pt.x, y: pt.y, p }];
          }));
        } else {
          const left = people.toSorted((a, b) => Number(Boolean(b.owner)) - Number(Boolean(a.owner)) || b.closeness - a.closeness);
          const first = left.shift();
          order2 = first ? [first] : [];
          while (left.length) {
            const lastNode = order2[order2.length - 1];
            if (!lastNode) break;
            const last = lastNode.id;
            let bi = 0;
            let best = 0;
            left.forEach((p, i) => {
              const n = w2.get(last + "|" + p.id) || 0;
              if (n > best) {
                best = n;
                bi = i;
              }
            });
            if (!best) left.forEach((p, i) => {
              const n = order2.reduce((t, o) => t + (w2.get(o.id + "|" + p.id) || 0), 0);
              if (n > best) {
                best = n;
                bi = i;
              }
            });
            const picked = left.splice(bi, 1)[0];
            if (picked) order2.push(picked);
          }
          const near = (p) => Math.max(0, Math.min(1, p.owner ? 0.95 : p.closeness));
          const span = order2.map((p) => 1 + 4 * near(p));
          const total = span.reduce((a, b) => a + b, 0);
          let acc = 0;
          pos2 = new Map(order2.map((p, i) => {
            const s = span[i] ?? 1;
            const a = (acc + s / 2) / total * Math.PI * 2 - Math.PI / 2;
            acc += s;
            const r = 60 + (1 - near(p)) * (R2 - 60);
            return [p.id, { x: C2 + r * Math.cos(a), y: C2 + r * Math.sin(a), p }];
          }));
        }
        const maxN2 = Math.max(1, ...(g.edges || []).map((e) => e.n));
        const visibleEdges2 = (g.edges || []).filter((e) => pos2.has(e.a) && pos2.has(e.b));
        return { S: S2, C: C2, R: R2, order: order2, pos: pos2, w: w2, maxN: maxN2, visibleEdges: visibleEdges2 };
      }, [g]);
      if (!g) return /* @__PURE__ */ import_react36.default.createElement("p", { className: "ab-muted" }, "读取中…");
      if (!computed) return /* @__PURE__ */ import_react36.default.createElement(Empty, { text: "还没认识谁" });
      const { S, C, R, order, pos, w, maxN, visibleEdges } = computed;
      const match = (p) => Boolean(q && [p.name, p.id, p.typeLabel].join(" ").toLowerCase().includes(q.toLowerCase()));
      const focus = hover || "";
      return /* @__PURE__ */ import_react36.default.createElement("figure", { className: "ab-starmap" }, /* @__PURE__ */ import_react36.default.createElement("svg", { viewBox: `0 0 ${S} ${S}`, role: "group", "aria-label": "关系星图" }, [0.33, 0.66, 1].map((k) => /* @__PURE__ */ import_react36.default.createElement("circle", { key: k, className: "orbit", cx: C, cy: C, r: 60 + k * (R - 60) })), visibleEdges.map((e) => {
        const a = pos.get(e.a);
        const b = pos.get(e.b);
        const on = focus && (e.a === focus || e.b === focus);
        return /* @__PURE__ */ import_react36.default.createElement(
          "line",
          {
            key: e.a + e.b,
            x1: a.x,
            y1: a.y,
            x2: b.x,
            y2: b.y,
            stroke: on ? "var(--ab-sea)" : "var(--ab-sub)",
            strokeOpacity: on ? 0.9 : focus ? 0.08 : 0.25,
            strokeWidth: 0.8 + 2.5 * (e.n / maxN)
          }
        );
      }), /* @__PURE__ */ import_react36.default.createElement("circle", { cx: C, cy: C, r: 24, fill: "var(--ab-foam-2)" }), /* @__PURE__ */ import_react36.default.createElement("circle", { cx: C, cy: C, r: 15, fill: "var(--ab-sea)" }), /* @__PURE__ */ import_react36.default.createElement("text", { x: C, y: C + 34, textAnchor: "middle", fontSize: 13, fill: "var(--ab-text)", fontWeight: 700 }, g.self || "她"), order.map((p) => {
        const { x, y } = pos.get(p.id);
        const size = 4 + 12 * Math.max(0, Math.min(1, p.owner ? 1 : p.closeness));
        const dim = q && !match(p) || focus && focus !== p.id && !w.get(focus + "|" + p.id);
        const personLabel = [p.name || p.id, p.typeLabel, "亲近 " + Math.round(p.closeness * 100)].filter(Boolean).join(" · ");
        return /* @__PURE__ */ import_react36.default.createElement(
          "g",
          {
            key: p.id,
            className: "person-node ab-clickable",
            tabIndex: 0,
            role: "button",
            "aria-label": personLabel,
            opacity: dim ? 0.25 : 1,
            onClick: () => onPick(p.id),
            onKeyDown: (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onPick(p.id);
              }
            },
            onFocus: () => setHover(p.id),
            onBlur: () => setHover(""),
            onMouseEnter: () => setHover(p.id),
            onMouseLeave: () => setHover("")
          },
          /* @__PURE__ */ import_react36.default.createElement(
            "circle",
            {
              cx: x,
              cy: y,
              r: size,
              fill: p.owner ? "var(--ab-warn)" : p.noMemory ? "var(--ab-dim)" : "var(--ab-sky)",
              stroke: match(p) ? "var(--ab-err)" : "var(--ab-card)",
              strokeWidth: match(p) ? 3 : 1.5
            }
          ),
          size >= 8 || match(p) || focus === p.id ? /* @__PURE__ */ import_react36.default.createElement("text", { x, y: y - size - 4, textAnchor: "middle", fontSize: 11, fill: "var(--ab-text)" }, (p.name || p.id.replace(/^qq:/, "")).slice(0, 8)) : null,
          /* @__PURE__ */ import_react36.default.createElement("title", null, personLabel)
        );
      })), /* @__PURE__ */ import_react36.default.createElement("figcaption", { className: "ab-starmap-caption" }, "距离表示亲近程度，连线表示同一段记忆。选择人物查看详情。"));
    }
    function MindPeople({ toast, go }) {
      const [d, setD] = (0, import_react36.useState)(null);
      const [q, setQ] = (0, import_react36.useState)("");
      const [open, setOpen] = (0, import_react36.useState)("");
      const [gone, setGone] = (0, import_react36.useState)([]);
      const [view, setView] = (0, import_react36.useState)(() => {
        try {
          return localStorage.getItem("kith.peopleView") || "list";
        } catch {
          return "list";
        }
      });
      const switchView = (v) => {
        setView(v);
        try {
          localStorage.setItem("kith.peopleView", v);
        } catch {
        }
      };
      const pick = (id) => {
        switchView("list");
        setOpen(id);
        setQ("");
        setTimeout(() => {
          const el = document.getElementById("person-" + id.replace(/\W/g, ""));
          if (!el) return;
          el.focus({ preventScroll: true });
          el.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        }, 50);
      };
      const [follows, setFollows] = (0, import_react36.useState)([]);
      const [impression, setImpression] = (0, import_react36.useState)(null);
      const [loadErr, setLoadErr] = (0, import_react36.useState)("");
      const [linkMain, setLinkMain] = (0, import_react36.useState)("");
      const [linkOther, setLinkOther] = (0, import_react36.useState)("");
      const [bindCode, setBindCode] = (0, import_react36.useState)(null);
      const [redeemCode, setRedeemCode] = (0, import_react36.useState)("");
      const [redeemOther, setRedeemOther] = (0, import_react36.useState)("");
      const [crossBusy, setCrossBusy] = (0, import_react36.useState)(false);
      const [followupEnabled, setFollowupEnabled] = (0, import_react36.useState)(null);
      const confirm = useConfirm();
      const load = () => {
        void get("/mind/people").then((r) => {
          if (r && r.ok !== false) {
            setD(r);
            setLoadErr("");
          } else {
            setD(r || null);
            setLoadErr(r?.message || "读不到关系");
          }
        }).catch((e) => setLoadErr("连不上插件：" + errMsg(e)));
        setLoadErr("");
        void get("/mind/people/forgotten").then((r) => setGone(r && r.list || [])).catch(() => {
        });
        void get("/mind/followups").then((r) => setFollows(r && r.list || [])).catch(() => {
        });
        void get("/mind/settings").then((r) => {
          if (r && r.values && typeof r.values["memory.followup"] === "boolean") setFollowupEnabled(Boolean(r.values["memory.followup"]));
        }).catch(() => {
        });
      };
      const toggleFollowup = async (next) => {
        setFollowupEnabled(next);
        const r = await post("/mind/settings/save", { patch: { "memory.followup": next } });
        notify(toast, r);
      };
      const stopAsking = async (f) => {
        const r = await post("/mind/followups/close", { id: f.id });
        notify(toast, r);
        load();
      };
      (0, import_react36.useEffect)(() => {
        load();
      }, []);
      if (loadErr) return /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react36.default.createElement(ErrorBlock, { title: "读不到关系", message: loadErr, hint: "人表跟着心智核心走。", onRetry: load }));
      if (d && !d.ok) {
        return /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react36.default.createElement(
          Empty,
          {
            icon: "🧠",
            title: "心智核心没起来",
            text: d.message || "关系读不到；去「模块管理」看看心智核心在不在跑。",
            action: "重新读取",
            onAction: load
          }
        ));
      }
      const forget = async (p, mode) => {
        const who = (p.name || "这个人") + "（" + p.id.replace(/^qq:/, "QQ ") + "）";
        const body = { id: p.id, mode };
        if (mode === "delete") {
          if (!await confirm.ask("忘掉 " + who + "？", { hint: "她对他的关系、关于他的事、和他的私聊、他说过的原话都会移进恢复区（30 天内能放回来）。和别人一起经历、他只是在场的事留着。", confirmLabel: "继续" })) return;
          if (!await confirm.ask("再确认一次：现在就忘掉 " + who + "？", { confirmLabel: "忘掉" })) return;
          body.confirm = true;
        } else if (mode === "stop") {
          body.clear = await confirm.ask("以后不记 " + who + " 了", {
            hint: "他说的话不再进她的记忆（聊天照常回）。以前关于他的记忆要不要也一起移走？",
            options: [{ label: "一起移进恢复区", value: "clear" }, { label: "以前的留着", value: "keep" }],
            cancelLabel: "取消"
          });
        }
        const r = await post("/mind/people/forget", body);
        notify(toast, r);
        load();
      };
      const restorePerson = async (g) => {
        if (!await confirm.ask("把 " + (g.name || g.id) + " 从恢复区放回来？", { confirmLabel: "放回来" })) return;
        const r = await post("/mind/people/restore", { id: g.id });
        notify(toast, r);
        load();
      };
      const list = d?.list || [];
      const needle = q.trim().toLowerCase();
      const shown = list.filter((p) => !needle || [p.name, p.id, ...p.ids || [], ...p.aliases || [], p.typeLabel, p.tom?.note].join(" ").toLowerCase().includes(needle)).slice(0, 300);
      const linkAccounts = async () => {
        const mainId = linkMain || list[0]?.id || "";
        const otherId = linkOther.trim();
        if (!mainId || !otherId) {
          toast("请填好主身份和要关联的跨平台账号（如 telegram:123）", "err");
          return;
        }
        setCrossBusy(true);
        try {
          const r = await post("/mind/people/link", { mainId, otherId });
          notify(toast, r);
          if (r.ok) {
            setLinkOther("");
            load();
          }
        } finally {
          setCrossBusy(false);
        }
      };
      const issueCode = async () => {
        const personId = linkMain || list[0]?.id || "";
        if (!personId) {
          toast("请先选择主身份", "err");
          return;
        }
        setCrossBusy(true);
        try {
          const r = await post("/mind/people/bind-code", { personId });
          if (r.ok) {
            setBindCode(r);
            toast("已生成 10 分钟一次性绑定码", "ok");
          } else toast(r.message || "生成绑定码失败", "err");
        } finally {
          setCrossBusy(false);
        }
      };
      const redeemCodeAction = async () => {
        const code = redeemCode.trim();
        const otherId = redeemOther.trim();
        if (!code || !otherId) {
          toast("请填好绑定码与待绑定平台账号（如 telegram:123）", "err");
          return;
        }
        setCrossBusy(true);
        try {
          const r = await post("/mind/people/bind-redeem", { code, otherId });
          notify(toast, r);
          if (r.ok) {
            setRedeemCode("");
            setRedeemOther("");
            setBindCode(null);
            load();
          }
        } finally {
          setCrossBusy(false);
        }
      };
      const unlinkAlias = async (aliasId) => {
        setCrossBusy(true);
        try {
          const r = await post("/mind/people/unlink", { id: aliasId });
          notify(toast, r);
          if (r.ok) load();
        } finally {
          setCrossBusy(false);
        }
      };
      const edit = async (id, patch) => {
        const r = await post("/mind/people/edit", { id, patch });
        notify(toast, r, "已保存");
        if (r.ok) load();
        return Boolean(r.ok);
      };
      const texts = (arr) => (arr || []).map((x) => typeof x === "string" ? x : x.text || "").join("、");
      const personCard = (p) => {
        const r = p.rel || {};
        const t = p.tom || {};
        const isOpen = open === p.id;
        const id = "person-" + p.id.replace(/\W/g, "");
        const detailId = id + "-details";
        const name = p.name || "未命名";
        const pending = follows.filter((f) => f.about === p.id);
        const editing = isOpen && impression?.id === p.id;
        const scoreFields = [["亲近", r.closeness], ["喜欢", r.liking], ["尊重", r.respect], ["信任", r.trust]];
        if (p.owner || r.intimacy) scoreFields.push(["亲密", r.intimacy], ["承诺", r.commitment]);
        const showPassion = p.owner && (d?.passionEnabled ?? Boolean(r.passion));
        if (showPassion) scoreFields.push(["激情", r.passion]);
        const change = r.passionChange;
        const points = change ? Number((change.delta * 100).toFixed(1)) : 0;
        const detailFields = [
          ["她叫对方", r.call && "「" + r.call + "」"],
          ["对方叫她", r.callMe && "「" + r.callMe + "」"],
          ["曾用名", (p.aliases || []).join("、")],
          ["喜欢 / 在意", texts(t.likes)],
          ["习惯", texts(t.habits)],
          ["她理解对方知道什么", (t.knowledge || []).slice(-6).map((e) => (e.state === "known" ? "知道" : "还不知道") + "「" + e.topic + "」").join("；")],
          ["最近", t.mood && t.mood.text + "（" + timeAgo(t.mood.at) + "）"],
          ["老梗", texts(r.topics)],
          ["别碰", texts(r.limits)],
          ["重要时刻", (r.moments || []).map((m) => mindDay(m.at).slice(0, 10) + " " + m.text).join("；")],
          ["没解开的结", texts(r.knots)],
          ["激情", showPassion && (change ? "最近一段变化 " + (points > 0 ? "+" : "") + points + " 分 · " + timeAgo(change.at) : "整理管理员私聊时，按对话中明确表现出来的吸引变化更新。")],
          ["其他印象", [(r.rivalry ?? 0) >= 0.3 && "有点暗暗较劲", (r.flirts || []).length >= 3 && "最近老撩她、纠缠她"].filter(Boolean).join(" · ")]
        ].filter((pair) => Boolean(pair[1]));
        return /* @__PURE__ */ import_react36.default.createElement("article", { key: p.id, id, tabIndex: -1, className: cx("ab-person", p.owner && "owner", isOpen && "expanded") }, /* @__PURE__ */ import_react36.default.createElement("header", { className: "ab-person-head" }, /* @__PURE__ */ import_react36.default.createElement("span", { className: "ab-person-mark", "aria-hidden": true }, p.name ? Array.from(String(p.name).trim())[0] || navIcon("mind") : navIcon("mind")), /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-id" }, /* @__PURE__ */ import_react36.default.createElement("h2", null, name), /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-meta" }, p.typeLabel ? /* @__PURE__ */ import_react36.default.createElement("span", { className: "ab-person-tag" }, p.typeLabel) : null, /* @__PURE__ */ import_react36.default.createElement("span", null, p.id.replace(/^qq:/, "QQ ")), (p.ids || []).filter((alt) => alt !== p.id).map((alt) => /* @__PURE__ */ import_react36.default.createElement("span", { key: alt, className: "ab-person-tag" }, alt)), r.lastContact ? /* @__PURE__ */ import_react36.default.createElement("span", null, timeAgo(r.lastContact) + "联系过") : p.lastSeen ? /* @__PURE__ */ import_react36.default.createElement("span", null, mindDay(p.lastSeen) + " 来过") : null, r.n ? /* @__PURE__ */ import_react36.default.createElement("span", null, "聊过 " + r.n + " 段") : null, pending.length ? /* @__PURE__ */ import_react36.default.createElement("span", null, "惦记着 " + pending.length + " 件事") : null, p.noMemory ? /* @__PURE__ */ import_react36.default.createElement("span", null, "已停止记录") : null))), /* @__PURE__ */ import_react36.default.createElement("dl", { className: "ab-person-scores", "aria-label": "关系指标（满分 100）" }, scoreFields.map(([label, score]) => {
          const value = Math.round(Math.max(0, Math.min(1, Number(score) || 0)) * 100);
          return /* @__PURE__ */ import_react36.default.createElement("div", { key: label }, /* @__PURE__ */ import_react36.default.createElement("dt", null, label), /* @__PURE__ */ import_react36.default.createElement("dd", null, value), /* @__PURE__ */ import_react36.default.createElement("span", { className: "track", "aria-hidden": true }, /* @__PURE__ */ import_react36.default.createElement("i", { style: { width: value + "%" } })));
        })), r.debt ? /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-meta" }, "人情 · " + (r.debt > 0 ? "她欠 " + r.debt : "对方欠 " + -r.debt)) : null, t.note && !editing ? /* @__PURE__ */ import_react36.default.createElement("p", { className: "ab-person-note" }, t.note) : null, isOpen ? /* @__PURE__ */ import_react36.default.createElement("div", { id: detailId, className: "ab-person-details" }, detailFields.length ? /* @__PURE__ */ import_react36.default.createElement("dl", { className: "ab-person-fields" }, detailFields.map(([label, value]) => /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-field", key: label }, /* @__PURE__ */ import_react36.default.createElement("dt", null, label), /* @__PURE__ */ import_react36.default.createElement("dd", null, value)))) : null, (p.ids || []).filter((alt) => alt !== p.id).length ? /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-field" }, /* @__PURE__ */ import_react36.default.createElement("b", null, "已关联跨平台账号"), (p.ids || []).filter((alt) => alt !== p.id).map((alt) => /* @__PURE__ */ import_react36.default.createElement("div", { key: alt, className: "ab-person-follow" }, /* @__PURE__ */ import_react36.default.createElement("span", null, alt), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", disabled: crossBusy, onClick: () => unlinkAlias(alt) }, "解绑")))) : null, pending.length ? /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-field" }, /* @__PURE__ */ import_react36.default.createElement("b", null, "惦记着的事"), pending.map((f) => /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-follow", key: f.id }, /* @__PURE__ */ import_react36.default.createElement("span", null, f.gist + (f.asks ? "（问过 " + f.asks + " 次）" : f.nextAt > Date.now() ? "（" + mindDay(f.nextAt).slice(0, 10) + " 以后会问）" : "（下次聊天时会问）")), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => stopAsking(f) }, "不用问了")))) : null, editing && impression ? /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-edit" }, /* @__PURE__ */ import_react36.default.createElement("label", { htmlFor: id + "-impression" }, "对这个人的印象"), /* @__PURE__ */ import_react36.default.createElement("textarea", { id: id + "-impression", className: "ab-textarea", rows: 4, autoFocus: true, value: impression.text, onChange: (e) => setImpression({ id: p.id, text: e.target.value }) }), /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-actions" }, /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setImpression(null) }, "取消"), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "primary", onClick: async () => {
          if (await edit(p.id, { note: impression.text })) setImpression((current2) => current2?.id === p.id ? null : current2);
        } }, "保存印象"))) : null) : null, /* @__PURE__ */ import_react36.default.createElement("footer", { className: "ab-person-actions" }, isOpen && (r.knots || []).length ? /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
          if (!await confirm.ask("把她对这个人的心结都清掉？", { confirmLabel: "清掉" })) return;
          await edit(p.id, { knots: [] });
        } }, "清掉心结") : null, isOpen && !p.owner ? p.noMemory ? /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
          const r2 = await post("/mind/people/forget", { id: p.id, mode: "resume" });
          toast(r2.message);
          load();
        } }, "恢复记录") : /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => forget(p, "stop") }, "停止记录") : null, isOpen && !p.owner ? /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "danger", onClick: () => forget(p, "delete") }, "忘掉这个人") : null, editing ? null : /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
          setOpen(p.id);
          setImpression((current2) => current2?.id === p.id ? current2 : { id: p.id, text: t.note || "" });
        } }, "写印象"), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, expanded: isOpen, controls: isOpen ? detailId : void 0, onClick: () => setOpen(isOpen ? "" : p.id) }, isOpen ? "收起" : "详细")));
      };
      return /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-people" }, /* @__PURE__ */ import_react36.default.createElement(Card, { desc: d && (d.exclusive ? "「专一」已开启，亲密、激情和承诺只对管理员。" : "「专一」已关闭，她也可能慢慢喜欢上别人。") }, followupEnabled !== null ? /* @__PURE__ */ import_react36.default.createElement(Row, { label: "惦记别人的事（自然追问）", hint: "对方提过还没出结果的事（面试、体检、考试等），她会在聊天时自然问一句" }, /* @__PURE__ */ import_react36.default.createElement(Switch, { on: followupEnabled, label: "惦记别人的事", onChange: (v) => void toggleFollowup(v) })) : null, /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-people-tools" }, /* @__PURE__ */ import_react36.default.createElement("label", { className: "ab-people-search" }, navIcon("find"), /* @__PURE__ */ import_react36.default.createElement("input", { className: "ab-input", type: "search", "aria-label": "查找人物", placeholder: "查找姓名、账号或关系", value: q, onChange: (e) => setQ(e.target.value) })), /* @__PURE__ */ import_react36.default.createElement(Seg, { value: view, options: [{ value: "list", label: "列表" }, { value: "map", label: "星图" }], onChange: switchView }))), list.length ? /* @__PURE__ */ import_react36.default.createElement(Card, { id: "people-cross-platform", fold: "people-cross-platform", title: "跨平台身份关联与交接", desc: "把同一位好友或管理员的 QQ、Telegram 等平台账号并成同一个人：共享关系与记忆，首次跨平台私聊时自动带出熟悉背景。" }, /* @__PURE__ */ import_react36.default.createElement(Row, { label: "主身份" }, /* @__PURE__ */ import_react36.default.createElement(
        Select,
        {
          width: 260,
          value: linkMain || list[0]?.id || "",
          options: list.map((p) => ({ value: p.id, label: `${p.name || p.id}（${p.id}）` })),
          onChange: (v) => setLinkMain(v)
        }
      )), /* @__PURE__ */ import_react36.default.createElement(Row, { label: "手动关联账号", hint: "输入另一平台的完整 ID（如 telegram:123456）并入主身份" }, /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react36.default.createElement(
        "input",
        {
          className: "ab-input",
          value: linkOther,
          placeholder: "例如 telegram:123456",
          onChange: (e) => setLinkOther(e.target.value)
        }
      ), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "primary", disabled: crossBusy, onClick: linkAccounts }, "关联"))), /* @__PURE__ */ import_react36.default.createElement(Row, { label: "高熵绑定码", hint: "生成 10 分钟一次性随机绑定码，防止暴力猜解与非授权接管" }, /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, disabled: crossBusy, onClick: issueCode }, "生成绑定码"), bindCode?.code ? /* @__PURE__ */ import_react36.default.createElement(import_react36.default.Fragment, null, /* @__PURE__ */ import_react36.default.createElement("code", { className: "ab-small" }, bindCode.code), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        void clipboard(bindCode.code || "").then(() => toast("绑定码已复制", "ok"));
      } }, "复制")) : null)), /* @__PURE__ */ import_react36.default.createElement(Row, { label: "核销绑定码", hint: "输入另一平台的待绑定账号与一次性绑定码完成安全合流" }, /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react36.default.createElement(
        "input",
        {
          className: "ab-input sm",
          value: redeemOther,
          placeholder: "如 telegram:123456",
          onChange: (e) => setRedeemOther(e.target.value)
        }
      ), /* @__PURE__ */ import_react36.default.createElement(
        "input",
        {
          className: "ab-input sm",
          value: redeemCode,
          placeholder: "输入绑定码",
          onChange: (e) => setRedeemCode(e.target.value)
        }
      ), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, disabled: crossBusy, onClick: redeemCodeAction }, "核销并关联")))) : null, view === "map" ? /* @__PURE__ */ import_react36.default.createElement(Card, null, /* @__PURE__ */ import_react36.default.createElement(StarMap, { onPick: pick, q: q.trim() })) : !d ? /* @__PURE__ */ import_react36.default.createElement(Skeleton, { kind: "row", rows: 6, label: "正在读关系" }) : !shown.length ? /* @__PURE__ */ import_react36.default.createElement(Card, null, needle ? /* @__PURE__ */ import_react36.default.createElement(Empty, { icon: "🔍", title: "没有匹配的人", text: "换个名字或 QQ 号试试；也可以切到「星图」按亲近度找。", action: "清空搜索", onAction: () => setQ("") }) : /* @__PURE__ */ import_react36.default.createElement(Empty, { icon: "👥", title: "还没认识谁", text: "她收到消息后会自己记下这个人；也可以先把管理员 QQ 号填进「白名单与权限」。", action: "去白名单", onAction: () => go && go("access") })) : /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-people-grid" }, shown.map(personCard)), gone.length ? /* @__PURE__ */ import_react36.default.createElement(Card, { fold: "people-recovery", title: "恢复区", desc: "忘掉的人可以在 30 天内恢复。" }, /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-list" }, gone.map((g) => /* @__PURE__ */ import_react36.default.createElement("div", { key: g.id, className: "ab-li" }, /* @__PURE__ */ import_react36.default.createElement("div", { className: "meta" }, "保留到 " + mindDay(g.until).slice(0, 10)), /* @__PURE__ */ import_react36.default.createElement("div", { className: "body" }, /* @__PURE__ */ import_react36.default.createElement("b", null, g.name || "未命名"), /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-muted ab-small" }, [g.id.replace(/^qq:/, "QQ "), g.episodes + " 件事、" + g.perception + " 句原话", g.keepPerson && "已停止记录"].filter(Boolean).join(" · "))), /* @__PURE__ */ import_react36.default.createElement(Btn, { small: true, onClick: () => restorePerson(g) }, "放回来"))))) : null, d?.groups?.length ? /* @__PURE__ */ import_react36.default.createElement(Card, { fold: "people-groups", title: "她对群的了解" }, /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-people-groups" }, d.groups.map((g) => /* @__PURE__ */ import_react36.default.createElement("article", { key: g.id, className: "ab-people-group" }, /* @__PURE__ */ import_react36.default.createElement("b", null, g.name || "群"), /* @__PURE__ */ import_react36.default.createElement("div", { className: "ab-person-meta" }, g.id + (g.at ? " · " + timeAgo(g.at) : "")), /* @__PURE__ */ import_react36.default.createElement("p", null, [...g.style || [], ...(g.rules || []).map((x) => "规矩：" + x), g.note].filter(Boolean).join("；") || "还没摸清楚"))))) : null, confirm.node);
    }

    // client/src/pages/MindSettings.tsx
    var import_react37 = __toESM(require("react"), 1);
    function MindInput({ value, label, number, min, max, step, unit, onCommit, disabled, invalid }) {
      const [v, setV] = (0, import_react37.useState)(typeof value === "string" || typeof value === "number" ? value : "");
      (0, import_react37.useEffect)(() => {
        setV(typeof value === "string" || typeof value === "number" ? value : "");
      }, [value]);
      const commit = () => {
        if (String(v) === String(value ?? "")) return;
        if (number) {
          const n = v === "" ? null : Number(v);
          if (n !== null && !Number.isFinite(n)) return;
          onCommit(n);
        } else {
          onCommit(String(v));
        }
      };
      return /* @__PURE__ */ import_react37.default.createElement("span", { className: cx("ab-flex ab-gap-1", number && "ab-number-ctl") }, /* @__PURE__ */ import_react37.default.createElement(
        "input",
        {
          className: cx("ab-input", number ? "ab-input-xs" : "ab-input-md", invalid && "bad"),
          type: number ? "number" : "text",
          "aria-label": label,
          "aria-invalid": invalid ? "true" : "false",
          disabled,
          value: v,
          min,
          max,
          step,
          onChange: (e) => setV(e.target.value),
          onBlur: commit,
          onKeyDown: (e) => {
            if (isEnterSubmit(e)) e.target.blur();
          }
        }
      ), unit ? /* @__PURE__ */ import_react37.default.createElement("span", { className: "ab-muted" }, unit) : null);
    }
    function MindSettings({ toast, jump, go }) {
      const [d, setD] = (0, import_react37.useState)(null);
      const [advanced, setAdvanced] = (0, import_react37.useState)(false);
      const [group, setGroup] = (0, import_react37.useState)("");
      const [search, setSearch] = (0, import_react37.useState)("");
      const [exact, setExact] = (0, import_react37.useState)("");
      const [pending, setPending] = (0, import_react37.useState)("");
      const saving = (0, import_react37.useRef)(false);
      const [loadErr, setLoadErr] = (0, import_react37.useState)("");
      const [fieldErr, setFieldErr] = (0, import_react37.useState)({});
      const load = () => get("/mind/settings").then((r) => {
        if (r && r.ok !== false) {
          setD(r);
          setLoadErr("");
        } else setLoadErr(r?.message || "读不到心智参数");
      }).catch((e) => setLoadErr("连不上插件：" + errMsg(e)));
      (0, import_react37.useEffect)(() => {
        void load();
      }, []);
      (0, import_react37.useEffect)(() => {
        if (jump?.section === "mind-local-model") {
          setGroup("local");
          setSearch("");
          setExact("");
        } else if (jump?.setting) {
          setSearch(jump.setting.label);
          setExact(jump.setting.key);
          if (jump.setting.advanced) setAdvanced(true);
        }
      }, [jump]);
      if (loadErr) return /* @__PURE__ */ import_react37.default.createElement(ErrorBlock, { title: "读不到心智参数", message: loadErr, hint: "心智核心会在插件启动后几秒内就绪。", onRetry: load });
      if (!d) return /* @__PURE__ */ import_react37.default.createElement(Skeleton, { kind: "card", label: "正在读心智参数" });
      if (!d.ok) {
        return /* @__PURE__ */ import_react37.default.createElement(
          Empty,
          {
            icon: "🧠",
            title: "心智核心没起来",
            text: d.message || "心智参数读不到，去「模块管理」看看心智核心在不在跑。",
            action: "去模块管理",
            onAction: () => go?.("extensions")
          }
        );
      }
      if (!(d.groups || []).length) return /* @__PURE__ */ import_react37.default.createElement(Empty, { icon: "🎚️", title: "没有可调参数", text: "这个版本的心智核心没有暴露参数表。", secondary: "重新读取", onSecondary: load });
      const update = async (key, body, reset = false) => {
        if (saving.current) return;
        saving.current = true;
        setPending(key);
        try {
          const r = await post(reset ? "/mind/settings/reset" : "/mind/settings/save", body);
          if (!r.ok) {
            setFieldErr((old) => ({ ...old, [key]: String(r.message || "保存失败").slice(0, 160) }));
            toast(r.message || "保存失败", "err");
            return;
          }
          setFieldErr((old) => {
            if (!old[key]) return old;
            const next = { ...old };
            delete next[key];
            return next;
          });
          setD((old) => old ? { ...old, values: r.values ?? old.values, saved: r.saved ?? old.saved } : old);
          toast(reset ? "已恢复默认" : "已保存", "ok");
        } finally {
          saving.current = false;
          setPending("");
        }
      };
      const check = (p, x) => {
        if (typeof x !== "number" || !Number.isFinite(x)) return "";
        if (p.min !== void 0 && x < p.min) return `不能小于 ${p.min}${p.unit ? " " + p.unit : ""}`;
        if (p.max !== void 0 && x > p.max) return `不能大于 ${p.max}${p.unit ? " " + p.unit : ""}`;
        return "";
      };
      const show = (v) => v === null || v === void 0 || v === "" ? "不填" : typeof v === "boolean" ? v ? "开" : "关" : String(v);
      const values = d.values || {};
      const ctl = (p) => {
        const v = values[p.key];
        const save = (x) => {
          const bad = check(p, x);
          if (bad) {
            setFieldErr((old) => ({ ...old, [p.key]: bad }));
            toast(bad, "err");
            return;
          }
          setFieldErr((old) => {
            if (!old[p.key]) return old;
            const next = { ...old };
            delete next[p.key];
            return next;
          });
          return update(p.key, { patch: { [p.key]: x } });
        };
        if (typeof p.def === "boolean") return /* @__PURE__ */ import_react37.default.createElement(Switch, { on: !!v, label: p.label, disabled: Boolean(pending), onChange: save });
        if (p.options) return /* @__PURE__ */ import_react37.default.createElement(Select, { value: typeof v === "string" ? v : "", options: p.options, ariaLabel: p.label, disabled: Boolean(pending), onChange: save });
        const number = typeof p.def === "number" || p.min !== void 0;
        return /* @__PURE__ */ import_react37.default.createElement(MindInput, { value: v, label: p.label, disabled: Boolean(pending), number, min: p.min, max: p.max, step: p.step, unit: p.unit, invalid: Boolean(fieldErr[p.key]), onCommit: save });
      };
      const paramsAll = (d.params || []).filter((p) => !DEDUPED_MIND_SETTING_KEYS.has(p.key));
      const hasAdvanced = paramsAll.some((p) => p.advanced);
      const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const groups = (d.groups || []).filter((g) => paramsAll.some((p) => p.group === g.id && (advanced || !p.advanced)));
      const current2 = groups.find((g) => g.id === group) || groups[0];
      const panels = (words.length ? groups : [current2].filter((g) => Boolean(g))).flatMap((g) => {
        const params = paramsAll.filter((p) => p.group === g.id && (advanced || !p.advanced) && (exact ? p.key === exact : words.every((word) => [g.label, p.label, p.hint, p.key].join(" ").toLowerCase().includes(word))));
        return params.length ? [
          /* @__PURE__ */ import_react37.default.createElement(Card, { key: g.id, title: g.label }, params.map((p) => /* @__PURE__ */ import_react37.default.createElement(
            Row,
            {
              key: p.key,
              label: p.label,
              hint: p.hint,
              className: "ab-param-row",
              error: fieldErr[p.key],
              details: /* @__PURE__ */ import_react37.default.createElement("details", { className: "ab-param-details" }, /* @__PURE__ */ import_react37.default.createElement("summary", null, "默认值与依据"), /* @__PURE__ */ import_react37.default.createElement("p", null, "默认：" + show(p.def) + (p.unit && typeof p.def === "number" ? " " + p.unit : "")), /* @__PURE__ */ import_react37.default.createElement("p", null, "依据：" + p.source), p.ownerOnly ? /* @__PURE__ */ import_react37.default.createElement("p", null, "只有你能改。") : null)
            },
            ctl(p),
            Object.hasOwn(d.saved || {}, p.key) ? /* @__PURE__ */ import_react37.default.createElement(Btn, { small: true, kind: "ghost", disabled: Boolean(pending), onClick: () => update(p.key, { key: p.key }, true) }, "恢复默认") : null
          )))
        ] : [];
      });
      return /* @__PURE__ */ import_react37.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react37.default.createElement(Card, { className: "ab-settings-tools" }, /* @__PURE__ */ import_react37.default.createElement("div", { className: "ab-settings-toolbar" }, /* @__PURE__ */ import_react37.default.createElement("input", { className: "ab-input", type: "search", value: search, placeholder: "搜索设置，例如跨会话、情绪、预算", "aria-label": "搜索设置", onChange: (e) => {
        setSearch(e.target.value);
        setExact("");
      } }), hasAdvanced ? /* @__PURE__ */ import_react37.default.createElement("div", { className: "ab-switch-row" }, /* @__PURE__ */ import_react37.default.createElement("span", null, "显示高级"), /* @__PURE__ */ import_react37.default.createElement(Switch, { label: "显示高级", on: advanced, onChange: (v) => {
        setAdvanced(v);
        setExact("");
      } })) : null), /* @__PURE__ */ import_react37.default.createElement("nav", { className: "ab-settings-nav", "aria-label": "设置分类" }, groups.map((g) => /* @__PURE__ */ import_react37.default.createElement("button", { key: g.id, type: "button", "aria-current": !words.length && current2?.id === g.id ? "true" : void 0, onClick: () => {
        setSearch("");
        setExact("");
        setGroup(g.id);
      } }, g.label)))), /* @__PURE__ */ import_react37.default.createElement("div", { className: "ab-grid ab-settings-body" }, !words.length && current2?.id === "local" ? /* @__PURE__ */ import_react37.default.createElement("div", { className: "ab-note ab-flex ab-between ab-wrap" }, /* @__PURE__ */ import_react37.default.createElement("span", null, "本地小模型的一键下载安装、状态查看与测试已收口到「安全与本地运行 → 本地小模型」，这里仅保留路径与闲置参数。"), go ? /* @__PURE__ */ import_react37.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => go("runtime", { subTab: "localModel" }) }, "前往本地小模型 →") : null) : null, panels.length ? panels : /* @__PURE__ */ import_react37.default.createElement(Card, null, /* @__PURE__ */ import_react37.default.createElement(
        Empty,
        {
          icon: "🔍",
          title: "没有找到匹配的设置",
          text: search.trim() ? `没有哪个参数的名称、说明或键名里带「${search.trim()}」。` : "这个分类下暂时没有可调项。",
          action: search.trim() ? "清空搜索" : void 0,
          onAction: search.trim() ? () => {
            setSearch("");
            setExact("");
            setAdvanced(true);
          } : void 0
        }
      ))));
    }

    // client/src/pages/Model.tsx
    var import_react38 = __toESM(require("react"), 1);
    function ChatModels({ draft, setDraft, list }) {
      const cm = draft.chatModels || {
        privateDefault: { provider: "", model: "" },
        groupDefault: { provider: "", model: "" },
        privates: {},
        groups: {}
      };
      const [open, setOpen] = (0, import_react38.useState)(false);
      const [add, setAdd] = (0, import_react38.useState)({ kind: "private", id: "", sel: "" });
      const key = (m) => (m.provider || "") + "::" + (m.model || "");
      const val = (s) => s && s.provider && s.model ? s.provider + "::" + s.model : "";
      const toSel = (v) => {
        const [p = "", ...m] = v.split("::");
        return v ? { provider: p, model: m.join("::"), reasoningEffort: "" } : { provider: "", model: "", reasoningEffort: "" };
      };
      const base = [{ value: "", label: "跟随全局模型", desc: "上面「聊天用的模型」" }].concat((list || []).map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider })));
      const optsFor = (v) => v && !base.some((o) => o.value === v) ? base.concat([{ value: v, label: v.split("::").slice(1).join("::"), desc: "（DSH 里没找到）" }]) : base;
      const setCm = (patch) => setDraft(setPath(draft, "chatModels", { ...cm, ...patch }));
      const rows = [["private", cm.privates || {}], ["group", cm.groups || {}]].flatMap(([kind, m]) => Object.entries(m).map(([id, sel]) => ({ kind, id, sel })));
      const label = (sel) => {
        const v = val(sel);
        const hit = (list || []).find((m) => key(m) === v);
        return hit ? hit.name : sel.model || "";
      };
      const addRow = () => {
        if (!add.id || !add.sel) return;
        const field = add.kind === "private" ? "privates" : "groups";
        setCm({ [field]: { ...cm[field], [add.id]: toSel(add.sel) } });
        setAdd({ ...add, id: "" });
      };
      const remove = (kind, id) => {
        const field = kind === "private" ? "privates" : "groups";
        const n = { ...cm[field] };
        delete n[id];
        setCm({ [field]: n });
      };
      return /* @__PURE__ */ import_react38.default.createElement(Card, { fold: "qq-chat-models", title: "按会话选模型", desc: "顺序：这个私聊 > 这个群 > 所有私聊 / 所有群的默认 > 上面的全局模型。没选的一级就用下一级；选的模型在 DSH 里找不到时也自动退回。只有你能在这里改，聊天里的人换不了。换了之后从那个聊天的下一条消息起生效。" }, /* @__PURE__ */ import_react38.default.createElement(Row, { label: "私聊默认模型" }, /* @__PURE__ */ import_react38.default.createElement(Select, { value: val(cm.privateDefault), width: 280, options: optsFor(val(cm.privateDefault)), onChange: (v) => setCm({ privateDefault: toSel(v) }) })), /* @__PURE__ */ import_react38.default.createElement(Row, { label: "群聊默认模型" }, /* @__PURE__ */ import_react38.default.createElement(Select, { value: val(cm.groupDefault), width: 280, options: optsFor(val(cm.groupDefault)), onChange: (v) => setCm({ groupDefault: toSel(v) }) })), /* @__PURE__ */ import_react38.default.createElement("div", { className: "ab-mt-2" }, /* @__PURE__ */ import_react38.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setOpen(!open) }, (open ? "收起" : "展开") + "单个 QQ / 群的例外（" + rows.length + "）")), open ? /* @__PURE__ */ import_react38.default.createElement("div", { className: "ab-mt-2" }, rows.length === 0 ? /* @__PURE__ */ import_react38.default.createElement("div", { className: "ab-muted ab-mb-2" }, "还没有单独设置的 QQ 或群。") : rows.map((r) => /* @__PURE__ */ import_react38.default.createElement(Row, { key: r.kind + r.id, label: (r.kind === "private" ? "私聊 " : "群 ") + r.id }, /* @__PURE__ */ import_react38.default.createElement("span", { className: "ab-muted" }, label(r.sel)), /* @__PURE__ */ import_react38.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => remove(r.kind, r.id) }, "移除"))), /* @__PURE__ */ import_react38.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react38.default.createElement(Seg, { value: add.kind, onChange: (v) => setAdd({ ...add, kind: v }), options: [{ value: "private", label: "私聊" }, { value: "group", label: "群" }] }), /* @__PURE__ */ import_react38.default.createElement("input", { className: "ab-input", placeholder: add.kind === "private" ? "QQ 号" : "群号", value: add.id, onChange: (e) => setAdd({ ...add, id: e.target.value.replace(/\D/g, "") }) }), /* @__PURE__ */ import_react38.default.createElement(Select, { value: add.sel, width: 220, options: base.filter((o) => o.value), placeholder: "选模型", onChange: (v) => setAdd({ ...add, sel: v }) }), /* @__PURE__ */ import_react38.default.createElement(Btn, { small: true, disabled: !add.id || !add.sel, onClick: addRow }, "添加"))) : null);
    }
    function CostCard({ draft, setDraft, st }) {
      const f = useField(draft, setDraft);
      const [now, setNow] = (0, import_react38.useState)(Date.now());
      (0, import_react38.useEffect)(() => {
        const timer2 = setInterval(() => setNow(Date.now()), 3e4);
        return () => clearInterval(timer2);
      }, []);
      const off = !!getPath(draft, "cost.offPeak");
      const peak = Boolean(st?.offpeak?.peak);
      const next = Number(st?.offpeak?.next) || 0;
      return /* @__PURE__ */ import_react38.default.createElement(
        Card,
        {
          title: "DeepSeek 峰谷省钱模式",
          right: f.sw("cost.offPeak"),
          desc: "默认为关，现有行为不变。打开后只把「不着急的后台模型调用」尽量放到谷时，聊天回复不受影响。峰时 = 工作日北京时间 09:00–12:00、14:00–18:00；周末和法定节假日全天谷价，谷价约为峰价一半（以 DeepSeek 官网为准）。"
        },
        /* @__PURE__ */ import_react38.default.createElement(Row, { label: "现在的时段", hint: "按北京时间算；周末和下面填的节假日全天都算谷时" }, /* @__PURE__ */ import_react38.default.createElement("span", { className: cx("ab-small", peak ? "ab-warn-text" : "ab-ok-text") }, peak ? "峰时 · 省着用" : "谷时 · 可以跑"), next ? /* @__PURE__ */ import_react38.default.createElement("span", { className: "ab-small ab-muted ab-ml-2" }, "下次切换 " + fmtNextChange(next, now) + "（北京时间）") : null),
        off ? /* @__PURE__ */ import_react38.default.createElement(Row, { label: "峰时推迟什么", hint: "这些是额外的后台模型调用；聊天、工具、审批、定时任务本身不受影响，到点照常" }, /* @__PURE__ */ import_react38.default.createElement("span", { className: "ab-small ab-muted" }, "心情模型判断（退回关键词）。心智核心的睡觉整理本来就在夜里（谷时）；白天聊完记经历用的是最低思考深度，花得很少")) : null,
        off ? /* @__PURE__ */ import_react38.default.createElement(Row, { label: "法定节假日", hint: "一行一个 YYYY-MM-DD（北京时间）。中国法定节假日日期每年不同，这里不硬编码，按官网公布的放假日期自己填；填了当天全天按谷价" }, f.list("cost.offPeakHolidays", { placeholder: "2026-10-01\n2026-10-02" })) : null
      );
    }
    function CompactionCard({ draft, setDraft }) {
      const f = useField(draft, setDraft);
      const triggerRatio = Number(getPath(draft, "chat.compaction.triggerRatio") ?? 0.55);
      const keepRatio = Number(getPath(draft, "chat.compaction.keepRatio") ?? 0.05);
      return /* @__PURE__ */ import_react38.default.createElement(
        Card,
        {
          fold: "qq-compaction",
          title: "长会话压缩与换线阈值",
          desc: "聊天上下文用到一定比例时，自动归档旧会话、另开新线并只带回近期衔接对话；避免长对话越聊越慢或被底层截断。"
        },
        /* @__PURE__ */ import_react38.default.createElement(Row, { label: "触发换线比例", hint: "达到模型上下文窗口的该比例时自动换新线（默认 0.55，范围 0.10–0.90）" }, f.num("chat.compaction.triggerRatio", { min: 0.1, max: 0.9, step: 0.05 }), /* @__PURE__ */ import_react38.default.createElement("span", { className: "ab-small ab-muted ab-ml-2" }, `约 ${Math.round(triggerRatio * 100)}% 窗口`)),
        /* @__PURE__ */ import_react38.default.createElement(Row, { label: "保留衔接比例", hint: "换新线时保留最近上下文的相对比例（需小于触发比例，默认 0.05，范围 0.01–0.50）" }, f.num("chat.compaction.keepRatio", { min: 0.01, max: 0.5, step: 0.01 }), /* @__PURE__ */ import_react38.default.createElement("span", { className: "ab-small ab-muted ab-ml-2" }, `约 ${Math.round(keepRatio * 100)}% 预算`))
      );
    }
    function Model({ draft, setDraft, toast, st }) {
      const [list, setList] = (0, import_react38.useState)(null);
      const [ping, setPing] = (0, import_react38.useState)({});
      const [loadErr, setLoadErr] = (0, import_react38.useState)("");
      const load = () => get("/models").then((r) => {
        if (r && r.ok !== false) {
          setList(r.list || []);
          setLoadErr("");
        } else {
          setList([]);
          setLoadErr(r?.message || "读不到模型列表");
        }
      }).catch((e) => {
        setList([]);
        setLoadErr("连不上插件：" + errMsg(e));
      });
      (0, import_react38.useEffect)(() => {
        void load();
      }, []);
      const key = (m) => (m.provider || "") + "::" + (m.model || "");
      const cur = draft.model.provider && draft.model.model ? draft.model.provider + "::" + draft.model.model : "";
      const curModel = cur && list ? list.find((m) => key(m) === cur) : null;
      const noReasoning = Boolean(curModel && curModel.reasoning === null);
      const vmVal = draft.model.visionModel && draft.model.visionModel.provider && draft.model.visionModel.model ? key(draft.model.visionModel) : "";
      const vmModel = vmVal && list ? list.find((m) => key(m) === vmVal) : null;
      const vmNoReasoning = Boolean(vmModel && vmModel.reasoning === null);
      const vmOptions = [{ value: "", label: "跟随聊天模型", desc: "聊天模型自己看图（默认）" }].concat((list || []).filter((m) => m.vision !== false).map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider })));
      const vmHint = vmVal ? "已单独指定：图片先交给它看，再把文字描述交回聊天模型" : "留空 = 由聊天模型自己看图；聊天模型不支持看图时可在这里挑一个多模态模型";
      const autoVision = curModel ? curModel.vision : void 0;
      const visionHint = draft.model.vision === "on" ? "强制当「能看图」；模型其实看不了的话，带图的那一轮会报错" : draft.model.vision === "off" ? "强制当「看不懂」：收到图片只给一行文字提示，不会把图塞给模型" : autoVision === true ? "自动：DSH 说这个模型支持看图" : autoVision === false ? "自动：DSH 说这个模型看不了图，会自动降级成文字提示" : "自动：DSH 没声明，默认照发；真看不了就手动选「不支持」";
      const test = async (m) => {
        setPing({ ...ping, [key(m)]: "测速中…" });
        const r = await post("/model/ping", { provider: m.provider, model: m.model });
        setPing((p) => ({ ...p, [key(m)]: r.ok ? ((Number(r.ms) || 0) / 1e3).toFixed(1) + " 秒" : "失败：" + (r.message || "") }));
      };
      if (loadErr) return /* @__PURE__ */ import_react38.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react38.default.createElement(ErrorBlock, { title: "读不到模型列表", message: loadErr, hint: "模型由 DSH 提供；确认 DSH 里有可用模型后重试。", onRetry: load }));
      return /* @__PURE__ */ import_react38.default.createElement("div", { className: "ab-grid" }, list === null ? /* @__PURE__ */ import_react38.default.createElement(Skeleton, { kind: "card", label: "正在读模型列表" }) : null, list && list.length === 0 ? /* @__PURE__ */ import_react38.default.createElement(Empty, { icon: "🧩", title: "DSH 里还没有可用模型", text: "先在 DSH 里配好一个模型（设置 → 模型），这里就能选它；也可以先留「跟随 DSH 默认」。" }) : null, /* @__PURE__ */ import_react38.default.createElement(Card, { title: "聊天用的模型", desc: "新建的 QQ 会话按这里的设置来；已有会话也可以在 DSH 里点开单独切换。聊天对速度很敏感，可以先点「测速」挑个快的。" }, /* @__PURE__ */ import_react38.default.createElement(Row, { label: "思考强度", hint: noReasoning ? "这个模型不支持思考强度，会自动忽略" : "聊天建议「低」，回得快" }, /* @__PURE__ */ import_react38.default.createElement(Seg, { value: draft.model.reasoningEffort || "low", disabled: noReasoning, onChange: (v) => setDraft(setPath(draft, "model.reasoningEffort", v)), options: [{ value: "low", label: "低" }, { value: "high", label: "高" }, { value: "max", label: "最高" }] })), vmVal ? /* @__PURE__ */ import_react38.default.createElement(Row, { label: "识图思考强度", hint: vmNoReasoning ? "这个模型不支持思考强度，会自动忽略" : "只影响识图，和上面聊天的「思考强度」互不影响；模型不支持会自动省略" }, /* @__PURE__ */ import_react38.default.createElement(Seg, { value: draft.model.visionReasoningEffort || "low", disabled: vmNoReasoning, onChange: (v) => setDraft(setPath(draft, "model.visionReasoningEffort", v)), options: [{ value: "low", label: "低" }, { value: "high", label: "高" }, { value: "max", label: "最高" }] })) : null, /* @__PURE__ */ import_react38.default.createElement(Row, { label: "视觉能力", hint: visionHint }, /* @__PURE__ */ import_react38.default.createElement(Seg, { value: draft.model.vision || "auto", onChange: (v) => setDraft(setPath(draft, "model.vision", v)), options: [{ value: "auto", label: "自动" }, { value: "on", label: "支持" }, { value: "off", label: "不支持" }] })), /* @__PURE__ */ import_react38.default.createElement(Row, { label: "模型" }, /* @__PURE__ */ import_react38.default.createElement(
        Select,
        {
          value: cur,
          width: 280,
          options: [{ value: "", label: "跟随 DSH 默认", desc: "和你在 DSH 里平时用的一样" }].concat((list || []).map((m) => ({ value: key(m), label: m.name, desc: m.provider, group: m.provider }))),
          onChange: (v) => {
            const [p, ...m] = v.split("::");
            setDraft(setPath(setPath(draft, "model.provider", v ? p : ""), "model.model", v ? m.join("::") : ""));
          }
        }
      ), cur ? /* @__PURE__ */ import_react38.default.createElement(Btn, { small: true, onClick: () => test({ provider: draft.model.provider, model: draft.model.model }) }, "测速") : null, cur && ping[cur] ? /* @__PURE__ */ import_react38.default.createElement("span", { className: "ab-muted ab-small" }, ping[cur]) : null), /* @__PURE__ */ import_react38.default.createElement(Row, { label: "识图模型", hint: vmHint }, /* @__PURE__ */ import_react38.default.createElement(
        Select,
        {
          value: vmVal,
          width: 280,
          options: vmOptions,
          onChange: (v) => {
            const [p, ...m] = v.split("::");
            setDraft(setPath(setPath(draft, "model.visionModel.provider", v ? p : ""), "model.visionModel.model", v ? m.join("::") : ""));
          }
        }
      ))), /* @__PURE__ */ import_react38.default.createElement(ChatModels, { draft, setDraft, list }), /* @__PURE__ */ import_react38.default.createElement(CompactionCard, { draft, setDraft }), /* @__PURE__ */ import_react38.default.createElement(CostCard, { draft, setDraft, st }), /* @__PURE__ */ import_react38.default.createElement(Card, { fold: "qq-model-speed", title: "模型列表与测速", desc: "点「测速」会真的问一次模型（花一点点额度），看它回一句话要多久。" }, list === null ? /* @__PURE__ */ import_react38.default.createElement(Empty, { icon: "⏳", text: "加载中…" }) : list.length === 0 ? /* @__PURE__ */ import_react38.default.createElement(Empty, { text: "DSH 没有列出模型" }) : /* @__PURE__ */ import_react38.default.createElement("div", { className: "ab-scroll-table" }, /* @__PURE__ */ import_react38.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react38.default.createElement("tbody", null, list.map((m) => /* @__PURE__ */ import_react38.default.createElement("tr", { key: key(m) }, /* @__PURE__ */ import_react38.default.createElement("td", null, m.name), /* @__PURE__ */ import_react38.default.createElement("td", { className: "ab-muted" }, m.provider), /* @__PURE__ */ import_react38.default.createElement("td", null, ping[key(m)] || ""), /* @__PURE__ */ import_react38.default.createElement("td", { className: "ab-right ab-nowrap" }, /* @__PURE__ */ import_react38.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => test(m) }, "测速"), /* @__PURE__ */ import_react38.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        setDraft(setPath(setPath(draft, "model.provider", m.provider), "model.model", m.model));
        toast("选好了，记得保存");
      } }, "用这个")))))))));
    }

    // client/src/pages/Overview.tsx
    var import_react39 = __toESM(require("react"), 1);
    function UpdateNotes({ st }) {
      const [notes, setNotes] = (0, import_react39.useState)(null);
      (0, import_react39.useEffect)(() => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        let seen = null;
        try {
          seen = localStorage.getItem("kith.seenVersion");
        } catch {
        }
        if (seen && seen !== st.version) {
          get("/changelog", { signal: controller?.signal }).then((r) => {
            if (!r?.aborted && r?.notes) setNotes(r.notes);
          });
        } else if (!seen) {
          try {
            localStorage.setItem("kith.seenVersion", st.version);
          } catch {
          }
        }
        return () => controller?.abort();
      }, [st.version]);
      const dismiss = () => {
        try {
          localStorage.setItem("kith.seenVersion", st.version);
        } catch {
        }
        setNotes(null);
      };
      return notes ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-note" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react39.default.createElement("b", null, "已更新到 v" + st.version), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-spacer" }), /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, kind: "ghost", onClick: dismiss }, "知道了")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-pre-wrap ab-mt-2" }, notes)) : null;
    }
    function DebugChat({ toast: _toast }) {
      const [msgs, setMsgs] = (0, import_react39.useState)([]);
      const [text, setText] = (0, import_react39.useState)("");
      const [busy, setBusy] = (0, import_react39.useState)(false);
      const say = async () => {
        const t = text.trim();
        if (!t || busy) return;
        setMsgs((m) => [...m, { who: "me", text: t }]);
        setText("");
        setBusy(true);
        try {
          const r = await post("/debug/say", { text: t });
          setMsgs((m) => [...m, { who: "her", text: r.ok ? r.text || "（她这次没说话）" : "✗ " + (r.message || "出错了") }]);
        } catch (error) {
          setMsgs((m) => [...m, { who: "her", text: "✗ " + errMsg(error) }]);
        } finally {
          setBusy(false);
        }
      };
      return /* @__PURE__ */ import_react39.default.createElement("div", null, msgs.length ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-list ab-scroll-md ab-mb-2" }, msgs.map((m, i) => /* @__PURE__ */ import_react39.default.createElement("div", { key: i, className: "ab-li" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "meta" }, m.who === "me" ? "你" : "她"), /* @__PURE__ */ import_react39.default.createElement("div", { className: "body" }, m.text)))) : /* @__PURE__ */ import_react39.default.createElement(Empty, { icon: "💬", text: "说点什么试试，比如「在吗」「今天心情怎么样」" }), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-flex ab-mt-2" }, /* @__PURE__ */ import_react39.default.createElement(
        "input",
        {
          className: "ab-input ab-flex-1",
          value: text,
          placeholder: "对她说…（回车发送）",
          onChange: (e) => setText(e.target.value),
          onKeyDown: (e) => {
            if (isEnterSubmit(e)) void say();
          }
        }
      ), /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, kind: "primary", disabled: busy || !text.trim(), onClick: say }, busy ? "她在想…" : "发送")));
    }
    function Overview({ st, toast, go, connection, displayName = "大肥鱼", coreReady = true, updateInfo }) {
      const [dismissedVer, setDismissedVer] = (0, import_react39.useState)(() => {
        try {
          return localStorage.getItem("kith.dismissedUpdateVersion") || "";
        } catch {
          return "";
        }
      });
      const [usage, setUsage] = (0, import_react39.useState)(() => PANEL_CACHE.readSecondary("usage:7"));
      const [models, setModels] = (0, import_react39.useState)(() => PANEL_CACHE.readSecondary("models") || []);
      const [usageOpen, setUsageOpen] = (0, import_react39.useState)(false);
      const [usageRange, setUsageRange] = (0, import_react39.useState)("7");
      const [usageErr, setUsageErr] = (0, import_react39.useState)("");
      const loadUsage = (range, signal) => {
        const key = range || usageRange;
        return get("/usage?range=" + key, { signal }).then((r) => {
          if (r?.aborted) return;
          if (r && r.ok !== false) {
            PANEL_CACHE.writeSecondary("usage:" + key, r);
            setUsage(r);
            setUsageErr("");
          } else setUsageErr(r?.message || "读不到用量");
        }).catch((e) => setUsageErr("连不上插件：" + errMsg(e)));
      };
      (0, import_react39.useEffect)(() => {
        if (!coreReady) return;
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timer2 = setTimeout(() => {
          void loadUsage(usageRange, controller?.signal);
          void get("/models", { signal: controller?.signal }).then((r) => {
            if (r?.aborted) return;
            const list = r.list || [];
            PANEL_CACHE.writeSecondary("models", list);
            setModels(list);
          });
        }, 60);
        return () => {
          clearTimeout(timer2);
          controller?.abort();
        };
      }, [coreReady]);
      const cfg = st.config;
      const s = st.stats || {};
      const conn = st.onebot.state === "connected" && !st.onebot.problem;
      const anyConn = conn || (st.channels || []).some((c) => c && (c.state === "connected" || c.ready === true));
      const anyAdded = addedPlatformItems(cfg, st).length > 0;
      const gatewayProblem = st.onebot.problem || (st.channels || []).find((c) => c.problem)?.problem;
      const quick = (p, body) => async () => {
        notify(toast, await post(p, body));
      };
      const model = models.find((m) => m.provider === cfg.model.provider && m.model === cfg.model.model);
      const vision = cfg.model.vision === "off" ? "仅文字提示" : cfg.model.vision === "on" ? "按视觉模式发送" : model?.vision === true ? "默认模型支持看图" : model?.vision === false ? "默认模型仅接收提示" : "随会话模型";
      const voice = modOn(st, "voice");
      const image = cfg.imageGen;
      const imageModel = image.provider === "local" ? "本地部署 · Qwen Image 2.1" : image.provider === "codex" ? image.codex?.model : image.provider === "custom" ? "自定义接口" : image.model;
      const imageLabel = !modOn(st, "imagegen") ? "模块已停用" : cfg.local?.image && image.provider !== "local" ? "优先使用本地接口" : !image.enabled ? "未启用" : imageModel ? (image.provider === "codex" ? "Codex · " : "") + imageModel : "尚未选择模型";
      const chatModel = cfg.model.model || "跟随 DSH 默认";
      const sessionCount = Object.keys(st.sessions || {}).filter((k) => !k.startsWith("system:")).length;
      const capabilities = [
        ["图片", vision, "model", "image", void 0],
        ["语音", voice && cfg.voice.asr ? "转写成文字" : "未开启转写", voice ? "audio" : "extensions", "mic", voice ? { subTab: "asr" } : void 0],
        ["合并转发", "展开文字和图片", null, "forward", void 0],
        ["视频", "显示消息提示", null, "video", void 0]
      ];
      const usageToday = usage && usage.ranges ? usage.ranges.today : null;
      const dimTable = (list, nameOf) => list && list.length ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-scroll-table" }, /* @__PURE__ */ import_react39.default.createElement("table", { className: "ab-table num" }, /* @__PURE__ */ import_react39.default.createElement("thead", null, /* @__PURE__ */ import_react39.default.createElement("tr", null, ["名称", "调用", "合计 tokens", "缓存命中率", "花费"].map((t) => /* @__PURE__ */ import_react39.default.createElement("th", { key: t }, t)))), /* @__PURE__ */ import_react39.default.createElement("tbody", null, list.map((x) => /* @__PURE__ */ import_react39.default.createElement("tr", { key: x.key }, /* @__PURE__ */ import_react39.default.createElement("td", null, nameOf(x.key)), /* @__PURE__ */ import_react39.default.createElement("td", null, x.runs), /* @__PURE__ */ import_react39.default.createElement("td", null, fmtTokens(x.totalTokens)), /* @__PURE__ */ import_react39.default.createElement("td", null, x.promptTokens ? Math.round(x.cacheHitRate * 100) + "%" : "–"), /* @__PURE__ */ import_react39.default.createElement("td", { className: "money" }, fmtCost(x.cost, usage?.currency))))))) : /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-muted ab-small" }, "这段时间没有记录。");
      const openUsage = () => {
        const next = !usageOpen;
        setUsageOpen(next);
        if (next) void loadUsage();
      };
      const cur = usage && usage.current;
      const RANGE_LABEL = { today: "今日", yesterday: "昨日", 7: "近 7 天", 30: "近 30 天" };
      const pickRange = (param) => (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        if (usageRange === param) return;
        setUsageRange(param);
        void loadUsage(param);
      };
      const usageTile = ([label, key, param]) => {
        const r = usage?.ranges?.[key];
        if (!r) return null;
        const active = usageRange === param;
        return /* @__PURE__ */ import_react39.default.createElement(
          "button",
          {
            key,
            type: "button",
            "aria-pressed": active,
            className: cx("ab-utile", "pick", active && "hi"),
            title: active ? "下面三张表就是在看" + label : "点一下，下面三张表换成" + label,
            onClick: pickRange(param)
          },
          /* @__PURE__ */ import_react39.default.createElement("div", { className: "k" }, label, active ? /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-utile-cur" }, " · 明细中") : null),
          /* @__PURE__ */ import_react39.default.createElement("div", { className: "v" }, fmtTokens(r.totalTokens)),
          /* @__PURE__ */ import_react39.default.createElement("div", { className: "s" }, fmtCost(r.cost, usage.currency) + " · " + r.runs + " 次" + (r.promptTokens ? " · 命中 " + Math.round(r.cacheHitRate * 100) + "%" : ""))
        );
      };
      const usagePanel = !usageOpen ? null : usage && usage.ranges ? /* @__PURE__ */ import_react39.default.createElement(
        Card,
        {
          title: "token 用量与花费",
          right: /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setUsageOpen(false) }, "收起"),
          desc: "按模块、会话和模型查看用量。费用按价目表估算，未定价的调用单独显示。"
        },
        /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-utiles" }, usageTile(["今日", "today", "today"]), usageTile(["昨日", "yesterday", "yesterday"]), usageTile(["近 7 天", "last7", "7"]), usageTile(["近 30 天", "last30", "30"])),
        cur ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-upills" }, /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-upill" }, "新输入 ", /* @__PURE__ */ import_react39.default.createElement("b", null, fmtCost(cur.freshCost, usage.currency))), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-upill" }, "缓存命中 ", /* @__PURE__ */ import_react39.default.createElement("b", null, fmtCost(cur.cachedCost, usage.currency))), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-upill" }, "输出 ", /* @__PURE__ */ import_react39.default.createElement("b", null, fmtCost(cur.outputCost, usage.currency))), /* @__PURE__ */ import_react39.default.createElement("span", { className: cx("ab-upill", usage.peak && "warn") }, "峰时占比 ", /* @__PURE__ */ import_react39.default.createElement("b", null, Math.round((cur.peakRatio || 0) * 100) + "%"), usage.peak ? "（现在高峰价）" : "（现在空闲价）"), cur.unpricedCalls ? /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-upill warn" }, "未定价 ", /* @__PURE__ */ import_react39.default.createElement("b", null, cur.unpricedCalls + " 次"), " 不算花费") : null, cur.assumedCalls ? /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-upill" }, "含 ", /* @__PURE__ */ import_react39.default.createElement("b", null, cur.assumedCalls + " 次"), " 旧数据按 DeepSeek flash 价估") : null) : null,
        cur ? /* @__PURE__ */ import_react39.default.createElement("div", null, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-section-title" }, "按模块（" + RANGE_LABEL[usageRange] + "）"), dimTable(cur.byModule, (k) => k), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-section-title" }, "按聊天（" + RANGE_LABEL[usageRange] + " · 哪个群 / 哪个私聊花得多）"), dimTable(cur.byChat, chatLabel), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-section-title" }, "按模型（" + RANGE_LABEL[usageRange] + "）"), dimTable(cur.byModel, (k) => k || "（跟随默认）")) : null,
        cur && cur.unpricedCalls ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-note warn ab-mt-3" }, "有 " + cur.unpricedCalls + " 次调用没算进花费（" + fmtTokens(cur.unpricedTokens) + " tokens）：" + (cur.unpricedModels || []).map((m) => m.model).join("、") + "。这些模型价格表里没有，在 config.usage.pricing 里加一条就会算进去。") : null,
        /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-muted ab-small ab-mt-3" }, "数据保留 " + (usage.days || 90) + " 天；聊天回合的 token 由 DSH 会话上报，后台任务由插件自己记。")
      ) : /* @__PURE__ */ import_react39.default.createElement(Card, { title: "token 用量与花费", right: /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => setUsageOpen(false) }, "收起") }, usageErr ? /* @__PURE__ */ import_react39.default.createElement(ErrorBlock, { title: "读不到用量", message: usageErr, hint: "统计来自 DSH 会话上报，稍后会自动更新。", onRetry: () => loadUsage() }) : /* @__PURE__ */ import_react39.default.createElement(Skeleton, { kind: "card", label: "正在取用量" }));
      const noChannel = !anyConn;
      const emptyHint = noChannel ? /* @__PURE__ */ import_react39.default.createElement(
        Empty,
        {
          icon: "🔌",
          title: "还没有接上任何一个平台",
          text: "先把 QQ、飞书、Telegram 或微信等任意平台接上，她才能收到消息；接好以后这一页会显示连接状态、用量和最近日志。",
          action: "去接入平台",
          onAction: () => go("platforms"),
          secondary: "看接入说明",
          onSecondary: () => go("about")
        }
      ) : null;
      return /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-overview" }, /* @__PURE__ */ import_react39.default.createElement(UpdateNotes, { st }), st.pendingRestart ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-banner", style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--ab-sea)", background: "var(--ab-card-2)", marginBottom: 12 } }, /* @__PURE__ */ import_react39.default.createElement("span", { style: { fontSize: 13 } }, "已通过 ", /* @__PURE__ */ import_react39.default.createElement("b", null, st.pendingRestart.usedSource), " 更新至 ", /* @__PURE__ */ import_react39.default.createElement("b", null, "v" + st.pendingRestart.toVersion), "，请彻底退出（⌘ + Q）并重新打开 DeepSeek Harness 以生效。"), /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, kind: "primary", onClick: () => go("about") }, "查看详情")) : updateInfo?.hasUpdate && updateInfo.latestVersion && dismissedVer !== updateInfo.latestVersion ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-banner", style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--ab-line-2)", background: "var(--ab-card-2)", marginBottom: 12 } }, /* @__PURE__ */ import_react39.default.createElement("span", { style: { fontSize: 13 } }, "发现新版本 ", /* @__PURE__ */ import_react39.default.createElement("b", null, "v" + updateInfo.latestVersion), "（当前 ", "v" + (updateInfo.currentVersion || st.version), "）"), /* @__PURE__ */ import_react39.default.createElement("span", { style: { display: "flex", gap: 8 } }, /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, kind: "primary", onClick: () => go("about") }, "查看更新"), /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => {
        setDismissedVer(updateInfo.latestVersion || "");
        try {
          localStorage.setItem("kith.dismissedUpdateVersion", updateInfo.latestVersion || "");
        } catch {
        }
      } }, "忽略"))) : null, /* @__PURE__ */ import_react39.default.createElement("section", { className: "ab-hero-bar", "aria-label": "运行概览" }, /* @__PURE__ */ import_react39.default.createElement("button", { type: "button", className: "ab-hero-portrait", "aria-label": "查看人格卡和头像", onClick: () => go("selfmind") }, /* @__PURE__ */ import_react39.default.createElement("img", { src: avatarSrc(st), alt: "" })), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-hero-info" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-hero-status" }, /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-hero-pill" }, /* @__PURE__ */ import_react39.default.createElement("i", { className: cx("ab-dot", connection.cls), "aria-hidden": true }), connection.text), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-badge accent" }, cfg.enabled ? runMode(cfg) : "已停用")), /* @__PURE__ */ import_react39.default.createElement("h1", null, displayName), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-hero-chips" }, /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-hero-chip" }, /* @__PURE__ */ import_react39.default.createElement("span", null, "聊天模型"), /* @__PURE__ */ import_react39.default.createElement("strong", null, chatModel)))), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-hero-actions" }, /* @__PURE__ */ import_react39.default.createElement("button", { type: "button", className: "ab-hero-cta", onClick: () => go(anyConn ? "mind" : "platforms", anyConn ? { subTab: "now" } : void 0) }, anyConn ? "查看她现在" : "检查平台连接", navIcon("next")), /* @__PURE__ */ import_react39.default.createElement("button", { type: "button", className: "ab-hero-cta-sub", onClick: () => go("selfmind") }, "人格与设定"))), emptyHint, cfg.enabled && anyAdded && !anyConn ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-note err" }, gatewayProblem || "平台网关未就绪，请检查连接设置。") : null, st.outbox?.count ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-note warn" }, `${st.outbox.count} 条消息待补发，平台连接恢复后会继续发送。`) : null, cfg.enabled && cfg.debug ? /* @__PURE__ */ import_react39.default.createElement(
        Card,
        {
          title: "调试对话",
          desc: "对话仅在面板和 DSH 中可见，不会发到外部聊天平台或写入长期记忆。",
          right: /* @__PURE__ */ import_react39.default.createElement(Btn, { small: true, onClick: quick("/debug/session") }, "打开 DSH 调试会话")
        },
        /* @__PURE__ */ import_react39.default.createElement(DebugChat, { toast })
      ) : null, cfg.enabled && !cfg.debug && cfg.dryRun ? /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-note" }, "试运行会照常记录记忆，回复只写日志。") : null, /* @__PURE__ */ import_react39.default.createElement("section", { className: "ab-kpi-grid", "aria-label": "今日活动" }, /* @__PURE__ */ import_react39.default.createElement("h2", { className: "ab-sr" }, "今日活动"), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-card" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-head" }, /* @__PURE__ */ import_react39.default.createElement("span", null, "收到消息"), navIcon("chat")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-val" }, s.received ?? "—"), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-sub" }, "今日入站事件")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-card" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-head" }, /* @__PURE__ */ import_react39.default.createElement("span", null, "发出消息"), navIcon("next")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-val" }, s.sent ?? "—"), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-sub" }, "今日发送回复")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-card" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-head" }, /* @__PURE__ */ import_react39.default.createElement("span", null, "语音 · 表情"), navIcon("sparkles")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-val" }, (s.voice ?? "—") + " / " + (s.stickers ?? "—")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-sub" }, "语音 " + (s.voice ?? 0) + " · 表情 " + (s.stickers ?? 0))), /* @__PURE__ */ import_react39.default.createElement(
        "button",
        {
          type: "button",
          className: cx("ab-kpi-card", "ab-kpi-btn", usageOpen && "on"),
          "aria-expanded": usageOpen,
          onClick: openUsage
        },
        /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-head" }, /* @__PURE__ */ import_react39.default.createElement("span", null, "今日 token"), navIcon("chevron")),
        /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-val" }, usageToday ? fmtTokens(usageToday.totalTokens ?? usageToday.total ?? 0) : "—"),
        /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-kpi-sub" }, usageOpen ? "收起用量明细" : "点击查看明细与花费")
      )), usagePanel, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-bento-grid" }, /* @__PURE__ */ import_react39.default.createElement("section", { className: "ab-bento-card" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-bento-head" }, /* @__PURE__ */ import_react39.default.createElement("h2", null, "消息接收能力"), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-badge" }, sessionCount + " 个会话")), /* @__PURE__ */ import_react39.default.createElement("ul", { className: "ab-bento-list" }, capabilities.map(([label, state2, target, icon, jumpTarget]) => /* @__PURE__ */ import_react39.default.createElement("li", { key: label }, target ? /* @__PURE__ */ import_react39.default.createElement("button", { type: "button", className: "ab-bento-item", onClick: () => go(target, jumpTarget) }, /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-tile-ic" }, navIcon(icon)), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-bento-copy" }, /* @__PURE__ */ import_react39.default.createElement("b", null, label), /* @__PURE__ */ import_react39.default.createElement("small", null, state2)), navIcon("next")) : /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-bento-item" }, /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-tile-ic" }, navIcon(icon)), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-bento-copy" }, /* @__PURE__ */ import_react39.default.createElement("b", null, label), /* @__PURE__ */ import_react39.default.createElement("small", null, state2))))))), /* @__PURE__ */ import_react39.default.createElement("section", { className: "ab-bento-card" }, /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-bento-head" }, /* @__PURE__ */ import_react39.default.createElement("h2", null, "常用入口"), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-muted ab-small" }, "高频配置直达")), /* @__PURE__ */ import_react39.default.createElement("div", { className: "ab-quick-grid" }, [
        ["记忆", "跨会话使用与私聊隐私", "memory", "memory", false, void 0],
        ["生图配置", imageLabel, modOn(st, "imagegen") ? "visual" : "extensions", "sparkles", false, modOn(st, "imagegen") ? { subTab: "imagegen" } : void 0],
        ["回复规则", "群聊插话、连发合并", "group", "chat", false, void 0],
        ["权限与白名单", "谁可以和她聊天", "access", "lock", false, void 0],
        ["聊天模型", "默认模型与每个会话的模型", "model", "settings", true, void 0]
      ].map(([label, description, id, icon, span, jumpTarget]) => /* @__PURE__ */ import_react39.default.createElement("button", { key: label, type: "button", className: cx("ab-quick-tile", span && "ab-quick-span"), onClick: () => go(id, jumpTarget) }, /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-tile-ic" }, navIcon(icon)), /* @__PURE__ */ import_react39.default.createElement("span", { className: "ab-bento-copy" }, /* @__PURE__ */ import_react39.default.createElement("b", null, label), /* @__PURE__ */ import_react39.default.createElement("small", null, description)), navIcon("next")))))), /* @__PURE__ */ import_react39.default.createElement(RecentLogs, { go }));
    }

    // client/src/pages/Platforms.tsx
    var import_react41 = __toESM(require("react"), 1);

    // client/src/components/PlatformForms.tsx
    var import_react40 = __toESM(require("react"), 1);
    function renderStateBadge(state2) {
      const tone = state2 === "connected" ? "ok" : state2 === "error" ? "err" : state2 === "paused" || state2 === "connecting" ? "warn" : "dim";
      const cls = "ab-badge " + tone;
      return /* @__PURE__ */ import_react40.default.createElement("span", { className: cls }, STATE_LABELS[state2] || state2 || "未启用");
    }
    function WebhookCopyRow({ platformId, hint, toast }) {
      const url = webhookEndpointUrl(platformId);
      const copyUrl = async () => {
        try {
          const writeClip = primitives().writeClipboard;
          if (typeof writeClip === "function") await writeClip(url);
          else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
          else throw new Error("当前环境不支持剪贴板写入");
          toast?.("回调地址已复制", "ok");
        } catch (error) {
          toast?.("复制失败：" + errMsg(error), "err");
        }
      };
      return /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Webhook 回调地址", hint }, /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-copy-url" }, /* @__PURE__ */ import_react40.default.createElement("code", null, url), /* @__PURE__ */ import_react40.default.createElement(Btn, { small: true, onClick: copyUrl }, "复制")));
    }
    function PlatformAccessRows({
      basePath,
      f,
      ownerLabel = "管理员账号 ID",
      ownerHint,
      privateHint = "允许私聊对话的账号 ID，每行一个（留空则仅管理员或按策略处理）",
      groupHint = "允许互动的群组 / 会话 ID，每行一个"
    }) {
      return /* @__PURE__ */ import_react40.default.createElement(import_react40.Fragment, null, /* @__PURE__ */ import_react40.default.createElement(Row, { label: ownerLabel, hint: ownerHint }, f.text(`${basePath}.ownerId`, { placeholder: "管理员在该平台的账号 ID" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "私聊白名单", hint: privateHint }, f.list(`${basePath}.allow.private`, { placeholder: "每行一个账号 ID" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "群白名单", hint: groupHint }, f.list(`${basePath}.allow.groups`, { placeholder: "每行一个群 ID" })));
    }
    function PlatformPickerDialog({
      open,
      available,
      onClose,
      onPick
    }) {
      const dialogRef = (0, import_react40.useRef)(null);
      const searchRef = (0, import_react40.useRef)(null);
      const restoreFocusRef = (0, import_react40.useRef)(null);
      const pressedOutsideRef = (0, import_react40.useRef)(false);
      const titleId = (0, import_react40.useId)();
      const [query, setQuery] = (0, import_react40.useState)("");
      (0, import_react40.useEffect)(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open) {
          restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          setQuery("");
          if (typeof dialog.showModal === "function" && !dialog.open) {
            try {
              dialog.showModal();
            } catch {
            }
          } else if (!dialog.open) {
            dialog.setAttribute("open", "");
          }
          requestAnimationFrame(() => searchRef.current?.focus());
          return () => {
            if (typeof dialog.close === "function" && dialog.open) {
              try {
                dialog.close();
              } catch {
              }
            } else {
              dialog.removeAttribute("open");
            }
            restoreFocusRef.current?.focus?.();
            restoreFocusRef.current = null;
          };
        }
        if (typeof dialog.close === "function" && dialog.open) {
          try {
            dialog.close();
          } catch {
          }
        } else {
          dialog.removeAttribute("open");
        }
        return void 0;
      }, [open]);
      if (!open) return null;
      const kw = query.trim().toLowerCase();
      const filtered = kw ? available.filter((p) => [p.label, p.id, p.badge, p.description, p.search].join(" ").toLowerCase().includes(kw)) : available;
      return /* @__PURE__ */ import_react40.default.createElement(
        "dialog",
        {
          ref: dialogRef,
          className: "ab-plat-dialog",
          "aria-labelledby": titleId,
          onCancel: (e) => {
            e.preventDefault();
            onClose();
          },
          onKeyDown: (e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          },
          onPointerDown: (e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            pressedOutsideRef.current = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
          },
          onPointerUp: (e) => {
            if (!pressedOutsideRef.current) return;
            pressedOutsideRef.current = false;
            const rect = e.currentTarget.getBoundingClientRect();
            if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
              onClose();
            }
          }
        },
        /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-plat-dialog-head" }, /* @__PURE__ */ import_react40.default.createElement("div", null, /* @__PURE__ */ import_react40.default.createElement("h2", { id: titleId, className: "ab-confirm-title" }, "添加消息平台"), /* @__PURE__ */ import_react40.default.createElement("p", { className: "ab-small ab-muted" }, "选择要接入的平台，保存配置后会自动出现在左侧栏「平台」导航与概览中。")), /* @__PURE__ */ import_react40.default.createElement(Btn, { small: true, kind: "ghost", onClick: onClose }, "关闭")),
        /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-plat-dialog-search" }, /* @__PURE__ */ import_react40.default.createElement(
          "input",
          {
            ref: searchRef,
            className: "ab-input ab-flex-1",
            type: "search",
            "aria-label": "筛选可添加的平台",
            placeholder: `搜索可添加平台（剩余 ${available.length} / ${PLATFORM_CATALOG.length} 个）…`,
            value: query,
            onChange: (e) => setQuery(e.target.value)
          }
        )),
        available.length === 0 ? /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-note" }, "8 个内置平台已全部接入，可以直接在左侧栏或平台总览进入配置。") : filtered.length === 0 ? /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-finder-empty" }, "没有匹配「", query, "」的未接入平台") : /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-plat-picker-grid" }, filtered.map((item) => /* @__PURE__ */ import_react40.default.createElement(
          "button",
          {
            key: item.id,
            type: "button",
            className: "ab-plat-pick",
            onClick: () => onPick(item.id)
          },
          /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-plat-pick-head" }, /* @__PURE__ */ import_react40.default.createElement("b", null, item.label), /* @__PURE__ */ import_react40.default.createElement("span", { className: "ab-upill" }, AUTH_LABELS[item.authType || ""] || item.badge)),
          /* @__PURE__ */ import_react40.default.createElement("p", { className: "ab-small ab-muted ab-plat-pick-desc" }, item.description),
          /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-platform-caps" }, item.capPreview.map((cap) => /* @__PURE__ */ import_react40.default.createElement("span", { key: cap, className: "ab-platform-chip" }, cap)))
        )))
      );
    }
    function PlatformCredentialCard({
      platformId,
      meta,
      channel,
      draft,
      f,
      go,
      toast,
      reload
    }) {
      const state2 = channel?.state || "";
      const platDraft = draft.platforms?.[platformId] || {};
      if (platformId === "telegram") {
        return /* @__PURE__ */ import_react40.default.createElement(Card, { section: "telegram", title: "Telegram 连接配置", desc: meta.description, right: renderStateBadge(state2) }, /* @__PURE__ */ import_react40.default.createElement(Row, { label: "启用 Telegram" }, f.sw("platforms.telegram.enabled", { label: "启用 Telegram" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Bot API 地址", hint: "默认 https://api.telegram.org；直连受限时可填反代" }, f.text("platforms.telegram.apiBase", { placeholder: "https://api.telegram.org" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Bot Token", hint: "来自 @BotFather，仅保存在本机配置" }, f.secret("platforms.telegram.token", { savedText: "已保存", fallback: "123456:ABC..." })), /* @__PURE__ */ import_react40.default.createElement(PlatformAccessRows, { basePath: "platforms.telegram", f, ownerLabel: "管理员 Telegram ID", ownerHint: "你的 Telegram 数字 ID，可用 @userinfobot 查询" }));
      }
      if (platformId === "feishu") {
        const mode2 = String(platDraft.mode || "ws");
        return /* @__PURE__ */ import_react40.default.createElement(Card, { section: "feishu", title: "飞书 / Lark 连接配置", desc: meta.description, right: renderStateBadge(state2) }, /* @__PURE__ */ import_react40.default.createElement(Row, { label: "启用飞书 / Lark" }, f.sw("platforms.feishu.enabled", { label: "启用飞书" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "接入模式", hint: "长连接无需公网 IP 与域名；Webhook 需开启独立路由防重放与加密" }, f.select("platforms.feishu.mode", [
          { value: "ws", label: "WebSocket 长连接（推荐）" },
          { value: "webhook", label: "加密 Webhook 事件回调" }
        ], { defaultValue: "ws" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "服务区域", hint: "国内团队选飞书，海外版选 Lark" }, f.select("platforms.feishu.domain", [
          { value: "feishu", label: "飞书（open.feishu.cn）" },
          { value: "lark", label: "Lark（open.larksuite.com）" }
        ], { defaultValue: "feishu" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "App ID", hint: "飞书开放平台应用凭证 Cli_xxxx" }, f.text("platforms.feishu.appId", { placeholder: "cli_..." })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "App Secret", hint: "仅保存在本机配置" }, f.secret("platforms.feishu.appSecret", { savedText: "已保存" })), mode2 === "webhook" ? /* @__PURE__ */ import_react40.default.createElement(import_react40.Fragment, null, /* @__PURE__ */ import_react40.default.createElement(WebhookCopyRow, { platformId: "feishu", hint: "填入飞书开发者后台事件订阅请求地址（Fail-Closed 隔离路由）", toast }), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Encrypt Key", hint: "事件推送 AES-256-CBC 解密密钥" }, f.secret("platforms.feishu.encryptKey", { savedText: "已保存" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Verification Token", hint: "事件校验 Verification Token" }, f.secret("platforms.feishu.verificationToken", { savedText: "已保存" }))) : null, /* @__PURE__ */ import_react40.default.createElement(PlatformAccessRows, { basePath: "platforms.feishu", f, ownerLabel: "管理员 OpenID / UserID", ownerHint: "飞书开放平台的用户 open_id（ou_...）" }));
      }
      if (platformId === "qqbot") {
        const mode2 = String(platDraft.mode || "ws");
        return /* @__PURE__ */ import_react40.default.createElement(Card, { section: "qqbot", title: "QQ 官方 Bot 连接配置", desc: meta.description, right: renderStateBadge(state2) }, /* @__PURE__ */ import_react40.default.createElement(Row, { label: "启用 QQ 官方 Bot" }, f.sw("platforms.qqbot.enabled", { label: "启用 QQ 官方 Bot" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "接入模式", hint: "WebSocket Gateway 会自动维护鉴权与心跳；Webhook 强制 Ed25519 签名验证" }, f.select("platforms.qqbot.mode", [
          { value: "ws", label: "WebSocket Gateway（推荐）" },
          { value: "webhook", label: "Ed25519 Webhook 回调" }
        ], { defaultValue: "ws" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "沙箱环境", hint: "开发联调期开启沙箱接口（sandbox.api.sgroup.qq.com）" }, f.sw("platforms.qqbot.sandbox", { label: "使用沙箱环境" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "AppID", hint: "QQ 开放平台机器人 AppID" }, f.text("platforms.qqbot.appId", { placeholder: "102..." })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "ClientSecret", hint: "用于获取 AppAccessToken 及计算 Ed25519 回调验签种子" }, f.secret("platforms.qqbot.clientSecret", { savedText: "已保存" })), mode2 === "webhook" ? /* @__PURE__ */ import_react40.default.createElement(WebhookCopyRow, { platformId: "qqbot", hint: "填入 QQ 开放平台 Webhook 回调地址，自动响应 op=13 地址校验", toast }) : null, /* @__PURE__ */ import_react40.default.createElement(PlatformAccessRows, { basePath: "platforms.qqbot", f, ownerLabel: "管理员 OpenID", ownerHint: "C2C / 群内交互产生的 openid" }));
      }
      if (platformId === "dingtalk") {
        const mode2 = String(platDraft.mode || "stream");
        return /* @__PURE__ */ import_react40.default.createElement(Card, { section: "dingtalk", title: "钉钉连接配置", desc: meta.description, right: renderStateBadge(state2) }, /* @__PURE__ */ import_react40.default.createElement(Row, { label: "启用钉钉" }, f.sw("platforms.dingtalk.enabled", { label: "启用钉钉" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "接入模式", hint: "Stream Mode 无需公网域名；Webhook 使用 HMAC-SHA256 防重放验签" }, f.select("platforms.dingtalk.mode", [
          { value: "stream", label: "Stream Mode 长连接（推荐）" },
          { value: "webhook", label: "加签 Webhook 回调" }
        ], { defaultValue: "stream" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Client ID / AppKey" }, f.text("platforms.dingtalk.clientId", { placeholder: "ding..." })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Client Secret / AppSecret" }, f.secret("platforms.dingtalk.clientSecret", { savedText: "已保存" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "RobotCode", hint: "可选，若未填默认复用 Client ID（用于 OpenAPI 主动兜底发信）" }, f.text("platforms.dingtalk.robotCode", { placeholder: "默认同 Client ID" })), mode2 === "webhook" ? /* @__PURE__ */ import_react40.default.createElement(WebhookCopyRow, { platformId: "dingtalk", hint: "填入钉钉机器人消息接收地址，自动校对 timestamp ±5 分钟与 sign", toast }) : null, /* @__PURE__ */ import_react40.default.createElement(PlatformAccessRows, { basePath: "platforms.dingtalk", f, ownerLabel: "管理员 StaffID / UnionID" }));
      }
      if (platformId === "wecom") {
        const mode2 = String(platDraft.mode || "webhook");
        return /* @__PURE__ */ import_react40.default.createElement(Card, { section: "wecom", title: "企业微信连接配置", desc: meta.description, right: renderStateBadge(state2) }, /* @__PURE__ */ import_react40.default.createElement(Row, { label: "启用企业微信" }, f.sw("platforms.wecom.enabled", { label: "启用企业微信" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "接入模式", hint: "官方默认加密 XML Webhook；自建中继可选 WebSocket" }, f.select("platforms.wecom.mode", [
          { value: "webhook", label: "AES-256-CBC 加密 Webhook（推荐）" },
          { value: "ws", label: "WebSocket 中继桥接" }
        ], { defaultValue: "webhook" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "企业 ID（CorpID）" }, f.text("platforms.wecom.corpId", { placeholder: "ww..." })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "应用 AgentID" }, f.text("platforms.wecom.agentId", { placeholder: "1000002" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "应用 Secret" }, f.secret("platforms.wecom.secret", { savedText: "已保存" })), mode2 === "webhook" ? /* @__PURE__ */ import_react40.default.createElement(import_react40.Fragment, null, /* @__PURE__ */ import_react40.default.createElement(WebhookCopyRow, { platformId: "wecom", hint: "填入企业微信接收消息 URL（同时支持 GET echostr 核验与 POST XML 解密）", toast }), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "回调 Token" }, f.secret("platforms.wecom.token", { savedText: "已保存" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "EncodingAESKey", hint: "企业微信后台生成的 43 位随机字符" }, f.secret("platforms.wecom.encodingAesKey", { savedText: "已保存" }))) : /* @__PURE__ */ import_react40.default.createElement(Row, { label: "WebSocket 中继地址" }, f.text("platforms.wecom.wsUrl", { size: "wide", placeholder: "wss://..." })), /* @__PURE__ */ import_react40.default.createElement(PlatformAccessRows, { basePath: "platforms.wecom", f, ownerLabel: "管理员企业微信 UserID" }));
      }
      if (platformId === "wechat-clawbot") {
        return /* @__PURE__ */ import_react40.default.createElement(import_react40.Fragment, null, /* @__PURE__ */ import_react40.default.createElement(Card, { section: "wechat-clawbot", title: "微信 ClawBot 扫码授权", desc: meta.description, right: renderStateBadge(state2) }, /* @__PURE__ */ import_react40.default.createElement(Row, { label: "启用微信 ClawBot" }, f.sw("platforms.wechat-clawbot.enabled", { label: "启用微信 ClawBot" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "扫码登录", hint: "通过统一 core.qr 管理二维码状态，本机凭据以 0o600 隔离保存" }, /* @__PURE__ */ import_react40.default.createElement(
          QrLoginCard,
          {
            startPath: meta.qrRoutes?.startPath || "/platforms/wechat-clawbot/qr/start",
            pollPath: meta.qrRoutes?.pollPath || "/platforms/wechat-clawbot/qr/poll",
            cancelPath: meta.qrRoutes?.cancelPath || "/platforms/wechat-clawbot/qr/cancel",
            logoutPath: meta.qrRoutes?.logoutPath || "/platforms/wechat-clawbot/qr/logout",
            loggedIn: Boolean(channel?.ready && (channel?.login || state2 === "connected")),
            userLabel: channel?.login?.nickname || channel?.login?.username || channel?.login?.uin || "",
            toast,
            onLoggedIn: reload,
            onLoggedOut: reload
          }
        )), /* @__PURE__ */ import_react40.default.createElement("div", { className: "ab-note" }, /* @__PURE__ */ import_react40.default.createElement("span", null, "微信语音采用 SILK 编码：若本机未安装 FFmpeg 将自动附带提示或降级为文本识别，需要音频转码可前往"), /* @__PURE__ */ import_react40.default.createElement(Btn, { small: true, kind: "ghost", onClick: () => go("runtime", { subTab: "local", section: "local-ffmpeg" }) }, "检查 FFmpeg 工具")), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "iLink 接口基址", hint: "默认 https://ilinkai.weixin.qq.com" }, f.text("platforms.wechat-clawbot.apiBase", { placeholder: "https://ilinkai.weixin.qq.com" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Bot 类型参数", hint: "默认 3" }, f.text("platforms.wechat-clawbot.botType", { placeholder: "3" })), /* @__PURE__ */ import_react40.default.createElement(PlatformAccessRows, { basePath: "platforms.wechat-clawbot", f, ownerLabel: "管理员微信号 ID" })));
      }
      const mode = String(platDraft.mode || "ws");
      return /* @__PURE__ */ import_react40.default.createElement(Card, { section: platformId, title: "通用 Bridge 连接配置", desc: meta.description, right: renderStateBadge(state2) }, /* @__PURE__ */ import_react40.default.createElement(Row, { label: "启用通用 Bridge" }, f.sw("platforms.bridge.enabled", { label: "启用通用 Bridge" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "传输方式", hint: "WS 客户端全双工，或 HMAC-SHA256 Webhook + 出站 POST" }, f.select("platforms.bridge.mode", [
        { value: "ws", label: "出站 WebSocket 客户端" },
        { value: "webhook", label: "HMAC Webhook + HTTP POST" }
      ], { defaultValue: "ws" })), mode === "ws" ? /* @__PURE__ */ import_react40.default.createElement(Row, { label: "WebSocket 地址", hint: "Kith 作为客户端主动连接的外部网关地址" }, f.text("platforms.bridge.wsUrl", { size: "wide", placeholder: "ws://127.0.0.1:8787/ws" })) : /* @__PURE__ */ import_react40.default.createElement(import_react40.Fragment, null, /* @__PURE__ */ import_react40.default.createElement(WebhookCopyRow, { platformId: "bridge", hint: "入站事件需带 X-Bridge-Timestamp 与 X-Bridge-Signature: sha256=...", toast }), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "出站 HTTP POST 地址", hint: "Kith 回复消息时主动投递的外部网关 URL" }, f.text("platforms.bridge.httpPostUrl", { size: "wide", placeholder: "http://127.0.0.1:8787/send" })), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "Webhook 签名密钥", hint: "用于校验 X-Bridge-Signature HMAC-SHA256（±5 分钟防重放）" }, f.secret("platforms.bridge.webhookSecret", { savedText: "已保存" }))), /* @__PURE__ */ import_react40.default.createElement(Row, { label: "访问令牌 AccessToken", hint: "可选，自动附带于 WS Authorization / POST Bearer 头" }, f.secret("platforms.bridge.accessToken", { savedText: "已保存" })), /* @__PURE__ */ import_react40.default.createElement(PlatformAccessRows, { basePath: "platforms.bridge", f, ownerLabel: "管理员账号 ID" }));
    }

    // client/src/pages/Platforms.tsx
    function OneBotFields({ draft: _draft, f }) {
      return /* @__PURE__ */ import_react41.default.createElement(import_react41.Fragment, null, /* @__PURE__ */ import_react41.default.createElement(Row, { label: "WebSocket 地址", hint: "正向 WebSocket（OneBot v11），收消息靠它，必填。DSH 在 Docker 里的话，要填 DSH 容器能访问到的地址" }, f.text("platforms.qq.wsUrl", { size: "wide", placeholder: "ws://127.0.0.1:3001" })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "WebSocket 令牌", hint: "对方设了 access_token 就填，没设留空" }, f.secret("platforms.qq.wsToken", { savedText: "已保存" })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "HTTP 地址", hint: "可选。填了就用 HTTP 调接口，不填就都走 WebSocket" }, f.text("platforms.qq.httpUrl", { size: "wide", placeholder: "http://127.0.0.1:3000" })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "HTTP 令牌" }, f.secret("platforms.qq.httpToken", { savedText: "已保存" })));
    }
    var CAP_LABELS = {
      text: "纯文本消息",
      reply: "直接回复",
      images: "图片收发",
      quote: "引用回复",
      markdown: "Markdown 排版",
      qrLogin: "扫码登录",
      audioNative: "原生音频流",
      threads: "话题线程",
      faces: "小黄脸",
      stickers: "表情包",
      voice: "语音条",
      files: "文件收发",
      recall: "消息撤回",
      poke: "戳一戳",
      react: "表情回应",
      typing: "输入状态",
      history: "历史记录",
      forward: "合并转发",
      card: "分享卡片",
      friendRequests: "好友申请",
      groupRequests: "加群申请",
      profile: "改资料",
      groupAdmin: "群管理"
    };
    function summarizeCategories(p, meta) {
      if (p && Array.isArray(p.featureCategories) && p.featureCategories.length) return p.featureCategories;
      const merged = p ? { ...p.caps, ...p.features } : meta.defaultL2Caps || {};
      const supportedKeys = Object.entries(merged).filter(([, v]) => Boolean(v)).map(([key]) => ({
        key,
        label: CAP_LABELS[key] || key,
        supported: true
      }));
      return supportedKeys.length ? [{ id: "active", label: "已支持能力", items: supportedKeys }] : [];
    }
    function enabledCapChips(p, meta) {
      if (p) {
        const merged = { ...p.caps, ...p.features };
        const keys = Object.entries(merged).filter(([, v]) => Boolean(v)).map(([k]) => CAP_LABELS[k] || k);
        if (keys.length) return keys;
      }
      return meta.capPreview;
    }
    function Platforms({ st, go, setDraft }) {
      const [pickerOpen, setPickerOpen] = (0, import_react41.useState)(false);
      const added = addedPlatformItems(st.config, st);
      const available = unaddedPlatformItems(st.config, st);
      const handlePickPlatform = (id) => {
        setPickerOpen(false);
        setDraft((prev) => buildAddedPlatformDraft(prev, id));
        go(platformNavId(id));
      };
      const listView = added.length ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-list" }, added.map((meta) => {
        const runtime = findChannelStatus(st, meta.id);
        const runtimeState = runtime?.state || (meta.id === "qq" ? st.onebot?.state : "stopped") || "stopped";
        const ready = Boolean(runtime?.ready || meta.id === "qq" && st.onebot?.state === "connected");
        const chips = enabledCapChips(runtime, meta);
        const categories = summarizeCategories(runtime, meta);
        const authLabel = meta.authType ? AUTH_LABELS[meta.authType] || meta.authType : meta.badge;
        const loginLabel = runtime?.login?.nickname || runtime?.login?.username || runtime?.login?.uin || "";
        return /* @__PURE__ */ import_react41.default.createElement("div", { key: meta.id, className: "ab-li ab-platform-row" }, /* @__PURE__ */ import_react41.default.createElement("div", { className: "meta" }, /* @__PURE__ */ import_react41.default.createElement("i", { className: cx("ab-dot", runtimeState === "connected" ? "ok" : runtimeState === "connecting" || runtimeState === "paused" ? "warn" : "err"), "aria-hidden": true }), /* @__PURE__ */ import_react41.default.createElement("span", null, meta.label), /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-muted ab-small" }, " · " + (STATE_LABELS[runtimeState] || runtimeState) + (ready ? " · 已就绪" : " · 待配置/未连线")), authLabel ? /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-upill" }, authLabel) : null, loginLabel ? /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-badge ok" }, loginLabel) : null), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-platform-caps" }, chips.slice(0, 6).map((label) => /* @__PURE__ */ import_react41.default.createElement("span", { key: label, className: "ab-platform-chip" }, label)), chips.length > 6 ? /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-platform-chip" }, `+${chips.length - 6} 项`) : null), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-platform-actions" }, /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, onClick: () => go(platformNavId(meta.id)) }, `配置 ${meta.label}`)), categories.length ? /* @__PURE__ */ import_react41.default.createElement("details", { className: "ab-param-details ab-mt-2" }, /* @__PURE__ */ import_react41.default.createElement("summary", null, `查看 L2 能力矩阵（已启用 ${chips.length} 项）`), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-cap-groups ab-mt-2" }, categories.map((cat) => {
          const activeItems = cat.items.filter((it) => it.supported);
          if (!activeItems.length) return null;
          return /* @__PURE__ */ import_react41.default.createElement("div", { key: cat.id, className: "ab-cap-group" }, /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-small ab-muted" }, cat.label), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-platform-caps" }, activeItems.map((it) => /* @__PURE__ */ import_react41.default.createElement("span", { key: it.key, className: "ab-platform-chip" }, it.label))));
        }))) : null);
      })) : /* @__PURE__ */ import_react41.default.createElement(
        Empty,
        {
          icon: "🛰️",
          title: "还没有接入任何消息平台",
          text: `支持 ${PLATFORM_CATALOG.length} 大通讯平台按需接入；添加后才会出现在左侧栏「平台」菜单与本总览页，保持界面清爽。`,
          action: "+ 添加平台",
          onAction: () => setPickerOpen(true)
        }
      );
      return /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react41.default.createElement(
        Card,
        {
          section: "platforms-status",
          title: "已接入平台与 L2 能力矩阵",
          desc: `按需管理已接入的消息通道（${added.length}/${PLATFORM_CATALOG.length}）；未使用的平台隐藏在「+ 添加平台」中，互不干扰。`,
          right: added.length === 0 ? null : available.length ? /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, kind: "primary", onClick: () => setPickerOpen(true) }, "+ 添加平台") : /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-badge ok" }, "8/8 已全部接入")
        },
        listView
      ), /* @__PURE__ */ import_react41.default.createElement(
        PlatformPickerDialog,
        {
          open: pickerOpen,
          available,
          onClose: () => setPickerOpen(false),
          onPick: handlePickPlatform
        }
      ));
    }
    function Connect({ st, draft, setDraft, toast, reload, openWizard }) {
      const f = useField(draft, setDraft);
      const [moveTo, setMoveTo] = (0, import_react41.useState)("");
      const conn = st.onebot.state === "connected";
      const login = st.onebot.login;
      const [diag, setDiag] = (0, import_react41.useState)(null);
      const [diagErr, setDiagErr] = (0, import_react41.useState)("");
      const confirm = useConfirm();
      const runDiag = async () => {
        setDiag({ busy: true });
        setDiagErr("");
        try {
          const r = await get("/onebot/diagnose");
          if (r && r.ok === false) {
            setDiag(null);
            setDiagErr(r.message || "诊断没跑起来");
          } else setDiag(r);
        } catch (e) {
          setDiag(null);
          setDiagErr("连不上插件：" + errMsg(e));
        }
      };
      const diagView = diagErr ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react41.default.createElement(ErrorBlock, { title: "诊断没跑起来", message: diagErr, hint: "可能是插件正在重载；稍后再试一次。", onRetry: runDiag })) : diag ? diag.busy ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-mt-2" }, /* @__PURE__ */ import_react41.default.createElement(Skeleton, { kind: "row", rows: 3, label: "正在一项项检查" })) : /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-mt-3", "aria-live": "polite" }, diag.problem ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-note warn" }, diag.problem) : /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-note" }, "每一项都正常。"), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-scroll-table ab-mt-2" }, /* @__PURE__ */ import_react41.default.createElement("table", { className: "ab-table" }, /* @__PURE__ */ import_react41.default.createElement("tbody", null, (diag.items || []).map((it, i) => /* @__PURE__ */ import_react41.default.createElement("tr", { key: i }, /* @__PURE__ */ import_react41.default.createElement("td", { className: "ab-col-icon" }, it.ok === true ? "✓" : it.ok === false ? "✗" : "·"), /* @__PURE__ */ import_react41.default.createElement("td", null, it.label), /* @__PURE__ */ import_react41.default.createElement("td", null, it.detail, it.ok === false && it.hint ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-small ab-muted" }, it.hint) : null))))))) : null;
      const testBtns = /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-flex ab-mt-3 ab-gap-3" }, /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, kind: "primary", onClick: runDiag }, "一键诊断"), /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await get("/onebot/test");
        toast(r.message);
      } }, "测试连接"), /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await post("/onebot/reconnect");
        notify(toast, r);
        reload();
      } }, "重新连接"));
      const noEndpoint = !st.onebot.endpoint?.wsUrl && !st.onebot.endpoint?.httpUrl;
      const stateMap = {
        connected: "已连上",
        connecting: "连接中",
        disconnected: "断开了，正在重连",
        stopped: "没启动（总开关关着）",
        unconfigured: "还没配置"
      };
      return /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-grid" }, noEndpoint ? /* @__PURE__ */ import_react41.default.createElement(
        Empty,
        {
          icon: "🔌",
          title: "还没填 QQ 网关地址",
          text: "在下面的「QQ 网关配置」里填 WebSocket 或 HTTP 地址（一般是 ws://127.0.0.1:3001），保存后她会自动连上。",
          action: "去填网关地址",
          onAction: () => {
            const el = document.getElementById("ab-section-qq-endpoint");
            if (el && el.tagName === "DETAILS") el.open = true;
            el?.scrollIntoView({ block: "start" });
          },
          secondary: "重新走一遍向导",
          onSecondary: () => openWizard && openWizard()
        }
      ) : null, /* @__PURE__ */ import_react41.default.createElement(Card, { title: "连接状态" }, /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-kv" }, /* @__PURE__ */ import_react41.default.createElement("span", null, "QQ 网关"), /* @__PURE__ */ import_react41.default.createElement("span", null, /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-flex" }, /* @__PURE__ */ import_react41.default.createElement("i", { className: cx("ab-dot", conn ? "ok" : st.onebot.state === "connecting" ? "warn" : "err") }), stateMap[st.onebot.state] || st.onebot.state)), /* @__PURE__ */ import_react41.default.createElement("span", null, "登录的号"), /* @__PURE__ */ import_react41.default.createElement("span", null, login ? `${login.nickname || ""}（${login.uin || ""}）${login.uin !== (draft.platforms?.qq?.botQQ || draft.botQQ) ? " ⚠ 不是机器人号！" : ""}` : "—"), /* @__PURE__ */ import_react41.default.createElement("span", null, "HTTP"), /* @__PURE__ */ import_react41.default.createElement("span", null, st.onebot.endpoint?.httpUrl || "—"), /* @__PURE__ */ import_react41.default.createElement("span", null, "WebSocket"), /* @__PURE__ */ import_react41.default.createElement("span", null, st.onebot.endpoint?.wsUrl || "—")), !conn && st.onebot.problem ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-note warn ab-mt-3" }, st.onebot.problem) : null, testBtns, diagView, /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, onClick: async () => {
        const r = await post("/test-send");
        toast(r.message);
      } }, "发一条 QQ 自测"))), /* @__PURE__ */ import_react41.default.createElement(
        Card,
        {
          fold: conn ? "qq-endpoint" : void 0,
          section: conn ? void 0 : "qq-endpoint",
          title: "QQ 网关配置",
          right: openWizard ? /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, kind: "ghost", onClick: openWizard }, "重新走一遍设置向导") : null,
          desc: "SnowLuma 没有 macOS 版：在 OrbStack（或 Docker Desktop）里跑它的官方镜像，用远程桌面登录机器人号 " + (draft.platforms?.qq?.botQQ || draft.botQQ || "") + "，再把它的 OneBot 正向 WebSocket 地址和令牌填在这里，保存后插件就会去连。NapCat、LLOneBot、Lagrange 等任何 OneBot v11 实现也可以。插件只连接，不启动、不注入任何东西。"
        },
        /* @__PURE__ */ import_react41.default.createElement(OneBotFields, { draft, f }),
        /* @__PURE__ */ import_react41.default.createElement(Row, { label: "机器人 QQ 号" }, f.text("platforms.qq.botQQ"))
      ), /* @__PURE__ */ import_react41.default.createElement(Card, { fold: "qq-disconnect-alert", title: "断线多渠道告警", desc: "QQ 网关从已连接状态意外断开时，在防抖等待后自动通过 Telegram、QQ 官方 Bot 或 HTTPS Webhook 通知你；试运行或调试模式不发告警。" }, /* @__PURE__ */ import_react41.default.createElement(Row, { label: "开启断线告警", hint: "仅总开关开启且非试运行/调试时生效" }, f.sw("alerts.disconnect.enabled")), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "防抖等待（秒）", hint: "断线后等几秒再发（在此期间重连成功则取消，默认 30 秒）" }, f.num("alerts.disconnect.debounceSec", { min: 0, max: 3600 })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "冷却时间（分钟）", hint: "两次告警最短间隔，避免网络抖动刷屏（默认 30 分钟）" }, f.num("alerts.disconnect.cooldownMin", { min: 0, max: 1440 })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "Telegram 接收 ID", hint: "留空则沿用 Telegram 管理员账号；填数字 ID 或 telegram:private:xxx" }, f.text("alerts.disconnect.telegramChatId", { placeholder: "123456789" })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "QQ 官方 Bot 接收目标", hint: "留空则沿用 QQ 官方 Bot 管理员账号；填 openid 或 qqbot:private:xxx" }, f.text("alerts.disconnect.qqbotTarget", { placeholder: "openid" })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "HTTPS Webhook 地址", hint: "只接受 https:// 地址，走严格 SSRF 校验" }, f.text("alerts.disconnect.webhookUrl", { size: "wide", placeholder: "https://hooks.example.com/qq-alert" })), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "Webhook 签名密钥", hint: "可选，填了会在请求头附带 HMAC-SHA256 x-kith-signature" }, f.secret("alerts.disconnect.webhookSecret", { savedText: "已保存" }))), /* @__PURE__ */ import_react41.default.createElement(Card, { fold: "qq-workspace", title: "工作区与会话维护", desc: "每个 QQ 私聊 / 群都是 DSH 里「Kith · QQ」工作区下的一个会话，ta在会话里读写文件也在这个文件夹。改了以后新开的会话放到新位置；已有的会话还在原来的地方，想全部换成新会话，可在下方点「重新开始所有 QQ 会话」。" }, /* @__PURE__ */ import_react41.default.createElement(Row, { label: "工作区文件夹", hint: "填完整路径（比如 " + exPath("Kith/qq-chats") + "）；留空 = 使用全局/默认位置" }, f.text("platforms.qq.workspaceDir", { size: "wide", placeholder: st.config.platforms?.qq?.workspaceDir || st.workspaceDir || "" })), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-muted ab-small" }, "现在用的：" + (st.workspaceDir || "—") + (st.workspaceReal && st.workspaceReal !== st.workspaceDir ? "（文件实际在 " + st.workspaceReal + "）" : "")), /* @__PURE__ */ import_react41.default.createElement(Row, { label: "把现有文件搬过去", hint: "填一个空文件夹的完整路径。已有会话照常接着聊，原路径留一个联接指过去；聊天记录和记忆在用户目录的 .dsh 里，不跟着搬。她正在跑命令时搬不了" }, /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react41.default.createElement("input", { className: "ab-input", value: moveTo, placeholder: exPath("Kith/qq-chats"), onChange: (e) => setMoveTo(e.target.value) }), /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, disabled: !moveTo.trim(), onClick: async () => {
        const r = await post("/workspace/move", { to: moveTo.trim() });
        notify(toast, r);
        if (r.ok) {
          setMoveTo("");
          reload();
        }
      } }, "搬过去"))), /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, kind: "ghost", onClick: async () => {
        if (!await confirm.ask("重新开始所有 QQ 会话？", { hint: "普通旧会话会归档，有工作树的旧会话会留在侧栏。", confirmLabel: "重新开始" })) return;
        const r = await post("/sessions/reset");
        toast(r.message);
        if (r.ok) reload();
      } }, "重新开始所有 QQ 会话")), confirm.node);
    }
    function PlatformDetailHeader({
      meta,
      channel,
      isAdded,
      onBack,
      onCancelPending,
      onRemove
    }) {
      const state2 = channel?.state || "stopped";
      return /* @__PURE__ */ import_react41.default.createElement(import_react41.Fragment, null, /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-plat-head-bar" }, /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-flex ab-gap-2" }, /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, kind: "ghost", onClick: onBack }, "← 平台总览"), /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-upill" }, AUTH_LABELS[meta.authType || ""] || meta.badge), renderStateBadge(state2)), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-flex ab-gap-2" }, !isAdded ? /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, kind: "ghost", onClick: onCancelPending }, "取消添加") : /* @__PURE__ */ import_react41.default.createElement(Btn, { small: true, kind: "danger", onClick: onRemove }, "移除平台"))), !isAdded ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-note" }, `正在配置新接入平台「${meta.label}」：填写下方参数后点击页面底部「保存」即可加入左侧栏「平台」菜单与总览；放弃或点「取消添加」不会留下残留设置。`) : null, channel?.problem || channel?.lastError ? /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-note warn" }, channel.problem || channel.lastError) : null);
    }
    function QqPlatform(props) {
      const { st, draft, setDraft, save, toast, reload, go, jump, openWizard, defaultSubTab = "connect" } = props;
      const confirm = useConfirm();
      const [subTab, setSubTab] = (0, import_react41.useState)(() => jump?.subTab === "diary" || jump?.section?.startsWith("diary-") ? "diary" : defaultSubTab);
      (0, import_react41.useEffect)(() => {
        if (jump?.subTab === "diary" || jump?.section?.startsWith("diary-")) setSubTab("diary");
        else if (jump?.subTab === "connect" || jump?.section?.startsWith("qq-")) setSubTab("connect");
      }, [jump]);
      const meta = resolvePlatformMeta("qq", st);
      const channel = findChannelStatus(st, "qq");
      const added = isPlatformAdded(st.config, st, "qq");
      const diaryOn = modOn(st, "diary") || modOn(st, "qzone-social");
      const handleCancelPending = () => {
        setDraft((prev) => restorePlatformDraft(prev, st.config, "qq"));
        go("platforms");
      };
      const handleRemove = async () => {
        if (!await confirm.ask("确认移除「QQ」平台？", {
          hint: "将清空已填写的 OneBot 网关地址与令牌并停用 QQ 接入；白名单和记忆数据不会删除，可随时在「+ 添加平台」重新接回。",
          confirmLabel: "确认移除"
        })) return;
        const patch = buildClearedPlatformSavePatch(st.config, "qq");
        const ok = await save(patch, true);
        if (ok) {
          toast("已移除 QQ 平台，可随时从「+ 添加平台」重新接入", "ok");
          go("platforms");
        }
      };
      return /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react41.default.createElement(
        PlatformDetailHeader,
        {
          meta,
          channel,
          isAdded: added,
          onBack: () => go("platforms"),
          onCancelPending: handleCancelPending,
          onRemove: handleRemove
        }
      ), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-seg", role: "tablist", "aria-label": "QQ 平台功能分区" }, /* @__PURE__ */ import_react41.default.createElement(
        "button",
        {
          type: "button",
          role: "tab",
          "aria-selected": subTab === "connect",
          className: subTab === "connect" ? "on" : void 0,
          onClick: () => setSubTab("connect")
        },
        "OneBot 连接"
      ), /* @__PURE__ */ import_react41.default.createElement(
        "button",
        {
          type: "button",
          role: "tab",
          "aria-selected": subTab === "diary",
          className: subTab === "diary" ? "on" : void 0,
          onClick: () => setSubTab("diary")
        },
        diaryOn ? "QQ 空间" : "QQ 空间（未启用）"
      )), subTab === "diary" ? /* @__PURE__ */ import_react41.default.createElement(Diary, { st, draft, setDraft, toast, go }) : /* @__PURE__ */ import_react41.default.createElement(Connect, { st, draft, setDraft, toast, reload, openWizard }), confirm.node);
    }
    function GenericPlatformDetail(props) {
      const { st, draft, setDraft, save, toast, reload, go, platformId = "telegram" } = props;
      const f = useField(draft, setDraft);
      const confirm = useConfirm();
      const meta = resolvePlatformMeta(platformId, st);
      const channel = findChannelStatus(st, platformId);
      const added = isPlatformAdded(st.config, st, platformId);
      const categories = summarizeCategories(channel, meta);
      const handleCancelPending = () => {
        setDraft((prev) => restorePlatformDraft(prev, st.config, platformId));
        go("platforms");
      };
      const handleRemove = async () => {
        if (!await confirm.ask(`确认移除「${meta.label}」平台？`, {
          hint: "将清空本平台已保存的密钥、令牌、回调地址与白名单并停用；随时可以从「+ 添加平台」重新接入。",
          confirmLabel: "确认移除"
        })) return;
        if (meta.qrRoutes?.logoutPath) {
          await post(meta.qrRoutes.logoutPath, {}).catch(() => {
          });
        }
        const patch = buildClearedPlatformSavePatch(st.config, platformId);
        const ok = await save(patch, true);
        if (ok) {
          await reload();
          toast(`已移除 ${meta.label}`, "ok");
          go("platforms");
        }
      };
      return /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-grid" }, /* @__PURE__ */ import_react41.default.createElement(
        PlatformDetailHeader,
        {
          meta,
          channel,
          isAdded: added,
          onBack: () => go("platforms"),
          onCancelPending: handleCancelPending,
          onRemove: handleRemove
        }
      ), /* @__PURE__ */ import_react41.default.createElement(
        PlatformCredentialCard,
        {
          platformId,
          meta,
          channel,
          draft,
          f,
          go,
          toast,
          reload
        }
      ), categories.length ? /* @__PURE__ */ import_react41.default.createElement(Card, { fold: `plat-caps-${platformId}`, title: "L2 能力矩阵与接入说明", desc: meta.docsHint || meta.description }, /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-cap-groups" }, categories.map((cat) => {
        const activeItems = cat.items.filter((it) => it.supported);
        if (!activeItems.length) return null;
        return /* @__PURE__ */ import_react41.default.createElement("div", { key: cat.id, className: "ab-cap-group" }, /* @__PURE__ */ import_react41.default.createElement("span", { className: "ab-small ab-muted" }, cat.label), /* @__PURE__ */ import_react41.default.createElement("div", { className: "ab-platform-caps" }, activeItems.map((it) => /* @__PURE__ */ import_react41.default.createElement("span", { key: it.key, className: "ab-platform-chip" }, it.label))));
      }))) : null, confirm.node);
    }
    function PlatformDetail(props) {
      return props.platformId === "qq" ? /* @__PURE__ */ import_react41.default.createElement(QqPlatform, { ...props }) : /* @__PURE__ */ import_react41.default.createElement(GenericPlatformDetail, { ...props });
    }

    // client/src/lib/tabContent.ts
    var platformTabs = Object.fromEntries(
      PLATFORM_CATALOG.map((p) => [
        platformNavId(p.id),
        p.id === "qq" ? QqPlatform : PlatformDetail
      ])
    );
    var TAB_CONTENT = {
      overview: Overview,
      mind: MindHub,
      memory: MemoryHub,
      people: MindPeople,
      selfmind: Identity,
      mindsettings: MindSettings,
      platforms: Platforms,
      "platform:qq": QqPlatform,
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
      modules: Modules,
      market: Market
    };
    var platformKeys = Object.fromEntries(
      PLATFORM_CATALOG.map((p) => [
        platformNavId(p.id),
        p.id === "qq" ? ["platforms.qq", "snowluma", "botQQ", "workspaceDir", "diary", "qzoneSocial"] : [`platforms.${p.id}`]
      ])
    );
    var TAB_KEYS = {
      connect: ["platforms", "snowluma", "botQQ", "workspaceDir"],
      platforms: ["platforms"],
      ...platformKeys,
      access: [
        "platforms.qq.ownerQQ",
        "platforms.qq.allow",
        "platforms.qq.drawAllow",
        "ownerQQ",
        "ownerLevel",
        "freedom",
        "notice",
        "approvalViaQQ",
        "qqApi",
        "longTasks",
        "profilePerms",
        "allow",
        "drawAllow",
        "subagentBackground",
        "files",
        "group.ownerTools",
        "group.ownerToolsGroups"
      ],
      group: [
        "group.wakeWords",
        "group.mustMaxPerHour",
        "group.ignoreAtOthers",
        "group.crossRead",
        "group.engagedMax",
        "group.burstMax",
        "group.burstWindowSec",
        "group.cooldownSec",
        "group.minRecentMessages",
        "group.activeWindowSec",
        "group.overrides",
        "merge",
        "memberFilter",
        "titleFilter",
        "chat"
      ],
      model: ["model", "chatModels"],
      memory: ["mind", "memory"],
      audio: ["voice", "song"],
      visual: ["imageGen", "video", "stickers"],
      bili: ["bili"],
      runtime: ["security", "browser", "local"],
      extensions: ["modules", "safeMode"],
      // 兼容旧页键映射
      voice: ["voice"],
      asr: ["voice.asr", "voice.asrApi"],
      stickers: ["stickers"],
      imagegen: ["imageGen"],
      diary: ["diary", "qzoneSocial"],
      mood: ["mind", "memory"],
      song: ["song"],
      local: ["local"],
      video: ["video"],
      security: ["security", "browser"],
      modules: ["modules", "safeMode"]
    };

    // client/src/lib/pageModel.ts
    function buildPageModel({
      mods,
      tabs,
      tab,
      draft,
      cfg,
      dirty,
      tabContent = TAB_CONTENT,
      tabKeys = TAB_KEYS,
      extPage = null
    }) {
      const tabOf = (m) => {
        if (!m.tab) return "";
        return tabs.some((t) => t.id === m.tab) ? m.tab : normalizeTabRoute(m.tab).id;
      };
      const hasBuiltinPage = (id) => TABS.some((t) => t.id === id || t.modules?.includes(id));
      const customUi = (mods || []).filter((m) => !hasBuiltinPage(m.id) && (m.running === "user" && !m.builtin ? Boolean((m.settings || []).length || m.panel) : m.running === "builtin" && Boolean(m.panel)));
      const embedded = (m) => tabs.some((t) => t.id === tabOf(m));
      const embeddedModules = Object.groupBy(customUi.filter(embedded), tabOf);
      const extTabs = customUi.filter((m) => !embedded(m)).map((m) => ({ id: "ext:" + m.id, label: m.name, ext: m.id, group: "system", search: moduleSearchText(m) }));
      const groups = NAV_GROUPS.map((g) => ({ ...g, pages: [...tabs, ...extTabs].filter((t) => t.group === g.id) }));
      const firstTab = tabs[0];
      const resolvedTab = normalizeTabRoute(tab).id;
      const standalonePage = () => {
        if (resolvedTab === "about") return { id: "about", label: "关于", group: "system", search: "版本 许可 鸣谢 开源 更新" };
        if (!resolvedTab.startsWith("platform:")) return null;
        const pid = resolvedTab.slice("platform:".length);
        if (!pid) return null;
        const meta = resolvePlatformMeta(pid);
        return { id: resolvedTab, label: meta.label, group: "platforms", platformId: pid, search: meta.search };
      };
      const current2 = [...tabs, ...extTabs].find((t) => t.id === resolvedTab) || standalonePage() || firstTab;
      const group = groups.find((g) => g.id === current2.group) || groups[0];
      const body = current2.ext ? extPage : current2.platformId ? tabContent[current2.id] || tabContent[current2.platformId === "qq" ? "connect" : "platforms"] : tabContent[current2.id];
      const tabDirty = (id) => {
        if (!dirty) return false;
        const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
        if (id.startsWith("ext:")) return differs(draft.ext?.[id.slice(4)], cfg.ext?.[id.slice(4)]);
        return (tabKeys[id] || []).some((k) => differs(getPath(draft, k), getPath(cfg, k))) || customUi.some((m) => tabOf(m) === id && differs(draft.ext?.[m.id], cfg.ext?.[m.id]));
      };
      return { customUi, embeddedModules, extTabs, groups, current: current2, group, body, tabDirty };
    }

    // client/src/pages/KithPage.tsx
    var import_react44 = __toESM(require("react"), 1);

    // client/src/lib/useStyle.ts
    var import_react42 = require("react");
    function useStyle() {
      (0, import_react42.useEffect)(() => {
        if (typeof document === "undefined" || !document.head) return;
        const old = document.getElementById("kith-style");
        if (old) {
          if (old.dataset && old.dataset.plugin === "dsh-kith") return;
          old.remove();
        }
        const el = document.createElement("style");
        el.id = "kith-style";
        el.dataset.plugin = "dsh-kith";
        el.textContent = '/* client/src/styles/tokens.css */\n:root,\n.ab-root {\n  --ab-bg:#f6f7f9;\n  --ab-card:#ffffff;\n  --ab-card-2:#eef1f5;\n  --ab-text:#111827;\n  --ab-sub:#4b5563;\n  --ab-dim:#64748b;\n  --ab-deep:#0f766e;\n  --ab-sea:#0f766e;\n  --ab-sky:#0d9488;\n  --ab-foam:#eefaf8;\n  --ab-foam-2:#d5f2ed;\n  --ab-line:#e2e6ed;\n  --ab-line-2:#cfd6e0;\n  --ab-hover:#e9edf3;\n  --ab-ok:#15803d;\n  --ab-warn:#b45309;\n  --ab-err:#dc2626;\n  --ab-rail:#f1f3f6;\n  --ab-rail-label:#475569;\n  --ab-rail-active:#ffffff;\n  --ab-rail-ink:#0f172a;\n  --ab-rail-border:#e2e6ed;\n  --ab-rail-mark:#0f766e;\n  --ab-rail-mark-bg:#e6f6f3;\n  --ab-rail-accent:#0f766e;\n  --ab-on-accent:#ffffff;\n  --ab-unsaved:#d97706;\n  --ab-psec-1:#0f766e;\n  --ab-psec-2:#2563eb;\n  --ab-psec-3:#4f46e5;\n  --ab-psec-4:#7c3aed;\n  --ab-psec-5:#db2777;\n  --ab-psec-6:#c2410c;\n  --ab-psec-7:#b45309;\n  --ab-psec-8:#059669;\n  --ab-psec-9:#0284c7;\n  --ab-psec-10:#475569;\n  --ab-on-dark:rgba(255,255,255,.94);\n  --ab-warn-bg:color-mix(in srgb,var(--ab-warn) 10%,var(--ab-card));\n  --ab-warn-line:color-mix(in srgb,var(--ab-warn) 34%,transparent);\n  --ab-warn-text:var(--ab-warn);\n  --ab-ink-shadow:rgba(15,23,42,.08);\n  --ab-ink-shadow-2:rgba(15,23,42,.18);\n  --ab-rim:inset 0 1px 0 rgba(255,255,255,.8);\n  --ab-radius:14px;\n  --ab-shadow:0 1px 2px rgba(15,23,42,.04),0 6px 18px rgba(15,23,42,.04);\n  --ab-shadow-lg:0 12px 32px rgba(15,23,42,.10),0 2px 6px rgba(15,23,42,.04);\n  --ab-ease:cubic-bezier(.22,1,.36,1);\n  --ab-quick:.15s;\n  --ab-reveal:.22s;\n  color-scheme: light;\n}\nbody[data-ds-dark-theme] .ab-root {\n  --ab-bg:#0b0d11;\n  --ab-card:#131720;\n  --ab-card-2:#1a1f2b;\n  --ab-text:#f3f4f6;\n  --ab-sub:#9ca3af;\n  --ab-dim:#8b95a7;\n  --ab-deep:#5eead4;\n  --ab-sea:#14b8a6;\n  --ab-sky:#2dd4bf;\n  --ab-foam:#0f2626;\n  --ab-foam-2:#163837;\n  --ab-line:#222836;\n  --ab-line-2:#2f374a;\n  --ab-hover:#1f2533;\n  --ab-ok:#4ade80;\n  --ab-warn:#fbbf24;\n  --ab-err:#f87171;\n  --ab-rail:#0f1218;\n  --ab-rail-label:#94a3b8;\n  --ab-rail-active:#1a1f2b;\n  --ab-rail-ink:#f8fafc;\n  --ab-rail-border:#1d2330;\n  --ab-rail-mark:#5eead4;\n  --ab-rail-mark-bg:#112a29;\n  --ab-rail-accent:#2dd4bf;\n  --ab-on-accent:#042f2e;\n  --ab-unsaved:#fbbf24;\n  --ab-psec-1:#2dd4bf;\n  --ab-psec-2:#60a5fa;\n  --ab-psec-3:#818cf8;\n  --ab-psec-4:#a78bfa;\n  --ab-psec-5:#f472b6;\n  --ab-psec-6:#fb923c;\n  --ab-psec-7:#fbbf24;\n  --ab-psec-8:#34d399;\n  --ab-psec-9:#38bdf8;\n  --ab-psec-10:#94a3b8;\n  --ab-ink-shadow:rgba(0,0,0,.38);\n  --ab-ink-shadow-2:rgba(0,0,0,.64);\n  --ab-rim:inset 0 1px 0 rgba(255,255,255,.05);\n  --ab-shadow:0 1px 2px rgba(0,0,0,.38),0 10px 26px rgba(0,0,0,.28);\n  --ab-shadow-lg:0 24px 64px rgba(0,0,0,.64),0 2px 8px rgba(0,0,0,.36);\n  color-scheme: dark;\n}\n.ab-root {\n  font-family:\n    -apple-system,\n    BlinkMacSystemFont,\n    "SF Pro Text",\n    "SF Pro Display",\n    "PingFang SC",\n    "Inter",\n    ui-sans-serif,\n    system-ui,\n    sans-serif;\n  color: var(--ab-text);\n  background: var(--ab-bg);\n  font-size: 13.5px;\n  line-height: 1.55;\n  width: 100%;\n  height: 100%;\n  overflow: auto;\n  overscroll-behavior: contain;\n  container-type: inline-size;\n  box-sizing: border-box;\n  -webkit-font-smoothing: antialiased;\n  -moz-osx-font-smoothing: grayscale;\n  text-rendering: optimizeLegibility;\n}\n.ab-root *,\n.ab-root *::before,\n.ab-root *::after {\n  box-sizing: border-box;\n}\n:where(.ab-root) :where(button, input, select, textarea) {\n  font-family: inherit;\n  color: inherit;\n}\n.ab-root :focus-visible {\n  outline: 2px solid var(--ab-sky);\n  outline-offset: 2px;\n}\n.ab-root a {\n  color: var(--ab-deep);\n  text-decoration-thickness: 1px;\n  text-underline-offset: 3px;\n}\n.ab-root a:hover {\n  color: var(--ab-sea);\n}\n.ab-sr {\n  position: absolute;\n  width: 1px;\n  height: 1px;\n  overflow: hidden;\n  clip-path: inset(50%);\n  white-space: nowrap;\n}\n\n/* client/src/styles/browser-ui.css */\n.ab-root::selection,\n.ab-root *::selection {\n  background: var(--ab-foam-2);\n  color: var(--ab-text);\n}\n.ab-root {\n  caret-color: var(--ab-sea);\n  accent-color: var(--ab-sea);\n  scrollbar-color: var(--ab-line-2) transparent;\n}\n@supports not (scrollbar-color:auto) {\n  .ab-root {\n    scrollbar-width: auto;\n  }\n  .ab-root::-webkit-scrollbar {\n    width: 10px;\n    height: 10px;\n  }\n  .ab-root::-webkit-scrollbar-thumb {\n    background: var(--ab-line-2);\n    border-radius: 8px;\n    border: 2px solid transparent;\n    background-clip: content-box;\n  }\n  .ab-root::-webkit-scrollbar-thumb:hover {\n    background: var(--ab-dim);\n    background-clip: content-box;\n  }\n  .ab-root::-webkit-scrollbar-track {\n    background: transparent;\n  }\n}\n@media (prefers-reduced-motion: reduce) {\n  .ab-root *,\n  .ab-root *::before,\n  .ab-root *::after {\n    animation: none !important;\n    transition-duration: .01ms !important;\n  }\n}\n\n/* client/src/styles/layout.css */\n.ab-workspace {\n  display: grid;\n  grid-template-columns: 224px minmax(0, 1fr);\n  min-height: 100%;\n  align-items: start;\n  background: var(--ab-bg);\n}\n.ab-standalone {\n  max-width: 860px;\n  margin: 0 auto;\n  padding: calc(22px + var(--dsh-frame-top-clearance,0px)) 24px 80px;\n  display: flex;\n  flex-direction: column;\n  gap: 18px;\n}\n.ab-rail {\n  position: sticky;\n  top: 0;\n  height: 100vh;\n  height: 100dvh;\n  max-height: 100dvh;\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding: calc(16px + var(--dsh-frame-top-clearance,0px)) 12px 14px;\n  background: color-mix(in srgb, var(--ab-rail) 88%, transparent);\n  backdrop-filter: blur(20px) saturate(165%);\n  -webkit-backdrop-filter: blur(20px) saturate(165%);\n  color: var(--ab-rail-ink);\n  border-right: 1px solid var(--ab-rail-border);\n  overflow-y: auto;\n  scrollbar-width: thin;\n}\n.ab-wordmark {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 6px 8px 14px;\n  margin-bottom: 2px;\n  border: 0;\n  border-bottom: 1px solid var(--ab-rail-border);\n  background: transparent;\n  text-align: left;\n  cursor: pointer;\n  transition: opacity var(--ab-quick) var(--ab-ease);\n}\n.ab-wordmark:hover {\n  opacity: .88;\n}\n.ab-brand-mark {\n  width: 30px;\n  height: 30px;\n  border-radius: 9px;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: none;\n  background:\n    linear-gradient(\n      155deg,\n      color-mix(in srgb, var(--ab-rail-accent) 18%, var(--ab-rail-mark-bg)),\n      var(--ab-rail-mark-bg));\n  color: var(--ab-rail-mark);\n  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ab-rail-accent) 28%, transparent), 0 1px 2px var(--ab-ink-shadow);\n}\n.ab-wordmark-text {\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n  line-height: 1.18;\n}\n.ab-wordmark-text b {\n  font-size: 14.5px;\n  font-weight: 700;\n  letter-spacing: -.02em;\n  color: var(--ab-rail-ink);\n}\n.ab-wordmark-sub {\n  font-size: 10.5px;\n  color: var(--ab-rail-label);\n  letter-spacing: .02em;\n  font-weight: 500;\n}\n.ab-rail-caption {\n  padding: 8px 10px 3px;\n  font-size: 11px;\n  font-weight: 620;\n  letter-spacing: .05em;\n  text-transform: uppercase;\n  color: var(--ab-rail-label);\n  opacity: .78;\n}\n.ab-work-nav {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  flex: 1;\n  min-height: 0;\n}\n.ab-rail-item {\n  position: relative;\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 9px;\n  padding: 7px 10px;\n  border-radius: 9px;\n  border: 0;\n  background: transparent;\n  color: var(--ab-rail-label);\n  cursor: pointer;\n  font-size: 13px;\n  font-weight: 500;\n  text-align: left;\n  min-height: 33px;\n  transition:\n    background var(--ab-quick) var(--ab-ease),\n    color var(--ab-quick) var(--ab-ease),\n    box-shadow var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\n.ab-rail-item .ab-icon {\n  width: 15px;\n  height: 15px;\n  flex: none;\n  opacity: .76;\n  transition: color var(--ab-quick) var(--ab-ease), opacity var(--ab-quick) var(--ab-ease);\n}\n.ab-rail-item:hover {\n  background: color-mix(in srgb, var(--ab-rail-active) 68%, transparent);\n  color: var(--ab-rail-ink);\n}\n.ab-rail-item:hover .ab-icon {\n  opacity: 1;\n}\n.ab-rail-item:active {\n  transform: scale(.98);\n}\n.ab-rail-item.on {\n  background: var(--ab-rail-active);\n  color: var(--ab-rail-ink);\n  font-weight: 620;\n  box-shadow: 0 1px 2px var(--ab-ink-shadow), inset 0 0 0 1px var(--ab-rail-border);\n}\n.ab-rail-item.on .ab-icon {\n  color: var(--ab-rail-accent);\n  opacity: 1;\n}\n.ab-rail-item.on::before {\n  content: "";\n  position: absolute;\n  left: 2px;\n  top: 7px;\n  bottom: 7px;\n  width: 3px;\n  border-radius: 999px;\n  background: var(--ab-rail-accent);\n}\n.ab-rail-label {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.ab-rail-label .ab-icon {\n  width: 12px;\n  height: 12px;\n  opacity: .55;\n  transform: rotate(-90deg);\n  transition: transform var(--ab-quick) var(--ab-ease), opacity var(--ab-quick) var(--ab-ease);\n}\n.ab-rail-item[aria-expanded=true] .ab-rail-label .ab-icon {\n  transform: none;\n  opacity: .9;\n}\n.ab-nav-collapse {\n  display: grid;\n  grid-template-rows: 0fr;\n  transition: grid-template-rows var(--ab-reveal) var(--ab-ease);\n}\n.ab-nav-collapse[data-expanded=true] {\n  grid-template-rows: 1fr;\n}\n.ab-nav-clip {\n  overflow: hidden;\n  min-height: 0;\n}\n.ab-rail-collapse .ab-rail-pages {\n  margin: 3px 0 6px 14px;\n  padding: 3px 0 3px 8px;\n  border-left: 1px solid var(--ab-rail-border);\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n.ab-rail-pages button {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 5px 10px;\n  border-radius: 7px;\n  border: 0;\n  background: transparent;\n  color: var(--ab-rail-label);\n  cursor: pointer;\n  font-size: 12.5px;\n  font-weight: 480;\n  text-align: left;\n  min-height: 29px;\n  transition: background var(--ab-quick) var(--ab-ease), color var(--ab-quick) var(--ab-ease);\n}\n.ab-rail-pages button:hover {\n  background: color-mix(in srgb, var(--ab-rail-active) 60%, transparent);\n  color: var(--ab-rail-ink);\n}\n.ab-rail-pages button[aria-current=page] {\n  background: color-mix(in srgb, var(--ab-rail-accent) 13%, var(--ab-rail-active));\n  color: var(--ab-rail-ink);\n  font-weight: 600;\n  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ab-rail-accent) 26%, transparent);\n}\n.ab-stage-collapse {\n  display: none;\n}\n.ab-page-nav {\n  display: flex;\n  gap: 4px;\n  padding: 8px 0;\n  margin-bottom: 8px;\n  border-bottom: 1px solid var(--ab-line);\n  overflow-x: auto;\n  scrollbar-width: none;\n}\n.ab-page-nav::-webkit-scrollbar {\n  display: none;\n}\n.ab-page-nav button {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 6px 12px;\n  border-radius: 999px;\n  border: 1px solid transparent;\n  background: transparent;\n  color: var(--ab-sub);\n  cursor: pointer;\n  font-size: 12.5px;\n  white-space: nowrap;\n  flex: none;\n  font-weight: 500;\n}\n.ab-page-nav button[aria-current=page] {\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  border-color: color-mix(in srgb, var(--ab-sea) 28%, transparent);\n  font-weight: 620;\n}\n.ab-build {\n  margin-top: auto;\n  padding: 10px;\n  border: 0;\n  border-top: 1px solid var(--ab-rail-border);\n  border-radius: 0;\n  background: transparent;\n  font-size: 11.5px;\n  color: var(--ab-rail-label);\n  cursor: pointer;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n  font-variant-numeric: tabular-nums;\n  transition: color var(--ab-quick) var(--ab-ease);\n}\n.ab-build .ab-icon {\n  width: 13px;\n  height: 13px;\n  opacity: .65;\n}\n.ab-build:hover {\n  color: var(--ab-rail-ink);\n}\n.ab-stage {\n  width: 100%;\n  max-width: 1040px;\n  margin: 0 auto;\n  padding: var(--dsh-frame-top-clearance,0px) clamp(18px, 3.2cqi, 40px) 84px;\n  box-sizing: border-box;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  background: var(--ab-bg);\n}\n.ab-topbar {\n  position: sticky;\n  top: 0;\n  z-index: 50;\n  display: flex;\n  align-items: center;\n  gap: 12px;\n  justify-content: space-between;\n  padding: calc(11px + var(--dsh-frame-top-clearance,0px)) 0 11px;\n  min-height: 52px;\n  background: transparent;\n  border-bottom: 1px solid var(--ab-line);\n  margin-bottom: 16px;\n}\n.ab-topbar::before {\n  content: "";\n  position: absolute;\n  inset: 0 -16px;\n  z-index: -1;\n  pointer-events: none;\n  background: color-mix(in srgb, var(--ab-bg) 84%, transparent);\n  backdrop-filter: blur(18px) saturate(165%);\n  -webkit-backdrop-filter: blur(18px) saturate(165%);\n}\n.ab-breadcrumb {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  font-size: 13px;\n  color: var(--ab-dim);\n  min-width: 0;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.ab-breadcrumb b {\n  color: var(--ab-text);\n  font-weight: 640;\n  font-size: 14px;\n  letter-spacing: -.01em;\n}\n.ab-top-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex: none;\n}\n.ab-find {\n  position: relative;\n}\n.ab-find-btn {\n  display: inline-flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  height: 32px;\n  min-width: 176px;\n  padding: 0 9px 0 11px;\n  border-radius: 9px;\n  border: 1px solid var(--ab-line);\n  background: color-mix(in srgb, var(--ab-card) 88%, transparent);\n  color: var(--ab-sub);\n  cursor: pointer;\n  font-size: 12.5px;\n  box-shadow: var(--ab-rim), 0 1px 2px var(--ab-ink-shadow);\n  transition:\n    border-color var(--ab-quick) var(--ab-ease),\n    background var(--ab-quick) var(--ab-ease),\n    color var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\n.ab-find-btn:hover {\n  border-color: var(--ab-line-2);\n  background: var(--ab-card);\n  color: var(--ab-text);\n}\n.ab-find-btn:active {\n  transform: scale(.97);\n}\n.ab-find-btn-l {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n}\n.ab-find-btn-l .ab-icon {\n  width: 14px;\n  height: 14px;\n  color: var(--ab-dim);\n}\n.ab-finder-backdrop {\n  position: fixed;\n  inset: 0;\n  z-index: 60;\n  display: flex;\n  justify-content: center;\n  align-items: flex-start;\n  padding: clamp(44px, 12vh, 112px) 16px 24px;\n  background: color-mix(in srgb, var(--ab-bg) 42%, transparent);\n  backdrop-filter: blur(7px);\n  -webkit-backdrop-filter: blur(7px);\n}\n.ab-finder {\n  width: min(560px, 100%);\n  background: color-mix(in srgb, var(--ab-card) 99%, transparent);\n  border: 1px solid var(--ab-line-2);\n  border-radius: 16px;\n  box-shadow: var(--ab-shadow-lg), var(--ab-rim);\n  overflow: hidden;\n}\n.ab-finder-head {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 12px 14px;\n  border-bottom: 1px solid var(--ab-line);\n}\n.ab-finder-head:focus-within {\n  box-shadow: inset 0 -1px 0 var(--ab-sea);\n}\n.ab-finder-head .ab-icon {\n  width: 16px;\n  height: 16px;\n  color: var(--ab-deep);\n  flex: none;\n}\n.ab-finder-head .ab-input {\n  flex: 1;\n  min-width: 0;\n  min-height: 30px;\n  height: 30px;\n  padding: 0;\n  border: 0;\n  background: transparent;\n  box-shadow: none;\n  font-size: 14.5px;\n  color: var(--ab-text);\n}\n.ab-finder-head .ab-input:focus {\n  border-color: transparent;\n  box-shadow: none;\n  outline: none;\n}\n.ab-finder-esc {\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  color: var(--ab-dim);\n  border-radius: 6px;\n  padding: 2px 7px;\n  font-size: 11px;\n  font-weight: 580;\n  cursor: pointer;\n  flex: none;\n}\n.ab-finder-esc:hover {\n  color: var(--ab-text);\n  border-color: var(--ab-line-2);\n}\n.ab-finder-list {\n  max-height: 360px;\n  overflow-y: auto;\n  padding: 8px;\n}\n.ab-finder-item {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 9px 11px;\n  border: 0;\n  border-radius: 10px;\n  background: transparent;\n  cursor: pointer;\n  text-align: left;\n  min-height: 40px;\n  color: var(--ab-text);\n  transition: background .1s var(--ab-ease);\n}\n.ab-finder-title {\n  font-weight: 600;\n  font-size: 13.5px;\n}\n.ab-finder-item small {\n  flex: 1;\n  font-size: 12px;\n  color: var(--ab-dim);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  text-align: right;\n}\n.ab-finder-go {\n  font-size: 11px;\n  color: var(--ab-dim);\n  opacity: 0;\n  flex: none;\n  margin-left: 4px;\n}\n.ab-finder-item.on,\n.ab-finder-item:hover {\n  background: var(--ab-hover);\n}\n.ab-finder-item.on .ab-finder-go,\n.ab-finder-item:hover .ab-finder-go {\n  opacity: 1;\n  color: var(--ab-deep);\n}\n.ab-finder-empty {\n  padding: 26px 14px;\n  text-align: center;\n  color: var(--ab-dim);\n  font-size: 13px;\n}\n.ab-finder-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 8px 14px;\n  border-top: 1px solid var(--ab-line);\n  background: color-mix(in srgb, var(--ab-card-2) 60%, transparent);\n  font-size: 11.5px;\n  color: var(--ab-dim);\n}\n.ab-run {\n  position: relative;\n}\n.ab-run-btn {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  height: 32px;\n  padding: 0 11px;\n  border-radius: 9px;\n  border: 1px solid var(--ab-line);\n  background: color-mix(in srgb, var(--ab-card) 88%, transparent);\n  color: var(--ab-text);\n  cursor: pointer;\n  font-size: 12.5px;\n  font-weight: 580;\n  white-space: nowrap;\n  box-shadow: var(--ab-rim), 0 1px 2px var(--ab-ink-shadow);\n  transition:\n    border-color var(--ab-quick) var(--ab-ease),\n    background var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\n.ab-run-btn:hover {\n  border-color: var(--ab-line-2);\n  background: var(--ab-card);\n}\n.ab-run-btn:active {\n  transform: scale(.97);\n}\n.ab-run-btn .ab-icon {\n  width: 13px;\n  height: 13px;\n  color: var(--ab-dim);\n}\n.ab-run-pop {\n  position: absolute;\n  right: 0;\n  top: calc(100% + 6px);\n  width: 260px;\n  padding: 8px;\n  border-radius: 14px;\n  background: color-mix(in srgb, var(--ab-card) 96%, transparent);\n  border: 1px solid var(--ab-line-2);\n  box-shadow: var(--ab-shadow-lg), var(--ab-rim);\n  backdrop-filter: blur(22px) saturate(165%);\n  -webkit-backdrop-filter: blur(22px) saturate(165%);\n  z-index: 30;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n.ab-run-power {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  padding: 8px 10px;\n  border-radius: 10px;\n  background: var(--ab-card-2);\n  font-size: 13px;\n}\n.ab-run-option {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  padding: 8px 10px;\n  border: 0;\n  border-radius: 9px;\n  background: transparent;\n  cursor: pointer;\n  text-align: left;\n  transition: background var(--ab-quick) var(--ab-ease);\n}\n.ab-run-option:hover {\n  background: var(--ab-hover);\n}\n.ab-run-option span {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n.ab-run-option b {\n  font-size: 13px;\n  font-weight: 600;\n  color: var(--ab-text);\n}\n.ab-run-option small {\n  font-size: 11.5px;\n  color: var(--ab-dim);\n}\n.ab-mode-indicator {\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n  flex: none;\n  border: 1.5px solid var(--ab-line-2);\n  background: transparent;\n}\n.ab-run-option[aria-pressed=true] .ab-mode-indicator {\n  background: var(--ab-sea);\n  border-color: var(--ab-sea);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ab-sea) 20%, transparent);\n}\n.ab-section-nav {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 4px;\n  padding: 3px;\n  border-radius: 11px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  width: fit-content;\n  max-width: 100%;\n  margin-bottom: 14px;\n}\n.ab-section-nav-label {\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--ab-dim);\n  padding: 0 6px 0 8px;\n  white-space: nowrap;\n}\n.ab-section-nav button {\n  padding: 5px 12px;\n  border-radius: 8px;\n  border: 0;\n  background: transparent;\n  color: var(--ab-sub);\n  cursor: pointer;\n  font-size: 12.5px;\n  font-weight: 520;\n  white-space: nowrap;\n  transition:\n    background var(--ab-quick) var(--ab-ease),\n    color var(--ab-quick) var(--ab-ease),\n    box-shadow var(--ab-quick) var(--ab-ease);\n}\n.ab-section-nav button:hover {\n  color: var(--ab-text);\n}\n.ab-section-nav button[aria-current=location] {\n  background: var(--ab-card);\n  color: var(--ab-text);\n  font-weight: 620;\n  box-shadow: 0 1px 3px var(--ab-ink-shadow), inset 0 0 0 1px var(--ab-line);\n}\n.ab-content {\n  display: flex;\n  flex-direction: column;\n  gap: 18px;\n  min-width: 0;\n}\n.ab-page-title {\n  margin: 0 0 14px;\n  font-size: clamp(21px, 2.4cqi, 27px);\n  line-height: 1.25;\n  letter-spacing: -.028em;\n  font-weight: 710;\n  color: var(--ab-text);\n}\n.ab-unsaved-dot {\n  width: 6px;\n  height: 6px;\n  display: inline-block;\n  border-radius: 50%;\n  background: var(--ab-unsaved);\n  flex: none;\n}\n@container (max-width:760px) {\n  .ab-workspace {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .ab-rail {\n    position: static;\n    height: auto;\n    flex-direction: row;\n    flex-wrap: wrap;\n    align-items: center;\n    gap: 6px;\n    padding: calc(10px + var(--dsh-frame-top-clearance,0px)) 14px 10px;\n    border-right: 0;\n    border-bottom: 1px solid var(--ab-rail-border);\n  }\n  .ab-wordmark {\n    width: auto;\n    padding: 0 10px 0 0;\n    border-bottom: 0;\n    margin-bottom: 0;\n  }\n  .ab-rail-caption,\n  .ab-wordmark-sub {\n    display: none;\n  }\n  .ab-work-nav {\n    min-width: 0;\n    max-width: 100%;\n    flex-direction: row;\n    flex-wrap: nowrap;\n    overflow-x: auto;\n    scrollbar-width: none;\n    gap: 4px;\n  }\n  .ab-work-nav::-webkit-scrollbar {\n    display: none;\n  }\n  .ab-rail-item {\n    width: auto;\n    padding: 6px 10px;\n    white-space: nowrap;\n  }\n  .ab-rail-item.on::before,\n  .ab-rail-collapse,\n  .ab-rail-pages,\n  .ab-build {\n    display: none;\n  }\n  .ab-stage-collapse {\n    display: grid;\n  }\n  .ab-stage {\n    padding: 0 16px 72px;\n  }\n  .ab-topbar {\n    margin-bottom: 10px;\n  }\n  .ab-standalone {\n    padding: calc(14px + var(--dsh-frame-top-clearance,0px)) 16px 72px;\n  }\n  .ab-section-nav {\n    flex-wrap: nowrap;\n    overflow-x: auto;\n    scrollbar-width: none;\n    width: 100%;\n  }\n  .ab-section-nav::-webkit-scrollbar {\n    display: none;\n  }\n}\n@container (max-width:520px) {\n  .ab-find-btn {\n    min-width: 0;\n    padding: 0 10px;\n  }\n  .ab-find-btn-l span {\n    display: none;\n  }\n  .ab-stage {\n    padding: 0 12px 68px;\n  }\n  .ab-standalone {\n    padding: calc(12px + var(--dsh-frame-top-clearance,0px)) 12px 68px;\n    gap: 14px;\n  }\n}\n\n/* client/src/styles/components.css */\n.ab-icon {\n  width: 16px;\n  height: 16px;\n  flex: none;\n  display: inline-block;\n  vertical-align: -0.15em;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 1.75;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n.ab-card {\n  background: var(--ab-card);\n  border: 1px solid var(--ab-line);\n  border-radius: var(--ab-radius);\n  padding: 18px 20px;\n  box-shadow: var(--ab-shadow), var(--ab-rim);\n  transition: border-color var(--ab-quick) var(--ab-ease), box-shadow var(--ab-quick) var(--ab-ease);\n}\n.ab-card h3 {\n  margin: 0;\n  font-size: 15.5px;\n  font-weight: 660;\n  letter-spacing: -.015em;\n  color: var(--ab-text);\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  overflow-wrap: anywhere;\n  text-wrap: balance;\n}\n.ab-card-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 6px 12px;\n  margin-bottom: 10px;\n}\n.ab-card-head > * {\n  min-width: 0;\n}\n.ab-card-head h2,\n.ab-card-head h3 {\n  margin: 0;\n  font-size: 15.5px;\n  font-weight: 660;\n  letter-spacing: -.015em;\n  color: var(--ab-text);\n}\n.ab-desc,\n.ab-card .ab-desc {\n  margin: 0 0 13px;\n  color: var(--ab-sub);\n  font-size: 12.5px;\n  line-height: 1.6;\n  max-width: 78ch;\n  overflow-wrap: anywhere;\n  text-wrap: pretty;\n}\n.ab-card:has(> .ab-row) {\n  padding-block: 12px 6px;\n  padding-inline: clamp(14px, 2cqi, 20px);\n  border-radius: 13px;\n  background: var(--ab-card);\n  box-shadow: var(--ab-shadow), var(--ab-rim);\n}\n.ab-card:has(> .ab-row) > .ab-card-head {\n  margin-bottom: 7px;\n}\n.ab-card:has(> .ab-row) > .ab-card-head h3 {\n  font-size: 14.5px;\n  line-height: 1.4;\n  font-weight: 650;\n}\n.ab-card:has(> .ab-row) > .ab-desc {\n  max-width: none;\n  margin-bottom: 9px;\n  line-height: 1.5;\n}\n.ab-card.ab-fold,\n.ab-fold-summary,\n.ab-anchor {\n  scroll-margin-top: calc(64px + var(--dsh-frame-top-clearance,0px));\n}\n.ab-card.ab-fold {\n  padding: 0;\n  border-radius: 13px;\n  box-shadow: var(--ab-shadow);\n}\n.ab-fold-summary {\n  display: flex;\n  align-items: center;\n  gap: 9px;\n  min-height: 42px;\n  padding: 8px 14px;\n  box-sizing: border-box;\n  list-style: none;\n  border-radius: 12px;\n  cursor: pointer;\n  color: var(--ab-text);\n  font-size: 13px;\n  font-weight: 620;\n  transition: background var(--ab-quick) var(--ab-ease);\n}\n.ab-fold-summary::-webkit-details-marker {\n  display: none;\n}\n.ab-fold-summary .ab-icon {\n  width: 14px;\n  height: 14px;\n  color: var(--ab-dim);\n  transform: rotate(-90deg);\n  transition: transform var(--ab-reveal) var(--ab-ease);\n}\n.ab-fold-summary span {\n  min-width: 0;\n  overflow-wrap: anywhere;\n}\n.ab-fold-summary:hover {\n  background: var(--ab-hover);\n}\n.ab-fold[open] > .ab-fold-summary {\n  border-bottom: 1px solid var(--ab-line);\n  border-radius: 12px 12px 0 0;\n}\n.ab-fold[open] > .ab-fold-summary .ab-icon {\n  transform: none;\n}\n.ab-fold-body {\n  padding: 12px clamp(14px, 2cqi, 20px);\n  min-width: 0;\n}\n.ab-fold-body > .ab-card-head {\n  justify-content: flex-end;\n}\n.ab-fold-body > .ab-desc {\n  max-width: none;\n  margin-bottom: 8px;\n}\n.ab-fold-footer {\n  display: flex;\n  justify-content: flex-end;\n  gap: 8px;\n  margin-top: 10px;\n}\n.ab-details-card {\n  border: 1px solid var(--ab-line);\n  border-radius: 12px;\n  background: var(--ab-card-2);\n  overflow: hidden;\n  margin-top: 10px;\n}\n.ab-details-summary {\n  list-style: none;\n  cursor: pointer;\n  padding: 10px 14px;\n  font-size: 12.5px;\n  font-weight: 620;\n  color: var(--ab-deep);\n  user-select: none;\n}\n.ab-details-summary::-webkit-details-marker {\n  display: none;\n}\n.ab-local-panel .ab-row .ab-sel-pop {\n  max-width: min(410px, 85cqi);\n}\n.ab-local-meta {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px 10px;\n  padding: 4px 0 10px;\n  font-size: 12px;\n  color: var(--ab-sub);\n}\n.ab-local-subpanel {\n  margin: 4px 0 10px;\n  padding: 2px 14px;\n  border-radius: 11px;\n  background: color-mix(in srgb, var(--ab-card-2) 55%, transparent);\n  border: 1px solid var(--ab-line);\n}\n.ab-local-lora {\n  margin: 8px 0 10px;\n  background: color-mix(in srgb, var(--ab-card-2) 45%, transparent);\n}\n.ab-local-lora-summary {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  color: var(--ab-text);\n  font-weight: 580;\n  transition: background var(--ab-quick) var(--ab-ease);\n}\n.ab-local-lora-summary:hover {\n  background: var(--ab-hover);\n}\n.ab-local-lora-body {\n  padding: 2px 14px 10px;\n  border-top: 1px solid var(--ab-line);\n}\n.ab-input.ab-local-steps-input {\n  width: 196px;\n  max-width: 100%;\n}\n.ab-input.ab-local-wide-input {\n  width: 340px;\n  max-width: 100%;\n}\n.ab-note.ab-local-notice {\n  margin: 8px 0 6px;\n}\n.ab-row {\n  display: flex;\n  align-items: center;\n  gap: 6px clamp(12px, 2cqi, 24px);\n  min-height: 38px;\n  padding: 10px 0;\n  border-top: 1px solid color-mix(in srgb, var(--ab-line) 76%, transparent);\n  overflow-wrap: anywhere;\n}\n.ab-row:first-child {\n  border-top: 0;\n}\n.ab-row > .ab-label {\n  flex: 1 1 0;\n  min-width: 0;\n  line-height: 1.45;\n}\n.ab-row > .ab-label > b,\n.ab-label b {\n  display: block;\n  color: var(--ab-text);\n  font-weight: 600;\n  font-size: 13.5px;\n}\n.ab-row > .ab-label > small,\n.ab-label small,\n.ab-sub-text {\n  display: block;\n  color: var(--ab-sub);\n  font-size: 12px;\n  line-height: 1.5;\n  margin-top: 2px;\n}\n.ab-row > .ab-ctl,\n.ab-ctl {\n  display: flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 6px;\n  flex-wrap: wrap;\n  min-width: 0;\n  max-width: 50%;\n}\n.ab-row.ab-block {\n  flex-direction: column;\n  align-items: stretch;\n  gap: 8px;\n}\n.ab-row.ab-block > .ab-label {\n  max-width: none;\n}\n.ab-row.ab-block > .ab-ctl {\n  max-width: none;\n  justify-content: flex-start;\n  flex: auto;\n}\n.ab-row > .ab-ctl:empty {\n  display: none;\n}\n.ab-row > .ab-ctl > * {\n  min-width: 0;\n  max-width: 100%;\n}\n.ab-row:has(> .ab-ctl .ab-range) > .ab-ctl {\n  flex: 0 1 min(46%, 350px);\n}\n.ab-row:has(> .ab-ctl textarea, > .ab-ctl .ab-choices) {\n  flex-direction: column;\n  align-items: stretch;\n}\n.ab-row:has(> .ab-ctl textarea, > .ab-ctl .ab-choices) > .ab-ctl {\n  max-width: none;\n  justify-content: flex-start;\n  flex: auto;\n}\n.ab-row input:not([type=checkbox], [type=range]),\n.ab-row .ab-sel-btn {\n  min-height: 32px;\n}\n.ab-row .ab-sel {\n  width: 230px;\n  min-width: 0;\n}\n.ab-row .ab-sel-pop {\n  inset-inline: auto 0;\n  width: max-content;\n  max-width: min(320px, 85cqi);\n  box-sizing: border-box;\n}\n.ab-row .ab-sel-opt {\n  white-space: normal;\n}\n.ab-row-err {\n  grid-column: 1/-1;\n  color: var(--ab-err);\n  font-size: 12px;\n  margin-top: 2px;\n}\n.ab-row-error .ab-label b {\n  color: var(--ab-err);\n}\n.ab-grid {\n  display: grid;\n  gap: 14px;\n}\n.ab-grid > * {\n  min-width: 0;\n}\n.ab-g2 {\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));\n  align-items: start;\n}\n.ab-flex {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.ab-wrap {\n  flex-wrap: wrap;\n}\n.ab-between {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n}\n.ab-right {\n  text-align: right;\n}\n.ab-flex-1 {\n  flex: 1;\n  min-width: 0;\n}\n.ab-w-full {\n  width: 100%;\n  min-width: 0;\n}\n.ab-nowrap {\n  white-space: nowrap;\n}\n.ab-spacer {\n  height: 12px;\n  flex: 1;\n}\n.ab-gap-0 {\n  gap: 0;\n}\n.ab-gap-1 {\n  gap: 6px;\n}\n.ab-gap-2 {\n  gap: 8px;\n}\n.ab-gap-3 {\n  gap: 12px;\n}\n.ab-mt-1 {\n  margin-top: 4px;\n}\n.ab-mt-2 {\n  margin-top: 8px;\n}\n.ab-mt-3 {\n  margin-top: 12px;\n}\n.ab-mt-4 {\n  margin-top: 16px;\n}\n.ab-mb-1 {\n  margin-bottom: 4px;\n}\n.ab-mb-2 {\n  margin-bottom: 8px;\n}\n.ab-mb-3 {\n  margin-bottom: 12px;\n}\n.ab-ml-1 {\n  margin-left: 6px;\n}\n.ab-ml-2 {\n  margin-left: 8px;\n}\n.ab-my-2 {\n  margin-block: 8px;\n}\n.ab-my-3 {\n  margin-block: 12px;\n}\n.ab-muted {\n  color: var(--ab-sub);\n}\n.ab-small {\n  font-size: 12px;\n}\n.ab-ok-text {\n  color: var(--ab-ok);\n}\n.ab-warn-text {\n  color: var(--ab-warn);\n}\n.ab-err-text {\n  color: var(--ab-err);\n}\n.ab-sub-text {\n  color: var(--ab-sub);\n}\n.ab-section-title {\n  margin: 18px 2px 8px;\n  font-size: 11.5px;\n  font-weight: 620;\n  color: var(--ab-dim);\n  letter-spacing: .05em;\n}\n.ab-switch-row {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n}\n.ab-tab-hint {\n  margin: 8px 0;\n}\n.ab-dot {\n  display: inline-block;\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  background: var(--ab-dim);\n  flex: none;\n}\n.ab-dot.ok {\n  background: var(--ab-ok);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ab-ok) 20%, transparent);\n}\n.ab-dot.warn {\n  background: var(--ab-warn);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ab-warn) 20%, transparent);\n}\n.ab-dot.err {\n  background: var(--ab-err);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ab-err) 20%, transparent);\n}\n.ab-input,\n.ab-textarea {\n  width: 100%;\n  border: 1px solid var(--ab-line-2);\n  border-radius: 9px;\n  padding: 7px 11px;\n  background: var(--ab-bg);\n  color: var(--ab-text);\n  font: inherit;\n  font-size: 13px;\n  outline: none;\n  min-width: 0;\n  box-sizing: border-box;\n  transition:\n    border-color var(--ab-quick) var(--ab-ease),\n    box-shadow var(--ab-quick) var(--ab-ease),\n    background var(--ab-quick) var(--ab-ease);\n}\ninput.ab-input:not([type=checkbox], [type=range]) {\n  min-height: 34px;\n}\ntextarea.ab-input {\n  height: auto;\n  min-height: 84px;\n  resize: vertical;\n}\n.ab-input.sm {\n  width: 84px;\n}\n.ab-input.wide {\n  width: 100%;\n}\n.ab-input:hover,\n.ab-textarea:hover {\n  border-color: var(--ab-sky);\n}\n.ab-input:focus,\n.ab-input:focus-visible,\n.ab-textarea:focus,\n.ab-textarea:focus-visible {\n  border-color: var(--ab-sea);\n  background: var(--ab-card);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ab-sea) 16%, transparent);\n  outline: none;\n}\n.ab-input:disabled,\n.ab-textarea:disabled {\n  opacity: .55;\n  cursor: not-allowed;\n}\n.ab-input-xs {\n  width: 120px;\n  max-width: 100%;\n}\n.ab-input-sm {\n  width: 160px;\n  max-width: 100%;\n}\n.ab-input-mid {\n  max-width: 180px;\n}\n.ab-input-md {\n  width: 280px;\n  max-width: 100%;\n}\n.ab-grow-sm {\n  flex: 1 1 160px;\n  min-width: 0;\n}\n.ab-grow-wide {\n  flex: 1 1 260px;\n  min-width: 0;\n}\n.ab-textarea {\n  min-height: 84px;\n  resize: vertical;\n}\n.ab-textarea-sm {\n  min-height: 64px;\n}\n.ab-textarea-mono {\n  font-family: var(--dsh-font-family-code,ui-monospace,Consolas,monospace);\n  font-size: 12.5px;\n  line-height: 1.5;\n}\n.ab-listarea-input {\n  min-height: 60px;\n}\n.ab-field {\n  display: grid;\n  gap: 5px;\n  min-width: 0;\n}\n.ab-field label {\n  font-size: 12.5px;\n  font-weight: 580;\n  color: var(--ab-text);\n}\n.ab-field-hint {\n  font-size: 12px;\n  color: var(--ab-dim);\n}\n.ab-field-error {\n  display: none;\n  font-size: 12px;\n  color: var(--ab-err);\n}\n.ab-field.bad .ab-field-error,\n.ab-field:has(input:user-invalid) .ab-field-error,\n.ab-field:has(textarea:user-invalid) .ab-field-error {\n  display: block;\n}\n.ab-field.bad .ab-input,\n.ab-field.bad .ab-textarea,\n.ab-field:has(:user-invalid) .ab-input,\n.ab-field:has(:user-invalid) .ab-textarea,\n.ab-input.bad,\n.ab-input[aria-invalid=true] {\n  border-color: var(--ab-err);\n}\n.ab-fieldset {\n  border: 0;\n  margin: 0;\n  padding: 0;\n  min-width: 0;\n}\n.ab-savebar {\n  position: sticky;\n  bottom: 16px;\n  margin: 18px auto 0;\n  max-width: 600px;\n  width: fit-content;\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 7px 10px 7px 15px;\n  border-radius: 999px;\n  background: color-mix(in srgb, var(--ab-card) 94%, transparent);\n  border: 1px solid color-mix(in srgb, var(--ab-sea) 44%, var(--ab-line));\n  box-shadow: var(--ab-shadow-lg), var(--ab-rim);\n  z-index: 20;\n  backdrop-filter: blur(18px) saturate(165%);\n  -webkit-backdrop-filter: blur(18px) saturate(165%);\n}\n.ab-savebar.saved {\n  border-color: color-mix(in srgb, var(--ab-ok) 42%, var(--ab-line));\n  padding: 8px 16px;\n}\n.ab-savebar-dot {\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  flex: none;\n  background: var(--ab-unsaved);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ab-unsaved) 24%, transparent);\n}\n.ab-savebar-dot.ok {\n  background: var(--ab-ok);\n  box-shadow: 0 0 0 3px color-mix(in srgb, var(--ab-ok) 22%, transparent);\n}\n.ab-savebar .msg {\n  font-size: 13px;\n  color: var(--ab-text);\n  font-weight: 580;\n  white-space: nowrap;\n}\n.ab-savebar.saved .msg {\n  color: var(--ab-ok);\n}\n.ab-range {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  width: min(100%, 320px);\n  max-width: 440px;\n}\n.ab-range input[type=range] {\n  flex: 1;\n  min-width: 0;\n  accent-color: var(--ab-sea);\n  cursor: pointer;\n  height: 4px;\n}\n.ab-range .val {\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--ab-deep);\n  font-variant-numeric: tabular-nums;\n  padding: 1px 9px;\n  border-radius: 999px;\n  background: var(--ab-foam);\n  text-align: right;\n  white-space: nowrap;\n  flex: none;\n}\n.ab-progress {\n  height: 6px;\n  border-radius: 999px;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  overflow: hidden;\n  flex: 1 1 140px;\n  min-width: 110px;\n}\n.ab-progress > i {\n  display: block;\n  height: 100%;\n  border-radius: 999px;\n  background:\n    linear-gradient(\n      90deg,\n      var(--ab-sky),\n      var(--ab-sea));\n  transition: width .25s var(--ab-ease);\n}\n.ab-progress.warn > i {\n  background: var(--ab-warn);\n}\n.ab-mood {\n  height: 10px;\n  border-radius: 999px;\n  background: var(--ab-card-2);\n  overflow: hidden;\n  border: 1px solid var(--ab-line);\n}\n.ab-mood > i {\n  display: block;\n  height: 100%;\n  border-radius: 999px;\n  background:\n    linear-gradient(\n      90deg,\n      var(--ab-sky),\n      var(--ab-sea));\n}\n.ab-badge {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  padding: 1px 7px;\n  border-radius: 999px;\n  font-size: 10.5px;\n  font-weight: 560;\n  background: var(--ab-sea);\n  color: var(--ab-on-accent);\n  white-space: nowrap;\n}\n.ab-badge.ok {\n  background: var(--ab-ok);\n  color: var(--ab-on-accent);\n}\n.ab-badge.dim {\n  background: var(--ab-card-2);\n  color: var(--ab-sub);\n  border: 1px solid var(--ab-line);\n}\n.ab-badge.warn {\n  background: var(--ab-warn-bg);\n  color: var(--ab-warn-text);\n  border: 1px solid var(--ab-warn-line);\n}\n.ab-badge.err {\n  background: color-mix(in srgb, var(--ab-err) 11%, transparent);\n  color: var(--ab-err);\n  border: 1px solid color-mix(in srgb, var(--ab-err) 32%, transparent);\n}\n.ab-badge.mine {\n  background: var(--ab-deep);\n  color: var(--ab-on-accent);\n}\n.ab-badge.accent {\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  border: 1px solid color-mix(in srgb, var(--ab-sea) 28%, transparent);\n}\n.ab-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 3px 10px;\n  border-radius: 999px;\n  font-size: 12px;\n  font-weight: 540;\n  background: var(--ab-card);\n  border: 1px solid var(--ab-line);\n  color: var(--ab-sub);\n  box-shadow: 0 1px 1px var(--ab-ink-shadow);\n}\n.ab-pill button,\n.ab-chip button {\n  border: 0;\n  background: transparent;\n  color: var(--ab-dim);\n  cursor: pointer;\n  padding: 0 2px;\n  font-size: 13px;\n  line-height: 1;\n}\n.ab-pill button:hover,\n.ab-chip button:hover {\n  color: var(--ab-err);\n}\n.ab-seg {\n  display: inline-flex;\n  flex-wrap: wrap;\n  gap: 3px;\n  padding: 3px;\n  border-radius: 10px;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n}\n.ab-seg.off {\n  opacity: .45;\n}\n.ab-seg.off button {\n  cursor: not-allowed;\n}\n.ab-seg button {\n  padding: 5px 12px;\n  border-radius: 7px;\n  border: 0;\n  background: transparent;\n  color: var(--ab-sub);\n  cursor: pointer;\n  font-size: 12.5px;\n  font-weight: 540;\n  white-space: nowrap;\n  transition:\n    background var(--ab-quick) var(--ab-ease),\n    color var(--ab-quick) var(--ab-ease),\n    box-shadow var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\n.ab-seg button:hover {\n  color: var(--ab-text);\n}\n.ab-seg button:active:not(:disabled) {\n  transform: scale(.97);\n}\n.ab-seg button.on {\n  background: var(--ab-card);\n  color: var(--ab-text);\n  font-weight: 620;\n  box-shadow: 0 1px 2px var(--ab-ink-shadow), inset 0 0 0 1px var(--ab-line);\n}\n.ab-hub {\n  display: grid;\n  gap: 16px;\n  min-width: 0;\n}\n.ab-hub-tabs {\n  display: flex;\n  flex-wrap: nowrap;\n  align-items: center;\n  gap: 4px;\n  padding: 4px;\n  border-radius: 12px;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  overflow-x: auto;\n  scrollbar-width: none;\n  width: fit-content;\n  max-width: 100%;\n  scroll-snap-type: inline proximity;\n}\n.ab-hub-tabs::-webkit-scrollbar {\n  display: none;\n}\n.ab-hub-tab {\n  position: relative;\n  flex: none;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  min-height: 32px;\n  padding: 6px 14px;\n  border-radius: 8px;\n  border: 1px solid transparent;\n  background: transparent;\n  color: var(--ab-sub);\n  cursor: pointer;\n  font-size: 13px;\n  font-weight: 560;\n  white-space: nowrap;\n  scroll-snap-align: start;\n  transition:\n    background var(--ab-quick) var(--ab-ease),\n    color var(--ab-quick) var(--ab-ease),\n    border-color var(--ab-quick) var(--ab-ease),\n    box-shadow var(--ab-quick) var(--ab-ease);\n}\n.ab-hub-tab:hover {\n  color: var(--ab-text);\n  background: color-mix(in srgb, var(--ab-card) 55%, transparent);\n}\n.ab-hub-tab[aria-selected=true] {\n  background: var(--ab-card);\n  color: var(--ab-text);\n  border-color: var(--ab-line);\n  box-shadow: 0 1px 2px var(--ab-ink-shadow);\n}\n.ab-hub-tab[aria-selected=true]::after {\n  content: "";\n  position: absolute;\n  inset: auto 12px 2px;\n  border-block-end: 2px solid var(--ab-sea);\n  border-radius: 999px;\n}\n.ab-hub-panel {\n  min-width: 0;\n}\n.ab-chip {\n  border: 1px dashed var(--ab-line-2);\n  background: transparent;\n  color: var(--ab-sub);\n  border-radius: 999px;\n  padding: 3px 12px;\n  font: inherit;\n  font-size: 12px;\n  cursor: pointer;\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  white-space: nowrap;\n  flex-shrink: 0;\n  transition:\n    border-color 120ms ease,\n    color 120ms ease,\n    background-color 120ms ease,\n    transform 100ms var(--ab-ease);\n}\n.ab-chip:hover {\n  border-color: var(--ab-sea);\n  color: var(--ab-deep);\n  background: var(--ab-foam);\n}\n.ab-chip:active {\n  transform: scale(.97);\n}\n.ab-chip.solid {\n  border-style: solid;\n}\n.ab-chip.on {\n  border-style: solid;\n  border-color: var(--ab-sea);\n  background: var(--ab-foam-2);\n  color: var(--ab-deep);\n  font-weight: 600;\n}\n.ab-chip .n {\n  margin-inline-start: 4px;\n  font-size: 11px;\n  font-variant-numeric: tabular-nums;\n  color: var(--ab-dim);\n  font-weight: 400;\n}\n.ab-note {\n  padding: 11px 14px;\n  border-radius: 11px;\n  font-size: 13px;\n  line-height: 1.5;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  color: var(--ab-sub);\n}\n.ab-note.warn {\n  background: var(--ab-warn-bg);\n  border-color: var(--ab-warn-line);\n  color: var(--ab-warn-text);\n}\n.ab-note.err {\n  background: color-mix(in srgb, var(--ab-err) 10%, var(--ab-card));\n  border-color: color-mix(in srgb, var(--ab-err) 30%, transparent);\n  color: var(--ab-err);\n}\n.ab-note.accent {\n  background: var(--ab-foam);\n  border-color: color-mix(in srgb, var(--ab-sea) 28%, transparent);\n  color: var(--ab-deep);\n}\n.ab-kbd {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  padding: 2px 6px;\n  border-radius: 6px;\n  font-family: var(--dsh-font-family-code,monospace);\n  font-size: 11px;\n  font-weight: 600;\n  line-height: 1.25;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line-2);\n  color: var(--ab-dim);\n  white-space: nowrap;\n}\n.ab-sel {\n  position: relative;\n  display: inline-block;\n  min-width: 200px;\n  max-width: 100%;\n}\n.ab-sel-btn {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 6px 10px;\n  border-radius: 9px;\n  border: 1px solid var(--ab-line-2);\n  background: var(--ab-card);\n  color: var(--ab-text);\n  cursor: pointer;\n  font: inherit;\n  font-size: 13px;\n  text-align: left;\n  box-shadow: 0 1px 2px var(--ab-ink-shadow);\n  transition: border-color 120ms ease, box-shadow 120ms ease;\n}\n.ab-sel-btn:hover {\n  border-color: var(--ab-sky);\n}\n.ab-sel-btn:focus-visible,\n.ab-sel.open .ab-sel-btn {\n  outline: none;\n  border-color: var(--ab-sea);\n  box-shadow: 0 0 0 3px var(--ab-foam-2);\n}\n.ab-sel-btn .v {\n  flex: 1;\n  min-width: 0;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.ab-sel-btn .chev {\n  flex: none;\n  color: var(--ab-dim);\n  transition: transform var(--ab-quick) var(--ab-ease);\n}\n.ab-sel.open .chev {\n  transform: rotate(180deg);\n}\n.ab-sel-pop {\n  position: absolute;\n  left: 0;\n  top: calc(100% + 6px);\n  min-width: 100%;\n  max-height: 300px;\n  overflow: auto;\n  padding: 5px;\n  border-radius: 12px;\n  background: color-mix(in srgb, var(--ab-card) 99%, transparent);\n  border: 1px solid var(--ab-line-2);\n  box-shadow: var(--ab-shadow-lg), var(--ab-rim);\n  z-index: 40;\n  transform-origin: top left;\n}\n.ab-sel-group {\n  padding: 6px 10px 2px;\n  font-size: 11px;\n  color: var(--ab-dim);\n  letter-spacing: .04em;\n}\n.ab-sel-opt {\n  display: flex;\n  align-items: flex-start;\n  gap: 8px;\n  padding: 7px 10px;\n  border-radius: 8px;\n  cursor: pointer;\n  color: var(--ab-text);\n  white-space: nowrap;\n}\n.ab-sel-opt .ck {\n  width: 14px;\n  flex: none;\n  color: var(--ab-sea);\n  font-weight: 700;\n}\n.ab-sel-opt .tx {\n  flex: 1;\n  min-width: 0;\n}\n.ab-sel-opt .ds {\n  display: block;\n  font-size: 11.5px;\n  color: var(--ab-dim);\n  margin-top: 1px;\n  white-space: normal;\n}\n.ab-sel-opt.act,\n.ab-sel-opt:hover {\n  background: var(--ab-hover);\n}\n.ab-sel-opt.on {\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  font-weight: 560;\n}\n.ab-model-box {\n  margin-top: 6px;\n}\n.ab-model-bar {\n  gap: 6px;\n}\n.ab-model-filter {\n  flex: 1 1 160px;\n  min-width: 120px;\n}\n.ab-model-list {\n  max-height: 220px;\n  overflow-y: auto;\n  margin-top: 6px;\n  padding: 4px;\n  border: 1px solid var(--ab-line);\n  border-radius: 10px;\n  background: var(--ab-card);\n}\n.ab-model-opt {\n  display: block;\n  width: 100%;\n  border: 0;\n  border-radius: 7px;\n  text-align: left;\n  padding: 6px 10px;\n  cursor: pointer;\n  font: inherit;\n  font-size: 12.5px;\n  word-break: break-all;\n  background: transparent;\n  color: var(--ab-text);\n}\n.ab-model-opt:hover {\n  background: var(--ab-hover);\n}\n.ab-model-opt.on {\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  font-weight: 600;\n}\n.ab-model-empty {\n  padding: 8px;\n  color: var(--ab-dim);\n  font-size: 12.5px;\n}\n.ab-choices {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));\n  gap: 8px;\n  width: 100%;\n}\n.ab-choice {\n  border: 1px solid var(--ab-line-2);\n  border-radius: 12px;\n  padding: 11px 13px;\n  background: var(--ab-card);\n  cursor: pointer;\n  text-align: left;\n  font: inherit;\n  color: var(--ab-text);\n  transition:\n    border-color 120ms ease,\n    box-shadow 120ms ease,\n    transform 100ms var(--ab-ease);\n}\n.ab-choice:hover {\n  border-color: var(--ab-sky);\n}\n.ab-choice:active {\n  transform: scale(.985);\n}\n.ab-choice.on {\n  border-color: var(--ab-sea);\n  box-shadow: 0 0 0 2.5px var(--ab-foam-2);\n  background: color-mix(in srgb, var(--ab-foam) 78%, var(--ab-card));\n}\n.ab-choice b {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  font-weight: 620;\n}\n.ab-choice.on b {\n  color: var(--ab-deep);\n}\n.ab-choice small {\n  display: block;\n  color: var(--ab-dim);\n  font-size: 11.5px;\n  margin-top: 3px;\n  line-height: 1.45;\n}\n.ab-row .ab-choices {\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 125px), 1fr));\n  gap: 6px;\n}\n.ab-row .ab-choice {\n  padding: 6px 9px;\n  border-radius: 8px;\n}\n.ab-row .ab-choice small {\n  margin-top: 1px;\n}\n.ab-checkrow {\n  display: block;\n  padding: 4px 2px;\n  cursor: pointer;\n}\n.ab-checkline {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 13px;\n  color: var(--ab-text);\n  cursor: pointer;\n}\n.ab-checkline input {\n  accent-color: var(--ab-sea);\n  width: 15px;\n  height: 15px;\n}\n.ab-list {\n  display: flex;\n  flex-direction: column;\n}\n.ab-li {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 7px 16px;\n  align-items: flex-start;\n  padding: 11px 0;\n  border-top: 1px solid color-mix(in srgb, var(--ab-line) 76%, transparent);\n}\n.ab-li:first-child {\n  border-top: 0;\n}\n.ab-li .meta {\n  flex: 0 1 12em;\n  color: var(--ab-dim);\n  font-size: 11.5px;\n  font-variant-numeric: tabular-nums;\n  overflow-wrap: anywhere;\n}\n.ab-li .body {\n  flex: 1 1 16rem;\n  min-width: 0;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n}\n.ab-li > .ab-flex {\n  flex: 0 1 auto;\n  flex-wrap: wrap;\n  max-width: 100%;\n}\n.ab-kv {\n  display: grid;\n  grid-template-columns: auto 1fr;\n  gap: 6px 14px;\n  font-size: 12.5px;\n}\n.ab-kv span:nth-child(odd),\n.ab-kv dt {\n  color: var(--ab-sub);\n}\n.ab-kv dd {\n  margin: 0;\n  color: var(--ab-text);\n  word-break: break-word;\n}\n.ab-empty {\n  padding: 28px 14px;\n  text-align: center;\n  color: var(--ab-dim);\n  display: grid;\n  justify-items: center;\n  gap: 6px;\n  border: 1px dashed var(--ab-line);\n  border-radius: 12px;\n  background: color-mix(in srgb, var(--ab-card-2) 45%, transparent);\n}\n.ab-empty .big {\n  font-size: 26px;\n  line-height: 1;\n  margin-bottom: 2px;\n}\n.ab-empty .ab-icon,\n.ab-empty .ab-col-icon {\n  width: 34px;\n  height: 34px;\n  color: var(--ab-dim);\n}\n.ab-empty-title {\n  font-size: 13.5px;\n  font-weight: 640;\n  color: var(--ab-text);\n}\n.ab-empty-desc {\n  max-width: 52ch;\n  font-size: 12.5px;\n  color: var(--ab-sub);\n  margin: 0;\n  line-height: 1.65;\n  text-wrap: pretty;\n}\n.ab-empty-actions {\n  display: flex;\n  gap: 8px;\n  flex-wrap: wrap;\n  justify-content: center;\n  margin-top: 6px;\n}\n.ab-errorblock {\n  display: grid;\n  gap: 6px;\n  padding: 14px 16px;\n  border-radius: 12px;\n  border: 1px solid color-mix(in srgb, var(--ab-err) 55%, var(--ab-line));\n  background: color-mix(in srgb, var(--ab-err) 5%, var(--ab-card));\n  color: var(--ab-text);\n}\n.ab-errorblock b {\n  color: var(--ab-err);\n}\n.ab-errorblock p {\n  margin: 0;\n  color: var(--ab-sub);\n  font-size: 12.5px;\n  line-height: 1.6;\n  overflow-wrap: anywhere;\n}\n.ab-errorblock small {\n  color: var(--ab-dim);\n  font-size: 12px;\n}\n.ab-errorblock-actions {\n  display: flex;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-top: 2px;\n}\n.ab-drop {\n  border: 2px dashed var(--ab-line-2);\n  border-radius: 12px;\n  padding: 20px 16px;\n  text-align: center;\n  background: var(--ab-card-2);\n  color: var(--ab-sub);\n  cursor: pointer;\n  transition: border-color 140ms ease, background-color 140ms ease;\n}\n.ab-drop:hover,\n.ab-drop:focus-visible {\n  border-color: var(--ab-sky);\n  outline: none;\n}\n.ab-drop.over {\n  border-color: var(--ab-sea);\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n}\n.ab-hidden-input {\n  display: none;\n}\n.ab-file-btn {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 6px;\n  height: 30px;\n  padding: 0 11px;\n  border-radius: 9px;\n  border: 1px solid var(--ab-line-2);\n  background: var(--ab-card-2);\n  color: var(--ab-text);\n  font: 600 12px/1 inherit;\n  cursor: pointer;\n}\n.ab-file-btn:hover {\n  border-color: var(--ab-sea);\n}\n.ab-img-preview {\n  width: 240px;\n  max-width: 100%;\n  border-radius: 10px;\n  border: 1px solid var(--ab-line);\n  display: block;\n}\n.ab-col-icon {\n  width: 24px;\n}\n.ab-audio-ctl {\n  height: 32px;\n  max-width: 100%;\n}\n.ab-confirm {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\ndialog.ab-confirm-sheet {\n  max-width: min(440px, 92vw);\n  width: 100%;\n  margin: auto;\n  padding: 18px 20px;\n  box-sizing: border-box;\n  border: 1px solid var(--ab-line-2);\n  border-radius: 16px;\n  background: var(--ab-card);\n  color: var(--ab-text);\n  box-shadow: var(--ab-shadow-lg), var(--ab-rim);\n}\ndialog.ab-confirm-sheet[open] {\n  display: grid;\n  gap: 8px;\n}\ndialog.ab-confirm-sheet:modal {\n  overscroll-behavior: contain;\n}\ndialog.ab-confirm-sheet::backdrop {\n  overflow: hidden;\n  overscroll-behavior: contain;\n  background: color-mix(in srgb, var(--ab-bg) 42%, var(--ab-ink-shadow));\n  backdrop-filter: blur(7px);\n}\ndialog.ab-restart-dialog {\n  max-width: min(440px, 92vw);\n  width: 100%;\n  margin: auto;\n  padding: 20px 22px;\n  box-sizing: border-box;\n  border: 1px solid var(--ab-line-2);\n  border-radius: 16px;\n  background: var(--ab-card);\n  color: var(--ab-text);\n  box-shadow: var(--ab-shadow-lg), var(--ab-rim);\n}\ndialog.ab-restart-dialog[open] {\n  display: grid;\n  gap: 10px;\n}\ndialog.ab-restart-dialog:modal {\n  overscroll-behavior: contain;\n}\ndialog.ab-restart-dialog::backdrop {\n  overflow: hidden;\n  overscroll-behavior: contain;\n  background: color-mix(in srgb, var(--ab-bg) 42%, var(--ab-ink-shadow));\n  backdrop-filter: blur(7px);\n}\n.ab-restart-title {\n  margin: 0;\n  font-size: 16px;\n  font-weight: 680;\n  line-height: 1.4;\n  color: var(--ab-text);\n}\n.ab-restart-desc {\n  margin: 0;\n  font-size: 13.5px;\n  line-height: 1.55;\n  color: var(--ab-text);\n}\n.ab-restart-tip {\n  margin: 0 0 6px;\n  font-size: 13.5px;\n  font-weight: 620;\n  line-height: 1.55;\n  color: var(--ab-sea);\n}\n.ab-restart-actions {\n  display: flex;\n  justify-content: flex-end;\n  gap: 8px;\n}\n@starting-style {\n  dialog.ab-confirm-sheet[open] {\n    opacity: 0;\n    transform: scale(.97);\n  }\n}\n@media (prefers-reduced-motion: no-preference) {\n  dialog.ab-confirm-sheet[open] {\n    transition: opacity var(--ab-quick) var(--ab-ease), transform var(--ab-quick) var(--ab-ease);\n  }\n}\n.ab-confirm-open {\n  display: grid;\n  gap: 6px;\n  padding: 10px 12px;\n  border: 1px solid color-mix(in srgb, var(--ab-err) 55%, var(--ab-line));\n  border-radius: 10px;\n  background: var(--ab-card-2);\n}\n.ab-confirm-open b {\n  font-size: 12.5px;\n  color: var(--ab-text);\n}\n.ab-confirm-open small {\n  color: var(--ab-sub);\n  font-size: 12px;\n  line-height: 1.55;\n}\n.ab-confirm-title {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 670;\n  line-height: 1.45;\n  color: var(--ab-text);\n  white-space: pre-wrap;\n}\n.ab-confirm-sheet small {\n  color: var(--ab-sub);\n  font-size: 12.5px;\n  line-height: 1.6;\n  white-space: pre-wrap;\n}\n.ab-confirm-actions {\n  display: flex;\n  justify-content: flex-end;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-top: 4px;\n}\n.ab-confirm-focus {\n  display: inline-flex;\n  border-radius: 9px;\n}\n.ab-confirm-focus:focus-visible {\n  outline: 2px solid var(--ab-sky);\n  outline-offset: 2px;\n}\n.ab-toaster {\n  position: fixed;\n  right: 20px;\n  bottom: 20px;\n  z-index: 70;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  max-width: min(360px, calc(100vw - 32px));\n  pointer-events: none;\n}\n.ab-toaster > div {\n  pointer-events: auto;\n  padding: 10px 14px;\n  border-radius: 12px;\n  font-size: 13px;\n  font-weight: 540;\n  background: var(--ab-card);\n  border: 1px solid var(--ab-line-2);\n  color: var(--ab-text);\n  box-shadow: 0 12px 32px var(--ab-ink-shadow-2);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n}\nbody[data-ds-dark-theme] .ab-toaster > div {\n  background: var(--ab-text);\n  color: var(--ab-bg);\n  border-color: color-mix(in srgb, var(--ab-bg) 16%, transparent);\n}\n.ab-toaster > div.ok {\n  border-color: color-mix(in srgb, var(--ab-ok) 48%, var(--ab-line));\n  color: var(--ab-ok);\n}\n.ab-toaster > div.err {\n  border-color: color-mix(in srgb, var(--ab-err) 48%, var(--ab-line));\n  color: var(--ab-err);\n}\n.ab-table {\n  width: 100%;\n  border-collapse: collapse;\n  font-size: 12.5px;\n}\n.ab-table th,\n.ab-table td {\n  padding: 7px 8px;\n  border-bottom: 1px solid color-mix(in srgb, var(--ab-line) 76%, transparent);\n  text-align: left;\n}\n.ab-table th {\n  color: var(--ab-sub);\n  font-weight: 560;\n  border-bottom: 1px solid var(--ab-line);\n  font-size: 12px;\n  letter-spacing: .02em;\n}\n.ab-table tr:hover td {\n  background: var(--ab-hover);\n}\n.ab-table.num th:not(:first-child),\n.ab-table.num td:not(:first-child) {\n  text-align: right;\n  font-variant-numeric: tabular-nums;\n}\n.ab-table.num .money {\n  font-weight: 600;\n  color: var(--ab-deep);\n}\n.ab-table.num tbody tr:last-child td {\n  border-bottom: 0;\n}\n.ab-scroll-table {\n  overflow-x: auto;\n  max-width: 100%;\n}\n.ab-scroll-sm {\n  max-height: 220px;\n  overflow: auto;\n}\n.ab-scroll-md {\n  max-height: 340px;\n  overflow: auto;\n}\n.ab-code,\n.ab-code-path {\n  font-family: var(--dsh-font-family-code,ui-monospace,Consolas,monospace);\n  font-size: 11.5px;\n  padding: 6px 10px;\n  border-radius: 8px;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  color: var(--ab-text);\n  word-break: break-all;\n  margin: 6px 0 0;\n  white-space: pre-wrap;\n}\n.ab-code-path {\n  flex: 1;\n  min-width: 0;\n  margin: 0;\n}\n.ab-pre-wrap {\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  margin: 0;\n}\n.ab-pre-scroll {\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n  max-height: 360px;\n  overflow: auto;\n  margin: 0;\n  font-family: var(--dsh-font-family-code,ui-monospace,Consolas,monospace);\n  font-size: 12px;\n  line-height: 1.55;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  border-radius: 10px;\n  padding: 10px 12px;\n}\n.ab-prose-hint {\n  line-height: 1.75;\n  color: var(--ab-sub);\n  font-size: 13px;\n}\n.ab-link {\n  border: 0;\n  background: none;\n  padding: 0;\n  margin: 0;\n  color: var(--ab-sea);\n  font: inherit;\n  cursor: pointer;\n  text-decoration: none;\n}\n.ab-link:hover {\n  text-decoration: underline;\n}\n.ab-link-btn {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 4px 10px;\n  border-radius: 8px;\n  border: 1px solid var(--ab-line-2);\n  color: var(--ab-text);\n  text-decoration: none;\n  font-size: 12px;\n  background: transparent;\n  cursor: pointer;\n}\n.ab-link-btn:hover {\n  background: var(--ab-hover);\n  border-color: var(--ab-sky);\n}\n.ab-link-url {\n  display: block;\n  word-break: break-all;\n  font-size: 12px;\n  color: var(--ab-sub);\n}\n.ab-block {\n  display: block;\n}\n.ab-clickable {\n  cursor: pointer;\n}\n.ab-danger,\n.ab-root button.ab-danger {\n  color: var(--ab-err);\n  border-color: color-mix(in srgb, var(--ab-err) 38%, var(--ab-line-2));\n}\n.ab-danger:hover:not(:disabled),\n.ab-root button.ab-danger:hover:not(:disabled) {\n  background: color-mix(in srgb, var(--ab-err) 8%, transparent);\n  border-color: color-mix(in srgb, var(--ab-err) 55%, var(--ab-line-2));\n}\n.ab-spin {\n  display: inline-block;\n  width: 12px;\n  height: 12px;\n  border: 2px solid currentColor;\n  border-right-color: transparent;\n  border-radius: 50%;\n  animation: ab-spin .7s linear infinite;\n  vertical-align: -2px;\n}\n@keyframes ab-spin {\n  to {\n    transform: rotate(360deg);\n  }\n}\n.ab-skel-rows,\n.ab-skel-card {\n  display: grid;\n  gap: 10px;\n  padding: 4px 0;\n}\n.ab-skel-card {\n  padding: 16px;\n  border: 1px solid var(--ab-line);\n  border-radius: var(--ab-radius);\n  background: var(--ab-card);\n}\n.ab-skel {\n  border-radius: 8px;\n  background:\n    linear-gradient(\n      90deg,\n      var(--ab-foam) 25%,\n      var(--ab-foam-2) 37%,\n      var(--ab-foam) 63%);\n  background-size: 400% 100%;\n  animation: ab-shimmer 1.5s ease-in-out infinite;\n}\n@keyframes ab-shimmer {\n  0% {\n    background-position: 100% 50%;\n  }\n  100% {\n    background-position: 0 50%;\n  }\n}\n.ab-skel-title {\n  height: 14px;\n  width: 38%;\n}\n.ab-skel-line {\n  height: 10px;\n  width: 100%;\n}\n.ab-skel-line.short {\n  width: 62%;\n}\n.ab-skel-avatar {\n  width: 38px;\n  height: 38px;\n  border-radius: 50%;\n}\n.ab-rail-skel {\n  display: grid;\n  gap: 10px;\n  padding: 6px 2px;\n  opacity: .6;\n}\n.ab-rail-skel .ab-skel-line {\n  height: 12px;\n}\n.ab-missing-page {\n  padding: 28px;\n  max-width: 720px;\n  margin: 0 auto;\n  line-height: 1.7;\n  color: var(--ab-text);\n}\n.ab-missing-page-err {\n  color: var(--ab-sub);\n  font-size: 13px;\n  word-break: break-word;\n}\n@container (max-width:640px) {\n  .ab-row {\n    flex-direction: column;\n    align-items: stretch;\n    gap: 8px;\n  }\n  .ab-row > .ab-ctl,\n  .ab-ctl {\n    max-width: none;\n    justify-content: flex-start;\n  }\n  .ab-input.ab-local-wide-input,\n  .ab-input.ab-local-steps-input {\n    width: 100%;\n  }\n  .ab-kv {\n    grid-template-columns: 1fr;\n    gap: 4px;\n  }\n  .ab-savebar {\n    left: 12px;\n    right: 12px;\n    width: auto;\n    max-width: none;\n    border-radius: 14px;\n    flex-wrap: wrap;\n    justify-content: space-between;\n  }\n}\n\n/* client/src/styles/pages.css */\n.ab-overview,\n.ab-now {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr);\n  gap: 16px;\n  min-width: 0;\n}\n.ab-hero-bar {\n  display: flex;\n  align-items: center;\n  gap: 16px;\n  padding: 18px 20px;\n  border-radius: 16px;\n  background:\n    linear-gradient(\n      135deg,\n      color-mix(in srgb, var(--ab-sea) 8%, var(--ab-card)),\n      var(--ab-card) 58%,\n      color-mix(in srgb, var(--ab-card-2) 55%, var(--ab-card)));\n  border: 1px solid var(--ab-line);\n  box-shadow: var(--ab-shadow), var(--ab-rim);\n}\n.ab-hero-portrait {\n  width: 56px;\n  height: 56px;\n  padding: 0;\n  border-radius: 15px;\n  border: 1px solid var(--ab-line-2);\n  flex: none;\n  background: var(--ab-card-2);\n  overflow: hidden;\n  cursor: pointer;\n  box-shadow: 0 2px 8px var(--ab-ink-shadow);\n  transition: transform var(--ab-quick) var(--ab-ease), border-color var(--ab-quick) var(--ab-ease);\n}\n.ab-hero-portrait:hover {\n  transform: translateY(-1px);\n  border-color: var(--ab-sea);\n}\n.ab-hero-portrait:active {\n  transform: scale(.96);\n}\n.ab-hero-portrait img {\n  width: 100%;\n  height: 100%;\n  object-fit: cover;\n  display: block;\n}\n.ab-hero-info {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n.ab-hero-status {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.ab-hero-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 2px 9px;\n  border-radius: 999px;\n  font-size: 12px;\n  font-weight: 580;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  color: var(--ab-text);\n}\n.ab-hero-info h1 {\n  margin: 0;\n  font-size: 21px;\n  line-height: 1.2;\n  font-weight: 720;\n  letter-spacing: -.025em;\n  color: var(--ab-text);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.ab-hero-chips {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-top: 2px;\n}\n.ab-hero-chip {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 2px 8px;\n  border-radius: 7px;\n  font-size: 12px;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  color: var(--ab-sub);\n}\n.ab-hero-chip strong {\n  color: var(--ab-text);\n  font-weight: 600;\n  font-family: var(--dsh-font-family-code,ui-monospace,Consolas,monospace);\n  font-size: 11.5px;\n}\n.ab-hero-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex: none;\n  flex-wrap: wrap;\n}\n.ab-hero-cta {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  height: 34px;\n  padding: 0 14px;\n  border-radius: 999px;\n  border: 0;\n  background: var(--ab-sea);\n  color: var(--ab-on-accent);\n  font-size: 13px;\n  font-weight: 600;\n  cursor: pointer;\n  white-space: nowrap;\n  flex: none;\n  box-shadow: 0 1px 2px var(--ab-ink-shadow);\n  transition: background var(--ab-quick) var(--ab-ease), transform var(--ab-quick) var(--ab-ease);\n}\n.ab-hero-cta .ab-icon {\n  width: 14px;\n  height: 14px;\n}\n.ab-hero-cta:hover {\n  background: var(--ab-deep);\n}\n.ab-hero-cta:active {\n  transform: scale(.97);\n}\n.ab-hero-cta-sub {\n  display: inline-flex;\n  align-items: center;\n  height: 34px;\n  padding: 0 13px;\n  border-radius: 999px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card);\n  color: var(--ab-text);\n  font-size: 13px;\n  font-weight: 560;\n  cursor: pointer;\n  white-space: nowrap;\n  flex: none;\n  transition:\n    border-color var(--ab-quick) var(--ab-ease),\n    background var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\n.ab-hero-cta-sub:hover {\n  border-color: var(--ab-line-2);\n  background: var(--ab-hover);\n}\n.ab-hero-cta-sub:active {\n  transform: scale(.97);\n}\n.ab-kpi-grid {\n  display: grid;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: 12px;\n}\n.ab-kpi-card {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  padding: 15px 16px;\n  border-radius: 14px;\n  text-align: left;\n  background: var(--ab-card);\n  border: 1px solid var(--ab-line);\n  box-shadow: var(--ab-shadow), var(--ab-rim);\n  font-variant-numeric: tabular-nums;\n  transition: border-color var(--ab-quick) var(--ab-ease), transform var(--ab-quick) var(--ab-ease);\n}\n.ab-kpi-btn {\n  cursor: pointer;\n}\n.ab-kpi-btn:hover {\n  border-color: var(--ab-sea);\n}\n.ab-kpi-btn:active {\n  transform: scale(.98);\n}\n.ab-kpi-btn.on {\n  border-color: var(--ab-sea);\n  background: color-mix(in srgb, var(--ab-foam) 55%, var(--ab-card));\n}\n.ab-kpi-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  font-size: 12px;\n  font-weight: 580;\n  color: var(--ab-sub);\n}\n.ab-kpi-head .ab-icon {\n  width: 14px;\n  height: 14px;\n  color: var(--ab-dim);\n}\n.ab-kpi-btn.on .ab-kpi-head .ab-icon {\n  transform: rotate(90deg);\n  color: var(--ab-deep);\n}\n.ab-kpi-val {\n  font-size: 24px;\n  line-height: 1.15;\n  font-weight: 720;\n  letter-spacing: -.025em;\n  color: var(--ab-text);\n  font-variant-numeric: tabular-nums;\n}\n.ab-kpi-sub {\n  font-size: 11.5px;\n  color: var(--ab-dim);\n}\n.ab-bento-grid {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) minmax(0, 1.18fr);\n  gap: 14px;\n  align-items: start;\n}\n.ab-bento-card {\n  background: var(--ab-card);\n  border: 1px solid var(--ab-line);\n  border-radius: 15px;\n  padding: 18px;\n  box-shadow: var(--ab-shadow), var(--ab-rim);\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n}\n.ab-bento-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n}\n.ab-bento-head h2 {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 660;\n  letter-spacing: -.015em;\n  color: var(--ab-text);\n}\n.ab-bento-list {\n  list-style: none;\n  margin: 0;\n  padding: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n.ab-bento-item {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 11px;\n  padding: 9px 10px;\n  border-radius: 11px;\n  border: 1px solid transparent;\n  background: var(--ab-card-2);\n  color: var(--ab-text);\n  text-align: left;\n  transition:\n    border-color var(--ab-quick) var(--ab-ease),\n    background var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\nbutton.ab-bento-item {\n  cursor: pointer;\n}\nbutton.ab-bento-item:hover {\n  border-color: var(--ab-line-2);\n  background: var(--ab-hover);\n}\nbutton.ab-bento-item:active {\n  transform: scale(.99);\n}\n.ab-bento-item .ab-icon {\n  width: 14px;\n  height: 14px;\n  color: var(--ab-dim);\n  flex: none;\n}\n.ab-tile-ic {\n  width: 30px;\n  height: 30px;\n  border-radius: 8px;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex: none;\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  border: 1px solid color-mix(in srgb, var(--ab-sea) 22%, transparent);\n}\n.ab-tile-ic .ab-icon {\n  width: 15px;\n  height: 15px;\n  color: var(--ab-deep);\n}\n.ab-bento-copy {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 1px;\n}\n.ab-bento-copy b {\n  font-size: 13px;\n  font-weight: 600;\n  color: var(--ab-text);\n}\n.ab-bento-copy small {\n  font-size: 12px;\n  color: var(--ab-sub);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.ab-quick-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 8px;\n}\n.ab-quick-tile {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 10px 11px;\n  border-radius: 11px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  color: var(--ab-text);\n  text-align: left;\n  cursor: pointer;\n  transition:\n    border-color var(--ab-quick) var(--ab-ease),\n    background var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\n.ab-quick-tile:hover {\n  border-color: var(--ab-sea);\n  background: color-mix(in srgb, var(--ab-foam) 42%, var(--ab-card));\n}\n.ab-quick-tile:active {\n  transform: scale(.98);\n}\n.ab-quick-tile .ab-icon {\n  width: 14px;\n  height: 14px;\n  color: var(--ab-dim);\n  flex: none;\n}\n.ab-quick-span {\n  grid-column: 1 / -1;\n}\n.ab-section-heading {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  margin-bottom: 10px;\n}\n.ab-section-heading h2 {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 660;\n  color: var(--ab-text);\n}\n.ab-metrics {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));\n  gap: 10px;\n  margin: 0;\n}\n.ab-metric {\n  margin: 0;\n  padding: 12px 14px;\n  border-radius: 11px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n}\n.ab-metric dt {\n  font-size: 12px;\n  color: var(--ab-sub);\n}\n.ab-metric dd {\n  margin: 4px 0 0;\n  font-size: 20px;\n  font-weight: 700;\n  font-variant-numeric: tabular-nums;\n  color: var(--ab-text);\n}\n.ab-utiles {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));\n  gap: 10px;\n  margin-bottom: 12px;\n}\n.ab-utile {\n  width: 100%;\n  display: block;\n  text-align: left;\n  font: inherit;\n  color: inherit;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  border-radius: var(--ab-radius);\n  padding: 11px 13px;\n  cursor: pointer;\n  transition: border-color var(--ab-quick) var(--ab-ease), background var(--ab-quick) var(--ab-ease);\n}\n.ab-utile.pick:hover {\n  border-color: var(--ab-line-2);\n  background: var(--ab-hover);\n}\n.ab-utile.hi {\n  border-color: var(--ab-sea);\n  background: var(--ab-foam);\n}\n.ab-utile .k {\n  font-size: 11.5px;\n  color: var(--ab-sub);\n  font-weight: 560;\n}\n.ab-utile-cur {\n  font-size: 11px;\n  color: var(--ab-deep);\n  font-weight: 620;\n}\n.ab-utile .v {\n  font-size: 20px;\n  font-weight: 720;\n  color: var(--ab-text);\n  line-height: 1.25;\n  margin-top: 4px;\n  font-variant-numeric: tabular-nums;\n}\n.ab-utile .s {\n  font-size: 11.5px;\n  color: var(--ab-dim);\n  margin-top: 2px;\n  font-variant-numeric: tabular-nums;\n}\n.ab-upills {\n  display: flex;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin: 10px 0 12px;\n}\n.ab-upill {\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  border-radius: 999px;\n  padding: 3px 10px;\n  font-size: 11.5px;\n  color: var(--ab-sub);\n  font-variant-numeric: tabular-nums;\n}\n.ab-upill b {\n  color: var(--ab-text);\n  font-weight: 620;\n}\n.ab-upill.warn {\n  background: var(--ab-warn-bg);\n  border-color: var(--ab-warn-line);\n  color: var(--ab-warn-text);\n}\n.ab-platform-row {\n  flex-wrap: wrap;\n  align-items: flex-start;\n}\n.ab-platform-row .meta {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px 8px;\n  flex: 1 1 16rem;\n  min-width: min(100%, 14rem);\n}\n.ab-platform-row .meta > span,\n.ab-platform-row .ab-upill {\n  white-space: nowrap;\n}\n.ab-platform-caps {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n  flex: 1 1 16rem;\n  align-items: center;\n}\n.ab-platform-caps:empty {\n  display: none;\n}\n.ab-platform-chip {\n  font-size: 11px;\n  line-height: 1.8;\n  padding: 0 8px;\n  border: 1px solid var(--ab-line);\n  border-radius: 999px;\n  background: var(--ab-foam);\n  color: var(--ab-sub);\n  white-space: nowrap;\n}\n.ab-platform-actions {\n  display: flex;\n  gap: 6px;\n  flex-wrap: wrap;\n  margin-left: auto;\n}\n.ab-platform-row .ab-param-details {\n  width: 100%;\n  flex-basis: 100%;\n}\n.ab-cap-groups {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));\n  gap: 10px;\n  width: 100%;\n}\n.ab-cap-group {\n  padding: 10px 12px;\n  border-radius: 10px;\n  background: var(--ab-card-2);\n  border: 1px solid var(--ab-line);\n  display: grid;\n  gap: 6px;\n  align-content: start;\n}\n.ab-qr-box {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 14px;\n  align-items: center;\n}\n.ab-qr-img {\n  width: 164px;\n  height: 164px;\n  border-radius: 12px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card);\n  padding: 6px;\n  object-fit: contain;\n  flex: none;\n}\n.ab-qr-url {\n  overflow-wrap: anywhere;\n  min-width: 0;\n}\n.ab-plat-head-bar {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n}\n.ab-grid > .ab-seg {\n  justify-self: start;\n}\n.ab-copy-url {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  width: 100%;\n}\n.ab-copy-url code {\n  flex: 1;\n  min-width: 0;\n  padding: 6px 10px;\n  border-radius: 8px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  color: var(--ab-text);\n  font-size: 12px;\n  overflow-wrap: anywhere;\n}\ndialog.ab-plat-dialog {\n  max-width: min(740px, 94vw);\n  width: 100%;\n  max-height: 88vh;\n  margin: auto;\n  padding: 18px 20px;\n  box-sizing: border-box;\n  border: 1px solid var(--ab-line-2);\n  border-radius: 16px;\n  background: var(--ab-card);\n  color: var(--ab-text);\n  box-shadow: var(--ab-shadow-lg), var(--ab-rim);\n  overflow-y: auto;\n}\ndialog.ab-plat-dialog[open] {\n  display: grid;\n  gap: 12px;\n  align-content: start;\n}\ndialog.ab-plat-dialog:modal {\n  overscroll-behavior: contain;\n}\ndialog.ab-plat-dialog::backdrop {\n  overflow: hidden;\n  overscroll-behavior: contain;\n  background: color-mix(in srgb, var(--ab-bg) 42%, var(--ab-ink-shadow));\n  backdrop-filter: blur(7px);\n}\n@starting-style {\n  dialog.ab-plat-dialog[open] {\n    opacity: 0;\n    transform: scale(.97);\n  }\n}\n@media (prefers-reduced-motion: no-preference) {\n  dialog.ab-plat-dialog[open] {\n    transition: opacity var(--ab-quick) var(--ab-ease), transform var(--ab-quick) var(--ab-ease);\n  }\n}\n.ab-plat-dialog-head {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 12px;\n}\n.ab-plat-dialog-head p {\n  margin: 4px 0 0;\n}\n.ab-plat-dialog-search {\n  display: flex;\n  align-items: center;\n}\n.ab-plat-picker-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));\n  gap: 10px;\n}\n.ab-plat-pick {\n  display: grid;\n  gap: 6px;\n  align-content: start;\n  text-align: left;\n  padding: 10px 12px;\n  border-radius: 12px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  color: var(--ab-text);\n  cursor: pointer;\n  font: inherit;\n  transition:\n    border-color var(--ab-quick) var(--ab-ease),\n    background var(--ab-quick) var(--ab-ease),\n    transform var(--ab-quick) var(--ab-ease);\n}\n.ab-plat-pick:hover {\n  border-color: var(--ab-sea);\n  background: var(--ab-foam);\n}\n.ab-plat-pick:active {\n  transform: scale(.99);\n}\n.ab-plat-pick-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n}\n.ab-plat-pick-desc {\n  margin: 0;\n  line-height: 1.5;\n}\n.ab-checks {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));\n  gap: 8px;\n}\n.ab-check {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 8px 12px;\n  border-radius: 12px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  color: var(--ab-sub);\n  font-size: 12.5px;\n}\n.ab-check i {\n  font-style: normal;\n  width: 18px;\n  height: 18px;\n  border-radius: 50%;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  font-size: 11px;\n  font-weight: 700;\n  background: var(--ab-line-2);\n  color: var(--ab-on-accent);\n  flex: none;\n}\n.ab-check.done {\n  color: var(--ab-text);\n  border-color: color-mix(in srgb, var(--ab-ok) 30%, transparent);\n  background: color-mix(in srgb, var(--ab-ok) 7%, var(--ab-card));\n}\n.ab-check.done i {\n  background: var(--ab-ok);\n}\n.ab-install {\n  margin-top: 12px;\n  padding: 14px 16px;\n  border-radius: 14px;\n  border: 1px solid var(--ab-foam-2);\n  background: var(--ab-foam);\n}\n.ab-install-steps {\n  display: flex;\n  gap: 6px;\n}\n.ab-install-steps .st {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 4px;\n  font-size: 11.5px;\n  color: var(--ab-dim);\n  text-align: center;\n  position: relative;\n}\n.ab-install-steps .st:before {\n  content: "";\n  position: absolute;\n  top: 11px;\n  left: -50%;\n  right: 50%;\n  height: 2px;\n  background: var(--ab-line-2);\n  z-index: 0;\n}\n.ab-install-steps .st:first-child:before {\n  display: none;\n}\n.ab-install-steps .st.done:before,\n.ab-install-steps .st.on:before {\n  background: var(--ab-sea);\n}\n.ab-install-steps .st i {\n  position: relative;\n  z-index: 1;\n  font-style: normal;\n  width: 22px;\n  height: 22px;\n  border-radius: 50%;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  font-size: 11px;\n  font-weight: 700;\n  background: var(--ab-card);\n  border: 2px solid var(--ab-line-2);\n  color: var(--ab-dim);\n}\n.ab-install-steps .st.done i {\n  background: var(--ab-sea);\n  border-color: var(--ab-sea);\n  color: var(--ab-on-accent);\n}\n.ab-install-steps .st.on i {\n  border-color: var(--ab-sea);\n  color: var(--ab-sea);\n  box-shadow: 0 0 0 4px var(--ab-foam-2);\n}\n.ab-install-steps .st.on {\n  color: var(--ab-deep);\n  font-weight: 600;\n}\n.ab-install-steps .st span {\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  max-width: 100%;\n}\n.ab-install-dl {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 10px 24px;\n  align-items: center;\n  margin-top: 10px;\n}\n.ab-install-dl small {\n  display: block;\n  color: var(--ab-dim);\n  font-size: 11px;\n}\n.ab-install-dl b {\n  font-size: 18px;\n  font-variant-numeric: tabular-nums;\n}\n.ab-now-lead {\n  display: grid;\n  grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr);\n  gap: 16px;\n  align-items: stretch;\n}\n.ab-now-mood {\n  display: flex;\n  flex-direction: column;\n  padding: 22px;\n  border: 1px solid var(--ab-line);\n  border-radius: 16px;\n  box-shadow: var(--ab-shadow), var(--ab-rim);\n  background:\n    linear-gradient(\n      145deg,\n      color-mix(in srgb, var(--ab-sea) 9%, var(--ab-card)),\n      var(--ab-card) 86%);\n  color: var(--ab-deep);\n}\n.ab-now-heading {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.ab-now-heading h1 {\n  font-size: clamp(24px, 3.1cqi, 36px);\n  line-height: 1.25;\n  margin: 0;\n  font-weight: 720;\n  color: var(--ab-text);\n}\n.ab-now-heading .ab-icon {\n  width: 20px;\n  height: 20px;\n  color: var(--ab-deep);\n}\n.ab-now-label {\n  display: flex;\n  align-items: baseline;\n  flex-wrap: wrap;\n  gap: 5px 9px;\n  margin: 12px 0 14px;\n  color: var(--ab-sub);\n  font-size: 12px;\n}\n.ab-now-label strong {\n  padding: 3px 9px;\n  border-radius: 7px;\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  font-size: 13px;\n  font-weight: 640;\n}\n.ab-now-date {\n  font-size: 12px;\n  color: var(--ab-dim);\n  margin: 7px 0 0;\n}\n.ab-now-mood dl {\n  display: flex;\n  gap: 22px;\n  margin: auto 0 0;\n  padding-top: 13px;\n  border-top: 1px solid var(--ab-line);\n}\n.ab-now-mood dt {\n  font-size: 11.5px;\n  color: var(--ab-sub);\n}\n.ab-now-mood dd {\n  font-size: 19px;\n  font-variant-numeric: tabular-nums;\n  font-weight: 660;\n  margin: 0;\n  color: var(--ab-text);\n}\n.ab-vital + .ab-vital {\n  margin-top: 12px;\n}\n.ab-vital-label {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  margin-bottom: 4px;\n}\n.ab-vital-label b {\n  font-weight: 580;\n}\n.ab-vital-label .ab-icon {\n  color: var(--ab-deep);\n  width: 15px;\n  height: 15px;\n}\n.ab-vital-label span {\n  margin-left: auto;\n  font-weight: 620;\n  color: var(--ab-sub);\n  font-size: 12px;\n  font-variant-numeric: tabular-nums;\n}\n.ab-vital-meter {\n  height: 6px;\n  background: var(--ab-card-2);\n  border-radius: 999px;\n  overflow: hidden;\n}\n.ab-vital-meter i {\n  display: block;\n  height: 100%;\n  border-radius: inherit;\n  background: var(--ab-sea);\n}\n.ab-vital.warn .ab-vital-meter i {\n  background: var(--ab-warn);\n}\n.ab-body-foot {\n  display: flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 8px 12px;\n  flex-wrap: wrap;\n  margin-top: 15px;\n}\n.ab-body-foot span {\n  margin-right: auto;\n  color: var(--ab-sub);\n  font-size: 11.5px;\n}\n.ab-feed-form {\n  display: flex;\n  gap: 8px;\n  align-items: center;\n}\n.ab-feed-form .ab-input {\n  flex: 1;\n  width: auto;\n}\n.ab-feed-help {\n  margin-top: 12px;\n  padding-top: 9px;\n  border-top: 1px solid var(--ab-line);\n  color: var(--ab-sub);\n  font-size: 12px;\n}\n.ab-feed-help summary {\n  cursor: pointer;\n  width: fit-content;\n}\n.ab-feed-help ul {\n  padding-left: 18px;\n}\n.ab-quiet {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-height: 67px;\n  color: var(--ab-sub);\n  font-size: 13px;\n}\n.ab-quiet .ab-icon,\n.ab-feeling-mark {\n  color: var(--ab-deep);\n}\n.ab-feeling-list,\n.ab-emotion-history ol {\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n.ab-feeling-list li,\n.ab-emotion-history li {\n  display: flex;\n  align-items: flex-start;\n  gap: 9px;\n  padding: 8px 0;\n}\n.ab-feeling-list li + li,\n.ab-emotion-history li + li {\n  border-top: 1px solid var(--ab-line);\n}\n.ab-feeling-list p {\n  margin: 3px 0 0;\n}\n.ab-feeling-mark {\n  display: grid;\n  place-items: center;\n  width: 28px;\n  height: 28px;\n  border-radius: 8px;\n  background: var(--ab-foam);\n  flex: none;\n}\n.ab-feeling-mark .ab-icon {\n  width: 14px;\n  height: 14px;\n}\n.ab-emotion-history li {\n  flex-wrap: wrap;\n}\n.ab-emotion-history li span,\n.ab-emotion-history li small {\n  color: var(--ab-sub);\n  font-size: 12px;\n}\n.ab-now-detail {\n  margin: 6px 0 0;\n  font-size: 13.5px;\n  color: var(--ab-sub);\n  line-height: 1.55;\n}\n.ab-mood-table {\n  border-collapse: collapse;\n  font-size: 12px;\n  margin-top: 2px;\n}\n.ab-mood-table thead td {\n  padding: 4px 16px 4px 0;\n  color: var(--ab-dim);\n  font-weight: 500;\n  white-space: nowrap;\n}\n.ab-mood-table thead td.ab-right,\n.ab-mood-table tbody td.ab-right {\n  padding-right: 0;\n  padding-left: 16px;\n}\n.ab-mood-table tbody td {\n  padding: 4px 16px 4px 0;\n  color: var(--ab-sub);\n  font-variant-numeric: tabular-nums;\n  white-space: nowrap;\n}\n.ab-mood-table tbody td:first-child {\n  color: var(--ab-text);\n}\n.ab-diary-figs {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));\n  gap: 10px;\n  margin-top: 10px;\n}\n.ab-diary-fig {\n  margin: 0;\n  border-radius: 11px;\n  overflow: hidden;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n}\n.ab-diary-img {\n  width: 100%;\n  height: 140px;\n  object-fit: cover;\n  display: block;\n}\n.ab-memory-totals {\n  margin: 0;\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n}\n.ab-memory-totals .ab-metric dd {\n  font-size: 24px;\n}\n.ab-memory-head {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) minmax(230px, .57fr);\n  gap: 14px;\n  align-items: stretch;\n}\n.ab-memory-summary {\n  display: grid;\n  gap: 11px;\n}\n.ab-memory-summary .ab-row {\n  padding: 5px 0 0;\n}\n.ab-memory-summary .ab-ctl {\n  justify-content: flex-end;\n}\n.ab-memory-head .ab-privacy {\n  display: flex;\n  flex-direction: column;\n  justify-content: center;\n}\n.ab-memory-head .ab-privacy .ab-param-row .ab-ctl {\n  align-self: center;\n}\n.ab-privacy {\n  border-left: 3px solid var(--ab-sea);\n}\n.ab-card.ab-settings-tools {\n  padding: 12px 14px;\n  border-radius: 13px;\n  box-shadow: var(--ab-shadow);\n}\n.ab-settings-nav {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 4px;\n  margin-top: 10px;\n  padding-top: 9px;\n  border-top: 1px solid var(--ab-line);\n}\n.ab-settings-nav button {\n  min-height: 28px;\n  padding: 4px 10px;\n  border: 0;\n  border-radius: 7px;\n  background: none;\n  color: var(--ab-sub);\n  font: inherit;\n  font-size: 12.5px;\n  cursor: pointer;\n  transition: background var(--ab-quick) var(--ab-ease), color var(--ab-quick) var(--ab-ease);\n}\n.ab-settings-nav button:hover {\n  background: var(--ab-hover);\n  color: var(--ab-text);\n}\n.ab-settings-nav button[aria-current=true] {\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  font-weight: 620;\n}\n.ab-settings-toolbar {\n  display: flex;\n  flex-wrap: wrap;\n  justify-content: space-between;\n  align-items: center;\n  gap: 8px 14px;\n}\n.ab-settings-toolbar .ab-input {\n  max-width: 360px;\n  flex: 1 1 180px;\n}\n.ab-settings-tools {\n  display: flex;\n  flex-direction: column;\n  gap: 0;\n}\n.ab-param-row > .ab-label:has(> .ab-param-details) > small {\n  display: inline;\n}\n.ab-param-details {\n  display: inline;\n  margin-inline-start: 8px;\n  color: var(--ab-sub);\n  font-size: 11.5px;\n  overflow-wrap: anywhere;\n}\n.ab-param-details[open] {\n  display: block;\n  margin: 4px 0 0;\n}\n.ab-param-details summary {\n  display: inline;\n  cursor: pointer;\n  color: var(--ab-deep);\n}\n.ab-param-details summary::before {\n  content: "› ";\n  font-weight: 650;\n}\n.ab-param-details[open] summary::before {\n  content: "⌄ ";\n}\n.ab-param-details p {\n  margin: 3px 0 0;\n}\n.ab-privacy .ab-row {\n  border-top: 0;\n  padding: 2px 0;\n}\n.ab-privacy .ab-param-row > .ab-ctl {\n  flex: none;\n}\n.ab-people {\n  display: grid;\n  gap: 16px;\n}\n.ab-allowlist {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  column-gap: 16px;\n}\n.ab-allowlist > :not(.ab-row) {\n  grid-column: 1/-1;\n}\n.ab-people-tools,\n.ab-people-search,\n.ab-person-head,\n.ab-person-meta,\n.ab-person-actions {\n  display: flex;\n  align-items: center;\n}\n.ab-people-tools {\n  gap: 12px;\n  flex-wrap: wrap;\n}\n.ab-people-search {\n  flex: 1 1 240px;\n  gap: 9px;\n  min-width: 0;\n  color: var(--ab-sub);\n}\n.ab-people-search .ab-input {\n  width: 100%;\n}\n.ab-people-tools .ab-seg {\n  flex: none;\n}\n.ab-people-grid,\n.ab-people-groups {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 350px), 1fr));\n  gap: 13px;\n  align-items: start;\n}\n.ab-person {\n  display: grid;\n  gap: 13px;\n  align-content: start;\n  min-width: 0;\n  border: 1px solid var(--ab-line);\n  border-radius: 16px;\n  background: var(--ab-card);\n  padding: clamp(14px, 2cqi, 22px);\n  box-shadow: var(--ab-shadow), var(--ab-rim);\n}\n.ab-person.owner,\n.ab-person.expanded {\n  grid-column: 1/-1;\n}\n.ab-person.owner {\n  border-color: color-mix(in srgb, var(--ab-sea) 39%, var(--ab-line));\n  background:\n    linear-gradient(\n      120deg,\n      var(--ab-foam),\n      var(--ab-card) 72%);\n}\n.ab-person-head {\n  gap: 12px;\n  min-width: 0;\n}\n.ab-person-head h2 {\n  margin: 0;\n  font-size: 17px;\n  line-height: 1.25;\n  overflow-wrap: anywhere;\n}\n.ab-person.owner h2 {\n  font-size: clamp(19px, 2.55cqi, 26px);\n}\n.ab-person-id {\n  flex: 1;\n  min-width: 0;\n}\n.ab-person-mark {\n  display: grid;\n  place-items: center;\n  width: 39px;\n  height: 39px;\n  flex: none;\n  border: 1px solid var(--ab-line-2);\n  border-radius: 12px;\n  background: var(--ab-card-2);\n  color: var(--ab-deep);\n  font-weight: 650;\n}\n.ab-person.owner .ab-person-mark {\n  width: 48px;\n  height: 48px;\n  background: var(--ab-foam-2);\n  border-color: transparent;\n  font-size: 20px;\n}\n.ab-person-meta {\n  gap: 4px 9px;\n  flex-wrap: wrap;\n  color: var(--ab-sub);\n  font-size: 11.5px;\n  overflow-wrap: anywhere;\n}\n.ab-person-meta > span {\n  min-width: 0;\n}\n.ab-person-tag {\n  display: inline-flex;\n  align-items: center;\n  min-height: 18px;\n  padding: 1px 7px;\n  border-radius: 6px;\n  background: var(--ab-card-2);\n  color: var(--ab-sub);\n  font-size: 11px;\n  font-weight: 620;\n}\n.ab-person.owner .ab-person-tag {\n  background: var(--ab-foam-2);\n  color: var(--ab-deep);\n}\n.ab-person-scores {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 70px), 1fr));\n  gap: 6px;\n  margin: 0;\n}\n.ab-person-scores > div {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) auto;\n  gap: 5px;\n  align-items: center;\n  padding: 6px 8px;\n  border-radius: 8px;\n  background: color-mix(in srgb, var(--ab-card-2) 76%, var(--ab-card));\n}\n.ab-person-scores dt {\n  color: var(--ab-sub);\n  font-size: 11.5px;\n}\n.ab-person-scores dd {\n  margin: 0;\n  color: var(--ab-deep);\n  font-variant-numeric: tabular-nums;\n  font-weight: 670;\n}\n.ab-person-scores .track {\n  grid-column: 1/-1;\n  height: 3px;\n  border-radius: 4px;\n  background: var(--ab-line-2);\n  overflow: hidden;\n}\n.ab-person-scores .track > i {\n  display: block;\n  height: 100%;\n  border-radius: inherit;\n  background: var(--ab-sea);\n}\n.ab-person-note,\n.ab-person-field dd {\n  margin: 0;\n  line-height: 1.65;\n  white-space: pre-wrap;\n  overflow-wrap: anywhere;\n}\n.ab-person:not(.expanded) .ab-person-note {\n  display: -webkit-box;\n  -webkit-box-orient: vertical;\n  -webkit-line-clamp: 2;\n  overflow: hidden;\n}\n.ab-person-actions {\n  justify-content: flex-end;\n  flex-wrap: wrap;\n  gap: 6px;\n  border-top: 1px solid var(--ab-line);\n  padding-top: 10px;\n}\n.ab-person-details {\n  display: grid;\n  gap: 12px;\n  border-top: 1px solid var(--ab-line);\n  padding-top: 12px;\n}\n.ab-person-fields {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));\n  gap: 10px 18px;\n  margin: 0;\n}\n.ab-person-field dt {\n  color: var(--ab-sub);\n  font-size: 11.5px;\n  font-weight: 600;\n  margin-bottom: 2px;\n}\n.ab-person-follow {\n  display: flex;\n  justify-content: space-between;\n  align-items: flex-start;\n  gap: 7px;\n  flex-wrap: wrap;\n  padding: 5px 0;\n  overflow-wrap: anywhere;\n}\n.ab-person-follow + .ab-person-follow {\n  border-top: 1px solid var(--ab-line);\n}\n.ab-person-edit {\n  display: grid;\n  gap: 7px;\n}\n.ab-person-edit .ab-person-actions {\n  border: 0;\n  padding: 0;\n}\n.ab-people-group {\n  min-width: 0;\n  padding: 11px 13px;\n  background: var(--ab-card-2);\n  border-radius: 10px;\n  overflow-wrap: anywhere;\n}\n.ab-people-group p {\n  margin: 3px 0 0;\n}\n.ab-starmap {\n  max-width: 640px;\n  margin: auto;\n}\n.ab-starmap svg {\n  width: 100%;\n  height: auto;\n  display: block;\n}\n.ab-starmap .orbit {\n  fill: none;\n  stroke: var(--ab-line-2);\n  stroke-dasharray: 2 6;\n}\n.ab-starmap .person-node:focus-visible {\n  outline: none;\n  opacity: 1;\n}\n.ab-starmap .person-node:focus-visible circle {\n  stroke: var(--ab-deep);\n  stroke-width: 3;\n}\n.ab-starmap-caption {\n  margin: 12px 0 0;\n  text-align: center;\n  color: var(--ab-sub);\n  font-size: 12px;\n}\n.ab-persona {\n  display: grid;\n  grid-template-columns: 240px minmax(0, 1fr);\n  gap: 14px;\n  align-items: start;\n}\n.ab-persona > * {\n  min-width: 0;\n}\n.ab-plist {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n.ab-pitem {\n  text-align: left;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card);\n  border-radius: 12px;\n  padding: 10px 12px;\n  cursor: pointer;\n  color: var(--ab-text);\n  font: inherit;\n  transition: border-color .12s, box-shadow .12s;\n}\n.ab-pitem:hover {\n  border-color: var(--ab-line-2);\n}\n.ab-pitem.on {\n  border-color: var(--ab-sea);\n  box-shadow: 0 0 0 3px var(--ab-foam);\n}\n.ab-pitem .nm {\n  font-weight: 600;\n  display: flex;\n  align-items: center;\n  gap: 6px;\n}\n.ab-pitem .tg {\n  color: var(--ab-dim);\n  font-size: 11.5px;\n  margin-top: 2px;\n}\n.ab-psecs {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  margin-top: 12px;\n}\n.ab-psec {\n  --c:var(--ab-sea);\n  position: relative;\n  overflow: hidden;\n  border: 1px solid var(--ab-line);\n  border-radius: 14px;\n  background: var(--ab-card);\n  background:\n    radial-gradient(\n      120% 140% at 0 0,\n      color-mix(in srgb, var(--c) 7%, transparent),\n      transparent 46%),\n    var(--ab-card);\n  transition: border-color .2s, box-shadow .2s;\n}\n.ab-psec:before {\n  content: "";\n  position: absolute;\n  left: 0;\n  top: 14px;\n  bottom: 14px;\n  width: 3px;\n  border-radius: 0 3px 3px 0;\n  background: var(--c);\n  background:\n    linear-gradient(\n      180deg,\n      var(--c),\n      color-mix(in srgb, var(--c) 18%, transparent));\n}\n.ab-psec:hover {\n  border-color: color-mix(in srgb, var(--c) 22%, var(--ab-line));\n}\n.ab-psec:focus-within {\n  border-color: color-mix(in srgb, var(--c) 38%, var(--ab-line));\n  box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 8%, transparent), 0 6px 18px -10px color-mix(in srgb, var(--c) 45%, transparent);\n}\n.ab-psec-head {\n  display: flex;\n  align-items: center;\n  gap: 4px;\n  padding: 10px 8px 0 18px;\n}\n.ab-psec-head:before {\n  content: "";\n  flex: none;\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: var(--c);\n  margin-right: 8px;\n  opacity: .9;\n}\n.ab-psec-title {\n  flex: 1;\n  min-width: 0;\n  border: 0;\n  background: transparent;\n  font: inherit;\n  font-weight: 600;\n  font-size: 13.5px;\n  letter-spacing: .02em;\n  color: color-mix(in srgb, var(--c) 42%, var(--ab-text));\n  padding: 4px 0;\n  outline: none;\n}\n.ab-psec-title::placeholder {\n  color: var(--ab-dim);\n  font-weight: 400;\n}\n.ab-psec-fixed {\n  flex: 1;\n  min-width: 0;\n  font-weight: 620;\n  font-size: 13.5px;\n  padding: 4px 0;\n}\n.ab-psec-fixed small {\n  font-weight: 400;\n  color: var(--ab-dim);\n  margin-left: 8px;\n  font-size: 11.5px;\n}\n.ab-psec-n {\n  font-size: 11px;\n  color: var(--ab-dim);\n  font-variant-numeric: tabular-nums;\n  margin-right: 4px;\n}\n.ab-psec-act {\n  display: flex;\n  align-items: center;\n  gap: 2px;\n  opacity: .55;\n  transition: opacity .12s;\n}\n.ab-psec:hover .ab-psec-act,\n.ab-psec:focus-within .ab-psec-act {\n  opacity: 1;\n}\n.ab-ibtn {\n  width: 26px;\n  height: 26px;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  border: 0;\n  border-radius: 7px;\n  background: transparent;\n  color: var(--ab-sub);\n  cursor: pointer;\n  padding: 0;\n}\n.ab-ibtn svg {\n  width: 14px;\n  height: 14px;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 1.8;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n.ab-ibtn:hover {\n  background: var(--ab-hover);\n  color: var(--ab-text);\n}\n.ab-ibtn.danger:hover {\n  color: var(--ab-err);\n}\n.ab-ibtn:disabled {\n  opacity: .3;\n  cursor: default;\n  background: transparent;\n}\n.ab-aibtn {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  height: 26px;\n  padding: 0 10px;\n  margin-left: 2px;\n  border: 0;\n  border-radius: 7px;\n  background: var(--ab-foam);\n  color: var(--ab-deep);\n  font: inherit;\n  font-size: 12px;\n  cursor: pointer;\n  transition: background .12s;\n}\n.ab-aibtn:hover,\n.ab-aibtn.on {\n  background: var(--ab-foam-2);\n}\n.ab-psec .ab-aibtn {\n  background: transparent;\n  color: var(--ab-sub);\n  opacity: .55;\n  transition:\n    opacity .12s,\n    background .12s,\n    color .12s;\n}\n.ab-psec:hover .ab-aibtn,\n.ab-psec:focus-within .ab-aibtn {\n  opacity: 1;\n}\n.ab-psec .ab-aibtn:hover,\n.ab-psec .ab-aibtn:disabled {\n  background: color-mix(in srgb, var(--c) 10%, transparent);\n  color: color-mix(in srgb, var(--c) 65%, var(--ab-text));\n  opacity: 1;\n}\n.ab-aibtn svg {\n  width: 13px;\n  height: 13px;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 1.8;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n.ab-psec textarea {\n  display: block;\n  width: 100%;\n  box-sizing: border-box;\n  border: 0;\n  background: transparent;\n  resize: vertical;\n  outline: none;\n  padding: 6px 16px 12px 30px;\n  font: inherit;\n  font-size: 13px;\n  line-height: 1.75;\n  color: var(--ab-text);\n}\n.ab-psec textarea::placeholder {\n  color: var(--ab-dim);\n}\n.ab-psec.cmp {\n  border-color: color-mix(in srgb, var(--c) 45%, var(--ab-line));\n  box-shadow: 0 0 0 4px color-mix(in srgb, var(--c) 10%, transparent);\n}\n.ab-tf-who {\n  margin-top: 8px;\n  font-size: 12px;\n  color: var(--ab-sub);\n  line-height: 1.6;\n}\n.ab-psec.cmp textarea {\n  cursor: default;\n}\n.ab-compare {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin: 0 12px 12px;\n  padding: 8px 8px 8px 12px;\n  border-radius: 10px;\n  background: var(--ab-foam);\n}\n.ab-compare-tag {\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--ab-deep);\n  padding: 1px 8px;\n  border-radius: 999px;\n  background: var(--ab-card);\n  border: 1px solid var(--ab-foam-2);\n}\n.ab-psec-add {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n  margin-top: 12px;\n}\n.ab-avatar-card {\n  margin-top: 12px;\n  padding: 14px;\n}\n.ab-avatar-img {\n  width: 56px;\n  height: 56px;\n  border-radius: 50%;\n  object-fit: cover;\n  object-position: 50% 18%;\n  border: 2px solid var(--ab-line);\n  flex: none;\n}\n.ab-restore-banner {\n  margin-top: 12px;\n  padding: 10px 12px;\n  border: 1px solid color-mix(in srgb, var(--ab-warn) 35%, var(--ab-line-2));\n  border-radius: 10px;\n  background: color-mix(in srgb, var(--ab-warn) 8%, var(--ab-card-2));\n}\n.ab-persona-whole {\n  min-height: 380px;\n  margin-top: 12px;\n}\n.ab-version-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));\n  gap: 12px;\n  margin-top: 8px;\n}\n.ab-trait-ctl {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-width: min(100%, 260px);\n  flex: 1;\n}\n.ab-wiz-card {\n  padding: 20px;\n  border-radius: 15px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card);\n  box-shadow: var(--ab-shadow);\n}\n.ab-wiz-title {\n  margin: 0 0 6px;\n  font-size: 16px;\n  font-weight: 660;\n  color: var(--ab-text);\n}\n.ab-wiz-body {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n}\n.ab-wiz-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  margin-top: 16px;\n}\n.ab-wiz-bar {\n  display: flex;\n  gap: 6px;\n  margin-top: 12px;\n}\n.ab-wiz-bar .seg {\n  flex: 1;\n  border: 0;\n  background: transparent;\n  padding: 0;\n  cursor: default;\n  text-align: left;\n  font: inherit;\n  color: var(--ab-dim);\n}\n.ab-wiz-bar .seg:before {\n  content: "";\n  display: block;\n  height: 4px;\n  border-radius: 999px;\n  background: var(--ab-line-2);\n  margin-bottom: 6px;\n}\n.ab-wiz-bar .seg.done {\n  cursor: pointer;\n  color: var(--ab-sub);\n}\n.ab-wiz-bar .seg.done:before {\n  background: var(--ab-sky);\n}\n.ab-wiz-bar .seg.on {\n  color: var(--ab-deep);\n  font-weight: 600;\n}\n.ab-wiz-bar .seg.on:before {\n  background: var(--ab-sea);\n}\n.ab-wiz-bar .seg span {\n  font-size: 11.5px;\n}\n.ab-stickers {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(118px, 1fr));\n  gap: 10px;\n}\n.ab-sticker {\n  border: 1px solid var(--ab-line);\n  border-radius: 14px;\n  padding: 8px;\n  background: var(--ab-card);\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  position: relative;\n  box-shadow: var(--ab-shadow);\n  transition: transform .12s, box-shadow .12s;\n}\n.ab-sticker:hover {\n  transform: translateY(-2px);\n  box-shadow: var(--ab-shadow-lg);\n}\n.ab-sticker img {\n  width: 100%;\n  aspect-ratio: 1;\n  object-fit: contain;\n  border-radius: 8px;\n  background: var(--ab-card-2);\n}\n.ab-sticker .nm,\n.ab-sticker .tg {\n  border: 1px dashed transparent;\n  background: transparent;\n  text-align: center;\n  width: 100%;\n  outline: none;\n  padding: 2px 4px;\n  border-radius: 6px;\n  box-sizing: border-box;\n}\n.ab-sticker .nm {\n  font-size: 12px;\n  color: var(--ab-text);\n}\n.ab-sticker .tg {\n  font-size: 11px;\n  color: var(--ab-dim);\n  min-height: 16px;\n}\n.ab-sticker:hover .nm,\n.ab-sticker:hover .tg {\n  border-color: var(--ab-line);\n}\n.ab-sticker .nm:focus,\n.ab-sticker .tg:focus {\n  background: var(--ab-card-2);\n  border-style: solid;\n  border-color: var(--ab-line);\n}\n.ab-sticker.pick {\n  cursor: pointer;\n}\n.ab-sticker.on {\n  border-color: var(--ab-sea);\n  box-shadow: 0 0 0 2px var(--ab-foam-2);\n}\n.ab-sticker .ck {\n  position: absolute;\n  top: 6px;\n  left: 6px;\n  z-index: 2;\n  width: 20px;\n  height: 20px;\n  border-radius: 7px;\n  border: 1.5px solid var(--ab-line-2);\n  background: var(--ab-card);\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  font-size: 12px;\n  font-weight: 700;\n  line-height: 1;\n  color: var(--ab-on-accent);\n}\n.ab-sticker.on .ck {\n  background: var(--ab-sea);\n  border-color: var(--ab-sea);\n}\n.ab-sticker.pick .nm,\n.ab-sticker.pick .tg {\n  pointer-events: none;\n}\n.ab-stickers.picking .ab-sticker .x {\n  display: none;\n}\n.ab-sticker .x {\n  position: absolute;\n  top: 4px;\n  right: 4px;\n  opacity: 0;\n  transition: opacity .15s;\n}\n.ab-sticker:hover .x {\n  opacity: 1;\n}\n.ab-sticker-tag-left {\n  position: absolute;\n  left: 6px;\n  top: 6px;\n}\n.ab-sticker-tag-right {\n  position: absolute;\n  right: 6px;\n  top: 6px;\n}\n.ab-shots {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));\n  gap: 10px;\n}\n.ab-shot {\n  border: 1px solid var(--ab-line);\n  border-radius: 12px;\n  padding: 6px;\n  background: var(--ab-card);\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  position: relative;\n}\n.ab-shot img {\n  width: 100%;\n  aspect-ratio: 16/9;\n  object-fit: cover;\n  border-radius: 8px;\n  background: var(--ab-card-2);\n  display: block;\n}\n.ab-shot .cap {\n  font-size: 11px;\n  color: var(--ab-dim);\n  line-height: 1.35;\n  max-height: 2.7em;\n  overflow: hidden;\n}\n.ab-shot .x {\n  position: absolute;\n  top: 10px;\n  right: 10px;\n  opacity: 0;\n  transition: opacity .15s;\n}\n.ab-shot:hover .x,\n.ab-shot:focus-within .x {\n  opacity: 1;\n}\n.ab-emoji-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));\n  gap: 6px;\n  max-height: 260px;\n  overflow: auto;\n  padding-right: 4px;\n}\n.ab-emoji-chip {\n  display: flex;\n  justify-content: space-between;\n  gap: 8px;\n  align-items: center;\n  font: inherit;\n  font-size: 12px;\n  padding: 5px 8px;\n  border-radius: 8px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  color: inherit;\n  cursor: pointer;\n  text-align: left;\n  transition: border-color .15s, background .15s;\n}\n.ab-emoji-chip:hover {\n  border-color: var(--ab-sea);\n  background: color-mix(in srgb, var(--ab-foam) 55%, var(--ab-card-2));\n}\n.ab-emoji-name {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n}\n.ab-emoji-name span {\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.ab-emoji-icon {\n  flex: 0 0 auto;\n  width: 18px;\n  height: 18px;\n  object-fit: contain;\n}\n.ab-emoji-code {\n  font-family: var(--dsh-font-family-code,ui-monospace,Consolas,monospace);\n  opacity: .72;\n  font-size: 11px;\n}\n.ab-logs {\n  font-family: var(--dsh-font-family-code,ui-monospace,monospace);\n  font-size: 12px;\n  max-height: 520px;\n  overflow: auto;\n  border-radius: 12px;\n  border: 1px solid var(--ab-line);\n  background: var(--ab-card-2);\n  padding: 8px 0;\n}\n.ab-logs.compact {\n  max-height: 240px;\n}\n.ab-log {\n  display: flex;\n  gap: 10px;\n  padding: 2px 12px;\n  align-items: baseline;\n}\n.ab-log:hover {\n  background: var(--ab-hover);\n}\n.ab-log .t {\n  color: var(--ab-dim);\n  flex: none;\n}\n.ab-log .a {\n  flex: none;\n  color: var(--ab-sea);\n  min-width: 62px;\n}\n.ab-log .m {\n  flex: 1;\n  min-width: 0;\n  white-space: pre-wrap;\n  word-break: break-word;\n}\n.ab-log.warn .m {\n  color: var(--ab-warn);\n}\n.ab-log.error .m {\n  color: var(--ab-err);\n}\n.ab-log.debug .m {\n  color: var(--ab-dim);\n}\n.ab-recent {\n  max-height: 260px;\n  overflow: auto;\n}\n.ab-mod {\n  display: flex;\n  gap: 12px;\n  align-items: flex-start;\n  padding: 12px 0;\n  border-top: 1px solid var(--ab-line);\n}\n.ab-mod:first-child {\n  border-top: 0;\n}\n.ab-mod .main {\n  flex: 1;\n  min-width: 0;\n}\n.ab-mod .nm {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px;\n  font-weight: 600;\n}\n.ab-mod .nm code {\n  font-weight: 400;\n  font-size: 11.5px;\n  color: var(--ab-dim);\n}\n.ab-mod .ds {\n  color: var(--ab-sub);\n  font-size: 12.5px;\n  margin-top: 2px;\n}\n.ab-mod .what {\n  color: var(--ab-dim);\n  font-size: 11.5px;\n  margin-top: 4px;\n  overflow-wrap: anywhere;\n  word-break: break-word;\n}\n.ab-mod .acts {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n  margin-top: 8px;\n}\n.ab-mod .side {\n  display: flex;\n  flex-direction: column;\n  align-items: flex-end;\n  gap: 6px;\n}\n.ab-mod-err {\n  display: block;\n  width: 100%;\n  text-align: left;\n  font-weight: 500;\n  color: inherit;\n  text-decoration: none;\n}\n.ab-panel-iframe {\n  width: 100%;\n  border: 0;\n  background: transparent;\n  display: block;\n}\n.ab-market-grid {\n  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));\n}\n.ab-market-card {\n  display: flex;\n  flex-direction: column;\n}\n.ab-market-foot {\n  margin-top: auto;\n}\n.ab-market-bar {\n  height: 6px;\n  border-radius: 999px;\n  background: var(--ab-foam-2);\n  margin-top: 8px;\n  overflow: hidden;\n}\n.ab-market-bar > i {\n  display: block;\n  height: 100%;\n  background: var(--ab-sea);\n  transition: width .3s var(--ab-ease);\n}\n.ab-link-hit {\n  display: block;\n  text-align: left;\n  margin-top: 6px;\n}\n.ab-sec-logs {\n  max-height: 180px;\n  margin-top: 6px;\n  padding: 8px 12px;\n  white-space: pre-wrap;\n}\n.ab-remote-row {\n  display: flex;\n  align-items: center;\n  padding: 6px 0;\n  border-top: 1px solid var(--ab-line);\n  gap: 8px;\n}\n.ab-about-project h3 {\n  font-size: clamp(17px, 3cqi, 23px);\n}\n.ab-about-project .ab-desc {\n  margin-top: 6px;\n}\n.ab-about-project p {\n  margin: 0 0 16px;\n}\n.ab-about-links {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n}\n.ab-about-origin {\n  display: grid;\n  gap: 12px;\n  margin: 0;\n}\n.ab-about-origin div + div {\n  border-top: 1px solid var(--ab-line);\n  padding-top: 12px;\n}\n.ab-about-origin dt {\n  font-weight: 600;\n}\n.ab-about-origin dd {\n  margin: 3px 0 0;\n  color: var(--ab-sub);\n  overflow-wrap: anywhere;\n}\n.ab-rt-summary {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 8px 16px;\n  padding: 12px 14px;\n  border-radius: 11px;\n  border: 1px solid var(--ab-line);\n  background: color-mix(in srgb, var(--ab-card-2) 55%, var(--ab-card));\n}\n.ab-rt-summary-main {\n  display: flex;\n  align-items: baseline;\n  gap: 10px;\n  flex-wrap: wrap;\n}\n.ab-rt-summary-label {\n  font-size: 12.5px;\n  color: var(--ab-sub);\n  font-weight: 560;\n}\n.ab-rt-total {\n  font-size: 20px;\n  font-weight: 680;\n  letter-spacing: -.02em;\n  font-variant-numeric: tabular-nums;\n  color: var(--ab-text);\n}\n.ab-rt-summary-meta {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px;\n  font-size: 12px;\n  color: var(--ab-sub);\n  min-width: 0;\n}\n.ab-rt-inline-code {\n  font-family: var(--dsh-font-family-code,ui-monospace,Consolas,monospace);\n  font-size: 11.5px;\n  padding: 1px 6px;\n  border-radius: 6px;\n  background: var(--ab-card);\n  border: 1px solid var(--ab-line);\n  color: var(--ab-text);\n  word-break: break-all;\n}\n.ab-rt-dot-sep {\n  color: var(--ab-dim);\n}\n.ab-rt-base-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 10px;\n}\n.ab-rt-base-item {\n  display: grid;\n  align-content: start;\n  gap: 5px;\n  padding: 11px 13px;\n  border-radius: 11px;\n  border: 1px solid var(--ab-line);\n  background: color-mix(in srgb, var(--ab-card-2) 42%, var(--ab-card));\n  min-width: 0;\n}\n.ab-rt-base-head {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px 8px;\n  min-width: 0;\n}\n.ab-rt-base-head b {\n  font-size: 13px;\n  font-weight: 620;\n  color: var(--ab-text);\n}\n.ab-rt-base-act {\n  margin-top: 4px;\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n.ab-rt-models-summary {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  color: var(--ab-text);\n}\n.ab-rt-models-summary .ab-rt-models-title {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  min-width: 0;\n}\n.ab-rt-models-summary .ab-icon {\n  width: 14px;\n  height: 14px;\n  color: var(--ab-dim);\n  transform: rotate(-90deg);\n}\n@media (prefers-reduced-motion: no-preference) {\n  .ab-rt-models-summary .ab-icon {\n    transition: transform var(--ab-reveal) var(--ab-ease);\n  }\n}\n.ab-details-card[open] > .ab-rt-models-summary .ab-icon {\n  transform: none;\n}\n.ab-rt-models-body {\n  padding: 2px 14px 8px;\n  border-top: 1px solid var(--ab-line);\n}\n.ab-rt-list {\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n.ab-rt-item {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 12px;\n  padding: 12px 0;\n  border-top: 1px solid color-mix(in srgb, var(--ab-line) 76%, transparent);\n  min-width: 0;\n}\n.ab-rt-item:first-child {\n  border-top: 0;\n  padding-top: 4px;\n}\n.ab-rt-item:last-child {\n  padding-bottom: 2px;\n}\n.ab-rt-item-compact {\n  padding: 9px 0;\n}\n.ab-rt-item-main {\n  flex: 1 1 0;\n  min-width: 0;\n  display: grid;\n  gap: 4px;\n}\n.ab-rt-item-head {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  gap: 6px 8px;\n  min-width: 0;\n}\n.ab-rt-item-head b {\n  font-size: 13.5px;\n  font-weight: 620;\n  color: var(--ab-text);\n}\n.ab-rt-size {\n  margin-inline-start: auto;\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--ab-sub);\n  font-variant-numeric: tabular-nums;\n  white-space: nowrap;\n}\n.ab-rt-item-head .ab-rt-size {\n  margin-inline-start: 0;\n}\n.ab-rt-path {\n  font-family: var(--dsh-font-family-code,ui-monospace,Consolas,monospace);\n  font-size: 11.5px;\n  color: var(--ab-dim);\n  word-break: break-all;\n  overflow-wrap: anywhere;\n  line-height: 1.45;\n}\n.ab-rt-pkgs {\n  font-size: 11.5px;\n  color: var(--ab-sub);\n  overflow-wrap: anywhere;\n  line-height: 1.45;\n}\n.ab-rt-note {\n  font-size: 12px;\n  color: var(--ab-sub);\n  line-height: 1.5;\n  overflow-wrap: anywhere;\n}\n.ab-rt-busy {\n  font-size: 12px;\n  font-weight: 560;\n  color: var(--ab-warn);\n  line-height: 1.45;\n}\n.ab-rt-actions {\n  display: flex;\n  flex-wrap: wrap;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 6px;\n  flex: none;\n  max-width: 100%;\n}\n@container (max-width:820px) {\n  .ab-memory-head {\n    grid-template-columns: minmax(0, 1fr);\n  }\n}\n@container (max-width:680px) {\n  .ab-rt-base-grid {\n    grid-template-columns: minmax(0, 1fr);\n  }\n}\n@container (max-width:760px) {\n  .ab-hero-bar {\n    flex-wrap: wrap;\n    padding: 14px 16px;\n  }\n  .ab-hero-actions {\n    width: 100%;\n    justify-content: flex-start;\n  }\n  .ab-kpi-grid {\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n  }\n  .ab-bento-grid {\n    grid-template-columns: 1fr;\n  }\n  .ab-persona {\n    grid-template-columns: 1fr;\n  }\n  .ab-now-lead {\n    grid-template-columns: 1fr;\n  }\n}\n@container (max-width:660px) {\n  .ab-allowlist {\n    grid-template-columns: minmax(0, 1fr);\n  }\n}\n@container (max-width:640px) {\n  .ab-rt-item {\n    flex-direction: column;\n    align-items: stretch;\n    gap: 8px;\n  }\n  .ab-rt-actions {\n    justify-content: flex-start;\n    width: 100%;\n  }\n  .ab-rt-item-compact {\n    flex-direction: row;\n    align-items: center;\n  }\n  .ab-rt-item-compact .ab-rt-size {\n    margin-inline-start: auto;\n  }\n  .ab-install-steps .st span {\n    display: none;\n  }\n  .ab-wiz-bar .seg span {\n    display: none;\n  }\n}\n@container (max-width:520px) {\n  .ab-quick-grid {\n    grid-template-columns: 1fr;\n  }\n}\n\n/* client/src/styles/index.css */\n';
        document.head.appendChild(el);
      }, []);
    }

    // client/src/pages/Wizard.tsx
    var import_react43 = __toESM(require("react"), 1);
    var WIZ_STEPS = ["你们的 QQ 号", "接 QQ 网关", "连上机器人号", "完成"];
    function Wizard({ st, draft, setDraft, save, toast, reload, onClose }) {
      const [step, setStep] = (0, import_react43.useState)(() => {
        try {
          return Number(localStorage.getItem("kith.wiz") || 0);
        } catch {
          return 0;
        }
      });
      const go = (i) => {
        setStep(i);
        try {
          localStorage.setItem("kith.wiz", String(i));
        } catch {
        }
      };
      const f = useField(draft, setDraft);
      const conn = st.onebot.state === "connected";
      const login = st.onebot.login;
      const [live, setLive] = (0, import_react43.useState)("dry");
      const botQQ = draft.platforms?.qq?.botQQ || draft.botQQ;
      const ownerQQ = draft.platforms?.qq?.ownerQQ || draft.ownerQQ;
      const qqOk = /^\d{5,11}$/.test(botQQ || "") && /^\d{5,11}$/.test(ownerQQ || "") && botQQ !== ownerQQ;
      const verified = conn && login && String(login.uin) === String(st.config.botQQ) && !st.onebot.problem;
      const canNext = [
        qqOk,
        Boolean(draft.platforms?.qq?.wsUrl || st.config.platforms?.qq?.wsUrl || draft.snowluma?.wsUrl || st.config.snowluma?.wsUrl),
        verified,
        true
      ][step];
      const next = async () => {
        if ((step === 0 || step === 1) && !await save({ ...draft, enabled: true })) return;
        go(Math.min(step + 1, WIZ_STEPS.length - 1));
        reload();
      };
      const useExisting = async () => {
        const r = await post("/setup/done", { existingConnection: true });
        notify(toast, r);
        if (r.ok) {
          try {
            localStorage.removeItem("kith.wiz");
          } catch {
          }
          reload();
          onClose?.();
        }
      };
      const body = [
        /* @__PURE__ */ import_react43.default.createElement("div", { key: "qq" }, /* @__PURE__ */ import_react43.default.createElement("p", { className: "ab-desc" }, "大肥鱼需要一个自己的 QQ 号（机器人号），还要知道谁是ta的管理员。"), /* @__PURE__ */ import_react43.default.createElement(Row, { label: "机器人 QQ 号", hint: "强烈建议用小号：非官方 QQ 工具有被限制的风险" }, f.text("platforms.qq.botQQ", { placeholder: "例如 123456789" })), /* @__PURE__ */ import_react43.default.createElement(Row, { label: "你的 QQ 号（管理员）", hint: "群管、操作电脑这些只听管理员的" }, f.text("platforms.qq.ownerQQ", { placeholder: "你的大号" })), /* @__PURE__ */ import_react43.default.createElement(Row, { label: "ta怎么称呼你" }, f.text("ownerName", { placeholder: "管理员" })), /* @__PURE__ */ import_react43.default.createElement(
          Row,
          {
            label: "工作区文件夹",
            hint: "ta在 QQ 会话里读写文件的地方，想放在别处就填完整路径，比如 " + exPath("Kith/qq-chats") + "。填完整路径，留空用默认位置。以后想换，在「连接」页能搬。聊天记录和记忆在用户目录的 .dsh 里，不在这个文件夹"
          },
          f.text("platforms.qq.workspaceDir", { size: "wide", placeholder: st.config.platforms?.qq?.workspaceDir || st.workspaceDir || "" })
        ), (draft.platforms?.qq?.botQQ || draft.botQQ) && (draft.platforms?.qq?.ownerQQ || draft.ownerQQ) && (draft.platforms?.qq?.botQQ || draft.botQQ) === (draft.platforms?.qq?.ownerQQ || draft.ownerQQ) ? /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-note err" }, "机器人号和管理员号不能是同一个。") : null),
        /* @__PURE__ */ import_react43.default.createElement("div", { key: "gw" }, /* @__PURE__ */ import_react43.default.createElement("p", { className: "ab-desc" }, "SnowLuma 没有 macOS 版：在 OrbStack（或 Docker Desktop）里用它官方的 docker-compose.yml 跑起来，打开它的远程桌面登录机器人号，再把 OneBot 的正向 WebSocket 地址（一般是 ws://127.0.0.1:3001）和令牌填在下面。NapCat、LLOneBot、Lagrange 等任何 OneBot v11 实现也可以。插件只连接，不会启动或注入任何东西。"), /* @__PURE__ */ import_react43.default.createElement(OneBotFields, { draft, f })),
        /* @__PURE__ */ import_react43.default.createElement("div", { key: "conn" }, /* @__PURE__ */ import_react43.default.createElement("p", { className: "ab-desc" }, "确认你的 OneBot 服务登录的是机器人号 " + (st.config.botQQ || "") + "，然后点「连接」。插件连上后会先核对登录的号，不是机器人号就断开。"), /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-flex" }, /* @__PURE__ */ import_react43.default.createElement(Btn, { kind: "primary", small: true, onClick: async () => {
          const r = await post("/onebot/reconnect");
          notify(toast, r);
          reload();
        } }, "连接"), /* @__PURE__ */ import_react43.default.createElement(Btn, { small: true, onClick: async () => {
          const r = await get("/onebot/test");
          toast(r.message);
        } }, "测试连接")), conn && login ? /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-note ab-mt-3" }, login.uin === st.config.botQQ ? "✓ 连上了：" + login.nickname + "（" + login.uin + "）" : "⚠ 连上的是 " + login.uin + "，不是机器人号") : /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-muted ab-small ab-mt-3" }, "点「连接」后稍等几秒，连上了这里会显示。")),
        /* @__PURE__ */ import_react43.default.createElement("div", { key: "done" }, /* @__PURE__ */ import_react43.default.createElement("p", { className: "ab-desc" }, "都准备好了！最后选一下ta怎么上线："), /* @__PURE__ */ import_react43.default.createElement(
          Choices,
          {
            value: live,
            onChange: (v) => setLive(v),
            options: [
              { value: "dry", label: "先试运行", desc: "ta会照常思考，但只写进日志、不真的发出去。看几条没问题再在右上角关掉试运行" },
              { value: "live", label: "直接上线", desc: "马上开始真的回 QQ 消息" }
            ]
          }
        ), /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-flex ab-mt-3" }, /* @__PURE__ */ import_react43.default.createElement(
          Btn,
          {
            small: true,
            onClick: async () => {
              await save({ ...draft, enabled: true, dryRun: false });
              const r = await post("/test-send");
              toast(r.message);
              await save({ ...draft, enabled: true, dryRun: live === "dry" });
            }
          },
          "给我发一条自测消息"
        )))
      ][step];
      return /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-card ab-wiz-card" }, /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-flex ab-mb-2" }, /* @__PURE__ */ import_react43.default.createElement("h3", { className: "ab-wiz-title" }, "设置向导"), /* @__PURE__ */ import_react43.default.createElement("span", { className: "ab-muted ab-small" }, "第 " + (step + 1) + " / " + WIZ_STEPS.length + " 步 · " + WIZ_STEPS[step]), /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-spacer" }), st.config.setupDone && onClose ? /* @__PURE__ */ import_react43.default.createElement(Btn, { small: true, kind: "ghost", onClick: onClose }, "关闭向导") : null), !st.config.setupDone ? /* @__PURE__ */ import_react43.default.createElement("details", { className: "ab-details-card" }, /* @__PURE__ */ import_react43.default.createElement("summary", { className: "ab-small ab-clickable" }, "换电脑了？从备份恢复"), /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-mt-3" }, /* @__PURE__ */ import_react43.default.createElement(Backup, { toast }))) : null, /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-wiz-bar" }, WIZ_STEPS.map((s, i) => /* @__PURE__ */ import_react43.default.createElement(
        "button",
        {
          key: s,
          type: "button",
          className: ["seg", i < step ? "done" : "", i === step ? "on" : ""].filter(Boolean).join(" "),
          onClick: () => i <= step && go(i),
          title: s
        },
        /* @__PURE__ */ import_react43.default.createElement("span", null, s)
      ))), verified && !st.config.setupDone ? /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-note ab-mt-3" }, "机器人号已经连接并核对通过。", " ", /* @__PURE__ */ import_react43.default.createElement(Btn, { small: true, onClick: useExisting }, "使用现有连接，进入面板")) : null, /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-wiz-body" }, body), /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-flex ab-wiz-foot" }, step > 0 ? /* @__PURE__ */ import_react43.default.createElement(Btn, { kind: "ghost", onClick: () => go(step - 1) }, "上一步") : null, /* @__PURE__ */ import_react43.default.createElement("div", { className: "ab-spacer" }), step < WIZ_STEPS.length - 1 ? /* @__PURE__ */ import_react43.default.createElement(Btn, { kind: "primary", disabled: !canNext, onClick: next }, "下一步") : /* @__PURE__ */ import_react43.default.createElement(
        Btn,
        {
          kind: "primary",
          onClick: async () => {
            if (!await save({ ...draft, enabled: true, dryRun: live === "dry" })) return;
            const r = await post("/setup/done");
            notify(toast, r);
            if (r.ok) {
              try {
                localStorage.removeItem("kith.wiz");
              } catch {
              }
              reload();
              onClose?.();
            }
          }
        },
        "完成，让大肥鱼上线"
      )));
    }

    // client/src/pages/KithPage.tsx
    function KithPage() {
      useStyle();
      const initialCached = (0, import_react44.useMemo)(() => PANEL_CACHE.readState(), []);
      const [st, setSt] = (0, import_react44.useState)(initialCached);
      const [err, setErr] = (0, import_react44.useState)("");
      const [draft, setDraftRaw] = (0, import_react44.useState)(() => initialCached ? clone(initialCached.config) : null);
      const setDraft = (0, import_react44.useCallback)((next) => {
        setDraftRaw((prev) => {
          if (typeof next === "function") return prev ? next(prev) : prev;
          return next;
        });
      }, []);
      const [coreReady, setCoreReady] = (0, import_react44.useState)(false);
      const [tab, setTab] = (0, import_react44.useState)(() => {
        try {
          const raw = localStorage.getItem("kith.tab") || "overview";
          return normalizeTabRoute(raw).id;
        } catch {
          return "overview";
        }
      });
      const [toastMsg, setToastMsg] = (0, import_react44.useState)(null);
      const [jump, setJump] = (0, import_react44.useState)(() => {
        try {
          const raw = localStorage.getItem("kith.tab") || "";
          return normalizeTabRoute(raw).target || null;
        } catch {
          return null;
        }
      });
      const [collapsedGroup, setCollapsedGroup] = (0, import_react44.useState)(null);
      const [hubSubTabs, setHubSubTabs] = (0, import_react44.useState)({});
      const onSubTabChange = (0, import_react44.useCallback)((pageId, subTab, userPicked) => {
        setHubSubTabs((prev) => prev[pageId] === subTab ? prev : { ...prev, [pageId]: subTab });
        if (userPicked) setJump(null);
      }, []);
      const [wizardOpen, setWizardOpen] = (0, import_react44.useState)(false);
      const [dismissedRestartVer, setDismissedRestartVer] = (0, import_react44.useState)("");
      const restartDialogRef = (0, import_react44.useRef)(null);
      const pendingRestart = st?.pendingRestart || null;
      const showRestartDialog = Boolean(pendingRestart && dismissedRestartVer !== pendingRestart.toVersion);
      (0, import_react44.useEffect)(() => {
        if (!showRestartDialog) return;
        const dlg = restartDialogRef.current;
        if (!dlg) return;
        if (!dlg.open && typeof dlg.showModal === "function") dlg.showModal();
        return () => {
          if (dlg.open && typeof dlg.close === "function") dlg.close();
        };
      }, [showRestartDialog, pendingRestart?.toVersion]);
      const [updateInfo, setUpdateInfo] = (0, import_react44.useState)(() => {
        try {
          const curVer = st?.version || "";
          const raw = localStorage.getItem("kith.updateCheckCache");
          if (!raw || !curVer) return null;
          const parsed = JSON.parse(raw);
          if (parsed?.version !== curVer || parsed?.data?.currentVersion !== curVer) return null;
          return parsed.data || null;
        } catch {
          return null;
        }
      });
      const saveUpdateCache = (next) => {
        setUpdateInfo(next);
        try {
          if (!next) localStorage.removeItem("kith.updateCheckCache");
          else localStorage.setItem("kith.updateCheckCache", JSON.stringify({ ts: Date.now(), version: st?.version || "", data: next }));
        } catch {
        }
      };
      (0, import_react44.useEffect)(() => {
        if (!st?.version) return;
        const SIX_HOURS = 6 * 60 * 60 * 1e3;
        try {
          const raw = localStorage.getItem("kith.updateCheckCache");
          if (raw) {
            const cached = JSON.parse(raw);
            const versionMatch = cached && cached.version === st.version && cached.data?.currentVersion === st.version;
            if (!versionMatch) {
              setUpdateInfo(null);
              localStorage.removeItem("kith.updateCheckCache");
            } else if (typeof cached.ts === "number" && Date.now() - cached.ts < SIX_HOURS) {
              if (cached.data) setUpdateInfo(cached.data);
              return;
            }
          }
        } catch {
        }
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        post("/update/check", { mirror: st.config?.update?.mirror }, { signal: controller?.signal }).then((r) => {
          if (r && r.ok !== false) saveUpdateCache(r);
        }).catch(() => {
        });
        return () => {
          controller?.abort();
        };
      }, [st?.version]);
      const [saving, setSaving] = (0, import_react44.useState)(false);
      const [savedFlash, setSavedFlash] = (0, import_react44.useState)(false);
      const toastTimer = (0, import_react44.useRef)(null);
      const dirtyRef = (0, import_react44.useRef)(false);
      const saveRef = (0, import_react44.useRef)(null);
      const writeLock = (0, import_react44.useRef)(false);
      const stateRevision = (0, import_react44.useRef)(0);
      const scrollRef = (0, import_react44.useRef)(null);
      const toast = (m, kind) => {
        const text = String(m || "");
        const k = kind || (/失败|出错|没成功|不能|读不到|连不上/.test(text) ? "err" : "");
        AB_TOAST.publish(text, k);
        setToastMsg({ text, kind: k });
        if (toastTimer.current) clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToastMsg(null), 3200);
      };
      (0, import_react44.useEffect)(() => () => {
        if (toastTimer.current) clearTimeout(toastTimer.current);
      }, []);
      const toastView = (msg) => {
        const p = primitives();
        return /* @__PURE__ */ import_react44.default.createElement(
          p.Toast,
          {
            key: msg.kind + ":" + msg.text,
            text: msg.text,
            tone: msg.kind === "ok" ? "success" : void 0,
            holdMs: 2200,
            onDone: () => setToastMsg(null)
          }
        );
      };
      const reload = (0, import_react44.useCallback)(async (signal) => {
        if (writeLock.current) return;
        const revision = ++stateRevision.current;
        const r = await get("/state", { signal });
        if (r?.aborted || revision !== stateRevision.current) return;
        if (!r || r.ok === false || !r.config) {
          setErr(r?.message || "读不到插件状态");
          return;
        }
        setErr("");
        if (r.home) HOST.home = r.home;
        PANEL_CACHE.writeState(r);
        setSt(r);
        if (!dirtyRef.current) setDraftRaw(clone(r.config));
      }, []);
      (0, import_react44.useEffect)(() => {
        let alive = true;
        let timer2 = null;
        let controller = null;
        const runOnce = () => {
          controller?.abort();
          controller = typeof AbortController === "function" ? new AbortController() : null;
          return reload(controller?.signal);
        };
        const schedule = () => {
          if (!alive || typeof document !== "undefined" && document.hidden) return;
          timer2 = setTimeout(async () => {
            await runOnce();
            schedule();
          }, 5e3);
        };
        const onVis = () => {
          if (!alive) return;
          if (document.hidden) {
            if (timer2) clearTimeout(timer2);
            timer2 = null;
            return;
          }
          if (timer2) clearTimeout(timer2);
          runOnce().finally(() => {
            if (alive) schedule();
          });
        };
        runOnce().finally(() => {
          if (!alive) return;
          setCoreReady(true);
          schedule();
        });
        if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("visibilitychange", onVis);
        return () => {
          alive = false;
          if (timer2) clearTimeout(timer2);
          controller?.abort();
          stateRevision.current++;
          if (typeof document !== "undefined" && document.removeEventListener) document.removeEventListener("visibilitychange", onVis);
        };
      }, [reload]);
      const go = (id, target) => {
        const resolved = normalizeTabRoute(id, target);
        setTab(resolved.id);
        setCollapsedGroup(null);
        const nextJump = resolved.target?.section || resolved.target?.setting || resolved.target?.subTab ? { ...resolved.target } : null;
        setJump(nextJump);
        if (!resolved.target?.section) scrollRef.current?.scrollTo(0, 0);
        try {
          localStorage.setItem("kith.tab", resolved.id);
        } catch {
        }
      };
      (0, import_react44.useEffect)(() => {
        if (!jump?.section) return;
        const root = scrollRef.current;
        if (!root) return;
        function reveal() {
          const section = document.getElementById("ab-section-" + jump.section);
          if (!root.contains(section)) return false;
          for (let parent = section; parent && parent !== root; parent = parent.parentElement) {
            if (parent.tagName === "DETAILS") parent.open = true;
          }
          const focus = section.tagName === "DETAILS" ? section.querySelector("summary") : section;
          focus?.focus({ preventScroll: true });
          section.scrollIntoView({ block: "start" });
          return true;
        }
        if (reveal()) return;
        const observer = new MutationObserver(() => {
          if (reveal()) observer.disconnect();
        });
        observer.observe(root, { childList: true, subtree: true });
        const timer2 = setTimeout(() => observer.disconnect(), 8e3);
        return () => {
          observer.disconnect();
          clearTimeout(timer2);
        };
      }, [jump]);
      const dirty = (0, import_react44.useMemo)(() => !!(st && draft) && JSON.stringify(draft) !== JSON.stringify(st.config), [st, draft]);
      dirtyRef.current = dirty;
      const save = async (body = draft || void 0, immediate = false) => {
        if (writeLock.current || !body) return false;
        writeLock.current = true;
        stateRevision.current++;
        setSaving(true);
        try {
          const r = await post("/save", body);
          if (r.ok === false || !r.config) {
            toast(r.message || "保存失败", "err");
            return false;
          }
          PANEL_CACHE.writeState(r);
          setSt(r);
          setErr("");
          if (immediate && dirtyRef.current) {
            const cfgObj = r.config;
            const applied = Object.fromEntries(Object.keys(body).map((key) => [key, cfgObj[key]]));
            setDraft((current3) => ({ ...current3, ...applied }));
          } else {
            dirtyRef.current = false;
            setDraftRaw(clone(r.config));
          }
          toast(r.message || "保存好了", "ok");
          setSavedFlash(true);
          setTimeout(() => setSavedFlash(false), 2400);
          return true;
        } finally {
          writeLock.current = false;
          setSaving(false);
        }
      };
      saveRef.current = save;
      (0, import_react44.useEffect)(() => {
        const onKey = (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && dirtyRef.current) {
            e.preventDefault();
            saveRef.current?.();
          }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
      }, []);
      if (!st || !draft) {
        if (err) {
          return /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-root" }, /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-standalone" }, /* @__PURE__ */ import_react44.default.createElement(
            ErrorBlock,
            {
              title: "暂时无法读取 Kith",
              message: err,
              hint: "插件可能正在重载；也可以去日志页看细节。",
              onRetry: () => reload()
            }
          )));
        }
        return /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-root" }, /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-workspace" }, /* @__PURE__ */ import_react44.default.createElement("aside", { className: "ab-rail" }, /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-rail-skel" }, Array.from({ length: 8 }, (_, i) => /* @__PURE__ */ import_react44.default.createElement("div", { key: i, className: "ab-skel ab-skel-line" })))), /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-stage" }, /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-content" }, /* @__PURE__ */ import_react44.default.createElement(Skeleton, { kind: "card", label: "正在读取插件状态" }), /* @__PURE__ */ import_react44.default.createElement(Skeleton, { kind: "row", rows: 4, label: "正在读取插件状态" })))));
      }
      const cfg = st.config;
      const qqConn = st.onebot.state === "connected" && !st.onebot.problem;
      const connectedOthers = (st.channels || []).filter((c) => c.platform !== "qq" && (c.ready === true || c.state === "connected"));
      const totalConnected = (qqConn ? 1 : 0) + connectedOthers.length;
      const anyConnecting = st.onebot.state === "connecting" || (st.channels || []).some((c) => c.state === "connecting");
      const anyAdded = addedPlatformItems(cfg, st).length > 0;
      const connectedLoginNick = (st.channels || []).find((c) => (c.ready === true || c.state === "connected") && c.login?.nickname)?.login?.nickname;
      const connection = totalConnected > 0 ? {
        ok: true,
        cls: "ok",
        text: totalConnected === 1 ? qqConn ? "QQ 已连接" : `${connectedOthers[0].label} 已连接` : `${totalConnected} 个平台已连接`,
        detail: ""
      } : {
        ok: false,
        cls: cfg.enabled && anyConnecting ? "warn" : cfg.enabled ? "err" : "",
        text: cfg.enabled ? anyAdded ? "平台未就绪" : "等待接入平台" : "平台未连接",
        detail: ""
      };
      const persona = (st.personas || []).find((p) => p.id === cfg.persona.current);
      const displayName = connectedLoginNick || st.onebot.login?.nickname || persona?.name || "大肥鱼";
      const props = {
        st,
        draft,
        setDraft,
        save,
        toast,
        reload,
        go,
        jump,
        connection,
        displayName,
        coreReady,
        openWizard: () => setWizardOpen(true),
        pageState: { loading: !st, error: err, retry: reload },
        updateInfo: updateInfo && (!updateInfo.currentVersion || updateInfo.currentVersion === st?.version) ? updateInfo : null,
        onUpdateInfo: saveUpdateCache,
        onSubTabChange
      };
      const showWizard = !cfg.setupDone || wizardOpen;
      const mods = st.modules || [];
      const tabs = visibleTabs(st, cfg);
      const { embeddedModules, groups, current: current2, group, body: Body, tabDirty } = buildPageModel({
        mods,
        tabs,
        tab,
        draft,
        cfg,
        dirty,
        tabContent: TAB_CONTENT,
        extPage: ExtPage
      });
      if (showWizard) {
        return /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-root", ref: scrollRef }, /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-standalone" }, /* @__PURE__ */ import_react44.default.createElement(TabBoundary, { title: "初始化向导这一步出错了", hint: "可以重试当前步骤，或先重载页面。", onHome: cfg.setupDone ? () => setWizardOpen(false) : void 0 }, /* @__PURE__ */ import_react44.default.createElement(Wizard, { st, draft, setDraft, save, toast, reload, onClose: () => setWizardOpen(false) })), toastMsg && !AB_TOAST.hosted() ? toastView(toastMsg) : null));
      }
      const activeSubTab = (() => {
        let stored = "";
        try {
          stored = localStorage.getItem("kith.subtab." + current2.id) || "";
        } catch {
        }
        const fromJumpSection = jump?.section ? sectionSubTabFor(current2.id, jump.section) : void 0;
        return resolveHubSubTab(current2.id, st, [jump?.subTab, fromJumpSection, hubSubTabs[current2.id], stored]);
      })();
      const activeSections = visibleSectionsFor(current2.id, st, activeSubTab);
      return /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-root", ref: scrollRef }, /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-workspace" }, /* @__PURE__ */ import_react44.default.createElement(
        WorkspaceNav,
        {
          groups,
          current: current2,
          go,
          dirtyOf: tabDirty,
          version: st.version,
          hasUpdate: Boolean(updateInfo && (!updateInfo.currentVersion || updateInfo.currentVersion === st?.version) && updateInfo.hasUpdate),
          pendingRestart: Boolean(st.pendingRestart),
          collapsedGroup,
          toggleGroup: (id) => setCollapsedGroup((old) => old === id ? null : id)
        }
      ), /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-stage" }, /* @__PURE__ */ import_react44.default.createElement("header", { className: "ab-topbar" }, /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-breadcrumb" }, navIcon(group.icon), group.label, current2.id === "overview" ? null : /* @__PURE__ */ import_react44.default.createElement(import_react44.Fragment, null, /* @__PURE__ */ import_react44.default.createElement("span", { "aria-hidden": true }, "/"), /* @__PURE__ */ import_react44.default.createElement("b", null, current2.label))), /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-top-actions" }, /* @__PURE__ */ import_react44.default.createElement(FeatureFinder, { groups, go, st, embeddedModules }), /* @__PURE__ */ import_react44.default.createElement(
        RunControls,
        {
          cfg,
          busy: saving,
          onToggle: (enabled) => save({ enabled }, true),
          onMode: (mode) => save({ debug: mode === "调试模式", dryRun: mode !== "正式模式" }, true)
        }
      ))), group.pages.length > 1 ? /* @__PURE__ */ import_react44.default.createElement(PageNav, { key: group.id, group, current: current2, go, dirtyOf: tabDirty, expanded: collapsedGroup !== group.id }) : null, /* @__PURE__ */ import_react44.default.createElement(SectionNav, { pageId: current2.id, go, sections: activeSections, activeId: jump?.section, subTab: activeSubTab }), /* @__PURE__ */ import_react44.default.createElement("div", { key: current2.id, className: "ab-content", role: "region", "aria-label": current2.label }, current2.id === "overview" ? null : /* @__PURE__ */ import_react44.default.createElement("h1", { className: "ab-page-title" }, current2.label), err ? /* @__PURE__ */ import_react44.default.createElement(ErrorBlock, { title: "读不到插件状态", message: err, hint: "插件可能正在重载；也可以看一下日志页。", onRetry: () => reload() }) : null, /* @__PURE__ */ import_react44.default.createElement(TabBoundary, { key: current2.id, onHome: () => go("overview") }, Body ? /* @__PURE__ */ import_react44.default.createElement(Body, { ...props, mod: current2.ext, platformId: current2.platformId }) : null), (embeddedModules[current2.id] || []).map((m) => /* @__PURE__ */ import_react44.default.createElement(Card, { key: m.id, fold: "module-" + m.id, title: m.name }, /* @__PURE__ */ import_react44.default.createElement(TabBoundary, { key: m.id, title: "扩展模块「" + m.name + "」出错了", onHome: () => go("overview") }, /* @__PURE__ */ import_react44.default.createElement(ExtPage, { ...props, mod: m.id, embedded: true })))), dirty ? /* @__PURE__ */ import_react44.default.createElement(
        SaveBar,
        {
          state: "dirty",
          saving,
          isMac: isMacLike(),
          onSave: () => save(),
          onReset: () => setDraft(clone(cfg))
        }
      ) : savedFlash ? /* @__PURE__ */ import_react44.default.createElement(SaveBar, { state: "saved" }) : null))), toastMsg && !AB_TOAST.hosted() ? toastView(toastMsg) : null, /* @__PURE__ */ import_react44.default.createElement(GlobalConfirmHost, null), showRestartDialog && pendingRestart ? /* @__PURE__ */ import_react44.default.createElement(
        "dialog",
        {
          ref: restartDialogRef,
          className: "ab-restart-dialog",
          "aria-labelledby": "kith-restart-title",
          onCancel: (e) => {
            e.preventDefault();
            setDismissedRestartVer(pendingRestart.toVersion);
          }
        },
        /* @__PURE__ */ import_react44.default.createElement("h1", { id: "kith-restart-title", className: "ab-restart-title" }, "Kith 已更新至 v" + pendingRestart.toVersion),
        /* @__PURE__ */ import_react44.default.createElement("p", { className: "ab-restart-desc" }, "已通过 ", /* @__PURE__ */ import_react44.default.createElement("b", null, pendingRestart.usedSource), " 完成更新，当前内存仍运行 ", /* @__PURE__ */ import_react44.default.createElement("code", null, "v" + pendingRestart.fromVersion), "。"),
        /* @__PURE__ */ import_react44.default.createElement("p", { className: "ab-restart-tip" }, "请按 ⌘ + Q 彻底退出 DeepSeek Harness，再重新打开即可生效。"),
        /* @__PURE__ */ import_react44.default.createElement("div", { className: "ab-restart-actions" }, /* @__PURE__ */ import_react44.default.createElement(
          "button",
          {
            type: "button",
            className: "primary",
            "data-variant": "primary",
            autoFocus: true,
            onClick: () => setDismissedRestartVer(pendingRestart.toVersion)
          },
          "我知道了（稍后重启）"
        ))
      ) : null);
    }
    function KithEntry() {
      return /* @__PURE__ */ import_react44.default.createElement(ErrorBoundary, { title: "面板遇到了意外错误", hint: "点击再试一次恢复界面，或刷新当前插件面板。" }, /* @__PURE__ */ import_react44.default.createElement(KithPage, null));
    }
    function apply(ctx) {
      const slots = ctx.get("slots");
      if (slots === void 0) return;
      try {
        primitives();
      } catch (error) {
        slots.inject("main", () => slots.register({ name: "main", key: PANEL_ID }, () => /* @__PURE__ */ import_react44.default.createElement(MissingPrimitivesPage, { error })));
        slots.inject("sidebar.panellist", () => slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 20, label: () => "Kith" }, WhaleIcon));
        return;
      }
      slots.inject("main", () => slots.register({ name: "main", key: PANEL_ID }, KithEntry));
      slots.inject("sidebar.panellist", () => slots.register({ name: "sidebar.panellist", id: PANEL_ID, order: 20, label: () => "Kith" }, WhaleIcon));
      try {
        slots.inject("shell.overlay", () => slots.register({ name: "shell.overlay", id: PANEL_ID + "-toasts" }, Toaster));
      } catch {
      }
    }

    // client/src/index.ts
    var __panelTest = {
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
      Security,
      formatDiskBytes,
      summarizePackages,
      venvStatusMeta,
      binarySourceLabel,
      totalCacheBytes,
      Platforms,
      PaintGallery,
      useField,
      buildPageModel,
      isPlatformAdded,
      addedPlatformItems,
      buildClearedPlatformSavePatch,
      PLATFORM_CATALOG
    };
    return module.exports;
  },
});
