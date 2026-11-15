import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberAttachmentRemoval = () => Interaction.where('#actor captures the original composer, native catalogs and every existing staged file', async actor => {
  await actor.abilityTo(UseChat).rememberAttachmentRemoval();
  await notes().set('attachmentRemovalSaved', true).performAs(actor);
});
export const ObserveStagedPng = () => Interaction.where('#actor verifies exactly one new native staged file contains the dropped PNG bytes', actor =>
  actor.abilityTo(UseChat).observeStagedPng(),
);
export const ObserveAttachmentPreview = () => Interaction.where('#actor decodes the actual unsent PNG in the image preview', actor =>
  actor.abilityTo(UseChat).observeAttachmentPreview(),
);
export const ConfirmAttachmentRemovalRestored = () => Interaction.where('#actor verifies the owned staged file is gone and all original native and composer facts are restored', actor =>
  actor.abilityTo(UseChat).confirmAttachmentRemovalRestored(),
);
