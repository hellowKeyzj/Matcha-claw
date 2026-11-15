import { Interaction, Log, notes } from '@serenity-js/core';
import { CallLog } from '../abilities/call-log.ability.js';
import { ScheduledTasks } from '../abilities/scheduled-tasks.ability.js';

type DraftInventory = Awaited<ReturnType<ScheduledTasks['readDraftInventory']>>;
const draftNotes = () => notes<{ scheduledDraftBaseline: { anchor: string | null; before: DraftInventory } }>();

export const PrepareScheduledTaskDraft = () => Interaction.where('#actor anchors the native Cron audit and reads the complete job inventory', async actor => {
  const anchor = await actor.abilityTo(CallLog).auditHead('cron');
  const before = await actor.abilityTo(ScheduledTasks).readDraftInventory();
  await draftNotes().set('scheduledDraftBaseline', { anchor, before }).performAs(actor);
  await Log.the({ cronDraftNative: 'before', anchor, before }).performAs(actor);
});

async function readCronAudit(calls: CallLog, anchor: string | null) {
  const audit = (await calls.auditSince('cron', anchor)).map(({ before, next, items }) => ({
    before, next, items: items.map(({ callId, command, status, start, end, detail }) => {
      const { jobId, enabled, scheduleKind, outcome, removed } = detail as {
        jobId?: string; enabled?: boolean; scheduleKind?: string; outcome?: string; removed?: boolean;
      };
      return { callId, command, status, start, end, jobId, enabled, scheduleKind, outcome, removed };
    }),
  }));
  const rows = audit.flatMap(page => page.items);
  return { audit, added: anchor === null ? rows : rows.slice(0, rows.findIndex(row => row.callId === anchor)) };
}

export const ConfirmScheduledTaskDraftUnchanged = () => Interaction.where('#actor verifies the job inventory and every new native Cron call after the unsaved draft', async actor => {
  if (!await actor.answer(draftNotes().has('scheduledDraftBaseline'))) return;
  const { anchor, before } = await actor.answer(draftNotes().get('scheduledDraftBaseline'));
  const after = await actor.abilityTo(ScheduledTasks).readDraftInventory();
  const { audit, added } = await readCronAudit(actor.abilityTo(CallLog), anchor);
  await Log.the({ cronDraftNative: 'after', anchor, before, after, audit }).performAs(actor);
  if (before.sha256 !== after.sha256 || added.some(call => call.command !== 'list')
    || [before, after].some(read => !added.some(call => call.status === 'succeeded' && call.end !== null
      && call.start >= read.requestedAt - 1 && call.end <= read.receivedAt + 1))) {
    throw new Error('The unsaved schedule changed the native job inventory, admitted a write, or lacks a matching native list receipt');
  }
});

type ScheduledInventory = Awaited<ReturnType<ScheduledTasks['readScheduledInventory']>>;
type ScheduledPeer = 'openclaw' | 'matcha-agent';
type StatusView = { at: number; runtime: string | null; selected: string; counts: number[]; ids: string[]; empty: number; noMatches: number };
const statusNotes = () => notes<{
  scheduledStatusBaseline: { anchor: string | null; inventories: Record<ScheduledPeer, ScheduledInventory> };
  scheduledStatusCreated: boolean;
  scheduledStatusUi: StatusView;
}>();

async function readScheduledPeers(scheduled: ScheduledTasks) {
  return { openclaw: await scheduled.readScheduledInventory('openclaw'), 'matcha-agent': await scheduled.readScheduledInventory('matcha-agent') };
}

export const PrepareScheduledStatusFilters = () => Interaction.where('#actor anchors both real scheduled-task inventories and the native audit', async actor => {
  const anchor = await actor.abilityTo(CallLog).auditHead('cron');
  const inventories = await readScheduledPeers(actor.abilityTo(ScheduledTasks));
  await statusNotes().set('scheduledStatusBaseline', { anchor, inventories }).performAs(actor);
  await Log.the({ scheduledStatusNative: 'before', anchor, inventories }).performAs(actor);
});

