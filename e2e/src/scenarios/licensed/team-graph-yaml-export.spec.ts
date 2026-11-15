import { test } from '../../fixtures/serenity.js';
import { ReconcileOwnedTeamEdgeLifecycle } from '../../tasks/team-edge-lifecycle.task.js';
import { ExerciseOwnedTeamGraphYamlExport } from '../../tasks/team-graph-yaml-export.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('运行图正常导出真实UTF-8 YAML，完整身份、中文节点与连线保持，导出不改原生图或另一运行并恢复现场', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-graph-yaml-export'), ExerciseOwnedTeamGraphYamlExport());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamEdgeLifecycle(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team graph YAML export failed; the original and independent cleanup failures are retained');
});
