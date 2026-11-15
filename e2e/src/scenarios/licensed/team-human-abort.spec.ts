import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamHumanAbort, ReconcileOwnedTeamHumanApproval } from '../../tasks/team-human-approve.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('人工决策真实待审批后中止该决定，备注与中止记录保留，原执行仅沿aborted分支完成并恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-human-abort'), ExerciseOwnedTeamHumanAbort());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamHumanApproval(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team human abort failed; the original and independent cleanup failures are retained');
});
