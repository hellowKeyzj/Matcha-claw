import { createContext, useContext } from 'react';
import { createStore } from 'zustand/vanilla';
import type { TeamApprovalResolutionDecision } from '../services/team-runtime-client';

type TeamApprovalSubmission = { approvalId: string } & (
  | { status: 'pending'; decision: TeamApprovalResolutionDecision }
  | { status: 'failed'; error: string }
);

type TeamApprovalDraftState = {
  notes: ReadonlyMap<string, string>;
  submission: TeamApprovalSubmission | null;
};

export function createTeamApprovalDrafts() {
  return createStore<TeamApprovalDraftState>(() => ({ notes: new Map(), submission: null }));
}

export const TeamApprovalDraftsContext = createContext<ReturnType<typeof createTeamApprovalDrafts> | null>(null);

export function useTeamApprovalDrafts() {
  const drafts = useContext(TeamApprovalDraftsContext);
  if (!drafts) throw new Error('TeamApprovalDrafts is required');
  return drafts;
}
