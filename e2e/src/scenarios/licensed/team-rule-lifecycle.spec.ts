import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamRuleLifecycle, ReconcileOwnedTeamRuleLifecycle } from '../../tasks/team-rule-lifecycle.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('规则节点显式选择后真实保存，重开修改规则并持久保留，正常删除恢复完整原图和会话现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-rule-lifecycle'), ExerciseOwnedTeamRuleLifecycle());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamRuleLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Rule node lifecycle failed; the original and independent cleanup failures are retained');
});
