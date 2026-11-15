import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamEndLifecycle, ReconcileOwnedTeamEndLifecycle } from '../../tasks/team-end-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('结束节点正常保存后可重开，精确原生创建和删除调用成功且完整图恢复', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-end-lifecycle'), ExerciseOwnedTeamEndLifecycle());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamEndLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team End lifecycle failed; the original and independent cleanup failures are retained');
});
