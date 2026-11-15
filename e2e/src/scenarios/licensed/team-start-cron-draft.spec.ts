import { test } from '../../fixtures/serenity.js';
import { DismissOwnedTeamNodeDraft } from '../../tasks/team-node-draft.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';
import { ExerciseOwnedTeamStartCronDraft } from '../../tasks/team-start-cron-draft.task.js';

test('起始节点定时配置预览预设和自定义表达式，无效分钟保存被拒绝，取消重开仍为原生手动触发且不创建定时任务', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-start-cron-draft'), ExerciseOwnedTeamStartCronDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedTeamNodeDraft(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team Start Cron draft failed; the original and independent cleanup failures are retained');
});
