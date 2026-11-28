# Renderer API 与 capability contract

## 1. Renderer 到 Host API 的固定入口

Renderer 的统一入口是 `hostApiFetch()`：

```ts
hostApiFetch(path, {
  method,
  headers,
  body,
  timeoutMs,
  signal,
})
```

它会生成 request ID，经 `hostapi:fetch` 发送给 Electron；`AbortSignal` 触发时另发 `hostapi:abort`。Renderer 不接触 Host API bearer token 或 child dispatch token。来源：[host-api.ts](../../src/lib/host-api.ts#L274-L332)、[hostapi-proxy-ipc.ts](../../electron/main/ipc/hostapi-proxy-ipc.ts#L35-L132)。

固定 IPC contract：

```text
hostapi:fetch({ requestId?, path?, method?, headers?, body?, timeoutMs? })
hostapi:abort({ requestId? })
hostapi:base-url()
```

来源：[ipc-contract.ts](../../electron/preload/ipc-contract.ts#L1-L78)、[hostapi-proxy-ipc.ts](../../electron/main/ipc/hostapi-proxy-ipc.ts#L8-L22)。

## 2. capability 是主要业务入口

Renderer 的 session、workspace media、provider、channel、skill、plugin、cron 等大部分 mutation 通过（workspace file 保留原 `/api/files/*`）：

```http
POST /api/capabilities/execute
```

```json
{
  "id": "session.prompt",
  "operationId": "sessions.prompt",
  "scope": { "kind": "..." },
  "target": { "kind": "..." },
  "input": {}
}
```

字段规则：

| 字段 | 规则 |
| --- | --- |
| `id` | 非空 capability ID。 |
| `operationId` | 非空 operation ID。 |
| `scope` | 必须为现有 `RuntimeScope`；不接受旧 `runtimeAddress`。 |
| `target` | 可为 `null`，否则必须是现有 `CapabilityTarget`。 |
| `input` | operation-specific JSON；可为 `undefined`。 |

来源：[capability-routes.ts](../../runtime-host/api/routes/capability-routes.ts#L17-L91)、[host-api.ts](../../src/lib/host-api.ts#L610-L643)。

相关 discovery API：

| Method | Path | 返回 |
| --- | --- | --- |
| `GET` | `/api/capabilities/list` | `{ capabilities }` |
| `POST` | `/api/capabilities/describe` | `{ capability }`，body `{ id, scope }` |
| `POST` | `/api/capabilities/execute` | operation-specific data / application response |

## 3. 已确认 Renderer capability families

此表记录 Renderer 已引用的 capability ID 与 operation family；完整 descriptor/target schema 以 runtime capability descriptor 和相应 wrapper 为准。

| capability ID | Renderer operation / 用途 | 关键 wrapper / evidence |
| --- | --- | --- |
| `workspace.file` | AgentScope；`files.readText/writeText/readBinary/stat/listDir`，仍经 `/api/files/*` | [host-api.ts](../../src/lib/host-api.ts#L964-L995)、[workspace capability](../../runtime-host/modules/workspace/src/capability.rs#L7-L48) |
| `workspace.media` | 保留 session key wire；`media.prepare/resolve/thumbnail/thumbnails/stagePaths/stageBuffer`；thumbnail 另接受独占的 `{endpoint,sessionKey,reference}`（opaque，≤512 字节），输出仍为 `{preview,fileSize}`；resolve 单次消费暂存 handle，历史引用则重核原生来源后读取 | [host-api.ts](../../src/lib/host-api.ts#L1170-L1193)、[media transport](../../electron/main/runtime-host-delivery/transport/workspace/media.ts#L125-L141) |
| `session.management` | `sessions.list`、`window`、`delete`、`rename`、`archive`、`unarchive`、`updateStatus`、`switch`、`resume`、`state`、`sessions.permission.get/set` | [host-api.ts](../../src/lib/host-api.ts#L546-L555)、[host-api.ts](../../src/lib/host-api.ts#L822-L1168) |
| `session.prompt` | `sessions.create`、`load`、`abort`、`prompt`、`sendWithMedia` | [host-api.ts](../../src/lib/host-api.ts#L840-L855)、[host-api.ts](../../src/lib/host-api.ts#L924-L1065) |
| `session.approval` | `approvals.list`、`approvals.resolve` | [host-api.ts](../../src/lib/host-api.ts#L1000-L1025) |
| `session.modelSelection` | `sessions.patchModel`；成功响应返回结构化 `modelState` | [host-api.ts](../../src/lib/host-api.ts#L1421-L1448) |
| `provider.routing` | provider routing capability projection；provider accounts/models 仍有 direct Host API reads/writes/discovery | [capability-routing.ts](../../src/lib/capability-routing.ts)、[provider-accounts.ts](../../src/lib/provider-accounts.ts)、[provider-models.ts](../../src/lib/provider-models.ts)、[provider-model-catalog.ts](../../src/lib/provider-model-catalog.ts) |
| `integration.channel` | channel integration operations | [channel-runtime.ts](../../src/lib/channel-runtime.ts) |
| `skill.management` | skill operations / import / gateway sync | [skills.ts](../../src/stores/skills.ts)、[Skills/index.tsx](../../src/pages/Skills/index.tsx) |
| `plugin.runtime` | plugin runtime operations | [plugins-store.ts](../../src/stores/plugins-store.ts)、[plugin-manager-client.ts](../../src/services/openclaw/plugin-manager-client.ts) |
| `scheduler.cron` | cron create/update/delete/toggle/trigger | [cron.ts](../../src/stores/cron.ts) |
| `settings.runtime` | 已从 Renderer capability envelope 退休；Settings 使用扁平 intent `GET /api/settings` + `POST /api/settings/desired`，由 Electron Main 适配到 Rust desired transport | [settings-runtime.ts](../../src/lib/settings-runtime.ts)、[settings-desired.ts](../../electron/api/routes/settings-desired.ts) |
| `security.runtime` | security operations | [security-runtime.ts](../../src/lib/security-runtime.ts) |
| `subagent.management` / `subagent.skills` / `subagent.tools` | agent and subagent configuration | [subagents.ts](../../src/stores/subagents.ts)、[agent-skill-config.ts](../../src/stores/agent-skill-config.ts)、[agent-tool-config.ts](../../src/stores/agent-tool-config.ts) |
| `team.runtime` | team package/run/graph/trigger/role chat/approval/cancel/delete operations；Rust Organization module path 已解码为 Organization owner command；TeamRun scheduler/watch/reconciliation 由 Organization coordinator 承接；unsupported legacy projection返回 unavailable/unknown/rejected，不伪造成功 | [team-runtime-client.ts](../../src/services/openclaw/team-runtime-client.ts)、[team_runtime_control.rs](../../runtime-host/modules/organization/src/application/team_runtime_control.rs)、[command.rs](../../runtime-host/modules/organization/src/owner/command.rs)、[coordinator.rs](../../runtime-host/modules/organization/src/owner/coordinator.rs) |

Provider model discovery/import 的 Renderer/Electron public DTO 不扩展：discovery response 仍只允许 `modelId`、`capabilities`、`contextWindow`、`maxTokens`、`timeoutMs`、`aspectRatio`、`resolution`、`quality`；`source`、`checkedAt`、`apiKey`、`baseUrl`、`headers`、`runtimeModelRef`、`accountId` 等 reference/private 字段不得暴露。

`OPEN`: 这不是对每个 operation input/output 的替代类型定义；对应 Renderer wrapper 和 runtime capability descriptor 是字段级权威。后续 Rust cutover 应以 operation family 为单元采集实际 request/response fixture。

### Agent Workspace 文件与 Session Media

`workspace.file` 五操作统一使用 `scope:{kind:'agent',endpoint,agentId}`、target `{kind:'workspace-file'}`；input 为 `{endpoint,agentId,relativePath,...原操作参数}`，scope/input 必须绑定同一 endpoint/agentId，不携带或合成 sessionKey。endpoint 显式选本地 OpenClaw 或 Matcha；文件访问不要求已有 Session。Main 与 Rust 均拒绝旧 session envelope、额外字段及非法 relative path，原成功 DTO、状态码与 public error 保持。[VERIFY: src/lib/host-api.ts:964-995] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/contract.ts:3-19] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/read-text.ts:85-129] [VERIFY: runtime-host/modules/workspace/src/adapters/loopback/text/mod.rs:27-79] [VERIFY: runtime-host/modules/workspace/src/adapters/loopback/text/mod.rs:173-206]

| operation | 原 Renderer → Rust 路由（均 POST） | relativePath 之外的 input |
| --- | --- | --- |
| `files.readText` | `/api/files/read-text` → `/api/workspace/files/read-text` | `endpoint,agentId,maxBytes?`；上限仍为 2 MiB |
| `files.writeText` | `/api/files/write-text` → `/api/workspace/files/write-text` | `endpoint,agentId,content`；UTF-8 上限仍为 2 MiB |
| `files.readBinary` | `/api/files/binary` → `/api/workspace/files/binary` | `endpoint,agentId,maxBytes?`；上限仍为 50 MiB |
| `files.stat` | `/api/files/binary` → `/api/workspace/files/binary` | 仅 `endpoint,agentId`，不能带 `maxBytes` |
| `files.listDir` | `/api/files/list-dir` → `/api/workspace/files/list-dir` | `endpoint,agentId,includeHidden`；Renderer 默认 false，仅此操作允许空 relativePath 表示根 |

仍只有 `/api/files/* → Electron workspace transport → /api/workspace/files/* → workspace owner → native binding` 一条路径。owner 按 Agent 选择 `WorkspaceOps.bind_agent_workspace()`；OpenClaw 复用原 `select_agent` 规则，Matcha 按 agentId 直连现有 native files/list/stat，不增加 app-server 接口或 file 专用 session。[VERIFY: electron/api/routes/files.ts:33-89] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/read-text.ts:20-37] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/read-binary.ts:20-37] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/read-binary.ts:111-126] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/read-directory.ts:19-35] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/read-directory.ts:95-101] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/write-text.ts:19-35] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/write-text.ts:96-103] [VERIFY: runtime-host/modules/workspace/src/owner/actor.rs:458-474] [VERIFY: runtime-host/integrations/openclaw/src/surfaces/workspace/selection.rs:46-65] [VERIFY: runtime-host/integrations/matcha-agent/src/workspace/mod.rs:17-29] [VERIFY: runtime-host/integrations/matcha-agent/src/workspace/binding.rs:121-166] [VERIFY: runtime-host/integrations/matcha-agent/src/client/http.rs:20-37]

Chat 首次 draft 的右侧 WorkspaceBrowser 直接消费当前 AgentScope，挂载后请求 `listDir('')`，不另开后台目录探测；native workspace 字符串只用于显示，根缺省或为 relative 时仍可浏览，不依赖 artifact 或 Session，不伪造绝对路径。SidePanel 以 AgentScope key 隔离浏览器；这是当前源码契约，不是启动应用后的真实文件验收结论。[VERIFY: src/pages/Chat/index.tsx:596-597] [VERIFY: src/pages/Chat/index.tsx:1010-1024] [VERIFY: src/components/file-preview/WorkspaceBrowserBody.tsx:69-108] [VERIFY: src/components/file-preview/WorkspaceBrowserBody.tsx:406-469] [VERIFY: src/pages/Chat/components/ChatSidePanel.tsx:105-106] [VERIFY: src/pages/Chat/components/ChatSidePanel.tsx:507-515]

