import { Ensure, equals, isLessThan, matches } from '@serenity-js/assertions';
import { Check, Duration, Log, Question, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Enter, TakeScreenshot, Text, Value, isEnabled, isVisible } from '@serenity-js/web';
import {
  ArmScheduledTaskTrigger, ConfirmScheduledStatusRestored, ConfirmScheduledTaskDeletion, ConfirmScheduledTaskDraftUnchanged, FindScheduledTaskCleanupTarget,
  MarkScheduledTaskSubmission, ObserveCreatedScheduledTask, ObserveScheduledStatus, ObserveScheduledTask, ObserveScheduledTaskExecution,
  PrepareScheduledStatusFilters, PrepareScheduledTask, PrepareScheduledTaskDraft, ReadScheduledTaskRoute, RememberScheduledTaskBaseline, RequireScheduledExecutionPrerequisites,
  SendMalformedScheduledTaskTrigger, VisitLegacyCronRoute,
} from '../interactions/scheduled-tasks.interaction.js';
import { AccountPage } from '../pages/account.page.js';
import { ChatPage } from '../pages/chat.page.js';
import { ScheduledTasksPage } from '../pages/scheduled-tasks.page.js';
import {
  OwnedScheduledTask, ScheduledTaskEditDate, ScheduledTaskEditMessage, ScheduledTaskEditName, ScheduledTaskEditTime,
  ScheduledTaskEnabledState, ScheduledTaskHasCleanupTarget, ScheduledTaskInput, ScheduledTaskMessage,
  ScheduledTaskOpenedOwnDialog, ScheduledTaskPreviousRuntime, ScheduledTaskRuntimeWasSaved, ScheduledTaskStatusIsReady,
  ScheduledTaskStatusLabel, ScheduledTaskStatusObservation, ScheduledTaskTabSelected, ScheduledTaskTitle,
} from '../questions/scheduled-tasks.question.js';
import type { ScheduledTaskStatus } from '../questions/scheduled-tasks.question.js';
import { EnterChat } from './chat.task.js';

const EnterScheduledTaskCenter = () => Task.where('#actor opens the current scheduled-task panel',
  Check.whether(ChatPage.switchboard, isVisible()).andIfSo(Click.on(ChatPage.switchboardBackdrop)),
  Click.on(ScheduledTasksPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.tab, isVisible()), Click.on(ScheduledTasksPage.tab),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(0)),
);

export const OpenScheduledTaskCenter = () => Task.where('#actor opens the current OpenClaw scheduled-task panel',
  EnterScheduledTaskCenter(),
  Check.whether(ScheduledTasksPage.openClawChoice, isVisible()).andIfSo(
    Check.whether(ScheduledTaskRuntimeWasSaved(), equals(false)).andIfSo(
      notes().set('scheduledTaskRuntime', Attribute.called('aria-label').of(ScheduledTasksPage.selectedRuntime)),
    ),
    Click.on(ScheduledTasksPage.openClawChoice),
  ).otherwise(Ensure.that(ScheduledTasksPage.openClawOnly, isVisible())),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.create, isEnabled()),
  Click.on(ScheduledTasksPage.all), Ensure.that(ScheduledTaskTabSelected(), equals('true')),
);

const cronDraftName = 'E2E unsaved schedule';
const cronDraftMessage = 'Draft only. Do not run.';
const cronDraftExpression = '0 18 * * *';
const cronDraftPastDate = '2000-01-01';
const cronDraftPreview = () => Text.of(ScheduledTasksPage.createSchedulePreview);
const morningPreview = /^(下次运行：|Next run: ).*\b0?9:00(?::00)?(?:\s*AM)?\s*$/i;
const eveningPreview = /^(下次运行：|Next run: ).*\b(?:18:00(?::00)?|6:00(?::00)?\s*PM)\s*$/i;
const cronMessage = {
  name: /^(请输入任务名称|Please enter a task name)$/,
  message: /^(请输入消息|Please enter a message)$/,
  schedule: /^(请选择或输入调度计划|Please select or enter a schedule)$/,
  past: /^(单次任务时间必须晚于当前时间|One-time task time must be in the future)$/,
} as const;

