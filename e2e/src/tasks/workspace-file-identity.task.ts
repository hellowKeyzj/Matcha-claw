import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isVisible } from '@serenity-js/web';
import { ObserveWorkspaceFileIdentity, PrepareWorkspaceFileIdentity } from '../interactions/workspace-file-identity.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab, WorkspaceFileTreeNode } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const first = () => WorkspaceTabsPage.sideTab(WorkspaceFileTab());
const second = () => WorkspaceTabsPage.sideTab(WorkspaceFileTab('workspaceOtherFile'));
const active = (tab: ReturnType<typeof WorkspaceTabsPage.sideTab>) => Attribute.called('aria-selected').of(tab);

const OpenExactFile = (slot: Parameters<typeof WorkspaceFileTreeNode>[0], phase: 'first-opened' | 'second-opened') => {
  const node = WorkspaceFilePage.nodeAtPath(WorkspaceFileTreeNode(slot));
  return Task.where(`#actor opens the ${phase} file from its exact directory`,
    notes().set('workspaceIdentityTreePath', Attribute.called('data-path').of(node)),
    notes().set('workspaceIdentityActedAt', WorkspaceActionTime()), Click.on(node),
    Wait.until(active(WorkspaceTabsPage.sideTab(WorkspaceFileTab(slot))), equals('true')),
    Wait.upTo(Duration.ofSeconds(15)).until(WorkspaceFilePage.activeTextPreview, isVisible()), ObserveWorkspaceFileIdentity(phase),
  );
};

export const KeepSameNamedWorkspaceFilesSeparate = () => Task.where('#actor switches between and closes independent previews for two files with the same name',
  OpenOwnedWorkspace('workspace-file-identity', PrepareWorkspaceFileIdentity()), ExpandOwnedWorkspaceFolder(),
  Wait.until(WorkspaceFilePage.nodes('first').count(), equals(1)), Click.on(WorkspaceFilePage.node('first')),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(1)),
  Click.on(WorkspaceFilePage.node('second')),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(2)),
  notes().set('workspaceIdentityFirstTab', WorkspaceFileTab()), notes().set('workspaceIdentitySecondTab', WorkspaceFileTab('workspaceOtherFile')),
  OpenExactFile('workspaceFile', 'first-opened'), Click.on(WorkspaceFilePage.workspaceTab),
  Wait.until(WorkspaceFilePage.nodes(WorkspaceFileName()).count(), equals(2)), OpenExactFile('workspaceOtherFile', 'second-opened'),
  notes().set('workspaceIdentityTreePath', null), notes().set('workspaceIdentityActedAt', WorkspaceActionTime()),
  Click.on(first()), Wait.until(active(first()), equals('true')), ObserveWorkspaceFileIdentity('first-selected'),
  notes().set('workspaceIdentityActedAt', WorkspaceActionTime()),
  Click.on(second()), Wait.until(active(second()), equals('true')), ObserveWorkspaceFileIdentity('second-reselected'),
  notes().set('workspaceIdentityActedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.closeWorkspace),
  Wait.until(WorkspaceFilePage.workspaceTabs.count(), equals(0)), Ensure.that(active(second()), equals('true')),
  ObserveWorkspaceFileIdentity('directory-closed'),
  notes().set('workspaceIdentityActedAt', WorkspaceActionTime()), CloseOwnedFilePreview('workspaceOtherFile'),
  Ensure.that(active(first()), equals('true')), ObserveWorkspaceFileIdentity('second-closed'),
  CloseOwnedFilePreview(), AuditWorkspaceFileReads('identity'),
);
