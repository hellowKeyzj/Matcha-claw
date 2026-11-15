import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import type { Answerable } from '@serenity-js/core';
import { Attribute, Click, Enter, Navigate, Press, Select, Selected, Value, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveTaskFilters, PrepareTaskFilters } from '../interactions/task-filters.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { TasksLifecyclePage } from '../pages/tasks-lifecycle.page.js';
import {
  TaskFilterLabel, TaskFiltersEmptyDay, TaskFiltersObservation, TaskFiltersPopulatedDay, TaskFiltersPrepared,
  TaskFiltersPreviousRuntime, TaskFiltersPreviousScope, TaskFiltersRuntimeSaved, TaskFiltersScope,
  TaskFiltersSelectedRuntime, TaskFiltersSidebarCollapsed, TaskFiltersSidebarWasCollapsed,
} from '../questions/task-filters.question.js';
import { EnterChat } from './chat.task.js';

export const GoToTaskFilters = () => Task.where('#actor opens the real Task Center long-task page',
  EnterChat(), Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
  Click.on(TasksLifecyclePage.navigation), Wait.until(TasksLifecyclePage.longTasksTab, isVisible()), Click.on(TasksLifecyclePage.longTasksTab),
);
export const UseMatchaTaskFilters = () => Task.where('#actor selects only the declared Matcha task runtime, never as a read-failure fallback',
  Check.whether(TasksLifecyclePage.matchaChoice, isVisible()).andIfSo(Click.on(TasksLifecyclePage.matchaChoice))
    .otherwise(Ensure.that(TasksLifecyclePage.matchaOnly, isVisible())),
  Wait.upTo(Duration.ofSeconds(45)).until(TasksLifecyclePage.refresh, isEnabled()),
);
const RecordTaskFilters = (phase: string) => Task.where(`#actor records ${phase} task filters and complete unchanged public facts`,
  Wait.upTo(Duration.ofSeconds(45)).until(TasksLifecyclePage.refresh, isEnabled()),
  notes().set('taskFiltersUi', TaskFiltersObservation()), ObserveTaskFilters(phase),
);
export const SetTaskStatus = (status: 'all' | 'running' | 'waiting' | 'completed' | 'incomplete') => Task.where(`#actor selects the ${status} task status`,
  Click.on(TasksLifecyclePage.statusFilter(TaskFilterLabel(status))),
  Wait.until(Attribute.called('aria-pressed').of(TasksLifecyclePage.statusFilter(TaskFilterLabel(status))), equals('true')),
);
const SelectTaskStatus = (status: 'all' | 'running' | 'waiting' | 'completed' | 'incomplete') => Task.where(`#actor verifies the ${status} task status`,
  SetTaskStatus(status), RecordTaskFilters(`status-${status}`),
);
export const SetTaskWindow = (window: 'all' | '7d' | '30d' | 'custom') => Task.where(`#actor selects the ${window} task time window`,
  Select.value(window).from(TasksLifecyclePage.timeRange), Wait.until(Selected.valueOf(TasksLifecyclePage.timeRange), equals(window)),
  Wait.until(Attribute.called('aria-pressed').of(TasksLifecyclePage.all), equals('true')),
);
const SelectTaskWindow = (window: 'all' | '7d' | '30d' | 'custom') => Task.where(`#actor verifies the ${window} task time window`,
  SetTaskWindow(window), RecordTaskFilters(`window-${window}`),
);
export const SetTaskDate = (boundary: 'from' | 'to', value: Answerable<string>) => Task.where(`#actor enters the ${boundary} date through the actual date input`,
  Enter.theValue(value).into(boundary === 'from' ? TasksLifecyclePage.dateFrom : TasksLifecyclePage.dateTo),
  Press.the('Enter').in(boundary === 'from' ? TasksLifecyclePage.dateFrom : TasksLifecyclePage.dateTo),
  Press.the('Escape'), Wait.until(TasksLifecyclePage.openCalendars.count(), equals(0)),
  Ensure.that(Value.of(boundary === 'from' ? TasksLifecyclePage.dateFrom : TasksLifecyclePage.dateTo), equals(value)),
);
export const OpenTaskFilters = () => Task.where('#actor opens Task Center and prepares a read-only Matcha filtering baseline',
  EnterChat(), notes().set('taskFiltersSidebarCollapsed', TaskFiltersSidebarCollapsed()), GoToTaskFilters(),
  notes().set('taskFiltersRuntime', TaskFiltersSelectedRuntime()), notes().set('taskFiltersScope', Selected.valueOf(TasksLifecyclePage.scope)),
  UseMatchaTaskFilters(), PrepareTaskFilters(), Select.value(TaskFiltersScope()).from(TasksLifecyclePage.scope),
  Select.value('all').from(TasksLifecyclePage.timeRange), Click.on(TasksLifecyclePage.all),
  Wait.upTo(Duration.ofSeconds(45)).until(TasksLifecyclePage.refresh, isEnabled()), Click.on(TasksLifecyclePage.refresh), RecordTaskFilters('initial'),
);
export const BrowseTaskFilters = () => Task.where('#actor verifies every status, rolling date windows, local custom dates and clear without task mutations',
  SelectTaskStatus('running'), SelectTaskStatus('waiting'), SelectTaskStatus('completed'), SelectTaskStatus('incomplete'), SelectTaskStatus('all'),
  SelectTaskWindow('7d'), SelectTaskWindow('30d'), SelectTaskWindow('all'), SelectTaskWindow('custom'),
  SetTaskDate('from', TaskFiltersPopulatedDay()), SetTaskDate('to', TaskFiltersPopulatedDay()), RecordTaskFilters('custom-selected-day'),
  SetTaskDate('from', TaskFiltersEmptyDay()), SetTaskDate('to', TaskFiltersEmptyDay()), RecordTaskFilters('custom-empty-day'),
  Click.on(TasksLifecyclePage.clearFilters), Wait.until(TasksLifecyclePage.clearFilterButtons.count(), equals(0)), RecordTaskFilters('cleared'),
);
export const ReloadTaskFilters = () => Task.where('#actor reloads the same Renderer and verifies native task facts through the normal local entry',
  Navigate.reloadPage(), GoToTaskFilters(), UseMatchaTaskFilters(), Select.value(TaskFiltersScope()).from(TasksLifecyclePage.scope), RecordTaskFilters('reloaded'),
);
export const ConfirmTaskFiltersRestored = () => Task.where('#actor independently verifies the cleared task filters and original native facts before navigation restoration',
  Check.whether(TaskFiltersPrepared(), equals(true)).andIfSo(
    Press.the('Escape'), Wait.until(TasksLifecyclePage.openCalendars.count(), equals(0)),
    Check.whether(TasksLifecyclePage.clearFilterButtons.count(), equals(1)).andIfSo(Click.on(TasksLifecyclePage.clearFilters)),
    RecordTaskFilters('restored'),
  ),
);
export const RestoreTaskFilters = () => Task.where('#actor restores only its task filters, management runtime, original scope and sidebar',
  Check.whether(TaskFiltersRuntimeSaved(), equals(true)).andIfSo(
    Check.whether(TasksLifecyclePage.longTasksTab, isVisible()).andIfSo().otherwise(GoToTaskFilters()),
    Press.the('Escape'), Wait.until(TasksLifecyclePage.openCalendars.count(), equals(0)),
    Check.whether(TasksLifecyclePage.clearFilterButtons.count(), equals(1)).andIfSo(Click.on(TasksLifecyclePage.clearFilters)),
    Check.whether(TaskFiltersSelectedRuntime(), equals(TaskFiltersPreviousRuntime())).andIfSo().otherwise(Click.on(TasksLifecyclePage.runtime(TaskFiltersPreviousRuntime()))),
    Select.value(TaskFiltersPreviousScope()).from(TasksLifecyclePage.scope), Wait.until(Selected.valueOf(TasksLifecyclePage.scope), equals(TaskFiltersPreviousScope())), EnterChat(),
    Check.whether(TaskFiltersSidebarWasCollapsed(), equals(true)).andIfSo(Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar))),
  ),
);
