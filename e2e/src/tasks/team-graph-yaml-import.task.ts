import { Ensure, equals } from '@serenity-js/assertions';
import { Duration, Task, Wait } from '@serenity-js/core';
import { Click, isEnabled } from '@serenity-js/web';
import { ArmTeamYamlImport, CompleteTeamYamlChoice, ObserveTeamYamlImport, PrepareTeamCanvas, PrepareTeamYamlImport, ReconcileTeamYamlImport } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { TeamCanvasIsInteractive } from '../questions/team-boundaries.question.js';

const ImportOwnedYaml = (phase: 'import' | 'restore') => Task.where(`#actor chooses its ${phase} YAML once through the real Run menu`,
  Click.on(TeamBoundariesPage.runActions), Wait.until(TeamBoundariesPage.teamMenus.count(), equals(1)), Ensure.that(TeamBoundariesPage.importYaml, isEnabled()),
  ArmTeamYamlImport(phase), Click.on(TeamBoundariesPage.importYaml), CompleteTeamYamlChoice(), ReconcileTeamYamlImport(),
  Wait.until(TeamBoundariesPage.teamMenus.count(), equals(0)), Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)),
  ObserveTeamYamlImport(phase === 'import' ? 'imported' : 'restored'),
);

export const ReconcileOwnedTeamGraphYamlImport = () => Task.where('#actor reconciles its original YAML import before independent Team cleanup', ReconcileTeamYamlImport());

export const ExerciseOwnedTeamGraphYamlImport = () => Task.where('#actor imports a real UTF-8 Start to End YAML through the normal menu, verifies exact replacement execution identities and restores its original graph without changing the other Run',
  Wait.upTo(Duration.ofSeconds(30)).until(TeamCanvasIsInteractive(), equals(true)), PrepareTeamCanvas(), PrepareTeamYamlImport(),
  ImportOwnedYaml('import'), ImportOwnedYaml('restore'),
);
