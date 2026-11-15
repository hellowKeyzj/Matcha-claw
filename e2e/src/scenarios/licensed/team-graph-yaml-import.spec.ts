import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamGraphYamlImport, ReconcileOwnedTeamGraphYamlImport } from '../../tasks/team-graph-yaml-import.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('运行图正常选择UTF-8 YAML文件导入，完整图与替换执行身份准确、另一运行不变，再正常导入恢复原图及现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-graph-yaml-import'), ExerciseOwnedTeamGraphYamlImport());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamGraphYamlImport(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team graph YAML import failed; the original and independent cleanup failures are retained');
});
