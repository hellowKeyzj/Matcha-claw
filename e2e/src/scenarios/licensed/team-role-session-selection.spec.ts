import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamRoleSessionSelection, ReconcileOwnedTeamAssignmentLifecycle } from '../../tasks/team-assignment-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('已保存工作多会话空选择拒存，显式切回默认会话后保存重开准确，原会话与执行身份保持且完整清理自有现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-role-session-selection'), ExerciseOwnedTeamRoleSessionSelection());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamAssignmentLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Role-session selection or independent cleanup failed; all original failures are retained');
});
