import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type DirectoryTreeNotes = { workspaceTreeUi: Parameters<Subagents['observeWorkspaceDirectoryTree']>[1] };

export const PrepareWorkspaceDirectoryTree = () => Interaction.where('#actor prepares one nested directory and one empty directory inside the owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceDirectoryTree()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const ObserveWorkspaceDirectoryTree = (phase: Parameters<Subagents['observeWorkspaceDirectoryTree']>[0]) => Interaction.where(`#actor records the exact ${phase} paths`, async actor => {
  await actor.abilityTo(Subagents).observeWorkspaceDirectoryTree(phase, await actor.answer(notes<DirectoryTreeNotes>().get('workspaceTreeUi')));
});

export const ReadWorkspaceDirectoryTree = () => Interaction.where('#actor verifies the three owned directories with independent native reads', actor =>
  actor.abilityTo(Subagents).readWorkspaceDirectoryTree());
