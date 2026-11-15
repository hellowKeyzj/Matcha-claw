import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamEdgeLifecycle, ReconcileOwnedTeamEdgeLifecycle } from '../../tasks/team-edge-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('起始到结束的连线明确选择推进方式后保存，重开与同次原生事实一致，删除连线和节点后完整图恢复', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-edge-lifecycle'), ExerciseOwnedTeamEdgeLifecycle());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamEdgeLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team connection lifecycle failed; the original and independent cleanup failures are retained');
});
