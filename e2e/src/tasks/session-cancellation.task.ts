import { Ensure, equals, includes, not } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Clear, Click, Enter, Hover, Press, isActive, isEnabled, isVisible } from '@serenity-js/web';
import { PrepareSessionCancellation, RememberSessionBatchCancellation, ConfirmSessionBatchCancellation } from '../interactions/session-cancellation.interaction.js';
import { ObserveSessionSearch } from '../interactions/session-search.interaction.js';
import { ObserveEmptyMatchaSessionGroup } from '../interactions/subagents.interaction.js';
import { SessionCancellationPage } from '../pages/session-cancellation.page.js';
import { SessionSearchPage } from '../pages/session-search.page.js';
import {
  OwnedEmptyMatchaGroup, SessionBatchCancellationCount, SessionBatchCancellationWasPrepared, SessionBatchDescriptionCount, SessionBatchMenuCount,
  SessionCancellationInput, SessionCancellationRow, SessionCancellationTarget, SessionCancellationTitle,
} from '../questions/session-cancellation.question.js';
import { SessionSearchAgentMode } from '../questions/session-search.question.js';
import { EnterChat } from './chat.task.js';
import { CreateIndependentMatchaAgent } from './matcha-agent-lifecycle.task.js';
import { DismissSessionManagementPopup } from './session-management.task.js';
import { OpenSessionSearch, RememberUnfilteredSessionList, RestoreSessionSearchUi } from './session-search.task.js';

const OpenSessionActions = () => Task.where('#actor opens the exact existing session actions without switching conversations',
  Hover.over(SessionCancellationPage.row(SessionCancellationRow())), Click.on(SessionCancellationPage.actions(SessionCancellationRow())),
  Wait.until(SessionCancellationPage.menus.count(), equals(1)),
);
const ConfirmCancellationUnchanged = () => Task.where('#actor sees the modal fully closed, focus returned and every original session unchanged',
  Wait.until(SessionCancellationPage.dialogs.count(), equals(0)),
  Ensure.that(SessionCancellationPage.actions(SessionCancellationRow()), isActive()), ObserveSessionSearch(''),
);
const OpenRename = () => Task.where('#actor opens Rename with the exact original title and focused text field',
  OpenSessionActions(), Click.on(SessionCancellationPage.rename), Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
  Ensure.that(SessionCancellationInput(), equals(SessionCancellationTarget().title)), Ensure.that(SessionCancellationPage.input, isActive()),
);
const OpenDelete = () => Task.where('#actor opens Delete for the exact original title with safe initial focus on Cancel',
  OpenSessionActions(), Click.on(SessionCancellationPage.delete), Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
  Ensure.that(SessionCancellationTitle(), includes(SessionCancellationTarget().title)),
  Ensure.that(SessionCancellationPage.cancel, isActive()), Ensure.that(SessionCancellationPage.confirmDelete, isEnabled()),
  Ensure.that(SessionCancellationPage.alerts.count(), equals(0)),
);

export const OpenSessionCancellation = () => Task.where('#actor captures the unfiltered session baseline and prepares one cancellation target',
  OpenSessionSearch(), Click.on(SessionSearchPage.searchButton), Wait.until(SessionSearchPage.searches.count(), equals(0)), PrepareSessionCancellation(),
);
export const CancelSessionRenameAndDelete = () => Task.where('#actor rejects a blank rename and discards edited title and delete confirmations using Cancel and Escape',
  OpenRename(), Enter.theValue('   ').into(SessionCancellationPage.input), Ensure.that(SessionCancellationPage.save, not(isEnabled())),
  Enter.theValue(SessionCancellationTarget().draft).into(SessionCancellationPage.input), Ensure.that(SessionCancellationPage.save, isEnabled()),
  Click.on(SessionCancellationPage.cancel), ConfirmCancellationUnchanged(),
  OpenRename(), Clear.theValueOf(SessionCancellationPage.input), Enter.theValue(SessionCancellationTarget().draft).into(SessionCancellationPage.input),
  Press.the('Escape'), ConfirmCancellationUnchanged(),
  OpenRename(), Ensure.that(SessionCancellationInput(), equals(SessionCancellationTarget().title)),
  Click.on(SessionCancellationPage.cancel), ConfirmCancellationUnchanged(),
  OpenDelete(), Click.on(SessionCancellationPage.cancel), ConfirmCancellationUnchanged(),
  OpenDelete(), Press.the('Escape'), ConfirmCancellationUnchanged(),
);
const OpenBatchDelete = () => Task.where('#actor opens the exact Matcha group confirmation and sees the same native count twice',
  Hover.over(SessionCancellationPage.matchaGroup), Click.on(SessionCancellationPage.matchaActions),
  Wait.until(SessionCancellationPage.menus.count(), equals(1)), Ensure.that(SessionBatchMenuCount(), equals(SessionBatchCancellationCount())),
  Click.on(SessionCancellationPage.batchDelete), Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
  Ensure.that(SessionCancellationPage.batchDialogs.count(), equals(1)), Ensure.that(SessionBatchDescriptionCount(), equals(SessionBatchCancellationCount())),
  Wait.until(SessionCancellationPage.cancel, isActive()), Ensure.that(SessionCancellationPage.confirmDelete, isEnabled()),
);
const ConfirmBatchDialogClosed = () => Task.where('#actor sees that the batch confirmation is gone and focus returned to that Agent’s actions',
  Wait.until(SessionCancellationPage.dialogs.count(), equals(0)), Wait.until(SessionCancellationPage.menus.count(), equals(0)),
  Wait.until(SessionCancellationPage.matchaActions, isActive()), ConfirmSessionBatchCancellation(),
);
export const CancelAgentSessionBatchDelete = () => Task.where('#actor cancels batch deletion with Cancel and with Escape without submitting either dialog',
  RememberUnfilteredSessionList(), Ensure.that(SessionCancellationPage.dialogs.count(), equals(0)),
  Ensure.that(SessionCancellationPage.menus.count(), equals(0)), RememberSessionBatchCancellation(),
  OpenBatchDelete(), Click.on(SessionCancellationPage.cancel), ConfirmBatchDialogClosed(),
  OpenBatchDelete(), Press.the('Escape'), ConfirmBatchDialogClosed(),
);
export const RecheckSessionBatchCancellation = () => Task.where('#actor checks that the initial Chat and native facts still match after cleanup',
  ConfirmSessionBatchCancellation(),
);
export const DismissSessionBatchCancellation = () => Task.where('#actor independently closes only a batch confirmation or menu opened by this scenario',
  Check.whether(SessionBatchCancellationWasPrepared(), equals(true)).andIfSo(DismissSessionManagementPopup()),
);

