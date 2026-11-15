import { equals } from '@serenity-js/assertions';
import { Duration, Interaction, Question, Wait, notes } from '@serenity-js/core';
import { Click, isActive } from '@serenity-js/web';
import { CallLog } from '../abilities/call-log.ability.js';
import { CallLogPage } from '../pages/call-log.page.js';

export const PrepareCallLog = () => Interaction.where('#actor reads labels for the actual Call Log locale', actor => actor.abilityTo(CallLog).prepare());
export const RefreshCallLog = () => Interaction.where('#actor uses manual refresh and observes the page’s new public list response', async actor => {
  const calls = actor.abilityTo(CallLog);
  await Wait.upTo(Duration.ofSeconds(5)).until(
    Question.about('the previous page response is outside the telemetry sampling window', () => calls.refreshCanBeObserved()), equals(true),
  ).performAs(actor);
  calls.markRefresh();
  await Click.on(CallLogPage.refresh).performAs(actor);
  await Wait.upTo(Duration.ofSeconds(5)).until(
    Question.about('the renderer logged success for a new Call Log list request', () => calls.refreshWasRead()), equals(true),
  ).performAs(actor);
});
export const ObserveCallLogList = (phase: string, moduleValue: string, status: string, page: number) => Interaction.where(`#actor compares the ${phase} Call Log page to an independent native list read`, async actor => {
  const row = await actor.abilityTo(CallLog).observeList(phase, { moduleValue, status }, page, CallLogPage.tableSelector);
  if (row !== undefined) await notes().set('callLogTargetRow', row).performAs(actor);
});
export const OpenCallLogDetail = () => Interaction.where('#actor opens the exact native diagnostic row', async actor => {
  const row = await actor.answer(notes<{ callLogTargetRow: number }>().get('callLogTargetRow'));
  await Click.on(CallLogPage.action(row)).performAs(actor);
});
export const ObserveCallLogDetail = () => Interaction.where('#actor verifies the selected call and history against independent native reads', async actor => {
  await actor.abilityTo(CallLog).observeDetail(await actor.answer(notes<{ callLogDetail: Parameters<CallLog['observeDetail']>[0] }>().get('callLogDetail')));
});
export const ObserveCallLogClosed = () => Interaction.where('#actor verifies the real sheet was removed and focus restored', async actor => {
  const row = await actor.answer(notes<{ callLogTargetRow: number }>().get('callLogTargetRow'));
  const action = CallLogPage.action(row);
  await Wait.upTo(Duration.ofSeconds(5)).until(action, isActive()).performAs(actor);
  await actor.abilityTo(CallLog).observeClosed(await actor.answer(action.isActive()), await actor.answer(CallLogPage.dialogs.count()));
});
