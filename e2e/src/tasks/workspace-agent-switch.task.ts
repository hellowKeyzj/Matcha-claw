import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, notes, Wait } from '@serenity-js/core';
import { Attribute, Click, isVisible } from '@serenity-js/web';
import { AuditWorkspaceFileReads, RememberWorkspaceDraft } from '../interactions/workspace-file.interaction.js';
import { ObserveWorkspaceAgentSwitch, PrepareWorkspaceAgentSwitch, SwitchWorkspaceAgentDraft } from '../interactions/workspace-agent-switch.interaction.js';
import { ChatLayoutPage } from '../pages/chat-layout.page.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab, WorkspaceFolderName } from '../questions/workspace-file.question.js';
import { EnterChat } from './chat.task.js';
import { CreateIndependentMatchaAgent } from './matcha-agent-lifecycle.task.js';
import { WorkspaceActionTime } from './workspace-file.task.js';

const folder = () => WorkspaceFilePage.node(WorkspaceFolderName());
const file = () => WorkspaceFilePage.node(WorkspaceFileName());
const workspaceSelected = () => Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab);

const OpenAgentFile = (phase: 'primary-opened' | 'peer-opened' | 'primary-reopened') => Task.where(`#actor opens the file from the current tree at ${phase}`,
  Wait.upTo(Duration.ofSeconds(25)).until(folder(), isVisible()), Click.on(folder()),
  Wait.upTo(Duration.ofSeconds(25)).until(file(), isVisible()),
  notes().set('workspaceAgentSwitchPath', Attribute.called('data-path').of(file())),
  notes().set('workspaceAgentSwitchAt', WorkspaceActionTime()), Click.on(file()),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  ObserveWorkspaceAgentSwitch(phase),
);

const SwitchAgentTree = (slot: 'peer' | 'primary') => Task.where(`#actor switches to the ${slot} directory without reopening the workspace`,
  notes().set('workspaceAgentSwitchAt', WorkspaceActionTime()), SwitchWorkspaceAgentDraft(slot),
  Wait.until(workspaceSelected(), equals('true')), Ensure.that(WorkspaceTabsPage.tabs(WorkspaceFileTab()).count(), equals(0)),
  Wait.upTo(Duration.ofSeconds(25)).until(folder(), isVisible()), notes().set('workspaceAgentSwitchPath', Attribute.called('data-path').of(folder())),
  ObserveWorkspaceAgentSwitch(`${slot}-tree`),
);

export const SwitchAgentWorkspaces = () => Task.where('#actor switches A to B and back to A using the same directory tab without crossing file previews',
  EnterChat(), Ensure.that(WorkspaceFilePage.tabs.count(), equals(0)), notes().set('workspaceFileOpen', WorkspaceTabsPage.hide.isVisible()),
  notes().set('workspaceAgentSidebarVisible', ChatLayoutPage.sessions.isVisible()), RememberWorkspaceDraft(),
  CreateIndependentMatchaAgent('workspace-agent-switch'), CreateIndependentMatchaAgent('workspace-agent-switch', 'peer'),
  EnterChat(), PrepareWorkspaceAgentSwitch(), notes().set('workspaceAgentSwitchTab', WorkspaceFileTab()),
  Check.whether(ChatLayoutPage.expandSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.expandSessions)), SwitchWorkspaceAgentDraft('primary'),
  Ensure.that(WorkspaceFilePage.tabs.count(), equals(0)),
  Check.whether(WorkspaceTabsPage.open, isVisible()).andIfSo(Click.on(WorkspaceTabsPage.open)), Wait.until(WorkspaceTabsPage.hide, isVisible()),
  Click.on(WorkspaceFilePage.launcher), Wait.until(workspaceSelected(), equals('true')),
  OpenAgentFile('primary-opened'), SwitchAgentTree('peer'), OpenAgentFile('peer-opened'),
  SwitchAgentTree('primary'), OpenAgentFile('primary-reopened'), AuditWorkspaceFileReads('agent-switch'),
);

export const RestoreWorkspaceAgentSidebar = () => Task.where('#actor restores the original session sidebar visibility',
  Check.whether(notes<{ workspaceAgentSidebarVisible: boolean }>().has('workspaceAgentSidebarVisible'), equals(true)).andIfSo(
    Check.whether(notes<{ workspaceAgentSidebarVisible: boolean }>().get('workspaceAgentSidebarVisible'), equals(false)).andIfSo(
      Check.whether(ChatLayoutPage.collapseSessions, isVisible()).andIfSo(Click.on(ChatLayoutPage.collapseSessions)),
    ),
  ),
);
