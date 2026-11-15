import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamRoleSession, ReconcileOwnedTeamAssignmentLifecycle } from '../../tasks/team-assignment-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('工作草稿新建原生会话后准确绑定、保存重开与编辑保持，删除自有团队同时清理新增会话且恢复双运行现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-role-session'), ExerciseOwnedTeamRoleSession());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamAssignmentLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Role-session creation or independent cleanup failed; all original failures are retained');
});
