import { equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Select, Text, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamControlRun, ObserveTeamRuleConnection, ObserveTeamRuleExecutionDetails, PrepareTeamControlRun, ReconcileTeamControlRun, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamControlRun, TeamEndNode, TeamNodeDetailIsReady, TeamRuleNode } from '../questions/team-boundaries.question.js';
import { SaveOwnedTeamEndNode } from './team-end-lifecycle.task.js';
import { CreateOwnedTeamRuleNode } from './team-rule-lifecycle.task.js';

const RunOwnedTeamRule = (rule: 'assert_all_upstream_completed' | 'assert_artifact_exists') => Task.where('#actor commits its exact three-node rule chain and inspects the completed native attempt through the real detail tabs',
  CreateOwnedTeamRuleNode(rule), Click.on(TeamBoundariesPage.startOutput),
  Click.on(TeamBoundariesPage.nodeRuleInput(TeamRuleNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  ObserveTeamRuleConnection('draft'),
  Select.value('activate').from(TeamBoundariesPage.edgeAction), ObserveTeamRuleConnection('selected'), ArmTeamNodeSave('edge-create'),
  Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRuleConnection('created'),
  SaveOwnedTeamEndNode('end-create'), Click.on(rule === 'assert_artifact_exists' ? TeamBoundariesPage.nodeRuleFailed(TeamRuleNode().selector) : TeamBoundariesPage.nodeRulePassed(TeamRuleNode().selector)),
  Click.on(TeamBoundariesPage.endInput(TeamEndNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamRuleConnection('finish-draft'),
  Select.value('finish').from(TeamBoundariesPage.edgeAction), ObserveTeamRuleConnection('finish-selected'), ArmTeamNodeSave('finish-create'),
  Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRuleConnection('finish-created'),
  Wait.until(TeamBoundariesPage.runStart, isEnabled()), PrepareTeamControlRun(), Click.on(TeamBoundariesPage.runStart), ReconcileTeamControlRun(),
  Wait.upTo(Duration.ofSeconds(30)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamControlRun().completed)), ObserveTeamControlRun(),
  Click.on(TeamBoundariesPage.canvasNode(TeamRuleNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Click.on(TeamBoundariesPage.nodeOutputTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamRuleExecutionDetails('output'),
  Click.on(TeamBoundariesPage.nodeActivityTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)),
  Click.on(TeamBoundariesPage.nodeActivityRecord), ObserveTeamRuleExecutionDetails('activity'),
  Click.on(TeamBoundariesPage.nodeDetailClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const ExerciseOwnedTeamRuleRun = () => Task.where('#actor starts its explicit all-upstream rule once through a real activation edge and verifies passed output and the exact completed attempt in its inspector',
  RunOwnedTeamRule('assert_all_upstream_completed'),
);
export const ExerciseOwnedTeamRuleWithoutArtifact = () => Task.where('#actor starts its artifact-exists rule with no upstream artifact, follows the failed branch to End and verifies the rule attempt still completed',
  RunOwnedTeamRule('assert_artifact_exists'),
);

export const ReconcileOwnedTeamRuleRun = () => Task.where('#actor confirms only the original rule Start and graph Calls and closes its own inspector before independent Team cleanup',
  ReconcileTeamControlRun('cleanup'), ReconcileTeamNodeSave(),
  Check.whether(notes().has('teamRuleEditorOwned'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(
      Check.whether(TeamBoundariesPage.nodeConfigTab.isPresent(), equals(true)).andIfSo(Click.on(TeamBoundariesPage.nodeConfigTab)),
      Click.on(TeamBoundariesPage.cancelNode),
    ),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);