export const ObserveScheduledStatus = (runtime: ScheduledPeer, status: string, phase: string) => Interaction.where(`#actor verifies the ${phase} job identities and counts from the native inventory`, async actor => {
  const inventory = await actor.abilityTo(ScheduledTasks).readScheduledInventory(runtime);
  const ui = await actor.answer(statusNotes().get('scheduledStatusUi'));
  const jobs = inventory.jobs.filter(job => job.enabled || !job.systemManaged);
  const groups = new Map([
    ['all', jobs], ['active', jobs.filter(job => job.enabled)], ['running', jobs.filter(job => job.runningAt !== null)],
    ['paused', jobs.filter(job => !job.enabled)], ['failed', jobs.filter(job => job.lastRunSucceeded === false)],
  ]);
  const selected = groups.get(status)!;
  const label = runtime === 'openclaw' ? /OpenClaw/i : /Matcha Agent/i;
  const ownsFixture = await actor.answer(statusNotes().has('scheduledStatusCreated'));
  const owned = ownsFixture ? await actor.answer(notes<{ scheduledTaskOwned: { id: string } }>().get('scheduledTaskOwned')) : null;
  const fixture = owned && inventory.jobs.find(job => job.id === owned.id);
  await Log.the({ scheduledStatusPhase: phase, runtime, ui, inventory, ownedId: owned?.id ?? null }).performAs(actor);
  if ((owned && runtime === 'openclaw' && (!fixture || fixture.systemManaged || fixture.runningAt !== null || fixture.lastRunSucceeded !== null))
    || !label.test(ui.runtime ?? '') || ui.selected !== status || JSON.stringify(ui.counts) !== JSON.stringify([...groups.values()].map(value => value.length))
    || JSON.stringify(ui.ids.slice().sort()) !== JSON.stringify(selected.map(job => job.id).sort())
    || ui.empty !== Number(jobs.length === 0) || ui.noMatches !== Number(jobs.length > 0 && selected.length === 0)) {
    throw new Error(`Scheduled-task ${phase} status, counts, rendered identities or empty state disagree with the native ${runtime} inventory`);
  }
});

export const ConfirmScheduledStatusRestored = () => Interaction.where('#actor verifies both original native inventories and the exact fixture lifecycle', async actor => {
  if (!await actor.answer(statusNotes().has('scheduledStatusBaseline'))) return;
  const { anchor, inventories: before } = await actor.answer(statusNotes().get('scheduledStatusBaseline'));
  const inventories = await readScheduledPeers(actor.abilityTo(ScheduledTasks));
  const { audit, added } = await readCronAudit(actor.abilityTo(CallLog), anchor);
  const mutations = added.filter(call => call.command !== 'list');
  const ownsFixture = await actor.answer(statusNotes().has('scheduledStatusCreated'));
  const owned = ownsFixture ? await actor.answer(notes<{ scheduledTaskOwned: { id: string } }>().get('scheduledTaskOwned')) : null;
  await Log.the({ scheduledStatusNative: 'after', anchor, inventories, audit, ownedId: owned?.id ?? null }).performAs(actor);
  if ((['openclaw', 'matcha-agent'] as const).some(runtime => before[runtime].sha256 !== inventories[runtime].sha256)) {
    throw new Error('The final native scheduled-task inventories do not match their original contents');
  }
  if (!owned) {
    if (mutations.length) throw new Error('A Cron change lacks confirmed fixture ownership');
    return;
  }
  const [created, paused, deleted] = mutations.slice().reverse();
  if (mutations.length !== 3 || mutations.some(call => call.jobId !== owned.id || call.status !== 'succeeded' || call.outcome !== 'applied')
    || created?.command !== 'create' || created.enabled !== true || created.scheduleKind !== 'at'
    || paused?.command !== 'update' || paused.enabled !== false || deleted?.command !== 'delete' || deleted.removed !== true) {
    throw new Error('Expected only the exact future-dated test job creation, pause and cleanup; no other Cron change is allowed');
  }
});

