import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Question, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Text, isVisible } from '@serenity-js/web';
import { AuditWorkspaceFileReads } from '../interactions/workspace-file.interaction.js';
import { AuditOversizedWorkspaceFile, PrepareOversizedWorkspaceFile } from '../interactions/workspace-preview-limit.interaction.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';
import { WorkspaceFileName, WorkspaceFileTab } from '../questions/workspace-file.question.js';
import { CloseOwnedFilePreview, ExpandOwnedWorkspaceFolder, OpenOwnedWorkspace, WorkspaceActionTime } from './workspace-file.task.js';

type Opening = { workspaceLargeFilePath: string | null; workspaceLargeFileOpenedAt: number };
const file = () => WorkspaceFilePage.node(WorkspaceFileName());

export const CheckOversizedWorkspacePreview = () => Task.where('#actor opens a file above the inline preview limit and sees fallback choices without launching an external app',
  OpenOwnedWorkspace('workspace-preview-limit', PrepareOversizedWorkspaceFile()), ExpandOwnedWorkspaceFolder(),
  Wait.upTo(Duration.ofSeconds(25)).until(file(), isVisible()),
  notes().set('workspaceLargeFilePath', Attribute.called('data-path').of(file())),
  notes().set('workspaceLargeFileOpenedAt', WorkspaceActionTime()), Click.on(file()),
  Wait.until(Attribute.called('aria-selected').of(WorkspaceTabsPage.sideTab(WorkspaceFileTab())), equals('true')),
  Wait.until(WorkspaceFilePage.previewLimitNotice, isVisible()),
  notes().set('workspacePreviewLimitUi', Question.about('the file-size notice, fallback actions and absent text preview', async actor => ({
    selectedPath: await actor.answer(notes<Opening>().get('workspaceLargeFilePath')),
    openedAt: await actor.answer(notes<Opening>().get('workspaceLargeFileOpenedAt')),
    notice: await actor.answer(Text.of(WorkspaceFilePage.previewLimitNotice)),
    bodyPreviews: await actor.answer(WorkspaceFilePage.visibleTextPreviews.count()),
    openExternallyEnabled: await actor.answer(WorkspaceFilePage.previewLimitOpenExternally.isEnabled()),
    revealEnabled: await actor.answer(WorkspaceFilePage.previewLimitReveal.isEnabled()),
  }))),
  AuditOversizedWorkspaceFile(), CloseOwnedFilePreview(),
  Ensure.that(Attribute.called('aria-selected').of(WorkspaceFilePage.workspaceTab), equals('true')),
  AuditWorkspaceFileReads('preview-limit'),
);
