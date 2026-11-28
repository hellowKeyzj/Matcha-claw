# Process, lifecycle, configuration and WebSocket contract

## Child launch contract

Electron launches Rust `runtime-host` through `DirectRuntimeHost`.

| Item | Current contract |
| --- | --- |
| process | configured Rust executable path |
| stdio | `pipe` |
| bootstrap | one length-prefixed frame on stdin before readiness |
| private control | length-prefixed JSON control frames over stdin/stdout |
| ready signal | private control `ready` message |
| graceful shutdown | Electron ends child stdin; Rust treats EOF as control shutdown |
| force termination | explicit force path: terminate the owned Windows Job or signal the child on other platforms |

Source: [direct-host.ts](../../electron/main/runtime-host-delivery/direct-host.ts)、[main.rs](../../runtime-host/host/src/main.rs)。

The old TS child wrapper and IPC shutdown message are legacy evidence, not the active launch path for the current Rust delivery.

## Required child environment

Current Rust delivery passes the Host-owned loopback server port, parent callback material, state roots, provider private resolver and peer inputs in the private bootstrap frame rather than reconstructing them from legacy child env. The exact fields are bootstrap-internal and must not become Renderer API.

Electron 在加载应用装配之前读取固定 bootstrap 目录的 `storage.json`，再生成私有 bootstrap：`runtimeHostStateDir` 指向 Host 状态，`productStateDir` 指向产品事实，`runtimeLocalDir` 指向 sealed runtime 投影，`appLogDir` 指向桌面日志；OpenClaw 与 Matcha Agent 仍各自接收 native 根目录。新统一布局的产品事实位于 `data/host`；已有安装的产品事实继续留在原 OpenClaw 根，只有显式离线迁移成功才改变位置。这些目录参数不改变数据格式、owner 或公开 Host DTO。[VERIFY: electron/main/index.ts:1-3] [VERIFY: electron/main/storage/layout.ts:28-54] [VERIFY: electron/main/runtime-host-delivery/bootstrap.ts:34-37] [VERIFY: runtime-host/host/src/bootstrap/config.rs:114-116]

Legacy TS env variables remain migration evidence only:

| env | Meaning |
| --- | --- |
| `MATCHACLAW_RUNTIME_HOST_PORT` | legacy child HTTP port; invalid/missing fell back to `3211`. |
| `MATCHACLAW_RUNTIME_HOST_PARENT_API_BASE_URL` | legacy Electron Host API callback base URL. |
| `MATCHACLAW_RUNTIME_HOST_PARENT_DISPATCH_TOKEN` | legacy private callback token. |
| `MATCHACLAW_RUNTIME_HOST_GATEWAY_PORT` | OpenClaw gateway port projection. |
| `MATCHACLAW_OPENCLAW_DIR` | OpenClaw location. |
| `MATCHACLAW_APP_PACKAGED` | packaged mode. |
| `MATCHACLAW_APP_VERSION` | app version. |
| `MATCHACLAW_APP_USER_DATA_DIR` | per-user app data root. |
| `MATCHACLAW_MATCHA_AGENT_APP_SERVER_ENABLED/URL/TOKEN` | Matcha agent app-server connection projection. |

## Port contract

| endpoint | default / source |
| --- | --- |
| Electron Host API | `13210` / `MATCHACLAW_PORT_MATCHACLAW_HOST_API` |
| Rust Host-owned loopback server | `MATCHACLAW_RUNTIME_HOST` / `runtimeHostTransportPort`; one listener routes fixed product DTOs, SSE and WS outcomes |
| matcha-agent app server | `3212` / `MATCHACLAW_MATCHA_AGENT_APP_SERVER_PORT` |
| OpenClaw gateway | `18789` / project config default/override path |