export const PrepareScheduledTask = (mode: 'manage' | 'trigger') => Interaction.where('#actor reserves one independent scheduled-task UUID', async actor => {
  await notes().set('scheduledTaskInput', await actor.abilityTo(ScheduledTasks).prepare(mode)).performAs(actor);
});

export const RememberScheduledTaskBaseline = () => Interaction.where('#actor reads the authoritative pre-creation Cron IDs', async actor => {
  await actor.abilityTo(ScheduledTasks).rememberBaseline();
});

export const MarkScheduledTaskSubmission = (operation: 'create' | 'update' | 'toggle' | 'delete') => Interaction.where(`#actor fences one UI Cron ${operation} submission`, async actor => {
  actor.abilityTo(ScheduledTasks).markSubmission(operation);
});

export const ObserveCreatedScheduledTask = () => Interaction.where('#actor binds the exact newly created UUID-owned Cron ID from public readback', async actor => {
  await notes().set('scheduledTaskOwned', await actor.abilityTo(ScheduledTasks).observeCreated()).performAs(actor);
});

export const ObserveScheduledTask = (updated: boolean, enabled: boolean) => Interaction.where('#actor verifies the exact job schedule, delivery, message and enabled state independently', async actor => {
  await notes().set('scheduledTaskReadbackMatches', await actor.abilityTo(ScheduledTasks).observeJob(updated, enabled)).performAs(actor);
});

export const ConfirmScheduledTaskDeletion = () => Interaction.where('#actor verifies the UI-deleted exact Cron ID is absent', async actor => {
  await notes().set('scheduledTaskDeleted', await actor.abilityTo(ScheduledTasks).confirmDeleted()).performAs(actor);
});

export const FindScheduledTaskCleanupTarget = () => Interaction.where('#actor reads only settled exact UUID ownership for UI cleanup', async actor => {
  const target = await actor.abilityTo(ScheduledTasks).cleanupTarget();
  await notes().set('scheduledTaskCleanupTarget', Boolean(target)).performAs(actor);
  if (target) await notes().set('scheduledTaskOwned', target).performAs(actor);
});

export const ReadScheduledTaskRoute = (kind: 'entry' | 'legacy') => Interaction.where('#actor reads the current task-center route', async actor => {
  await notes().set(kind === 'entry' ? 'scheduledTaskEntryRoute' : 'scheduledTaskLegacyRoute', actor.abilityTo(ScheduledTasks).route()).performAs(actor);
});

export const VisitLegacyCronRoute = () => Interaction.where('#actor visits the retained public Cron route', async actor => {
  await actor.abilityTo(ScheduledTasks).visitLegacyRoute();
});

export const SendMalformedScheduledTaskTrigger = () => Interaction.where('#actor submits an invalid trigger rejected before native execution', async actor => {
  await notes().set('scheduledTaskRejection', await actor.abilityTo(ScheduledTasks).rejectMalformedTrigger()).performAs(actor);
});

export const RequireScheduledExecutionPrerequisites = () => Interaction.where('#actor checks existing public runtime and model readiness without configuring either', async actor => {
  await actor.abilityTo(ScheduledTasks).requirePublicExecutionPrerequisites();
});

export const ArmScheduledTaskTrigger = () => Interaction.where('#actor fences its sole manual trigger after proving no prior call exists', async actor => {
  await actor.abilityTo(ScheduledTasks).armTrigger();
});

export const ObserveScheduledTaskExecution = () => Interaction.where('#actor observes the same trigger call and correlated native run reaching success', async actor => {
  await notes().set('scheduledTaskExecution', await actor.abilityTo(ScheduledTasks).observeNativeCompletion()).performAs(actor);
});
