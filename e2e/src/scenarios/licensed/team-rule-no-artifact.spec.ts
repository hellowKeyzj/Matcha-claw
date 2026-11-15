import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamRuleWithoutArtifact, ReconcileOwnedTeamRuleRun } from '../../tasks/team-rule-run.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('规则没有上游产物引用时真实输出检查未通过，经失败分支到结束节点，执行记录仍为完成并恢复原现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-rule-no-artifact'), ExerciseOwnedTeamRuleWithoutArtifact());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamRuleRun(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team missing-artifact rule failed; the original and independent cleanup failures are retained');
});
