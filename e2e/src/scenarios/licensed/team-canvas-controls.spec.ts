import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamCanvas } from '../../tasks/team-canvas-controls.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('真实团队画布缩放与百分比一致，适应视图恢复比例，选择和平移工具切换不修改原生图与任务，最终仅清理自有团队', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-canvas-controls'), ExerciseOwnedTeamCanvas());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team canvas controls failed; the original and independent cleanup failures are retained');
});
