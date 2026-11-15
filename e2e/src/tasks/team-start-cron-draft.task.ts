import { equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Select } from '@serenity-js/web';
import { ObserveTeamStartCron, PrepareTeamCanvas, PrepareTeamNodeDraft } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamNodeDraft } from '../questions/team-boundaries.question.js';

export const ExerciseOwnedTeamStartCronDraft = () => Task.where('#actor previews preset and custom Cron drafts, rejects invalid Save and cancels without changing the native Start trigger',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamNodeDraft(),
  notes().set('teamNodeEditorOwned', true), Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Select.value('cron').from(TeamBoundariesPage.nodeTrigger), ObserveTeamStartCron('default'),
  Select.value('hourly').from(TeamBoundariesPage.nodeSchedule), ObserveTeamStartCron('hourly'),
  Select.value('custom').from(TeamBoundariesPage.nodeSchedule), Enter.theValue('17').into(TeamBoundariesPage.nodeCronMinutes), ObserveTeamStartCron('custom-minutes'),
  Select.value('intervalHours').from(TeamBoundariesPage.nodeCronKind), Enter.theValue('3').into(TeamBoundariesPage.nodeCronHours), ObserveTeamStartCron('custom-hours'),
  Select.value('dailyAt').from(TeamBoundariesPage.nodeCronKind), Enter.theValue('14:23').into(TeamBoundariesPage.nodeCronTime), ObserveTeamStartCron('custom-daily'),
  Select.value('intervalMinutes').from(TeamBoundariesPage.nodeCronKind), Enter.theValue('60').into(TeamBoundariesPage.nodeCronMinutes), ObserveTeamStartCron('invalid-minutes'),
  Click.on(TeamBoundariesPage.saveNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamStartCron('invalid-save-rejected'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamStartCron('reopened'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);
