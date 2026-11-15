import { Question, notes } from '@serenity-js/core';
import { Text } from '@serenity-js/web';
import { WorkspaceCsvPage } from '../pages/workspace-csv.page.js';
import { WorkspaceExpandedAt, WorkspaceOpenedAt } from './workspace-file.question.js';

type WorkspaceCsvNotes = { workspaceCsvFolderPaths: (string | null)[]; workspaceCsvFilePaths: (string | null)[] };
const saved = () => notes<WorkspaceCsvNotes>();

export const WorkspaceCsvObservation = () => Question.about('the exact visible CSV table from the selected workspace path', async actor => ({
  openedAt: await actor.answer(WorkspaceOpenedAt()),
  expandedAt: await actor.answer(WorkspaceExpandedAt()),
  folderPaths: await actor.answer(saved().get('workspaceCsvFolderPaths')),
  filePaths: await actor.answer(saved().get('workspaceCsvFilePaths')),
  headers: await actor.answer(Text.ofAll(WorkspaceCsvPage.headers)),
  rows: await Promise.all(Array.from({ length: await actor.answer(WorkspaceCsvPage.rows.count()) }, (_, index) => actor.answer(Text.ofAll(WorkspaceCsvPage.cells(index))))),
}));
