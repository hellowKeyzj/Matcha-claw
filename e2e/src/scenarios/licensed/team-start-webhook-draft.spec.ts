import { test } from '../../fixtures/serenity.js';
import { DismissOwnedTeamNodeDraft } from '../../tasks/team-node-draft.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';
import { ExerciseOwnedTeamStartWebhookDraft } from '../../tasks/team-start-webhook-draft.task.js';

test('起始节点 Webhook 路径与公网地址只作预览，无效保存被拒绝，取消重开恢复手动触发且不注册入口', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-start-webhook-draft'), ExerciseOwnedTeamStartWebhookDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedTeamNodeDraft(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team Start Webhook draft failed; the original and independent cleanup failures are retained');
});
