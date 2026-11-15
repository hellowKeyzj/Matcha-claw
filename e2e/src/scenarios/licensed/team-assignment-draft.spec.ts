import { test } from '../../fixtures/serenity.js';
import { DismissOwnedTeamAssignmentDraft, ExerciseOwnedTeamAssignmentDraft } from '../../tasks/team-assignment-draft.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('工作与审核节点草稿保留多行正文及默认成员会话，展开收起、缺成员保存拒绝、取消与Escape均不改双运行', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-assignment-draft'), ExerciseOwnedTeamAssignmentDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedTeamAssignmentDraft(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Assignment draft or independent cleanup failed; all original failures are retained');
});
