import { Interaction, notes } from '@serenity-js/core';
import { ApplicationPlugin } from '../abilities/application-plugin.ability.js';

export const RememberWorkspaceTabs = () => Interaction.where('#actor remembers their empty ordinary workspace without replacing existing pages', async actor => {
  await notes().set('workspaceTabsBaseline', await actor.abilityTo(ApplicationPlugin).rememberWorkspace()).performAs(actor);
});
export const UseWorkspaceApplication = () => Interaction.where('#actor clicks the owned workspace counter and retains the exact original iframe identity', actor =>
  actor.abilityTo(ApplicationPlugin).useWorkspaceSurface(),
);
export const ObserveWorkspaceApplication = (pane: 'main' | 'side' | 'hidden') => Interaction.where(`#actor verifies the ${pane} application retained its exact frame, counter and package catalog`, async actor => {
  await notes().set('workspaceTabsMatches', await actor.abilityTo(ApplicationPlugin).observeWorkspace(pane)).performAs(actor);
});
export const ConfirmWorkspaceTabsRestored = () => Interaction.where('#actor confirms the original empty workspace and visibility were restored', async actor => {
  await notes().set('workspaceTabsRestored', await actor.abilityTo(ApplicationPlugin).confirmWorkspaceRestored()).performAs(actor);
});
export const ReleaseWorkspaceTabObservation = () => Interaction.where('#actor releases only their original iframe observation', actor =>
  actor.abilityTo(ApplicationPlugin).releaseWorkspaceObservation(),
);
