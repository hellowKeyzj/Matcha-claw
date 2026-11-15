import { equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait } from '@serenity-js/core';
import { Attribute, Click, isEnabled } from '@serenity-js/web';
import { ArmTeamNodeSave, ObserveTeamArrangement, ReconcileTeamNodeSave, ReleaseTeamArrangement } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamArrangementRuns, TeamCanvasIsInteractive, TeamRunSearch } from '../questions/team-boundaries.question.js';
import { CreateOwnedTeamEdge } from './team-edge-lifecycle.task.js';

export const ReleaseOwnedTeamArrangement = () => Task.where('#actor releases only its original arrangement canvas before independent Team cleanup', ReleaseTeamArrangement());

export const ExerciseOwnedTeamArrangement = () => Task.where('#actor arranges its connected Start to End graph once and verifies persisted layout after leaving and reopening its exact Run',
  CreateOwnedTeamEdge(), Wait.until(TeamBoundariesPage.arrangeCanvas, isEnabled()), ObserveTeamArrangement('before'),
  ArmTeamNodeSave('arrange'), Click.on(TeamBoundariesPage.arrangeCanvas), ReconcileTeamNodeSave(),
  Wait.upTo(Duration.ofSeconds(30)).until(TeamBoundariesPage.arrangeCanvas, isEnabled()),
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), ObserveTeamArrangement('arranged'),
  Check.whether(Attribute.called('aria-expanded').of(TeamBoundariesPage.teamHeader(TeamRunSearch().name)), equals('false'))
    .andIfSo(Click.on(TeamBoundariesPage.teamHeader(TeamRunSearch().name))),
  Click.on(TeamBoundariesPage.run(TeamArrangementRuns().older)),
  Wait.until(Attribute.called('title').of(TeamBoundariesPage.canvasHeading), equals(TeamArrangementRuns().olderHeading)),
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), ObserveTeamArrangement('away'),
  Click.on(TeamBoundariesPage.run(TeamArrangementRuns().current)),
  Wait.until(Attribute.called('title').of(TeamBoundariesPage.canvasHeading), equals(TeamArrangementRuns().currentHeading)),
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), ObserveTeamArrangement('reopened'),
);
