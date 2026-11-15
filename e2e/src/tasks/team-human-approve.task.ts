import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Press, Select, Text, isEnabled } from '@serenity-js/web';
import { ArmTeamHumanApproval, ArmTeamNodeSave, ArmTeamRunStop, ObserveTeamHuman, ObserveTeamHumanDetails, ObserveTeamRunStop, PrepareTeamCanvas, PrepareTeamControlRun, PrepareTeamHuman, ReconcileTeamControlRun, ReconcileTeamHumanApproval, ReconcileTeamNodeSave, ReconcileTeamRunStop } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamControlRun, TeamEndNode, TeamHumanNode, TeamNodeDetailIsReady } from '../questions/team-boundaries.question.js';
import { SaveOwnedTeamEndNode } from './team-end-lifecycle.task.js';

export const CreateOwnedTeamHumanInput = () => Task.where('#actor saves its exact Human activation input and End before connecting the final branch',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamHuman(),
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)),
  notes().set('teamHumanEditorOwned', true), Click.on(TeamBoundariesPage.humanNodeChoice), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamHuman('draft'),
  Enter.theValue(TeamHumanNode().title).into(TeamBoundariesPage.nodeTitle), Enter.theValue(TeamHumanNode().prompt).into(TeamBoundariesPage.humanPrompt), ObserveTeamHuman('selected'),
  ArmTeamNodeSave('create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamHuman('created'),
  Click.on(TeamBoundariesPage.startOutput), Click.on(TeamBoundariesPage.nodeRuleInput(TeamHumanNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamHuman('input-draft'),
  Select.value('activate').from(TeamBoundariesPage.edgeAction), ArmTeamNodeSave('edge-create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamHuman('input-created'), SaveOwnedTeamEndNode('end-create'),
);

const StartOwnedTeamHumanWaiting = (decision: 'approve' | 'deny' | 'abort') => Task.where('#actor connects its exact Human finish branch and starts once until the original approval is genuinely waiting',
  CreateOwnedTeamHumanInput(),
  Click.on(decision === 'approve' ? TeamBoundariesPage.humanApproved(TeamHumanNode().selector) : decision === 'deny' ? TeamBoundariesPage.humanRejected(TeamHumanNode().selector) : TeamBoundariesPage.humanAborted(TeamHumanNode().selector)),
  Click.on(TeamBoundariesPage.endInput(TeamEndNode().selector)),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamHuman('finish-draft'), Select.value('finish').from(TeamBoundariesPage.edgeAction),
  ArmTeamNodeSave('finish-create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamHuman('finish-created'),
  Wait.until(TeamBoundariesPage.runStart, isEnabled()), PrepareTeamControlRun(), Click.on(TeamBoundariesPage.runStart), ReconcileTeamControlRun(),
  Wait.upTo(Duration.ofSeconds(30)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamHumanNode().waiting)), Wait.until(TeamBoundariesPage.pendingApproval, isEnabled()), ObserveTeamHuman('waiting'),
);

const RunOwnedTeamHumanDecision = (decision: 'approve' | 'deny' | 'abort', dismiss = false, approvalEntry: 'pending' | 'node' = 'pending') => Task.where('#actor executes its exact human-decision branch once and retains the original approval and attempts',
  StartOwnedTeamHumanWaiting(decision),
  notes().set('teamHumanApprovalOwned', true),
  Check.whether(approvalEntry, equals('node')).andIfSo(
    Click.on(TeamBoundariesPage.canvasNode(TeamHumanNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
    Click.on(TeamBoundariesPage.nodeApprovalTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)),
  ).otherwise(Click.on(TeamBoundariesPage.pendingApproval), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1))), ObserveTeamHuman('approval-open'),
  Enter.theValue(TeamHumanNode().note).into(TeamBoundariesPage.approvalNote), ObserveTeamHuman('note'),
  Check.whether(dismiss, equals(true)).andIfSo(
    Click.on(TeamBoundariesPage.approvalClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamHuman('close-closed'),
    Click.on(TeamBoundariesPage.pendingApproval), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamHuman('close-reopened'),
    Press.the('Escape'), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamHuman('escape-closed'),
    Click.on(TeamBoundariesPage.pendingApproval), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamHuman('escape-reopened'),
  ),
  Ensure.that(decision === 'approve' ? TeamBoundariesPage.approve : decision === 'deny' ? TeamBoundariesPage.deny : TeamBoundariesPage.abort, isEnabled()),
  ArmTeamHumanApproval(), Click.on(decision === 'approve' ? TeamBoundariesPage.approve : decision === 'deny' ? TeamBoundariesPage.deny : TeamBoundariesPage.abort), ReconcileTeamHumanApproval(),
  Wait.upTo(Duration.ofSeconds(30)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamControlRun().completed)), ObserveTeamHuman(decision === 'approve' ? 'approved-open' : 'resolved-open'),
  Click.on(TeamBoundariesPage.approvalClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamHuman('completed'),
);

export const ExerciseOwnedTeamHumanApproval = () => Task.where('#actor starts its exact human-decision chain once, confirms a real pending approval, approves with a note and verifies the same attempts complete without model work',
  RunOwnedTeamHumanDecision('approve'),
);
export const ExerciseOwnedTeamHumanDenial = () => Task.where('#actor denies its exact pending human decision with a note, follows only the rejected finish branch and retains the same completed attempts',
  RunOwnedTeamHumanDecision('deny'),
);
export const ExerciseOwnedTeamHumanAbort = () => Task.where('#actor aborts its exact pending human decision with a note, follows only the aborted finish branch and retains the same completed attempts',
  RunOwnedTeamHumanDecision('abort'),
);

export const ExerciseOwnedTeamHumanDismissal = () => Task.where('#actor closes and escapes its pending human approval, reopens the same note without native mutation and approves the original attempt once',
  RunOwnedTeamHumanDecision('approve', true),
);

export const ExerciseOwnedTeamHumanNodeApproval = () => Task.where('#actor approves its exact pending human decision from the node review tab with one note and retains the original approval and attempts',
  RunOwnedTeamHumanDecision('approve', false, 'node'),
);

export const ExerciseOwnedTeamHumanDetails = () => Task.where('#actor inspects the completed human output, original raw attempt and retained review through all three real detail tabs without native mutation',
  RunOwnedTeamHumanDecision('approve'),
  Click.on(TeamBoundariesPage.canvasNode(TeamHumanNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Click.on(TeamBoundariesPage.nodeOutputTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamHumanDetails('output'),
  Click.on(TeamBoundariesPage.nodeActivityTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)),
  Click.on(TeamBoundariesPage.nodeActivityRecord), ObserveTeamHumanDetails('activity'),
  Click.on(TeamBoundariesPage.nodeApprovalTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamHumanDetails('approval'),
  Click.on(TeamBoundariesPage.nodeDetailClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const ExerciseOwnedTeamHumanStop = () => Task.where('#actor stops its exact waiting Human Run once and retains the same cancelled attempt and read-only run-cancelled approval without submitting any decision',
  StartOwnedTeamHumanWaiting('approve'),
  Ensure.that(TeamBoundariesPage.runStop, isEnabled()), ArmTeamRunStop(), Click.on(TeamBoundariesPage.runStop), ReconcileTeamRunStop(),
  Wait.upTo(Duration.ofSeconds(30)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamControlRun().cancelled)), ObserveTeamRunStop('cancelled'),
  notes().set('teamHumanDetailOwned', true), Click.on(TeamBoundariesPage.canvasNode(TeamHumanNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Click.on(TeamBoundariesPage.nodeApprovalTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamRunStop('review'),
  Click.on(TeamBoundariesPage.nodeDetailClose), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamRunStop('closed'),
);

export const ReconcileOwnedTeamHumanApproval = () => Task.where('#actor confirms only its original human approval, Stop and graph Calls and dismisses its owned dialog before independent Team cleanup',
  ReconcileTeamControlRun('cleanup'), ReconcileTeamNodeSave(), ReconcileTeamHumanApproval(), ReconcileTeamRunStop(),
  Check.whether(notes().has('teamHumanDetailOwned'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.nodeDetailClose)),
  ).otherwise(
    Check.whether(notes().has('teamHumanApprovalOwned'), equals(true)).andIfSo(
      Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.approvalClose)),
    ).otherwise(
      Check.whether(notes().has('teamHumanEditorOwned'), equals(true)).andIfSo(
        Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelNode)),
      ),
    ),
  ),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);
