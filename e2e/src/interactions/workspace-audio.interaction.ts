import { Interaction, notes } from '@serenity-js/core';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceAudioPage } from '../pages/workspace-audio.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

type AudioNotes = { workspaceAudioOpenedAt: number; workspaceAudioPath: string | null; workspaceAudioFailure: string };

export const PrepareWorkspaceAudioFixture = (kind: Parameters<Subagents['prepareWorkspaceAudio']>[0] = 'audio') => Interaction.where('#actor puts the WAV fixture in the exact owned workspace', async actor => {
  await notes().set('workspaceFile', await actor.abilityTo(Subagents).prepareWorkspaceAudio(kind)).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const PlayAndPauseWorkspaceAudio = () => Interaction.where('#actor plays and pauses the exact WAV through the Chromium player buttons', async actor => {
  const saved = notes<AudioNotes>();
  await actor.abilityTo(Subagents).playAndPauseWorkspaceAudio(WorkspaceAudioPage.playerSelector,
    await actor.answer(saved.get('workspaceAudioOpenedAt')), await actor.answer(saved.get('workspaceAudioPath')));
});

export const VerifyWorkspaceAudioReleased = () => Interaction.where('#actor confirms the closed audio preview released its original media URL', actor =>
  actor.abilityTo(Subagents).confirmWorkspaceAudioReleased(WorkspaceAudioPage.playerSelector));

export const ReplaceDamagedWorkspaceAudio = () => Interaction.where('#actor replaces only the original damaged test file on disk with a valid recording', actor =>
  actor.abilityTo(Subagents).replaceDamagedWorkspaceAudio());

export const ObserveWorkspaceAudioRecovery = (phase: 'damaged' | 'reopened') => Interaction.where(`#actor verifies the ${phase} audio view against the exact native bytes`, async actor => {
  const saved = notes<AudioNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceAudioRecovery(phase, WorkspaceAudioPage.playerSelector,
    await actor.answer(saved.get('workspaceAudioOpenedAt')), await actor.answer(saved.get('workspaceAudioPath')),
    phase === 'damaged' ? await actor.answer(saved.get('workspaceAudioFailure')) : null);
});
