import { useTeamsStore } from './store';

export { isTeamApprovalActionable, selectTeamApprovalRunEligibility, selectTeamRunApprovals, type TeamApprovalRunEligibility } from './store';

type TeamApprovalProjection = Pick<ReturnType<typeof useTeamsStore.getState>,
  'teams' | 'runIdsByTeamId' | 'runSnapshotsByRunId'>;

export function useTeamApprovalProjection<T>(selector: (state: TeamApprovalProjection) => T): T {
  return useTeamsStore(selector);
}
