import { test } from '../../fixtures/serenity.js';
import { ReconcileOwnedTeamHumanApproval } from '../../tasks/team-human-approve.task.js';
import { ExerciseOwnedTeamJoinInputAndReview } from '../../tasks/team-join-run.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('已完成汇合输入准确列出两路来源，审核页为空且不串入Human审批，查看不改原生事实并恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-join-input-review'), ExerciseOwnedTeamJoinInputAndReview());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamHumanApproval(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team Join input and review failed; the original and independent cleanup failures are retained');
});
