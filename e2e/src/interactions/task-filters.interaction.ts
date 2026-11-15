import { Interaction, notes } from '@serenity-js/core';
import { TasksLifecycle } from '../abilities/tasks-lifecycle.ability.js';

export const PrepareTaskFilters = () => Interaction.where('#actor binds the fixed real Matcha Agent and all its existing session task snapshots', async actor => {
  await notes().set('taskFilters', await actor.abilityTo(TasksLifecycle).prepareFilters()).performAs(actor);
});
export const ObserveTaskFilters = (phase: string) => Interaction.where(`#actor independently reconciles ${phase} with unchanged native task and todo facts`, async actor => {
  const ui = await actor.answer(notes<{
    taskFiltersUi: Parameters<TasksLifecycle['observeFilters']>[1];
  }>().get('taskFiltersUi'));
  await actor.abilityTo(TasksLifecycle).observeFilters(phase, ui);
});
