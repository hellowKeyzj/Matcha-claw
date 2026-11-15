import { Question, notes } from '@serenity-js/core';
import { DashboardSessionDetailObservation } from './usage-history.question.js';

const usageNotes = () => notes<{
  usageDetailIdentity: { sessionId: string; agentId: string };
  unavailableDetail: Awaited<ReturnType<ReturnType<typeof DashboardSessionDetailObservation>['answeredBy']>>;
}>();
export const DashboardDetailIdentity = () => usageNotes().get('usageDetailIdentity');
export const DashboardUnavailableDetail = () => usageNotes().get('unavailableDetail');
export const SaveDashboardUnavailableDetail = () => usageNotes().set('unavailableDetail', DashboardSessionDetailObservation(0));
export const DashboardDetailIsUnavailable = (sessionId: string) => Question.about('only the selected older OpenClaw session detail reports an error', async actor => {
  const view = await actor.answer(DashboardUnavailableDetail());
  return view.row.includes(sessionId) && view.sections === 1 && view.expandedButtons === 1 && view.errors === 1
    && view.loading === 0 && view.points.length === 0 && view.text.length === 1
    && /^(加载 session 明细失败|Failed to load session details): OpenClaw usage history is unavailable$/.test(view.text[0]);
});
