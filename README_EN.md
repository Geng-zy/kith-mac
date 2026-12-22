<div align="center">

<img src="assets/platform-banner.svg" alt="Kith for macOS: 8-Platform AI Companion, Memory, Voice & Creation" width="100%">

# Kith for macOS

**Full-featured multi-platform AI companion plugin for Apple Silicon macOS and DeepSeek Harness (`desktop` / `web` / `headless`).**

8 on-demand chat platforms · Shared SQLite v5 + visual memory · 3-tier anti-AI-smell humanize funnel · 16 natively integrated features · Permissioned user extensions · 16GB MFLUX multi-preset imagegen · Node 24 zero runtime dependencies

[![Release](https://img.shields.io/github/v/release/Geng-zy/kith-mac?style=flat-square&label=release)](https://github.com/Geng-zy/kith-mac/releases/latest)
[![Tests](https://img.shields.io/badge/tests-2084%20passing-0f766e?style=flat-square)](#development--testing)
[![Node](https://img.shields.io/badge/node-%E2%89%A524-339933?style=flat-square&logo=node.js&logoColor=white)](package.json)
[![Dependencies](https://img.shields.io/badge/runtime%20deps-0-0f766e?style=flat-square)](package.json)
[![Lint](https://img.shields.io/badge/oxlint-0%20warnings-0f766e?style=flat-square)](#development--testing)
[![Architecture](https://img.shields.io/badge/arch-0%20violations%20%7C%20DAG-0f766e?style=flat-square)](#development--testing)
[![License](https://img.shields.io/badge/license-MIT-1e293b?style=flat-square)](LICENSE)

[Latest Release](https://github.com/Geng-zy/kith-mac/releases/latest) · [Install & Upgrade](#install--upgrade) · [Core Capabilities](#core-capabilities) · [UI Tour](#workbench-tour) · [Manual](docs/USER-MANUAL.md) · [中文](README.md)

</div>

<img src="assets/platform-architecture.svg" alt="Kith architecture: DSH Host, 8 Platform Adapters, L2 Capability Matrix, Mind & Creation Layers" width="100%">

## What It Is

**Kith** is the Apple Silicon macOS edition of a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) companion plugin supporting `desktop`, `web`, and `headless` profiles. It unifies 8 messaging platforms, a 3-tier pre-send natural-speech humanize funnel, persistent memory and personality evolution, proactive outreach and reminders, multi-engine voice & RVC song covers, local MLX / MFLUX inference, multi-backend video understanding & generation, Bilibili integration, and a permissioned user extension engine behind one **Porcelain / Obsidian + Deep Sea Teal** desktop workbench — all sharing a single mind.

```text
DeepSeek Harness (desktop / web / headless)
   └── Kith Host (host.js + host/*, React TSX -> client/client.js)
          ├── ChannelManager & L2 Capability Matrix (features / can / require)
          │     ├── QQ (OneBot v11 WS/HTTP + Qzone)
          │     ├── Telegram (Bot API long polling)
          │     ├── Feishu / Lark (PBBP2 WS / encrypted Webhook)
          │     ├── QQ Official Bot (Gateway WS / Ed25519 Webhook)
          │     ├── DingTalk (Stream Mode / sessionWebhook / signed callback)
          │     ├── WeCom (AES-256-CBC Webhook / optional WS relay)
          │     ├── WeChat ClawBot (iLink QR auth · 0o600 credential isolation)
          │     └── Generic Bridge (outbound WS / HMAC Webhook)
          └── Shared Mind, Native Features & Permissioned Extensions
                ├── Mind Core (SQLite Schema v5 · FTS5 · SAVEPOINT · life journal/threads/lore · cross-platform binding)
                ├── 16 Native Built-in Features (9 general + 7 QQ, statically wired) + 3-Tier Humanize Funnel
                ├── User Extensions Engine (~/Kith/extensions/<id>/ · 9 permissions · SHA-256 TOFU · Safe Mode)
                └── 24/7 Hardening (atomic/durable writes · log disk caps · SSRF/CSRF · Webhook replay window)
```

---

## Core Capabilities

### 1. 8 On-Demand Platforms & L2 Capability Matrix
Platforms are added on demand via **"+ Add Platform"**, keeping unused adapters hidden from the sidebar and wiping credentials + QR state cleanly upon removal.

| Platform | Transport & Auth | Key Capabilities | Config Location |
| --- | --- | --- | --- |
| **QQ** | OneBot v11 WS / HTTP (SnowLuma, NapCat, LLOneBot) | Private/group chat, deep quote lookup, full forward expansion, tactful recall awareness, typing debounce, short-video keyframes, JSON/XML cards, voice/files, reactions, group admin, **Qzone diary & visual social** | `Platforms → QQ` (unified Connection + Qzone tabs) |
| **Telegram** | Bot API long polling (no public port) | Private/group/topics (threads), Markdown, quote replies, multipart image upload, `uncertain` no-resend guard | `Platforms → Telegram` |
| **Feishu / Lark** | PBBP2 binary WebSocket / encrypted Webhook | Private/group `@` detection, quotes, Markdown, image/file transfer, Lark domain switch | `Platforms → Feishu / Lark` |
| **QQ Official Bot** | Gateway WebSocket / Ed25519 Webhook | C2C & group `@` interactions, monotonic `msg_seq`, sandbox mode, Markdown, files/images, strict `op=13` signature check | `Platforms → QQ Official Bot` |
| **DingTalk** | Stream Mode / signed Webhook | `sessionWebhook` fast reply + OpenAPI fallback, Markdown, private/group `@` | `Platforms → DingTalk` |
| **WeCom** | AES-256-CBC Webhook (`GET echostr`) / optional WS relay | Linear ReDoS-safe XML parser, Markdown, image & file delivery | `Platforms → WeCom` |
| **WeChat ClawBot** | iLink QR login (`core.qr` + `0o600` credential store) | Long-polling send/receive, quotes, files, SILK/FFmpeg voice fallback, auto-pause on expiry | `Platforms → WeChat ClawBot` |
| **Generic Bridge** | Outbound WebSocket / `HMAC-SHA256` Webhook | Standard bidirectional JSON bridge with redirect-disabled outbound POST | `Platforms → Generic Bridge` |

- Extends the 15 canonical `CAPS` keys with an **L2 capability matrix** (`features`, `can`, `require`), statically integrates all **16 built-in capabilities** (9 general + 7 QQ features, zero dynamic forks or 5s disk polling), exposes unified cross-platform canonical tool names (`draw_image`, `song_cover`, `generate_video`, `group_admin`), and degrades gracefully across platforms.
- **3-Tier Pre-Send Humanize Funnel (`chat.humanize`)**: Covers text and voice bubbles with Tier 1 0ms deterministic scrubbing (customer-service closings, stage-direction parentheses/asterisks, stray list prefixes — never dropping emptied messages), Tier 2 0ms smell detector covering 4 AI-smell families (including short 3–12 char DeepSeek melodrama), custom `clicheFilters`, and 6-turn anti-repetition (0ms / 0-token pass-through for natural banter), and Tier 3 lean single-shot rewrite defaulting to the active provider's DeepSeek Flash + `low` reasoning effort with strict fail-open fallback so rewritten natural replies enter history and memory cleanly.

### 2. Long-Term Mind (SQLite Schema v5), Autonomous Life & Cross-Platform Identity
- **SQLite Schema v5, Visual Memory & Transactional Safety**: Enables `foreign_keys = ON`, `cache_size = -16000`, `temp_store = MEMORY`; persists `life_threads`, `shared_lore`, `inner_journal`, and `visual_memories` (chat images, FFmpeg short-video keyframes, and Qzone friend images, default 30/day cap, strictly scoped per window) alongside partial expression indexes, nested `SAVEPOINT` with LIFO `onRollback`, and `TRUNCATE`/`PASSIVE` WAL checkpoints; supports safe **"Fresh Start" (`mind.resetMemory`)** in **System → Backup & Restore** with automatic pre-reset SQLite snapshots.
- **Real-World Calendar & Safe Web Grounding**: Zero-dependency Meeus astronomical solar longitude calculation (24 Chinese solar terms, 1900–2100) + Node 24 ICU Chinese lunar festivals (accurate 29th/30th New Year's Eve) & solar holidays naturally injected into context with 0 extra tokens on ordinary days; built-in read-only `web_search` & `web_read` tools (`web.enabled`) supporting SearXNG or key-free Bing/DuckDuckGo fallback with strict SSRF guards, MIME/512 KiB caps, ReDoS-safe parsing, random-nonce prompt-injection fences, and per-session rate limiting.
- **Hybrid Search & Associative Recall**: Queries of `>= 3` code points route through `episodes_fts` (FTS5) with associative recall and detail retention; `rows(ids)` uses a single cached `json_each(?)` statement; supports remote or bundled offline Chinese embeddings + rerank, and configurable 180-day `perception` pruning.
- **Humanized Circadian Rhythm, Emotions, Personality & 3-Tier Privacy**: Weekend sleep shift, afternoon naps, active-chat `stayUp`, and time-aware meals; 12 decaying/blended emotions with sleep softening; 19-trait reversible personality evolution, interactive relationship constellation graph, and strict 3-tier relation/memory privacy isolation.
- **Off-Screen Autonomous Life & Proactive Care**: Zero-remote-cost local MLX (or deterministic fallback) autonomous Bilibili browsing (`motivation.autonomousBili`), shareable autonomous paintings/covers with anti-repetition, panel-managed **Life Journal** & **Open Life Threads**, concrete outreach with backoff, `set_reminder` / `close_reminder`, and opt-in `motivation.proactiveSocial` sharing (default off, zero private leaks).
- **Cross-Platform Identity Binding**: 10-minute high-entropy binding codes (single-use, brute-force lock, takeover guard) and transactional `unlinkPerson` in `Mind → Relationships` to carry shared memories cleanly across platforms while keeping private chats isolated.

### 3. Bilibili, Multi-Backend Video & Permissioned User Extensions
- **Bilibili Native Feature (`bili`)**: Unified `core.qr` login (`0o600` persistence, `-101/-111/-352/-412` auto-pause), strict official-host SSRF allowlist & `b23.tv` expansion, WBI request signing, `bili_inspect_video` / `bili_search` / `bili_share` / `bili_dynamic` tools, subtitle/danmaku/top-comment extraction, per-group queue & cooldown limits, and paginated screenshot gallery.
- **Video Understanding & Generation (`video-understand` / `video`)**: Three-tier understanding pipeline (platform subtitles → audio ASR → managed FFmpeg frame extraction + VLM) with content-hash caching; video generation supports MiniMax Hailuo and custom async HTTP backends with sender confirmation gate, optional prompt expansion, and post-generation 4-frame VLM inspection.
- **Permissioned User Extensions Engine (`~/Kith/extensions/<id>/`)**: Drop a `manifest.json` + `index.mjs` into `~/Kith/extensions/<id>/` to add custom tools (`ext_<id>_*`), commands, message hooks, timers, media delivery, LLM helpers, controlled mind API, `/kith/api/ext/<id>/*` routes, declarative settings/actions, and sandboxed UI (`<iframe sandbox="allow-scripts">` without `allow-same-origin`). Enforces 9 declarative permissions, length-prefixed SHA-256 TOFU trust verification (auto-pauses on code changes), global Safe Mode, and per-extension timeout/error isolation from **System → Extensions**.

### 4. Multi-Engine Voice, ImageGen, Stickers & RVC Song Covers
- **TTS & ASR**: **Doubao / Volcano v3** (Seed-TTS 1.0/2.0 matching & presets), **Fish Audio** (multi-key pool & balance check), **Breeze**, **Edge-TTS** (reusing existing `Applio/.venv` or isolated lightweight `~/Kith/pyenv` decoupled from `rvc/`), macOS `say`, and custom HTTP TTS; Cloud/DSH ASR + RVC voice conversion.
- **Image Generation & Local MLX/MFLUX**: Supports `openai`, `seedream`, `xai`, `gemini`, `sensenova`, `comfyui`, `custom`, `codex`, and Apple Silicon `local` (16GB-friendly MFLUX presets `Z-Image-Turbo` / `FLUX.2-klein` / `Qwen-Image-2.1` with legacy Qwen compatibility, `truststore` SSL fix, `auto`/`hf-mirror`/`modelscope`/`huggingface` multi-source downloads, custom models, and local `.safetensors` style LoRAs), plus multi-reference appearance images and local gallery.
- **Unified Runtime Governance & APFS Deduplication**: Shared `uv 0.13.7` and managed `Python 3.13.18` live cleanly under `~/Kith/runtime/` (upgraded installations auto-migrate from legacy `~/Kith/mind/` with zero symlinks left behind and in-place venv rewriting), cross-environment package alignment maximizes macOS APFS copy-on-write sharing across all 5 managed venvs alongside unified `~/Kith/cache/{uv,hf}`, shared `~/Kith/bin/ffmpeg`, and local `Qwen3.5-9B-mlx4` inner-thought inference. Manage disk usage, one-click repair, whitelisted cache cleanup, and confirmed venv removal (preserving models and mind data) from **System → Security & Local Runtime → Runtime Environment**.
- **RVC Cover Songs (`song`)**: Netease search & Node 24 native resumable download → `audio-separator` (Leap Xe default) → `Applio` RVC conversion & remix → voice note delivery.

### 5. 24/7 Reliability & Security Hardening
- **Crash-Safe Persistence**: Atomic writes with `fsync` (`writeFileDurable`) across config, session maps, usage ledger (flushed on shutdown via `flushUsage()`), task state, stickers, knowledge base, and paintings; line-tolerant JSONL chatlog parsing.
- **Disk & Network Guardrails**: Per-file & directory-level (100 MB default) log rotation/caps, SSRF DNS checks (`strict` / `loose`), loopback/trusted-proxy + Host + CSRF guards, Webhook `±5 min` replay protection, `0o600` credential files, and universal token redaction.

---

## Install & Upgrade

### Prerequisites
- **OS & Runtime**: Apple Silicon macOS (`darwin/arm64` recommended), Node.js `>= 24.0.0`
- **Host**: [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`desktop`, `web`, or `headless` profile; verified against DSH Desktop `0.2.2-rc.3`)
- **Gateway (when using QQ)**: An OneBot v11 gateway such as [SnowLuma](https://github.com/SnowLuma/SnowLuma.Docker.Framework), NapCat, or LLOneBot with a dedicated bot account.

### Option A: Online Direct Install (Recommended, Version-Free)
> Quit DeepSeek Harness Desktop (`⌘ + Q`) before installing; for the Web profile, replace `--profile desktop` with `--profile web`. If `dsh` is not globally symlinked, use the full path: `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`.

```bash
dsh plugin --profile desktop add https://github.com/Geng-zy/kith-mac/releases/latest/download/dsh-kith-latest.tgz
```
> Upgrade tip: If you previously installed via this URL, append `--force` when upgrading via `dsh-kith-latest.tgz` (to bypass `pnpm` URL caching), or click **One-Click Update** in Kith **System → About**.

### Option B: Offline `.tgz` Release Install
1. Download `dsh-kith-4.0.0.tgz` (or `dsh-kith-latest.tgz`) from [GitHub Releases](https://github.com/Geng-zy/kith-mac/releases/latest).
2. Create a backup from **System → Backup & Restore** before upgrading.
3. Quit DeepSeek Harness Desktop (`⌘ + Q`) and install offline using the DSH CLI (zero runtime `dependencies` required):
   ```bash
   dsh plugin --profile desktop add ./dsh-kith-*.tgz
   ```

### Option C: Build from Source (`main`)
```bash
git clone https://github.com/Geng-zy/kith-mac.git
cd kith-mac

npm install            # dev tooling only (tsc / oxlint / depcruise / esbuild)
npm run build:client   # compiles client/src/** -> client/client.js
npm pack --ignore-scripts
dsh plugin --profile desktop add ./dsh-kith-*.tgz
```

---

## Workbench Tour

Redesigned with **Porcelain / Obsidian + Deep Sea Teal** tokens, automatic light/dark theme parity, responsive narrow/wide layouts, `⌥ K` command/setting palette, and inline confirmations for destructive actions.

<p><strong>Overview (Porcelain Light & Obsidian Dark)</strong> · Run mode, live connection status, daily metrics, and quick actions</p>
<img src="docs/screenshots/kith-workbench-overview.png" alt="Workbench Overview (Porcelain Light)" width="100%">
<img src="docs/screenshots/kith-theme-dark.png" alt="Workbench Overview (Obsidian Dark)" width="100%">

<details>
<summary>Expand additional screenshots (Multi-Platform / Unified QQ / Bilibili / Finder / Mind / Media / Security / States)</summary>

<img src="docs/screenshots/kith-platforms.png" alt="Platforms Overview" width="100%">
<img src="docs/screenshots/kith-platforms-picker.png" alt="Add Platform Picker Modal" width="100%">
<img src="docs/screenshots/kith-qq.png" alt="Unified QQ View" width="100%">
<img src="docs/screenshots/kith-bili.png" alt="Bilibili Module" width="100%">
<img src="docs/screenshots/kith-search.png" alt="Feature Finder" width="100%">
<img src="docs/screenshots/kith-mind-now.png" alt="Mind State & Thoughts" width="100%">
<img src="docs/screenshots/kith-relationships.png" alt="Relationship Graph" width="100%">
<img src="docs/screenshots/kith-mind-settings.png" alt="Mind Parameters" width="100%">
<img src="docs/screenshots/kith-mind-settings-error.png" alt="Field Validation" width="100%">
<img src="docs/screenshots/kith-whitelist.png" alt="Permissions & Allowlist" width="100%">
<img src="docs/screenshots/kith-stickers.png" alt="Visual Creation · Stickers" width="100%">
<img src="docs/screenshots/kith-song.png" alt="Voice & Cover · RVC Pipeline" width="100%">
<img src="docs/screenshots/kith-backup.png" alt="Backup & Restore" width="100%">
<img src="docs/screenshots/kith-security.png" alt="Security & Local Runtime" width="100%">
<img src="docs/screenshots/kith-modules.png" alt="Permissioned User Extensions" width="100%">
<img src="docs/screenshots/kith-error-state.png" alt="Inline Error Block" width="100%">
<img src="docs/screenshots/kith-empty-state.png" alt="Instructional Empty State" width="100%">
<img src="docs/screenshots/kith-narrow.png" alt="Narrow 620px Viewport" width="100%">

</details>

---

## Development & Testing

Requires **Node.js `>= 24.0.0`** with zero runtime dependencies.

```bash
npm run build:client     # esbuild client/src/** -> client/client.js
npm run typecheck        # strict TypeScript + checkJs (0 errors, 0 any)
npm run lint             # oxlint src client/src scripts (0 warnings, 0 errors)
npm run arch:check       # dependency-cruiser DAG enforcement (0 violations, 0 circular)
npm run check            # syntax check across codebase
npm run inventory        # update docs/REPO-INVENTORY.md (0 unreviewed required)
npm test                 # parallel unit suite + serial E2E (2084 offline tests)
```

Offline mind replay and headless Chrome UI baseline verification:

```bash
npm run mind:replay
npm run mind:privacy
node scripts/ui-shot.mjs
node scripts/verify-release.mjs --skip-remote
```

---

## Credits & License

Maintained by [Geng-zy](https://github.com/Geng-zy), originally forked from [aureth-labs/dsh-kith](https://github.com/aureth-labs/dsh-kith) `v1.2.0` and rebuilt on `ag-optimize` with strict TypeScript, zero-cycle DAG layering, Porcelain/Obsidian UI, and an 8-platform adapter suite.

- License: [MIT](LICENSE) · Third-party notices: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)
- Documentation: [User Manual](docs/USER-MANUAL.md) · [Features & Implementation](docs/FEATURES-AND-IMPLEMENTATION.md) · [Design Notes](docs/DESIGN.md) · [External Acceptance](docs/EXTERNAL-ACCEPTANCE.md) · [Extension Tutorial](docs/MODULE-TUTORIAL.md) · [Host Compatibility](docs/HOST-COMPAT.md) · [Changelog](CHANGELOG.md)