const RecordCronDraft = (phase: string) => Log.the(Question.fromObject({
  cronDraftPhase: phase, name: Value.of(ScheduledTasksPage.createName), message: Value.of(ScheduledTasksPage.createMessage),
  preview: cronDraftPreview(), cronFields: ScheduledTasksPage.createCronInputs.count(), dateFields: ScheduledTasksPage.createDateInputs.count(),
}));
const RejectCronDraft = (field: keyof typeof cronMessage) => {
  const matchingToast = Text.ofAll(ScheduledTasksPage.validationMessages).as(texts => texts.filter(text => cronMessage[field].test(text)));
  return Task.where(`#actor sees the ${field} validation without closing the schedule draft`,
    Ensure.that(matchingToast, equals([])), Click.on(ScheduledTasksPage.createSubmit),
    Wait.until(matchingToast.as(texts => texts.length), equals(1)), Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)),
    Log.the(Question.fromObject({ cronDraftValidation: field, text: matchingToast })),
  );
};
const OpenCronCreationForm = () => Task.where('#actor opens a blank creation form without claiming any existing scheduled job',
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(0)), notes().set('scheduledTaskOwnDialog', true),
  Click.on(ScheduledTasksPage.create), Wait.until(ScheduledTasksPage.createDialog, isVisible()),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)),
  Ensure.that(Value.of(ScheduledTasksPage.createName), equals('')), Ensure.that(Value.of(ScheduledTasksPage.createMessage), equals('')),
  Ensure.that(ScheduledTasksPage.createCronInputs.count(), equals(0)), Ensure.that(ScheduledTasksPage.createDateInputs.count(), equals(0)),
  Ensure.that(cronDraftPreview(), matches(morningPreview)),
);
const CancelCronCreationForm = () => Task.where('#actor cancels only the unsaved creation form',
  Click.on(ScheduledTasksPage.createCancel), Wait.until(ScheduledTasksPage.dialogs.count(), equals(0)),
);
const ExpandScheduledTaskNavigation = () => Task.where('#actor enters Chat and opens the original navigation if necessary',
  EnterChat(), notes().set('scheduledTaskSidebarCollapsed', AccountPage.expandSidebar.isVisible()),
  Check.whether(AccountPage.expandSidebar, isVisible()).andIfSo(Click.on(AccountPage.expandSidebar)),
);

export const RestoreScheduledTaskNavigation = () => Task.where('#actor returns to Chat and restores the original sidebar visibility',
  EnterChat(),
  Check.whether(notes<{ scheduledTaskSidebarCollapsed: boolean }>().has('scheduledTaskSidebarCollapsed'), equals(true)).andIfSo(
    Check.whether(notes<{ scheduledTaskSidebarCollapsed: boolean }>().get('scheduledTaskSidebarCollapsed'), equals(true)).andIfSo(
      Check.whether(AccountPage.collapseSidebar, isVisible()).andIfSo(Click.on(AccountPage.collapseSidebar)),
    ),
    Ensure.that(AccountPage.expandSidebar.isVisible(), equals(notes<{ scheduledTaskSidebarCollapsed: boolean }>().get('scheduledTaskSidebarCollapsed'))),
  ),
);