文件读取失败只归右侧浏览器，不上 Chat banner、不影响 native 聊天 ready/send gate；原更换 workspace 动作经 SidePanel 传入浏览器，仅在 `treeState.status === 'error'` 时显示。浏览器显示根复用 `formatWorkspacePathForDisplay()` 规范 Windows extended DOS/UNC 前缀，不改变 native 路径。[VERIFY: src/pages/Chat/index.tsx:287-298] [VERIFY: src/pages/Chat/index.tsx:595-597] [VERIFY: src/pages/Chat/index.tsx:1279-1294] [VERIFY: src/pages/Chat/index.tsx:1590-1594] [VERIFY: src/pages/Chat/index.tsx:1673-1675] [VERIFY: src/pages/Chat/components/ChatSidePanel.tsx:509-515] [VERIFY: src/components/file-preview/WorkspaceBrowserBody.tsx:309-310] [VERIFY: src/components/file-preview/WorkspaceBrowserBody.tsx:439-461] [VERIFY: src/components/file-preview/WorkspaceBrowserBody.tsx:646-650] [VERIFY: src/components/file-preview/types.ts:30-38]

`workspace.media` 仍经 `/api/capabilities/execute → Electron workspaceMediaTransport → /api/workspace/media`，保留原 `scope:{kind:'session',endpoint,sessionKey}` 与 input 的 endpoint/sessionKey 一致性及真实附件归属。只有暂存 handle 单次消费；历史引用每次重新核验原生来源。它不是 AgentScope，也不接受为 draft 伪造的 session。file 可浏览不扩大 media 的授权。[VERIFY: src/lib/host-api.ts:1170-1193] [VERIFY: electron/api/routes/capabilities.ts:198-201] [VERIFY: electron/main/runtime-host-delivery/transport/workspace/media.ts:97-149] [VERIFY: runtime-host/modules/workspace/src/adapters/loopback/media/mod.rs:64-93] [VERIFY: runtime-host/integrations/openclaw/src/surfaces/workspace/adapters/runtime.rs:137-158] [VERIFY: runtime-host/integrations/openclaw/src/surfaces/workspace/media/store.rs:66-75] [VERIFY: runtime-host/integrations/matcha-agent/src/workspace/mod.rs:55-85]

### Session 权限与 draft 能力读取

权限复用现有 `session.management / sessions.permission.get|set`：Renderer wrapper → `/api/capabilities/execute` → Electron session adapter → signed `/api/sessions/permission`，无新增 route 或 IPC。GET/SET 的 scope、target、input 必须绑定同一完整 SessionIdentity，input.sessionKey 必须相等；SET 的 `permissionMode` 由 identity.endpoint 判别，拒绝跨 runtime 值。Main 对固定 endpoint 签发 `sessions:read|write`、capability `session.management`、subject `session-permission`；Rust 验证 decision 与 exact envelope 后执行，不把 identity 当成原生权限授权。[VERIFY: src/lib/host-api.ts:1774-1807] [VERIFY: src/types/session-permission.ts:80-109] [VERIFY: electron/api/routes/sessions.ts:113-120] [VERIFY: electron/main/runtime-host-delivery/transport/sessions/permission.ts:57-81] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/permission/mod.rs:120-138] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/permission/mod.rs:204-230]

| peer | 请求与 200 wire | Renderer 结果语义 |
| --- | --- | --- |
| OpenClaw | SET 保留 `permissionMode:null` 或 `read-only / guarded / workspace / full`；响应仍是 flat `{supported,mode,pending,canSelectFull,options,defaultMode?,reason?}`，SET 可有 `changed?`，不加 runtime/outcome wire 字段。 | 统一 decoder 补 `runtime:'openclaw'` 与 `outcome:'available'`；unsupported flat projection 转为 unsupported，pending 保留。 |
| Matcha | SET 仅 `default / acceptEdits / bypassPermissions / plan / dontAsk / auto`，不接受 null。GET 返回 `{runtime:'matcha-agent',mode}`（mode 为 null 或六档）；SET 为 `{runtime:'matcha-agent',mode:六档,persisted:true,applied:boolean}`。 | GET 为 available durable snapshot，无 active/observed；SET 为 confirmed receipt，persisted 与 applied 不合并。 |

两套 mode 不映射。decoder 绑定原请求，拒绝错误 runtime、未知/额外字段及 SET mode 回读不匹配；权限业务失败保留 `unsupported / rejected / unavailable / unknown`（Matcha 分别为 501 / 422 / 503 / 503，OpenClaw 保留旧 unsupported 200 与 unavailable 503 wire）。Electron 未投递为 unavailable，已尝试后失联或畸形响应为 unknown，不 fallback 或自动重试。[VERIFY: src/types/session-permission.ts:4-46] [VERIFY: src/types/session-permission.ts:111-156] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/permission/mod.rs:247-303] [VERIFY: electron/main/runtime-host-delivery/transport/sessions/permission.ts:72-93]

Draft 的权限／模型启动能力仅调用 `describe('session.prompt', AgentScope)` 读取现有可执行 `sessions.create` descriptor 的 `sessionConfiguration:{permission:boolean,modelSelection:boolean}`；该字段只允许出现在含 create 的 AgentScope prompt descriptor，不伪造 SessionIdentity，也不代表原生已配置。真实 SessionScope 的 management descriptor 提供权限 get/set，模型仍走原 `sessions.patchModel`，不新增 draft operation。[VERIFY: runtime-host/modules/sessions/src/capability.rs:16-38] [VERIFY: runtime-host/modules/sessions/src/capability.rs:43-51] [VERIFY: runtime-host/modules/sessions/src/capability.rs:87-108] [VERIFY: runtime-host/modules/sessions/src/capability.rs:124-134] [VERIFY: src/types/desktop/capability-descriptor.ts:29] [VERIFY: electron/main/runtime-host-delivery/transport/capabilities.ts:185-190]

### Session 思考强度（本轮显式合同）

沿用 `/api/capabilities/execute`，新增 id=`session.thinking`；scope 与 target 为相同 AgentScope 或完整 SessionScope。AgentScope／draft 仅提供 `sessions.thinking.get`，SessionScope 提供 get／set；GET input 为 `{modelSelectionId?:string}`，SET 为 `{level:string|null}`。不重复权限合同的 input.sessionIdentity／sessionKey 字段，也不为 draft 虚构 Session。无模型提示的 Session GET 读取当前原生配置；指定模型的 GET 返回候选模型完整 profile（level 为 null、effectiveLevel 为候选默认、options 为候选档位），不混入当前会话 override，也不执行模型选择。[VERIFY: src/types/session-thinking.ts:3-23] [VERIFY: src/types/session-thinking.ts:53-73] [VERIFY: runtime-host/modules/sessions/src/capability.rs:35-44]

`hostSessionThinkingGet/Set` → Electron session adapter／transport → signed POST `/api/sessions/thinking` → 原 Sessions owner lane → 对应 SessionOps；decision 分别绑定 `sessions:read|write`、capability `session.thinking`、subject `session-thinking`。公共结果为 `{runtime,outcome:'available',level,effectiveLevel,options}`，或 SET 的 `outcome:'confirmed'` 加 `persisted:true,applied:boolean`；失败仅 `{runtime,outcome:'unsupported'|'unavailable'|'rejected'|'unknown'}`。严格 decoder 核 runtime、operation 与 SET level，不接额外字段或不匹配回执，不自动重试未知提交。[VERIFY: src/lib/host-api.ts:1864-1888] [VERIFY: electron/api/routes/sessions.ts:121-127] [VERIFY: electron/main/runtime-host-delivery/transport/sessions/thinking.ts] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/thinking.rs]

