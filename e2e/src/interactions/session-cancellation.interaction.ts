import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const PrepareSessionCancellation = () => Interaction.where('#actor identifies one unique existing editable session without selecting or changing it', async actor => {
  await notes().set('sessionCancellation', await actor.abilityTo(UseChat).prepareSessionCancellation()).performAs(actor);
});
export const RememberSessionBatchCancellation = () => Interaction.where('#actor counts the eligible Matcha sessions from the public native catalog before opening the confirmation', async actor => {
  await notes().set('sessionBatchCancelCount', await actor.abilityTo(UseChat).rememberSessionBatchCancellation()).performAs(actor);
});
export const ConfirmSessionBatchCancellation = () => Interaction.where('#actor compares the original Chat and both native session catalogs and routing after cancellation', actor =>
  actor.abilityTo(UseChat).confirmSessionBatchCancellation(),
);
