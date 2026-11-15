import { Question, notes } from '@serenity-js/core';
import { Attribute, Selected, Text, Value } from '@serenity-js/web';
import { AccountPage } from '../pages/account.page.js';
import { TasksLifecyclePage } from '../pages/tasks-lifecycle.page.js';

type Status = 'all' | 'running' | 'waiting' | 'completed' | 'incomplete';
type FilterNotes = {
  taskFilters: { runtimeName: string; scope: string; populatedDay: string; emptyDay: string };
  taskFiltersRuntime: string;
  taskFiltersScope: string;
  taskFiltersSidebarCollapsed: boolean;
};
export const TaskFilterLabel = (status: Status) => new Map<Status, RegExp>([
  ['all', /^(All|全部)$/], ['running', /^(Running|执行中)$/], ['waiting', /^(Waiting|等待中)$/],
  ['completed', /^(Completed|已完成)$/], ['incomplete', /^(Incomplete|未完成)$/],
]).get(status)!;
export const TaskFiltersPrepared = () => notes<FilterNotes>().has('taskFilters');
export const TaskFiltersRuntimeSaved = () => notes<FilterNotes>().has('taskFiltersRuntime');
export const TaskFiltersPreviousRuntime = () => notes<FilterNotes>().get('taskFiltersRuntime');
export const TaskFiltersPreviousScope = () => notes<FilterNotes>().get('taskFiltersScope');
export const TaskFiltersScope = () => notes<FilterNotes>().get('taskFilters').scope;
export const TaskFiltersPopulatedDay = () => notes<FilterNotes>().get('taskFilters').populatedDay;
export const TaskFiltersEmptyDay = () => notes<FilterNotes>().get('taskFilters').emptyDay;
export const TaskFiltersSidebarCollapsed = () => AccountPage.expandSidebar.isVisible();
export const TaskFiltersSidebarWasCollapsed = () => notes<FilterNotes>().get('taskFiltersSidebarCollapsed');
export const TaskFiltersSelectedRuntime = () => Question.about('the actual selected management runtime name', async actor =>
  await actor.answer(TasksLifecyclePage.runtimeImages.count()) === 1
    ? await actor.answer(Attribute.called('aria-label').of(TasksLifecyclePage.runtimeImages.first()))
    : await actor.answer(Attribute.called('aria-label').of(TasksLifecyclePage.selectedRuntime)),
);
export const TaskFiltersObservation = () => Question.about('the task filter controls, exact counts and currently rendered task rows', async actor => {
  const label = await actor.answer(Attribute.called('aria-label').of(TasksLifecyclePage.selectedFilters.first()));
  const status = new Map<string, Status>([['All', 'all'], ['全部', 'all'], ['Running', 'running'], ['执行中', 'running'],
    ['Waiting', 'waiting'], ['等待中', 'waiting'], ['Completed', 'completed'], ['已完成', 'completed'], ['Incomplete', 'incomplete'], ['未完成', 'incomplete']]).get(label ?? '');
  if (await actor.answer(TasksLifecyclePage.selectedFilters.count()) !== 1 || !status) throw new Error('Exactly one real task status filter must be selected');
  const counts: string[] = [];
  for (const value of ['all', 'running', 'waiting', 'completed', 'incomplete'] as const) counts.push(await actor.answer(Text.of(TasksLifecyclePage.count(TaskFilterLabel(value)))));
  const statuses: string[] = [];
  const rows = await actor.answer(TasksLifecyclePage.statuses.count());
  for (let index = 0; index < rows; index++) statuses.push((await actor.answer(Attribute.called('aria-label').of(TasksLifecyclePage.statuses.nth(index)))) ?? '');
  const custom = await actor.answer(TasksLifecyclePage.dateFields.count()) === 2;
  return {
    runtime: await actor.answer(TaskFiltersSelectedRuntime()), scope: await actor.answer(Selected.valueOf(TasksLifecyclePage.scope)),
    window: await actor.answer(Selected.valueOf(TasksLifecyclePage.timeRange)), status, counts,
    from: custom ? await actor.answer(Value.of(TasksLifecyclePage.dateFrom)) : '',
    to: custom ? await actor.answer(Value.of(TasksLifecyclePage.dateTo)) : '',
    titles: await actor.answer(Text.ofAll(TasksLifecyclePage.titles)), statuses,
    empty: await actor.answer(Text.ofAll(TasksLifecyclePage.empty)), errors: await actor.answer(Text.ofAll(TasksLifecyclePage.errors)),
    refreshEnabled: await actor.answer(TasksLifecyclePage.refresh.isEnabled()), dialogs: await actor.answer(TasksLifecyclePage.openCalendars.count()), at: Date.now(),
  };
});