export const OpenScheduledTaskDraft = () => Task.where('#actor starts an OpenClaw draft with the real job inventory as a baseline',
  ExpandScheduledTaskNavigation(), OpenScheduledTaskCenter(), PrepareScheduledTaskDraft(), OpenCronCreationForm(), RecordCronDraft('initial'),
);
export const VerifyScheduledTaskDraft = () => Task.where('#actor validates incomplete input, switches schedules, and discards the draft',
  RejectCronDraft('name'), Enter.theValue(cronDraftName).into(ScheduledTasksPage.createName), RejectCronDraft('message'),
  Enter.theValue(cronDraftMessage).into(ScheduledTasksPage.createMessage), Click.on(ScheduledTasksPage.createCustom),
  Enter.theValue(' ').into(ScheduledTasksPage.createCron), RejectCronDraft('schedule'),
  Enter.theValue(cronDraftExpression).into(ScheduledTasksPage.createCron), Click.on(ScheduledTasksPage.createOnce),
  Ensure.that(ScheduledTasksPage.createCronInputs.count(), equals(0)),
  Enter.theValue(cronDraftPastDate).into(ScheduledTasksPage.createDate), Enter.theValue('00:00').into(ScheduledTasksPage.createTime),
  Ensure.that(Value.of(ScheduledTasksPage.createDate), equals(cronDraftPastDate)), RejectCronDraft('past'), RecordCronDraft('once'),
  Click.on(ScheduledTasksPage.createPeriodic), Ensure.that(ScheduledTasksPage.createDateInputs.count(), equals(0)),
  Ensure.that(Value.of(ScheduledTasksPage.createCron), equals(cronDraftExpression)),
  Ensure.that(Value.of(ScheduledTasksPage.createName), equals(cronDraftName)), Ensure.that(Value.of(ScheduledTasksPage.createMessage), equals(cronDraftMessage)),
  Ensure.that(cronDraftPreview(), matches(eveningPreview)),
  Log.the(Question.fromObject({ cronDraftExpression: Value.of(ScheduledTasksPage.createCron) })),
  RecordCronDraft('recurring'), TakeScreenshot.of('Unsent Cron expression restored after schedule switch'),
  CancelCronCreationForm(), OpenCronCreationForm(), RecordCronDraft('reopened'), CancelCronCreationForm(),
);
export const VerifyScheduledTaskDraftUnchanged = () => Task.where('#actor checks native Cron receipts after the creation draft has been discarded',
  ConfirmScheduledTaskDraftUnchanged(),
);
const SelectScheduledPeer = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor selects the real ${runtime} scheduled-task endpoint`,
  Click.on(runtime === 'openclaw' ? ScheduledTasksPage.openClawChoice : ScheduledTasksPage.matchaChoice),
  Wait.until(Attribute.called('aria-label').of(ScheduledTasksPage.selectedRuntime), matches(runtime === 'openclaw' ? /OpenClaw/i : /Matcha Agent/i)),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTaskStatusIsReady(), equals(true)),
);
const RecordScheduledStatus = (runtime: 'openclaw' | 'matcha-agent', status: ScheduledTaskStatus, phase: string) => Task.where(`#actor records the ${phase} scheduled-task status view`,
  notes().set('scheduledStatusUi', ScheduledTaskStatusObservation()), ObserveScheduledStatus(runtime, status, phase),
);
const VerifyOpenClawStatus = (status: ScheduledTaskStatus, phase: string = `openclaw-${status}`) => Task.where(`#actor selects and verifies the ${status} scheduled-task filter`,
  Click.on(ScheduledTasksPage.statusFilter(ScheduledTaskStatusLabel(status))),
  RecordScheduledStatus('openclaw', status, phase),
);
export const OpenScheduledTaskStatuses = () => Task.where('#actor reaches scheduled tasks and reads both real runtime inventories',
  ExpandScheduledTaskNavigation(), EnterScheduledTaskCenter(),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.openClawChoice, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.matchaChoice, isVisible()),
  notes().set('scheduledTaskRuntime', Attribute.called('aria-label').of(ScheduledTasksPage.selectedRuntime)),
  SelectScheduledPeer('openclaw'), PrepareScheduledStatusFilters(), RecordScheduledStatus('openclaw', 'all', 'openclaw-before'),
  CreateIndependentScheduledTask(), notes().set('scheduledStatusCreated', true), RecordScheduledStatus('openclaw', 'all', 'openclaw-all'),
);
export const BrowseScheduledTaskStatuses = () => Task.where('#actor verifies exact filter membership before and after pausing only the far-future test job',
  VerifyOpenClawStatus('active'), VerifyOpenClawStatus('paused', 'openclaw-paused-before'),
  Click.on(ScheduledTasksPage.all), SetOwnedScheduledTaskEnabled(false), VerifyOpenClawStatus('paused'), VerifyOpenClawStatus('active', 'openclaw-active-after'),
  VerifyOpenClawStatus('running'), VerifyOpenClawStatus('failed'), TakeScreenshot.of('OpenClaw scheduled tasks with the failed status filter'),
  SelectScheduledPeer('matcha-agent'), RecordScheduledStatus('matcha-agent', 'all', 'matcha-all'),
  Click.on(ScheduledTasksPage.statusFilter(ScheduledTaskStatusLabel('paused'))), RecordScheduledStatus('matcha-agent', 'paused', 'matcha-paused'),
  SelectScheduledPeer('openclaw'), RecordScheduledStatus('openclaw', 'all', 'openclaw-returned'), DeleteOwnedScheduledTask(),
);
export const VerifyScheduledTaskStatusesRestored = () => Task.where('#actor verifies the original inventories and only the owned fixture changes', ConfirmScheduledStatusRestored());

export const VisitScheduledTaskEntry = () => Task.where('#actor reaches the same scheduled panel through Task Center and the retained Cron redirect',
  EnterChat(), OpenScheduledTaskCenter(), ReadScheduledTaskRoute('entry'),
  VisitLegacyCronRoute(), Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTaskTabSelected(), equals('true')),
  Ensure.that(ScheduledTasksPage.create, isVisible()), ReadScheduledTaskRoute('legacy'),
);

