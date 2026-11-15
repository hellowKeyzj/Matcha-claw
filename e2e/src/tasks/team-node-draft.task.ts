import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Press, Value } from '@serenity-js/web';
import { ObserveTeamNodeDraft, PrepareTeamCanvas, PrepareTeamNodeDraft } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamNodeDraft } from '../questions/team-boundaries.question.js';

export const ExerciseOwnedTeamNodeDraft = () => Task.where('#actor edits, expands and cancels its unsaved Start title, then reopens the native original and closes with Escape',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamNodeDraft(),
  notes().set('teamNodeEditorOwned', true), Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)),
  Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)), ObserveTeamNodeDraft('opened'),
  Ensure.that(Value.of(TeamBoundariesPage.nodeTitle), equals(TeamNodeDraft().original)),
  Enter.theValue(TeamNodeDraft().draft).into(TeamBoundariesPage.nodeTitle), ObserveTeamNodeDraft('edited'),
  Click.on(TeamBoundariesPage.expandNode), ObserveTeamNodeDraft('expanded'),
  Click.on(TeamBoundariesPage.collapseNode), ObserveTeamNodeDraft('collapsed'),
  Click.on(TeamBoundariesPage.cancelNode), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamNodeDraft('cancelled'),
  Click.on(TeamBoundariesPage.canvasNode(TeamNodeDraft().selector)), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(1)),
  Ensure.that(Value.of(TeamBoundariesPage.nodeTitle), equals(TeamNodeDraft().original)), ObserveTeamNodeDraft('reopened'),
  Press.the('Escape'), Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)), ObserveTeamNodeDraft('escape-closed'),
);

export const DismissOwnedTeamNodeDraft = () => Task.where('#actor dismisses only its owned unsaved node editor before independent Team cleanup',
  Check.whether(notes().has('teamNodeEditorOwned'), equals(true)).andIfSo(
    Check.whether(TeamBoundariesPage.nodeDialogs.count(), equals(1)).andIfSo(Click.on(TeamBoundariesPage.cancelNode)),
    Wait.until(TeamBoundariesPage.nodeDialogs.count(), equals(0)),
  ),
);
