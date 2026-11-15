import { test } from '../../fixtures/serenity.js';
import { DismissOwnedTeamNodeDraft, ExerciseOwnedTeamNodeDraft } from '../../tasks/team-node-draft.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('起始节点配置修改仅留草稿，展开收起保持输入，取消重开恢复原生标题，Escape 关闭后精确清理自有团队', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-node-draft'), ExerciseOwnedTeamNodeDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedTeamNodeDraft(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team node draft failed; the original and independent cleanup failures are retained');
});
