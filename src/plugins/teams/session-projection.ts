import { selectTeamRunRoles, useTeamsStore, type TeamRunRoleSources } from './store';
import type { TeamRoleBindingRecord } from './services/team-runtime-client';

export type TeamSessionProjection = TeamRunRoleSources & Pick<ReturnType<typeof useTeamsStore.getState>, 'teams'>;

const EMPTY_TEAM_SESSION_ROLES: readonly TeamRoleBindingRecord[] = [];

export function useTeamSessionProjection<T>(selector: (state: TeamSessionProjection) => T): T {
  return useTeamsStore(selector);
}

export function selectTeamSessionRoles(state: TeamSessionProjection, teamId: string, requestedRunId?: string): readonly TeamRoleBindingRecord[] {
  const team = state.teams.find((team) => team.id === teamId);
  if (!team) return EMPTY_TEAM_SESSION_ROLES;
  const runId = requestedRunId ?? team.activeRunId;
  return runId ? selectTeamRunRoles(state, teamId, runId) : EMPTY_TEAM_SESSION_ROLES;
}

export function readTeamSessionRoles(teamId: string): readonly TeamRoleBindingRecord[] {
  return selectTeamSessionRoles(useTeamsStore.getState(), teamId);
}
