import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamGraphYamlRejection, ReconcileOwnedTeamGraphYamlRejection } from '../../tasks/team-graph-yaml-rejection.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('运行图正常选择不支持版本和另一运行YAML均明确拒绝，双运行完整原图及执行不变，刷新后恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-graph-yaml-rejection'), ExerciseOwnedTeamGraphYamlRejection());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamGraphYamlRejection(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Rejected Team YAML or independent cleanup failed; all original failures are retained');
});
