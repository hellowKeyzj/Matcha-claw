import { Question, notes } from '@serenity-js/core';
import { Attribute, Selected, Text } from '@serenity-js/web';
import { CallLogPage } from '../pages/call-log.page.js';

export type CallLogFilters = { moduleValue: string; status: string };
export const CallLogOriginalFilters = () => notes<{ callLogOriginal: CallLogFilters }>().get('callLogOriginal');
export const CallLogOriginalWasSaved = () => notes().has('callLogOriginal');
export const CallLogCurrentFilters = () => Question.about('the selected Call Log module and status', async actor => ({
  moduleValue: await actor.answer(Selected.valueOf(CallLogPage.moduleFilter)), status: await actor.answer(Selected.valueOf(CallLogPage.status)),
}));
export const CallLogDetail = () => Question.about('the opened call identity, business result and chronological statuses', async actor => ({
  callId: await actor.answer(Text.of(CallLogPage.callId)), title: await actor.answer(Text.of(CallLogPage.dialogTitle)),
  results: await actor.answer(Text.ofAll(CallLogPage.result.values)), resultTerms: await actor.answer(Text.ofAll(CallLogPage.result.terms)),
  technical: await actor.answer(Text.ofAll(CallLogPage.technicalFields.values)), technicalTerms: await actor.answer(Text.ofAll(CallLogPage.technicalFields.terms)),
  statuses: await actor.answer(Text.ofAll(CallLogPage.historyStatuses)),
  changeTerms: await actor.answer(Text.ofAll(CallLogPage.lastChange.terms)), changes: await actor.answer(Text.ofAll(CallLogPage.lastChange.values)),
  times: await actor.answer(CallLogPage.historyTimes.eachMappedTo(Attribute.called('datetime'))),
  errors: await actor.answer(Text.ofAll(CallLogPage.detailErrors)),
}));
