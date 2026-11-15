import { test } from '../../fixtures/serenity.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, ExerciseTeamRunSearch, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('团队搜索按真实任务标签筛选并保持任务编号降序，清空恢复分组，打开精确运行后仅清理自有团队与两个原生会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns(), ExerciseTeamRunSearch());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team Run search failed; the original and all independent cleanup failures are retained');
});
