import { Interaction, notes } from '@serenity-js/core';
import { Appearance } from '../abilities/appearance.ability.js';

export const RememberAvatar = () => Interaction.where('#actor remembers the empty dedicated-profile avatar and unrelated preferences', async actor => {
  await actor.abilityTo(Appearance).rememberAvatar();
  await notes().set('avatarBaselineSaved', true).performAs(actor);
});
export const AttachAvatar = (kind: 'valid' | 'non-image' | 'corrupt') => Interaction.where(`#actor selects an owned ${kind} file through the real avatar upload input`, actor =>
  actor.abilityTo(Appearance).attachAvatar(kind),
);
export const ObserveAvatar = (present: boolean) => Interaction.where(`#actor verifies avatar presence=${present}, real center-crop pixels and unchanged unrelated settings`, async actor => {
  await notes().set('avatarMatches', await actor.abilityTo(Appearance).observeAvatar(present)).performAs(actor);
});
export const PlanAvatarCleanup = () => Interaction.where('#actor checks exact confirmed avatar ownership before clearing it', async actor => {
  await notes().set('avatarNeedsCleanup', await actor.abilityTo(Appearance).avatarNeedsCleanup()).performAs(actor);
});
