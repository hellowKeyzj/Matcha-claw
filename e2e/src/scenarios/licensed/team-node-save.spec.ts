import { test } from '../../fixtures/serenity.js';
import { ExerciseOwnedTeamNodeSave, ReconcileOwnedTeamNodeSave } from '../../tasks/team-node-save.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('起始节点标题经正常保存落到原生图，重开保留新值，再正常保存恢复原值且只清理自有团队', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-node-save'), ExerciseOwnedTeamNodeSave());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ReconcileOwnedTeamNodeSave(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team node save failed; the original and independent cleanup failures are retained');
});
