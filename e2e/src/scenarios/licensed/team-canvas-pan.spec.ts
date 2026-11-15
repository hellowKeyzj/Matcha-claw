import { test } from '../../fixtures/serenity.js';
import { PanOwnedTeamCanvas } from '../../tasks/team-canvas-controls.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('真实鼠标平移团队画布改变节点屏幕位置但不编辑原生图，反向拖动和适应视图恢复，最终仅清理自有团队', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-canvas-pan'), PanOwnedTeamCanvas());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team canvas panning failed; the original and independent cleanup failures are retained');
});
