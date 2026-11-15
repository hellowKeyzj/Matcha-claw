import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Navigate, Select, isEnabled } from '@serenity-js/web';
import { BindMatchaLifecycleSession, CreateOwnedLifecycleTask, ObserveMatchaLifecycle, RunOwnedLifecycleTask } from '../interactions/tasks-lifecycle.interaction.js';
import { TasksLifecyclePage } from '../pages/tasks-lifecycle.page.js';
import { TaskFiltersEmptyDay, TaskFiltersObservation, TaskFiltersPopulatedDay, TaskFiltersScope } from '../questions/task-filters.question.js';
import { MatchaLifecycleIsBound, OwnedLifecycleTask, OwnedTaskTitleCount, TaskCenterLifecycleDetail, TaskCenterOwnedStatus } from '../questions/tasks-lifecycle.question.js';
import { EnterChat } from './chat.task.js';
import { GoToTaskFilters, OpenTaskFilters, SetTaskDate, SetTaskStatus, SetTaskWindow, UseMatchaTaskFilters } from './task-filters.task.js';
import { CleanupTaskLifecycle, CompleteLifecycleTask, DeleteLifecycleTaskThroughUi, OpenOwnedTaskDetail } from './tasks-lifecycle.task.js';

const Observe = (phase: string, detail = false) => Task.where(`#actor independently checks ${phase} Matcha task projection and untouched foreign tasks/todos`,
  Wait.upTo(Duration.ofSeconds(45)).until(TasksLifecyclePage.refresh, isEnabled()),
  notes().set('matchaLifecycleUi', TaskFiltersObservation()),
  notes().set('matchaLifecycleDetail', detail ? TaskCenterLifecycleDetail() : null), ObserveMatchaLifecycle(phase),
);
const RefreshOwned = (status: 'pending' | 'in_progress' | 'completed') => Task.where(`#actor refreshes and opens its exact ${status} task`,
  SetTaskWindow('all'), SetTaskStatus('all'),
  Wait.upTo(Duration.ofSeconds(45)).until(TasksLifecyclePage.refresh, isEnabled()), Click.on(TasksLifecyclePage.refresh),
  OpenOwnedTaskDetail(), Ensure.that(TaskCenterOwnedStatus(), equals(status)),
);
export const ReopenMatchaLifecycle = () => Task.where('#actor reopens only the original Matcha Agent task scope',
  GoToTaskFilters(), UseMatchaTaskFilters(), Select.value(TaskFiltersScope()).from(TasksLifecyclePage.scope),
  SetTaskWindow('all'), SetTaskStatus('all'),
  Wait.upTo(Duration.ofSeconds(45)).until(TasksLifecyclePage.refresh, isEnabled()), Click.on(TasksLifecyclePage.refresh),
);
export const CreateMatchaLifecycle = () => Task.where('#actor creates one UUID-owned Matcha task through the public API absent from the UI',
  OpenTaskFilters(), BindMatchaLifecycleSession(), CreateOwnedLifecycleTask(),
  Ensure.that(OwnedLifecycleTask().status, equals('pending')), RefreshOwned('pending'), Observe('pending-detail', true),
);
export const BrowseNonemptyMatchaTasks = () => Task.where('#actor verifies nonempty pending/running/completed filters, details, dates and same-Renderer reload',
  SetTaskStatus('waiting'), Ensure.that(OwnedTaskTitleCount(), equals(1)), Observe('pending-waiting'),
  SetTaskStatus('running'), Ensure.that(OwnedTaskTitleCount(), equals(0)), Observe('pending-running-excluded'),
  SetTaskStatus('completed'), Ensure.that(OwnedTaskTitleCount(), equals(0)), Observe('pending-completed-excluded'),
  SetTaskStatus('incomplete'), Ensure.that(OwnedTaskTitleCount(), equals(1)), Observe('pending-incomplete'),
  SetTaskWindow('7d'), Ensure.that(OwnedTaskTitleCount(), equals(1)), Observe('pending-7d'),
  SetTaskWindow('30d'), Ensure.that(OwnedTaskTitleCount(), equals(1)), Observe('pending-30d'),
  SetTaskWindow('custom'), SetTaskDate('from', TaskFiltersPopulatedDay()), SetTaskDate('to', TaskFiltersPopulatedDay()),
  Ensure.that(OwnedTaskTitleCount(), equals(1)), Observe('pending-custom-included'),
  SetTaskDate('from', TaskFiltersEmptyDay()), SetTaskDate('to', TaskFiltersEmptyDay()), Ensure.that(OwnedTaskTitleCount(), equals(0)), Observe('pending-custom-excluded'),
  Click.on(TasksLifecyclePage.clearFilters), Wait.until(TasksLifecyclePage.clearFilterButtons.count(), equals(0)), Observe('pending-cleared'),
  RunOwnedLifecycleTask(), RefreshOwned('in_progress'), Observe('running-detail', true),
  SetTaskStatus('running'), Ensure.that(OwnedTaskTitleCount(), equals(1)), Observe('running-included'),
  SetTaskStatus('waiting'), Ensure.that(OwnedTaskTitleCount(), equals(0)), Observe('running-waiting-excluded'),
  SetTaskStatus('all'), Navigate.reloadPage(), ReopenMatchaLifecycle(), OpenOwnedTaskDetail(),
  Ensure.that(TaskCenterOwnedStatus(), equals('in_progress')), Observe('running-reloaded', true),
  EnterChat(), CompleteLifecycleTask(), ReopenMatchaLifecycle(), OpenOwnedTaskDetail(),
  Ensure.that(TaskCenterOwnedStatus(), equals('completed')), Observe('completed-detail', true),
  SetTaskStatus('completed'), Ensure.that(OwnedTaskTitleCount(), equals(1)), Observe('completed-included'),
  SetTaskStatus('incomplete'), Ensure.that(OwnedTaskTitleCount(), equals(0)), Observe('completed-incomplete-excluded'),
  SetTaskStatus('all'), OpenOwnedTaskDetail(), DeleteLifecycleTaskThroughUi(), Ensure.that(OwnedTaskTitleCount(), equals(0)), Observe('restored'),
);
export const CleanupMatchaLifecycle = () => Task.where('#actor independently restores only the settled exact owned task through Task Center',
  Check.whether(MatchaLifecycleIsBound(), equals(true)).andIfSo(
    CleanupTaskLifecycle(ReopenMatchaLifecycle()), ReopenMatchaLifecycle(), Observe('restored'),
  ),
);
