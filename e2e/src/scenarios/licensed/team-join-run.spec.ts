import { test } from '../../fixtures/serenity.js';
import { ReconcileOwnedTeamHumanApproval } from '../../tasks/team-human-approve.task.js';
import { ExerciseOwnedTeamJoinRun } from '../../tasks/team-join-run.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('汇合等待Start与人工批准两路输入，缺少批准时不推进，原审批完成后输出joined并结束且恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-join-run'), ExerciseOwnedTeamJoinRun());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamHumanApproval(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team Join execution failed; the original and independent cleanup failures are retained');
});
