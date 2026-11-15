import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberChatModelMenu = () => Interaction.where('#actor saves the empty draft and both public native catalogs before browsing models', async actor => {
  await actor.abilityTo(UseChat).rememberModelMenu();
  await notes().set('chatModelMenuSaved', true).performAs(actor);
});
export const ConfirmChatModelFacts = () => Interaction.where('#actor verifies that model browsing did not create sessions or change default routing', async actor => {
  await notes().set('chatModelFactsUnchanged', await actor.abilityTo(UseChat).confirmModelMenuUnchanged()).performAs(actor);
});
export const RestoreChatModelDraft = () => Interaction.where('#actor returns to the original empty Agent draft and disclosure states', actor => actor.abilityTo(UseChat).restoreModelMenu());
