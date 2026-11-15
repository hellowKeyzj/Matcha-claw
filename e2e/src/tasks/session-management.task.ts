import { Ensure, equals, includes } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Click, Enter, Hover, Navigate, Press, isActive, isEnabled } from '@serenity-js/web';
import {
  ConfirmMatchaSessionRename, ConfirmMatchaSessionUiDeletion, LocateMatchaHistorySession,
  PrepareMatchaSessionRename, PrepareMatchaSessionUiDeletion,
} from '../interactions/matcha-history.interaction.js';
import { MatchaHistoryPage } from '../pages/matcha-history.page.js';
import { SessionCancellationPage } from '../pages/session-cancellation.page.js';
import {
  MatchaHistoryAgentSelector, MatchaHistoryRenamedSelector, MatchaHistoryRenamedTitle, MatchaHistoryRenameInput,
  MatchaHistorySessionIsSelected, MatchaHistorySessionSelector, MatchaHistorySessionTitle,
} from '../questions/matcha-history.question.js';
import { SessionCancellationInput, SessionCancellationTitle } from '../questions/session-cancellation.question.js';
import { EnterChat } from './chat.task.js';
import { OpenMatchaHistory } from './matcha-history.task.js';

const OpenOwnedSessionActions = () => Task.where('#actor opens only the confirmed owned Matcha session actions',
  LocateMatchaHistorySession(),
  Ensure.that(MatchaHistorySessionIsSelected(), equals('true')),
  Hover.over(MatchaHistoryPage.session(MatchaHistoryAgentSelector(), MatchaHistorySessionSelector())),
  Click.on(MatchaHistoryPage.actions(MatchaHistoryAgentSelector(), MatchaHistorySessionSelector())),
  Wait.until(SessionCancellationPage.menus.count(), equals(1)),
);

export const RenameOwnedMatchaSession = () => Task.where('#actor saves one trimmed title through the owned session menu and verifies native persistence without changing history',
  OpenMatchaHistory(), OpenOwnedSessionActions(), Click.on(SessionCancellationPage.rename),
  Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
  Ensure.that(SessionCancellationInput(), equals(MatchaHistorySessionTitle())),
  Ensure.that(SessionCancellationPage.input, isActive()),
  Enter.theValue(MatchaHistoryRenameInput()).into(SessionCancellationPage.input),
  Ensure.that(SessionCancellationPage.save, isEnabled()),
  PrepareMatchaSessionRename(), Click.on(SessionCancellationPage.save),
  Wait.until(SessionCancellationPage.dialogs.count(), equals(0)),
  ConfirmMatchaSessionRename('saved'), LocateMatchaHistorySession(),
  Wait.until(MatchaHistorySessionTitle(), equals(MatchaHistoryRenamedTitle())),
  Ensure.that(MatchaHistorySessionIsSelected(), equals('true')),
);

export const ReloadRenamedMatchaSession = () => Task.where('#actor reloads only the Renderer and reopens the same native identity with its persisted renamed title and unchanged messages',
  Navigate.reloadPage(), EnterChat(), OpenMatchaHistory(), ConfirmMatchaSessionRename('reloaded'),
  Ensure.that(MatchaHistorySessionTitle(), equals(MatchaHistoryRenamedTitle())),
  OpenOwnedSessionActions(), Click.on(SessionCancellationPage.rename),
  Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
  Ensure.that(SessionCancellationInput(), equals(MatchaHistoryRenamedTitle())),
  Click.on(SessionCancellationPage.cancel), Wait.until(SessionCancellationPage.dialogs.count(), equals(0)),
);

export const DeleteRenamedMatchaSession = () => Task.where('#actor confirms the application deletion for only its reloaded owned renamed session and verifies native absence',
  OpenOwnedSessionActions(), Click.on(SessionCancellationPage.delete),
  Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
  Ensure.that(SessionCancellationTitle(), includes(MatchaHistoryRenamedTitle())),
  Ensure.that(SessionCancellationPage.cancel, isActive()),
  Ensure.that(SessionCancellationPage.alerts.count(), equals(0)),
  Ensure.that(SessionCancellationPage.confirmDelete, isEnabled()),
  PrepareMatchaSessionUiDeletion(), Click.on(SessionCancellationPage.confirmDelete),
  Wait.until(SessionCancellationPage.dialogs.count(), equals(0)), ConfirmMatchaSessionUiDeletion(),
  Wait.until(MatchaHistoryPage.session(MatchaHistoryAgentSelector(), MatchaHistoryRenamedSelector()).isPresent(), equals(false)),
);

export const DismissSessionManagementPopup = () => Task.where('#actor independently dismisses only its current rename or delete dialog and action menu before resource cleanup',
  Check.whether(SessionCancellationPage.dialogs.count(), equals(0)).andIfSo().otherwise(
    Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
    Wait.until(SessionCancellationPage.pendingDialogs.count(), equals(0)),
    Check.whether(SessionCancellationPage.dialogs.count(), equals(0)).andIfSo().otherwise(
      Click.on(SessionCancellationPage.cancel), Wait.until(SessionCancellationPage.dialogs.count(), equals(0)),
    ),
  ),
  Check.whether(SessionCancellationPage.menus.count(), equals(0)).andIfSo().otherwise(
    Press.the('Escape'), Wait.until(SessionCancellationPage.menus.count(), equals(0)),
  ),
);
