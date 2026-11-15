import { test } from '../../fixtures/serenity.js';
import { DismissOwnedTeamNodeDraft } from '../../tasks/team-node-draft.task.js';
import { ExerciseOwnedTeamRuleDraft } from '../../tasks/team-rule-draft.task.js';
import { CreateSearchTeamAndRuns, DeleteSearchTeam, RestoreSearchTeamDraft, ReturnFromTeamRunSearch } from '../../tasks/team-run-search.task.js';

test('节点面板完整展示七类入口，规则检查缺规则拒绝保存，四种规则切换正确且取消重开不改变原生图', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(CreateSearchTeamAndRuns('team-rule-draft'), ExerciseOwnedTeamRuleDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissOwnedTeamNodeDraft(), DeleteSearchTeam(), RestoreSearchTeamDraft(), ReturnFromTeamRunSearch()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team rule draft failed; the original and independent cleanup failures are retained');
});
