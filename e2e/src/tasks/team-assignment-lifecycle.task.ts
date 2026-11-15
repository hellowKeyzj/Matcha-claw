import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Select, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ArmTeamRoleSession, ObserveTeamAssignmentDetails, ObserveTeamAssignmentNode, ObserveTeamRoleSession, PrepareTeamAssignmentDetails, PrepareTeamAssignmentLifecycle, PrepareTeamCanvas, ReconcileTeamNodeSave, ReconcileTeamRoleSession } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamAssignmentNode, TeamCanvasIsInteractive, TeamNodeDetailIsReady } from '../questions/team-boundaries.question.js';

const InspectAssignmentDetails = (kind: 'work' | 'review') => Task.where(`#actor reads every ${kind} detail tab against its original pending attempt and returns to the exact saved configuration`,
  PrepareTeamAssignmentDetails(kind),
  Click.on(TeamBoundariesPage.nodeOutputTab), Wait.upTo(Duration.ofSeconds(30)).until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamAssignmentDetails(kind, 'output'),
  Click.on(TeamBoundariesPage.nodeInputTab), Wait.until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamAssignmentDetails(kind, 'input'),
  Click.on(TeamBoundariesPage.nodeActivityTab), Wait.until(TeamNodeDetailIsReady(), equals(true)), Click.on(TeamBoundariesPage.nodeActivityRecord), ObserveTeamAssignmentDetails(kind, 'activity'),
  Click.on(TeamBoundariesPage.nodeApprovalTab), Wait.until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamAssignmentDetails(kind, 'approval'),
  Click.on(TeamBoundariesPage.nodeConfigTab), Wait.until(TeamNodeDetailIsReady(), equals(true)), ObserveTeamAssignmentDetails(kind, 'config-restored'),
);

const ExerciseAssignmentNode = (kind: 'work' | 'review', details: boolean, newSession = false, switchSession = false) => Task.where(`#actor saves, reopens, edits and deletes its ${kind} with ${newSession ? 'its newly created' : 'the original'} leader session and no execution`,
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)),
  notes().set('teamAssignmentEditorOwned', true), Click.on(kind === 'work' ? TeamBoundariesPage.workNodeChoice : TeamBoundariesPage.reviewNodeChoice),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamAssignmentNode(kind, 'draft'),
  Enter.theValue(TeamAssignmentNode().title.as(title => `  ${title}  `)).into(TeamBoundariesPage.nodeTitle),
  Enter.theValue(TeamAssignmentNode().prompt).into(TeamBoundariesPage.assignmentPrompt),
  Check.whether(kind, equals('work')).andIfSo(
    Click.on(TeamBoundariesPage.assignmentOutput), Enter.theValue(TeamAssignmentNode().artifact).into(TeamBoundariesPage.assignmentArtifact),
  ),
  ObserveTeamAssignmentNode(kind, 'selected'), Ensure.that(TeamBoundariesPage.saveNode, isEnabled()),
  Check.whether(newSession, equals(true)).andIfSo(
    Ensure.that(TeamBoundariesPage.createAssignmentSession, isEnabled()), ArmTeamRoleSession(),
    Click.on(TeamBoundariesPage.createAssignmentSession), ReconcileTeamRoleSession(),
    Wait.upTo(Duration.ofSeconds(30)).until(TeamBoundariesPage.createAssignmentSession, isEnabled()),
    ObserveTeamRoleSession(), ObserveTeamAssignmentNode(kind, 'selected'),
  ),
  ArmTeamNodeSave('create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamAssignmentNode(kind, 'created'),
  Click.on(TeamBoundariesPage.canvasNode(TeamAssignmentNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamAssignmentNode(kind, 'reopened'),
  Enter.theValue(TeamAssignmentNode().editedTitle.as(title => `  ${title}  `)).into(TeamBoundariesPage.nodeTitle),
  Enter.theValue(TeamAssignmentNode().editedPrompt).into(TeamBoundariesPage.assignmentPrompt),
  Check.whether(kind, equals('work')).andIfSo(Enter.theValue('   ').into(TeamBoundariesPage.assignmentArtifact)),
  ObserveTeamAssignmentNode(kind, 'edit-draft'), ArmTeamNodeSave('save'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamAssignmentNode(kind, 'saved'),
  Click.on(TeamBoundariesPage.canvasNode(TeamAssignmentNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamAssignmentNode(kind, 'saved-reopened'),
  Check.whether(details, equals(true)).andIfSo(InspectAssignmentDetails(kind)),
  Check.whether(switchSession, equals(true)).andIfSo(
    Select.value('').from(TeamBoundariesPage.assignmentSession), ObserveTeamAssignmentNode(kind, 'session-empty'),
    Click.on(TeamBoundariesPage.saveNode), ObserveTeamAssignmentNode(kind, 'session-rejected'),
    Select.value('rs0').from(TeamBoundariesPage.assignmentSession), ObserveTeamAssignmentNode(kind, 'session-selected'),
    ArmTeamNodeSave('restore'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamAssignmentNode(kind, 'session-saved'),
    Click.on(TeamBoundariesPage.canvasNode(TeamAssignmentNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamAssignmentNode(kind, 'session-reopened'),
  ),
  ArmTeamNodeSave('delete'), Click.on(TeamBoundariesPage.deleteNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamAssignmentNode(kind, 'deleted'),
);

export const ExerciseOwnedTeamAssignmentLifecycle = () => Task.where('#actor saves Work and Review with existing role sessions, reopens exact multiline values, edits instructions and removes only its nodes while retaining native patch history',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamAssignmentLifecycle(),
  ExerciseAssignmentNode('work', false), ExerciseAssignmentNode('review', false),
);

export const ExerciseOwnedTeamAssignmentDetails = () => Task.where('#actor inspects saved Work and Review output, input, original pending raw attempt and empty review history without execution or extra native mutation',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamAssignmentLifecycle(),
  ExerciseAssignmentNode('work', true), ExerciseAssignmentNode('review', true),
);

export const ExerciseOwnedTeamRoleSession = () => Task.where('#actor creates one native leader session from its Work draft, persists and reopens the exact new binding, edits and removes only its node without execution',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamAssignmentLifecycle(),
  ExerciseAssignmentNode('work', false, true),
);

export const ExerciseOwnedTeamRoleSessionSelection = () => Task.where('#actor rejects an empty multi-session selection, rebinds the saved Work from rs1 to rs0 and reopens the exact persisted choice without creating another session',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamAssignmentLifecycle(),
  ExerciseAssignmentNode('work', false, true, true),
);

export const ReconcileOwnedTeamAssignmentLifecycle = () => Task.where('#actor reconciles only the original assignment graph Call and dismisses its owned inspector before Team cleanup',
  Check.whether(notes().has('teamAssignmentEditorOwned'), equals(true)).andIfSo(
    ReconcileTeamRoleSession(), ReconcileTeamNodeSave(),
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.nodeConfigTab), Click.on(TeamBoundariesPage.cancelNode)),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);
