import { Duration, Task, Wait } from '@serenity-js/core';
import { equals } from '@serenity-js/assertions';
import { Click, Text, isEnabled } from '@serenity-js/web';
import { ObserveTeamControlRun, PrepareTeamControlRun, ReconcileTeamControlRun } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamControlRun } from '../questions/team-boundaries.question.js';
import { CreateOwnedTeamEdge, ReconcileOwnedTeamEdgeLifecycle } from './team-edge-lifecycle.task.js';

export const ExerciseOwnedTeamControlRun = () => Task.where('#actor starts its exact Start to End graph once and observes both control attempts and the visible Run complete without model work',
  CreateOwnedTeamEdge(), Wait.until(TeamBoundariesPage.runStart, isEnabled()), PrepareTeamControlRun(),
  Click.on(TeamBoundariesPage.runStart), ReconcileTeamControlRun(),
  Wait.upTo(Duration.ofSeconds(30)).until(Text.of(TeamBoundariesPage.runStatus), equals(TeamControlRun().completed)), ObserveTeamControlRun(),
);

export const ReconcileOwnedTeamControlRun = () => Task.where('#actor confirms the original Start outcome before independent owned Team deletion and restores only its own inspector',
  ReconcileTeamControlRun('cleanup'), ReconcileOwnedTeamEdgeLifecycle(),
);
