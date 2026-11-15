import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamHumanNodeApproval, ReconcileOwnedTeamHumanApproval } from '../../tasks/team-human-approve.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('从人工节点审核页填写备注并批准原待审批一次，同一审批与attempt完成且记录保留，恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-human-node-approval'), ExerciseOwnedTeamHumanNodeApproval());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamHumanApproval(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team node approval failed; the original and independent cleanup failures are retained');
});
