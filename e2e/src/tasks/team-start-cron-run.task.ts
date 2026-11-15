import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Select, Text, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamCronRun, PrepareTeamControlRun, ReconcileTeamControlRun, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamControlRun } from '../questions/team-boundaries.question.js';
import { CreateOwnedTeamEdge } from './team-edge-lifecycle.task.js';

export const ExerciseOwnedTeamCronRun = () => Task.where('#actor arms its exact one-minute Cron Start to End graph once, waits for the real clock and verifies a new native trigger batch without model work',
  CreateOwnedTeamEdge(), ObserveTeamCronRun('before'), notes().set('teamNodeEditorOwned', true),
  Click.on(TeamBoundariesPage.canvasNode('[data-node-id="start"]')), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Select.value('cron').from(TeamBoundariesPage.nodeTrigger), Select.value('custom').from(TeamBoundariesPage.nodeSchedule),
  Enter.theValue('1').into(TeamBoundariesPage.nodeCronMinutes), Ensure.that(TeamBoundariesPage.saveNode, isEnabled()),
  ArmTeamNodeSave('save'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ObserveTeamCronRun('configured'), Wait.until(TeamBoundariesPage.runStart, isEnabled()), PrepareTeamControlRun(),
  Click.on(TeamBoundariesPage.runStart), ReconcileTeamControlRun(), ObserveTeamCronRun('armed'),
  Wait.upTo(Duration.ofSeconds(120)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamControlRun().completed)),
  ObserveTeamCronRun('completed'),
);
