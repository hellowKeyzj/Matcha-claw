import { Interaction, notes } from '@serenity-js/core';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberChatPermissions = () => Interaction.where('#actor records the original empty draft, catalogs and public security policy before browsing permissions', async actor => {
  await actor.abilityTo(UseChat).rememberPermissionMenu();
  await notes().set('chatPermissionsSaved', true).performAs(actor);
});
export const ObserveChatPermissions = (runtime: 'openclaw' | 'matcha-agent', reopened = false) => Interaction.where(`#actor verifies the actual ${runtime} permission options without selecting or mutating policy`, actor =>
  actor.abilityTo(UseChat).observePermissionMenu(runtime, reopened),
);
export const RestoreChatPermissions = () => Interaction.where('#actor restores the original empty draft and verifies unchanged native catalogs and policy', actor =>
  actor.abilityTo(UseChat).restorePermissionMenu(),
);
