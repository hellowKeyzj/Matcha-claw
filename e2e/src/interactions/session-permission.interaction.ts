import { Interaction } from '@serenity-js/core';
import { SessionLifecycle } from '../abilities/session-lifecycle.ability.js';

export const PrepareSessionPermission = () => Interaction.where('#actor reads the owned inherited native permission and unchanged security policy before any UI selection', actor =>
  actor.abilityTo(SessionLifecycle).preparePermission());
export const PrepareSessionPermissionSelection = (selection: 'read-only' | 'inherit') => Interaction.where(`#actor reserves only the single ${selection} permission selection for its own session`, actor =>
  actor.abilityTo(SessionLifecycle).preparePermissionSelection(selection));
export const ObserveSessionPermission = (selection: 'native' | 'read-only' | 'inherit', stage: string) => Interaction.where(`#actor reads the exact ${selection} native mode and checked real menu at ${stage}`, actor =>
  actor.abilityTo(SessionLifecycle).observePermission(selection, stage));
