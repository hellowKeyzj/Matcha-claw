import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamEdgeEdit } from '../../tasks/team-edge-edit.task.js';
import { ReconcileOwnedTeamEdgeLifecycle } from '../../tasks/team-edge-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('连线修改经取消和 Escape 不落库，保存推进及上游传递后重开保留，再正常恢复原值和完整图', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-edge-edit'), ExerciseOwnedTeamEdgeEdit());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamEdgeLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team connection edit failed; the original and independent cleanup failures are retained');
});