export const CreateIndependentScheduledTask = (mode: 'manage' | 'trigger' = 'manage') => Task.where('#actor creates one far-future job through the current scheduled-task form',
  EnterChat(), PrepareScheduledTask(mode),
  ...(mode === 'trigger' ? [RequireScheduledExecutionPrerequisites()] : []),
  OpenScheduledTaskCenter(), RememberScheduledTaskBaseline(),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(0)), notes().set('scheduledTaskOwnDialog', true),
  Click.on(ScheduledTasksPage.create), Wait.until(ScheduledTasksPage.createDialog, isVisible()),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)),
  Enter.theValue(ScheduledTaskInput().initialName).into(ScheduledTasksPage.createName),
  Enter.theValue(ScheduledTaskInput().message).into(ScheduledTasksPage.createMessage),
  Click.on(ScheduledTasksPage.createOnce),
  Enter.theValue(ScheduledTaskInput().initialSchedule.date).into(ScheduledTasksPage.createDate),
  Enter.theValue(ScheduledTaskInput().initialSchedule.time).into(ScheduledTasksPage.createTime),
  Wait.until(ScheduledTasksPage.createSubmit, isEnabled()),
  MarkScheduledTaskSubmission('create'), Click.on(ScheduledTasksPage.createSubmit),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.dialogs.count(), equals(0)),
  ObserveCreatedScheduledTask(),
  Wait.until(ScheduledTasksPage.card(OwnedScheduledTask().selector), isVisible()),
  Ensure.that(ScheduledTaskTitle(), equals(ScheduledTaskInput().initialName)),
  Ensure.that(ScheduledTaskMessage(), equals(ScheduledTaskInput().message)),
  Ensure.that(ScheduledTaskEnabledState(), equals('true')),
);

export const RefreshOwnedScheduledTask = () => Task.where('#actor refreshes the scheduled list and verifies the same persisted job',
  Wait.until(ScheduledTasksPage.refresh, isEnabled()), Click.on(ScheduledTasksPage.refresh),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.refresh, isEnabled()),
  ObserveScheduledTask(false, true), Ensure.that(ScheduledTaskTitle(), equals(ScheduledTaskInput().initialName)),
  Ensure.that(ScheduledTaskMessage(), equals(ScheduledTaskInput().message)),
);

export const SetOwnedScheduledTaskEnabled = (enabled: boolean) => Task.where(`#actor ${enabled ? 'resumes' : 'pauses'} its exact scheduled job once`,
  Wait.until(ScheduledTasksPage.toggle(OwnedScheduledTask().selector), isEnabled()),
  Ensure.that(ScheduledTaskEnabledState(), equals(String(!enabled))),
  MarkScheduledTaskSubmission('toggle'), Click.on(ScheduledTasksPage.toggle(OwnedScheduledTask().selector)),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTaskEnabledState(), equals(String(enabled))),
  ObserveScheduledTask(false, enabled),
);

export const EditOwnedScheduledTask = (mode: 'manage' | 'trigger' = 'manage') => Task.where('#actor edits the paused exact job using its existing form values',
  Ensure.that(ScheduledTaskEnabledState(), equals('false')),
  Wait.until(ScheduledTasksPage.edit(OwnedScheduledTask().selector), isEnabled()),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(0)), notes().set('scheduledTaskOwnDialog', true),
  Click.on(ScheduledTasksPage.edit(OwnedScheduledTask().selector)), Wait.until(ScheduledTasksPage.editDialog, isVisible()),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)),
  Ensure.that(ScheduledTaskEditName(), equals(ScheduledTaskInput().initialName)),
  Ensure.that(ScheduledTaskEditMessage(), equals(ScheduledTaskInput().message)),
  Ensure.that(ScheduledTaskEditDate(), equals(ScheduledTaskInput().initialSchedule.date)),
  Ensure.that(ScheduledTaskEditTime(), equals(ScheduledTaskInput().initialSchedule.time)),
  Enter.theValue(ScheduledTaskInput().updatedName).into(ScheduledTasksPage.editName),
  Enter.theValue(ScheduledTaskInput().updatedMessage).into(ScheduledTasksPage.editMessage),
  ...(mode === 'trigger' ? [
    Click.on(ScheduledTasksPage.editPeriodic), Click.on(ScheduledTasksPage.editCustom),
    Enter.theValue('0 0 29 2 *').into(ScheduledTasksPage.editCron),
  ] : [
    Enter.theValue(ScheduledTaskInput().updatedSchedule.date).into(ScheduledTasksPage.editDate),
    Enter.theValue(ScheduledTaskInput().updatedSchedule.time).into(ScheduledTasksPage.editTime),
  ]),
  Wait.until(ScheduledTasksPage.editSubmit, isEnabled()), MarkScheduledTaskSubmission('update'), Click.on(ScheduledTasksPage.editSubmit),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.dialogs.count(), equals(0)),
  ObserveScheduledTask(true, false),
  Ensure.that(ScheduledTaskTitle(), equals(ScheduledTaskInput().updatedName)),
  Ensure.that(ScheduledTaskMessage(), equals(ScheduledTaskInput().updatedMessage)),
  Ensure.that(ScheduledTaskEnabledState(), equals('false')),
);

