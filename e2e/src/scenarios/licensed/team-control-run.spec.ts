import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamControlRun, ReconcileOwnedTeamControlRun } from '../../tasks/team-control-run.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('纯起始到结束图正常启动一次，两节点和任务真实完成且无模型派发，再删除自有团队恢复原现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-control-run'), ExerciseOwnedTeamControlRun());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamControlRun(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team control Run failed; the original and independent cleanup failures are retained');
});
