import { test } from '../../fixtures/serenity.js';
import {
  ConfirmTeamMemberDraftRestored, ExerciseTeamMemberDraft, OpenTeamMemberDraft, RestoreTeamBoundarySidebar,
  RestoreTeamMemberDraftDialog, RestoreTeamMemberDraftFields,
} from '../../tasks/team-boundaries.task.js';

test('手动组队按两种运行时的真实 Agent 目录选择成员，只保留一位队长，移除后自动交接，取消不创建团队', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenTeamMemberDraft(), ExerciseTeamMemberDraft());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreTeamMemberDraftFields(), RestoreTeamMemberDraftDialog(), ConfirmTeamMemberDraftRestored(), RestoreTeamBoundarySidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Team member draft failed; original and independent cleanup failures are retained');
});
