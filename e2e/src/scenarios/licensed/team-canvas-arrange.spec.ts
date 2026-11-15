import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamArrangement, ReleaseOwnedTeamArrangement } from '../../tasks/team-canvas-arrange.task.js';
import { ReconcileOwnedTeamEdgeLifecycle } from '../../tasks/team-edge-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('整理自有连线图后真实保存布局，切换任务再返回仍保留位置，最后删除自有团队恢复原现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-canvas-arrange'), ExerciseOwnedTeamArrangement());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamEdgeLifecycle(), ReleaseOwnedTeamArrangement(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team arrangement failed; the original and independent cleanup failures are retained');
});
