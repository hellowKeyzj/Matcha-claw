import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Select, Value, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamRuleNode, PrepareTeamCanvas, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamRuleNode } from '../questions/team-boundaries.question.js';

export const CreateOwnedTeamRuleNode = (rule: 'pass_through' | 'assert_all_upstream_completed' | 'assert_artifact_exists' = 'pass_through') => Task.where('#actor saves its explicit owned rule node through the real palette and normal inspector',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)),
  notes().set('teamRuleEditorOwned', true), Click.on(TeamBoundariesPage.ruleNodeChoice), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamRuleNode('draft'),
  Enter.theValue(TeamRuleNode().title).into(TeamBoundariesPage.nodeTitle), Select.value(rule).from(TeamBoundariesPage.nodeRule), ObserveTeamRuleNode('selected'),
  Ensure.that(TeamBoundariesPage.saveNode, isEnabled()), ArmTeamNodeSave('create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRuleNode('created'),
);

export const ExerciseOwnedTeamRuleLifecycle = () => Task.where('#actor saves an explicit rule node, reopens it, changes only its rule and deletes it while restoring the full original graph',
  CreateOwnedTeamRuleNode(),
  Click.on(TeamBoundariesPage.canvasNode(TeamRuleNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Ensure.that(Value.of(TeamBoundariesPage.nodeTitle), equals(TeamRuleNode().title)), ObserveTeamRuleNode('reopened'),
  Select.value('assert_no_blocking_gate').from(TeamBoundariesPage.nodeRule), ObserveTeamRuleNode('edit-draft'), ArmTeamNodeSave('save'),
  Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRuleNode('saved'),
  Click.on(TeamBoundariesPage.canvasNode(TeamRuleNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamRuleNode('saved-reopened'),
  ArmTeamNodeSave('delete'), Click.on(TeamBoundariesPage.deleteNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRuleNode('deleted'),
);

export const ReconcileOwnedTeamRuleLifecycle = () => Task.where('#actor confirms the original rule graph Call and dismisses only its own inspector before Team cleanup',
  Check.whether(notes().has('teamRuleEditorOwned'), equals(true)).andIfSo(
    ReconcileTeamNodeSave(),
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelNode)),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);
