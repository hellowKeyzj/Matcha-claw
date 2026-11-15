import { Duration, Interaction, Wait, notes } from '@serenity-js/core';
import type { Answerable } from '@serenity-js/core';
import { Attribute } from '@serenity-js/web';
import { UsageHistory } from '../abilities/usage-history.ability.js';
import { UsageHistoryPage } from '../pages/usage-history.page.js';

export const ObserveDashboardResponses = () => Interaction.where('#actor observes original page usage Promise responses without replacing the return value or replaying requests', async actor => {
  await actor.abilityTo(UsageHistory).observePageResponses();
});
export const StopDashboardResponseObservation = () => Interaction.where('#actor preserves original usage responses and detaches its owned debugger', async actor => {
  await actor.abilityTo(UsageHistory).stopPageResponseObservation();
});

export const PrepareDashboardSessionDetail = (index: number) => Interaction.where('#actor binds the exact existing returned session row before expanding its details', async actor => {
  await notes().set('usageDetailIdentity', actor.abilityTo(UsageHistory).prepareDetail(index)).performAs(actor);
});
export const ReadDashboardSessionDetail = () => Interaction.where('#actor reads the exact selected session native timeseries without replacing the UI request', async actor => {
  await actor.abilityTo(UsageHistory).readDetail();
});
export const RecordDashboardSessionDetail = (phase: 'opened' | 'reopened' | 'collapsed') => Interaction.where(`#actor independently verifies ${phase} session usage detail`, async actor => {
  const ui = await actor.answer(notes<{ usageDetailUi: Parameters<UsageHistory['observeDetail']>[1] }>().get('usageDetailUi'));
  await actor.abilityTo(UsageHistory).observeDetail(phase, ui);
});

export const PrepareDashboardUsage = () => Interaction.where('#actor binds both ready public usage endpoints and remembers the original selected runtime', async actor => {
  const name = await actor.answer(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime));
  if (!name) throw new Error('Dashboard requires an explicit selected runtime');
  const runtimes = await actor.abilityTo(UsageHistory).prepare(name);
  await notes().set('usageHistoryRuntimes', runtimes).performAs(actor);
});
export const ReadPublicDashboardUsage = () => Interaction.where('#actor reads the complete selected runtime usage and coverage through the public contract', async actor => {
  const name = await actor.answer(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime));
  if (!name) throw new Error('Dashboard requires an explicit selected runtime');
  const projection = await actor.abilityTo(UsageHistory).readHistory(name);
  await notes().set('usageHistoryProjection', projection).performAs(actor);
});
export const ReconcileDashboardUsage = (matches: Answerable<boolean>, observation: Answerable<unknown>, expected: { window: string; group: string; page: number }) => Interaction.where('#actor re-reads only native usage within the original 45-second exact UI comparison budget', async actor => {
  const deadline = Date.now() + 45_000;
  let firstMismatchRecorded = false;
  let lastObservation: unknown;
  do {
    const name = await actor.answer(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime));
    if (!name) throw new Error('Dashboard requires an explicit selected runtime');
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const projection = await actor.abilityTo(UsageHistory).readHistory(name, Math.min(30_000, remaining));
    await notes().set('usageHistoryProjection', projection).performAs(actor);
    const matched = await actor.answer(matches);
    if (matched && Date.now() <= deadline) return;
    lastObservation = await actor.answer(observation);
    if (!firstMismatchRecorded) {
      try { await actor.abilityTo(UsageHistory).recordMismatch('first', expected, lastObservation); }
      catch (error) { throw new AggregateError([new Error('Dashboard did not match the exact native usage projection'), error], 'Usage mismatch and evidence failure are both retained'); }
      firstMismatchRecorded = true;
    }
    const pause = Math.min(200, deadline - Date.now());
    if (pause > 0) await Wait.for(Duration.ofMilliseconds(pause)).performAs(actor);
  } while (Date.now() < deadline);
  const failure = new Error('Dashboard did not exactly match current native entries and coverage within the original 45000ms budget');
  if (lastObservation !== undefined) {
    try { await actor.abilityTo(UsageHistory).recordMismatch('deadline', expected, lastObservation); }
    catch (error) { throw new AggregateError([failure, error], 'Usage comparison failed; terminal evidence failure retains the original mismatch'); }
  }
  throw failure;
});
export const RecordDashboardUsage = () => Interaction.where('#actor records the complete native snapshot and corresponding Dashboard UI observation', async actor => {
  const observation = await actor.answer(notes().get('usageHistoryUi'));
  await actor.abilityTo(UsageHistory).recordObservation(observation);
});