export const DeleteOwnedScheduledTask = () => Task.where('#actor deletes only its exact UUID-owned Cron card through the existing confirmation UI',
  Wait.until(ScheduledTasksPage.delete(OwnedScheduledTask().selector), isEnabled()),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(0)), notes().set('scheduledTaskOwnDialog', true),
  Click.on(ScheduledTasksPage.delete(OwnedScheduledTask().selector)), Wait.until(ScheduledTasksPage.confirmation, isVisible()),
  Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)), Ensure.that(ScheduledTasksPage.deleteMessage, isVisible()),
  Wait.until(ScheduledTasksPage.confirmDelete, isEnabled()), MarkScheduledTaskSubmission('delete'), Click.on(ScheduledTasksPage.confirmDelete),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.dialogs.count(), equals(0)), ConfirmScheduledTaskDeletion(),
  Ensure.eventually(ScheduledTasksPage.card(OwnedScheduledTask().selector).isVisible(), equals(false)),
);

export const TriggerOwnedScheduledTask = () => Task.where('#actor manually triggers its paused recurring job once and verifies native completion, not just admission',
  Wait.until(ScheduledTasksPage.trigger(OwnedScheduledTask().selector), isEnabled()),
  ArmScheduledTaskTrigger(), Click.on(ScheduledTasksPage.trigger(OwnedScheduledTask().selector)),
  ObserveScheduledTaskExecution(),
  Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.lastRun(OwnedScheduledTask().selector), isVisible()),
);

export const RejectPrivateMalformedScheduledTaskTrigger = () => Task.where('#actor checks fixed malformed-trigger rejection without reflecting private input',
  EnterChat(), SendMalformedScheduledTaskTrigger(),
);

export const DismissOwnedScheduledTaskDialog = () => Task.where('#actor cancels only its own single scheduled-task dialog without bypassing an overlay',
  Check.whether(ScheduledTaskOpenedOwnDialog(), equals(true)).andIfSo(
    Ensure.that(ScheduledTasksPage.dialogs.count(), isLessThan(2)),
    Check.whether(ScheduledTasksPage.createDialog, isVisible()).andIfSo(
      Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)),
      Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.createCancel, isEnabled()), Click.on(ScheduledTasksPage.createCancel),
    ),
    Check.whether(ScheduledTasksPage.editDialog, isVisible()).andIfSo(
      Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)),
      Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.editCancel, isEnabled()), Click.on(ScheduledTasksPage.editCancel),
    ),
    Check.whether(ScheduledTasksPage.confirmation, isVisible()).andIfSo(
      Ensure.that(ScheduledTasksPage.dialogs.count(), equals(1)),
      Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTasksPage.cancelDelete, isEnabled()), Click.on(ScheduledTasksPage.cancelDelete),
    ),
  ),
);

export const CleanupScheduledTask = () => Task.where('#actor deletes only settled confirmed Cron ownership, never unknown submissions',
  FindScheduledTaskCleanupTarget(),
  Check.whether(ScheduledTaskHasCleanupTarget(), equals(true)).andIfSo(
    OpenScheduledTaskCenter(), Wait.upTo(Duration.ofSeconds(45)).until(ScheduledTaskStatusIsReady(), equals(true)), DeleteOwnedScheduledTask(),
  ),
);

export const RestoreScheduledTaskRuntime = () => Task.where('#actor restores the management runtime changed by this case',
  Check.whether(ScheduledTaskRuntimeWasSaved(), equals(true)).andIfSo(
    Ensure.that(ScheduledTasksPage.dialogs.count(), equals(0)),
    Check.whether(ChatPage.switchboard, isVisible()).andIfSo(Click.on(ChatPage.switchboardBackdrop)),
    Click.on(ScheduledTasksPage.navigation), Wait.until(ScheduledTasksPage.tab, isVisible()),
    Click.on(ScheduledTasksPage.runtime(ScheduledTaskPreviousRuntime())),
    Wait.until(Attribute.called('aria-label').of(ScheduledTasksPage.selectedRuntime), equals(ScheduledTaskPreviousRuntime())),
  ),
);
