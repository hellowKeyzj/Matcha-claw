import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamHumanApproval, ReconcileOwnedTeamHumanApproval } from '../../tasks/team-human-approve.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('人工决策真实等待审批，正常填写备注并批准后同一审批与执行完成，开始到结束无模型派发并恢复原现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-human-approve'), ExerciseOwnedTeamHumanApproval());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamHumanApproval(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team human approval failed; the original and independent cleanup failures are retained');
});
