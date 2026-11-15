
<p align="center">
  <img src="src/assets/logo.svg" width="128" height="128" alt="MatchaClaw Logo" />
</p>

<h1 align="center">MatchaClaw</h1>

<p align="center">
  <strong>The Desktop Interface for OpenClaw AI Agents</strong>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#why-MatchaClaw">Why MatchaClaw</a> •
  <a href="#getting-started">Getting Started</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#development">Development</a> •
  <a href="#contributing">Contributing</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/platform-MacOS%20%7C%20Windows%20%7C%20Linux-blue" alt="Platform" />
  <img src="https://img.shields.io/badge/electron-40+-47848F?logo=electron" alt="Electron" />
  <img src="https://img.shields.io/badge/react-19-61DAFB?logo=react" alt="React" />
  <a href="https://discord.com/invite/84Kex3GGAh" target="_blank">
  <img src="https://img.shields.io/discord/1399603591471435907?logo=discord&labelColor=%20%235462eb&logoColor=%20%23f5f5f5&color=%20%235462eb" alt="chat on Discord" />
  </a>
  <img src="https://img.shields.io/github/downloads/ValueCell-ai/MatchaClaw/total?color=%23027DEB" alt="Downloads" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="License" />
</p>

<p align="center">
  English | <a href="README.zh-CN.md">简体中文</a> | <a href="README.ja-JP.md">日本語</a> | <a href="README.ru-RU.md">Русский</a>
</p>

---

## Overview

