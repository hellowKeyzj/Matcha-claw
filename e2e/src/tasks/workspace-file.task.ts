import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Question, Task, Wait, notes } from '@serenity-js/core';
import type { Interaction } from '@serenity-js/core';
import { Attribute, Click, Text, isVisible } from '@serenity-js/web';
import { RememberWorkspaceDraft, RestoreWorkspaceDraft } from '../interactions/workspace-file.interaction.js';
import { AgentPage } from '../pages/agent.page.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { ChatInputValue, ChatIsVisible } from '../questions/chat.question.js';
import { MatchaAgentCard, MatchaAgentName } from '../questions/subagents.question.js';
import { WorkspaceFileLayoutWasSaved, WorkspaceFileName, WorkspaceFileTab, WorkspaceFileWasOpen, WorkspaceFileWasPrepared, WorkspaceFolderName } from '../questions/workspace-file.question.js';
import { EnterChat } from './chat.task.js';
import { CreateIndependentMatchaAgent } from './matcha-agent-lifecycle.task.js';

export const WorkspaceActionTime = () => Question.about('the current workspace action time', () => Date.now());

export const OpenOwnedWorkspace = (purpose: 'workspace' | 'workspace-html' | 'workspace-image' | 'workspace-sheet' | 'workspace-audio' | 'workspace-audio-recovery' | 'workspace-code' | 'workspace-pdf' | 'workspace-video' | 'workspace-text' | 'workspace-text-reselect' | 'workspace-file-reveal' | 'workspace-file-open' | 'workspace-reader' | 'workspace-preview-limit' | 'workspace-launcher' | 'workspace-folder-open' | 'workspace-markdown-disclosure' | 'workspace-file-identity' | 'workspace-directory-refresh' | 'workspace-directory-tree' | 'workspace-directory-retry' | 'workspace-stale-file' | 'workspace-tab-drag' | 'workspace-tab-fullscreen-drag' | 'workspace-tab-fullscreen-drag-cancel' | 'workspace-tab-closed-side-drag' | 'workspace-tab-overflow', prepare: Interaction) => Task.where('#actor opens the empty Chat for a confirmed owned Matcha Agent',
  EnterChat(), Ensure.that(WorkspaceFilePage.tabs.count(), equals(0)), notes().set('workspaceFileOpen', WorkspaceTabsPage.hide.isVisible()),
  RememberWorkspaceDraft(), CreateIndependentMatchaAgent(purpose), prepare,
  Ensure.that(Text.of(AgentPage.cardName(MatchaAgentCard())), equals(MatchaAgentName())),
  Click.on(AgentPage.chat(MatchaAgentCard())), Wait.until(ChatIsVisible(), equals(true)), Ensure.that(ChatInputValue(), equals('')),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(0)),
  Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)), Wait.until(WorkspaceTabsPage.hide, isVisible()),
);

export const OpenWorkspaceDirectory = () => Task.where('#actor opens the owned workspace directory',
  notes().set('workspaceOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.launcher),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFolderName()).count(), equals(1)),
);

export const ExpandOwnedWorkspaceFolder = () => Task.where('#actor opens the workspace and expands just the owned directory',
  OpenWorkspaceDirectory(), Ensure.that(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(0)),
  notes().set('workspaceExpandedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.node(WorkspaceFolderName())),
);

export const CloseOwnedFilePreview = (slot: Parameters<typeof WorkspaceFileTab>[0] = 'workspaceFile', pane: 'side' | 'main' = 'side') => {
  const tab = WorkspaceFileTab(slot);
  const tabs = pane === 'main' ? WorkspaceTabsPage.mainTabs(tab) : WorkspaceTabsPage.tabs(tab);
  const close = pane === 'main' ? WorkspaceTabsPage.closeMainTab(tab) : WorkspaceTabsPage.closeSideTab(tab);
  return Task.where('#actor closes only the exact owned file preview tab',
    Check.whether(WorkspaceFileWasPrepared(slot), equals(true)).andIfSo(
      Check.whether(tabs.count(), equals(1)).andIfSo(Click.on(close)), Wait.until(tabs.count(), equals(0)),
    ),
  );
};

export const CloseOwnedWorkspace = () => Task.where('#actor closes only the preview and directory pages opened for the scenario',
  CloseOwnedFilePreview(),
  Check.whether(WorkspaceFileWasPrepared(), equals(true)).andIfSo(
    Check.whether(WorkspaceFilePage.workspaceTabs.count(), equals(1)).andIfSo(Click.on(WorkspaceFilePage.closeWorkspace)),
    Wait.until(WorkspaceFilePage.workspaceTabs.count(), equals(0)),
  ),
);

export const RestoreOwnedWorkspace = (evidence: Parameters<typeof RestoreWorkspaceDraft>[0]) => Task.where('#actor restores the original draft and workspace layout after precise cleanup',
  EnterChat(), RestoreWorkspaceDraft(evidence),
  Check.whether(WorkspaceFileLayoutWasSaved(), equals(true)).andIfSo(
    Check.whether(WorkspaceFileWasOpen(), equals(true)).andIfSo(
      Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)), Wait.until(WorkspaceTabsPage.hide, isVisible()),
    ).otherwise(
      Check.whether(WorkspaceTabsPage.hide, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.hide)), Wait.until(WorkspaceTabsPage.open, isVisible()),
    ),
    Ensure.that(WorkspaceFilePage.tabs.count(), equals(0)),
  ),
);