`level:null` 恢复原生默认而非 off；`options` 保留 OpenClaw thinkingLevel／Matcha effort 的 runtime-specific 值，effectiveLevel 不要求属于 options。已有 override 且 options 为空仍允许 available 与 SET null，不能以无可选档位封死恢复默认。confirmed 不等于模型已执行，Sessions 不持久化思考事实。公开合同、两 peer adapter 与 Renderer 首次发送接线均已落盘，不代表 Cargo 编译或真实 UI／RPC／模型已验收，状态见 [Session dev](../architecture-knowledge/modules/session-chat/dev.md#2026-10-25-聊天框与真实-thinking)。

### Cron 系统管理投影

Cron 列表与写入回执共用 `CronJob` 投影；`systemManaged:boolean` 必填，不公开原生 `declarationKey/owner`。Host 仅在列表隐藏停用系统任务，页面按同一可见集合渲染和统计；启用的系统任务仍显示且不提供启停、编辑、删除，普通暂停任务仍显示。表单只读不改变原生管理权限或手动运行契约。字段及更新语义见 [Cron 列表与写入回执](routes.md#cron-列表与写入回执)。[VERIFY: src/types/cron-operation-result.ts] [VERIFY: runtime-host/modules/cron/src/adapters/loopback/wire.rs] [VERIFY: src/plugins/tasks/pages/Cron/index.tsx]

### Skills 配置应用结果

Skills 配置沿用 `POST /api/skills/config` 与原 `skills.updateConfig/updateState` capability、strict 202 `{callId,accepted:true}`、同 callId 的 CallLog 终态和 `/api/skills/operations/result` 短读；不新增 Renderer configure 路由。`config` 结果为 `{kind:'config',outcome,skillKey,invalidKeys,application?}`，可选 `application` 精确为 `{persisted:true,sessions:[{sessionId,instanceId,status:'acknowledged'|'unconfirmed'}]}`。Matcha 返回该应用结果时，任一 Session unconfirmed 对应 partial，空列表或全 ACK 对应 accepted；OpenClaw 无此结果时省略 application，不输出 null，不改变其原 outcome/invalidKeys 语义。Electron 与 Renderer 共用 strict decoder，核对同次身份及 application/outcome 一致性；CallLog 不保存 Session 明细。[VERIFY: runtime-host/modules/skills/src/management.rs] [VERIFY: runtime-host/modules/skills/src/result.rs] [VERIFY: runtime-host/integrations/matcha-agent/src/skills/management.rs] [VERIFY: electron/main/runtime-host-delivery/transport/skills/management.ts] [VERIFY: src/types/skills-operation-result.ts] [VERIFY: src/plugins/skills/services/client.ts]

### Skills 包状态与安全失败分类

`GET /api/sealed-skills/status` 保留正常唯一 `skills` 与 `ready`，新增 `issues` 数组，每项仅 `{fileName,skillKey?,reason}`：fileName 是 basename（不含目录、斜杠或 NUL），skillKey 仅来自已验证 manifest identity；reason 闭合为 `duplicate-package / invalid-package / missing-authorization-key / unavailable-package`。同 key 多包每包一条 duplicate，整组不进 skills、不选 latest；单包错误隔离、不自动修改/删除包，根目录失败仍按原错误分类返回，缺根仍为空列表。issues 不携正文、密钥、包 bytes、云 envelope 或 raw error，也不扩大 read/uninstall 授权。Electron 严格拒绝额外字段、非法 basename/key/reason。[VERIFY: runtime-host/modules/sealed-resource/src/store/skill.rs:584-632] [VERIFY: runtime-host/modules/sealed-resource/src/store/skill.rs:712-751] [VERIFY: runtime-host/modules/skills/src/adapters/loopback/sealed_resource.rs:199-210] [VERIFY: runtime-host/modules/skills/src/adapters/loopback/sealed_resource.rs:584-589] [VERIFY: electron/main/runtime-host-delivery/transport/skills/sealed.ts:230-249]

Skills CallLog 的可选 `detail.reason` 仅使用 [Skills 安全失败分类](async-projection.md#已核源码接线) 的 17 个闭合值（新增 `cleanup-failed`）；未知值不进入审计，TS strict decoder 拒绝未知值、额外字段与 null。该字段不携 raw error、目录/包路径、正文、配置值、密钥或包 bytes，不替代同 callId 的 status/outcome；404/409、strict 202 receipt、原 principal/scope 与结果短读权限不变。sealed cloud 产物仍只交 Main 私有结果入口，不公开给 Renderer。[VERIFY: runtime-host/modules/skills/src/call.rs:37-41] [VERIFY: runtime-host/modules/skills/src/call.rs:173-223] [VERIFY: src/types/call-log/skills.ts:36-68] [VERIFY: runtime-host/modules/skills/src/adapters/loopback/sealed_resource.rs:262-346] [VERIFY: runtime-host/modules/skills/src/adapters/loopback/result.rs:34-65]

sealed export 发布成功但旧包/sidecar 清理失败时，store 保留本次 artifact，不回滚新包；本地终态为 `failed / partial / reason:cleanup-failed`，cloud 另保留 `resultReady:true / result:partial`。Main 私有 `sealedCloudExport` 结果仅增加可选 `reason:'cleanup-failed'`，正常 accepted 形状不变；上传核对同 callId/module/command/access、精确终态及 resultReady，再核私有结果身份/reason 与摘要和 bytes。任意 failed/partial 或不匹配结果不能继续，不重导出、不回读最新文件。[VERIFY: runtime-host/modules/sealed-resource/src/store/skill.rs:430-470] [VERIFY: runtime-host/modules/skills/src/adapters/loopback/sealed_resource.rs:231-250] [VERIFY: runtime-host/modules/skills/src/result.rs:87-125] [VERIFY: runtime-host/modules/skills/src/result.rs:250-270] [VERIFY: electron/main/cloud-account/package-operations.ts:53-75] [VERIFY: electron/main/cloud-account/package-operations.ts:115-122]

Renderer 的 `waitForSkillsMutation` 仅对 `sealedSkills.export/exportCloud` 接受上述精确 cleanup partial，cloud 另核 resultReady/result partial；其他 failed 不放行。store 将本次 warning 与 refreshed 分开返回，不写入列表 error；页面区分清理失败、刷新失败及组合提示，cloud confirm 成功才报已上传并保留查看云包行动，confirm 失败保留原云错误与独立本地已生成/清理失败说明。[VERIFY: src/lib/skills.ts:72-104] [VERIFY: src/stores/sealed-skills.ts:135-152] [VERIFY: src/stores/sealed-skills.ts:274-300] [VERIFY: src/stores/sealed-skills.ts:331-348] [VERIFY: src/pages/Skills/index.tsx:1555-1566] [VERIFY: src/pages/Skills/index.tsx:1799-1824]

sealed export 的 metadata 在 Rust 本地按 OpenClaw frontmatter 规则解析：输入为本次捕获的 `SKILL.md` 与 canonical 目录 basename，typed descriptor 再交 seal，不新增 native 接口/Gateway 依赖或逐次 CLI spawn。规则覆盖及未差分验证的 Rust/JS YAML 诊断、极端 tag/复杂 key/循环 alias/数字边界见 [Skills Dev Notes](../architecture-knowledge/modules/plugins-skills/dev.md#3-本地-bundle-import-有严格约束)，不据此声称全输入等价；256B/8KiB/NUL 约束、v1 manifest/AEAD/授权/容量与 Agent 包不变。[VERIFY: runtime-host/modules/sealed-resource/src/store/skill.rs:941-972] [VERIFY: runtime-host/modules/sealed-resource/src/descriptor.rs:3-44] [VERIFY: runtime-host/modules/sealed-resource/src/descriptor.rs:64-66] [VERIFY: runtime-host/modules/sealed-resource/src/descriptor/frontmatter.rs:13] [VERIFY: runtime-host/modules/sealed-resource/src/package/skill.rs:130-148] [VERIFY: runtime-host/modules/sealed-resource/src/package/skill.rs:193-223]

### ExistingTeam 工作流设计增量

既有 `team.runtime` 提供以下设计与统一启动 operation；`team.designRun`、`team.designContinue` 和 proposal confirm/continue/cancel 已删除。target 必须 exact `{kind:'team',teamId}`，与 input.teamId 相等；input 必须具有下表全部字段，不能缺省或附加字段，不能仅在 target 携带 teamId。不新建 capability、Team/roles 或执行 queue。[VERIFY: src/services/openclaw/team-runtime-client.ts:946-1008] [VERIFY: electron/api/routes/team-runtime-capability.ts:109-133] [VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:485-512] [VERIFY: runtime-host/modules/organization/src/application/design.rs:50-125]

| operation | exact input | 200 成功结果 |
| --- | --- | --- |
| `team.designStart` | `{teamId,runId,idempotencyKey}` | `{success:true,outcome:'designing'}` |
| `team.runStart` | `{teamId,runId,designEpoch:null|string,expectedGraphVersion,idempotencyKey}` | `{success:true,outcome:'started'}` |
| `team.designExit` | `{teamId,runId,designEpoch}` | `{success:true,outcome:'intake'}` |
| `team.designSnapshot` | `{teamId,runId}` | exact-run `TeamDesignSnapshot` |
| `team.designGraphPatch` | `{teamId,runId,designEpoch,expectedGraphVersion,commandId,idempotencyKey,operations}` | 更新后的同 run `TeamDesignSnapshot` |

启动门禁只有 `Intake / Designing / Started`，讨论与设计统一调用 `team.runStart`，不等待模型控制块或 proposal。store 冻结同 exact-run snapshot 的 epoch/version；Intake 必须显式传 `designEpoch:null`，Designing 必须传当前 epoch。后端独立 `RunStart` command 进入 `store.start_run`，在原 WriterLock 内刷新事实，核 team/run、Active lifecycle、阶段/epoch、definition hash 和完整图，一次提交 Started。完整图要求 Start/End、Work/Review 正文及现有 role/sessionRef binding、每个节点的非 Rework 起止路径；校验失败保持原阶段。新提交沿原 `RunStarted` wake 唤醒 scheduler；已 Started 的同 team/run 请求返回 started，不再次提交或唤醒，也不重验 epoch/version。idempotencyKey 仍严格校验 opaque 格式，幂等来自 gate，不新增 key 账本。[VERIFY: src/stores/teams.ts:1040-1053] [VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:485-512] [VERIFY: runtime-host/modules/organization/src/store/durable.rs:336-379] [VERIFY: runtime-host/modules/organization/src/owner/handle.rs:588-604] [VERIFY: runtime-host/modules/organization/src/application/design.rs]

snapshot 固定 `{success,teamId,runId,workspace,startGate,graphVersion,designEpoch,graph,roles,runtimeError}`；`runtimeError` 为 null 或原 `{success:false,error,errorCode,nodeId?,edgeId?}`，表达 owner 最近一次实际调度失败观察，不改 graph 的执行事实。gate 为 `{status:'intake'|'started'}` 或 `{status:'designing',designEpoch,graphVersion}`，没有 proposal 字段。版本为 64 lowercase hex 的 definition codec SHA256，不含 layout。designExit 匹配 epoch 后回 Intake、清设计授权，保留 graph/角色/run；Intake 重放不提交，Started 或设计态错 epoch 拒绝。动作成功或失败均回读同一 exact run，错误保持可见；未知提交不能承诺未落盘。`team:changed` 只提示回读，不是写入回执；形状与范围见 [事件契约](events.md#3-renderer-visible-event-families)。旧 codec tag 1 消费三项 proposal 字段后读为 Intake；tag 4 消费旧设计待确认字段后读为 Designing，保留 epoch、清 generation。新写仅用 tag 0/2/3，不恢复活动待确认态。[VERIFY: src/types/team-design.ts:81-104] [VERIFY: src/types/team-design.ts:156-164] [VERIFY: src/stores/teams.ts:264-311] [VERIFY: runtime-host/modules/organization/src/application/design.rs:329-338] [VERIFY: runtime-host/modules/organization/src/store/facts.rs:201-252] [VERIFY: runtime-host/modules/organization/src/store/codec.rs:1648-1663] [VERIFY: runtime-host/modules/organization/src/store/codec.rs:2559-2586]

Chat 的 Intake 显示“开始设计 / 启动”，Designing 显示查看图标签与“返回讨论 / 启动”，两态调用同一 store `startRun`；请求期间的“启动中”只是瞬时 UI 状态，不是 durable gate。发送、审批、send gate、snapshot loading/mutation 阻塞写动作；Started 不再显示启动前控制，普通聊天继续，后端不再注入讨论或设计 prompt。TeamChat 的 proposal 卡片与三选交互已删除。此处只记录源码契约，不代表部署、并发实测或真实模型/native 端到端验收。[VERIFY: src/pages/Chat/ChatInput.tsx:1386-1436] [VERIFY: src/pages/Chat/index.tsx:869-884] [VERIFY: src/pages/Chat/index.tsx:1612-1626] [VERIFY: src/pages/Teams/TeamChat.tsx] [VERIFY: runtime-host/modules/organization/src/application/start_gate_control.rs]

### TeamRun 共享工作区与交付记录

`team.runCreate` 成功摘要（含重放）、`team.runList`／`team.resume` 的各 Run 与 `team.runSnapshot.run` 必填 `taskNumber`，取值为 1 至 4294967295 的整数；Electron 与 Renderer 复用同一严格 decoder，不接受缺号或由客户端提交编号。Organization 在创建 Run 的原 SQLite 事务分配团队内固定序号，删除不回收，重放不增号；侧栏与运行图只消费该事实，中文显示“任务01”，100 以后不截断，列表按编号倒序，不取 Leader 会话标题。设计快照和 `team.public` 不增加该字段。[VERIFY: src/types/team-workspace.ts] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs] [VERIFY: runtime-host/modules/organization/src/run/query.rs] [VERIFY: src/plugins/teams/hooks/use-team-run-labels.ts] [VERIFY: src/plugins/chat/TeamSessionsSidebar.tsx]

所有新 Run 的共享工作区归 Organization；新私有路径为 `organization/workspaces/team-<Team ID 完整 SHA256 hex>/task-<至少两位 taskNumber>`，旧已冻结 root、native cwd 与历史绝对引用不迁移。公开 `RunWorkspaceProjection` 精确为 `{status:'ready'|'preparing'|'legacy'}`，不得携带 root、workspaceId 或 native 路径。`TeamRunSummary.workspace`、`TeamRunRecord.workspace`、`team.runList.runs[].workspace`、`team.runSnapshot.run.workspace` 与 `TeamDesignSnapshot.workspace` 均必填；历史未共享 Run 明确返回 `legacy`，不推断或补造共享目录。Main 与 Renderer 复用 `src/types/team-workspace.ts` 的 strict projection guards，设计快照继续由 `src/types/team-design.ts` 的 exact decoder 校验。[VERIFY: src/types/team-workspace.ts] [VERIFY: src/types/team-design.ts] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts] [VERIFY: src/plugins/teams/services/team-runtime-client.ts]

既有 `<team_message>` 完成协议在 `summary/decision` 之外允许省略 `files`；省略表示本次没有登记文件，不从摘要、工具历史或聊天正文猜路径。公开 capability `TeamArtifactRecord` 保留原 artifact/run/stage/node/nodeExecution/role/title/summary/contentRef/evidenceRefs/attemptId/currentAttempt/idempotencyKey/时间字段，新增 `files:string[]`、可选 `sessionRef:string` 与可选 `agentIdentity:{agentId:string,endpointRef:string}`；历史未知身份省略，不输出 null。agentIdentity 由原 Run immutable role/session bindings 精确投影，不查当前 Team assignments。endpointRef 为原 RuntimeEndpointReference（例如 `endpoint:openclaw`），不是 Renderer RuntimeEndpoint object。[VERIFY: src/types/team-workspace.ts] [VERIFY: runtime-host/modules/organization/src/run/public_projection.rs] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs]

文件登记保留单项≤4096 UTF-8字节，不另限64项或原项合计16 KiB；路径为工作区相对文件路径，不得空/全空白/含控制字符，不得绝对路径、盘符、glob字符或空/`.`/`..`段。producer 将反斜杠规范化为 `/` 并保序精确去重；公有 decoder 只接受规范且唯一的路径，不读取或快照文件正文。UI 以 artifactId 保留每条交付记录，按同 run/node/execution/attempt 与 `currentAttempt` 展示历史；交付人不是作者或修改审计。原 Teams Chat 运行图节点显示记录数量，节点原弹窗读取同一非持久 `artifactsByRunId`，按成员筛选只影响交付投影，不隐藏节点、端口或边。[VERIFY: src/types/team-workspace.ts] [VERIFY: src/plugins/teams/store.ts] [VERIFY: src/plugins/teams/pages/TeamRunGraphCanvas.tsx] [VERIFY: src/plugins/teams/pages/TeamNodeDeliveries.tsx]

共享文件入口及交付文件预览复用 Files 的 `openFileWorkspaceSection` / `openFileWorkspacePage`，只传 relativePath 与含 teamId 的 TeamRunScope，不公开 root，不复制文件树、不保存历史文件正文；预览表示当前文件，缺失由原 Files reader 明确显示。同 Run 真实成员切换保留 Files 页面由 Files 生命周期负责；交付会话只从 artifact 的真实 role/session/agentIdentity 精确匹配当前 Run bindings 后打开，未知时明确不可用，不猜默认会话。现有七种节点、图编辑、运行控制、设计门禁与审批不变，不新增独立 Teams 页面。[VERIFY: src/plugins/teams/chat/TeamGraphRuntimePanel.tsx] [VERIFY: src/plugins/teams/pages/TeamNodeDeliveries.tsx] [VERIFY: src/plugins/files/workspace.tsx]

本节记录本轮公开契约与源码接线，不代表 Rust/native/文件缺失/实际登录 profile 的完整端到端验收。

### TeamRun 当前节点用户续办

`team.runSnapshot` 顶层必填 `nodeContinuations`，与 graph/lifecycle/startGate 来自同次 Organization 快照。每节点至多一条当前叶记录，精确形状为：

```ts
nodeContinuations: Array<{
  nodeId: string; nodeExecutionId: string; deliveryId: string;
  roleId: string; sessionRef: string;
  status: 'waiting' | 'running'; reason: string | null;
}>;
```

waiting 仅用于 Active＋Started 的当前 Work/Review、已保存 NeedsHuman 或明确发送 Failed，且无 pending Work 审批／返工挂起；running 表示该叶续办的原 Activity／Delivery 仍在途或结果未知。被子 Activity 消费的父 delivery 不再提供入口，多个当前叶子不按时间猜选；普通历史、旧 fence 与已取消 Run 不生成续办资格。Electron／Renderer 共用严格校验，缺字段、非法 status、重复 nodeId 不作默认。[VERIFY: runtime-host/modules/organization/src/run/continuation.rs:node_continuation_activities] [VERIFY: runtime-host/modules/organization/src/run/public_projection.rs:TeamRunPublicNodeContinuation/build_public_snapshot] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs] [VERIFY: src/types/team-workspace.ts:isTeamNodeContinuations] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts]

