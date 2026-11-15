import { test } from '../../fixtures/serenity.js';
import { ReconcileOwnedTeamControlRun } from '../../tasks/team-control-run.task.js';
import { ExerciseOwnedTeamCronRun } from '../../tasks/team-start-cron-run.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('起始节点保存每分钟Cron后只启动一次，真实到点产生新执行批次并完成开始到结束，随后删除自有团队解除触发', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-start-cron-run'), ExerciseOwnedTeamCronRun());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamControlRun(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team timed Cron execution failed; the original and independent cleanup failures are retained');
});
