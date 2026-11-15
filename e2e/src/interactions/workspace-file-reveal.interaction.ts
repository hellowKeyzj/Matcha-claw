import { Interaction, notes } from '@serenity-js/core';
import { Click } from '@serenity-js/web';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';

type RevealNotes = { workspaceRevealPath: string | null; workspaceRevealOpenedAt: number };

export const RevealWorkspaceTextInExplorer = () => Interaction.where('#actor uses the real preview reveal button and verifies the selected file in Windows Explorer', async actor => {
  const saved = notes<RevealNotes>();
  await actor.abilityTo(Subagents).openWorkspaceTextInSystem('file-reveal', await actor.answer(saved.get('workspaceRevealPath')),
    await actor.answer(saved.get('workspaceRevealOpenedAt')), WorkspaceFilePage.textPreviewSelector,
    () => Click.on(WorkspaceFilePage.previewReveal).performAs(actor));
});
