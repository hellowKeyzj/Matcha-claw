import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Select, Text, isEnabled } from '@serenity-js/web';
import { ArmTeamHumanApproval, ArmTeamNodeSave, ObserveTeamJoin, ObserveTeamJoinDetails, PrepareTeamControlRun, ReconcileTeamControlRun, ReconcileTeamHumanApproval, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamControlRun, TeamEndNode, TeamHumanNode, TeamJoinNode, TeamNodeDetailIsReady } from '../questions/team-boundaries.question.js';
import { CreateOwnedTeamHumanInput } from './team-human-approve.task.js';

export const ExerciseOwnedTeamJoinRun = () => Task.where('#actor waits at a real two-input Join until the original human approval completes its missing branch, then verifies joined and End without model work',
  CreateOwnedTeamHumanInput(),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)),
  Click.on(TeamBoundariesPage.joinNodeChoice), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamJoin('draft'),
  Enter.theValue(TeamJoinNode().title).into(TeamBoundariesPage.nodeTitle), ObserveTeamJoin('selected'),
  ArmTeamNodeSave('join-create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamJoin('created'),
  Click.on(TeamBoundariesPage.startOutput), ArmTeamNodeSave('start-gate'), Click.on(TeamBoundariesPage.nodeRuleInput(TeamJoinNode().selector)), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamJoin('start-gated'), Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  Click.on(TeamBoundariesPage.humanApproved(TeamHumanNode().selector)), ArmTeamNodeSave('human-gate'), Click.on(TeamBoundariesPage.nodeRuleInput(TeamJoinNode().selector)), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamJoin('human-gated'), Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  Click.on(TeamBoundariesPage.joinOutput(TeamJoinNode().selector)), Click.on(TeamBoundariesPage.endInput(TeamEndNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamJoin('finish-draft'),
  Select.value('finish').from(TeamBoundariesPage.edgeAction), ArmTeamNodeSave('finish-create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamJoin('connected'),
  Wait.until(TeamBoundariesPage.runStart, isEnabled()), PrepareTeamControlRun(), Click.on(TeamBoundariesPage.runStart), ReconcileTeamControlRun(),
  Wait.upTo(Duration.ofSeconds(30)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamHumanNode().waiting)), Wait.until(TeamBoundariesPage.pendingApproval, isEnabled()), ObserveTeamJoin('waiting'),
  Click.on(TeamBoundariesPage.canvasNode(TeamJoinNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamJoin('waiting-config'),
  Click.on(TeamBoundariesPage.approvalClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  notes().set('teamHumanApprovalOwned', true), Click.on(TeamBoundariesPage.pendingApproval), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamJoin('approval-open'),
  Enter.theValue(TeamHumanNode().note).into(TeamBoundariesPage.approvalNote), ObserveTeamJoin('note'), Ensure.that(TeamBoundariesPage.approve, isEnabled()),
  ArmTeamHumanApproval(), Click.on(TeamBoundariesPage.approve), ReconcileTeamHumanApproval(),
  Wait.upTo(Duration.ofSeconds(30)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamControlRun().completed)), ObserveTeamJoin('approved-open'),
  Click.on(TeamBoundariesPage.approvalClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamJoin('completed'),
  Click.on(TeamBoundariesPage.canvasNode(TeamJoinNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamJoin('completed-config'),
  Click.on(TeamBoundariesPage.approvalClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const ExerciseOwnedTeamJoinInputAndReview = () => Task.where('#actor inspects both completed Join input sources and its empty review history without leaking the retained Human approval or changing any native Run fact',
  ExerciseOwnedTeamJoinRun(),
  Click.on(TeamBoundariesPage.canvasNode(TeamJoinNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Click.on(TeamBoundariesPage.nodeInputTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamJoinDetails('input'),
  Click.on(TeamBoundariesPage.nodeApprovalTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamJoinDetails('approval'),
  Click.on(TeamBoundariesPage.nodeDetailClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const ExerciseOwnedTeamJoinDetails = () => Task.where('#actor inspects the completed Join output and expanded original attempt without changing either gate, the retained human approval or any native Run fact',
  ExerciseOwnedTeamJoinRun(),
  Click.on(TeamBoundariesPage.canvasNode(TeamJoinNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Click.on(TeamBoundariesPage.nodeOutputTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamJoinDetails('output'),
  Click.on(TeamBoundariesPage.nodeActivityTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)),
  Click.on(TeamBoundariesPage.nodeActivityRecord), ObserveTeamJoinDetails('activity'),
  Click.on(TeamBoundariesPage.nodeDetailClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);
