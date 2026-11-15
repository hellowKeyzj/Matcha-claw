import { Interaction, notes } from '@serenity-js/core';
import { SessionLifecycle } from '../abilities/session-lifecycle.ability.js';

export const CreateOwnedLifecycleSession = () => Interaction.where('#actor creates one exclusively owned lifecycle session without changing the existing model', async actor => {
  const session = await actor.abilityTo(SessionLifecycle).create();
  await notes().set('sessionLifecycle', session).performAs(actor);
});
export const LocateLifecycleSession = () => Interaction.where('#actor resolves the current unique sidebar title from the confirmed full native identity', async actor => {
  const located = await actor.abilityTo(SessionLifecycle).locateSession();
  await notes().set('lifecycleLocated', located).performAs(actor);
});
export const RenameOwnedLifecycleSession = () => Interaction.where('#actor reconciles the UI-renamed label for the confirmed lifecycle identity', actor =>
  actor.abilityTo(SessionLifecycle).confirmRename());
export const PrepareLifecycleTurn = (cancellation = false) => Interaction.where('#actor reserves one UI send with the exact existing authorized luna selection', actor =>
  actor.abilityTo(SessionLifecycle).prepareTurn(cancellation));
export const PrepareLifecycleStop = () => Interaction.where('#actor confirms the exact owned active run before pressing Stop once', actor =>
  actor.abilityTo(SessionLifecycle).prepareAbort());
export const PrepareLifecycleDeletion = () => Interaction.where('#actor reserves one UI deletion of the settled owned session', actor =>
  actor.abilityTo(SessionLifecycle).prepareDeletion());
export const CompleteOwnedLifecycleTurn = () => Interaction.where('#actor waits for the real completed native turn and exact persisted final answer', async actor => {
  const completed = await actor.abilityTo(SessionLifecycle).completeTurn();
  await notes().set('lifecycleCompleted', completed).performAs(actor);
});
export const ConfirmOwnedLifecyclePersistence = () => Interaction.where('#actor reads identical native messages and selected model after the renderer reload', async actor => {
  const persisted = await actor.abilityTo(SessionLifecycle).confirmPersistedTurn();
  await notes().set('lifecyclePersisted', persisted).performAs(actor);
});
export const AbortOwnedLifecycleTurn = () => Interaction.where('#actor waits for the exact cancelled run event and a covering inactive public view after UI Stop', async actor => {
  const cancelled = await actor.abilityTo(SessionLifecycle).abortTurn();
  await notes().set('lifecycleCancelled', cancelled).performAs(actor);
});
export const DeleteOwnedLifecycleSession = () => Interaction.where('#actor confirms only the UI-deleted owned identity is absent from the native catalog', async actor => {
  const deleted = await actor.abilityTo(SessionLifecycle).confirmDeletion();
  await notes().set('lifecycleDeleted', deleted).performAs(actor);
});
export const CleanUpOwnedLifecycleSession = () => Interaction.where('#actor precisely reconciles its reserved session and independently releases its run observer', actor =>
  actor.abilityTo(SessionLifecycle).cleanup());
