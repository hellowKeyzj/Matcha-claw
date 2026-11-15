import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Select, Value, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamStartCronSave, PrepareTeamCanvas, PrepareTeamNodeDraft, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamNodeDraft } from '../questions/team-boundaries.question.js';
import { DismissOwnedTeamNodeDraft } from './team-node-draft.task.js';

export const ExerciseOwnedTeamStartCronSave = () => Task.where('#actor saves its exact custom Cron, reopens the persisted schedule and restores the manual Start without arming or executing its Run',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamNodeDraft(),
  ObserveTeamStartCronSave('before'), notes().set('teamNodeEditorOwned', true),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Select.value('cron').from(TeamBoundariesPage.nodeTrigger), Select.value('custom').from(TeamBoundariesPage.nodeSchedule),
  Enter.theValue('17').into(TeamBoundariesPage.nodeCronMinutes), ObserveTeamStartCronSave('draft'),
  Ensure.that(TeamBoundariesPage.saveNode, isEnabled()), ArmTeamNodeSave('save'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamStartCronSave('saved'),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  ObserveTeamStartCronSave('reopened'), Ensure.that(Value.of(TeamBoundariesPage.nodeTitle), equals(TeamNodeDraft().original)),
  Select.value('manual').from(TeamBoundariesPage.nodeTrigger), Ensure.that(TeamBoundariesPage.saveNode, isEnabled()),
  ArmTeamNodeSave('restore'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamStartCronSave('restored'),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  ObserveTeamStartCronSave('manual-reopened'), Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const ReconcileOwnedTeamStartCronSave = () => Task.where('#actor reconciles only its original Cron graph Call and dismisses its owned editor before independent Team cleanup',
  ReconcileTeamNodeSave(), DismissOwnedTeamNodeDraft(),
);
