import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait } from '@serenity-js/core';
import { Click } from '@serenity-js/web';
import { DragTeamCanvas, ObserveTeamCanvas, PrepareTeamCanvas } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive, TeamCanvasToolIsSelected } from '../questions/team-boundaries.question.js';

export const ExerciseOwnedTeamCanvas = () => Task.where('#actor zooms, fits and switches canvas tools without editing the graph or running a model',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)),
  Ensure.that(TeamCanvasToolIsSelected('select'), equals('true')), PrepareTeamCanvas(),
  Click.on(TeamBoundariesPage.zoomIn), ObserveTeamCanvas('zoom-in'),
  Click.on(TeamBoundariesPage.zoomOut), ObserveTeamCanvas('zoom-back'),
  Click.on(TeamBoundariesPage.zoomOut), ObserveTeamCanvas('zoom-out'),
  Click.on(TeamBoundariesPage.fitCanvas), ObserveTeamCanvas('fit'),
  Click.on(TeamBoundariesPage.panCanvas), Ensure.that(TeamCanvasToolIsSelected('pan'), equals('true')), ObserveTeamCanvas('pan-tool'),
  Click.on(TeamBoundariesPage.selectCanvas), Ensure.that(TeamCanvasToolIsSelected('select'), equals('true')), ObserveTeamCanvas('select-tool'),
);

export const PanOwnedTeamCanvas = () => Task.where('#actor pans its real owned canvas forward and back without editing native graph coordinates',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)),
  Ensure.that(TeamCanvasToolIsSelected('select'), equals('true')), PrepareTeamCanvas(),
  Click.on(TeamBoundariesPage.panCanvas), Ensure.that(TeamCanvasToolIsSelected('pan'), equals('true')), ObserveTeamCanvas('pan-tool'),
  DragTeamCanvas('forward'), ObserveTeamCanvas('pan-forward'),
  DragTeamCanvas('back'), ObserveTeamCanvas('pan-back'),
  Click.on(TeamBoundariesPage.fitCanvas), ObserveTeamCanvas('pan-fit'),
  Click.on(TeamBoundariesPage.selectCanvas), Ensure.that(TeamCanvasToolIsSelected('select'), equals('true')), ObserveTeamCanvas('select-tool'),
);
