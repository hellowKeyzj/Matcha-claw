import { Question, notes } from '@serenity-js/core';
import { Attribute, CssClasses, Text } from '@serenity-js/web';
import { MatchaHistoryPage } from '../pages/matcha-history.page.js';

type MatchaHistoryNotes = {
  matchaHistoryPreparation: { ready: boolean; agentSelector: string; prompt: string; marker: string; renamedTitle: string };
  matchaHistorySession: { created: boolean; sessionKey: string };
  matchaHistorySessionSelector: string;
  matchaHistoryUiSaved: boolean;
  matchaHistoryDraftOpened: boolean;
  matchaHistorySidebarWasVisible: boolean;
  matchaHistoryTurnCompleted: boolean;
  matchaHistorySnapshot: {
    verified: boolean; digest: string; endpointSessionId: string; marker: string;
    identity: { agentId: string; sessionKey: string; endpoint: { kind: string; runtimeAdapterId: string; runtimeInstanceId: string } };
  };
  matchaHistoryMarkdownVerified: boolean;
  matchaHistoryCleanup: { state: string };
  matchaHistoryRecovered: boolean;
};

export const MatchaHistoryRuntimeIsReady = () => notes<MatchaHistoryNotes>().get('matchaHistoryPreparation').ready;
export const MatchaHistoryRenamedTitle = () => notes<MatchaHistoryNotes>().get('matchaHistoryPreparation').renamedTitle;
export const MatchaHistoryRenameInput = () => MatchaHistoryRenamedTitle().as(title => `  ${title}  `);
export const MatchaHistoryRenamedSelector = () => MatchaHistoryRenamedTitle().as(title => `div[id] button[title=${JSON.stringify(title)}]`);
export const MatchaHistoryAgentSelector = () => notes<MatchaHistoryNotes>().get('matchaHistoryPreparation').agentSelector;
export const MatchaHistoryAgentIsActive = () => Question.about('the exact Matcha Agent owns the current conversation', async actor =>
  (await actor.answer(CssClasses.of(MatchaHistoryPage.agentState(MatchaHistoryAgentSelector())))).includes('bg-secondary/50'),
);
export const MatchaHistoryAgentExpanded = () => Attribute.called('aria-expanded').of(MatchaHistoryPage.agent(MatchaHistoryAgentSelector()));
export const MatchaHistorySessionTitle = () => Attribute.called('title').of(MatchaHistoryPage.session(MatchaHistoryAgentSelector(), MatchaHistorySessionSelector()));
export const MatchaHistorySessionIsSelected = () => Attribute.called('aria-current').of(MatchaHistoryPage.session(MatchaHistoryAgentSelector(), MatchaHistorySessionSelector()));
export const MatchaHistoryUiWasSaved = () => notes<MatchaHistoryNotes>().has('matchaHistoryUiSaved');
export const MatchaHistoryDraftWasOpened = () => notes<MatchaHistoryNotes>().has('matchaHistoryDraftOpened');
export const MatchaHistorySidebarWasVisible = () => notes<MatchaHistoryNotes>().get('matchaHistorySidebarWasVisible');
export const MatchaHistorySessionWasCreated = () => notes<MatchaHistoryNotes>().get('matchaHistorySession').created;
export const MatchaHistorySessionKey = () => notes<MatchaHistoryNotes>().get('matchaHistorySession').sessionKey;
export const MatchaHistorySessionSelector = () => notes<MatchaHistoryNotes>().get('matchaHistorySessionSelector');
export const MatchaHistoryPrompt = () => notes<MatchaHistoryNotes>().get('matchaHistoryPreparation').prompt;
export const MatchaHistoryMarker = () => notes<MatchaHistoryNotes>().get('matchaHistoryPreparation').marker;
export const MatchaHistoryTurnCompleted = () => notes<MatchaHistoryNotes>().get('matchaHistoryTurnCompleted');
export const MatchaPublicHistoryWasVerified = () => notes<MatchaHistoryNotes>().get('matchaHistorySnapshot').verified;
export const MatchaHistoryRecoveryEvidence = () => notes<MatchaHistoryNotes>().get('matchaHistorySnapshot');
export const MatchaHistoryMarkdownWasVerified = () => notes<MatchaHistoryNotes>().get('matchaHistoryMarkdownVerified');
export const MatchaHistoryCleanup = () => notes<MatchaHistoryNotes>().get('matchaHistoryCleanup');
export const MatchaHistoryCleanupState = () => notes<MatchaHistoryNotes>().get('matchaHistoryCleanup').state;
export const MatchaHistoryRecoveredAfterNativeRestart = () => notes<MatchaHistoryNotes>().get('matchaHistoryRecovered');
export const MatchaHistoryUserText = () => Text.of(MatchaHistoryPage.userMessage);
export const MatchaHistoryAssistantText = () => Text.of(MatchaHistoryPage.assistantBody);
