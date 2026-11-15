import type { Answerable } from '@serenity-js/core';
import { Question, notes } from '@serenity-js/core';
import { Attribute } from '@serenity-js/web';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';

type WorkspaceFile = { directory: string; file: string; relativePath: string };
type WorkspaceFileSlot = 'workspaceFile' | 'workspaceOtherFile';
type WorkspaceFileNotes = Record<WorkspaceFileSlot, WorkspaceFile> & {
  workspaceFileOpen: boolean;
  workspaceOpenedAt: number;
  workspaceExpandedAt: number | null;
};
const saved = () => notes<WorkspaceFileNotes>();
export const WorkspaceFolderName = () => saved().get('workspaceFile').directory;
export const WorkspaceFileName = (slot: WorkspaceFileSlot = 'workspaceFile') => saved().get(slot).file;
export const WorkspaceFileWasPrepared = (slot: WorkspaceFileSlot = 'workspaceFile') => saved().has(slot);
export const WorkspaceFileLayoutWasSaved = () => saved().has('workspaceFileOpen');
export const WorkspaceFileWasOpen = () => saved().get('workspaceFileOpen');
export const WorkspaceFileTab = (slot: WorkspaceFileSlot = 'workspaceFile') => saved().get(slot).relativePath.as(path => `[role="tab"][data-page-id$=${JSON.stringify(`,"${path.toLowerCase()}"]`)}]`);
export const WorkspaceFileTreeNode = (slot: WorkspaceFileSlot) => saved().get(slot).relativePath.as(path =>
  `[data-testid="workspace-tree-node"]:is([data-path$=${JSON.stringify(`/${path}`)}], [data-path$=${JSON.stringify(`\\${path.replaceAll('/', '\\')}`)}])`);
export const WorkspaceOpenedAt = () => saved().get('workspaceOpenedAt');
export const WorkspaceExpandedAt = () => saved().get('workspaceExpandedAt');

export const WorkspaceNodePaths = (name: Answerable<string>) => Question.about('the full identities of the matching real workspace nodes', async actor =>
  Promise.all((await actor.answer(WorkspaceFilePage.nodes(name))).map(node => actor.answer(Attribute.called('data-path').of(node)))),
);