**MatchaClaw** bridges the gap between powerful AI agents and everyday users. Built on top of [OpenClaw](https://github.com/OpenClaw), it transforms command-line AI orchestration into an accessible, beautiful desktop experience—no terminal required.

Whether you're automating workflows, managing AI-powered channels, or scheduling intelligent tasks, MatchaClaw provides the interface you need to harness AI agents effectively.

MatchaClaw comes pre-configured with best-practice model providers and natively supports Windows as well as multi-language settings. Of course, you can also fine-tune advanced configurations via **Settings → Advanced → Developer Mode**.

<p align="center"><strong>For enterprise editions, dedicated service support, or tailored deployment guidance for your business scenario, contact <a href="mailto:public@valuecell.ai">public@valuecell.ai</a>.</strong></p>

---
## Screenshot

<p align="center">
  <img src="resources/screenshot/chat.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/cron_task.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/skills.png" style="width: 100%; height: auto;">
</p>

<!-- <p align="center">
  <img src="resources/screenshot/channels.png" style="width: 100%; height: auto;">
</p> -->

<p align="center">
  <img src="resources/screenshot/dashboard.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/settings.png" style="width: 100%; height: auto;">
</p>

---

## Why MatchaClaw

Building AI agents shouldn't require mastering the command line. MatchaClaw was designed with a simple philosophy: **powerful technology deserves an interface that respects your time.**

| Challenge | MatchaClaw Solution |
|-----------|----------------|
| Complex CLI setup | One-click installation with guided setup wizard |
| Configuration files | Visual settings with real-time validation |
| Process management | Automatic gateway lifecycle management |
| App updates | Startup update checks with prompts before downloading or installing |
| Multiple AI providers | Unified provider configuration panel |
| Skill/plugin installation | Built-in skill marketplace and management |

When you enable a managed plugin from the Plugins page, MatchaClaw now applies that plugin's backend-owned default setup in the same lifecycle pass. For example, enabling `memory-lancedb-pro` automatically binds the memory slot and defaults its embedding backend to local MiniLM without requiring manual `openclaw.json` edits.
The Plugins page only manages MatchaClaw-owned capability plugins; channel plugins are managed from Channels, and OpenClaw bundled plugins stay under OpenClaw's control.

### OpenClaw Inside

MatchaClaw is built directly upon the official **OpenClaw** core. Instead of requiring a separate installation, we embed the runtime within the application to provide a seamless "battery-included" experience.

We are committed to maintaining strict alignment with the upstream OpenClaw project, ensuring that you always have access to the latest capabilities, stability improvements, and ecosystem compatibility provided by the official releases.

---

## Features

### 🎯 Zero Configuration Barrier
Complete the entire setup—from installation to your first AI interaction—through an intuitive graphical interface. No terminal commands, no YAML files, no environment variable hunting.

### 💬 Intelligent Chat Interface
Communicate with AI agents through a modern chat experience. Support for multiple conversation contexts, message history, and rich content rendering with Markdown, including GitHub-style tables and KaTeX-powered LaTeX math via `$inline$`, `$$block$$`, `\\(inline\\)`, and `\\[block\\]`. The live thread keeps the latest 30 messages responsive, while full transcripts remain available in history mode. Running sessions show a small blue breathing dot in the sidebar, or beside the agent name when its group is collapsed; the dot disappears when the run ends. Drag workspace tabs between the main and right panes while keeping chat a click away.

### 🧠 Subagent Workspace
Create and manage specialized subagents in a visual workspace. Built-in draft generation, line-level diff preview, controlled apply flow, and JSON import/export let teams share agent instruction files and selected skills without copying models, avatars, local workspaces, credentials, or sessions.

### ✅ Session Task Center & Team Discussion Hub
Plan and track persistent session tasks in `/tasks`, while Chat shows the current run's `TodoWrite` checklist as part of the same task snapshot pipeline. Agent task tools use `TaskCreate` / `TaskUpdate` / `TaskList` / `TaskGet` / `TodoWrite`; the Task Center manages only persistent tasks and keeps **Long Tasks** and **Scheduled Tasks** in one place.
Create teams with **+** in Chat’s **Teams** sidebar tab. Teams use stacked member avatars; select a run to discuss with its agents and edit nodes, connections, and settings in the workspace run graph. YAML import/export and run controls are available there, without a separate Teams page.

### 📡 Multi-Channel Management
Configure and monitor multiple AI channels simultaneously. Each channel operates independently, allowing you to run specialized agents for different tasks.

### ⏰ Cron-Based Automation
Schedule AI tasks to run automatically. Define triggers, set intervals, and let your AI agents work around the clock without manual intervention (accessible from the **Scheduled Tasks** tab in `/tasks`).
The Scheduled Tasks form supports external delivery configuration with separate sender account and recipient target fields, so you can keep results in-app or push them to configured channels without editing `jobs.json` manually.
WeChat (`openclaw-weixin`) cron proactive delivery is supported with constraints: you must explicitly set both recipient target (`delivery.to`) and sender account (`delivery.accountId`).

### 🧩 Extensible Skill System
Extend your AI agents with pre-built skills. Browse, install, upload local skill folders/ZIPs/Markdown files, and manage skills through the integrated skill panel—no package managers required.
MatchaClaw also pre-bundles full document-processing skills (`pdf`, `xlsx`, `docx`, `pptx`), deploys them automatically to `~/.openclaw/skills` on startup, and enables them by default on first install. Additional bundled skills (`find-skills`, `tavily-search`, `multi-search-engine`, `web-extract`, `daily-news-briefing`) are also enabled by default; if required API keys are missing, OpenClaw will surface configuration errors in runtime.

Matcha Office is a bundled application plugin adapted from a GenOffice source snapshot. It provides Docs, Sheets and Slides editing pages for `.docx`, `.xlsx` and `.pptx`, plus plugin tools that let the MatchaClaw agent create, read, edit and check those files and import or export `.pdf`, `.md` and `.html`. Files stay in the plugin's local library. The GenOffice desktop shell, built-in agent/AI panel, provider accounts and CLI/MCP server are not started; AI actions go through MatchaClaw's own agent and tools.

Environment variables for bundled search skills:
- `TAVILY_API_KEY` for `tavily-search` (OAuth may also be supported by upstream skill runtime)
- `find-skills` does not require API keys

The optional [Marketing Workbench](apps/marketing-operations/README.md) is an independently installed app plugin for video creation, libraries, video collection, project dashboards, and activity calendars. It also monitors competitors, connected accounts, product listings, Google Trends, weather and UK outages. Project dashboards compare imported snapshots for the same posts and link to either date’s records. Project spreadsheets preserve original video numbers and score weights without replacing destination score settings. Library backups carry cited local rule versions, and competitor backups preserve targets and groups without carrying over approvals. Group comment schedules prioritize posts not yet sampled, and saved comments can be exported by page. Approved TikTok One accounts can schedule Marketplace creator sampling; eligible TikTok account owners can request their official export and choose a saved video in Studio. Confirmed TikTok Discover and Instagram Popular queries collect first-page samples, not sitewide results. Daily or weekly weather plans support multiple times and optional dates in the original time zone, with separate approval for forecasts and NWS alerts. NWS saves all active severity levels for offline browsing; older schedules must be re-enabled to use the wider scope. Google Trends supports subregions and offline import of complete result exports. The plugin uses MatchaClaw’s model and file services without depending on the reference site’s backend or login.

Account reports can be imported from authorized exports or synced from local files, published Google Sheets CSV, or a private worksheet shared with a read-only service account. Imported reports show the linked script when its explicit source ID matches a restored script. Account data can sort videos by composite score with project-specific weights. Dashboards show post observations and dated audience profiles separately. Competitor targets and groups can be backed up across YouTube, Instagram, and Facebook. Scheduled analysis can include saved Facebook Page samples without fetching again. Studio can import local TikTok comment samples or preview first-page public comments on verified owned videos with separate TikTok Business authorization. The package does not include business data from the reference site.
The activity calendar can refresh authorized sources, including Japan’s official holidays and supported announcements from Amazon, TikTok Shop, and Walmart. Each resulting event retains the original announcement and its date evidence.

Project workbooks retain explicit source-script links and read-only deletion and metric repair history. Reviewed YouTube videos can be refreshed in batches of up to 256. Supported imported weather plans can run once or on an approved daily schedule, using either non-commercial Open-Meteo access or your own subscription.
The workbench uses the light Steep design independently of the host theme. Studio, Assets, and Video collection are always available in the top navigation; other sections are grouped under More pages.
Studio can combine reported metrics, authorized video frames, transcription and comments, and can attach a library image to a shot. Video collection supports reusable keyword groups as well as authorized account reads. The library can back up original media and restore reference-site script attachments and finished videos when the original files are explicitly matched to the script revision.
It requires a MatchaClaw version that supports App Plugins SDK 1.7.0.

### 🔐 Secure Provider Integration
Connect to multiple AI providers (OpenAI, Anthropic, and more) with credentials managed by the runtime-host local backend. OpenAI supports both API key and browser OAuth (Codex subscription) sign-in.
Provider credentials and model entries are managed separately: edit provider cards for auth/base URL settings, and use the model catalog under **Settings → Models** for model IDs, `Context Window`, and `Max Tokens`.
After a Volcengine Ark provider is configured, the model catalog provides a Code Plan shortcut that adds `ark-code-latest` under `ark`; the Ark API key and coding base URL remain configured on the provider card.

### 🌐 Browser Relay Window Targeting
When Browser Relay is enabled, each Chrome profile connects as one browser instance, but the default browser control target is chosen at the **window** level. In the extension popup you use **Use This Window**, MatchaClaw remembers that window across desktop restarts, and default browser actions always run against that selected window's current attached page. `open` and `focus` also bring that page to the foreground, so the visible page and the automation page stay aligned. If no such page is attached, MatchaClaw fails fast instead of guessing another tab.
If no relay-backed browser is running, MatchaClaw now prefers the last Chrome profile that successfully reconnected with Browser Relay, launches that existing profile, and waits for it to reconnect automatically. If no remembered profile is available, it falls back to another healthy Chrome profile with Browser Relay already enabled.
When the managed `browser-relay` plugin is enabled, MatchaClaw also auto-installs and enables its companion skill so browser-oriented requests follow Browser Relay specific routing and troubleshooting guidance by default.

### 🔑 License Gate & Diagnostics
The setup wizard requires license validation before continuing. Runtime access is guarded by a license gate, and Settings now provides dedicated sections for License, Task Plugin, Diagnostics, and user avatar management.

Signed-in users can use **Feedback** to send screenshots, recordings, and an optional diagnostics archive. Attachments may total up to 250 MiB, including a diagnostics archive of up to 50 MiB. Local diagnostics export is unaffected.

### 🌙 Adaptive Theming
Light mode, dark mode, or system-synchronized themes. MatchaClaw adapts to your preferences automatically.

### 🚀 Startup Launch Control
In **Settings → General**, you can enable **Launch at system startup** so MatchaClaw starts automatically after login.

### 🔔 Update Prompts
MatchaClaw can check for new versions on startup. When an update is available, it shows an in-app prompt; downloading and installing only happen after you choose the action.

---

## Getting Started

### System Requirements

- **Operating System**: macOS 11+, Windows 10+, or Linux (Ubuntu 20.04+)
- **Memory**: 4GB RAM minimum (8GB recommended)
- **Storage**: 1GB available disk space

### Installation

#### Pre-built Releases (Recommended)

Download the latest release for your platform from the [Releases](https://github.com/ValueCell-ai/MatchaClaw/releases) page.

#### Build from Source

```bash
# Clone the repository
git clone https://github.com/ValueCell-ai/MatchaClaw.git
cd MatchaClaw

# Initialize the project
pnpm run init

# Start in development mode
pnpm dev
```
### First Launch

On Windows, the NSIS installation wizard keeps the **software location** and **data location** separate. Only a truly fresh installation can choose a new, empty data folder; the default is `%LOCALAPPDATA%\MatchaClaw`, so you can continue without changing it. Windows does not show an in-app data-location page on first launch.

On macOS/Linux, only a truly fresh first launch shows a lightweight in-app page with the **default data location**. Use **Change location** to choose another empty folder, **Continue** to initialize storage and restart, or **Quit** (or close the page) to quit without saving a storage configuration.

On all platforms, an existing `storage.json` in the fixed bootstrap directory is fully validated and reused. Invalid configuration or an unavailable data location stops setup or startup with an error instead of creating default data elsewhere. Without this configuration, existing data stays in place. Upgrades and reinstalls that retain data keep the same data root, without prompting again or migrating data; **Settings → Data location** only displays and opens the current folder(s).

Silent Windows installations automatically initialize the default data location for truly fresh installs. A truly fresh Windows launch without an installer-selected location, including extracted distributions and development runs, also initializes the default location automatically.

When you launch MatchaClaw for the first time, the **Setup Wizard** will guide you through:

1. **License & Language** – Validate your license key and configure your preferred locale
2. **Environment Check** – Verify local runtime requirements
3. **Setting Up** – Install the essential runtime components bundled with MatchaClaw
4. **Finish** – Confirm gateway readiness and enter the main interface

If your system language is supported, the wizard will preselect it by default; otherwise it falls back to English.
AI providers are configured after setup in **Settings → Models / Providers**, so first launch no longer blocks on provider credentials.

> Note for Moonshot (Kimi): MatchaClaw keeps Kimi web search enabled by default.  
> When Moonshot is configured, MatchaClaw also syncs Kimi web search to the China endpoint (`https://api.moonshot.cn/v1`) in OpenClaw config.

### Data Location and Offline Migration

The unified layout keeps desktop app data, application service data, OpenClaw data, Matcha Agent data, and private runtime data separate under `data/`, alongside `tools/`, `cache/`, `logs/desktop/`, and `temp/`. Existing data formats are preserved. The updater's cache remains in its standard system location and can be rebuilt.

Offline migration is currently **Windows only** and requires a newer installation containing the bundled migration script; the old 1.0.8 release does not support this command. Exit MatchaClaw and all related runtimes/CLIs, then run the script as the same user, without elevation. Replace the installation path below; `-DataRoot` must be an absolute local path that does not yet exist.

```powershell
& 'C:\path\to\MatchaClaw\resources\storage\migrate.ps1' -DataRoot 'D:\MatchaClawData'
```

The command copies and verifies data, updates paths in the target copy, then switches `storage.json` only after success. Data roots remain real directories; source data is neither changed nor deleted. Existing directory Junctions are copied as references, never traversed: internal targets move to the new location, external targets stay unchanged, and already-broken references are retained. Other link types remain unsupported. Failure leaves the active location unchanged; an incomplete target may remain and must not be reused.

An active `memory-lancedb-pro` currently blocks migration: an installed copy may not support relocated storage, and upgrading the desktop app does not replace this optional plugin. The script neither upgrades nor disables it, and will not activate a copy that may keep reading or writing the old location.

### Proxy Settings

MatchaClaw includes built-in proxy settings for environments where Electron, the OpenClaw Gateway, or channels such as Telegram need to reach the internet through a local proxy client.

Open **Settings → Gateway → Proxy** and configure:

- **Proxy Server**: the default proxy for all requests
- **Bypass Rules**: hosts that should connect directly, separated by semicolons, commas, or new lines

Recommended local examples:

```text
Proxy Server: http://127.0.0.1:7890
```
Notes:

- A bare `host:port` value is treated as HTTP.
- Saving proxy settings reapplies Electron networking immediately and restarts the Gateway automatically.
- MatchaClaw also syncs the proxy to OpenClaw's Telegram channel config when Telegram is enabled.
- The project pins OpenClaw `2026.10.8` and Electron `44.10.0`, whose embedded Node `24.22.1` meets OpenClaw's requirement. The packaged `openclaw` CLI/TUI uses MatchaClaw's Electron executable with `ELECTRON_RUN_AS_NODE=1`, like Gateway/doctor—not system Node.js. Windows cmd/Git Bash no longer prefer `resources/bin/node.exe`.

---

## Architecture

MatchaClaw employs a **desktop shell + local backend** architecture. The renderer talks to a single client abstraction; Electron Main only owns desktop host capabilities and process lifecycle, while `runtime-host` is the only local business backend:

```┌─────────────────────────────────────────────────────────────────┐
│                        MatchaClaw Desktop App                         │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              Electron Main Process                          │  │
│  │  • Window & application lifecycle management               │  │
│  │  • Runtime-host and Gateway process supervision             │  │
│  │  • System integration (tray, dialogs, shell, OAuth)         │  │
│  │  • Auto-update orchestration                                │  │
│  └────────────────────────────────────────────────────────────┘  │
│                              │                                    │
│                              │ IPC (authoritative control plane)  │
│                              ▼                                    │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              React Renderer Process                         │  │
│  │  • Modern component-based UI (React 19)                     │  │
│  │  • State management with Zustand                            │  │
│  │  • Unified host-api/api-client calls                        │  │
│  │  • Rich Markdown rendering                                  │  │
│  └────────────────────────────────────────────────────────────┘  │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               │ hostapi:fetch
                               │ (always forwarded to runtime-host for business APIs)
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                 Host API & Desktop Host Boundary                │
│                                                                  │
│  • hostapi:fetch (single renderer backend entry)                │
│  • Host-only routes for files, dialogs, logs, Gateway process    │
│  • Internal routes for runtime-host to call shell/OAuth actions  │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               │ Local runtime API
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Runtime Host Local Service                    │
│                                                                  │
│  • Composition root, lifecycle, registries, and job queue        │
│  • Thin API routes with application services behind ports        │
│  • Settings, providers, security, sessions, tasks, plugins       │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               │ Gateway bridge
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                     OpenClaw Gateway                             │
│                                                                  │
│  • AI agent runtime and orchestration                           │
│  • Message channel management                                    │
│  • Skill/plugin execution environment                           │
│  • Provider abstraction layer                                    │
└─────────────────────────────────────────────────────────────────┘
```
### Design Principles

- **Process Isolation**: The AI runtime operates in a separate process, ensuring UI responsiveness even during heavy computation
- **Local Service Boundary**: Runtime Host owns local application services, background jobs, lifecycle, and cached query snapshots
- **Single Entry for Frontend Calls**: Renderer requests go through host-api/api-client; business APIs are forwarded to runtime-host
- **Electron as Host Shell**: Main owns windows, IPC, native dialogs, shell/OAuth, updates, and child process supervision
- **Graceful Recovery**: Built-in reconnect, timeout, and backoff logic handles transient failures automatically
- **Single Business Backend**: Settings, providers, security policy, sessions, tasks, plugins, and diagnostics bundles live in runtime-host
- **CORS-Safe by Design**: Renderer never talks to local HTTP services directly; backend calls enter through `hostapi:fetch`

---

## Use Cases

### 🤖 Personal AI Assistant
Configure a general-purpose AI agent that can answer questions, draft emails, summarize documents, and help with everyday tasks—all from a clean desktop interface.

### 📊 Automated Monitoring
Set up scheduled agents to monitor news feeds, track prices, or watch for specific events. Results are delivered to your preferred notification channel.

### 💻 Developer Productivity
Integrate AI into your development workflow. Use agents to review code, generate documentation, or automate repetitive coding tasks.

### 🔄 Workflow Automation
Chain multiple skills together to create sophisticated automation pipelines. Process data, transform content, and trigger actions—all orchestrated visually.

---

## Development

### Prerequisites

- **Node.js**: `>=24.22.1 <25 || >=26.12.1` for development/direct OpenClaw execution; packaged OpenClaw uses MatchaClaw's Electron runtime.
- **Package Manager**: pnpm 9+ (recommended) or npm
- **Linux (Ubuntu/Debian)**: Install required system libraries before running Electron:
  ```bash
  sudo apt-get install -y libnss3 libgtk-3-0 libxss1 libxtst6 libatspi2.0-0 libnotify4 xdg-utils
  ```
  On Ubuntu 24.04+, some packages use a `t64` suffix; run the above command and `apt` will automatically select the correct variant.

### Project Structure

```MatchaClaw/
├── electron/                 # Electron Main Process
│   ├── api/                 # Host API router and runtime-host proxy
│   │   └── routes/          # Host-owned routes and internal shell routes
│   ├── services/            # Host-only services (OpenClaw CLI, OAuth browser/device flow)
│   ├── main/                # App entry, windows, IPC registration
│   ├── gateway/             # OpenClaw Gateway process manager
│   ├── preload/             # Secure IPC bridge
│   └── utils/               # Utilities (paths, proxy, packaged runtime resolution)
├── src/                      # React Renderer Process
│   ├── lib/                 # Unified frontend API + error model
│   ├── stores/              # Zustand stores (settings/chat/gateway/tasks)
│   ├── components/          # Reusable UI components
│   ├── pages/               # Setup/Dashboard/Chat/Tasks/Teams/SubAgents/Channels/Skills/Settings
│   ├── i18n/                # Localization resources
│   └── types/               # TypeScript type definitions
├── tests/
│   └── unit/                # Vitest unit/integration-like tests
├── resources/                # Static assets (icons/images)
└── scripts/                  # Build and utility scripts
```
### Available Commands

```bash
# Development
pnpm run init             # Install dependencies + download uv
pnpm dev                  # Start with hot reload

# Quality
pnpm lint                 # Run ESLint
pnpm typecheck            # TypeScript validation

# Testing
pnpm test                 # Run unit tests

# Build & Package
pnpm run build:vite       # Build frontend only
pnpm build                # Full production build (with packaging assets)
pnpm package              # Package for current platform
pnpm package:mac          # Package for macOS
pnpm package:win          # Package for Windows
pnpm package:linux        # Package for Linux
```

For release packaging, GitHub Actions downloads the bundled MiniLM model automatically. If you package locally and want the installer to include `memory-lancedb-pro`'s offline `local-minilm` assets, run `pnpm run download:minilm-model` before `pnpm build` or `pnpm package*`.

### Electron E2E

Run `pnpm run check:e2e` to verify the Screenplay architecture, then `pnpm run test:e2e` to build and test the real application. Each run shares one dedicated test profile and one Electron instance. See the [E2E guide](e2e/README.md) for native prerequisites, reports, and contribution rules.

### Tech Stack

| Layer | Technology |
|-------|------------|
| Runtime | Electron 40+ |
| UI Framework | React 19 + TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| State | Zustand |
| Build | Vite + electron-builder |
| Testing | Vitest + Playwright |
| Animation | Framer Motion |
| Icons | Lucide React |

---

## Contributing

We welcome contributions from the community! Whether it's bug fixes, new features, documentation improvements, or translations—every contribution helps make MatchaClaw better.

### How to Contribute

1. **Fork** the repository
2. **Create** a feature branch (`git checkout -b feature/amazing-feature`)
3. **Commit** your changes with clear messages
4. **Push** to your branch
5. **Open** a Pull Request

### Guidelines

- Follow the existing code style (ESLint + Prettier)
- Write tests for new functionality
- Update documentation as needed
- Keep commits atomic and descriptive

---

## Acknowledgments

MatchaClaw is built on the shoulders of excellent open-source projects:

- [OpenClaw](https://github.com/OpenClaw) – The AI agent runtime
- [Electron](https://www.electronjs.org/) – Cross-platform desktop framework
- [React](https://react.dev/) – UI component library
- [shadcn/ui](https://ui.shadcn.com/) – Beautifully designed components
- [Zustand](https://github.com/pmndrs/zustand) – Lightweight state management

---

## Community

Join our community to connect with other users, get support, and share your experiences.

| Enterprise WeChat | Feishu Group | Discord |
| :---: | :---: | :---: |
| <img src="src/assets/community/wecom-qr.png" width="150" alt="WeChat QR Code" /> | <img src="src/assets/community/feishu-qr.png" width="150" alt="Feishu QR Code" /> | <img src="src/assets/community/20260212-185822.png" width="150" alt="Discord QR Code" /> |

### MatchaClaw Partner Program 🚀

We're launching the MatchaClaw Partner Program and looking for partners who can help introduce MatchaClaw to more clients, especially those with custom AI agent or automation needs.

Partners help connect us with potential users and projects, while the MatchaClaw team provides full technical support, customization, and integration.

If you work with clients interested in AI tools or automation, we'd love to collaborate.

DM us or email [public@valuecell.ai](mailto:public@valuecell.ai) to learn more.

---

## Star History

<p align="center">
  <img src="https://api.star-history.com/svg?repos=ValueCell-ai/MatchaClaw&type=Date" alt="Star History Chart" />
</p>

---

## License

MatchaClaw is released under the [MIT License](LICENSE). You're free to use, modify, and distribute this software.

---

<p align="center">
  <sub>Built with ❤️ by the ValueCell Team</sub>
</p>
