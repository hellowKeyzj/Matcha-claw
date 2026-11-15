import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isEnabled, isVisible } from '@serenity-js/web';
import { PrepareWorkspaceCsvFixture, VerifyWorkspaceCsvView } from '../interactions/workspace-csv.interaction.js';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { WorkspaceCsvPage } from '../pages/workspace-csv.page.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceCsvObservation } from '../questions/workspace-csv.question.js';
import { WorkspaceFileName, WorkspaceFolderName, WorkspaceNodePaths } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, CloseOwnedWorkspace, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, RestoreOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

const CsvFileCount = () => WorkspaceFilePage.nodes(WorkspaceFileName()).count();
const RefreshCsvTree = () => Task.where('#actor collapses the folder, then refreshes and sees its last selected file again without manually expanding',
  Wait.until(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  Ensure.that(CsvFileCount(), equals(1)), Click.on(WorkspaceFilePage.node(WorkspaceFolderName())),
  Wait.until(CsvFileCount(), equals(0)), Wait.until(WorkspaceFilePage.refresh, isEnabled()),
  notes().set('workspaceExpandedAt', null), notes().set('workspaceOpenedAt', WorkspaceActionTime()), Click.on(WorkspaceFilePage.refresh),
);
const ReadCsv = (phase: 'opened' | 'reopened') => Task.where(`#actor reads the ${phase} file from its real workspace tree`,
  Wait.upTo(Duration.ofSeconds(25)).until(CsvFileCount(), equals(1)),
  notes().set('workspaceCsvFolderPaths', WorkspaceNodePaths(WorkspaceFolderName())),
  notes().set('workspaceCsvFilePaths', WorkspaceNodePaths(WorkspaceFileName())), Click.on(WorkspaceFilePage.node(WorkspaceFileName())),
  Wait.upTo(Duration.ofSeconds(25)).until(WorkspaceCsvPage.preview, isVisible()),
  Wait.until(WorkspaceCsvPage.tables.count(), equals(1)),
  notes().set('workspaceCsvObservation', WorkspaceCsvObservation()), VerifyWorkspaceCsvView(phase),
);

export const OpenWorkspaceCsv = () => OpenOwnedWorkspace('workspace', PrepareWorkspaceCsvFixture());
export const PreviewWorkspaceCsv = () => Task.where('#actor opens the fixture, closes it, refreshes the directory and reopens the same real file',
  ExpandOwnedWorkspaceFolder(), ReadCsv('opened'), CloseOwnedFilePreview(), RefreshCsvTree(), ReadCsv('reopened'), CloseOwnedFilePreview(), AuditWorkspaceFileReads('csv'),
);
export const CloseWorkspaceCsvPages = () => CloseOwnedWorkspace();
export const RestoreWorkspaceCsv = () => RestoreOwnedWorkspace('workspace-csv-ui');
