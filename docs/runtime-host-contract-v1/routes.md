# child business route inventory

## 分类说明

- `Renderer allowlisted`：Electron 接受 Renderer `hostapi:fetch` 并可到达该业务 path。
- `child direct`：child 注册，但未确认是 Renderer IPC public path；可能供 CLI、测试或内部直连使用。
- `LEGACY-REJECTED`：path 仍注册，返回明确 bad request；它是当前可观察行为。
- `main-owned`：Electron 在 child 前处理，见 [scope.md](scope.md)。

Renderer public entry 由 Electron [capabilities.ts](../../electron/api/routes/capabilities.ts)、[sessions.ts](../../electron/api/routes/sessions.ts)、[cron.ts](../../electron/api/routes/cron.ts)、[channels.ts](../../electron/api/routes/channels.ts)、[providers.ts](../../electron/api/routes/providers.ts)、[runtime-topology.ts](../../electron/api/routes/runtime-topology.ts) 等 route 维持；Rust child 的 Host-owned loopback 入口是 [host HTTP server](../../runtime-host/host/src/http/server.rs)，private control 在 [runtime-host/host/src/control/](../../runtime-host/host/src/control/) 中只处理 framed wire/ready/EOF/outcome/event loop。业务 handler/adapter 位于对应 owner module；loopback router 只消费 installed `ModuleCatalog` 派生的 route descriptors，不保留 compatibility/business special-case。legacy root compatibility module 已删除，不再注册 `GET /health`、`POST /dispatch`、`POST /lifecycle/restart` 或 `POST /lifecycle/stop`。`ModuleDescriptor.effects` 声明 effect ownership，Host 安装路径把 Foundation `ModuleScope` registrations 映射给 Platform catalog 校验 scoped registrations。team/fleet/session 等业务入口是 owner module descriptors，loopback listener 才是 Host transport extension。Platform loopback outcome 支持 Response/Stream/Upgrade，当前 Host 统一 loopback server 直接写回 session stream 与 fleet terminal upgrade outcome；统一 listener 自身作为 Host transport extension scope 管理。[VERIFY: runtime-host/platform/src/module.rs:141-204] [VERIFY: runtime-host/platform/src/module.rs:239-304] [VERIFY: runtime-host/platform/src/loopback.rs:152-218] [VERIFY: runtime-host/host/src/module_registry/install.rs] [VERIFY: runtime-host/host/src/http/router.rs] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/mod.rs:73-85] [VERIFY: runtime-host/host/src/http/server.rs:20-40] 旧 `runtime-host/composition/*.ts` route composition 已是历史来源，不是当前 active owner。

## A. transport and child operational surface

| Method | Path | Classification | Notes |
| --- | --- | --- | --- |
| private control | `host.health` | Electron child-private | replaces retired root `GET /health`; not Renderer API. |
| private control | `host.runtime.snapshot` | Electron child-private | host/private runtime snapshot; not Renderer API. |
| retired | `GET /health` | retired | legacy root compatibility removed. |
| retired | `POST /dispatch` | retired | legacy v1 envelope removed; product traffic uses signed loopback module routes. |
| retired | `POST /lifecycle/restart` | retired | child process restart is Electron `POST /api/runtime-host/restart`; peer lifecycle restart is `/api/runtime-control/lifecycle/restart`. |
| retired | `POST /lifecycle/stop` | retired | child process stop is `DirectRuntimeHost.stop()`/stdin EOF; peer lifecycle stop is `/api/runtime-control/lifecycle/stop`. |
| `GET` | `/api/runtime-host/health` | Renderer allowlisted | application health projection. |
| `GET` | `/api/runtime-host/transport-stats` | Renderer allowlisted | transport metrics projection. |
| `GET` | `/api/runtime-host/provider-env-map` | Renderer allowlisted | sanitized projection. |
| `GET` | `/api/runtime-host/host-bootstrap-settings` | Renderer allowlisted | sanitized projection. |
| `GET` | `/api/runtime-host/gateway-launch-plan` | Renderer allowlisted | sanitized projection. |
| `GET` | `/api/runtime-host/team-webhook-auth` | Renderer allowlisted | public auth projection. |
| `GET` | `/api/runtime-host/operations?owner=` | retired | generic operation query projection removed; async completion is exposed only through an owner/facade typed operation query/event. |
| `GET` | `/api/runtime-host/usage/recent` | Renderer allowlisted | explicit runtime scope; strict `{entries,coverage}` via Usage route, not an array. |
| `GET` | `/api/runtime-host/usage/session-timeseries` | Renderer allowlisted | same envelope; coverage is confined to the requested Agent/session. |
| `GET` | `/api/workbench/bootstrap` | Renderer allowlisted | workbench bootstrap. |
| `GET` | `/api/plugins/runtime` / `/api/plugins/catalog` | Renderer allowlisted | plugin projections. |

Evidence: [capabilities.ts](../../electron/api/routes/capabilities.ts)、[cron.ts](../../electron/api/routes/cron.ts)、[runtime-host-delivery/control.ts](../../electron/main/runtime-host-delivery/control.ts)、[private_control.rs](../../runtime-host/host/src/module_registry/private_control.rs)、[http/router.rs](../../runtime-host/host/src/http/router.rs)。

### Usage 覆盖信息合同（2026-11-04 显式批准）

