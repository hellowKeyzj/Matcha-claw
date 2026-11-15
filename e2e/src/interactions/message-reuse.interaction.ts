import type { Answerable } from '@serenity-js/core';
import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberMessageReuse = (journey: Parameters<UseChat['rememberMessageReuse']>[0]) => Interaction.where('#actor captures the original empty Chat before opening existing history', async actor => {
  await actor.abilityTo(UseChat).rememberMessageReuse(journey);
  await notes().set('messageReuseSaved', true).performAs(actor);
});
export const PrepareMessageReuse = () => Interaction.where('#actor selects an existing plain user message using only the public native catalog and history', async actor => {
  const target = await actor.abilityTo(UseChat).prepareMessageReuse();
  await notes().set('messageReuseTarget', target).performAs(actor);
});
export const ObserveMessageReuse = (expected: Answerable<string>, stage: string) => Interaction.where(`#actor verifies exact reused text, caret, focus and unchanged native history at ${stage}`, async actor =>
  actor.abilityTo(UseChat).observeMessageReuse(await actor.answer(expected), stage),
);
export const RestoreMessageReuseUi = () => Interaction.where('#actor restores the original empty draft and verifies unchanged native history and catalogs', actor =>
  actor.abilityTo(UseChat).restoreMessageReuse(),
);
