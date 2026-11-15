import { Task } from '@serenity-js/core';
import { ArmTeamNodeSave, DragTeamNodePosition, ObserveTeamNodePosition, PrepareTeamNodePosition, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { CreateOwnedTeamEndNode, DeleteOwnedTeamEndNode } from './team-end-lifecycle.task.js';

export const ExerciseOwnedTeamNodePosition = () => Task.where('#actor drags only its owned End node, confirms its persisted position, drags it back and deletes it to restore the full original graph',
  CreateOwnedTeamEndNode(), PrepareTeamNodePosition(),
  ArmTeamNodeSave('save'), DragTeamNodePosition('forward'), ReconcileTeamNodeSave(), ObserveTeamNodePosition('moved'),
  ArmTeamNodeSave('restore'), DragTeamNodePosition('back'), ReconcileTeamNodeSave(), ObserveTeamNodePosition('restored'),
  DeleteOwnedTeamEndNode(),
);
