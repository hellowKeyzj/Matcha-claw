import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait } from '@serenity-js/core';
import { Click, isEnabled } from '@serenity-js/web';
import { ArmTeamYamlRejection, CompleteTeamYamlChoice, ObserveTeamYamlRejection, PrepareTeamCanvas, PrepareTeamYamlRejection, ReconcileTeamYamlRejection } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive } from '../questions/team-boundaries.question.js';

const SelectRejectedYaml = (phase: 'unsupported' | 'foreign') => Task.where(`#actor chooses its ${phase} YAML once and sees the original native rejection`,
  Click.on(TeamBoundariesPage.runActions), Wait.until(TeamBoundariesPage.teamMenus.count(), equals(1)), Ensure.that(TeamBoundariesPage.importYaml, isEnabled()),
  ArmTeamYamlRejection(phase), Click.on(TeamBoundariesPage.importYaml), CompleteTeamYamlChoice(), ReconcileTeamYamlRejection(),
  Wait.until(TeamBoundariesPage.teamMenus.count(), equals(0)), Wait.upTo(Duration.ofSeconds(15)).until(TeamCanvasIsInteractive(), equals(true)),
  Wait.until(TeamBoundariesPage.runErrors.count(), equals(1)), ObserveTeamYamlRejection(phase),
);

export const ReconcileOwnedTeamGraphYamlRejection = () => Task.where('#actor confirms its original YAML rejection before independent owned Team cleanup', ReconcileTeamYamlRejection());

export const ExerciseOwnedTeamGraphYamlRejection = () => Task.where('#actor rejects unsupported and other-Run YAML through the normal menu, retains both complete native Runs and refreshes only the visible error',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamYamlRejection(),
  SelectRejectedYaml('unsupported'), SelectRejectedYaml('foreign'),
  Wait.until(TeamBoundariesPage.refreshRun, isEnabled()), Click.on(TeamBoundariesPage.refreshRun),
  Wait.until(TeamBoundariesPage.runErrors.count(), equals(0)), Wait.until(TeamBoundariesPage.refreshRun, isEnabled()),
  ObserveTeamYamlRejection('refreshed'),
);
