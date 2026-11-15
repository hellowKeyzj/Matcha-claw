import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait, notes } from '@serenity-js/core';
import { Click, Press, Select, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamEdge, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasEdge, TeamEndNode } from '../questions/team-boundaries.question.js';
import { CreateOwnedTeamEndNode, DeleteOwnedTeamEndNode, ReconcileOwnedTeamEndLifecycle } from './team-end-lifecycle.task.js';

export const CreateOwnedTeamEdge = () => Task.where('#actor creates its own Start to End connection through the real ports and explicit finish Save',
  CreateOwnedTeamEndNode(), Click.on(TeamBoundariesPage.startOutput),
  Click.on(TeamBoundariesPage.endInput(TeamEndNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  notes().set('teamEdgeEditorOwned', true), ObserveTeamEdge('draft'),
  Select.value('finish').from(TeamBoundariesPage.edgeAction), ObserveTeamEdge('selected'), Ensure.that(TeamBoundariesPage.saveNode, isEnabled()),
  ArmTeamNodeSave('edge-create'), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamEdge('created'),
);

export const DeleteOwnedTeamEdge = () => Task.where('#actor reopens and removes only its exact persisted Start to End connection before restoring its original graph',
  Press.the('Enter').in(TeamBoundariesPage.canvasEdge(TeamCanvasEdge().name)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Click.on(TeamBoundariesPage.edgeAdvanced), ObserveTeamEdge('reopened'),
  ArmTeamNodeSave('edge-delete'), Click.on(TeamBoundariesPage.deleteEdge), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamEdge('deleted'),
  DeleteOwnedTeamEndNode(),
);

export const ExerciseOwnedTeamEdgeLifecycle = () => Task.where('#actor connects Start to End, saves its explicit finish action, reopens the real edge and deletes it before restoring the original graph',
  CreateOwnedTeamEdge(), DeleteOwnedTeamEdge(),
);

export const ReconcileOwnedTeamEdgeLifecycle = () => Task.where('#actor reconciles its exact original graph Call and dismisses only its owned edge or node inspector before Team cleanup',
  Check.whether(notes().has('teamEdgeEditorOwned'), equals(true)).andIfSo(
    ReconcileTeamNodeSave(), Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelNode)),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
  ReconcileOwnedTeamEndLifecycle(),
);
