import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Log, Task, Wait, notes } from '@serenity-js/core';
import { Clear, Click, Enter, Hover, isEnabled, isVisible } from '@serenity-js/web';
import {
  CaptureMatchaMarkdown, CaptureMatchaPublicHistory, CompleteMatchaHistoryTurn, ConfirmMatchaHistoryDraftModel,
  CreateMatchaHistorySession, DeleteMatchaHistorySession, LocateMatchaHistorySession, PrepareMatchaHistoryAbility,
  PrepareMatchaHistoryUiTurn, RecoverMatchaHistoryAfterNativeRestart, RememberMatchaHistoryUi, RestoreMatchaHistoryUi,
} from '../interactions/matcha-history.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { MatchaHistoryPage } from '../pages/matcha-history.page.js';
import { ChatInputValue } from '../questions/chat.question.js';
import {
  MatchaHistoryAgentExpanded, MatchaHistoryAgentIsActive, MatchaHistoryAgentSelector, MatchaHistoryCleanup,
  MatchaHistoryDraftWasOpened, MatchaHistoryPrompt, MatchaHistoryRecoveryEvidence, MatchaHistorySessionIsSelected,
  MatchaHistorySessionSelector, MatchaHistorySidebarWasVisible, MatchaHistoryUiWasSaved,
} from '../questions/matcha-history.question.js';
import { EnterChat } from './chat.task.js';

export const PrepareMatchaHistory = () => Task.where('#actor enters usable Chat and captures the original empty draft before reading the ready Matcha default Agent',
  EnterChat(),
  notes().set('matchaHistorySidebarWasVisible', ChatLayoutPage.sessions.isVisible()),
  RememberMatchaHistoryUi(),
  PrepareMatchaHistoryAbility(),
);

export const CleanUpMatchaHistory = () => Task.where('#actor precisely cleans its owned history session while retaining unknown native outcomes for inspection',
  DeleteMatchaHistorySession(),
  Log.the(MatchaHistoryCleanup()),
);

export const CreatePublicMatchaHistory = () => Task.where('#actor verifies public Matcha session creation independently of the UI history journey',
  CreateMatchaHistorySession(),
);

export const StartMatchaHistoryDraft = () => Task.where('#actor opens a new empty draft through the exact default Agent in the real Matcha sidebar',
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)),
  Hover.over(MatchaHistoryPage.agent(MatchaHistoryAgentSelector())),
  Wait.until(MatchaHistoryPage.newDraft(MatchaHistoryAgentSelector()), isEnabled()),
  Click.on(MatchaHistoryPage.newDraft(MatchaHistoryAgentSelector())),
  Wait.until(MatchaHistoryAgentIsActive(), equals(true)),
  Wait.until(ChatPage.input, isEnabled()),
  Ensure.that(MatchaHistoryPage.selectedSessions.count(), equals(0)),
  Ensure.that(ChatInputValue(), equals('')),
  notes().set('matchaHistoryDraftOpened', true),
  ConfirmMatchaHistoryDraftModel(),
);

export const RunMatchaHistoryTurn = () => Task.where('#actor sends once through the authorized Matcha composer and waits for the exact native completed terminal',
  Ensure.that(ChatInputValue(), equals('')),
  ConfirmMatchaHistoryDraftModel(),
  Enter.theValue(MatchaHistoryPrompt()).into(ChatPage.input),
  Wait.until(ChatPage.send, isEnabled()),
  PrepareMatchaHistoryUiTurn(),
  Click.on(ChatPage.send),
  CompleteMatchaHistoryTurn(),
);

export const ReadMatchaHistory = () => Task.where('#actor verifies redacted native history and records only its public recovery identity and digest',
  CaptureMatchaPublicHistory(),
  Log.the(MatchaHistoryRecoveryEvidence()),
);

export const OpenMatchaHistory = () => Task.where('#actor leaves for an empty draft and reopens the exact owned native session from the current ordinary sidebar',
  StartMatchaHistoryDraft(),
  Check.whether(MatchaHistoryAgentExpanded(), equals('false')).andIfSo(Click.on(MatchaHistoryPage.agent(MatchaHistoryAgentSelector()))),
  LocateMatchaHistorySession(),
  Wait.until(MatchaHistoryPage.session(MatchaHistoryAgentSelector(), MatchaHistorySessionSelector()), isVisible()),
  Click.on(MatchaHistoryPage.session(MatchaHistoryAgentSelector(), MatchaHistorySessionSelector())),
  Wait.until(MatchaHistoryAgentIsActive(), equals(true)),
  Wait.until(MatchaHistorySessionIsSelected(), equals('true')),
  Wait.until(MatchaHistoryPage.selectedSessions.count(), equals(1)),
);

export const RecoverMatchaHistory = () => Task.where('#actor preserves Electron ownership while recovering identical persisted history across a native app-server restart',
  RecoverMatchaHistoryAfterNativeRestart(),
);

export const ExportMatchaHistory = () => Task.where('#actor exports this session through its enabled Markdown toolbar action',
  Wait.upTo(Duration.ofSeconds(15)).until(MatchaHistoryPage.exportMarkdown, isEnabled()),
  CaptureMatchaMarkdown(),
);

export const ClearOwnedMatchaHistoryPrompt = () => Task.where('#actor clears only an unsent exact prompt owned by this history journey',
  Check.whether(MatchaHistoryDraftWasOpened(), equals(true)).andIfSo(
    Check.whether(ChatInputValue(), equals('')).andIfSo().otherwise(
      Ensure.that(ChatInputValue(), equals(MatchaHistoryPrompt())), Clear.theValueOf(ChatPage.input), Wait.until(ChatInputValue(), equals('')),
    ),
  ),
);

export const RestoreMatchaHistoryJourney = () => Task.where('#actor independently restores the original empty draft and native catalogs after exact session cleanup',
  Check.whether(MatchaHistoryUiWasSaved(), equals(true)).andIfSo(RestoreMatchaHistoryUi()),
);

export const RestoreMatchaHistorySidebar = () => Task.where('#actor independently restores the original session sidebar visibility',
  Check.whether(MatchaHistoryUiWasSaved(), equals(true)).andIfSo(
    Check.whether(MatchaHistorySidebarWasVisible(), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
    Wait.until(ChatLayoutPage.sessions.isVisible(), equals(MatchaHistorySidebarWasVisible())),
  ),
);
