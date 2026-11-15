
<p align="center">
  <img src="src/assets/logo.svg" width="128" height="128" alt="MatchaClaw Logo" />
</p>

<h1 align="center">MatchaClaw</h1>

<p align="center">
  <strong>OpenClaw AI 智能体的桌面客户端</strong>
</p>

<p align="center">
  <a href="#功能特性">功能特性</a> •
  <a href="#为什么选择-MatchaClaw">为什么选择 MatchaClaw</a> •
  <a href="#快速上手">快速上手</a> •
  <a href="#系统架构">系统架构</a> •
  <a href="#开发指南">开发指南</a> •
  <a href="#参与贡献">参与贡献</a>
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
  <a href="README.md">English</a> | 简体中文 | <a href="README.ja-JP.md">日本語</a> | <a href="README.ru-RU.md">Русский</a>
</p>

---

## 概述

**MatchaClaw** 是连接强大 AI 智能体与普通用户之间的桥梁。基于 [OpenClaw](https://github.com/OpenClaw) 构建，它将命令行式的 AI 编排转变为易用、美观的桌面体验——无需使用终端。

无论是自动化工作流、连接通讯软件，还是调度智能定时任务，MatchaClaw 都能提供高效易用的图形界面，帮助你充分发挥 AI 智能体的能力。

MatchaClaw 预置了最佳实践的模型供应商配置，原生支持 Windows 平台以及多语言设置。当然，你也可以通过 **设置 → 高级 → 开发者模式** 来进行精细的高级配置。

<p align="center"><strong>如需企业版、专属服务支持或面向业务场景的定制化落地辅导，请联系 <a href="mailto:public@valuecell.ai">public@valuecell.ai</a>。</strong></p>

---

## 截图预览

<p align="center">
  <img src="resources/screenshot/zh/聊天.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/zh/定时任务.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/zh/技能.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/zh/频道.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/zh/仪表盘.png" style="width: 100%; height: auto;">
</p>

<p align="center">
  <img src="resources/screenshot/zh/设置.png" style="width: 100%; height: auto;">
</p>

---

## 为什么选择 MatchaClaw

构建 AI 智能体不应该需要精通命令行。MatchaClaw 的设计理念很简单：**强大的技术值得拥有一个尊重用户时间的界面。**

| 痛点 | MatchaClaw 解决方案 |
|------|----------------|
| 复杂的命令行配置 | 一键安装，配合引导式设置向导 |
| 手动编辑配置文件 | 可视化设置界面，实时校验 |
| 进程管理繁琐 | 自动管理网关生命周期 |
| 应用更新 | 启动时检查新版本，并在下载或安装前提示确认 |
| 多 AI 供应商切换 | 统一的供应商配置面板 |
| 技能/插件安装复杂 | 内置技能市场与管理界面 |

现在从插件页启用托管插件时，MatchaClaw 会在同一条后端生命周期里补齐该插件自己的默认初始化配置。比如启用 `memory-lancedb-pro` 时，会自动绑定默认记忆插槽，并把 embedding 默认切到本地 MiniLM，无需再手改 `openclaw.json`。
插件页只管理 MatchaClaw 自身能力插件；渠道插件归渠道页管理，OpenClaw bundled 插件继续由 OpenClaw 自己控制。

### 内置 OpenClaw 核心

MatchaClaw 直接基于官方 **OpenClaw** 核心构建。无需单独安装，我们将运行时嵌入应用内部，提供开箱即用的无缝体验。

我们致力于与上游 OpenClaw 项目保持严格同步，确保你始终可以使用官方发布的最新功能、稳定性改进和生态兼容性。

---

## 功能特性

### 🎯 零配置门槛
从安装到第一次 AI 对话，全程通过直观的图形界面完成。无需终端命令，无需 YAML 文件，无需到处寻找环境变量。

### 💬 智能聊天界面
通过现代化的聊天体验与 AI 智能体交互。支持多会话上下文、消息历史记录以及 Markdown 富文本渲染，包括 GitHub 风格表格和由 KaTeX 渲染的 LaTeX 数学公式：`$行内$`、`$$块级$$`、`\\(行内\\)`、`\\[块级\\]`。主聊天线程默认保持最近 30 条消息以确保切换流畅，完整历史可在历史模式中查看。运行中的会话会在侧栏显示蓝色呼吸点；分组折叠时显示在 Agent 名称旁，运行结束后消失。拖动工作区页签即可在主区与右侧之间移动页面，随时切回聊天。

### 🧠 子代理工作区
通过可视化工作区创建和管理专用子代理。内置草稿生成、逐行 Diff 预览、受控应用流程与 JSON 导入/导出，可让团队共享 Agent 指令文件和所选技能，而不复制模型、头像、本机工作区、凭证或会话。

### ✅ 会话任务中心与团队讨论中心
在 `/tasks` 按当前会话管理持久任务，Chat 则通过同一条 task snapshot 管线展示当前执行轮次的 `TodoWrite` checklist。Agent 任务工具使用 `TaskCreate` / `TaskUpdate` / `TaskList` / `TaskGet` / `TodoWrite`，任务中心只管理持久任务，并保留 **长任务** 与 **定时任务** 两个页签。
在聊天侧栏的 **团队** 页签点击 **+** 创建团队，列表用成员头像叠放展示。选择运行记录后，可与成员讨论，并在工作区运行图中新增节点、连线和调整配置；YAML 导入导出与运行控制也在工作区完成，不再提供独立团队页面。

### 📡 多频道管理
同时配置和监控多个 AI 频道。每个频道独立运行，允许你为不同任务运行专门的智能体。

### ⏰ 定时任务自动化
调度 AI 任务自动执行。定义触发器、设置时间间隔，让 AI 智能体 7×24 小时不间断工作（入口位于 `/tasks` 的 **定时任务** 页签）。
定时任务表单已支持外部投递配置，拆分为“发送账号”和“接收目标”两个字段，可直接选择仅应用内保留结果或投递到已配置通道，无需手改 `jobs.json`。
微信（`openclaw-weixin`）已支持定时主动投递，但有约束：必须显式填写接收目标（`delivery.to`）和发送账号（`delivery.accountId`）。

### 🧩 可扩展技能系统
通过预构建的技能扩展 AI 智能体的能力。在集成的技能面板中浏览、安装、上传本地技能文件夹/ZIP/Markdown 文件，并管理技能——无需包管理器。
MatchaClaw 还会内置预装完整的文档处理技能（`pdf`、`xlsx`、`docx`、`pptx`），在启动时自动部署到 `~/.openclaw/skills`，并在首次安装时默认启用。额外预装技能（`find-skills`、`tavily-search`、`multi-search-engine`、`web-extract`、`daily-news-briefing`）也会默认启用；若缺少必需的 API Key，OpenClaw 会在运行时给出配置错误提示。

内置应用插件 **Matcha Office** 基于 GenOffice 源码快照适配，提供 Docs、Sheets、Slides 三个 `.docx`/`.xlsx`/`.pptx` 编辑页，并把创建、读取、编辑、检查以及 `.pdf`/`.md`/`.html` 导入导出映射为插件 tools，供 MatchaClaw 自己的 agent 调用。文件保存在插件本地库。GenOffice 桌面壳、内置 agent/AI 面板、AI provider 账号体系以及 CLI/MCP server 不会启动。

重点搜索技能所需环境变量：
- `TAVILY_API_KEY`：用于 `tavily-search`（上游运行时也可能支持 OAuth）

可选的[营销工作台](apps/marketing-operations/README.md)作为独立应用插件安装，包含视频创作、资料库、视频采集、项目看板和活动日历，以及竞品、自有账号、电商、谷歌趋势、天气和英国停电监测。项目看板可比较同一作品的历史快照并查看对照日明细，项目表格保留原作品编号和评分权重，不覆盖目标项目已有权重。资料库备份保留经验引用的本地规则；竞品备份保留账号目标和分组，不迁移授权。评论排程优先采未读作品，已存评论可按页导出。获批的 TikTok One 可定时采样创作者市场账号；符合条件的 TikTok 账号所有者可申请官方导出并在创作室选择已保存导出中的视频。TikTok Discover 与 Instagram Popular 逐次确认后取首屏，不是全站搜索。导入的每日或指定星期天气计划支持多个时刻和可选起止日期，沿用原时区，预报与 NWS 预警分别启用。NWS 全部活跃告警级别可离线查看，旧 NWS 排程需重新启用以使用新范围。谷歌趋势支持次级地区查询及完整结果离线导入。模型与文件操作复用 MatchaClaw，不依赖参考站点的后台或登录态。

账号报表可导入授权导出文件，也可从本地文件、Google Sheets 已发布的 CSV 或分享给只读服务账号的私有工作表同步。报表明确记录稿件 ID 且脚本库中已恢复该稿时，作品详情显示原稿名。账号数据可按综合分排序，权重按项目保存。看板分开显示作品观测和带日期的受众画像。竞品监控可备份 YouTube、Instagram、Facebook 的账号与分组；定时分析可读已存的 Facebook 主页样本，不重新联网取数。创作室可导入本地 TikTok 评论样本，也可用独立 Business 授权预览自有公开视频的首屏公开评论。安装包不含参考站点的业务数据。
活动日历可更新获准来源，包括日本官方节假日和已支持的 Amazon、TikTok Shop、Walmart 公告。每场活动均保留原公告与日期依据。

项目 XLSX 回导可保留明确的原稿关联，以及只读的原站删除与指标修复记录；已审核的 YouTube 视频单次可刷新 256 条。已导入的支持范围内的天气计划可以手动运行一次，也可以另行确认每日采集，支持非商用 Open-Meteo 或自有商业订阅。
工作台采用 Steep 浅色界面，不随宿主主题变化。创作室、资产库、视频采集在宽屏和窄栏都能从顶部导航直接进入，其余入口收在「更多页面」。
创作可把作品指标与授权画面、转写、评论合在同一份报告，也可逐镜指定库内图片。视频采集可复用关键词组，与授权账号读取分开；资料库可备份素材原文件，并在准确配对原文件和稿件版本后恢复原站脚本的附件和成片。
安装需要支持 App Plugins SDK 1.7.0 的 MatchaClaw。

### 🔐 安全的供应商集成
连接多个 AI 供应商（OpenAI、Anthropic 等），凭证由 runtime-host 本地后端统一管理。OpenAI 同时支持 API Key 与浏览器 OAuth（Codex 订阅）登录。
Provider 凭证和模型条目已分开管理：Provider 卡片只负责认证、Base URL 等凭证配置；模型 ID、`Context Window` 与 `Max Tokens` 在 **设置 → 模型** 的模型清单中维护。
配置火山 Ark Provider 后，模型清单会显示 Code Plan 快捷入口，可一键把 `ark-code-latest` 添加到 `ark` 分组；Ark API Key 和 coding Base URL 仍在 Provider 卡片中配置。

### 🌐 Browser Relay 窗口级默认目标
启用 Browser Relay 后，每个 Chrome profile 会作为一个浏览器实例连接，但默认 browser 控制目标是在 **窗口** 级选择的。你需要在扩展弹窗里点击 **Use This Window**；MatchaClaw 会在桌面端重启后恢复这次选择，默认 browser 动作只会命中该窗口当前已 attach 的页面。`open` 和 `focus` 也会把这个页面切到前台，保证用户看到的页面和自动化执行的页面一致。如果这个窗口当前没有已 attach 的当前页，系统会直接报错，不再猜其他标签页。
如果当前没有 relay 浏览器在运行，MatchaClaw 现在会优先拉起“上次成功回连过”的 Chrome 现成 profile，并等待它自动回连；如果还没有记住过可用 profile，才会回退到其它已安装且 Browser Relay 扩展状态健康的 Chrome profile。
启用托管的 `browser-relay` 插件后，MatchaClaw 还会自动安装并启用它的 companion skill，让浏览器类请求默认走 Browser Relay 专属的动作分流和排障规则。

### 🔑 授权门禁与诊断支持
设置向导需要先完成 License 校验才能继续，运行时也会执行授权门禁。设置页新增了 License、Task Plugin、Diagnostics 与用户头像分栏，便于统一维护运行状态与授权信息。

登录后可通过**问题反馈**提交截图、录屏和诊断包。附件合计不超过 250 MiB，其中诊断包不超过 50 MiB；本地导出诊断包不受这两项限制影响。

### 🌙 自适应主题
支持浅色模式、深色模式或跟随系统主题。MatchaClaw 自动适应你的偏好设置。

### 🚀 开机启动控制
在 **设置 → 通用** 中，你可以开启 **开机自动启动**，让 MatchaClaw 在系统登录后自动启动。

### 🔔 更新提示
MatchaClaw 可以在启动时自动检查新版本。发现更新后会显示应用内提示；只有在你选择操作后，才会下载或安装更新。

---

## 快速上手

### 系统要求

- **操作系统**：macOS 11+、Windows 10+ 或 Linux（Ubuntu 20.04+）
- **内存**：最低 4GB RAM（推荐 8GB）
- **存储空间**：1GB 可用磁盘空间

### 安装方式

#### 预构建版本（推荐）

从 [Releases](https://github.com/ValueCell-ai/MatchaClaw/releases) 页面下载适用于你平台的最新版本。

#### 从源码构建

```bash
# 克隆仓库
git clone https://github.com/ValueCell-ai/MatchaClaw.git
cd MatchaClaw

# 初始化项目
pnpm run init

# 以开发模式启动
pnpm dev
```
### 首次启动

Windows NSIS 安装向导中的**软件位置**与**数据位置**相互独立。只有真正全新安装才能选择新的空数据目录；默认 `%LOCALAPPDATA%\MatchaClaw`，不修改即可继续。Windows 应用首次启动不显示数据位置页。

macOS／Linux 仅在真正全新首次启动时显示应用内数据位置轻页，展示**默认数据位置**；可点**更改位置**选择其他空目录，点**继续**初始化并重启，或点**退出**／关闭页面退出而不保存存储配置。

所有平台都会完整校验并沿用固定 bootstrap 目录中已有的 `storage.json`；配置损坏或数据位置不可用时提示错误并中止数据设置或应用启动，不另建默认数据。无配置但有旧数据时原位保留；升级或保留数据后的重装不重问、不更换数据根、不迁移。**设置 → 数据位置** 仅显示并打开当前目录。

Windows 静默安装在真正全新安装时自动初始化默认数据位置。Windows 解压版、开发模式等未经安装向导选择位置的场景，真正全新首次启动也自动初始化默认位置。

首次启动 MatchaClaw 时，**设置向导** 将引导你完成以下步骤：

1. **授权与语言** – 校验 License Key，并配置首选语言和地区
2. **环境检查** – 验证本地运行时依赖
3. **正在设置** – 安装 MatchaClaw 首次运行所需的核心组件
4. **完成** – 确认 Gateway 就绪后进入主界面

如果系统语言在支持列表中，向导会默认选中该语言；否则回退到英文。
AI 供应商改为在完成初始化后再到 **设置 → 模型 / 供应商** 中配置，首次启动不再被 provider 凭证阻塞。

> Moonshot（Kimi）说明：MatchaClaw 默认保持开启 Kimi 的 web search。  
> 当配置 Moonshot 后，MatchaClaw 也会将 OpenClaw 配置中的 Kimi web search 同步到中国区端点（`https://api.moonshot.cn/v1`）。

### 数据位置与离线迁移

统一布局在 `data/` 下分开保存桌面应用、应用服务、OpenClaw、Matcha Agent 与运行时私有数据，另设 `tools/`、`cache/`、`logs/desktop/`、`temp/`；原有数据格式不变。更新器缓存仍保存在系统默认位置，可以重建。

离线迁移目前**仅支持 Windows**，需要安装包含随包迁移脚本的新版本，不适用于 1.0.8 旧版。退出 MatchaClaw 及相关 runtime／CLI，再由原用户运行脚本，无需管理员权限。替换下方安装路径；`-DataRoot` 必须是尚不存在的绝对本地路径。

```powershell
& 'C:\path\to\MatchaClaw\resources\storage\migrate.ps1' -DataRoot 'D:\MatchaClawData'
```

命令先复制校验并更新目标副本中的路径，全部成功后才切换 `storage.json`。数据根保持真实目录，不修改或删除源数据；已有目录 Junction 作为引用迁移，不跟随复制：内部目标改到新位置，外部目标保持不变，原本失效的引用也保留。其他链接类型仍不支持。失败保持原位置，可能留下不可复用的未完成目标。

启用中的 `memory-lancedb-pro` 目前会阻止迁移：已有插件未必支持新目录，应用升级不会自动替换该可选插件。脚本不会擅自升级或关闭它，也不会切换到可能继续读写旧目录的副本。

### 代理设置

MatchaClaw 内置了代理设置，适用于需要通过本地代理客户端访问外网的场景，包括 Electron 本身、OpenClaw Gateway，以及 Telegram 这类频道的联网请求。

打开 **设置 → 网关 → 代理**，配置以下内容：

- **代理服务器**：所有请求默认使用的代理
- **绕过规则**：需要直连的主机，使用分号、逗号或换行分隔

本地代理的常见填写示例：

```text
代理服务器: http://127.0.0.1:7890
```
说明：

- 只填写 `host:port` 时，会按 HTTP 代理处理。
- 保存代理设置后，Electron 网络层会立即重新应用代理，并自动重启 Gateway。
- 如果启用了 Telegram，MatchaClaw 还会把代理同步到 OpenClaw 的 Telegram 频道配置中。
- 项目固定 OpenClaw `2026.10.8`、Electron `44.10.0`，后者内嵌的 Node `24.22.1` 满足 OpenClaw 要求；打包版 `openclaw` CLI/TUI 与 Gateway／doctor 一样，通过 `ELECTRON_RUN_AS_NODE=1` 使用 MatchaClaw 的 Electron 可执行文件，而非系统 Node.js。Windows cmd／Git Bash 不再优先使用 `resources/bin/node.exe`。

---

## 系统架构

MatchaClaw 采用 **桌面宿主 + 本地后端** 架构。渲染进程只调用统一客户端抽象；Electron 主进程只负责桌面宿主能力和进程生命周期，`runtime-host` 是唯一的本地业务后端：

```┌─────────────────────────────────────────────────────────────────┐
│                        MatchaClaw 桌面应用                             │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              Electron 主进程                                 │  │
│  │  • 窗口与应用生命周期管理                                      │  │
│  │  • runtime-host 与网关进程监控                                  │  │
│  │  • 系统集成（托盘、对话框、Shell、OAuth）                         │  │
│  │  • 自动更新编排                                               │  │
│  └────────────────────────────────────────────────────────────┘  │
│                              │                                    │
│                              │ IPC（权威控制面）                    │
│                              ▼                                    │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │              React 渲染进程                                   │  │
│  │  • 现代组件化 UI（React 19）                                   │  │
│  │  • Zustand 状态管理                                           │  │
│  │  • 统一 host-api/api-client 调用                               │  │
│  │  • Markdown 富文本渲染                                        │  │
│  └────────────────────────────────────────────────────────────┘  │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               │ hostapi:fetch
                               │（业务 API 始终转发到 runtime-host）
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Host API 与桌面宿主边界                         │
│                                                                  │
│  • hostapi:fetch（渲染进程后端调用唯一入口）                      │
│  • 只保留文件、对话框、日志、网关进程等宿主路由                    │
│  • runtime-host 通过内部路由调用 Shell/OAuth 等宿主动作            │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               │ 本地运行时 API
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Runtime Host 本地服务                         │
│                                                                  │
│  • 组合根、生命周期、注册表与任务队列                            │
│  • API 路由保持轻薄，业务服务通过端口注入                         │
│  • 设置、供应商、安全策略、会话、任务、插件等业务能力              │
└──────────────────────────────┬──────────────────────────────────┘
                               │
                               │ Gateway bridge
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                     OpenClaw 网关                                 │
│                                                                  │
│  • AI 智能体运行时与编排                                          │
│  • 消息频道管理                                                   │
│  • 技能/插件执行环境                                              │
│  • 供应商抽象层                                                   │
└─────────────────────────────────────────────────────────────────┘
```
### 设计原则

- **进程隔离**：AI 运行时在独立进程中运行，确保即使在高负载计算期间 UI 也能保持响应
- **本地服务边界**：Runtime Host 负责本地业务服务、后台任务、生命周期和查询快照缓存
- **前端调用单一入口**：渲染层统一走 host-api/api-client，业务 API 全部转发到 runtime-host
- **Electron 只做宿主层**：主进程负责窗口、IPC、原生对话框、Shell/OAuth、更新以及子进程监控
- **优雅恢复**：内置重连、超时、退避逻辑，自动处理瞬时故障
- **唯一业务后端**：设置、供应商、安全策略、会话、任务、插件、诊断包都归 runtime-host
- **CORS 安全**：渲染进程不直接访问本地 HTTP 服务，后端调用统一进入 `hostapi:fetch`

---

## 使用场景

### 🤖 个人 AI 助手
配置一个通用 AI 智能体，可以回答问题、撰写邮件、总结文档并协助处理日常任务——全部通过简洁的桌面界面完成。

### 📊 自动化监控
设置定时智能体来监控新闻动态、追踪价格变动或监听特定事件。结果将推送到你偏好的通知渠道。

### 💻 开发者效率工具
将 AI 融入你的开发工作流。使用智能体进行代码审查、生成文档或自动化重复性编码任务。

### 🔄 工作流自动化
将多个技能串联起来，创建复杂的自动化流水线。处理数据、转换内容、触发操作——全部通过可视化方式编排。

---

## 开发指南

### 前置要求

- **Node.js**：开发／直接运行 OpenClaw 需 `>=24.22.1 <25 || >=26.12.1`；产品内置 OpenClaw 使用 MatchaClaw 的 Electron 运行镜像。
- **包管理器**：pnpm 9+（推荐）或 npm
- **Linux（Ubuntu/Debian）**：运行 Electron 前，请先安装所需系统库：
  ```bash
  sudo apt-get install -y libnss3 libgtk-3-0 libxss1 libxtst6 libatspi2.0-0 libnotify4 xdg-utils
  ```
  在 Ubuntu 24.04+ 上，部分软件包使用 `t64` 后缀，运行上述命令后 `apt` 会自动选择正确版本。

### 项目结构

```MatchaClaw/
├── electron/                 # Electron 主进程
│   ├── api/                 # Host API 路由与 runtime-host 代理
│   │   └── routes/          # 宿主路由与内部 Shell 路由
│   ├── services/            # 宿主服务（OpenClaw CLI、浏览器/设备 OAuth）
│   ├── main/                # 应用入口、窗口、IPC 注册
│   ├── gateway/             # OpenClaw 网关进程管理
│   ├── preload/             # 安全 IPC 桥接
│   └── utils/               # 工具模块（路径、代理、打包运行时解析）
├── src/                      # React 渲染进程
│   ├── lib/                 # 前端统一 API 与错误模型
│   ├── stores/              # Zustand 状态仓库（settings/chat/gateway/tasks）
│   ├── components/          # 可复用 UI 组件
│   ├── pages/               # Setup/Dashboard/Chat/Tasks/Teams/SubAgents/Channels/Skills/Settings
│   ├── i18n/                # 国际化资源
│   └── types/               # TypeScript 类型定义
├── tests/
│   └── unit/                # Vitest 单元/集成型测试
├── resources/                # 静态资源（图标、图片）
└── scripts/                  # 构建与工具脚本
```
### 常用命令

```bash
# 开发
pnpm run init             # 安装依赖并下载 uv
pnpm dev                  # 以热重载模式启动

# 代码质量
pnpm lint                 # 运行 ESLint 检查
pnpm typecheck            # TypeScript 类型检查

# 测试
pnpm test                 # 运行单元测试

# 构建与打包
pnpm run build:vite       # 仅构建前端
pnpm build                # 完整生产构建（含打包资源）
pnpm package              # 为当前平台打包
pnpm package:mac          # 为 macOS 打包
pnpm package:win          # 为 Windows 打包
pnpm package:linux        # 为 Linux 打包
```

发布流程里，GitHub Actions 会自动下载并打包 MiniLM 本地模型。如果你在本地执行 `pnpm build` 或 `pnpm package*`，又希望安装包里包含 `memory-lancedb-pro` 的离线 `local-minilm` 资源，请先运行 `pnpm run download:minilm-model`。

### Electron E2E

运行 `pnpm run check:e2e` 检查 Screenplay 分层，再运行 `pnpm run test:e2e` 构建并验证真实应用。一次运行共享专用测试 Profile 和单个 Electron 实例。原生工件前提、报告和新增测试规则见 [E2E 指南](e2e/README.md)。

### 技术栈

| 层级 | 技术 |
|------|------|
| 运行时 | Electron 40+ |
| UI 框架 | React 19 + TypeScript |
| 样式 | Tailwind CSS + shadcn/ui |
| 状态管理 | Zustand |
| 构建工具 | Vite + electron-builder |
| 测试 | Vitest + Playwright |
| 动画 | Framer Motion |
| 图标 | Lucide React |

---

## 参与贡献

我们欢迎社区的各种贡献！无论是修复 Bug、开发新功能、改进文档还是翻译——每一份贡献都让 MatchaClaw 变得更好。

### 如何贡献

1. **Fork** 本仓库
2. **创建** 功能分支（`git checkout -b feature/amazing-feature`）
3. **提交** 清晰描述的变更
4. **推送** 到你的分支
5. **创建** Pull Request

### 贡献规范

- 遵循现有代码风格（ESLint + Prettier）
- 为新功能编写测试
- 按需更新文档
- 保持提交原子化且描述清晰

---

## 致谢

MatchaClaw 构建于以下优秀的开源项目之上：

- [OpenClaw](https://github.com/OpenClaw) – AI 智能体运行时
- [Electron](https://www.electronjs.org/) – 跨平台桌面框架
- [React](https://react.dev/) – UI 组件库
- [shadcn/ui](https://ui.shadcn.com/) – 精美设计的组件库
- [Zustand](https://github.com/pmndrs/zustand) – 轻量级状态管理

---

## 社区

加入我们的社区，与其他用户交流、获取帮助、分享你的使用体验。

| 企业微信 | 飞书群组 | Discord |
| :---: | :---: | :---: |
| <img src="src/assets/community/wecom-qr.png" width="150" alt="企业微信二维码" /> | <img src="src/assets/community/feishu-qr.png" width="150" alt="飞书二维码" /> | <img src="src/assets/community/20260212-185822.png" width="150" alt="Discord 二维码" /> |

### MatchaClaw 合作伙伴计划 🚀

我们正在启动 MatchaClaw 合作伙伴计划，寻找能够帮助我们将 MatchaClaw 介绍给更多客户的合作伙伴，尤其是那些有定制化 AI 智能体或自动化需求的客户。

合作伙伴负责帮助我们连接潜在用户和项目，MatchaClaw 团队则提供完整的技术支持、定制开发与集成服务。

如果你服务的客户对 AI 工具或自动化方案感兴趣，欢迎与我们合作。

欢迎私信我们，或发送邮件至 [public@valuecell.ai](mailto:public@valuecell.ai) 了解更多。

---

## Stars 历史

<p align="center">
  <img src="https://api.star-history.com/svg?repos=ValueCell-ai/MatchaClaw&type=Date" alt="Stars 历史图表" />
</p>

---

## 许可证

MatchaClaw 基于 [MIT 许可证](LICENSE) 发布。你可以自由地使用、修改和分发本软件。

---

<p align="center">
  <sub>由 ValueCell 团队用 ❤️ 打造</sub>
</p>