原 session.prompt 的 sessions.prompt／sessions.sendWithMedia input 不再包含 `teamContinuation`；Main、transport 与 Rust 原 strict decode 对旧字段按未知字段拒绝，不留 alias／fallback，不新增 route／capability。scope／target／input 仍绑定同一完整 SessionIdentity，request／幂等键、附件和 Goal 合同不变。节点及父 delivery 由 Organization 当前事实决定，不由 Renderer 传入。两端 StartGate 使用完整 endpoint／agent／sessionKey 身份，Matcha 省略可选 endpointSessionId 也不跳过自动判定；承接后的命令仅以已冻结 delivery 幂等键携带原本 request_run_identity，不同时保留 run_id，原请求编号不变。[VERIFY: electron/main/sessions/send.ts] [VERIFY: electron/main/runtime-host-delivery/transport/sessions/send.ts] [VERIFY: runtime-host/modules/sessions/src/adapters/loopback/send/mod.rs] [VERIFY: runtime-host/modules/sessions/src/application/send.rs:SessionSendCommand]

Host hook 从原真实会话绑定解析所属 Run，普通用户发送时由 Organization 在原 Run lane／事务按精确 role/session 选择当前等待叶；无待人工节点返回普通发送，续办在途或候选歧义不隐式降级。自动承接时同事务登记新 Activity／Delivery，保存 continuation_of 父引用，并将同 attempt／fence 的 Waiting 转 Running；续办只发送一次，不追加返工 attempt、不改 canonical 任务或旧 inputs。Goal、已有内部 delivery 的首派及 repair 不重绑。ACK 仍只表示本次发送结果，最终按本轮 delivery/native request／target 结算，不拿父结果或倒查历史普通聊天完成节点。`needs_human` 只保 Waiting，不是 sourcePorts 的新端口；Work 允许 completed／needs_human，Review 允许 completed／rework／needs_human，正常完成才路由。[VERIFY: runtime-host/host/src/composition/host/ports/organization.rs:prepare_node_continuation/NodeContinuationSendState] [VERIFY: runtime-host/modules/organization/src/store/continuation.rs:prepare_node_continuation] [VERIFY: runtime-host/modules/organization/src/run/graph/reducer.rs:GraphEvent::NodeContinued] [VERIFY: runtime-host/modules/organization/src/owner/terminal_settlement.rs:terminal_delivery] [VERIFY: runtime-host/modules/organization/src/run/delivery/model.rs:TeamNodeOutput::validate_decision_for]

UI 不保存续办选择、不显示模式横幅；用户只用原输入框发送，节点详情保留打开原会话导航与真实状态。needs_human 后原 Delivery／Activity 与成员绑定继续表示待人工关系，下一次实际输入才生成新执行；节点结束且无待人工目标后是普通 Observation。提示首派为身份→upstream JSON→node_task→共享约束→完成协议；续办只含可选程序原因、短规则、同一协议和本轮 input，execution 的 workContinuation／reviewContinuation 预览共用实际 composer，不新增 catalog key。[VERIFY: src/plugins/teams/pages/TeamGraphNodeDetails.tsx] [VERIFY: src/plugins/teams/chat/TeamComposerActions.tsx] [VERIFY: runtime-host/host/src/composition/host/ports/organization.rs:before_send] [VERIFY: runtime-host/modules/organization/src/run/scheduler/mod.rs] [VERIFY: runtime-host/modules/organization/src/prompts/preview.rs] [VERIFY: src/types/team-prompts.ts]

本节为源码合同，不代表部署、运行、恢复或性能验收。NeedsHuman 和父引用可由原 records 保存；repair 中途 request／target 关联仍在原内存 repairs，本轮未新增持久修复，已落盘等待状态不证明 repair 冷恢复闭环。[VERIFY: runtime-host/modules/organization/src/store/records/execution/activity.rs:Row] [VERIFY: runtime-host/modules/organization/src/store/records/execution/delivery.rs:Resolution] [VERIFY: runtime-host/modules/organization/src/owner/terminal_settlement.rs:TeamRunTerminalSettlement/PendingTeamMessageRepair]

### TeamRun 列表点读与正文读取

- **`team.runList`**：target 为 `{kind:'team',teamId}`，input 为 `{teamId,runId?}`；两处 Team 一致。不传 runId 读整队，传入只读该 Run，仍返回 `{teamId,runs}`（最多一行，runId 必须匹配）。Run 不存在、已删除或所属 Team 不可见时返回空；已存在的跨队 Run、Store 或会话投影失败返回 503，不当作空列表。[VERIFY: runtime-host/modules/organization/src/run/query.rs:111-149] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:448-459] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts:102-111]
- **`team.runSnapshot`**：原 target `{kind:'team-run',runId,teamId?}` 和 input 保留；两处 teamId 须同时提供且相等，或同时省略。新增可选 `includeMessages:boolean`，省略或 `true` 保持原分页；`false` 禁带 `messageCursor`，服务端不计算正文页，仅该次返回 `messages:[]`、`messagePage:null`，其他投影不变，不代表正文不存在。非法输入为 400；缺失、已删除或错归属为 503，保留原 `creationFailure` 分类。[VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:1387-1429] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:492-518] [VERIFY: runtime-host/modules/organization/src/run/public_projection.rs:1483-1518] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts:121-135]
- **`team.nodeOutput`**：target 为 `{kind:'team-run',teamId,runId}`，input 为 `{teamId,runId,nodeId,cursor?}`，Team／Run 必须匹配。返回 `{runId,nodeId,messages,messagePage}`，只读当前 Work／Review attempt 中同 fence、未退休、native Completed 且已 GraphResolved 的终结正文。沿原 `messagePage:{revision,status,nextCursor}`，每页至多 48 KiB 正文／64 条片段，`cursor:{revision,messageId,bodyOffset}` 使用 UTF-8 字节偏移；不匹配的有效 cursor 返回空 `stale` 页。非法请求为 400，未知节点、Run 不可用或错归属为 503；已有节点缺失正文按页内状态表达。历史审核仍用 `team.nodeReviewHistory`，不从当前正文补读。[VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:1432-1457] [VERIFY: runtime-host/modules/organization/src/run/public_projection.rs:1347-1425] [VERIFY: runtime-host/modules/organization/src/run/public_message_projection.rs:14-55] [VERIFY: runtime-host/modules/organization/src/run/public_message_projection.rs:329-424] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:520-527] [VERIFY: src/types/team-workspace.ts:333-356]

### TeamRun 节点历次审核只读查询

