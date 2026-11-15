import { test } from '../../fixtures/serenity.js';
import { DismissOwnedTeamNodeDetails, ExerciseOwnedTeamNodeDetails } from '../../tasks/team-node-details.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('未启动起始节点的详情与原生事实一致，执行页显示初始就绪记录，切换保留草稿且取消重开恢复原值', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-node-details'), ExerciseOwnedTeamNodeDetails());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedTeamNodeDetails(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team node details failed; the original and independent cleanup failures are retained');
});
