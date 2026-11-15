import { test } from '../../fixtures/serenity.js';
import { ExerciseTeamSearchControls, OpenTeamSearchControls, RestoreTeamSearchControls, ReturnFromTeamSearchControls } from '../../tasks/team-search-controls.task.js';

test('团队会话搜索支持打开、输入、清空、Escape 与重开，保留原会话、团队目录和分组状态', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenTeamSearchControls(), ExerciseTeamSearchControls());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreTeamSearchControls(), ReturnFromTeamSearchControls()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team search controls failed; the original and restoration failures are retained');
});
