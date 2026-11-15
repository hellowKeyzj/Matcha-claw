import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import {
  MatchaHistoryAssistantText, MatchaHistoryCleanupState, MatchaHistoryMarker, MatchaHistoryPrompt,
  MatchaHistoryTurnCompleted, MatchaHistoryUserText, MatchaPublicHistoryWasVerified,
} from '../../questions/matcha-history.question.js';
import {
  CleanUpMatchaHistory, ClearOwnedMatchaHistoryPrompt, PrepareMatchaHistory, ReadMatchaHistory,
  RestoreMatchaHistoryJourney, RestoreMatchaHistorySidebar, RunMatchaHistoryTurn, StartMatchaHistoryDraft,
} from '../../tasks/matcha-history.task.js';
import {
  DeleteRenamedMatchaSession, DismissSessionManagementPopup, ReloadRenamedMatchaSession, RenameOwnedMatchaSession,
} from '../../tasks/session-management.task.js';

test('新建 Matcha 会话可从应用内改名，标题与原消息重载后保留，再精确确认删除且不影响其他会话', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      PrepareMatchaHistory(), StartMatchaHistoryDraft(), RunMatchaHistoryTurn(),
      Ensure.that(MatchaHistoryTurnCompleted(), equals(true)),
      ReadMatchaHistory(), Ensure.that(MatchaPublicHistoryWasVerified(), equals(true)),
      RenameOwnedMatchaSession(), ReloadRenamedMatchaSession(),
      Ensure.that(MatchaHistoryUserText(), equals(MatchaHistoryPrompt())),
      Ensure.that(MatchaHistoryAssistantText(), equals(MatchaHistoryMarker())),
      DeleteRenamedMatchaSession(),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissSessionManagementPopup(), ClearOwnedMatchaHistoryPrompt(), CleanUpMatchaHistory(),
      Ensure.that(MatchaHistoryCleanupState(), equals('deleted')), RestoreMatchaHistoryJourney(), RestoreMatchaHistorySidebar()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Owned session management failed; the original and every independent cleanup failure are retained');
});
