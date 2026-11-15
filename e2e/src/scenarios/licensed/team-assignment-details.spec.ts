import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamAssignmentDetails, ReconcileOwnedTeamAssignmentLifecycle } from '../../tasks/team-assignment-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('已保存工作与审核节点的产物、输入、原始待开始执行和空审核逐项匹配原生事实，切页不丢正文、不执行且恢复双运行现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-assignment-details'), ExerciseOwnedTeamAssignmentDetails());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamAssignmentLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Assignment details or independent cleanup failed; all original failures are retained');
});
