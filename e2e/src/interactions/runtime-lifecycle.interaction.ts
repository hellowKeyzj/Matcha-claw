import { Duration, Interaction, Log, Wait, notes } from '@serenity-js/core';
import { Click, Text, isEnabled } from '@serenity-js/web';
import { CallLog } from '../abilities/call-log.ability.js';
import { UseElectron } from '../abilities/use-electron.ability.js';
import { RuntimeLifecyclePage } from '../pages/runtime-lifecycle.page.js';

function statusObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Public runtime status must be an object');
  return value as Record<string, unknown>;
}

export const ObserveRuntimeLifecycle = () => Interaction.where('#actor observes public Host and OpenClaw readiness without private control access', async actor => {
  const electron = actor.abilityTo(UseElectron);
  const deadline = Date.now() + 45_000;
  do {
    const gatewayReply = await electron.fetchHostApi({ path: '/api/gateway/status', method: 'GET', timeoutMs: 5_000 });
    const hostReply = await electron.fetchHostApi({ path: '/api/runtime-host/status', method: 'GET', timeoutMs: 5_000 });
    if (!gatewayReply.ok || !hostReply.ok) throw new Error('Public runtime lifecycle transport is unavailable');
    if (gatewayReply.data.status !== 200 || !gatewayReply.data.ok || hostReply.data.status !== 200 || !hostReply.data.ok) {
      throw new Error(`Public runtime lifecycle requires HTTP 200: gateway=${gatewayReply.data.status}, host=${hostReply.data.status}`);
    }
    const gateway = statusObject(gatewayReply.data.json);
    const host = statusObject(hostReply.data.json);
    const observation = {
      startup: await electron.startupOutcome(),
      gateway: {
        processState: gateway.processState, gatewayReady: gateway.gatewayReady,
        portReachable: gateway.portReachable, transportState: gateway.transportState, healthSummary: gateway.healthSummary,
      },
      host: { status: host.status, hostLifecycle: host.hostLifecycle, runtimeLifecycle: host.runtimeLifecycle },
    };
    await notes<{ runtimeLifecycleObservation: typeof observation }>().set('runtimeLifecycleObservation', observation).performAs(actor);
    if (gateway.processState === 'running' && gateway.gatewayReady === true && gateway.portReachable === true
      && gateway.transportState === 'connected' && gateway.healthSummary === 'healthy'
      && host.status === 'running' && host.hostLifecycle === 'ready' && host.runtimeLifecycle === 'ready') return;
    await Wait.for(Duration.ofMilliseconds(250)).performAs(actor);
  } while (Date.now() < deadline);
});

const runtimeControl = 'runtime-control';
const runtimeControlNotes = () => notes<{ runtimeControlBaseline: { anchor: string | null } }>();

async function runtimeCallsSince(calls: CallLog, anchor: string | null) {
  const pages = await calls.auditSince(runtimeControl, anchor);
  const rows = pages.flatMap(page => page.items);
  return anchor === null ? rows : rows.slice(0, rows.findIndex(row => row.callId === anchor));
}

export const RefreshMatchaRuntimeStatus = () => Interaction.where('#actor manually refreshes Matcha Agent status and observes its new native read', async actor => {
  const calls = actor.abilityTo(CallLog);
  const anchor = await calls.auditHead(runtimeControl);
  const startedAt = Date.now();
  await Click.on(RuntimeLifecyclePage.matchaRefresh).performAs(actor);
  await Wait.upTo(Duration.ofSeconds(45)).until(RuntimeLifecyclePage.matchaRefresh, isEnabled()).performAs(actor);
  const reads = (await runtimeCallsSince(calls, anchor)).flatMap(row => {
    if (row.command !== 'lifecycle.status') return [];
    const detail = row.detail as {
      endpoint?: { kind: string; runtimeAdapterId: string; runtimeInstanceId: string };
      lifecycle: string; result: string; failure: unknown; error: unknown; startupDiagnostic: unknown;
    } | null;
    if (detail?.endpoint?.runtimeAdapterId !== 'matcha-agent') return [];
    return [{ callId: row.callId, status: row.status, start: row.start, end: row.end, endpoint: detail.endpoint,
      lifecycle: detail.lifecycle, result: detail.result, hasIssue: detail.failure !== null || detail.error !== null || detail.startupDiagnostic !== null }];
  });
  const call = reads[0];
  const displayed = await actor.answer(Text.of(RuntimeLifecyclePage.matchaStatus));
  await Log.the({ phase: 'matcha-manual-refresh', startedAt, anchor, displayed, reads }).performAs(actor);
  if (reads.length !== 1 || call.start < startedAt || call.end === null || call.end < call.start || call.status !== 'succeeded'
    || call.endpoint.kind !== 'native-runtime' || call.endpoint.runtimeInstanceId !== 'local'
    || call.result !== 'succeeded' || call.lifecycle !== 'running' || call.hasIssue || displayed !== call.lifecycle) {
    throw new Error('Manual refresh must show the status from one new successful Matcha Agent native read');
  }
});

export const RememberRuntimeControl = () => Interaction.where('#actor records the native runtime-control audit boundary', async actor => {
  const anchor = await actor.abilityTo(CallLog).auditHead(runtimeControl);
  await runtimeControlNotes().set('runtimeControlBaseline', { anchor }).performAs(actor);
});

export const ConfirmNoRuntimeMutation = () => Interaction.where('#actor verifies no runtime restart, stop, start or repair was admitted', async actor => {
  const { anchor } = await actor.answer(runtimeControlNotes().get('runtimeControlBaseline'));
  const added = await runtimeCallsSince(actor.abilityTo(CallLog), anchor);
  const commands = added.map(({ callId, command, status, start, end }) => ({ callId, command, status, start, end }));
  await Log.the({ phase: 'runtime-control-final', anchor, audit: commands }).performAs(actor);
  if (commands.some(call => /^lifecycle\.(start|stop|restart|repair)$/.test(call.command))) {
    throw new Error('Runtime status and cancelled repair unexpectedly admitted a lifecycle write');
  }
});
