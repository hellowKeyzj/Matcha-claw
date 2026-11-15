import { Interaction, notes, type Answerable } from '@serenity-js/core';
import { ChatLayout } from '../abilities/chat-layout.ability.js';
import { UseChat } from '../abilities/use-chat.ability.js';

export const RememberSessionsResize = () => Interaction.where('#actor captures the original session list, Chat and native catalogs', async actor => {
  const before = await actor.abilityTo(UseChat).applicationDraftFacts();
  await notes().set('sessionsResizeOriginal', await actor.abilityTo(ChatLayout).beginSessionsResize(before)).performAs(actor);
});
export const ObserveSessionsResize = (phase: string, expected: Answerable<number>) => Interaction.where(`#actor verifies actual and stored session-list width after ${phase}`, async actor => {
  await actor.abilityTo(ChatLayout).observeSessionsResize(phase, await actor.answer(expected));
});
export const RestoreSessionsDividerWidth = (width: Answerable<number>) => Interaction.where('#actor drags only the session-list divider back to its original width', async actor => {
  await actor.abilityTo(ChatLayout).restoreSessionsWidth(await actor.answer(width));
});
export const ConfirmSessionsWidthRestored = () => Interaction.where('#actor checks the current input after restoring the session-list width', actor =>
  actor.abilityTo(ChatLayout).confirmSessionsWidthRestored());
export const RestoreOriginalSessionsDraft = () => Interaction.where('#actor returns to the original empty Agent draft through the sidebar', actor =>
  actor.abilityTo(UseChat).restoreApplicationEmptyDraft(actor.abilityTo(ChatLayout).originalSessionsDraft()));
export const RememberSessionsVisibility = () => Interaction.where('#actor captures the original session-list visibility and native catalogs', async actor => {
  const before = await actor.abilityTo(UseChat).applicationDraftFacts();
  await notes().set('sessionsVisibilityOriginal', await actor.abilityTo(ChatLayout).beginSessionsVisibility(before)).performAs(actor);
});
export const ObserveSessionsVisibility = (phase: Parameters<ChatLayout['observeSessionsVisibility']>[0], visible: boolean) =>
  Interaction.where(`#actor verifies the session-list layout and saved preference after ${phase}`, actor =>
    actor.abilityTo(ChatLayout).observeSessionsVisibility(phase, visible));
export const ConfirmSessionListRestored = () => Interaction.where('#actor independently checks the original layout, Chat and both native session catalogs', async actor => {
  const after = await actor.abilityTo(UseChat).applicationDraftFacts();
  await actor.abilityTo(ChatLayout).finishSessionList(after);
});

export const RememberChatLayout = () => Interaction.where('#actor saves the real Chat layout and retains the original composer identity', async actor => {
  await notes().set('chatLayoutBaseline', await actor.abilityTo(ChatLayout).remember()).performAs(actor);
});
export const NarrowChatWorkspace = () => Interaction.where('#actor drags the real workspace divider to a narrow usable width', actor => actor.abilityTo(ChatLayout).narrow());
export const DragChatWorkspaceOutAndBack = (manuallyCollapsed: boolean) => Interaction.where('#actor drags the same captured divider out and back without releasing it between observations', async actor => {
  await notes().set('chatLayoutDrag', await actor.abilityTo(ChatLayout).dragOutAndBack(manuallyCollapsed)).performAs(actor);
});
export const WidenChatWorkspace = () => Interaction.where('#actor expands the workspace until automatic sidebar collapse applies', actor => actor.abilityTo(ChatLayout).widen());
export const RestoreChatWorkspaceWidth = () => Interaction.where('#actor restores the original visible workspace width through the same divider', actor => actor.abilityTo(ChatLayout).restoreWidth());
export const ReleaseChatLayout = () => Interaction.where('#actor releases the read-only composer handle even if UI restoration failed', actor => actor.abilityTo(ChatLayout).release());
export const ConfirmChatLayoutRestored = () => Interaction.where('#actor confirms the original visible layout and composer', async actor => {
  await notes().set('chatLayoutRestored', await actor.abilityTo(ChatLayout).confirmRestored()).performAs(actor);
});
