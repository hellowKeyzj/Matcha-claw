import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type DirectoryNotes = { workspaceDirectoryActedAt: number; workspaceDirectoryPaths: { original: (string | null)[]; renamed: (string | null)[] } };

export const PrepareWorkspaceRename = (kind: Parameters<Subagents['prepareWorkspaceRename']>[0]) => Interaction.where('#actor places one source file in the exact owned directory', async actor => {
  const { original, renamed } = await actor.abilityTo(Subagents).prepareWorkspaceRename(kind);
  await notes().set('workspaceFile', original).performAs(actor);
  await notes().set('workspaceOtherFile', renamed).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const RenameOwnedWorkspaceFile = () => Interaction.where('#actor renames only the unchanged test fixture on disk, outside the UI', actor =>
  actor.abilityTo(Subagents).renameOwnedWorkspaceFile());

export const ObserveWorkspaceDirectoryRefresh = (phase: 'before' | 'after') => Interaction.where(`#actor compares the ${phase} file tree with the exact native directory`, async actor => {
  const saved = notes<DirectoryNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceDirectoryRefresh(phase,
    await actor.answer(saved.get('workspaceDirectoryPaths')), await actor.answer(saved.get('workspaceDirectoryActedAt')));
});
