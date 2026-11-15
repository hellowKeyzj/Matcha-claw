import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamCanvasDirection } from '../../tasks/team-canvas-direction.task.js';
import { ReconcileOwnedTeamEndLifecycle } from '../../tasks/team-end-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('真实双节点画布切换横纵方向，坐标投影与端口一致且不改原生布局，最终删除自有节点恢复完整图及现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-canvas-direction'), ExerciseOwnedTeamCanvasDirection());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamEndLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team canvas direction failed; the original and independent cleanup failures are retained');
});
