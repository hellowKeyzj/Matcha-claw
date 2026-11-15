import { test } from '../../fixtures/serenity.js';
import { ReconcileOwnedTeamHumanApproval } from '../../tasks/team-human-approve.task.js';
import { ExerciseOwnedTeamJoinDetails } from '../../tasks/team-join-run.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('已完成汇合的产物分支与展开执行记录匹配原attempt，查看不改变两路gate、审批或原生事实并恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-join-details'), ExerciseOwnedTeamJoinDetails());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamHumanApproval(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team Join details failed; the original and independent cleanup failures are retained');
});