recent 与 session-timeseries 的成功值统一为 `{entries, coverage}`，不再返回 entries-only 数组。entry 数值字段不变。OpenClaw coverage 为 `{kind:"reported"}`，保留其原报告口径；Matcha 为 `{kind:"observed",hasMore,nativeOutcomeUnknown,unknownEntries}`，未知点只含 `sessionId/agentId/timestamp/reason`。五种 reason 与严格边界由 canonical desktop type 定义。合法未知计量仍为 200，已知记录正常返回；无法读取或协议损坏仍 503。`nativeOutcomeUnknown` 只描述原 native 查询范围，`hasMore` 仅表明 recent 截断，不承诺全历史或精确 UI 时间窗完整；详情只汇总请求 session 的覆盖信息。signed scope、权限与 native 协议不改，不支持旧数组 fallback。[VERIFY: src/types/desktop/usage.ts] [VERIFY: runtime-host/modules/usage/src/domain/model.rs] [VERIFY: runtime-host/integrations/matcha-agent/src/usage/mod.rs] [VERIFY: electron/main/runtime-host-delivery/transport/usage.ts:87] [VERIFY: electron/api/routes/runtime-host-usage.ts:25]

### World 独立评测私有入口（非 HTTP route）

| Renderer Main IPC | private Host control | 私有输入／职责 |
| --- | --- | --- |
| `world:prepareEvaluation({world})` | `world.evaluation.prepare` | Main 原生 picker 读取配置；Host 接 `{world,configuration}`，严格解码并做纯配置校验，返回 Main-held 原配置与 safe summary，不是 DB 授权验证。 |
| `world:commitEvaluation({world,ticket,accept})` | `world.evaluation.install` | Main 重核 ticket／admission 后交完整原输入，现有 root-only World owner 安装，返回 exact receipt 或 typed rejected／unknown。 |
| `world:evaluationStatus({world})` | `world.evaluation.status` | 只读持久 canonical，返回 `{world,configured,commitId}`；不是当前权限或 ready 证明。 |

三条 IPC 已列入 preload runtime-owned 名单；三条 control 注册于 Host private catalog，不加入普通 signed World HTTP 路由。[VERIFY: electron/preload/ipc-contract.ts:52-62] [VERIFY: electron/main/world/private-ipc.ts:32-54] [VERIFY: runtime-host/host/src/module_registry/private_control.rs:29-57,145-181,260-271] [VERIFY: runtime-host/host/src/bootstrap/world_evaluation.rs:8-55] [VERIFY: runtime-host/modules/world/src/owner/runtime.rs:375-392,598-603]

## B. capability and topology surface

