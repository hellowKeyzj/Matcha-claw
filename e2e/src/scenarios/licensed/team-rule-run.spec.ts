import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamRuleRun, ReconcileOwnedTeamRuleRun } from '../../tasks/team-rule-run.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('真实激活全部上游完成规则，启动后输出通过且原生尝试真实完成，再删除自有团队恢复原现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-rule-run'), ExerciseOwnedTeamRuleRun());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamRuleRun(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team rule execution failed; the original and independent cleanup failures are retained');
});
