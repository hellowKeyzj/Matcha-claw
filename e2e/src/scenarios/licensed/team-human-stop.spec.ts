import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamHumanStop, ReconcileOwnedTeamHumanApproval } from '../../tasks/team-human-approve.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('待审批时正常停止原运行，同attempt取消、原审批因运行取消只读留存且End不执行并恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-human-stop'), ExerciseOwnedTeamHumanStop());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamHumanApproval(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team waiting Human Run stop failed; the original and independent cleanup failures are retained');
});
