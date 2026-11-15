import { equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Press, Select } from '@serenity-js/web';
import { ObserveTeamRuleDraft, PrepareTeamCanvas } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive } from '../questions/team-boundaries.question.js';

export const ExerciseOwnedTeamRuleDraft = () => Task.where('#actor inspects all palette choices, rejects a missing rule, previews four built-in rules and discards its new node without a native graph edit',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)), ObserveTeamRuleDraft('palette-open'),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(0)), ObserveTeamRuleDraft('palette-toggle-closed'),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)), Press.the('Escape'),
  Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(0)), ObserveTeamRuleDraft('palette-escape-closed'),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)), notes().set('teamNodeEditorOwned', true),
  Click.on(TeamBoundariesPage.ruleNodeChoice), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamRuleDraft('empty'),
  Click.on(TeamBoundariesPage.saveNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamRuleDraft('invalid-save-rejected'),
  Select.value('pass_through').from(TeamBoundariesPage.nodeRule), ObserveTeamRuleDraft('pass-through'),
  Select.value('assert_all_upstream_completed').from(TeamBoundariesPage.nodeRule), ObserveTeamRuleDraft('all-upstream'),
  Select.value('assert_no_blocking_gate').from(TeamBoundariesPage.nodeRule), ObserveTeamRuleDraft('no-blocking-gate'),
  Select.value('assert_artifact_exists').from(TeamBoundariesPage.nodeRule), ObserveTeamRuleDraft('artifact-exists'),
  Enter.theValue('E2E 规则检查草稿 🍵').into(TeamBoundariesPage.nodeTitle), ObserveTeamRuleDraft('edited-title'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRuleDraft('cancelled'),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)), Click.on(TeamBoundariesPage.ruleNodeChoice),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamRuleDraft('reopened'),
  Press.the('Escape'), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRuleDraft('escape-closed'),
);