Source: [config.ts](../../electron/utils/config.ts#L9-L89)、[bootstrap.ts](../../electron/main/runtime-host-delivery/bootstrap.ts)、[host HTTP server](../../runtime-host/host/src/http/server.rs)、[main.rs](../../runtime-host/host/src/main.rs)。Host API 与 Rust Host-owned loopback server bind `127.0.0.1` under current implementation；OpenClaw gateway、Matcha app-server、MCP stdio 是 peer/native 边界，不纳入该统一 server。

## Lifecycle states are layer-specific

| Layer | Current values |
| --- | --- |
| Host private health | Host admission lifecycle plus safe peer projection |
| Electron process runtime | `idle`, `starting`, `running`, `stopping`, `stopped`, `restarting`, `error` |
| RuntimeHostManager public state | same broader process-oriented state family |

Do not collapse them into one Rust enum. Host private health is a Rust private-control projection; Electron owns process-manager states.

## Start and readiness

1. Electron spawns the Rust executable with stdio pipes.
2. Electron writes exactly one length-prefixed bootstrap frame to stdin.
3. Rust decodes bootstrap, constructs `Host`, spawns the Owner actor and binds the configured Host-owned loopback server.
4. Rust opens private framed control over the same stdio pair and emits the `ready` control message.
5. Electron treats control ready as process readiness; Host health/status remains a separate command/projection.

Current DirectRuntimeHost lifecycle defaults:

```text
ready timeout:              120s
graceful stop timeout:      no per-Host timeout; the desktop quit coordinator owns the deadline
restart:                    explicit replacement through RuntimeHostLifecycleOwner
unexpected exit:            publish exit/unavailable; no documented retry loop
```

Sources: [direct-host.ts](../../electron/main/runtime-host-delivery/direct-host.ts)、[lifecycle-owner.ts](../../electron/main/runtime-host-delivery/lifecycle-owner.ts)。

## Stop / restart

### Normal stop

Electron closes the child's stdin. Rust observes EOF, stops private control and HTTP, then shuts down the Host. `DirectRuntimeHost.stop()` requires exit code 0 and no signal; on Windows it also waits for the owned Job to contain no processes. A nonzero exit is a failure, not proof that a process remains. On desktop quit, the coordinator allows up to 25 seconds for the whole graceful cleanup and reserves up to 5 seconds to confirm force termination. Explicit restart instead awaits the old Host's normal stop before launching its replacement. Sources: [service.rs](../../runtime-host/host/src/app/service.rs), [direct-host.ts](../../electron/main/runtime-host-delivery/direct-host.ts), [process-scope.ts](../../electron/main/runtime-host-delivery/process-scope.ts), [quit.ts](../../electron/main/lifecycle/quit.ts), [lifecycle-owner.ts](../../electron/main/runtime-host-delivery/lifecycle-owner.ts).

Matcha uses the final Shutdown receipt as the process outcome; only a confirmed `Graceful` or `Forced` Stop can supplement `NoProcess` with exit evidence. Native WebSocket cleanup is reported separately, including sockets that never reached a shared slot and independent subscription sockets. A confirmed process exit and completed join allow private projection revocation, but do not turn a transport cleanup failure into Host shutdown success. Sources: [Matcha Client](../../runtime-host/integrations/matcha-agent/src/client/mod.rs#L280), [peer confirmation and join](../../runtime-host/integrations/matcha-agent/src/peer/lifecycle.rs#L106), [Host shutdown](../../runtime-host/host/src/composition/host/shutdown.rs#L1169).

### Restart surfaces

| Path / command | Owner | Meaning |
| --- | --- | --- |
| `POST /api/runtime-host/restart` | Electron main | full Rust child process restart；短返 202 `{accepted:true,restartId}`，不是 ready/success。 |
| `GET /api/runtime-host/restart?restartId=…` | Electron main | 原 lifecycle owner 的同次 `running/succeeded/failed/unknown`；仅保留最新记录，旧 id 返回404，不回退当前 health。 |
| runtime-control `POST /api/runtime-control/lifecycle/restart` | Rust runtime-control / Integration | restart peer runtime lifecycle; no Rust child PID change. |

Do not make process restart and peer lifecycle restart aliases.

## Crash recovery

Current DirectRuntimeHost lifecycle publishes unexpected child exit as unavailable/exit observation. Explicit restart creates a replacement process; this is not request retry and not event replay. Do not document the old Node child backoff policy as current Rust delivery behavior without fresh code evidence.

## WebSocket: Remote Fleet terminal

```text
Renderer public exact path:
  /api/remote-fleet/terminal/stream

Electron:
  raw TCP proxy to child loopback server

child accepted prefix on the unified server:
  /api/remote-fleet/terminal/
```

The WebSocket is an upgrade/raw stream route outcome on the unified loopback server. Electron destroys disallowed upgrade paths. Rust Fleet module route destroys unsupported/failed upgrades. Current evidence: [fleet.ts](../../electron/api/routes/fleet.ts)、[fleet transport](../../electron/main/runtime-host-delivery/transport/fleet.ts)、[Rust fleet module route](../../runtime-host/modules/fleet/src/adapters/loopback/mod.rs)、[RouteOutcome](../../runtime-host/platform/src/loopback.rs)。

Terminal provider open is still under FleetOwner owner-local keyed-lane implementation; this is not product E2E/fault/backpressure/package/Windows verification.

## What Rust may change

Rust may change its executor, internal lifecycle implementation, internal background task mechanism and business owner structure. It must preserve:

- Electron-owned launch and bounded ready/exit behavior;
- one-shot private bootstrap and private control readiness;
- single Host-owned loopback server boundary with fixed product route contracts;
- process restart vs peer lifecycle restart distinction;
- Remote Fleet terminal upgrade behavior where still exposed;
- parent callback token behavior without exposing it to Renderer.
