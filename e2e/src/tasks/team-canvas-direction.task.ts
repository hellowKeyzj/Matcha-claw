import { equals } from '@serenity-js/assertions';
import { Duration, Task, Wait } from '@serenity-js/core';
import { Click } from '@serenity-js/web';
import { ObserveTeamCanvasDirection } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive } from '../questions/team-boundaries.question.js';
import { CreateOwnedTeamEndNode, DeleteOwnedTeamEndNode } from './team-end-lifecycle.task.js';

export const ExerciseOwnedTeamCanvasDirection = () => Task.where('#actor switches its real two-node canvas to horizontal and back while preserving canonical positions, native attempts and the complete original graph',
  CreateOwnedTeamEndNode(), ObserveTeamCanvasDirection('before'),
  Click.on(TeamBoundariesPage.horizontalCanvas), Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), ObserveTeamCanvasDirection('horizontal'),
  Click.on(TeamBoundariesPage.verticalCanvas), Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), ObserveTeamCanvasDirection('restored'),
  DeleteOwnedTeamEndNode(),
);
