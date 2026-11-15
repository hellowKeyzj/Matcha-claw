import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const PrepareTextAttachment = () => Interaction.where('#actor captures original native staging and prepares one owned UTF-8 text file', async actor => {
  const file = await actor.abilityTo(UseChat).prepareTextAttachment();
  await notes().set('textAttachment', file).performAs(actor);
});
export const DropTextAttachment = () => Interaction.where('#actor drops the owned text File through the real composer event handler', actor =>
  actor.abilityTo(UseChat).dropTextAttachment(),
);
export const PasteTextAttachment = () => Interaction.where('#actor pastes the owned text File mixed with plain text through the real input event handler', actor =>
  actor.abilityTo(UseChat).pasteTextAttachment(),
);
export const ObserveTextAttachment = (stage: 'staged' | 'removed') => Interaction.where(`#actor verifies exact text attachment custody and unchanged unsent draft at ${stage}`, actor =>
  actor.abilityTo(UseChat).observeTextAttachment(stage),
);
export const ObserveAttachmentScope = (runtime: 'openclaw' | 'matcha-agent') => Interaction.where(`#actor verifies the retired attachment is absent and the ${runtime} draft and original native files remain intact`, actor =>
  actor.abilityTo(UseChat).observeAttachmentScope(runtime),
);