| Method | Path | Classification | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/capabilities/list` | Renderer allowlisted | capability discovery. |
| `POST` | `/api/capabilities/describe` | Renderer allowlisted | `{ id, scope }`. |
| `POST` | `/api/capabilities/execute` | Renderer allowlisted | main business mutation/operation protocol；business execution 走 Electron route → signed loopback module route → owner module/facade，不走 Rust private control；Toolchain prepare 不走 capability execute，改走 dedicated `/api/toolchain/uv/prepare`；Remote Fleet start/stop/sync 不走 capability execute，直接走 `/api/remote-fleet/*` → signed Rust `/api/fleet`；其他 accepted-only async operation 使用 owner/facade typed operation query/event。 |
| `GET` | `/api/runtime-adapters/list` | Renderer allowlisted | Runtime Endpoint Directory projection; current Rust surface is fixed local OpenClaw/Matcha peers, not dynamic registry. |
| `GET` | `/api/runtime-adapters/instances/list` | Renderer allowlisted | Runtime Endpoint Directory projection. |
| `GET` | `/api/runtime-connectors/list` | Renderer allowlisted | Runtime Endpoint Directory projection. |
| `GET` | `/api/runtime-endpoints/list` | Renderer allowlisted | Runtime Endpoint Directory projection; readiness controls availability and private PID/token/path/raw state are not exposed. |
| `POST` | `/api/runtime-connectors/connect` | `LEGACY-REJECTED` | must return legacy rejection. |
| `POST` | `/api/runtime-connectors/disconnect` | `LEGACY-REJECTED` | must return legacy rejection. |

Evidence: [capabilities.ts](../../electron/api/routes/capabilities.ts#L164-L283)、[route-boundary.ts](../../electron/api/route-boundary.ts#L201-L207)、[runtime-topology-routes.ts](../../runtime-host/api/routes/runtime-topology-routes.ts#L12-L51)。

## C. Session public observation / signed routes

Session 操作经 `/api/capabilities/execute`；Main 校验后投影到 fixed signed Sessions module routes。新增 observe/release 不直接放开 legacy Renderer paths。[VERIFY: electron/api/routes/sessions.ts:78] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/mod.rs:73-85]

| Signed route | 公共 contract |
| --- | --- |
| `POST /api/sessions/observe` | id=`session.management`、operationId=`sessions.observe`；scope/target=`{kind:"session",identity:I}`；input=`{sessionIdentity:I,sessionKey:I.sessionKey,leaseId,limit?}`，limit latest-only 1–200，无 public window。200 strict `{leaseId,view}`；待完成观察被同 lease 主动释放时返回 strict `{leaseId,outcome:"released"}`，无 view，不代表 runtime 不可用。 |
| `POST /api/sessions/release` | 同 family/identity，operationId=`sessions.release`，input 无 limit；200 strict `{outcome:"released"|"not-found"}`；只关接收需求，不 abort。 |
| `POST /api/sessions/send` | id=`session.prompt`、operationId=`sessions.send`；三处完整 identity 匹配，input=`{identity:I,endpointSessionId?,message,runId?,idempotencyKey?,deliver?,attachments}`，无 routeKey。既有 response 不变。 |
| `POST /api/sessions/abort` | id=`session.abort`、operationId=`sessions.abort`；三处完整 identity 匹配，input=`{identity:I,endpointSessionId?,runId?,approvalIds?}`；无审批不发空 approvalIds，既有 response 不变。 |
| `GET /api/sessions/events` | signed Session SSE；delta 与成功同步 commit resync，Main 只向 authorized complete identity 的页面投递，非全窗口广播。 |
| `POST /api/sessions/thinking` | id=`session.thinking`；scope/target 相同，AgentScope 仅 `sessions.thinking.get`、SessionScope 可 get/set；GET input=`{modelSelectionId?}`，SET input=`{level:string|null}`。200 返回 typed available／confirmed／失败 outcome，详见 [Renderer 思考合同](renderer-api.md#session-思考强度本轮显式合同)。 |

observe/release signed decision scope=`sessions:read`、capability=`session.management`、subject=`session-timeline`、endpoint 为 exact route；invalid/rejected400，unavailable/unknown503。leaseId 不替代身份或 native 授权，opaque history cursor/generation 不公开。[VERIFY: runtime-host/modules/sessions/src/adapters/loopback/observation.rs:9-76] [VERIFY: electron/main/runtime-host-delivery/transport/sessions/observation.ts:9-76] [VERIFY: electron/main/runtime-host-delivery/transport/sessions/send.ts:22-35] [VERIFY: electron/main/runtime-host-delivery/transport/sessions/abort.ts:12-41]

thinking signed decision 使用 GET `sessions:read`／SET `sessions:write`、capability `session.thinking`、subject `session-thinking`；错误 envelope／授权分别为 400／401。此处 GET／SET 是 capability operation，HTTP 均为 POST。`level:null` 清 override，不等于关闭；typed confirmed 与模型执行分开。[VERIFY: electron/main/runtime-host-delivery/transport/sessions/thinking.ts:11-47] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/thinking.rs:135-191]

### Legacy session routes

Session mutation is capability-first；下列 legacy read/rejection 与新增 signed active routes 分开记录，不以旧注册清单推断新增 producer 已完成。

| Method | Path | Classification | Current behavior |
| --- | --- | --- | --- |
| `POST` | `/api/sessions/list` | child direct | valid legacy read-only session list after endpoint validation；response `sessionIdentity` uses canonical `endpoint + agentId + sessionKey`, while `endpointSessionId` remains peer-local metadata. |
| `POST` | `/api/sessions/approvals` | child direct | valid legacy read-only approvals query after identity validation. |
| `POST` | `/api/sessions/permission` | internal signed transport | only reached from Electron `session.management` `sessions.permission.get/set`; request must bind `scope.identity == target.identity == input.sessionIdentity` and `input.sessionKey == identity.sessionKey`. |
| `POST` | `/api/sessions/window`, `/api/sessions/state` | `LEGACY-REJECTED` | explicitly rejected because they may hydrate session state; use capability execution. |
| `POST` | `/api/sessions/create`, `/load`, `/prompt`, `/patch`, `/rename`, `/delete`, `/archive`, `/unarchive`, `/status`, `/switch`, `/resume`, `/abort`, `/approval/resolve` | `LEGACY-REJECTED` | explicit rejection; use `/api/capabilities/execute` with an appropriate capability target. |

Electron’s public Renderer allowlist does not currently expose these legacy session paths; Renderer uses the capability contract in [renderer-api.md](renderer-api.md)。

Evidence: [session-routes.ts](../../runtime-host/api/routes/session-routes.ts#L36-L144)。

## OpenClaw 普通问答

沿用 `POST /api/capabilities/execute`：id=`openclaw.question`，scope=`{kind:"runtime-instance",endpoint:{kind:"native-runtime",runtimeAdapterId:"openclaw",runtimeInstanceId:"local"}}`，target=`null`。输入中的完整 `sessionIdentity` 必须属于该 endpoint；Electron 使用当前 Session page 授权，不要求 list 先取得 observe lease。[VERIFY: src/types/openclaw-question.ts:43-61] [VERIFY: electron/api/routes/capabilities.ts:470-484]

| operationId | input | 成功结果 |
| --- | --- | --- |
| `question.list` | `{sessionIdentity}` | `{questions: OpenClawPendingQuestionRecord[]}`；只含原生 pending、精确 agentId/sessionKey 匹配且无 secret-store 标记的普通问题。 |
| `question.resolve` | `{sessionIdentity,id,answers:{answers:Record<questionId,string[]>},resolvedBy?,resolutionId?}` | `{status:"answered",answers:{answers:Record<questionId,string[]>}}`；id 是实际 native request ID。 |

固定经 OpenClaw Driver 与 Gateway。resolve 先私有 `question.get` 核对 id、完整会话归属、pending 与非秘密状态，再提交原生 resolve；`get`/`cancel` 不新增公共 operation，Matcha 不启用。list 是只读查询，不建立 mutation call-log；resolve 保留原审计路径。未知或不可用不伪装回答成功。[VERIFY: runtime-host/integrations/openclaw/src/port/control.rs:158-224] [VERIFY: runtime-host/integrations/openclaw/src/gateway/loopback.rs:235-259]

## D. OpenClaw / provider / settings / skills / channel reads

| Method | Path / pattern | Classification |
| --- | --- | --- |
| `GET` | `/api/openclaw/status`, `/ready`, `/dir`, `/config-dir`, `/subagent-templates`, `/workspace-dir`, `/task-workspace-dirs`, `/skills-dir`, `/cli-command`, `/tool-permission-mode` | Renderer allowlisted |
| `GET` | `/api/openclaw/subagent-templates/:templateId` | Renderer allowlisted |
| `PUT` | `/api/openclaw/tool-permission-mode` | Renderer allowlisted |
| `GET` | `/api/settings`, `/api/settings/:key` | Renderer allowlisted; public snapshot excludes secrets/native raw config |
| `POST` | `/api/settings/desired` | Renderer Settings public intent; Electron Main adapts to signed Rust desired transport |
| `POST` | `/api/team/prompts` | Renderer allowlisted; signed Organization fixed-prompt read/save/preview, separate from Settings desired |
| `GET` | `/api/provider-accounts`, `/api/provider-accounts/:id/has-api-key` | Renderer allowlisted |
| `GET` | `/api/provider-models`, `/api/provider-models/selectable`, `/api/provider-models/discover` | Renderer allowlisted |
| `GET` | `/api/capability-routing` | Renderer allowlisted |
| `GET` | `/api/channels/snapshot`, `/api/channels/pairing/:channelType` | Renderer allowlisted |
| `POST` | `/api/channels/config/validate`, `/api/channels/credentials/validate` | Renderer allowlisted |
| `GET` | `/api/skills/status`, `/api/skills/effective` | Renderer allowlisted |
| `POST` | `/api/skills/clawhub/install` | Renderer allowlisted; Rust Skills runtime ops executes legacy ClawHub CLI |
| `POST` | `/api/skills/readme` | child direct; not present in current Electron public allowlist |
| `POST` | `/api/clawhub/search` | Renderer allowlisted; Rust external ClawHub registry search |
| `GET` | `/api/subagents/*` | `LEGACY-REJECTED` (registered as POST routes) |

### Team 固定提示词

Renderer 与 signed child 均用 `POST /api/team/prompts`，不经 `team.runtime` 或 Settings desired；Electron 拒绝 query，输入严格按 operation 解码，Rust 拒绝未知字段。签名 endpoint 固定此 path、subject=`team-prompts`、capability 为本次 operation；read 用 `team:read`，save／preview 用 `team:write`。[VERIFY: electron/api/route-boundary.ts:363,694] [VERIFY: electron/api/routes/team-prompts.ts:17-33] [VERIFY: electron/main/runtime-host-delivery/transport/teams/prompts.ts:35-49] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/prompts.rs:17-69]

| operation | 精确请求字段（除 `operation`） | 200 响应 |
| --- | --- | --- |
| `team.prompts.read` | 无 | `{revision,values,defaults}` |
| `team.prompts.save` | `{expectedRevision,values}` | `{revision,values}`；Organization SQLite 单例事务 CAS 成功后整体替换、revision 加一 |
| `team.prompts.preview` | `{values,group,variant}` | `{prompt}`；只组装草稿，不保存或执行 |

`values`／`defaults` 是精确 19 键的字符串 map，原始 UTF-8 单字段 ≤64 KiB、合计 ≤512 KiB；save／preview 还要求非空、默认 `{{插槽}}` 名称及次数完全一致，不允许新增或删除插槽，插入值不递归替换。JSON 转义后的请求封套在 Electron 与 child 均限 4 MiB，不把封套限制当成原文预算。`expectedRevision` 为非负安全整数，缺设置记录时 revision 0；冲突不覆盖。group 为 discussion/design/execution/repair/introduction；单形态组 discussion/design/introduction 使用 variant=`work`，execution 接受 work/review，repair 接受 missing/declared/unreadable。样例复用生产拼装，不是 native 运行验收。[VERIFY: src/types/team-prompts.ts:1-42,70-83,133-148] [VERIFY: runtime-host/modules/organization/src/prompts/mod.rs:7-115] [VERIFY: runtime-host/modules/organization/src/prompts/preview.rs:14-66] [VERIFY: runtime-host/modules/organization/src/store/prompts.rs:15-33] [VERIFY: runtime-host/modules/organization/src/store/records/mod.rs:165-169] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/mod.rs:30,275-278]

业务错误使用 `{success:false,error:string,code:string,key?:string}`：400 `TEAM_PROMPTS_INVALID`（字段错误可带 key；error 为校验原因），409 `TEAM_PROMPTS_CONFLICT`，503 `TEAM_PROMPTS_UNAVAILABLE` 或 `TEAM_PROMPTS_OUTCOME_UNKNOWN`；只有 INVALID 允许 key。signed child 授权失败为 401，由 Electron 转安全 unavailable／save unknown，不透传未识别响应。save 的送达／提交或响应结果未知不等于未保存，客户端阻止再次 save，显式 read 回读后保留本地编辑再决定，不自动重发。[VERIFY: runtime-host/modules/organization/src/adapters/loopback/prompts.rs:108-149] [VERIFY: src/types/team-prompts.ts:108-122] [VERIFY: electron/main/runtime-host-delivery/transport/teams/prompts.ts:51-68] [VERIFY: src/lib/team-prompts-api.ts:31-53] [VERIFY: src/plugins/teams/settings/useTeamPrompts.ts:32-87]

设置保存不改变 graph／run snapshot、端口枚举或重试预算；Activity 首次登记在刷新后的同一事务中冻结 prompt，既有 retry／restore 不重拼。讨论／设计仍走 system provenance，Matcha native `runs.submit` 当前无该注入字段，本轮未改 server 或降为用户正文；因此 API／preview 成功不证明 Matcha 已消费。[VERIFY: runtime-host/modules/organization/src/store/durable.rs:470-505,1558-1599] [VERIFY: runtime-host/modules/organization/src/store/facts/transaction.rs:354-366] [VERIFY: runtime-host/host/src/composition/host/ports/organization.rs:290-319] [VERIFY: runtime-host/integrations/matcha-agent/src/session/adapters/runtime.rs:302-313] [VERIFY: matcha-agent/app-server/src/session/dispatch.rs:55-63]

### 渠道

渠道适配按已授权的 ClawX 行为对齐，native 基线为 OpenClaw `2026.9.2`；当前 Renderer 入口以 `src/lib/channel-runtime.ts` 为准：

- `POST /api/channels/delete-config`（`channels.config.delete`）接收 `{ channel, accountId? }`：省略 `accountId` 删除全渠道；显式非空 `accountId` 仅删除该账户，不能将省略值补成 `default`。返回 `{ outcome: "confirmed" | "target_rejected" | "unknown" }`；transport 的 `accountId` 为 `Option<String>`。
- `POST /api/channels/config/read` 读取配置；`POST /api/channels/configure` 提交配置；`POST /api/channels/login` 编排登录。非 running 的 form/read 使用本地插件原生 channel schema；企微无此 schema，使用既有 ClawX/产品 `botId` / `secret` 表单 descriptor，其字段语义由实际插件 account reader 核验，不称 native schema。read 从 native config store 投影非敏感标量，不发 RPC；running 仍使用 Gateway schema/config，失败不回退离线。登录取得 native 账户后，以该账户执行配置 finalization，成功后才返回 connected。配置、绑定、登录材料仍由 Integration / native owner 持有，Host 不复制成 durable facts。
- `POST /api/channels/config/read` 成功返回 `{ success: true, values, agentId }`：`values` 仅含安全渠道字段，独立的 `agentId: string | null` 只表示当前渠道/账号明确的简单 route binding；无绑定或绑定冲突返回 `null`，不把 wildcard、channel-level、peer-specific 或 ACP binding 推断成账号绑定，也不推断 `main`。schema 无字段时仍读取绑定。Rust loopback 对应严格 `{ values, agentId }`，Electron 校验后转发；绑定事实仍由 OpenClaw 持有，不增加 UI 缓存或 Host store。
- `GET /api/channels/snapshot`：`runtime_running` 来自既有 supervisor。非 running 时通过 native config store 读取、零 RPC；微信账户读取 `openclaw-weixin/accounts.json` 索引，未登录保留已配置渠道项但不造 `default`。running 时读取 native 状态，RPC 失败不盲目回退本地。OpenClaw SQLite state 不等同于微信插件账户 JSON/index。

configure/delete 已接入 native config store：非 running 时锁内原子提交；running 时 `config.get` / `config.set` 使用 `baseHash`，文档相等为 `Noop`，已有同 owner binding 不重排。`MayHaveReached` 先只读 native store 确认，未确认才 RPC readback，不以本地重写兜底。登录 finalization 与普通 configure 均在同次配置事务内浅 merge：省略字段保留，提交的对象/数组整体替换，显式空串/null 原值覆盖而非删除；native 拒绝的值不绕过校验。仅精确识别 native `INVALID_REQUEST` / `config changed since last load; re-run config.get and retry` 为 CAS 冲突，最多三次提交，每次重新读取文档/baseHash 并应用原始变更；其他错误不重试。删除按全渠道/账户范围清理配置与 bindings，最后账户删除时清渠道；微信最后账户以插件索引判断，登录材料由微信 helper 清理。OpenClaw `2026.9.2` pairing 清理在 `state/openclaw.sqlite` 的 `channel_pairing_allow_entries` / `channel_pairing_requests` 两表内，按 `channel_key` 与可选 `account_id` 事务删除，不创建表、不混用插件旧 allowFrom 文件。

WhatsApp 删除在每次配置提交前按 native 账户继承/覆盖与 Gateway cwd 解析 `authDir`，构造 cleanup plan；提交确认后才清理。managed `credentials/whatsapp` 严格子目录可递归删除，legacy OAuth 根仅清 Baileys 文件；共享目录、外部路径、父根、symlink/reparse escape 与越界 OAuth override 在提交前拒绝。CAS 耗尽返回 `target_rejected`，提交后清理失败返回 `unknown`。离线表单仅投影有依据的标量字段，不以空表单表示成功；微信 `2.4.8` 的真正 channel schema 仅含 `replyProgressMessages`，不混用插件级配置 schema。插件未安装、来源歧义或 schema 不可读仍返回 `unknown`；当前本地 `2026.9.2` 安装包未包含 WhatsApp extension，未验证其离线表单。上述不表示所有 ClawX 边缘行为或真实登录/删除现场已验证。

当前实现依据：`runtime-host/modules/channels/src/adapters/loopback/delete.rs`、`runtime-host/modules/channels/src/owner/actor.rs`、`runtime-host/integrations/openclaw/src/surfaces/channels/adapter.rs`、`runtime-host/integrations/openclaw/src/surfaces/channels/gateway/status.rs` 与 `surfaces/channels/gateway/config.rs`、`surfaces/channels/gateway/config/{mutation,credentials}.rs`。

Provider accounts 的原路由不扩展：Renderer `GET /api/provider-accounts` 经 Main 转 signed `POST /api/provider-accounts`；`providerAccounts.list` 返回 200 `{accounts,reports}`，`providerAccounts.get` 返回 200 `{account,reports}`，均必带 reports。get 是既有 signed operation，不是下方被拒绝的 Renderer `GET /api/provider-accounts/:id`。`GET /:id/has-api-key` 仍只返回 `{hasKey:boolean}`，失败不伪造 false，也不是 ready 证明。[VERIFY: electron/api/routes/provider-accounts.ts:23-78] [VERIFY: electron/main/runtime-host-delivery/transport/providers/accounts.ts:58-84,162-188,251-259] [VERIFY: src/lib/provider-accounts.ts:370-395]

Accounts replace/delete、models replace、routing replace 接单仍 strict 202；安全 mutation detail 的 native 保留 changed/applied/observed 并必带 reports。当前报告只从 ProviderOwner snapshot 经原读路径返回，不从历史 receipt 恢复，不加 health 路由或 polling；逐 peer/account 字段与消费语义见 [Renderer Provider 报告](renderer-api.md#provider-当前运行报告)，验收见 [Provider dev](../architecture-knowledge/modules/provider-model-secret/dev.md#2026-10-26-单账号故障隔离验证-open)。

`/api/provider-models/discover` response 只保留 public model option 字段：`modelId`、`capabilities`、`contextWindow`、`maxTokens`、`timeoutMs`、`aspectRatio`、`resolution`、`quality`；不返回 `source`、`checkedAt`、`apiKey`、`baseUrl`、`headers`、`runtimeModelRef`、`accountId`。

Legacy rejections within this family:

- `POST /api/provider-accounts/validate`; `GET /api/provider-accounts/:id/api-key`; `GET /api/provider-accounts/:id`;
- `GET /api/provider-models/:id`;
- `GET /api/channels/config/:channelType`;
- all listed subagent routes.

Evidence: [openclaw-routes.ts](../../runtime-host/api/routes/openclaw-routes.ts#L35-L61)、[settings-routes.ts](../../runtime-host/api/routes/settings-routes.ts#L17-L33)、[provider-routes.ts](../../runtime-host/api/routes/provider-routes.ts#L20-L40)、[provider-models-routes.ts](../../runtime-host/api/routes/provider-models-routes.ts#L16-L34)、[channel-routes.ts](../../runtime-host/api/routes/channel-routes.ts#L29-L62)、[skills-routes.ts](../../runtime-host/api/routes/skills-routes.ts#L13-L17)、[subagent-routes.ts](../../runtime-host/api/routes/subagent-routes.ts#L7-L23)。

## E. operations: platform, security, cron, files

| Method | Path | Classification |
| --- | --- | --- |
| `GET` | `/api/platform/runtime/health`, `/api/platform/tools` | Renderer allowlisted |
| `POST` | `/api/diagnostics/archive`, `/api/diagnostics/archive/download` | Renderer allowlisted; main-owned diagnostics archive receipt/download surface |
| `POST` | `/api/platform/tools/query` | child direct; not in current public allowlist |
| `GET` | `/api/toolchain/uv/check` | Renderer allowlisted; Electron projects `toolchainTransport.status()` from modules/toolchain owner loopback to `{ installed }` |
| `POST` | `/api/toolchain/uv/prepare` | Renderer allowlisted; Electron calls `toolchainTransport.prepare()` and returns public outcome |
| `GET` | `/api/security`, `/api/security/destructive-rule-catalog`, `/api/security/audit` | Renderer allowlisted |
| `GET` | `/api/cron/jobs`, `/api/cron/session-history` | Renderer allowlisted |
| `POST` | `/api/cron/jobs/{create,update,delete,toggle}` | Renderer allowlisted; fixed Cron capability envelope，成功接单仅 strict 202 CallReceipt |
| `POST` | `/api/cron/results` | Renderer allowlisted；`{callId,command,jobId?}` 绑定本次 create/update/delete（toggle→update），短读 exact job / `{removed}` |
| `POST` | `/api/files/{read-text,read-binary,stat,list-dir,thumbnails,write-text,stage-paths,stage-buffer,thumbnail}` | `LEGACY-REJECTED`; use capability execution |

Evidence: [route-boundary.ts](../../electron/api/route-boundary.ts#L172-L173)、[toolchain.ts](../../electron/api/routes/toolchain.ts#L8-L88)、[security-routes.ts](../../runtime-host/api/routes/security-routes.ts#L16-L20)、[file-routes.ts](../../runtime-host/api/routes/file-routes.ts#L18-L38)。

### Cron 列表、写入回执、手动触发与历史

`GET /api/cron/jobs` 按 runtime-instance 读原生目录，隐藏停用的系统任务，不排除暂停的普通任务或当前表单不能编辑的任务。Cron owner 只投影一次，HTTP 返回与 CallLog 的状态、条数以同一结果为准。列表与 `/api/cron/results` 的写入回执共用任务投影；回执按本次 Call 和原生 job ID 领取，不套用列表的可见性规则。

Matcha 原生定义缺少公共任务必需的名称或创建／更新时间时不纳入产品列表，不补造元数据；已纳入的任务无法通过公共投影时，返回既有 502，而不是成功返回缺行列表。旧原生 cron 表达式保留原文和 UTC，并置 `formReadOnly`；OpenClaw 列表语义不变。

- `agentId` 是显式配置，可省略；`effectiveAgentId` 是 OpenClaw 读列表时解析的执行 Agent，只读，不保证出现在写入回执。`sessionBound`、`formReadOnly` 仅为展示与表单提示，不改变原生权限。
- `message` 只投影 Agent 指令或系统事件文本。`on-exit`、`stream` 只投影计划类型；`default` 表示未显式配置投递，`webhook` 只投影模式，`announce` 只投影实际提供的路由字段。不公开会话 key、命令、执行权限或 webhook URL。
- 编辑只提交改动字段。未改计划不写 `schedule`，保留原生错峰；替换计划时由 OpenClaw 按新计划确定错峰。列表提供 `configRevision` 时，编辑以 `input.expectedConfigRevision` 提交，版本冲突不重放。暂停或恢复仍只写 `enabled`。
- Matcha 更新／删除先核对原生快照的计划 ID 与 revision，再凭该版本单次写入；坏快照不发送写入。更新合并未修改字段，同种计划编辑保留原生 `recurring`。创建／更新的回执缺原生 revision 或与请求的启停值不符时，保持本次结果未知，不以列表回读代替确认；原生明确报告上一次配置提交未决而拒绝本次写入时，按不可用处理。

列表及 create/update/toggle 的 `CronJob` 使用 `model?: string`：有覆盖时返回非空字符串，无覆盖时省略字段，不返回 `null`，也不填入解析后的默认模型。

create/update 的 capability envelope `input.model` 使用 `model?: string | null`：

| 操作 | 省略 / `undefined` | `null` | 非空字符串 |
| --- | --- | --- | --- |
| `cron.create` | 不设覆盖，跟随 Agent 默认模型策略 | 同省略 | 设置任务模型覆盖 |
| `cron.update` | 保留现有覆盖 | 清除覆盖，恢复 Agent 默认模型策略 | 设置任务模型覆盖 |

Renderer store 的 create 白名单保留 `model`，update 沿现有输入透传；JSON 序列化省略 `undefined`、保留 `null`。Electron 只校验和转发公开 DTO，不解析默认模型；OpenClaw 仍是 Cron 原生事实与模型执行策略的 owner。

`cron.trigger` 保持原同步接单结果，不改为配置写入的 strict 202。两端均须先取得 CallLog 并完成 accepted/running 持久记录才提交原生调用；审计或 owner 准入失败使用既有 503。命令入队后的回执丢失按既有 409 结果未知处理，不自动重发。Matcha 仅从同计划的原生手动回执确认接单，核对回执 UUID、`dueAtMs`、submitted 对应的 Run／Session 身份及状态；只有形状完整的 rejected 才确认拒绝。未发送为 unavailable，交付不明或不能确认接单的响应为 outcome-unknown。Accepted 和 CallLog succeeded 只确认接单；终态只更新同一 Call 的 `executionStatus`，不改变接单的 status、结束时间或回执。HTTP 等待结束、停止观察或接单后审计失败不撤销已提交 Run。`openclaw.cron.execution` 仅用于 OpenClaw；Matcha 任务列表仍由原生回执触发同实例回读。

`GET /api/cron/session-history` 以显式 runtime-instance scope 和 Cron session key 读取，省略 scope 延续 OpenClaw。Matcha 的 `:run:<sessionId>` 后缀匹配原生回执的 session ID，不是 run ID。按最近 `limit` 条原生回执筛选，合并同一会话时以最新可读回执定位，再按由旧到新投影每个会话的原生尾部条目，最多返回 `limit` 条可见文本（1–200，默认 200）。该窗口可能不含旧回执或足量可见文本，且不是某次 Run 的独立 transcript。非法读回包／本地读取超时分别使用既有 502／504；合法身份不匹配仍是 422。Host 放弃历史读取后不继续发起剩余读取，按既有失败结果结算 CallLog；不取消原生执行。

Evidence: [Cron types](../../src/types/cron.ts)、[Cron store](../../src/plugins/tasks/stores/cron.ts)、[Cron route](../../electron/api/routes/cron.ts)、[Cron transport](../../electron/main/runtime-host-delivery/transport/cron.ts)、[Matcha history](../../runtime-host/integrations/matcha-agent/src/cron/history.rs)、[Matcha 接单](../../runtime-host/integrations/matcha-agent/src/cron/mod.rs)、[CronHandle](../../runtime-host/modules/cron/src/api.rs)、[Cron owner](../../runtime-host/modules/cron/src/owner/actor.rs)。

## F. external connector and Remote Fleet

### External connector

| Method | Path | Classification |
| --- | --- | --- |
| `GET` | `/api/external-connectors`, `/mcp-server-programs`, `/status` | Renderer allowlisted |
| `POST` | `/probe`, `/session-status`, `/get`, `/upsert`, `/remove` | Renderer allowlisted；`/session-status` 请求体为 `sessionIdentity` + 可选 `endpointSessionId`，`endpointSessionId` 是 peer runtime session metadata，不参与 Host identity。 |

Evidence: [external-connectors.ts](../../electron/api/routes/external-connectors.ts)、[external.ts](../../electron/main/runtime-host-delivery/transport/connectors/external.ts)、[connectors loopback adapter](../../runtime-host/modules/connectors/src/adapters/loopback/external.rs)。

### Remote Fleet

| Method | Paths | Classification |
| --- | --- | --- |
| `GET` | `/api/remote-fleet/snapshot`, `/metrics`, `/terminal/sessions`, `/list-commands`, `/list-audit-events` | Renderer allowlisted |
| `POST` | register-connection/delete-connection/register-environment/delete-environment; write credential; remove node; probe/probe-connection; install/revoke agent; deploy/delete environment; drain/retire endpoint; start/stop runtime; sync capabilities; terminal open/reconnect/close | Renderer allowlisted; legacy node registration `/api/remote-fleet/register` 已关闭，不是 public active route；node dispatch receipts (`accepted/completed/rejected/outcomeUnknown`) 与 owner-local begin/terminal receipts 已投影为现有 renderer `command` payload |
| `WS` | Electron public `/api/remote-fleet/terminal/stream` → unified Rust loopback server Fleet terminal route | Renderer allowlisted WebSocket；route upgrade outcome, not an independent Host-owned listener |
| `POST` | `/api/remote-fleet/runtime-agent/ingress` | external RemoteAgent ingress, not Renderer IPC；Electron API server ingress proxy → Rust Fleet transport → Rust handler → FleetHandle core path 已接入 |

Current route/transport evidence: [fleet.ts](../../electron/api/routes/fleet.ts)、[Electron API server](../../electron/api/server.ts)、[fleet transport](../../electron/main/runtime-host-delivery/transport/fleet.ts)、[Rust fleet module route](../../runtime-host/modules/fleet/src/adapters/loopback/mod.rs)、[host HTTP server](../../runtime-host/host/src/http/server.rs)。

FleetOwner 当前仍保留单 Fleet durable authority；owner-local keyed lanes 已通过 Rust 侧证据，覆盖 terminal provider open、dispatch、connection/environment/resource lifecycle；Remote Fleet mutation payload projection、live recovery、startup Pending replay scanner、query refresh、terminal provider failure owner-local settlement 与 focused tests 已通过；不拆 per-target/per-resource owner。focused fault/backpressure、process restart/terminal replay、package/Windows、SSH bootstrap gates 未全闭合。

## G. Gateway lifecycle / repair

Electron 的 `/api/gateway/status` 读取安全状态投影；start/stop/restart/repair 经签名 runtime-control transport 进入 Rust，不由 Electron 持有第二套 peer lifecycle workflow。[VERIFY: electron/api/routes/gateway.ts:17-81] [VERIFY: electron/main/runtime-host-delivery/transport/runtime-control.ts:205-223]

| Renderer Host API | Signed child route（均为 POST） | 返回 |
|---|---|---|
| `POST /api/gateway/repair` | `/api/runtime-control/lifecycle/repair` | `202 CallReceipt {callId,accepted:true}`；module 为 `runtime-control`，command 为 `lifecycle.repair`；Busy 返回 409，不当成接单或成功。 |
| `GET /api/gateway/repair` | `/api/runtime-control/repair/status` | 200 安全快照 `{phase,trigger,failure}`；读取失败返回 503，不伪造 idle。 |

`phase = idle | stopping | repairing | preparing | starting | succeeded | failed`；`trigger = null | automatic | manual`；`failure = null | stopFailed | doctorFailed | doctorTimedOut | doctorCancelled | doctorSpawnFailed | preparationFailed | startFailed`。child read 使用 `runtime-control:read / runtime.repair.status / runtime-repair-status`，repair 使用 `runtime-control:write / runtime.lifecycle.repair / runtime-lifecycle-repair`，绑定原 endpoint 与严格签名 body。repair 只在 OpenClaw route fragment 实现，不扩 Matcha 能力。[VERIFY: runtime-host/modules/runtime-directory/src/domain/control.rs:128-174] [VERIFY: runtime-host/modules/runtime-directory/src/control_loopback.rs:344-354] [VERIFY: runtime-host/integrations/openclaw/src/driver/runtime_control_route.rs:148-194] [VERIFY: electron/main/runtime-host-delivery/transport/runtime-control.ts:130-141] [VERIFY: electron/api/routes/gateway.ts:121-137]

快照不包含 stdout/stderr、配置、token、私有路径或版本升级 marker；它是当前修复进度，不替代某次 CallReceipt 的终态。CallLog detail 的 `repair` 为可选安全快照，无值时省略，原 start/stop/restart detail 不新增 `repair:null`。[VERIFY: src/types/runtime-repair.ts:1-24] [VERIFY: runtime-host/modules/runtime-directory/src/call.rs:23-40]

## Route response rule

Rust module route handlers return `platform::loopback::RouteOutcome`; the Host HTTP substrate writes Response/Stream/Upgrade directly. There is no legacy `/dispatch` outer envelope on the Rust final path. Public responses must remain redacted; owner module adapters own DTO decode and projection. See [transport.md](transport.md)。
