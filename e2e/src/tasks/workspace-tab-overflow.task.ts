import { Check, Task, notes } from '@serenity-js/core';
import { Ensure, equals } from '@serenity-js/assertions';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { BrowseWorkspaceTabOverflow, DismissWorkspaceTabOverflow, OpenWorkspaceTabOverflow, PrepareWorkspaceTabOverflow, RecordOverflowWorkspaceClosed, RevealOverflowWorkspaceDirectory } from '../interactions/workspace-tab-overflow.interaction.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileLayoutWasSaved } from '../questions/workspace-file.question.js';
import { CloseOwnedWorkspace, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace } from './workspace-file.task.js';

export const SelectFromWorkspaceTabOverflow = () => Task.where('#actor selects an already open file from the workspace overflow menu',
  OpenOwnedWorkspace('workspace-tab-overflow', PrepareWorkspaceTabOverflow()), Ensure.that(WorkspaceTabsPage.panels.count(), equals(0)),
  ExpandOwnedWorkspaceFolder(), OpenWorkspaceTabOverflow(), BrowseWorkspaceTabOverflow(),
);

export const AuditWorkspaceTabOverflow = () => Task.where('#actor verifies original native file reads even if the choices menu fails',
  Check.whether(notes<{ workspaceAudit: string | null }>().has('workspaceAudit'), equals(true)).andIfSo(AuditWorkspaceFileReads('tab-overflow')),
);

export const DismissOwnedWorkspaceOverflow = () => Task.where('#actor leaves only their own native overflow overlay', DismissWorkspaceTabOverflow());

export const CloseOwnedOverflowWorkspace = () => Task.where('#actor closes the owned directory even when it was outside the rendered strip',
  RevealOverflowWorkspaceDirectory(), CloseOwnedWorkspace(),
);

export const ConfirmWorkspaceOverflowClosed = () => Task.where('#actor checks that no off-strip workspace panels survived restoration',
  Check.whether(WorkspaceFileLayoutWasSaved(), equals(true)).andIfSo(RecordOverflowWorkspaceClosed()),
);
