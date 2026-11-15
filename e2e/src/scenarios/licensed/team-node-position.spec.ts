import { test } from '../../fixtures/serenity.js';
import { ReconcileOwnedTeamEndLifecycle } from '../../tasks/team-end-lifecycle.task.js';
import { ExerciseOwnedTeamNodePosition } from '../../tasks/team-node-position.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('拖动自有结束节点真实保存位置，反向拖回恢复原坐标，再正常删除恢复完整图和会话现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-node-position'), ExerciseOwnedTeamNodePosition());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamEndLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Owned node position failed; the original and independent cleanup failures are retained');
});
