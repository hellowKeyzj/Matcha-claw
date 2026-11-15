import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Value, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamNodeSave, PrepareTeamCanvas, PrepareTeamNodeSave, ReconcileTeamNodeSave } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamNodeSave } from '../questions/team-boundaries.question.js';

const SaveOwnedNodeTitle = (phase: 'save' | 'restore') => Task.where(`#actor ${phase === 'save' ? 'saves a new title on' : 'restores the native original title of'} only its owned Start node`,
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeSave().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Ensure.that(Value.of(TeamBoundariesPage.nodeTitle), equals(phase === 'save' ? TeamNodeSave().original : TeamNodeSave().saved)),
  Enter.theValue(phase === 'save' ? TeamNodeSave().saved : TeamNodeSave().original).into(TeamBoundariesPage.nodeTitle),
  Ensure.that(TeamBoundariesPage.saveNode, isEnabled()), ArmTeamNodeSave(phase), Click.on(TeamBoundariesPage.saveNode), ReconcileTeamNodeSave(),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamNodeSave(phase === 'save' ? 'saved' : 'restored'),
);

export const ExerciseOwnedTeamNodeSave = () => Task.where('#actor saves its owned Start title, reopens the native saved value and restores the original through normal Save',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamNodeSave(),
  ObserveTeamNodeSave('before'), notes().set('teamNodeSaveOwned', true), SaveOwnedNodeTitle('save'), SaveOwnedNodeTitle('restore'),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeSave().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Ensure.that(Value.of(TeamBoundariesPage.nodeTitle), equals(TeamNodeSave().original)), Click.on(TeamBoundariesPage.cancelNode),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
);

export const ReconcileOwnedTeamNodeSave = () => Task.where('#actor retains the same pending node Call and dismisses only its owned editor before Team cleanup',
  Check.whether(notes().has('teamNodeSaveOwned'), equals(true)).andIfSo(
    ReconcileTeamNodeSave(),
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelNode)),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);
