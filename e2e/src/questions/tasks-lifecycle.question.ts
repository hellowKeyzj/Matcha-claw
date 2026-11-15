import { Question, notes } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { TasksLifecyclePage } from '../pages/tasks-lifecycle.page.js';

type LifecycleNotes = {
  tasksLifecyclePrivateMarker: string;
  tasksLifecycleRejections: { rejected: boolean[]; privateDataWasExposed: boolean };
  tasksLifecycleOwnedTask: { id: string; subject: string; description: string; status: string };
  tasksLifecycleUpdateRejection: { rejected: boolean; privateDataWasExposed: boolean };
  tasksLifecycleCompleted: boolean;
  tasksLifecycleDeleted: boolean;
  tasksLifecycleCleanupTarget: boolean;
  tasksLifecycleRuntime: string;
  tasksLifecycleOwnDialog: boolean;
};

export const MatchaLifecycleIsBound = () => notes().has('matchaLifecycleBound');
export const LifecyclePrivateMarker = () => notes<LifecycleNotes>().get('tasksLifecyclePrivateMarker');
export const InvalidTaskRejections = () => notes<LifecycleNotes>().get('tasksLifecycleRejections').rejected;
export const TaskRequestExposedPrivateData = () => notes<LifecycleNotes>().get('tasksLifecycleRejections').privateDataWasExposed;
export const OwnedLifecycleTask = () => notes<LifecycleNotes>().get('tasksLifecycleOwnedTask');
export const LifecycleCompletionWasApplied = () => notes<LifecycleNotes>().get('tasksLifecycleCompleted');
export const LifecycleDeletionWasConfirmed = () => notes<LifecycleNotes>().get('tasksLifecycleDeleted');
export const TaskCenterOwnedStatus = () => Attribute.called('aria-label').of(TasksLifecyclePage.rowStatus(OwnedLifecycleTask().subject));
export const TaskCenterOwnedId = () => Text.of(TasksLifecyclePage.detailId(OwnedLifecycleTask().subject));
export const TaskCenterOwnedDetail = () => Text.of(TasksLifecyclePage.detail(OwnedLifecycleTask().subject));
export const TaskCenterErrorCount = () => TasksLifecyclePage.errors.count();
export const TaskCenterLifecycleDetail = () => Question.about('the exact selected lifecycle task detail', async actor => ({
  id: await actor.answer(TaskCenterOwnedId()), status: await actor.answer(TaskCenterOwnedStatus()), text: await actor.answer(TaskCenterOwnedDetail()),
}));
export const InvalidLifecycleUpdateWasRejected = () => notes<LifecycleNotes>().get('tasksLifecycleUpdateRejection').rejected;
export const LifecycleUpdateExposedPrivateData = () => notes<LifecycleNotes>().get('tasksLifecycleUpdateRejection').privateDataWasExposed;
export const OwnedTaskTitleCount = () => TasksLifecyclePage.matchingTitles(OwnedLifecycleTask().subject).count();
export const OwnedTaskTitleIsVisible = () => TasksLifecyclePage.title(OwnedLifecycleTask().subject).isVisible();
export const LifecycleHasCleanupTarget = () => notes<LifecycleNotes>().get('tasksLifecycleCleanupTarget');
export const LifecyclePreviousRuntime = () => notes<LifecycleNotes>().get('tasksLifecycleRuntime');
export const LifecycleRuntimeWasSaved = () => notes<LifecycleNotes>().has('tasksLifecycleRuntime');
export const LifecycleOpenedOwnDialog = () => notes<LifecycleNotes>().has('tasksLifecycleOwnDialog');
