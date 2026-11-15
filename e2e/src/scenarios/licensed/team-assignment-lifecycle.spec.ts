import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamAssignmentLifecycle, ReconcileOwnedTeamAssignmentLifecycle } from '../../tasks/team-assignment-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('工作与审核节点正常保存多行分工和原会话，重开编辑读回、清除可选产物并删除节点后保留准确原生历史及双运行现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-assignment-lifecycle'), ExerciseOwnedTeamAssignmentLifecycle());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamAssignmentLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Assignment lifecycle or independent cleanup failed; all original failures are retained');
});