`team.nodeReviewHistory` 复用现有 `team.runtime` capability；target 精确为 `{kind:'team-run',teamId,runId}`，input 精确为 `{teamId,runId,nodeId,query}`，两处 Team/Run 必须相等。只读原 Graph attempt 与 Delivery terminal，不新增审核账本，不改变执行、调度或持久化，也不扩大 `team.runSnapshot.messages` 的当前 attempt 范围。[VERIFY: src/types/team-workspace.ts] [VERIFY: src/plugins/teams/services/team-runtime-client.ts] [VERIFY: electron/main/runtime-host-delivery/transport/teams/contract.ts] [VERIFY: runtime-host/modules/organization/src/run/public_review_projection.rs]

| query | 响应与分页 |
| --- | --- |
| `{kind:'list',cursor?:{revision,nodeExecutionId,attemptId}}` | `{runId,nodeId,entries,page:{revision,status,nextCursor}}`；每页至多64条，按 attemptNumber、nodeExecutionId、attemptId 升序，cursor 指向下一条未读记录；status 为 complete/incomplete/stale。 |
| `{kind:'messages',nodeExecutionId,attemptId,cursor?:{revision,messageId,bodyOffset}}` | `{runId,nodeId,nodeExecutionId,attemptId,messages,messagePage}`；复用原消息 DTO 与 UTF-8 byte offset 分页，每页至多64条、正文合计48 KiB。 |

列表 entry 固定包含 `nodeExecutionId/attemptId/attemptNumber/batchId/currentAttempt/roleId/outputPort/status/summary/createdAt/updatedAt/resolvedAt/bodyStatus`。审核结论只取历史 Review attempt 的 `outputPort=completed|rework`，不从 execution status 或正文推测；status 独立保留 completed/failed。roleId、summary 与正文只取同 Run/node/execution/attempt 的保存 terminal；无记录用 null 或 bodyStatus=unavailable，不以当前聊天、当前节点配置或最新输出补历史。resolvedAt 是已保存 GraphResolved 时间，message.createdAt 仍为 terminal observedAt；attempt 的创建／更新时间不冒充处理时间。ScriptReview 不在此列表。[VERIFY: src/types/team-workspace.ts] [VERIFY: runtime-host/modules/organization/src/run/public_review_projection.rs] [VERIFY: runtime-host/modules/organization/src/run/delivery/model.rs]

列表 revision 绑定同 Run/node 的审核记录与正文可用性；正文 revision 另绑定 exact execution/attempt。过期 cursor 返回 stale、空结果与 null cursor，需显式重载，不静默续接新 revision。正文沿原 complete/incomplete/unavailable/stale；incomplete 且 nextCursor=null 表示可用部分已读完，不能自动重试拉全。非法请求为 InvalidInput；Run 缺失、已删除、Team 不匹配、未知或不匹配的正文 fence、owner/Store 读取失败为 Unavailable；无 Review 可成功返回空列表，精确历史记录确无正文则成功返回 unavailable。分页限制公开响应，不代表现有 Store 冷恢复 IO 已变为页级。[VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs] [VERIFY: runtime-host/modules/organization/src/owner/query.rs] [VERIFY: runtime-host/modules/organization/src/run/public_message_projection.rs] [VERIFY: runtime-host/modules/organization/src/run/public_review_projection.rs]

### TeamRun 节点端口契约

完整运行/设计 graph node 必须投影 `sourcePorts:string[]`、`targetPorts:string[]` 与 `sourcePortActions:Record<string,action[]>`，由 Organization `NodeKind` 同一规则产生；候选 map 仅有合法源端口键，Renderer 不维护第二份端口/action 表。端口候选不额外加入独立 public 窄 DTO；本轮返工预算新增投影见下节。Start/Work 出口为 `completed`，Review 为 `completed/rework`，HumanDecision 为 `approved/rejected/aborted`，ScriptReview 为 `passed/failed`，Join 为 `joined`，End 无连线出口；Start 无连线入口，其余节点入口为 `input`。End 内部完成输出仍为 `completed`，不等于可从 End 连出新边。[VERIFY: runtime-host/modules/organization/src/run/graph/definition.rs:84] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:1161] [VERIFY: src/types/team-design.ts:16]

MCP 与 Renderer 共用边请求解析：省略端口只在节点有唯一合法端口时自动确定，多出口必须选择；显式非法值、空串、null 不作为默认值。边仍使用原 `sourcePort/targetPort/action` 字段；共享 JSON 请求先解析端口，再取源端口 action 候选与目标约束的交集（Join 仅 Gate）。省略 action 时唯一候选自动确定、多候选返回 `ambiguous_edge_action` 要求显式选择、零候选拒绝，不再默认 Activate；显式值仍走原校验。Review 的 `rework` 必须配 Rework，HumanDecision 的 rejected/aborted 与 ScriptReview 的 failed 保留既有返工能力，正常 gate/finish 语义不变。历史持久图读取不改端口或 receipt，新写与启动校验当前规则。[VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:104] [VERIFY: runtime-host/modules/organization/src/run/graph/definition.rs:124] [VERIFY: runtime-host/modules/organization/src/run/graph/durable.rs]

Canvas 与批量端口修复共用后端 action 候选，目标为 Join 时再与 Gate 求交集；零候选拒绝，唯一候选自动确定，新连线有多个候选时先在原配置草稿显式选择再提交。历史非法 action 保持可见且禁止保存，不静默替换；用户明确切换源端口时仅唯一候选可自动选定。[VERIFY: src/pages/Teams/TeamGraphPortRepair.tsx:37-59] [VERIFY: src/pages/Teams/TeamRunGraphCanvas.tsx:1258-1297]

工作区按精确 Team／Run 调用 `submitRunGraphPatch`。图和端口只取 Design snapshot，不再保存 active Team 图副本。纯布局只回读 Design；语义改图仍回读 Design 与 Run snapshot。同一笔已确认写入不因回读失败重发；不从请求拼图或部分应用 batch。YAML 导入沿同一图回读路径更新。[VERIFY: src/plugins/teams/store.ts:submitRunGraphPatch/importGraphYaml/reconcileGraphWrite] [VERIFY: src/plugins/teams/chat/TeamGraphRuntimePanel.tsx]

### TeamRun 返工预算与负责人继续

节点 `maxAttempts` 已删除，不能作为新请求字段或旧协议 fallback。完整 JSON 整图输入及运行/设计/public snapshot 节点必填 `reworkLimits:Record<string,u32>`，canonical 输出覆盖该 kind 全部可 Rework 源端口：Review 的 `rework`、HumanDecision 的 `rejected/aborted`、ScriptReview 的 `failed`；其他节点为 `{}`。值范围 `0..4294967295`，默认每端口 3，0 禁止自动返工。draft/MCP 节点输入可省略或传 `{}`，均保留 core 默认，仅覆盖显式项；非法端口、null、负数、非整数或溢出拒绝。设计预算操作精确为 `{op:'set_rework_limit',nodeId,sourcePort,maxReworks}`，nodeId 是返工源而非目标；`maxReworks` 是上限，不是追加次数。[VERIFY: runtime-host/modules/organization/src/run/graph/definition.rs:466-479] [VERIFY: runtime-host/modules/organization/src/run/graph/definition.rs:515-519] [VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:2174-2195] [VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:2392-2409] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/graph/mod.rs:429-443] [VERIFY: electron/main/runtime-host-delivery/transport/teams/graph.ts:18-23]

预算以 `(batchId,sourceNodeId,sourcePort)` 计数，同一源端口选中多个返工目标共消费一次，不按边计数，不限制目标总尝试数。`graph.rework` 必填且只有以下两组事实；运行 snapshot 的 `nodeExecutions[]` 与独立 public 的 `nodes[].attempt` 均新增 `batchId`，正整数且不超过 JS 安全整数上限 `9007199254740991`。

```ts
rework: {
  counters: Array<{ batchId: number; sourceNodeId: string; sourcePort: string; used: number }>;
  blocked: Array<{
    batchId: number; sourceNodeId: string; sourcePort: string; sourceNodeExecutionId: string;
    used: number; maxReworks: number; blockedAt: number; scopeNodeIds: string[]; edgeIds: string[];
  }>;
}
```

耗尽产生 canonical blocked 事实并阻止该轮返工，不把已 Completed 的源改成 Failed，也不消耗额外计数或按聊天文本推测失败。当前在线完整图校验另拒绝无法在同一批次满足的 Gate 输入：`incompatible_trigger_batches` 要求从同一触发入口分支或拆分汇合路径；不放宽 batch、不自动触发其他入口、不修改历史 restore。[VERIFY: runtime-host/modules/organization/src/run/graph/rework.rs:34-72] [VERIFY: runtime-host/modules/organization/src/run/graph/definition.rs:733-774] [VERIFY: runtime-host/modules/organization/src/run/public_projection.rs:129-157] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:1101-1105] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/public/mod.rs:106-121] [VERIFY: src/types/team-design.ts:274-286]

管理端增额并继续使用既有 `team.runtime`，不是 `team.resume` 的新语义：

| 字段 | exact wire |
| --- | --- |
| `operationId` | `team.runReworkContinue` |
| `target` | `{kind:'team-run',runId}`，不携 teamId 或其他字段 |
| `input` | `{teamId,runId,nodeId,sourcePort,batchId,sourceNodeExecutionId,maxReworks,expectedGraphVersion,commandId,idempotencyKey}`，10 项必填且拒绝额外字段 |
| 200 成功 | 仅 `{success:true,outcome:'continued'}`；原请求重放也使用此形状 |

`nodeId/sourcePort/batchId/sourceNodeExecutionId` 必须对应同一 blocked 源，`expectedGraphVersion` 为当前 64 位小写 hex definition hash，新上限必须同时大于该 blocked 的 `maxReworks` 与 `used`。同次请求重试保持全部 10 字段及两键不变，EventLedger 精确重放先于版本/当前执行校验；增额、继续及 `ReworkContinued` 审计同事务提交，不以普通 graph patch 掩盖 continue 参数。入口沿现 management runtime-scope policy；Renderer 限当前 Run 的负责人会话发起/重试，但不声称 native Leader 身份认证，node/execution 标识与签名 transport principal 均不是此证明，不新增身份框架。[VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:871-918] [VERIFY: electron/main/runtime-host-delivery/transport/teams/contract.ts:125-132] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts:55-60] [VERIFY: runtime-host/modules/organization/src/store/rework_control.rs] [VERIFY: runtime-host/modules/organization/src/run/graph/rework.rs:121-158] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/team_runtime.rs:7-41] [VERIFY: src/plugins/teams/store.ts:1197-1239]

