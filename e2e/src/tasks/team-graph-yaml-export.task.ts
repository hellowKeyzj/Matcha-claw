import { Ensure, equals } from '@serenity-js/assertions';
import { Task, Wait } from '@serenity-js/core';
import { Click, isEnabled } from '@serenity-js/web';
import { ArmTeamYamlDownload, DownloadTeamGraphYaml, ObserveTeamYamlExport, PrepareTeamYamlExport } from '../interactions/team-boundaries.interaction.js';
import { TeamBoundariesPage } from '../pages/team-boundaries.page.js';
import { CreateOwnedTeamEdge, DeleteOwnedTeamEdge } from './team-edge-lifecycle.task.js';

export const ExerciseOwnedTeamGraphYamlExport = () => Task.where('#actor exports its connected Start to End graph through the normal menu and verifies the actual UTF-8 YAML file before restoring the graph',
  CreateOwnedTeamEdge(), PrepareTeamYamlExport(), Click.on(TeamBoundariesPage.runActions), Wait.until(TeamBoundariesPage.teamMenus.count(), equals(1)),
  Ensure.that(TeamBoundariesPage.exportYaml, isEnabled()), ArmTeamYamlDownload(), Click.on(TeamBoundariesPage.exportYaml), DownloadTeamGraphYaml(),
  Wait.until(TeamBoundariesPage.teamMenus.count(), equals(0)), ObserveTeamYamlExport(),
  DeleteOwnedTeamEdge(),
);
