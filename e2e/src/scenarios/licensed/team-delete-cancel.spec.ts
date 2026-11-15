import { test } from '../../fixtures/serenity.js';
import { CancelOwnedTeamDeletion, CreateSearchTeamAndRuns, DeleteSearchTeam, DismissOwnedTeamDeleteCancellation, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('团队删除确认默认聚焦取消，取消按钮与 Escape 均不提交删除或改变两个原生任务，最终仅清理自有团队并恢复原界面', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-delete-cancel'), CancelOwnedTeamDeletion());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedTeamDeleteCancellation(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team deletion cancellation failed; the original and independent cleanup failures are retained');
});