continue 的 `rework_outcome_unknown`（CommitOutcomeUnknown/RecoveryRequired）、`rework_unavailable`、未知/缺失 errorCode、传输或响应解码失败均不能证明未提交，须冻结原 request；不是只排除某个 unknown 码就释放。原 `input`、发起时的 `leaderIdentity`、`scope` 与 `unconfirmed / outcome-unknown / acknowledged` 三态归 Store 瞬时 `reworkContinuations`，按 team/run/batch/source node/port/execution 定位，不归叶子组件状态，也不进入 persist。切换其他会话导致面板真实卸载后仍保留；重试须匹配原 input、负责人和 scope，不能换身份或两键绕过。首轮仅明确拒绝白名单可释放；一旦经历 unknown，后续 typed rejection 也不能洗掉原请求。blocked 从 snapshot 消失不是 ACK：界面合并 blocked 与未完成 continuation，仍保留操作行。只有 strict `{success:true,outcome:'continued'}` 进入 acknowledged；其后仅回读同 Run，回读失败保留 acknowledged，重试只回读、不重发命令，回读成功后才清除。此为当前进程内保留，不承诺应用重启恢复。[VERIFY: runtime-host/modules/organization/src/application/team_mcp.rs:639-673] [VERIFY: src/plugins/teams/store.ts:72-86] [VERIFY: src/plugins/teams/store.ts:128-129] [VERIFY: src/plugins/teams/store.ts:201-203] [VERIFY: src/plugins/teams/store.ts:312-319] [VERIFY: src/plugins/teams/store.ts:1197-1256] [VERIFY: src/plugins/teams/store.ts:1608-1621] [VERIFY: src/plugins/teams/store.ts:2214-2220] [VERIFY: src/plugins/teams/chat/TeamGraphRuntimePanel.tsx:124-141] [VERIFY: src/plugins/teams/services/team-runtime-client.ts:1140-1153]

MCP 仍为原六工具，运行期 `team_graph_patch` 只接受 `set_node_prompt`，不能改 reworkLimits、拓扑、角色或绑定，也没有增额/continue 工具；设计期才可配置预算。[VERIFY: runtime-host/modules/organization/src/adapters/mcp/tools.rs:7-15] [VERIFY: runtime-host/modules/organization/src/adapters/mcp/tools.rs:56-65]

图 YAML 导出为 `version: 2`，使用 `reworkLimits`；导入只接受版本 2，版本 1 明确 `UnsupportedVersion`，不把旧 maxAttempts 翻译为新预算。HumanDecision prompt 的已保存字符以双引号转义无损保留，解码正文仍限65536 UTF-8 bytes；解析器文档及独立 graph API 的各入口上限为1 MiB，HTTP 上限计请求 envelope，不承诺超过预算的整图可导回。以上仅记录当前源码与 wire，不代表本轮构建或真实应用/网络验收通过。[VERIFY: runtime-host/modules/organization/src/run/graph/yaml.rs:8] [VERIFY: runtime-host/modules/organization/src/run/graph/yaml.rs:50-70] [VERIFY: runtime-host/modules/organization/src/run/graph/yaml.rs:169-173]

### TeamRun 绑定选择与展示字段

Renderer Work/Review 编辑从 exact-run `roles` 选择 roleId/sessionRef；同角色多会话保持可选，不把 native session ID 当 sessionRef，也不猜 rs0。新 Start/Work/Review/ScriptReview/Join 先完成本地配置再提交；已有 edge.dependency 保留；Work/Join 的分组和 Join policy 已从编辑类型、控件和提交字段退役。Join 新连入边自动设 Gate，返工指向实际任务而不是直接指向 Join，历史非法边仍须显式修复。Canvas 不再编辑任意 executor/config JSON、Review human executor、HumanDecision 无消费者配置或 edge type/label。ScriptReview 必须显式选择 `config.rule`：`pass_through / assert_all_upstream_completed / assert_no_blocking_gate / assert_artifact_exists`；历史缺规则可见但不能默认通过。Start 支持 manual/webhook/cron，manual 不携 trigger；Webhook publicBaseUrl 仅供临时 URL 预览，不属于保存的 trigger；prompt、title、outputArtifactKind 仍是文本，不改成枚举。[VERIFY: src/types/team-design.ts:16-44] [VERIFY: src/pages/Teams/TeamRunGraphCanvas.tsx:560-584] [VERIFY: src/pages/Teams/TeamRunGraphCanvas.tsx:846-878] [VERIFY: src/pages/Teams/TeamRunGraphCanvas.tsx:1320-1407] [VERIFY: src/pages/Teams/TeamRunGraphCanvas.tsx:1458-1493]

Cron 编辑草稿区分简化周期与原始表达式：只有简化控件可以逐字往返的表达式才进入简化编辑，其余原文显示并保留；改标题、预算或其他无关字段不得重建 cron。用户明确选择新周期后才替换，不把后端合法表达式全集缩成页面预设。[VERIFY: src/pages/Teams/TeamRunGraphCanvas.tsx:726-779]

审批投影保留 `subject:'stage'|'work_node'|'human_decision'` 与 `nodeId`（stage 为 null），并返回 `content:null|{title,body:null|string,artifactIds:string[]}`、真实 `risk`、nullable `decision/note/cause/resolvedAt` 及 `createdAt`。pending 的处理字段均为 null；终态 decision 与 status 一致，cause 为 human_decision 或 run_cancelled。content 在请求事务中冻结，旧记录为 null，不从当前图补造标题／正文／材料或操作者；材料引用不是文件字节快照。Electron 与 Renderer 共用共享严格 validator。HumanDecision 的 `config.prompt` 可选，Agent `team.nodeEvent` 的 request_approval 使用 summary 作为具体正文，Electron 与 Rust 均接受非空白、多行、最多65536 UTF-8 bytes 的正文，可带最多256 UTF-8 bytes 的非空白 risk 与同 Run 的 artifactIds（最多32个唯一 ID）；其他事件的 summary 校验不放宽。Agent 自动材料来自与实际派发 prompt 同存的 Activity 快照，后改连线 payload 不重算历史；旧无快照只保留显式材料。每次新决定的 note 仅为本次提交值，省略不继承；同 key 改／增／删 note 均冲突，已存历史备注不迁移。MCP 对应字段为 summary/risk/artifactIds，原 approvalAction 不变。resolve 输入不携 subject，由持久化审批决定结算语义；只处理当前 Run 的 Work/Human pending，Stage 只展示。store 固定 approval.runId，Work 审批决定不完成、重派或恢复节点，HumanDecision 三出口路由保持。[VERIFY: src/types/team-workspace.ts] [VERIFY: src/plugins/teams/chat/TeamRunApprovals.tsx] [VERIFY: src/plugins/teams/store.ts] [VERIFY: runtime-host/modules/organization/src/store/facts.rs] [VERIFY: runtime-host/modules/organization/src/application/team_mcp.rs] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs]

### TeamRun 审批的生命周期事实（2026-11-19）

本轮经用户确认，现有 `team.runSnapshot` 顶层新增必填只读 `lifecycle: 'active' | 'cancelling' | 'cancelled' | 'outcome_unknown'`，直接序列化同次 Organization public snapshot 已有的 Run lifecycle；不改变 `run.status` 的既有综合含义、审批记录、请求、事件、存储或其他响应。Electron 与 Renderer 使用共享枚举校验，缺省、null 或未知值均拒绝，不回退猜测 `status`，因此新版 producer／Main／Renderer 必须一起投递。[VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:876-913] [VERIFY: runtime-host/modules/organization/src/run/public_projection.rs:483-518] [VERIFY: src/types/team-workspace.ts:3-8] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts:112-122] [VERIFY: src/plugins/teams/services/team-runtime-client.ts:418-444] [VERIFY: src/plugins/teams/services/team-runtime-client.ts:1480-1485]

审批共同读资格来自 exact team/run 的已接纳 snapshot：`lifecycle=active`、`startGate=started`、无读取错误；Work/Human 的 Pending 才可处理，真实 `cancelled` 只读，Cancelling／OutcomeUnknown 不伪造完成。图的 Failed／节点 Cancelled、其他 Delivery 的 Unknown 不再被前端擅自等同 Run 终止。实际决定仍经原 Store 互斥与发送前重核、后端 Active＋Started／fence／角色校验；该字段不是授权回执，不复活 Run、不增加查询、轮询、事实副本或兼容路径。历史审批和材料继续完整保留。[VERIFY: src/plugins/teams/store.ts:99-115] [VERIFY: src/plugins/teams/store.ts:2286-2306] [VERIFY: runtime-host/modules/organization/src/store/facts.rs:1717-1722] [VERIFY: runtime-host/modules/organization/src/store/facts.rs:1796-1852]

### 独立 JSON 整图替换

`/api/team/graph` 的结构化 `replace` 保留既有 envelope，节点基础字段改为必填 `id/kind/title/reworkLimits`，拒绝旧 `maxAttempts`。Work 使用 `work:{taskId,roleId,sessionRef,prompt?,executor?,outputArtifactKind?}`，其中 sessionRef 必填且不猜 rs0，executor 若提供仍只含 team-role kind 与一致 roleId。Review 使用 `review:{roleId,sessionRef,prompt}`，不再构造成无 assignment 的控制节点。正文允许多行并原样保存，真实角色/会话与非空正文继续由原 facts 校验。ScriptReview 使用 `scriptReview:{rule}`，规则为四个显式 snake_case 值；HumanDecision 可带顶层 `prompt`（最多65536 UTF-8 bytes，空白为无正文）。此结构与共享 patch 的 `config.rule/config.prompt` 是不同既有入口的 wire 形状，不互加别名。授权、错误 envelope、边 payload/dependency 与 Join Gate 约束保持。[VERIFY: electron/api/routes/team-graph.ts:117-157] [VERIFY: electron/main/runtime-host-delivery/transport/teams/graph.ts:18-56] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/graph/mod.rs:291-443]

### TeamRun 运行中任务正文与 Renderer 边界

运行中正文读写复用 MCP `team_graph_context`／`team_graph_patch`，模型只提交业务 view／operations／版本，不传执行身份。Host 以真实成员 receipt 和当轮 delivery 生成私有 Node binding，Organization 核该 delivery 对应的在途 Activity 与 fence；显式业务 scope 读取仅接受唯一在途候选，不按同 attempt 的首派 key 选择父 delivery。正文中的 team_run_context 仅供定位理解，不是执行凭据；原签名通信保留，不新增授权存储。[VERIFY: runtime-host/host/src/composition/host/ports/organization.rs:prepare_node_continuation/TeamSessionExecutor] [VERIFY: runtime-host/modules/organization/src/store/team_mcp.rs:bound_execution_run] [VERIFY: runtime-host/modules/organization/src/store/runtime_graph.rs:execution_run/execution_delivery] [VERIFY: runtime-host/modules/organization/src/adapters/mcp/tools.rs]

