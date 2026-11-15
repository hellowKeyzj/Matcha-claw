import { Task, Wait } from '@serenity-js/core';
import { equals } from '@serenity-js/assertions';
import { Click, Press, Select } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamEdge, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasEdge } from '../questions/team-boundaries.question.js';
import { CreateOwnedTeamEdge, DeleteOwnedTeamEdge } from './team-edge-lifecycle.task.js';

const OpenOwnedConnection = () => Task.where('#actor reopens only the exact persisted owned connection through its SVG keyboard action',
  Press.the('Enter').in(TeamBoundariesPage.canvasEdge(TeamCanvasEdge().name)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
);
const ChangeOwnedConnectionDraft = () => Task.where('#actor changes only the draft advancement and upstream result transfer through normal controls',
  Select.value('activate').from(TeamBoundariesPage.edgeAction), Click.on(TeamBoundariesPage.edgeTransfer),
);
const SaveOwnedConnection = (phase: 'edge-save' | 'edge-restore') => Task.where(`#actor ${phase} uses one normal Save and reconciles its original native graph Call without resending`,
  ArmTeamNodeSave(phase), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const ExerciseOwnedTeamEdgeEdit = () => Task.where('#actor cancels and escapes connection edits without native changes, then saves and restores advancement and upstream transfer with exact native readbacks',
  CreateOwnedTeamEdge(), OpenOwnedConnection(), ObserveTeamEdge('edit-open'),
  ChangeOwnedConnectionDraft(), ObserveTeamEdge('edit-draft'), Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamEdge('cancel-closed'),
  OpenOwnedConnection(), ObserveTeamEdge('cancel-reopened'), ChangeOwnedConnectionDraft(), ObserveTeamEdge('escape-draft'),
  Press.the('Escape'), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamEdge('escape-closed'),
  OpenOwnedConnection(), ObserveTeamEdge('escape-reopened'), ChangeOwnedConnectionDraft(), ObserveTeamEdge('save-draft'),
  SaveOwnedConnection('edge-save'), ObserveTeamEdge('saved'),
  OpenOwnedConnection(), ObserveTeamEdge('saved-reopened'), Select.value('finish').from(TeamBoundariesPage.edgeAction), Click.on(TeamBoundariesPage.edgeTransfer), ObserveTeamEdge('restore-draft'),
  SaveOwnedConnection('edge-restore'), ObserveTeamEdge('restored'), DeleteOwnedTeamEdge(),
);
