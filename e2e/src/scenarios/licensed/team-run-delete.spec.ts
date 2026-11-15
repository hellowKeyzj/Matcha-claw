import { test } from '../../fixtures/serenity.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, DismissOwnedRunDeletion, ExerciseOwnedTeamRunDeletion, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('只删除当前自有运行及其原生会话，同团队另一运行原图与会话完整保留并可重新打开，随后恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-run-delete'), ExerciseOwnedTeamRunDeletion());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedRunDeletion(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Single Team Run deletion failed; the original and independent cleanup failures are retained');
});