运行期读写与画布仍共享 Organization canonical graph；MCP 正文操作只改 work/review prompt，不授予预算或拓扑写权。patch 不驱动调度，已有 Activity／同次 retry 保留快照，后续首派／rework 使用新正文；同 attempt 用户续办只发本轮补充与续办协议。在线 team_message 接受 summary／decision／可省略的 files，needs_human 保 Waiting，completed/rework 才沿原结算推进。完整 MCP 输入与结果见 [Team MCP 契约](README.md#team-mcp-同-owner-契约增量)。[VERIFY: runtime-host/modules/organization/src/store/runtime_graph.rs] [VERIFY: runtime-host/modules/organization/src/run/scheduler/mod.rs] [VERIFY: runtime-host/modules/organization/src/run/delivery/model.rs:TeamNodeOutput] [VERIFY: runtime-host/modules/organization/src/store/facts.rs:resolve_parsed_native_output]

### 手选 Team 物化与介绍（2026-11-22）

`team.provisionAgents` 保持原202 `CallReceipt` 与同 call 的 `succeeded/materialized/nativeInstalled=true/committed` 核验。native 物化和 SQLite 确认先完成，再生成缺失介绍；`provision.progress.members/memberErrors` 的独立失败不改变 materialized，不写整队 `creationFailure`、不取消兄弟，也不触发整队 cleanup。成功正文归 Organization 的 Team facts／ContentStore，不加公开介绍正文或 native path 字段；同 provision 重试只补缺失，原请求／receipt 身份保持。[VERIFY: runtime-host/modules/organization/src/owner/manual_team.rs:manual_team_materialize] [VERIFY: runtime-host/modules/organization/src/owner/member_introduction.rs:prepare_manual_team/generate_missing] [VERIFY: runtime-host/modules/organization/src/call.rs:TeamProvisionReporter::report] [VERIFY: runtime-host/modules/organization/src/store/records/team.rs:TeamRow]

手选 `manualTeam.members[]` 不再输入或发送 `workspace`，只保存真实 endpoint＋agentId与原role／skills／tools／model资料；Rust decoder拒绝多余workspace字段，Agent Workspace由Integration原生观察。Renderer逐Team保瞬时创建记录与当前展示ID，provision物化、介绍、runCreate和读取分开；仍完整await provision（含模型）后再建Run。已取得有效Run summary后的list/snapshot失败只记loading_team，保runId并返回summary，打开只重读，不重建；首次unconfirmed仅无runId且有原receipt才继续同call，created的失败介绍仅重试原provision缺失项或打开已有Run。其他Team／全局pending不阻新建，记录不进入persist、重启后不保证恢复该观察UI；不增加持久事实源或重试API。[VERIFY: src/plugins/teams/types/team-creation.ts] [VERIFY: src/plugins/teams/store.ts:createManualTeamWithProgress/continueManualTeamCreation/createRun/retryManualTeamIntroductions] [VERIFY: src/plugins/teams/services/team-runtime-client.ts:toManualTeamProvisionInput] [VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:decode_manual_team_member_provision] [VERIFY: src/plugins/teams/TeamCreateDialog.tsx] [VERIFY: src/plugins/chat/TeamSessionsSidebar.tsx:newRun]

Run 共享目录 `TEAM.md` 由 canonical facts 投影，prepared 提交后写，Leader 讨论／设计前刷新并引用；没有 workspace 的历史 Run 不补路径或指令，普通成员节点任务不追加。文件生成不扩 `RunWorkspaceProjection`，仍只有 status，实际读写沿现有 Workspace 文件能力；不新增 Renderer API、store 或注入通道。Matcha 当前 `runs.submit` 未透传 `system_provenance_receipt`，native Submit 也无对应字段，本轮不改 server，故不声称 Leader 已消费 TEAM.md 提示；实机／模型消费及冷恢复仍待验证。[VERIFY: runtime-host/modules/organization/src/store/facts/team_document.rs:write_run_team_document/compose] [VERIFY: runtime-host/modules/organization/src/store/facts/workspace.rs:prepare_run_workspace] [VERIFY: runtime-host/modules/organization/src/application/start_gate_control.rs:prepare_prompt] [VERIFY: runtime-host/integrations/matcha-agent/src/session/adapters/runtime.rs] [VERIFY: matcha-agent/app-server/src/session/dispatch.rs]

### Team 创建安全失败契约

`TeamCreationFailure` 固定为 `{stage,reason,memberIndex?,file?}`：8 个失败 stage（无 rolling_back）、43 个闭合安全 reason、3 个 file（description/AGENTS.md/SOUL.md）；memberIndex 为非 leader 输入零基索引。strict decoder 拒绝额外字段、未知枚举、null 可选值及非安全非负整数索引，不允许 raw id/name/path/message/config/prompt/正文/secret。模型五个 `model_*` reason 与 Host 授权/权限/限流类别分开；它是已确定安全分类，不是完整领域根因或 native effect 结论。[VERIFY: src/types/call-log/organization.ts:10-40] [VERIFY: src/types/call-log/organization.ts:117-130] [VERIFY: src/types/call-log/organization.ts:204-206]

异步 provision/manual 的物化／创建失败沿同次 Organization owner → CallLog detail/history → 原 wait 的 typed observation 回流首因；物化后可选介绍的失败只在 member status/error，不冒充整队失败。仅同步 `team.runCreate / team.runList / team.runSnapshot` 的 source 失败另经原 HTTP 错误 body 可选 `creationFailure` → 同一 strict decoder → `AppError.details.creationFailure` → 唯一 `classifyTeamCreationFailure` → `TeamCreationObserver.onFailure` → 本次 snapshot/UI；CallLog 不是同步产品结果读源。source fact 优先；缺省时按 code/status 表达边界，400 为 invalid_input，不按 message 猜 native 原因。实际 deadline TIMEOUT/ABORTED/AbortError 仅表示观察中断，实际 JSON SyntaxError、畸形 envelope/业务响应为 INVALID_RESPONSE，不将任意 HTTP 错误变成解析失败。[VERIFY: runtime-host/modules/organization/src/adapters/loopback/team_runtime.rs:47-103] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/team_runtime.rs:120-123] [VERIFY: runtime-host/modules/organization/src/adapters/loopback/mod.rs:292-297] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts:41-84] [VERIFY: electron/main/ipc/hostapi-proxy-ipc.ts:233-240] [VERIFY: electron/main/ipc/hostapi-proxy-ipc.ts:293-299] [VERIFY: src/lib/host-api-transport-contract.ts:68-140] [VERIFY: src/types/team-creation.ts:4-6] [VERIFY: src/services/openclaw/team-runtime-client.ts:924-985] [VERIFY: src/stores/teams.ts:1243-1316] [VERIFY: src/stores/teams.ts:1539-1570]

HTTP status、success DTO、202 receipt、client原throw及effect未知分类保持；Renderer的createRun已收有效summary后将后置读取失败单独反馈并返回该summary，不作为mutation失败重发。200 runCreate outcome-unknown 可携安全 failure，仍是 Unknown。首因不被成员取消、回滚或 cleanup 覆盖，不新增错误框架/store/queue/RPC/retry。已知安全原因与结果确认分开：unconfirmed+cleanup:none 的步骤保持黄色未确认，具体 reason 照显但不证明 native effect 已失败。[VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:438-476] [VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:503-527] [VERIFY: src/stores/teams.ts:1295-1316] [VERIFY: src/pages/Teams/ManualTeamCreationProgress.tsx:49-55] [VERIFY: src/pages/Teams/ManualTeamCreationProgress.tsx:85-115]

### TeamSkill 包检视与依赖计划

`team.packageInspect` 复用本机 `team.runtime` 的 `runtime-instance` scope。target 为 `{kind:'team',packagePath}`，input 为 `{packagePath,sourceAgentId?}`，两处路径必须一致。按 scope 查询实际安装的技能；本机 OpenClaw 可省略 sourceAgentId，Matcha 必须提供。TeamSkill 创建弹窗仍只开放本机 OpenClaw。[VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:212-244] [VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:807-833] [VERIFY: runtime-host/modules/organization/src/application/team_runtime.rs:1181-1195] [VERIFY: runtime-host/modules/organization/src/owner/actor.rs:314-355] [VERIFY: src/plugins/teams/TeamCreateDialog.tsx:101-114]

业务结果为 HTTP 200：`{status:'available',package,plan}` 来自同一次包检视，Main／Renderer 核对 selectionId、名称、版本及 canProceed；包格式不合法为 `{status:'invalid',stage:'package_validation'}`，包不可读为 `{status:'unavailable',stage:'package_validation'}`，selection 登记或技能查询失败为 `{status:'unavailable',stage:'dependency_plan'}`。失败时不返回部分包和计划；请求格式错误仍为 400。[VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:370-377] [VERIFY: src/types/team-workspace.ts:64-74] [VERIFY: electron/main/runtime-host-delivery/transport/teams/runtime.ts:90-96] [VERIFY: src/plugins/teams/services/team-runtime-client.ts:775-789]

`team.packageValidate` 和 `team.dependencyPlan` 保留；安装或导入后的计划刷新仍调用 `team.dependencyPlan`，结果为 `{status:'available',plan:{selectionId,packageName,packageVersion,items,canProceed}} | {status:'invalid'} | {status:'unavailable'}`。item 为 `{kind,name,required,purpose,status,severity,installable}`；先判 status，再读 `.plan`。[VERIFY: runtime-host/modules/organization/src/application/team_runtime_control.rs:366-369] [VERIFY: src/plugins/teams/TeamCreateDialog.tsx:333-345]

### Provider 当前运行报告

Accounts LIST 返回 `{accounts,reports}`，GET operation 返回 `{account,reports}`，reports 必填；GET 指 `providerAccounts.get`，不新增 Renderer `/api/provider-accounts/:id` 路由。四项 mutation 接单仍为 strict 202 `{callId,accepted:true}`；安全 CallLog detail 中非 null 的 `native` 必含 `{changed,applied,observed,reports}`，不以 reports 替代原 summary。[VERIFY: runtime-host/modules/provider/src/projection/accounts.rs:26-36] [VERIFY: electron/main/runtime-host-delivery/transport/providers/accounts.ts:58-84,162-188] [VERIFY: src/types/call-log/provider.ts:25-30,68-73]

Report 为 `{endpoint,changed,applied,observed,diagnostic,accounts}`：endpoint 固定本地 native OpenClaw / Matcha（`kind:'native-runtime'`、`runtimeAdapterId:'openclaw'|'matcha-agent'`、`runtimeInstanceId:'local'`）；summary 的 applied 为 `confirmed|unknown`、observed 为 `matches|mismatch|unavailable`。每账号为 `{accountId,accountRevision,execution,diagnostic}`，execution 为 `ready|blocked|unknown|unsupported`。两级 diagnostic 必填且可为 null，否则只含闭合的 `reason/privateResolverCode`，不带 raw message、path、secret。strict decoder 拒绝缺/额外字段、未知枚举与重复 endpoint/账号。[VERIFY: runtime-host/modules/provider/src/application/receipts.rs:11-38,432-454] [VERIFY: src/types/provider-runtime-report.ts:30-93]

