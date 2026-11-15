import { Check, Duration, Task, Wait } from '@serenity-js/core';
import { Ensure, equals, includes } from '@serenity-js/assertions';
import { Clear, Click, Enter, Hover, Navigate, isActive, isEnabled, isVisible } from '@serenity-js/web';
import {
  AbortOwnedLifecycleTurn, CleanUpOwnedLifecycleSession, CompleteOwnedLifecycleTurn, ConfirmOwnedLifecyclePersistence,
  CreateOwnedLifecycleSession, DeleteOwnedLifecycleSession, LocateLifecycleSession,
  PrepareLifecycleDeletion, PrepareLifecycleStop, PrepareLifecycleTurn, RenameOwnedLifecycleSession,
} from '../interactions/session-lifecycle.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { SessionCancellationPage } from '../pages/session-cancellation.page.js';
import { SessionLifecyclePage } from '../pages/session-lifecycle.page.js';
import { ChatInputValue } from '../questions/chat.question.js';
import { SessionCancellationInput, SessionCancellationTitle } from '../questions/session-cancellation.question.js';
import {
  LifecycleAgentExpanded, LifecycleAssistantText, LifecycleCancellationPrompt, LifecycleCatalogTitle,
  LifecycleMarker, LifecyclePrompt, LifecycleSelector, LifecycleTitle, LifecycleUserText, LifecycleWasPrepared,
} from '../questions/session-lifecycle.question.js';
import { EnterChat } from './chat.task.js';
import { OpenPeerDraftJourney } from './chat-drafts.task.js';

const OpenLifecycleActions = () => Task.where('#actor opens actions only for the uniquely located owned OpenClaw session',
  Hover.over(SessionLifecyclePage.session(LifecycleSelector())), Click.on(SessionLifecyclePage.actions(LifecycleSelector())),
  Wait.until(SessionCancellationPage.menus.count(), equals(1)),
);

export const CreateLifecycleSession = () => Task.where('#actor records the original empty drafts and creates one reserved native OpenClaw session',
  OpenPeerDraftJourney(), CreateOwnedLifecycleSession(),
);
export const RenameLifecycleSession = () => Task.where('#actor renames the confirmed native identity through its current sidebar menu and application dialog',
  LocateLifecycleSession(), OpenLifecycleActions(), Click.on(SessionCancellationPage.rename),
  Wait.until(SessionCancellationPage.dialogs.count(), equals(1)),
  Ensure.that(SessionCancellationInput(), equals(LifecycleCatalogTitle())), Ensure.that(SessionCancellationPage.input, isActive()),
  Enter.theValue(LifecycleTitle()).into(SessionCancellationPage.input), Ensure.that(SessionCancellationPage.save, isEnabled()),
  Click.on(SessionCancellationPage.save), Wait.until(SessionCancellationPage.dialogs.count(), equals(0)),
  RenameOwnedLifecycleSession(), LocateLifecycleSession(), Ensure.that(LifecycleCatalogTitle(), equals(LifecycleTitle())),
);
export const CompleteLifecycleTurn = () => Task.where('#actor sends once through the luna composer and verifies the completed native turn and exact UI answer',
  Wait.upTo(Duration.ofSeconds(8)).until(ChatPage.input, isEnabled()), Ensure.that(ChatInputValue(), equals('')),
  Enter.theValue(LifecyclePrompt()).into(ChatPage.input), Wait.upTo(Duration.ofSeconds(8)).until(SessionLifecyclePage.send, isEnabled()),
  PrepareLifecycleTurn(), Click.on(SessionLifecyclePage.send), CompleteOwnedLifecycleTurn(),
  Wait.upTo(Duration.ofSeconds(8)).until(LifecycleUserText(), equals(LifecyclePrompt())),
  Wait.upTo(Duration.ofSeconds(8)).until(LifecycleAssistantText(), equals(LifecycleMarker())),
);
export const VerifyLifecyclePersistence = () => Task.where('#actor verifies identical native final messages and their UI after a Renderer reload',
  ConfirmOwnedLifecyclePersistence(), Wait.upTo(Duration.ofSeconds(8)).until(LifecycleUserText(), equals(LifecyclePrompt())),
  Wait.upTo(Duration.ofSeconds(8)).until(LifecycleAssistantText(), equals(LifecycleMarker())),
);
export const CancelLifecycleTurn = () => Task.where('#actor sends the second prompt once and stops its exact confirmed active native run through the composer',
  Wait.upTo(Duration.ofSeconds(8)).until(ChatPage.input, isEnabled()), Ensure.that(ChatInputValue(), equals('')),
  Enter.theValue(LifecycleCancellationPrompt()).into(ChatPage.input), Wait.upTo(Duration.ofSeconds(8)).until(SessionLifecyclePage.send, isEnabled()),
  PrepareLifecycleTurn(true), Click.on(SessionLifecyclePage.send), Wait.upTo(Duration.ofSeconds(8)).until(SessionLifecyclePage.stop, isEnabled()),
  PrepareLifecycleStop(), Click.on(SessionLifecyclePage.stop), AbortOwnedLifecycleTurn(),
  Wait.upTo(Duration.ofSeconds(8)).until(SessionLifecyclePage.stops.count(), equals(0)),
);
export const DeleteLifecycleSession = () => Task.where('#actor confirms deletion of only its settled renamed session in the application dialog and native catalog',
  LocateLifecycleSession(), OpenLifecycleActions(), Click.on(SessionCancellationPage.delete),
  Wait.until(SessionCancellationPage.dialogs.count(), equals(1)), Ensure.that(SessionCancellationTitle(), includes(LifecycleTitle())),
  Ensure.that(SessionCancellationPage.cancel, isActive()), Ensure.that(SessionCancellationPage.alerts.count(), equals(0)),
  Ensure.that(SessionCancellationPage.confirmDelete, isEnabled()), PrepareLifecycleDeletion(), Click.on(SessionCancellationPage.confirmDelete),
  DeleteOwnedLifecycleSession(), Wait.until(SessionCancellationPage.dialogs.count(), equals(0)),
  Wait.until(SessionLifecyclePage.renamed(LifecycleTitle()).count(), equals(0)),
);
export const ReloadLifecycleCatalog = () => Task.where('#actor reloads only the Renderer, enters usable Chat and expands the real OpenClaw sidebar group',
  Navigate.reloadPage(), EnterChat(),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  Check.whether(LifecycleAgentExpanded(), equals('false')).andIfSo(Click.on(SessionLifecyclePage.agent)),
);
export const OpenLifecycleSession = () => Task.where('#actor opens only the unique current row bound to the owned full native identity',
  LocateLifecycleSession(), Wait.upTo(Duration.ofSeconds(8)).until(SessionLifecyclePage.session(LifecycleSelector()), isVisible()),
  Click.on(SessionLifecyclePage.session(LifecycleSelector())), Wait.until(ChatPage.input, isEnabled()),
);
export const ClearOwnedLifecyclePrompt = () => Task.where('#actor clears only either exact unsent prompt belonging to this lifecycle journey',
  Check.whether(LifecycleWasPrepared(), equals(true)).andIfSo(
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Check.whether(ChatInputValue(), equals(LifecyclePrompt())).andIfSo().otherwise(Ensure.that(ChatInputValue(), equals(LifecycleCancellationPrompt()))),
      Clear.theValueOf(ChatPage.input), Wait.until(ChatInputValue(), equals('')),
    ),
  ),
);
export const RestoreLifecycleSession = () => Task.where('#actor precisely reconciles only its owned lifecycle resource and releases the observer', CleanUpOwnedLifecycleSession());
