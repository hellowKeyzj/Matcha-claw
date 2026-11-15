import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Value, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamEndNode, PrepareTeamCanvas, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamEndNode } from '../questions/team-boundaries.question.js';

export const SaveOwnedTeamEndNode = (phase: 'create' | 'end-create' = 'create') => Task.where('#actor saves only its owned End node through the real palette and normal inspector',
  Click.on(TeamBoundariesPage.nodePalette), Wait.until(TeamBoundariesPage.nodePaletteChoices.count(), equals(7)),
  notes().set('teamEndEditorOwned', true), Click.on(TeamBoundariesPage.endNodeChoice), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamEndNode('draft'),
  Enter.theValue(TeamEndNode().title).into(TeamBoundariesPage.nodeTitle), Ensure.that(TeamBoundariesPage.saveNode, isEnabled()),
  ArmTeamNodeSave(phase), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamEndNode('created'),
);

export const CreateOwnedTeamEndNode = () => Task.where('#actor prepares its owned canvas before saving an End node',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), SaveOwnedTeamEndNode(),
);

export const DeleteOwnedTeamEndNode = () => Task.where('#actor deletes only its native-confirmed owned End node through its real inspector',
  Click.on(TeamBoundariesPage.canvasNode(TeamEndNode().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Ensure.that(Value.of(TeamBoundariesPage.nodeTitle), equals(TeamEndNode().title)), ObserveTeamEndNode('reopened'),
  ArmTeamNodeSave('delete'), Click.on(TeamBoundariesPage.deleteNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamEndNode('deleted'),
);

export const ExerciseOwnedTeamEndLifecycle = () => Task.where('#actor creates an End through normal Save, reopens its persisted configuration and deletes only that node through the real inspector',
  CreateOwnedTeamEndNode(), DeleteOwnedTeamEndNode(),
);

export const ReconcileOwnedTeamEndLifecycle = () => Task.where('#actor reconciles the original End graph Call and dismisses only its owned inspector before independent Team cleanup',
  Check.whether(notes().has('teamEndEditorOwned'), equals(true)).andIfSo(
    ReconcileTeamNodeSave(),
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelNode)),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);
