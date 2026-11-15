import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamStartCronSave, ReconcileOwnedTeamStartCronSave } from '../../tasks/team-start-cron-save.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('起始节点自定义Cron真实保存并重开保留，原尝试转为待触发，再保存恢复手动与原图且不启动Run', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-start-cron-save'), ExerciseOwnedTeamStartCronSave());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamStartCronSave(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team Cron save failed; the original and independent cleanup failures are retained');
});