当前 reports 唯一来自 ProviderOwner ArcSwap snapshot；Renderer 按 endpoint/accountId/当前 revision 消费，历史 mutation receipt 不回写当前报告，GET 不推断恢复。ready 只确认原生配置/私密凭据观察适用，不证明网络 Key 有效；当前 blocked/unsupported 只提示对应账号并在模型菜单禁对应新选择，unknown 或无报告不显示默认异常提示且不伪装 ready；账号 partial 不重复作为全页告警。报告不阻止已有选择的新发送或 Goal 启动／恢复，不增加逐次发送预检。保持 desired IDs、路由、当前选择与旧 session/Key，补 Key 沿原 mutation/reconcile/readback 刷新，不增 health API/store/queue/poll。共享契约已落盘，owner/integration/UI 与运行验收状态见 [Provider dev](../architecture-knowledge/modules/provider-model-secret/dev.md#2026-10-26-单账号故障隔离验证-open)。

### Provider account 认证契约

`ProviderAccountAuthMode` 新增 `Token`、`CliReuse`，wire 分别为 `token`、`cliReuse`；其余值仍为 `apiKey`、`oauthBrowser`、`oauthDevice`、`local`。登录交互方式不等于返回的凭据类型：

| 入口 | 私密凭据 / 保存的 account `authMode` | OpenClaw native projection |
| --- | --- | --- |
| OpenRouter 浏览器登录 | ApiKey / `apiKey` | `api_key` profile |
| GitHub Copilot 设备登录 | Token / `token` | `token` profile |
| OpenAI 浏览器 / 设备登录 | OAuth / `oauthBrowser` 或 `oauthDevice` | `oauth` profile |
| Anthropic setup-token | Token / `token` | native `token` profile，不冒充 API key 或 OAuth |
| Anthropic CLI 复用 | 无复制凭据 / `cliReuse` | native `anthropic` provider，`agentRuntime: { "id": "claude-cli" }` |

`providers:storeAccount` 的 `apiKey` / `token` 仅交给 Main 私密入口；Host account 与 public response 不携带 secret。`cliReuse` 仅用于 Anthropic chat account，既不复制 CLI secret，也不保存 credential reference；`token` 用于 Anthropic / GitHub Copilot chat account。品牌和套餐只表达为现有 account 的 provider / endpoint，不新增 plan owner。

Native 模型发现需要 OpenClaw Gateway 运行，离线返回 `Unavailable`；Host 按 native provider 筛选模型，Zen/Go 的逐模型协议由 native catalog 独占。此处记录契约，不宣称真实登录或 live 模型发现已验证。私密存储链见 [layered-architecture.md](../architecture/layered-architecture.md#63-integration-独占-peer-specific-private-semantics)。来源：[provider account model](../../runtime-host/modules/provider/src/domain/account.rs)、[provider accounts loopback](../../runtime-host/modules/provider/src/adapters/loopback/accounts.rs)、[provider-private-auth.ts](../../electron/main/ipc/provider-private-auth.ts)、[provider_models/mod.rs](../../runtime-host/integrations/openclaw/src/native_config/provider_models/mod.rs)。

## 4. session prompt 的关键兼容语义

`hostSessionPrompt()` 按 `media` 是否非空选择 operation：

```text
无 media → sessions.prompt
有 media → sessions.sendWithMedia
```

请求语义包含：

- `sessionKey`；
- 可选 `endpointSessionId`；
- `sessionIdentity`；
- `message`；
- 可选 `idempotencyKey`；
- 可选 `deliver`；
- media 的 `filePath`、`mimeType?`、`fileName?`、`fileSize?`、`preview?`。

`sessionIdentity` 是 `endpoint + agentId + sessionKey`；`endpointSessionId` 只是 peer runtime 本地 session id，不参与 Host 侧 identity。

`sessions.observe` 同样可携带 `endpointSessionId`，使已确认的 Matcha 会话在尚未加载 catalog、activity.prepare 尚未执行时即可首次观察。原 scope/target/input identity 和 lease 校验不变；Sessions 在准备 observer 前校验并登记原生绑定，显式 ID 与已存 ID 冲突时拒绝，不静默改写。`sessions.release` 不接受该字段，仍只释放对应 identity/lease，不取消原生执行。来源：[session-observation.ts](../../src/plugins/chat/store/session-observation.ts)、[observation transport](../../electron/main/runtime-host-delivery/transport/sessions/observation.ts)、[Sessions observation](../../runtime-host/modules/sessions/src/owner/observation.rs)。

Matcha 的模型选择、Direct abort 与 question 同样消费请求中的显式 native ID，并和原 state/snapshot 统一核冲突，不要求先加载 catalog。question 仍须回读真实 pending target 并核 answer/delivery；Integration 的原生存在性和 agent 所有权校验不变。Electron 原 lease/send demand 在 acquire/bind 成功后保留 ID，Host 重启或 SSE 恢复沿原 observe 重交；待验证 hint 不改写旧已确认 custody，失败不污染后续请求，不新增持久状态。来源：[Sessions owner](../../runtime-host/modules/sessions/src/owner/actor.rs)、[abort](../../runtime-host/modules/sessions/src/owner/abort.rs)、[question](../../runtime-host/modules/sessions/src/owner/question.rs)、[Main observations](../../electron/main/sessions/observations.ts)、[bootstrap](../../electron/main/app-bootstrap.ts)。

session prompt timeout 是 `10s`，abort `5s`，model patch `15s`。来源：[host-api.ts](../../src/lib/host-api.ts#L33-L47)、[host-api.ts](../../src/lib/host-api.ts#L985-L1065)。

Session catalog/view 的模型事实使用 `modelState`，不再暴露裸 `model` 作为 public session state：`selected` 是用户/会话选择并作为 Chat picker 显示权威，`active` 只表达运行中 fallback 事实，`overrideSource` 为 `user | auto`，`selectionId` 是可选 catalog selection id；`sessions.patchModel` 输入字段仍是 `modelSelectionId`，成功响应必须返回 `{ outcome: "succeeded", modelState }`，Renderer 会先用返回值更新当前 session meta 再异步刷新 catalog。来源：[model.rs](../../runtime-host/modules/sessions/src/domain/model.rs#L106-L132)、[host-api.ts](../../src/lib/host-api.ts#L1421-L1448)、[Chat/index.tsx](../../src/pages/Chat/index.tsx#L1082-L1088)、[Chat/index.tsx](../../src/pages/Chat/index.tsx#L1267-L1281)。

Chat transport 进一步固定：调用会传 `deliver: false`、保持 idempotency key，并把空 message + attachment 转为 fallback prompt。来源：[send-transport.ts](../../src/stores/chat/send-transport.ts)。

## 5. Renderer 直接使用的非-capability Host API

| Method | Path | 现有 Renderer wrapper / consumer | child / main status |
| --- | --- | --- | --- |
| `GET` | `/api/openclaw/{status,ready,dir,config-dir,subagent-templates,workspace-dir,task-workspace-dirs,skills-dir,cli-command,tool-permission-mode}` | [host-api.ts](../../src/lib/host-api.ts#L358-L409)；`tool-permission-mode` 现无 Renderer wrapper | child business route |
| `PUT` | `/api/openclaw/tool-permission-mode` | 现无 Renderer wrapper；保留为旧 public route contract | child business route |
| `GET` | `/api/toolchain/uv/check` | [host-api.ts](../../src/lib/host-api.ts#L406-L409) | Electron calls `toolchainTransport.status()` and returns only `{ installed }` |
| `POST` | `/api/toolchain/uv/prepare` | [host-api.ts](../../src/lib/host-api.ts#L411-L416) | Electron calls `toolchainTransport.prepare()` and returns only public outcome |
| `GET` | `/api/runtime-{adapters,connectors,endpoints}/...` | [host-api.ts](../../src/lib/host-api.ts#L558-L608) | child topology projection |
| `POST` | `/api/runtime-connectors/{connect,disconnect}` | [host-api.ts](../../src/lib/host-api.ts#L578-L598) | `LEGACY-REJECTED` by child; Renderer wrapper exists, so replacement must preserve observed rejection unless API migration is separately approved. |
| `POST` | `/api/gateway/stop` | [gateway.ts](../../src/stores/gateway.ts#L355) | Electron main-owned, not child |
| `POST` | `/api/account/console/open` | [account.ts](../../src/plugins/account/api/account.ts) 的 `openCloudAccountConsole()`；[AccountFooter.tsx](../../src/plugins/account/AccountFooter.tsx) | Electron Main-owned；无 body → `{success:true}`，不返回 URL/ticket/token |

控制台入口使用 Main 当前云 session 取一次性票据，再按同次配置 API base 的同站部署前缀打开 `/auth/desktop#ticket=...`，不是 Renderer 提供链接或直接打开 dashboard；HTTPS 或 loopback HTTP，取票失败不 fallback。`{success:true}` 只表示 Main 打开动作完成，不保证网页兑换/登录成功，也不表示服务已部署；流程与未验边界见 [Account flow](../architecture-knowledge/modules/account-cloud-subscription/flow.md#当前云账号打开系统浏览器控制台)。[VERIFY: electron/api/routes/account.ts] [VERIFY: electron/api/main-api-boundary.json] [VERIFY: electron/main/cloud-account/service.ts] [VERIFY: electron/main/cloud-account/client.ts]

### Existing World 独立评测身份配置

公开 DTO 独立于完整安装配置：意图只有所选 `world`，提交意图为 `{world,ticket,accept}`。安全摘要只有 `world / commitId`、四类 seed 计数与 `caseAccess / caseRetention` 引用，不含 execution/oracle 的 issuer、subject 或 actor。[VERIFY: src/types/world-evaluation.ts:4-24]

| 阶段 | 公开结果 |
| --- | --- |
| prepare | `prepared {ticket,summary}`／`cancel`／`not-attempted {error}` |
| commit | `cancel`／`not-attempted {error}`／`confirmed {world,commitId,receipt}`／`rejected\|unknown {world,commitId,error}` |
| status | `available {world,configured,commitId:string\|null}`／`unavailable {error}` |

Renderer client `prepareWorldEvaluation / commitWorldEvaluation / worldEvaluationStatus` 分别调用 `world:prepareEvaluation / world:commitEvaluation / world:evaluationStatus`，均为 Main 私有 IPC，不是 `hostapi:fetch` 路由。完整配置只留 Main／Host，Main-held opaque ticket 有效期 5 分钟，绑定原 window／frame／document／World／配置；提交前重新核 caller admission。[VERIFY: src/stores/world/client.ts:104-106] [VERIFY: electron/preload/ipc-contract.ts:52-62] [VERIFY: electron/main/world/private-ipc.ts:32-54] [VERIFY: electron/main/world/evaluation-import.ts:29-33,60-105,124-155,251-276]

UI 在 `AccessSettings` 后复用原 WorldConfirmation，确认后重核 World／incarnation／revision 与 busy/pending；unknown 保原提交身份、只读 status 核对，不自动重新提交。[VERIFY: src/pages/World/StorageSettings.tsx:141-144] [VERIFY: src/pages/World/EvaluationSettings.tsx:35-85,110-145,158-181] [VERIFY: src/pages/World/WorldConfirmation.tsx:9-42]

`configured` 只表达 canonical 配置持久保存，不承诺当前权限可用；status 不读 Main 原请求 custody，也不据此推断 rollback。安全 issue 沿原 WorldAccessIssue 字段，Main 另有 `configuration-conflict / ticket-invalid / ticket-expired`。[VERIFY: runtime-host/modules/world/src/owner/runtime.rs:598-603,693-699] [VERIFY: electron/main/world/evaluation-import.ts:170-194] [VERIFY: src/types/world-evaluation.ts:15-32] [VERIFY: src/types/world-access.ts:10-14]

The Electron public allowlist is authoritative for which Renderer `hostapi:fetch` requests are accepted: [route-boundary.ts](../../electron/api/route-boundary.ts#L190-L217)。

## 6. Response and error behavior Renderer relies on

Renderer proxy decoder:

- IPC success is `{ ok:true, data:{status, ok, json?, text?} }`;
- non-2xx `status` or `ok:false` causes an error;
- server `{ error: string }`、`{ error:{message} }` 或 `{ message }` is converted into message;
- `204` returns `undefined`;
- JSON wins over text.

来源：[host-api-transport-contract.ts](../../src/lib/host-api-transport-contract.ts#L1-L128)。

因此 Rust 不能因为内部错误模型变化而改变已返回到 Host API 的 JSON error shape、状态码或 `null`/field omission 行为。
