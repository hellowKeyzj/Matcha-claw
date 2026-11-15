import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type DirectoryRetryNotes = { directoryRetryUi: Parameters<Subagents['observeWorkspaceDirectoryRetry']>[0] };

export const PrepareWorkspaceDirectoryRetry = () => Interaction.where('#actor prepares a real directory and one file in the owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceDirectoryRetry()).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const ChangeOwnedDirectoryForRetry = (action: 'replace' | 'restore') => Interaction.where(`#actor uses the disk to ${action} only the owned directory fixture`, actor =>
  actor.abilityTo(Subagents).changeOwnedDirectoryForRetry(action));

export const ObserveWorkspaceDirectoryRetry = () => Interaction.where('#actor compares the visible branch with an independent scoped directory read', async actor => {
  await actor.abilityTo(Subagents).observeWorkspaceDirectoryRetry(await actor.answer(notes<DirectoryRetryNotes>().get('directoryRetryUi')));
});