export const InspectEmptyMatchaGroup = () => {
  const selector = OwnedEmptyMatchaGroup();
  const group = SessionCancellationPage.row(selector);
  const actions = SessionCancellationPage.actions(selector);
  return Task.where('#actor expands a newly owned empty group and verifies that deleting all zero sessions is disabled',
    RememberUnfilteredSessionList(), Ensure.that(SessionCancellationPage.dialogs.count(), equals(0)),
    Ensure.that(SessionCancellationPage.menus.count(), equals(0)),
    CreateIndependentMatchaAgent('session-empty-group'), EnterChat(),
    Check.whether(SessionSearchPage.expandSidebar, isVisible()).andIfSo(Click.on(SessionSearchPage.expandSidebar)),
    Check.whether(SessionSearchAgentMode(), equals('active')).andIfSo().otherwise(Click.on(SessionSearchPage.agentTab)),
    Wait.upTo(Duration.ofSeconds(20)).until(group, isVisible()),
    Ensure.that(Attribute.called('aria-expanded').of(group), equals('false')),
    Click.on(group), Wait.until(Attribute.called('aria-expanded').of(group), equals('true')),
    Wait.until(SessionCancellationPage.groupEmpty(selector).count(), equals(1)),
    Ensure.that(SessionCancellationPage.groupRows(selector).count(), equals(0)),
    Hover.over(group), notes().set('emptyMatchaSessionMenuOwned', true), Click.on(actions),
    Wait.until(SessionCancellationPage.menus.count(), equals(1)),
    Ensure.that(SessionBatchMenuCount(), equals(0)),
    Ensure.that(Attribute.called('aria-disabled').of(SessionCancellationPage.batchDelete), equals('true')),
    Ensure.that(SessionCancellationPage.batchDelete, not(isEnabled())),
    Press.the('Escape'), Wait.until(SessionCancellationPage.menus.count(), equals(0)),
    Ensure.that(SessionCancellationPage.dialogs.count(), equals(0)), Wait.until(actions, isActive()),
    ObserveEmptyMatchaSessionGroup(),
  );
};

export const DismissEmptyMatchaGroupMenu = () => Task.where('#actor closes only the owned empty group menu before cleaning up the Agent',
  Check.whether(notes().has('emptyMatchaSessionMenuOwned'), equals(true)).andIfSo(
    Check.whether(SessionCancellationPage.menus.count(), equals(1)).andIfSo(Press.the('Escape')),
    Wait.until(SessionCancellationPage.menus.count(), equals(0)),
  ),
);

export const RestoreSessionCancellation = () => Task.where('#actor dismisses only the current confirmation or menu before restoring the original list',
  Check.whether(SessionCancellationPage.dialogs.count(), equals(0)).andIfSo().otherwise(
    Click.on(SessionCancellationPage.cancel), Wait.until(SessionCancellationPage.dialogs.count(), equals(0)),
  ),
  Check.whether(SessionCancellationPage.menus.count(), equals(0)).andIfSo().otherwise(Press.the('Escape'), Wait.until(SessionCancellationPage.menus.count(), equals(0))),
  RestoreSessionSearchUi(),
);
