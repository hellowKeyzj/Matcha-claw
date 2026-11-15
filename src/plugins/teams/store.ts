import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { shallow } from 'zustand/shallow';
import { toast } from 'sonner';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex } from '@noble/hashes/utils';
import i18n from '@/i18n';
import { waitForCall } from '@/lib/call-log-await';
import { subscribeTeamChanges } from './services/team-events';
import type { TeamChange } from '@/types/team-events';
import { isTeamDesignFailure, isTeamDesignPatchOperation, isTeamGraphVersion, isTeamReworkLimit, type TeamGraphEditBase, type TeamDesignRecord, type TeamDesignSnapshot, type TeamDesignTarget, type TeamLayoutSave, type TeamRunReworkContinueInput } from '@/types/team-design';
import { createSessionTraceId, logSessionTrace, summarizeError, summarizeIdentifier } from '@/lib/session-trace';
import { matchesOrganizationIdentity, type TeamCreationFailure } from '@/types/call-log/organization';
import { isCallId } from '@/types/call-log/decode';
import type { CallReceipt, CallRecord } from '@/types/call-log';
import type { WaitForCallOptions } from '@/types/call-log/wait';
import type { ManualTeamCreation, TeamCreationObserver } from '@/plugins/teams/types/team-creation';
import { forgetOwnedSessions } from '@/plugins/chat/session-actions';
import { useChatStore } from '@/plugins/chat/store';
import { agentScope, runtimeEndpointsEqual, sessionIdentitiesEqual, runtimeInstanceScope, validateRuntimeScope, type AgentScope, type RuntimeInstanceScope, type SessionIdentity } from '@/types/desktop/runtime-address';
import {
  cancelTeamRun,
  classifyTeamCreationFailure,
  createTeamRun,
  createTeamRoleSession,
  deleteTeamInstance,
  exportTeamRunGraphYaml,
  importTeamRunGraphYaml,
  deleteTeamRun,
  listTeamRuns,
  provisionTeamAgents,
  readTeamRunSnapshot,
  readTeamDesignSnapshot,
  startTeamDesign,
  startTeamRun,
  continueTeamRunRework,
  exitTeamDesign,
  patchTeamDesignGraph,
  resolveTeamApproval,
  resumeTeam,
  submitTeamRunDecision,
  submitTeamRunGraphPatch,
  type TeamApprovalRecord,
  type TeamDecisionType,
  type TeamEventRecord,
  type TeamGraphPatchOperation,
  type TeamGraphSnapshotRecord,
  type TeamGraphYamlExportResult,
  type TeamGraphYamlImportResult,
  type TeamRoleBindingRecord,
  type TeamRunListItem,
  type TeamRunSummary,
} from '@/plugins/teams/services/team-runtime-client';

import type { ManualTeamCandidate, TeamSkillCandidate, TeamSkillCreationPlan } from '@/plugins/teams/types/team-creation';
import type { TeamMeta } from '@/plugins/teams/types/team';

interface TeamOperationOptions {
  errorFeedback?: 'store' | 'caller';
}

interface TeamDeletionOptions extends TeamOperationOptions {
  onAccepted?: (receipt: CallReceipt) => void;
}

type DeletionTarget = { teamId: string; runId?: string };
type PendingDeletion = DeletionTarget & { receipt: CallReceipt };

export function selectTeamDeletionPending(state: Pick<TeamsState, 'pendingDeletions'>, teamId: string, runId?: string): boolean {
  return state.pendingDeletions.some((deletion) => coversDeletion(deletion, teamId, runId));
}

export interface TeamReworkContinuation {
  input: TeamRunReworkContinueInput;
  leaderIdentity: SessionIdentity;
  scope: AgentScope;
  status: 'unconfirmed' | 'outcome-unknown' | 'acknowledged';
  error: string | null;
}

const REWORK_CONTINUE_REJECTIONS = new Set([
  'rework_context_invalid', 'run_not_active', 'execution_expired', 'graph_version_mismatch',
  'invalid_rework_continuation', 'idempotency_conflict', 'command_id_conflict', 'node_not_found',
  'stale_node_execution', 'attempt_number_overflow', 'batch_number_overflow', 'batch_mismatch',
  'scope_busy', 'invalid_rework_port', 'rework_not_blocked', 'rework_limit_not_increased',
  'graph_base_mismatch', 'invalid_graph_patch', 'invalid_settlement_event', 'invalid_node_output_port',
]);

export type TeamRunSnapshotReadRecord = {
  teamId: string;
  snapshot: TeamRunSnapshotRecord | null;
  loading: boolean;
  error: string | null;
};

export type TeamApprovalRunEligibility = 'actionable' | 'cancelled' | 'readonly';

export function selectTeamApprovalRunEligibility(
  state: Pick<TeamsState, 'runSnapshotsByRunId'>,
  teamId: string,
  runId: string,
): TeamApprovalRunEligibility {
  const record = state.runSnapshotsByRunId[runId];
  const snapshot = record?.snapshot;
  if (record?.teamId !== teamId || snapshot?.run?.runId !== runId) return 'readonly';
  if (snapshot.lifecycle === 'cancelled') return 'cancelled';
  return snapshot.lifecycle === 'active' && !record.error
    && snapshot.startGate?.status === 'started' ? 'actionable' : 'readonly';
}

export function isTeamApprovalActionable(approval: TeamApprovalRecord, runEligibility: TeamApprovalRunEligibility): boolean {
  return runEligibility === 'actionable' && approval.status === 'pending'
    && (approval.subject === 'work_node' || approval.subject === 'human_decision');
}

interface TeamsState {
  teams: TeamMeta[];
  activeTeamId: string | null;
  runIdsByTeamId: Record<string, string[]>;
  runListByTeamId: Record<string, TeamRunListItem[]>;
  loadingByTeamId: Record<string, boolean>;
  errorByTeamId: Record<string, string | undefined>;
  planTeamSkillCreation: (candidate: TeamSkillCandidate) => TeamSkillCreationPlan;
  createTeam: (input: TeamSkillCandidate) => string;
  createManualTeam: (input: ManualTeamCandidate) => string;
  manualTeamCreationId: string | null;
  manualTeamCreationsByTeamId: Record<string, ManualTeamCreation | undefined>;
  designByRunId: Record<string, TeamDesignRecord | undefined>;
  runSnapshotsByRunId: Record<string, TeamRunSnapshotReadRecord | undefined>;
  refreshDesignSnapshot: (target: TeamDesignTarget, options?: { invalidate?: boolean }) => Promise<void>;
  observeTeamDesign: (target: TeamDesignTarget, projection?: 'design' | 'workspace') => () => void;
  startDesign: (target: TeamDesignTarget) => Promise<void>;
  startRun: (target: TeamDesignTarget) => Promise<void>;
  reworkContinuations: Record<string, TeamReworkContinuation | undefined>;
  continueRework: (input: TeamRunReworkContinueInput) => Promise<void>;
  exitDesign: (target: TeamDesignTarget) => Promise<void>;
  submitRunGraphPatch: (target: TeamDesignTarget, operations: TeamGraphPatchOperation[], base?: TeamGraphEditBase) => Promise<void>;
  retryRunLayoutSave: (target: TeamDesignTarget) => Promise<void>;
  createRoleSession: (target: TeamDesignTarget, roleId: string, requestId: string) => Promise<TeamRoleBindingRecord>;
  createManualTeamWithProgress: (input: ManualTeamCandidate) => Promise<{ teamId: string; runId: string }>;
  continueManualTeamCreation: (teamId: string) => Promise<{ teamId: string; runId: string }>;
  retryManualTeamIntroductions: (teamId: string) => Promise<void>;
  resetManualTeamCreation: () => void;
  replaceTeamSkillVersion: (input: { teamId: string; expectedCurrentVersion: string; candidate: TeamSkillCandidate }) => string;
  setActiveTeam: (teamId: string | null) => void;
  setActiveRun: (teamId: string, runId: string | null) => void;
  pendingDeletions: PendingDeletion[];
  deleteTeam: (teamId: string, options?: TeamDeletionOptions) => Promise<void>;
  provisionTeamAgents: (teamId: string, options?: TeamOperationOptions & TeamCreationObserver & Pick<WaitForCallOptions<'organization'>, 'onUpdate'> & { receipt?: CallReceipt; onAccepted?: (receipt: CallReceipt) => void }) => Promise<void>;
  createRun: (teamId: string, options?: TeamOperationOptions & TeamCreationObserver & { onPhase?: (phase: 'initializing_sessions' | 'loading_team', runId: string) => void }) => Promise<TeamRunSummary>;
  loadRun: (teamId: string, runId: string) => Promise<void>;
  syncRunList: (teamId: string, runId?: string) => Promise<void>;
  deleteRun: (teamId: string, runId?: string, options?: TeamDeletionOptions) => Promise<void>;
  refreshSnapshot: (teamId: string, options?: TeamOperationOptions & { force?: boolean; runId?: string }) => Promise<void>;
  exportGraphYaml: (teamId: string, runId?: string) => Promise<TeamGraphYamlExportResult>;
  importGraphYaml: (teamId: string, yaml: string, runId?: string) => Promise<TeamGraphYamlImportResult>;
  resumeRun: (teamId: string) => Promise<void>;
  cancelRun: (teamId: string, reason?: string, runId?: string) => Promise<void>;
  resolveApproval: (
    target: TeamDesignTarget,
    approvalId: string,
    decision: 'approve' | 'deny' | 'abort',
    note?: string,
  ) => Promise<void>;
  submitDecision: (teamId: string, decision: TeamDecisionType, note?: string) => Promise<void>;
}

interface TeamSnapshotRead {
  dirty: boolean;
  removed: boolean;
  promise: Promise<void>;
}

type TeamRunReads = Promise<[PromiseSettledResult<void>, PromiseSettledResult<void>]>;
type TeamWriteReadback = { key: string; reads?: TeamRunReads; settled?: Awaited<TeamRunReads> };

interface RoleSessionCreation {
  roleId: string;
  removed: boolean;
  receipt?: CallReceipt;
  sessionRef?: string;
  promise?: Promise<TeamRoleBindingRecord>;
}

type TeamLayoutBatch = {
  readback: TeamWriteReadback;
  positions: TeamLayoutSave['positions'];
} & (
  | { status: 'unconfirmed' | 'outcome-unknown'; send: () => Promise<unknown> }
  | { status: 'acknowledged' }
);

interface TeamLayoutWrite {
  target: TeamDesignTarget;
  pending: TeamLayoutSave['positions'];
  batch?: TeamLayoutBatch;
  failure?: { error: unknown };
  promise?: Promise<void>;
  removed: boolean;
}

const layoutWrites = new Map<string, TeamLayoutWrite>();
const roleSessionCreations = new Map<string, RoleSessionCreation>();
const designReads = new Map<string, TeamSnapshotRead>();
const designObservers = new Map<string, { target: TeamDesignTarget; design: number; workspace: number; reconciledWrite?: { key: string; includeRun: boolean } }>();
let disposeDesignEvents: (() => void) | null = null;

function designTargetKey(target: TeamDesignTarget): string {
  return JSON.stringify([target.teamId, target.runId]);
}

export function reworkContinuationKey(input: Pick<TeamRunReworkContinueInput, 'teamId' | 'runId' | 'batchId' | 'nodeId' | 'sourcePort' | 'sourceNodeExecutionId'>): string {
  return JSON.stringify([input.teamId, input.runId, input.batchId, input.nodeId, input.sourcePort, input.sourceNodeExecutionId]);
}

function summarizeTeamDesignSnapshot(snapshot: TeamDesignSnapshot) {
  const nodeStatusCounts = { pending: 0, ready: 0, queued: 0, running: 0, waiting_for_user: 0, completed: 0, passed: 0, failed: 0, skipped: 0, cancelled: 0, other: 0 };
  for (const node of snapshot.graph.nodes) {
    const status = node.status && Object.hasOwn(nodeStatusCounts, node.status) ? node.status as keyof typeof nodeStatusCounts : 'other';
    nodeStatusCounts[status] += 1;
  }
  return {
    teamHash: summarizeIdentifier(snapshot.teamId).hash,
    runHash: summarizeIdentifier(snapshot.runId).hash,
    versionHash: summarizeIdentifier(snapshot.graphVersion).hash,
    epochHash: summarizeIdentifier(snapshot.designEpoch).hash,
    startGate: snapshot.startGate.status,
    nodeCount: snapshot.graph.nodes.length,
    nodeStatusCounts,
    runtimeErrorCode: snapshot.runtimeError?.errorCode ?? null,
  };
}

function teamRunErrorMessage(snapshot: TeamDesignSnapshot): string | null {
  const failure = snapshot.runtimeError;
  if (!failure) return null;
  const nodeLabel = (nodeId: string) => snapshot.graph.nodes.find((node) => node.nodeId === nodeId)?.title || nodeId;
  const edge = failure.edgeId && snapshot.graph.edges.find((edge) => edge.edgeId === failure.edgeId);
  const location = edge
    ? `${nodeLabel(edge.sourceNodeId)} → ${nodeLabel(edge.targetNodeId)}`
    : failure.nodeId ? nodeLabel(failure.nodeId) : null;
  return location ? `${location}: ${failure.error}` : failure.error;
}

function teamWriteKey(operation: 'graph' | 'approval' | 'cancelled', identity: string): string {
  return `${operation}:${bytesToHex(sha256(new TextEncoder().encode(identity)))}`;
}

function refreshObservedDesigns(change: TeamChange): void {
  const state = useTeamsStore.getState();
  for (const [key, observer] of designObservers) {
    const { target, workspace } = observer;
    const readsSnapshot = workspace > 0 || state.runSnapshotsByRunId[target.runId]?.teamId === target.teamId;
    if (change.kind === 'resync') {
      observer.reconciledWrite = undefined;
      void state.syncRunList(target.teamId, target.runId).catch(() => {});
      const action = actionInFlightByKey.get(`design:${key}`)?.readback;
      const readback = action ?? layoutWrites.get(key)?.batch?.readback;
      // Recovery replaces a previously started read, not a still-pending commit.
      if (readback?.reads) {
        readback.reads = undefined;
        readback.settled = undefined;
        void readRunGraph(target, readsSnapshot || action !== undefined, readback);
      } else {
        void readRunGraph(target, readsSnapshot);
      }
      continue;
    }
    if (change.teamId !== null && change.teamId !== target.teamId) continue;
    if (change.kind === 'team') {
      if (change.list) void state.syncRunList(target.teamId, target.runId).catch(() => {});
      if (change.snapshot && readsSnapshot) void readRunSnapshot(state, target).catch(() => {});
      continue;
    }
    if (change.runId !== target.runId) continue;
    const { list, design, snapshot } = change.projections;
    if (list === 'unavailable' && change.teamId !== null) {
      void state.syncRunList(target.teamId, target.runId).catch(() => {});
      continue;
    }
    const needsDesign = design === 'all' || design === 'workspace' && workspace > 0;
    const needsSnapshot = snapshot && readsSnapshot;
    const writeKey = change.idempotencyKey;
    if (writeKey !== undefined) {
      const action = actionInFlightByKey.get(`design:${key}`)?.readback;
      if (action?.key === writeKey) {
        void readRunGraph(target, true, action);
        continue;
      }
      const layout = layoutWrites.get(key);
      if (!snapshot && layout?.promise && layout.batch?.readback.key === writeKey) {
        void readRunGraph(target, false, layout.batch.readback);
        continue;
      }
    }
    const reconciled = writeKey !== undefined && observer.reconciledWrite?.key === writeKey
      ? observer.reconciledWrite : undefined;
    if (!reconciled && needsDesign) {
      void state.refreshDesignSnapshot(target, { invalidate: true }).catch(() => {});
    }
    if (needsSnapshot && !reconciled?.includeRun) void readRunSnapshot(state, target).catch(() => {});
  }
}

function readRunSnapshot(state: TeamsState, target: TeamDesignTarget): Promise<void> {
  return state.refreshSnapshot(target.teamId, { force: true, runId: target.runId, errorFeedback: 'caller' });
}

function removeRunReads(teamId: string, runId?: string): void {
  if (runId === undefined) runListRequests.delete(teamId);
  else for (let request = runListRequests.get(teamId)?.first; request; request = request.next) request.deletedRunIds.add(runId);
  for (const reads of [designReads, snapshotReads]) {
    const targets = runId === undefined ? reads.keys() : [designTargetKey({ teamId, runId })];
    for (const key of targets) {
      if (runId === undefined && (JSON.parse(key) as [string, string])[0] !== teamId) continue;
      const entry = reads.get(key);
      if (entry) {
        entry.removed = true;
        reads.delete(key);
      }
    }
  }
  for (const [key, entry] of layoutWrites) {
    if (entry.target.teamId === teamId && (runId === undefined || entry.target.runId === runId)) {
      entry.removed = true;
      layoutWrites.delete(key);
    }
  }
  for (const [key, entry] of roleSessionCreations) {
    const [entryTeamId, entryRunId] = JSON.parse(key) as [string, string, string];
    if (entryTeamId === teamId && (runId === undefined || entryRunId === runId)) {
      entry.removed = true;
      roleSessionCreations.delete(key);
    }
  }
  for (const [key, entry] of actionInFlightByKey) {
    if (!key.startsWith('design:')) continue;
    const [entryTeamId, entryRunId] = JSON.parse(key.slice('design:'.length)) as [string, string];
    if (entryTeamId === teamId && (runId === undefined || entryRunId === runId)) {
      entry.removed = true;
      actionInFlightByKey.delete(key);
    }
  }
  for (const [key, observer] of designObservers) {
    if (observer.target.teamId === teamId && (runId === undefined || observer.target.runId === runId)) designObservers.delete(key);
  }
  if (designObservers.size === 0) {
    disposeDesignEvents?.();
    disposeDesignEvents = null;
  }
}

function prepareRunGraphPatch(target: TeamDesignTarget, operations: TeamGraphPatchOperation[], requestId: string, base?: TeamGraphEditBase): () => Promise<unknown> {
  const snapshot = useTeamsStore.getState().designByRunId[target.runId]?.snapshot;
  if (snapshot?.teamId !== target.teamId || snapshot.runId !== target.runId) throw new Error('Team run snapshot is required');
  for (const [expected, current] of [
    [base?.node, base?.node ? snapshot.graph.nodes.find((node) => node.nodeId === base.node!.nodeId) : undefined],
    [base?.edge, base?.edge ? snapshot.graph.edges.find((edge) => edge.edgeId === base.edge!.edgeId) : undefined],
  ] as const) {
    if (expected && (!current || !equalTeamDesignValue(expected,
      Object.fromEntries(Object.keys(expected).map((key) => [key, Reflect.get(current, key)]))))) {
      throw new Error(i18n.t('teams:run.graphCanvas.editConflict'));
    }
  }
  if (base?.reworkLimit) {
    const { nodeId, sourcePort, maxReworks } = base.reworkLimit;
    const node = snapshot.graph.nodes.find((node) => node.nodeId === nodeId);
    if (!node || node.reworkLimits[sourcePort] !== maxReworks) throw new Error(i18n.t('teams:run.graphCanvas.editConflict'));
  }
  const frozenTarget = { ...target, scope: resolveTeamRuntimeScope(target.teamId, target.runId) };
  if (snapshot.startGate.status === 'designing') {
    const designEpoch = snapshot.designEpoch;
    if (!designEpoch) throw new Error('Team design snapshot is required');
    return () => patchTeamDesignGraph({
      ...frozenTarget, designEpoch, expectedGraphVersion: snapshot.graphVersion,
      commandId: requestId, idempotencyKey: requestId, operations,
    });
  }
  return () => submitTeamRunGraphPatch({
    scope: frozenTarget.scope, runId: frozenTarget.runId, summary: 'graph_patch',
    patch: {
      ...(snapshot.graph.graphId ? { baseGraphId: snapshot.graph.graphId } : {}),
      ...(snapshot.graph.workflowPlanId ? { baseWorkflowPlanId: snapshot.graph.workflowPlanId } : {}),
      operations,
    },
    idempotencyKey: requestId,
  });
}

function readRunGraph(target: TeamDesignTarget, includeRun: boolean, readback?: TeamWriteReadback): TeamRunReads {
  if (readback?.reads && !readback.settled?.some((read) => read.status === 'rejected')) return readback.reads;
  const state = useTeamsStore.getState();
  const settled = readback?.settled;
  const reads = Promise.allSettled([
    settled?.[0].status === 'fulfilled' ? Promise.resolve() : state.refreshDesignSnapshot(target, { invalidate: true }),
    !includeRun || settled?.[1].status === 'fulfilled' ? Promise.resolve() : readRunSnapshot(state, target),
  ]);
  if (readback) {
    readback.reads = reads;
    readback.settled = undefined;
    void reads.then((result) => {
      if (readback.reads === reads) readback.settled = result;
    });
  }
  return reads;
}

async function reconcileRunWrite(target: TeamDesignTarget, write: { removed: boolean }, readback: TeamWriteReadback | undefined, includeRun: boolean) {
  const key = designTargetKey(target);
  const observer = designObservers.get(key);
  let reads: Awaited<TeamRunReads>;
  let pending: TeamRunReads;
  do {
    pending = readRunGraph(target, includeRun, readback);
    reads = await pending;
  } while (readback && readback.reads !== pending && designObservers.get(key) === observer && !write.removed);
  if (readback?.reads === pending && observer && designObservers.get(key) === observer
    && !write.removed && reads.every((read) => read.status === 'fulfilled')) {
    // Keep only the latest reconciled write for this observation.
    observer.reconciledWrite = { key: readback.key, includeRun };
  }
  return reads;
}

function publishLayoutSave(entry: TeamLayoutWrite): void {
  if (entry.removed) return;
  const positions = { ...entry.batch?.positions, ...entry.pending };
  const layoutSave: TeamLayoutSave | undefined = Object.keys(positions).length === 0 ? undefined
    : entry.failure ? { status: 'failed', positions, error: entry.failure.error instanceof Error ? entry.failure.error.message : String(entry.failure.error) }
      : { status: 'saving', positions };
  useTeamsStore.setState((state) => {
    const current = state.designByRunId[entry.target.runId];
    return current?.snapshot?.teamId === entry.target.teamId ? { designByRunId: { ...state.designByRunId,
      [entry.target.runId]: { ...current, layoutSave },
    } } : {};
  });
}

function layoutWriteFailure(error: unknown): 'design-context-stale' | 'context-stale' | 'node-not-found' | 'unconfirmed' {
  if (!(error instanceof Error) || !isTeamDesignFailure(error.cause)) return 'unconfirmed';
  switch (error.cause.errorCode) {
    case 'graph_version_mismatch':
    case 'stale_design_epoch':
    case 'not_designing':
      return 'design-context-stale';
    case 'graph_base_mismatch':
      return 'context-stale';
    case 'node_not_found':
      return 'node-not-found';
    default:
      return 'unconfirmed';
  }
}

function drainRunLayout(entry: TeamLayoutWrite): Promise<void> {
  if (entry.promise) return entry.promise;
  entry.failure = undefined;
  entry.promise = Promise.resolve().then(async () => {
    try {
      while (!entry.removed && (entry.batch || Object.keys(entry.pending).length > 0)) {
        if (!entry.batch) {
          const positions = entry.pending;
          const operations = Object.entries(positions).map(([nodeId, position]) => ({ op: 'set_node_position' as const, nodeId, position }));
          const requestId = createRequestId('run-layout');
          entry.batch = { status: 'unconfirmed', readback: { key: teamWriteKey('graph', requestId) }, positions, send: prepareRunGraphPatch(entry.target, operations, requestId) };
          entry.pending = Object.create(null);
        }
        const batch = entry.batch;
        let failure: { error: unknown } | undefined;
        let rejectedMissingNode = false;
        try {
          if (batch.status !== 'acknowledged') {
            await batch.send();
            entry.batch = { status: 'acknowledged', readback: batch.readback, positions: batch.positions };
          }
        } catch (error) {
          failure = { error };
          const rejection = layoutWriteFailure(error);
          // Renderer design guards run only after the original command is absent from the ledger.
          if (rejection === 'design-context-stale'
            || batch.status === 'unconfirmed' && (rejection === 'context-stale' || rejection === 'node-not-found')) {
            entry.pending = Object.assign(Object.create(null), batch.positions, entry.pending);
            entry.batch = undefined;
            rejectedMissingNode = rejection === 'node-not-found';
          } else if (batch.status !== 'acknowledged') {
            entry.batch = { ...batch, status: 'outcome-unknown' };
          }
        }
        if (entry.removed) {
          if (failure) throw failure.error;
          return;
        }
        try {
          const [designRead] = await reconcileRunWrite(entry.target, entry,
            entry.batch?.status === 'acknowledged' || batch.readback.reads ? batch.readback : undefined, false);
          if (designRead.status === 'rejected') throw designRead.reason;
          if (rejectedMissingNode) {
            const snapshot = useTeamsStore.getState().designByRunId[entry.target.runId]?.snapshot;
            if (snapshot?.teamId === entry.target.teamId && snapshot.runId === entry.target.runId) {
              const nodeIds = new Set(snapshot.graph.nodes.map((node) => node.nodeId));
              for (const [nodeId, position] of Object.entries(entry.pending)) {
                if (!nodeIds.has(nodeId) && position === batch.positions[nodeId]) delete entry.pending[nodeId];
              }
              if (Object.keys(entry.pending).length === 0) failure = undefined;
            }
          }
        } catch (error) {
          failure ??= { error };
        }
        if (failure) throw failure.error;
        if (entry.removed) return;
        entry.batch = undefined;
        publishLayoutSave(entry);
      }
    } catch (error) {
      entry.failure = { error };
      publishLayoutSave(entry);
      throw error;
    } finally {
      entry.promise = undefined;
      if (!entry.batch && Object.keys(entry.pending).length === 0 && layoutWrites.get(designTargetKey(entry.target)) === entry) {
        layoutWrites.delete(designTargetKey(entry.target));
      }
    }
  });
  publishLayoutSave(entry);
  return entry.promise;
}

async function waitForRunLayout(target: TeamDesignTarget): Promise<void> {
  const entry = layoutWrites.get(designTargetKey(target));
  if (entry?.promise) await entry.promise;
  if (entry?.failure) throw entry.failure.error;
}

function submitRunLayout(target: TeamDesignTarget, operations: Extract<TeamGraphPatchOperation, { op: 'set_node_position' }>[]): Promise<void> {
  resolveTeamMeta(useTeamsStore.getState().teams, target.teamId);
  const key = designTargetKey(target);
  if (deletionOwnsTarget(useTeamsStore.getState(), target.teamId, target.runId) || actionInFlightByKey.has(`design:${key}`)) throw new Error('Team run mutation is already pending');
  const snapshot = useTeamsStore.getState().designByRunId[target.runId]?.snapshot;
  if (snapshot?.teamId !== target.teamId || snapshot.runId !== target.runId) throw new Error('Team run snapshot is required');
  const entry: TeamLayoutWrite = layoutWrites.get(key) ?? { target: { ...target }, pending: Object.create(null), removed: false };
  for (const { nodeId, position } of operations) entry.pending[nodeId] = { ...position };
  layoutWrites.set(key, entry);
  entry.failure = undefined;
  if (entry.promise) publishLayoutSave(entry);
  return drainRunLayout(entry);
}

async function mutateTeamDesign<Result>(target: TeamDesignTarget, operation: string, completion: 'acknowledged' | 'reconciled', action: (requestId: string) => Promise<Result>, write?: TeamOperationOptions & { requestId?: string; key?: (requestId: string) => string; committed?: (result: Result) => boolean }): Promise<void> {
  resolveTeamMeta(useTeamsStore.getState().teams, target.teamId);
  requireDeletionIdle(target.teamId, target.runId);
  const key = `design:${designTargetKey(target)}`;
  const graphWrite = operation === 'run-graph-patch' || operation === 'run-graph-import' || operation.startsWith('run-rework-continue:');
  const existing = actionInFlightByKey.get(key);
  if (existing) {
    if (existing.operation !== operation || graphWrite) throw new Error('Team run mutation is already pending');
    return existing.promise;
  }
  const requestId = write?.requestId ?? createRequestId(operation.split(':', 1)[0]);
  const entry = { operation, readback: undefined as TeamWriteReadback | undefined, removed: false, promise: Promise.resolve() };
  entry.promise = Promise.resolve().then(async () => {
    if (entry.removed) return;
    try {
      if (operation === 'run-cancel') await layoutWrites.get(designTargetKey(target))?.promise?.catch(() => {});
      else await waitForRunLayout(target);
      if (entry.removed) return;
      let actionFailure: { error: unknown } | undefined;
      let committed = false;
      const writeKey = write?.key?.(requestId) ?? (graphWrite ? teamWriteKey('graph', requestId) : undefined);
      if (writeKey !== undefined) entry.readback = { key: writeKey };
      try {
        const result = await action(requestId);
        committed = write?.committed?.(result) ?? true;
      } catch (error) {
        actionFailure = { error };
      }
      if (!entry.removed) {
        const includeRun = entry.readback !== undefined
          || operation === 'run-start' && Boolean(designObservers.get(designTargetKey(target))?.workspace);
        const readback = committed || entry.readback?.reads ? entry.readback : undefined;
        const [designRead, runRead] = await reconcileRunWrite(target, entry, readback, includeRun);
        // Read errors stay in their records; only reconciled actions require readback to complete.
        const failure = actionFailure ?? (completion === 'reconciled' && runRead.status === 'rejected' ? { error: runRead.reason } : undefined);
        if (failure) {
          const error = failure.error;
          if (!entry.removed && write?.errorFeedback !== 'caller') useTeamsStore.setState((state) => {
            const current = state.designByRunId[target.runId];
            return current ? { designByRunId: { ...state.designByRunId, [target.runId]: {
              ...current, error: error instanceof Error ? error.message : String(error),
            } } } : {};
          });
          throw error;
        }
        if (completion === 'reconciled' && designRead.status === 'rejected') throw designRead.reason;
      }
      if (actionFailure) throw actionFailure.error;
    } finally {
      if (actionInFlightByKey.get(key) === entry) {
        actionInFlightByKey.delete(key);
        if (!entry.removed) useTeamsStore.setState((state) => {
          const current = state.designByRunId[target.runId];
          return current ? { designByRunId: { ...state.designByRunId, [target.runId]: { ...current, mutationPending: deletionOwnsTarget(state, target.teamId, target.runId) } } } : {};
        });
      }
    }
  });
  actionInFlightByKey.set(key, entry);
  useTeamsStore.setState((state) => ({ designByRunId: { ...state.designByRunId, [target.runId]: {
    ...state.designByRunId[target.runId],
    snapshot: state.designByRunId[target.runId]?.snapshot ?? null,
    loading: state.designByRunId[target.runId]?.loading ?? false,
    error: write?.errorFeedback === 'caller' ? state.designByRunId[target.runId]?.error ?? null : null,
    mutationPending: true,
  } } }));
  return entry.promise;
}

type TeamRunListInput = { kind: 'read'; runId?: string } | { kind: 'resume'; requestId: string };

type TeamRunListRequest = {
  promise: Promise<ReadonlyMap<string, unknown> | void>;
  deletedRunIds: Set<string>;
  started: boolean;
  next?: TeamRunListRequest;
} & ({ kind: 'read'; scope: Set<string> | null } | Extract<TeamRunListInput, { kind: 'resume' }>);

const snapshotReads = new Map<string, TeamSnapshotRead>();
const runListRequests = new Map<string, { first: TeamRunListRequest; last: TeamRunListRequest }>();
const actionInFlightByKey = new Map<string, { promise: Promise<void>; operation?: string; removed?: boolean; readback?: TeamWriteReadback }>();

type DeletionFlight = DeletionTarget & { promise: Promise<void>; receipt?: CallReceipt; accepted: Set<(receipt: CallReceipt) => void> };
const deletionFlights = new Set<DeletionFlight>();

function coversDeletion(target: DeletionTarget, teamId: string, runId?: string): boolean {
  return target.teamId === teamId && (target.runId === undefined || target.runId === runId);
}

function deletionOwnsTarget(state: TeamsState, teamId: string, runId?: string): boolean {
  for (const flight of deletionFlights) if (coversDeletion(flight, teamId, runId)) return true;
  return selectTeamDeletionPending(state, teamId, runId);
}

function requireDeletionIdle(teamId: string, runId?: string): void {
  if (deletionOwnsTarget(useTeamsStore.getState(), teamId, runId)) throw new Error('Team deletion is already pending');
}

function hasTeamDeletion(state: TeamsState, teamId: string): boolean {
  for (const flight of deletionFlights) if (flight.teamId === teamId) return true;
  return state.pendingDeletions.some((item) => item.teamId === teamId);
}

export function planTeamSkillCreation(state: TeamRunRoleSources & Pick<TeamsState, 'teams'>, candidate: TeamSkillCandidate): TeamSkillCreationPlan {
  const teamSkillName = candidate.teamSkillPackage.name;
  const teamSkillVersion = candidate.teamSkillPackage.version;
  const scope = runtimeInstanceScope(candidate.runtimeScope.endpoint);
  const teams = state.teams.filter((team) => {
    if (team.teamSkillName !== teamSkillName) return false;
    const teamScope = selectTeamRuntimeScope(state, team.id);
    if (!teamScope) throw new Error(i18n.t('teams:chat.runtimeScopeUnavailable'));
    return runtimeEndpointsEqual(teamScope.endpoint, scope.endpoint);
  });
  const sameVersion = teams.find((team) => team.teamSkillName === teamSkillName && team.teamSkillVersion === teamSkillVersion);
  if (sameVersion) {
    return { action: 'open_existing', teamId: sameVersion.id };
  }
  const sameName = teams.find((team) => team.teamSkillName === teamSkillName);
  if (sameName) {
    return {
      action: 'replace_required',
      teamId: sameName.id,
      currentVersion: sameName.teamSkillVersion,
      incomingVersion: teamSkillVersion,
    };
  }
  return { action: 'create' };
}

function sanitizeRunIdSegment(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'run';
}

function createGeneratedTeamRunId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  const rawId = cryptoApi?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `teamrun-${sanitizeRunIdSegment(rawId)}`;
}

function isSafeRunId(value: string): boolean {
  return /^[a-zA-Z0-9._-]+$/.test(value);
}

export type TeamRunRoleSources = Pick<TeamsState, 'designByRunId' | 'runListByTeamId' | 'runSnapshotsByRunId'>;

const EMPTY_TEAM_RUN_APPROVALS: readonly TeamApprovalRecord[] = [];
const EMPTY_TEAM_RUN_ROLES: readonly TeamRoleBindingRecord[] = [];

function acceptedRunSnapshot(state: Pick<TeamsState, 'runSnapshotsByRunId'>, teamId: string, runId: string): TeamRunSnapshotRecord | null {
  const record = state.runSnapshotsByRunId[runId];
  return record?.teamId === teamId ? record.snapshot : null;
}

export function selectTeamRunApprovals(state: Pick<TeamsState, 'runSnapshotsByRunId'>, teamId: string, runId: string): readonly TeamApprovalRecord[] {
  const snapshot = acceptedRunSnapshot(state, teamId, runId);
  return snapshot?.run?.runId === runId ? snapshot.approvals : EMPTY_TEAM_RUN_APPROVALS;
}

export function selectTeamRunRoles(state: TeamRunRoleSources, teamId: string, runId: string): readonly TeamRoleBindingRecord[] {
  const design = state.designByRunId[runId]?.snapshot;
  const listed = state.runListByTeamId[teamId]?.find((run) => run.runId === runId)?.sessions;
  const observed = acceptedRunSnapshot(state, teamId, runId)?.roles;
  // An extant Run only adds confirmed bindings. Availability can hide them, not revoke them.
  let roles: readonly TeamRoleBindingRecord[] = design?.teamId === teamId ? design.roles : EMPTY_TEAM_RUN_ROLES;
  if (listed && listed.length > roles.length) roles = listed;
  if (observed && observed.length > roles.length) roles = observed;
  return roles;
}

export function selectTeamRunWorkspace(state: TeamRunRoleSources, teamId: string, runId: string) {
  const design = state.designByRunId[runId]?.snapshot;
  if (design?.teamId === teamId) return design.workspace;
  return acceptedRunSnapshot(state, teamId, runId)?.run?.workspace
    ?? state.runListByTeamId[teamId]?.find((run) => run.runId === runId)?.workspace;
}

export function selectTeamRuntimeScope(
  state: TeamRunRoleSources & Pick<TeamsState, 'teams'>,
  teamId: string,
  runId?: string,
): AgentScope | RuntimeInstanceScope | null {
  const team = state.teams.find((team) => team.id === teamId);
  if (!team) return null;
  const targetRunId = runId ?? team.activeRunId;
  const role = targetRunId ? selectTeamRunRoles(state, teamId, targetRunId).find((role) => role.roleId === 'leader') : undefined;
  if (role) return agentScope(role.sessionIdentity.endpoint, role.sessionIdentity.agentId);
  const leader = team.manualTeam?.members.find((member) => member.isLeader);
  if (leader?.endpoint) return agentScope(leader.endpoint, leader.agentId);
  return team.runtimeScope ?? null;
}

export function resolveTeamRuntimeScope(teamId: string, runId?: string): AgentScope | RuntimeInstanceScope {
  const state = useTeamsStore.getState();
  resolveTeamMeta(state.teams, teamId);
  const scope = selectTeamRuntimeScope(state, teamId, runId);
  if (!scope) throw new Error(i18n.t('teams:chat.runtimeScopeUnavailable'));
  return scope;
}

function toTeamMeta(input: TeamSkillCandidate, teamId: string, now: number): TeamMeta {
  const packagePath = input.packagePath.trim();
  return {
    id: teamId,
    runtimeScope: runtimeInstanceScope(input.runtimeScope.endpoint),
    name: input.displayName.trim() || input.teamSkillPackage.name,
    teamSkillName: input.teamSkillPackage.name,
    teamSkillVersion: input.teamSkillPackage.version,
    teamSkillDescription: input.teamSkillPackage.description,
    packagePath,
    sourcePath: packagePath,
    sourceType: 'teamskill',
    createdAt: now,
    updatedAt: now,
  };
}

function toManualTeamMeta(input: ManualTeamCandidate, teamId: string, now: number): TeamMeta {
  const teamName = input.displayName.trim() || input.manualTeam.name;
  const leaders = input.manualTeam.members.filter((member) => member.isLeader);
  if (leaders.length !== 1) throw new Error(i18n.t('teams:create.manualLeaderRequired'));
  const leader = leaders[0];
  return {
    id: teamId,
    runtimeScope: agentScope(leader.endpoint, leader.agentId),
    name: teamName,
    teamSkillName: input.manualTeam.name,
    teamSkillVersion: input.manualTeam.version,
    teamSkillDescription: input.manualTeam.description,
    packagePath: `manual:${teamId}`,
    sourcePath: `manual:${teamId}`,
    sourceType: 'manual',
    manualTeam: {
      ...input.manualTeam,
      name: teamName,
      members: input.manualTeam.members.map((member) => ({ ...member, endpoint: { ...member.endpoint }, skills: [...member.skills], tools: [...member.tools] })),
    },
    createdAt: now,
    updatedAt: now,
  };
}

function freezeManualTeamCandidate(input: ManualTeamCandidate): ManualTeamCandidate {
  return Object.freeze({
    ...input,
    runtimeScope: Object.freeze({ ...input.runtimeScope, endpoint: Object.freeze({ ...input.runtimeScope.endpoint }) }),
    manualTeam: Object.freeze({
      ...input.manualTeam,
      members: Object.freeze(input.manualTeam.members.map((member) => Object.freeze({
        ...member,
        endpoint: Object.freeze({ ...member.endpoint }),
        skills: Object.freeze([...member.skills]),
        tools: Object.freeze([...member.tools]),
      }))),
    }),
  }) as unknown as ManualTeamCandidate;
}

class ConfirmedTeamProvisionFailure extends Error {}

function updateManualTeamCreation(teamId: string, update: (current: ManualTeamCreation) => ManualTeamCreation): void {
  useTeamsStore.setState((state) => {
    const current = state.manualTeamCreationsByTeamId[teamId];
    return current ? { manualTeamCreationsByTeamId: { ...state.manualTeamCreationsByTeamId, [teamId]: update(current) } } : {};
  });
}

function observeManualTeamProvision(teamId: string, call: CallRecord<'organization'>): void {
  updateManualTeamCreation(teamId, (current) => {
    if (current.status !== 'running' && current.status !== 'retrying_introductions') return current;
    if (current.provisionReceipt?.callId !== call.callId) throw new Error('Manual team progress does not match the provision call');
    if (current.progress?.callId === call.callId && call.revision <= current.progress.revision) return current;
    const progress = call.detail.provision?.progress;
    const memberCount = current.candidate.manualTeam.members.filter((member) => !member.isLeader).length;
    if (progress && progress.members.length !== memberCount) throw new Error('Manual team progress does not match the selected members');
    const failure = call.detail.creationFailure;
    if (failure?.memberIndex !== undefined && failure.memberIndex >= memberCount) throw new Error('Manual team failure does not match the selected members');
    return {
      ...current,
      materialized: current.materialized || call.detail.provision?.nativeInstalled === true && call.detail.provision.commit === 'committed',
      phase: progress?.stage ?? current.phase,
      preparationObserved: current.preparationObserved || progress?.stage === 'reading_profiles' || progress?.stage === 'generating_introductions',
      progress: progress ? { ...progress, members: [...progress.members], callId: call.callId, revision: call.revision } : current.progress,
      failure: current.failure ?? (failure ? { ...failure } : null),
    };
  });
}

function reportTeamError(teamId: string, error: unknown, options?: TeamOperationOptions): void {
  if (options?.errorFeedback === 'caller') return;
  const message = error instanceof Error ? error.message : String(error);
  useTeamsStore.setState((state) => ({ errorByTeamId: { ...state.errorByTeamId, [teamId]: message } }));
}

function isConfirmedProvisionFailure(call: CallRecord<'organization'>): boolean {
  return (call.status === 'failed' || call.status === 'rejected')
    && (call.detail.outcome === 'rejected' || call.detail.outcome === 'unavailable')
    && call.detail.provision?.commit !== 'outcome_unknown';
}

function resolveTeamMeta(teams: TeamMeta[], teamId: string): TeamMeta {
  const team = teams.find((row) => row.id === teamId);
  if (!team) {
    throw new Error(`Team not found: ${teamId}`);
  }
  return team;
}

function resolveActiveRunId(state: Pick<TeamsState, 'teams'>, teamId: string): string {
  const team = resolveTeamMeta(state.teams, teamId);
  if (!team.activeRunId) {
    throw new Error(`Team run is required: ${teamId}`);
  }
  return team.activeRunId;
}

function provisionActionKey(team: TeamMeta): string {
  return team.sourceType === 'manual'
    ? `provision-agents:manual:${team.teamSkillVersion}`
    : `provision-agents:${team.teamSkillName}:${team.teamSkillVersion}`;
}

function idempotencyKey(teamId: string, action: string): string {
  return `${teamId}:${action}`;
}

function createRequestId(actionKey: string): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  return `${actionKey}:${cryptoApi?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
}

async function runActionOnce(actionKey: string, action: (requestId: string) => Promise<void>): Promise<void> {
  const inFlight = actionInFlightByKey.get(actionKey);
  if (inFlight) {
    await inFlight.promise;
    return;
  }

  const requestId = createRequestId(actionKey);
  const promise = action(requestId);
  actionInFlightByKey.set(actionKey, { promise });
  try {
    await promise;
  } finally {
    actionInFlightByKey.delete(actionKey);
  }
}

function mergeEvents(existing: TeamEventRecord[], incoming: TeamEventRecord[]): TeamEventRecord[] {
  if (incoming.length === 0) {
    return existing;
  }
  const byEventId = new Map<string, TeamEventRecord>();
  for (const event of existing) {
    byEventId.set(event.eventId, event);
  }
  for (const event of incoming) {
    byEventId.set(event.eventId, event);
  }
  return Array.from(byEventId.values()).sort((left, right) => {
    if (left.revision !== right.revision) {
      return left.revision - right.revision;
    }
    return left.createdAt - right.createdAt;
  });
}

function withoutKey<T>(record: Record<string, T>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([candidate]) => candidate !== key));
}

function appendRunId(existingRunIds: string[] | undefined, runId: string): string[] {
  const runIds = existingRunIds ?? [];
  return runIds.includes(runId) ? runIds : [...runIds, runId];
}

function equalStringArray(left: readonly string[] | undefined, right: readonly string[]): boolean {
  if (!left || left.length !== right.length) {
    return false;
  }
  return left.every((value, index) => value === right[index]);
}

function teamRunIds(state: TeamsState, teamId: string): string[] {
  const active = state.teams.find((team) => team.id === teamId)?.activeRunId;
  return [...new Set([
    ...(active ? [active] : []), ...(state.runIdsByTeamId[teamId] ?? []),
    ...(state.runListByTeamId[teamId] ?? []).map((run) => run.runId),
    ...Object.entries(state.designByRunId).flatMap(([id, record]) => record?.snapshot?.teamId === teamId ? [id] : []),
    ...Object.entries(state.runSnapshotsByRunId).flatMap(([id, record]) => record?.teamId === teamId ? [id] : []),
    ...Object.values(state.reworkContinuations).flatMap((request) => request?.input.teamId === teamId ? [request.input.runId] : []),
  ])];
}

function removeRunIdsFromRecord<T>(record: Record<string, T>, runIds: string[]): Record<string, T> {
  if (!runIds.some((runId) => Object.hasOwn(record, runId))) return record;
  const next = { ...record };
  for (const runId of runIds) delete next[runId];
  return next;
}

function removeRunProjections(state: TeamsState, teamId: string, runIds: string[]) {
  const removed = new Set(runIds);
  return {
    reworkContinuations: runIds.length === 0 ? state.reworkContinuations : removeRunIdsFromRecord(state.reworkContinuations,
      Object.entries(state.reworkContinuations).flatMap(([key, request]) => request?.input.teamId === teamId && removed.has(request.input.runId) ? [key] : [])),
    designByRunId: removeRunIdsFromRecord(state.designByRunId, runIds.filter((id) => !state.designByRunId[id]?.snapshot || state.designByRunId[id]?.snapshot?.teamId === teamId)),
    runSnapshotsByRunId: removeRunIdsFromRecord(state.runSnapshotsByRunId, runIds.filter((id) => state.runSnapshotsByRunId[id]?.teamId === teamId)),
  };
}

function forgetDeletedSessions(state: TeamsState, { teamId, runId }: DeletionTarget, runIds: string[]): void {
  const listed = state.runListByTeamId[teamId] ?? [];
  const identities = listed.filter((run) => runId === undefined || run.runId === runId).flatMap((run) => run.sessions.map((role) => role.sessionIdentity));
  for (const id of runIds) {
    const design = state.designByRunId[id]?.snapshot;
    for (const role of acceptedRunSnapshot(state, teamId, id)?.roles ?? []) identities.push(role.sessionIdentity);
    if (design?.teamId === teamId) for (const role of design.roles) identities.push(role.sessionIdentity);
  }
  for (const { meta } of Object.values(useChatStore.getState().loadedSessions)) {
    const owner = meta.ownership;
    if (meta.sessionIdentity && owner?.kind === 'team' && owner.teamId === teamId && (runId === undefined || owner.teamRunId === runId)) {
      identities.push(meta.sessionIdentity);
    }
  }
  forgetOwnedSessions(identities);
}

function selectMostRecentRunId(runs: Iterable<TeamRunSummary | null | undefined>): string | undefined {
  let latest: TeamRunSummary | undefined;
  for (const run of runs) {
    if (run && (!latest || run.taskNumber > latest.taskNumber)) latest = run;
  }
  return latest?.runId;
}

function* knownRuns(state: TeamsState, teamId: string, runIds: readonly string[], rows: readonly TeamRunListItem[]) {
  yield* rows;
  for (const runId of runIds) yield acceptedRunSnapshot(state, teamId, runId)?.run;
}

function isTeamMeta(value: unknown): value is TeamMeta {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.id === 'string'
    && typeof record.name === 'string'
    && (record.runtimeScope === undefined || validateRuntimeScope(record.runtimeScope) === null && isRecord(record.runtimeScope)
      && (record.runtimeScope.kind === 'agent' || record.runtimeScope.kind === 'runtime-instance'))
    && typeof record.teamSkillName === 'string'
    && typeof record.teamSkillVersion === 'string'
    && typeof record.packagePath === 'string'
    && typeof record.sourcePath === 'string'
    && (record.sourceType === undefined || record.sourceType === 'teamskill' || record.sourceType === 'manual')
    && (record.activeRunId === undefined || (typeof record.activeRunId === 'string' && isSafeRunId(record.activeRunId)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

type TeamRunSnapshotUnavailableSection =
  | 'nodeInputStates'
  | 'roles'
  | 'stages'
  | 'workflowPlan'
  | 'dispatchGroups'
  | 'dispatchTasks'
  | 'dispatches'
  | 'dispatchExecutions'
  | 'messages'
  | 'nodePromptDeliveries'
  | 'gates'
  | 'kickbacks';

type TeamRunSnapshotRecord = Awaited<ReturnType<typeof readTeamRunSnapshot>> & {
  unavailableSections?: TeamRunSnapshotUnavailableSection[];
};

function isSnapshotSectionAvailable(snapshot: TeamRunSnapshotRecord, section: TeamRunSnapshotUnavailableSection): boolean {
  return !snapshot.unavailableSections?.includes(section);
}

function retainTeamRoleBindings(current: TeamRoleBindingRecord[] | undefined, incoming: TeamRoleBindingRecord[]): TeamRoleBindingRecord[] {
  if (current === incoming || !current) return incoming;
  const currentByBinding = new Map(current.map((role) => [JSON.stringify([role.runId, role.roleId, role.sessionRef]), role]));
  const roles = incoming.map((role) => {
    const previous = currentByBinding.get(JSON.stringify([role.runId, role.roleId, role.sessionRef]));
    if (!previous) return role;
    const next = {
      ...role,
      endpointRef: runtimeEndpointsEqual(previous.endpointRef, role.endpointRef) ? previous.endpointRef : role.endpointRef,
      sessionIdentity: sessionIdentitiesEqual(previous.sessionIdentity, role.sessionIdentity) ? previous.sessionIdentity : role.sessionIdentity,
    };
    return shallow(previous, next) ? previous : next;
  });
  return shallow(current, roles) ? current : roles;
}

function retainTeamRunListRow(current: TeamRunListItem | undefined, incoming: TeamRunListItem, teamId: string): TeamRunListItem {
  const next = {
    ...incoming,
    teamId,
    workspace: current?.workspace.status === incoming.workspace.status ? current.workspace : incoming.workspace,
    sessions: retainTeamRoleBindings(current?.sessions, incoming.sessions),
  };
  return current && shallow(current, next) ? current : next;
}

// These values come from validated JSON Teams projections, not arbitrary runtime objects.
function equalTeamDesignValue(current: unknown, incoming: unknown): boolean {
  if (Object.is(current, incoming)) return true;
  if (Array.isArray(current)) {
    return Array.isArray(incoming) && current.length === incoming.length
      && current.every((value, index) => equalTeamDesignValue(value, incoming[index]));
  }
  if (!isRecord(current) || !isRecord(incoming)) return false;
  const keys = Object.keys(incoming);
  return keys.length === Object.keys(current).length
    && keys.every((key) => Object.hasOwn(current, key) && equalTeamDesignValue(current[key], incoming[key]));
}

function retainTeamDesignGraph(current: TeamGraphSnapshotRecord | undefined, incoming: TeamGraphSnapshotRecord): TeamGraphSnapshotRecord {
  if (!current || current.runId !== incoming.runId || current.graphId !== incoming.graphId) return incoming;
  const currentNodes = new Map(current.nodes.map((node) => [node.nodeId, node]));
  const nodes = incoming.nodes.map((node) => {
    const previous = currentNodes.get(node.nodeId);
    return equalTeamDesignValue(previous, node) ? previous! : node;
  });
  const currentEdges = new Map(current.edges.map((edge) => [edge.edgeId, edge]));
  const edges = incoming.edges.map((edge) => {
    const previous = currentEdges.get(edge.edgeId);
    return equalTeamDesignValue(previous, edge) ? previous! : edge;
  });
  const graph = {
    ...incoming,
    nodes: shallow(current.nodes, nodes) ? current.nodes : nodes,
    edges: shallow(current.edges, edges) ? current.edges : edges,
    layout: equalTeamDesignValue(current.layout, incoming.layout) ? current.layout : incoming.layout,
    rework: equalTeamDesignValue(current.rework, incoming.rework) ? current.rework : incoming.rework,
  };
  return shallow(current, graph) ? current : graph;
}

function retainProjectionRows<T>(current: T[] | undefined, incoming: T[], key: (row: T) => string): T[] {
  if (!current?.length) return current && incoming.length === 0 ? current : incoming;
  const previousByKey = new Map(current.map((row) => [key(row), row]));
  const rows = incoming.map((row) => {
    const previous = previousByKey.get(key(row));
    return previous !== undefined && equalTeamDesignValue(previous, row) ? previous : row;
  });
  return shallow(current, rows) ? current : rows;
}

function teamRunSnapshotPatch(teamId: string, runId: string, incoming: TeamRunSnapshotRecord, state: TeamsState) {
  const previous = acceptedRunSnapshot(state, teamId, runId);
  if (!incoming.run && previous?.run && deletionOwnsTarget(state, teamId, runId)) {
    return { runSnapshotsByRunId: { ...state.runSnapshotsByRunId, [runId]: { teamId, snapshot: previous, loading: false, error: null } } };
  }
  const runIds = incoming.run ? appendRunId(state.runIdsByTeamId[teamId], runId) : state.runIdsByTeamId[teamId];
  const snapshot = {
    ...incoming,
    run: equalTeamDesignValue(previous?.run, incoming.run) ? previous!.run : incoming.run,
    roles: isSnapshotSectionAvailable(incoming, 'roles') ? retainTeamRoleBindings(previous?.roles, incoming.roles) : previous?.roles ?? [],
    approvals: retainProjectionRows(previous?.approvals, incoming.approvals, (approval) => approval.approvalId),
    artifacts: retainProjectionRows(previous?.artifacts, incoming.artifacts, (artifact) => artifact.artifactId),
    events: mergeEvents(previous?.events ?? [], incoming.events),
  };
  return {
    runSnapshotsByRunId: { ...state.runSnapshotsByRunId, [runId]: { teamId, snapshot, loading: false, error: null } },
    runIdsByTeamId: runIds === state.runIdsByTeamId[teamId] ? state.runIdsByTeamId : { ...state.runIdsByTeamId, [teamId]: runIds },
  };
}

function enqueueRunList(teamId: string, input: TeamRunListInput): Promise<void> {
  resolveTeamMeta(useTeamsStore.getState().teams, teamId);
  const join = (request: TeamRunListRequest) => request.promise.then((failures) => {
    if (failures && input.kind === 'read' && input.runId !== undefined && failures.has(input.runId)) throw failures.get(input.runId);
  });
  const queue = runListRequests.get(teamId);
  const previous = queue?.last;
  if (input.kind === 'read' && previous?.kind === 'read' && !previous.started) {
    if (input.runId === undefined) previous.scope = null;
    else previous.scope?.add(input.runId);
    return join(previous);
  }
  const entry: TeamRunListRequest = {
    ...(input.kind === 'read' ? { kind: 'read' as const, scope: input.runId === undefined ? null : new Set([input.runId]) } : input),
    promise: Promise.resolve(), started: false, deletedRunIds: new Set(),
  };
  const lane = queue ?? { first: entry, last: entry };
  if (previous) previous.next = entry;
  lane.last = entry;
  runListRequests.set(teamId, lane);
  entry.promise = (previous ? previous.promise.catch(() => {}) : Promise.resolve()).then(async () => {
    if (runListRequests.get(teamId) !== lane) return;
    const baseline = useTeamsStore.getState();
    const team = resolveTeamMeta(baseline.teams, teamId);
    const activeRunAtRead = team.activeRunId;
    entry.started = true;
    if (entry.kind === 'resume') {
      if (hasTeamDeletion(baseline, teamId)) throw new Error('Team deletion is already pending');
      const result = await resumeTeam({ teamId, scope: resolveTeamRuntimeScope(teamId), idempotencyKey: entry.requestId });
      apply(result.runs, null, new Set(result.activeRunIds));
      return;
    }
    const scope = entry.scope;
    if (scope === null) {
      const result = await listTeamRuns({ teamId, scope: resolveTeamRuntimeScope(teamId) });
      apply(result.runs, null);
      return;
    }
    const ids = [...scope];
    const results = await Promise.allSettled(ids.map(async (id) =>
      listTeamRuns({ teamId, runId: id, scope: resolveTeamRuntimeScope(teamId, id) })));
    const rows: TeamRunListItem[] = [];
    const confirmed = new Set<string>();
    const failures = new Map<string, unknown>();
    for (const [index, result] of results.entries()) {
      const id = ids[index];
      if (result.status === 'fulfilled') {
        confirmed.add(id);
        rows.push(...result.value.runs);
      } else failures.set(id, result.reason);
    }
    if (confirmed.size > 0) apply(rows, confirmed);
    return failures;

    function apply(rows: TeamRunListItem[], scope: Set<string> | null, resumed?: ReadonlySet<string>) {
      if (runListRequests.get(teamId) !== lane) return;
      useTeamsStore.setState((state) => {
        const currentTeam = state.teams.find((team) => team.id === teamId);
        if (!currentTeam) return state;
        const baselineIds = baseline.runIdsByTeamId[teamId] ?? [];
        const currentRunIds = state.runIdsByTeamId[teamId] ?? [];
        const currentRunList = state.runListByTeamId[teamId] ?? [];
        const indexed = !scope || scope.size > 1;
        const currentRuns = indexed ? new Map(currentRunList.map((run) => [run.runId, run])) : undefined;
        const activeRunId = currentTeam.activeRunId;
        const baselineRunIds = indexed ? new Set(baselineIds) : undefined;
        const currentRunIdSet = indexed ? new Set(currentRunIds) : undefined;
        const wasListed = (id: string) => baselineRunIds?.has(id) ?? baselineIds.includes(id);
        const isListed = (id: string) => currentRunIdSet?.has(id) ?? currentRunIds.includes(id);
        const currentRow = (id: string) => currentRuns ? currentRuns.get(id) : currentRunList.find((run) => run.runId === id);
        const incomingRuns = rows.filter(({ runId }) => !entry.deletedRunIds.has(runId) && (!wasListed(runId) || isListed(runId)));
        const incomingIds = new Set(incomingRuns.map(({ runId }) => runId));
        // An older full-list response cannot remove Runs added after it started.
        // Absence from a projection is not the outcome of an admitted deletion.
        const removable = (id: string) => !deletionOwnsTarget(state, teamId, id);
        const removed = scope === null ? currentRunIds.filter((id) => !incomingIds.has(id) && wasListed(id) && removable(id))
          : [...scope].filter((id) => {
            if (incomingIds.has(id) || !removable(id)) return false;
            if (isListed(id) || id === activeRunId || state.runSnapshotsByRunId[id]?.teamId === teamId
              || state.designByRunId[id]?.snapshot?.teamId === teamId) return true;
            const key = designTargetKey({ teamId, runId: id });
            return designObservers.has(key) || designReads.has(key) || snapshotReads.has(key);
          });
        const retained = removeRunProjections(state, teamId, removed);
        let unavailableDesigns: TeamsState['designByRunId'] | undefined;
        for (const id of removed) {
          const key = designTargetKey({ teamId, runId: id });
          if (designObservers.has(key)) {
            unavailableDesigns ??= { ...retained.designByRunId };
            unavailableDesigns[id] = { snapshot: null, loading: false, mutationPending: false, error: null };
          }
          removeRunReads(teamId, id);
        }
        const removedIds = new Set(removed);
        const addedIds = incomingRuns.filter(({ runId }) => !isListed(runId)).map(({ runId }) => runId);
        const nextRunIds = scope
          ? removed.length || addedIds.length ? [...currentRunIds.filter((id) => !removedIds.has(id)), ...addedIds] : currentRunIds
          : [...incomingIds, ...currentRunIds.filter((id) => !incomingIds.has(id) && !removedIds.has(id))];
        const projected = incomingRuns.map((run) => retainTeamRunListRow(currentRow(run.runId), run, teamId));
        let nextRunList = currentRunList;
        if (!scope) {
          nextRunList = projected;
          for (const id of nextRunIds) {
            if (incomingIds.has(id)) continue;
            const row = currentRow(id);
            if (row) nextRunList.push(row);
          }
        } else if (removed.length || projected.some((row) => row !== currentRow(row.runId))) {
          const updated = new Map(projected.map((row) => [row.runId, row]));
          nextRunList = currentRunList.flatMap((row) => {
            if (removedIds.has(row.runId)) return [];
            const next = updated.get(row.runId);
            updated.delete(row.runId);
            return next ?? row;
          });
          nextRunList.push(...updated.values());
        }
        const selectionChanged = activeRunId !== activeRunAtRead;
        const keepingDeletion = activeRunId !== undefined && !removable(activeRunId);
        const keepSelectedRun = activeRunId === undefined ? selectionChanged
          : !removedIds.has(activeRunId) && (keepingDeletion || selectionChanged || scope !== null || nextRunIds.includes(activeRunId));
        const nextActiveRunId = resumed && !keepingDeletion
          ? (selectionChanged ? undefined : selectMostRecentRunId(incomingRuns.filter((row) => resumed.has(row.runId))))
            ?? (keepSelectedRun ? activeRunId : undefined)
          : keepSelectedRun ? activeRunId : selectMostRecentRunId(knownRuns(state, teamId, nextRunIds, nextRunList));
        const patch = {
          ...retained,
          designByRunId: unavailableDesigns ?? retained.designByRunId,
          teams: activeRunId !== nextActiveRunId
            ? state.teams.map((team) => team.id === teamId ? { ...team, activeRunId: nextActiveRunId, updatedAt: Date.now() } : team)
            : state.teams,
          runIdsByTeamId: equalStringArray(currentRunIds, nextRunIds) ? state.runIdsByTeamId : { ...state.runIdsByTeamId, [teamId]: nextRunIds },
          runListByTeamId: shallow(currentRunList, nextRunList) ? state.runListByTeamId : { ...state.runListByTeamId, [teamId]: nextRunList },
        };
        return Object.entries(patch).every(([key, value]) => state[key as keyof TeamsState] === value) ? state : patch;
      });
    }
  }).finally(() => {
    if (runListRequests.get(teamId) !== lane) return;
    if (entry.next) lane.first = entry.next;
    else runListRequests.delete(teamId);
  });
  return join(entry);
}

function deletionDesignState(state: TeamsState, { teamId, runId }: DeletionTarget, pending: boolean) {
  let design = state.designByRunId;
  const ids = runId === undefined ? Object.keys(design) : [runId];
  for (const id of ids) {
    const record = design[id];
    if (!record) continue;
    const owner = record.snapshot?.teamId ?? state.runSnapshotsByRunId[id]?.teamId;
    if (owner !== undefined ? owner !== teamId : runId !== id && !state.runIdsByTeamId[teamId]?.includes(id)) continue;
    const mutationPending = pending || actionInFlightByKey.has(`design:${designTargetKey({ teamId, runId: id })}`);
    if (record.mutationPending === mutationPending) continue;
    if (design === state.designByRunId) design = { ...design };
    design[id] = { ...record, mutationPending };
  }
  return design;
}

function applyConfirmedDeletion(target: DeletionTarget, receipt: CallReceipt): void {
  const { teamId, runId } = target;
  const state = useTeamsStore.getState();
  const ids = runId === undefined ? teamRunIds(state, teamId) : [runId];
  removeRunReads(teamId, runId);
  forgetDeletedSessions(state, target, ids);
  useTeamsStore.setState((current) => {
    const pendingDeletions = current.pendingDeletions.filter((item) => item.receipt.callId !== receipt.callId);
    const projections = removeRunProjections(current, teamId, ids);
    if (runId === undefined) {
      const cleaningUp = current.manualTeamCreationsByTeamId[teamId]?.status === 'cleaning_up';
      return {
        ...projections, pendingDeletions,
        teams: current.teams.filter((team) => team.id !== teamId),
        activeTeamId: current.activeTeamId === teamId ? null : current.activeTeamId,
        manualTeamCreationId: current.manualTeamCreationId === teamId && !cleaningUp ? null : current.manualTeamCreationId,
        manualTeamCreationsByTeamId: cleaningUp ? current.manualTeamCreationsByTeamId : withoutKey(current.manualTeamCreationsByTeamId, teamId),
        runIdsByTeamId: withoutKey(current.runIdsByTeamId, teamId), runListByTeamId: withoutKey(current.runListByTeamId, teamId),
        loadingByTeamId: withoutKey(current.loadingByTeamId, teamId), errorByTeamId: withoutKey(current.errorByTeamId, teamId),
      };
    }
    const remainingIds = (current.runIdsByTeamId[teamId] ?? []).filter((id) => id !== runId);
    const remainingRuns = (current.runListByTeamId[teamId] ?? []).filter((run) => run.runId !== runId);
    return {
      ...projections, pendingDeletions,
      teams: current.teams.some((team) => team.id === teamId && team.activeRunId === runId)
        ? current.teams.map((team) => team.id !== teamId ? team : { ...team,
          activeRunId: selectMostRecentRunId(knownRuns(current, teamId, remainingIds, remainingRuns)), updatedAt: Date.now() }) : current.teams,
      runIdsByTeamId: { ...current.runIdsByTeamId, [teamId]: remainingIds },
      runListByTeamId: { ...current.runListByTeamId, [teamId]: remainingRuns },
    };
  });
}

function deletionFeedback({ teamId, runId }: DeletionTarget, receipt: CallReceipt, failed: boolean, cause?: unknown): Error {
  const state = useTeamsStore.getState();
  const teamName = state.teams.find((team) => team.id === teamId)?.name ?? teamId;
  const number = runId === undefined ? undefined : state.runListByTeamId[teamId]?.find((run) => run.runId === runId)?.taskNumber
    ?? acceptedRunSnapshot(state, teamId, runId)?.run?.taskNumber;
  const name = runId === undefined ? teamName : `${teamName} / ${number ? i18n.t('teams:run.taskLabel', { number: String(number).padStart(2, '0') }) : runId}`;
  const message = i18n.t(failed ? 'teams:deletion.unavailable' : 'teams:deletion.unconfirmed', { name });
  if (failed) toast.error(message, { id: receipt.callId });
  else toast.warning(message, { id: receipt.callId });
  return new Error(message, { cause });
}

async function observeDeletion(target: DeletionTarget, receipt: CallReceipt): Promise<void> {
  const { teamId, runId } = target;
  const call = await waitForCall(receipt, 'organization', { timeoutMs: null, resumeOnReconnect: {
    onUnconfirmed: () => { deletionFeedback(target, receipt, false); },
    verify: async (call) => {
      const { detail } = call;
      const matches = runId === undefined
        ? call.command === 'team.delete' && await matchesOrganizationIdentity(detail.teamId, detail.teamIdHash, teamId)
        : call.command === 'team.runDelete' && await matchesOrganizationIdentity(detail.runId, detail.runIdHash, runId)
          && (detail.teamId === null && detail.teamIdHash === null || await matchesOrganizationIdentity(detail.teamId, detail.teamIdHash, teamId));
      if (!matches || call.status === 'succeeded' && detail.outcome !== (runId === undefined ? 'tombstoned' : 'purged')) {
        throw new Error('Call does not confirm the requested deletion');
      }
    },
  } }).catch((cause: unknown) => { throw deletionFeedback(target, receipt, false, cause); });
  if (call.status === 'succeeded') {
    applyConfirmedDeletion(target, receipt);
    return;
  }
  useTeamsStore.setState((state) => ({ pendingDeletions: state.pendingDeletions.filter((item) => item.receipt.callId !== receipt.callId) }));
  throw deletionFeedback(target, receipt, call.status === 'failed' || call.status === 'rejected');
}

function deleteTarget(target: DeletionTarget, options?: TeamDeletionOptions): Promise<void> {
  const { teamId, runId } = target;
  const state = useTeamsStore.getState();
  const existing = [...deletionFlights].find((flight) => flight.teamId === teamId && flight.runId === runId);
  if (existing) {
    if (existing.receipt) options?.onAccepted?.(existing.receipt);
    else if (options?.onAccepted) existing.accepted.add(options.onAccepted);
    return existing.promise;
  }
  const pinned = state.pendingDeletions.find((item) => item.teamId === teamId && item.runId === runId);
  if (!pinned) {
    const team = resolveTeamMeta(state.teams, teamId);
    if (runId !== undefined) {
      const designOwner = state.designByRunId[runId]?.snapshot?.teamId;
      const snapshotOwner = state.runSnapshotsByRunId[runId]?.teamId;
      if (designOwner !== undefined && designOwner !== teamId || snapshotOwner !== undefined && snapshotOwner !== teamId
        || designOwner !== teamId && snapshotOwner !== teamId && team.activeRunId !== runId && !state.runIdsByTeamId[teamId]?.includes(runId)
          && !state.runListByTeamId[teamId]?.some((run) => run.runId === runId)) throw new Error(i18n.t('teams:create.manualProgress.failureReasons.run_team_mismatch'));
      if (actionInFlightByKey.has(`design:${designTargetKey({ teamId, runId })}`)) throw new Error('Team run mutation is already pending');
    }
    if (runId === undefined ? hasTeamDeletion(state, teamId) : deletionOwnsTarget(state, teamId, runId)) throw new Error('Team deletion is already pending');
  }
  return runDeletion(target, pinned?.receipt, options);
}

function runDeletion(target: DeletionTarget, saved?: CallReceipt, options?: TeamDeletionOptions): Promise<void> {
  const { teamId, runId } = target;
  const flight: DeletionFlight = { ...target, receipt: saved, accepted: new Set(), promise: Promise.resolve() };
  if (options?.onAccepted) flight.accepted.add(options.onAccepted);
  deletionFlights.add(flight);
  flight.promise = Promise.resolve().then(async () => {
    let receipt = saved;
    if (!receipt) {
      const writes = runId === undefined
        ? [...actionInFlightByKey].flatMap(([key, action]) => key.startsWith('design:') && (JSON.parse(key.slice('design:'.length)) as [string, string])[0] === teamId ? [action.promise] : []) : [];
      for (const layout of layoutWrites.values()) if (layout.promise && coversDeletion(target, layout.target.teamId, layout.target.runId)) writes.push(layout.promise);
      if (writes.length) await Promise.allSettled(writes);
      const scope = resolveTeamRuntimeScope(teamId, runId);
      const admitted = runId === undefined ? await deleteTeamInstance({ teamId, scope }) : await deleteTeamRun({ runId, scope });
      flight.receipt = receipt = admitted;
      useTeamsStore.setState((current) => ({ pendingDeletions: [...current.pendingDeletions, { ...target, receipt: admitted }] }));
    }
    for (const accepted of flight.accepted) {
      try { accepted(receipt); } catch (error) { console.error('Team deletion admission observer failed', error); }
    }
    flight.accepted.clear();
    await observeDeletion(target, receipt);
  }).catch((error: unknown) => {
    if (!flight.receipt) reportTeamError(teamId, error, options);
    throw error;
  }).finally(() => {
    deletionFlights.delete(flight);
    useTeamsStore.setState((current) => {
      if (!current.teams.some((team) => team.id === teamId)) return current;
      const pending = selectTeamDeletionPending(current, teamId, runId);
      const designByRunId = deletionDesignState(current, target, pending);
      const loadingChanged = runId === undefined && current.loadingByTeamId[teamId] !== pending;
      return designByRunId === current.designByRunId && !loadingChanged ? current : { designByRunId,
        ...(loadingChanged ? { loadingByTeamId: { ...current.loadingByTeamId, [teamId]: pending } } : {}) };
    });
  });
  useTeamsStore.setState((current) => {
    const designByRunId = deletionDesignState(current, target, true);
    const loading = runId === undefined && !current.loadingByTeamId[teamId];
    const clearError = !saved && options?.errorFeedback !== 'caller' && current.errorByTeamId[teamId] !== undefined;
    return designByRunId === current.designByRunId && !loading && !clearError ? current : { designByRunId,
      ...(loading ? { loadingByTeamId: { ...current.loadingByTeamId, [teamId]: true } } : {}),
      ...(clearError ? { errorByTeamId: withoutKey(current.errorByTeamId, teamId) } : {}),
    };
  });
  return flight.promise;
}

function persistedTeams(state: TeamsState) {
  return {
    teams: state.teams,
    activeTeamId: state.activeTeamId,
    runIdsByTeamId: state.runIdsByTeamId,
    runListByTeamId: state.runListByTeamId,
    pendingDeletions: state.pendingDeletions,
  };
}

const teamStorage = createJSONStorage<ReturnType<typeof persistedTeams>>(() => window.localStorage);
let persistedTeamState: ReturnType<typeof persistedTeams> | undefined;

export const useTeamsStore = create<TeamsState>()(
  persist(
    (set, get) => ({
      teams: [],
      pendingDeletions: [],
      activeTeamId: null,
      manualTeamCreationId: null,
      manualTeamCreationsByTeamId: {},
      designByRunId: {},
      runSnapshotsByRunId: {},
      reworkContinuations: {},
      refreshDesignSnapshot: async (requestedTarget, options) => {
        const target = { ...requestedTarget };
        resolveTeamMeta(get().teams, target.teamId);
        const key = designTargetKey(target);
        const traceId = createSessionTraceId('team-design-snapshot');
        const existing = designReads.get(key);
        if (existing) {
          if (options?.invalidate) existing.dirty = true;
          logSessionTrace('renderer.team_run.design_snapshot.in_flight', traceId, () => ({
            teamHash: summarizeIdentifier(target.teamId).hash,
            runHash: summarizeIdentifier(target.runId).hash,
            invalidated: options?.invalidate === true,
            dirty: existing.dirty,
          }));
          return existing.promise;
        }
        const frozenTarget = { ...target, scope: resolveTeamRuntimeScope(target.teamId, target.runId) };
        const entry: TeamSnapshotRead = { dirty: false, removed: false, promise: Promise.resolve() };
        designReads.set(key, entry);
        entry.promise = Promise.resolve().then(async () => {
          if (entry.removed) return;
          set((state) => ({ designByRunId: { ...state.designByRunId, [target.runId]: {
            ...state.designByRunId[target.runId],
            snapshot: state.designByRunId[target.runId]?.snapshot ?? null, loading: true,
            mutationPending: Boolean(state.designByRunId[target.runId]?.mutationPending) || deletionOwnsTarget(state, target.teamId, target.runId),
            error: state.designByRunId[target.runId]?.error ?? null,
          } } }));
          try {
            do {
              entry.dirty = false;
              let snapshot: TeamDesignSnapshot;
              try {
                snapshot = await readTeamDesignSnapshot(frozenTarget);
              } catch (error) {
                if (entry.dirty && !entry.removed) {
                  logSessionTrace('renderer.team_run.design_snapshot.dirty_discarded', traceId, () => ({
                    teamHash: summarizeIdentifier(target.teamId).hash,
                    runHash: summarizeIdentifier(target.runId).hash,
                    result: 'error',
                    error: 'design_snapshot_failed',
                  }));
                  continue;
                }
                throw error;
              }
              if (entry.removed) return;
              if (entry.dirty) {
                logSessionTrace('renderer.team_run.design_snapshot.dirty_discarded', traceId, () => ({
                  ...summarizeTeamDesignSnapshot(snapshot), result: 'success',
                }));
                continue;
              }
              set((state) => {
                if (!state.teams.some((team) => team.id === target.teamId)) return {};
                const current = state.designByRunId[target.runId];
                const previous = current?.snapshot;
                snapshot = {
                  ...snapshot,
                  workspace: previous?.workspace.status === snapshot.workspace.status ? previous.workspace : snapshot.workspace,
                  graph: retainTeamDesignGraph(previous?.teamId === snapshot.teamId && previous.runId === snapshot.runId ? previous.graph : undefined, snapshot.graph),
                  roles: retainTeamRoleBindings(previous?.roles, snapshot.roles),
                };
                return {
                  designByRunId: { ...state.designByRunId, [target.runId]: { ...current,
                    snapshot, loading: false, mutationPending: Boolean(current?.mutationPending) || deletionOwnsTarget(state, target.teamId, target.runId), error: teamRunErrorMessage(snapshot) } },
                };
              });
              if (traceId && get().designByRunId[target.runId]?.snapshot?.graph === snapshot.graph) {
                logSessionTrace('renderer.team_run.design_snapshot.applied', traceId, () => ({
                  ...summarizeTeamDesignSnapshot(snapshot),
                  mutationPending: get().designByRunId[target.runId]?.mutationPending ?? false,
                }));
              }
            } while (entry.dirty && !entry.removed);
          } catch (error) {
            if (!entry.removed) set((state) => {
              const current = state.designByRunId[target.runId];
              return current ? { designByRunId: { ...state.designByRunId, [target.runId]: {
                ...current, loading: false, error: error instanceof Error ? error.message : String(error),
              } } } : {};
            });
            logSessionTrace('renderer.team_run.design_snapshot.error', traceId, () => {
              const retained = get().designByRunId[target.runId]?.snapshot;
              return {
                teamHash: summarizeIdentifier(target.teamId).hash,
                runHash: summarizeIdentifier(target.runId).hash,
                error: 'design_snapshot_failed',
                removed: entry.removed,
                retainedSnapshot: Boolean(retained),
                versionHash: summarizeIdentifier(retained?.graphVersion).hash,
                epochHash: summarizeIdentifier(retained?.designEpoch).hash,
                startGate: retained?.startGate.status ?? null,
              };
            });
            throw error;
          } finally {
            if (designReads.get(key) === entry) designReads.delete(key);
          }
        });
        return entry.promise;
      },
      observeTeamDesign: (target, projection = 'design') => {
        resolveTeamMeta(get().teams, target.teamId);
        const key = designTargetKey(target);
        const observer = designObservers.get(key) ?? { target: { ...target }, design: 0, workspace: 0 };
        const firstObserver = observer.design + observer.workspace === 0;
        const firstWorkspace = projection === 'workspace' && observer.workspace === 0;
        observer[projection] += 1;
        designObservers.set(key, observer);
        if (!disposeDesignEvents) disposeDesignEvents = subscribeTeamChanges(refreshObservedDesigns);
        if (firstObserver || firstWorkspace) void get().refreshDesignSnapshot(observer.target, { invalidate: firstObserver }).catch(() => {});
        if (firstWorkspace || firstObserver && get().runSnapshotsByRunId[target.runId]?.teamId === target.teamId) {
          void get().refreshSnapshot(target.teamId, { runId: target.runId, force: firstObserver, errorFeedback: 'caller' }).catch(() => {});
        }
        let disposed = false;
        return () => {
          if (disposed) return;
          disposed = true;
          observer[projection] -= 1;
          if (observer.design + observer.workspace === 0 && designObservers.get(key) === observer) designObservers.delete(key);
          if (designObservers.size === 0) {
            disposeDesignEvents?.();
            disposeDesignEvents = null;
          }
        };
      },
      startDesign: async (requestedTarget) => {
        const target = { ...requestedTarget };
        await mutateTeamDesign(target, 'design-start', 'reconciled', (requestId) => startTeamDesign({
          ...target, scope: resolveTeamRuntimeScope(target.teamId, target.runId), idempotencyKey: requestId,
        }));
      },
      startRun: async (target) => {
        const requestedTarget = { ...target };
        await mutateTeamDesign(requestedTarget, 'run-start', 'reconciled', async (requestId) => {
          const frozenTarget = { ...requestedTarget, scope: resolveTeamRuntimeScope(requestedTarget.teamId, requestedTarget.runId) };
          const snapshot = get().designByRunId[frozenTarget.runId]?.snapshot;
          if (snapshot?.teamId !== frozenTarget.teamId || snapshot.runId !== frozenTarget.runId
            || !(snapshot.startGate.status === 'intake' && snapshot.designEpoch === null
              || snapshot.startGate.status === 'designing' && snapshot.startGate.designEpoch === snapshot.designEpoch
                && snapshot.startGate.graphVersion === snapshot.graphVersion)) {
            throw new Error('Team run start snapshot is required');
          }
          const designEpoch = snapshot.designEpoch;
          const expectedGraphVersion = snapshot.graphVersion;
          const traceId = createSessionTraceId('team-run-start');
          logSessionTrace('renderer.team_run.run_start.requested', traceId, () => summarizeTeamDesignSnapshot(snapshot));
          try {
            const result = await startTeamRun({
              ...frozenTarget, designEpoch, expectedGraphVersion, idempotencyKey: requestId,
            });
            logSessionTrace('renderer.team_run.run_start.returned', traceId, () => ({
              teamHash: summarizeIdentifier(frozenTarget.teamId).hash,
              runHash: summarizeIdentifier(frozenTarget.runId).hash,
              versionHash: summarizeIdentifier(expectedGraphVersion).hash,
              epochHash: summarizeIdentifier(designEpoch).hash,
              outcome: result.outcome,
              readbackPending: true,
            }));
            return result;
          } catch (error) {
            logSessionTrace('renderer.team_run.run_start.error', traceId, () => ({
              teamHash: summarizeIdentifier(frozenTarget.teamId).hash,
              runHash: summarizeIdentifier(frozenTarget.runId).hash,
              error: 'run_start_failed',
              readbackPending: true,
            }));
            throw error;
          }
        });
      },
      continueRework: async (input) => {
        const request = { ...input };
        const target = { teamId: request.teamId, runId: request.runId };
        const key = reworkContinuationKey(request);
        let continuation: TeamReworkContinuation | undefined;
        try {
          await mutateTeamDesign(target, `run-rework-continue:${request.idempotencyKey}`, 'reconciled', async () => {
            const snapshot = get().designByRunId[target.runId]?.snapshot;
            const chat = useChatStore.getState();
            const conversation = chat.currentConversation;
            const meta = conversation?.kind === 'session' ? chat.loadedSessions[conversation.sessionRecordKey]?.meta : null;
            const ownership = meta?.ownership;
            if (snapshot?.teamId !== target.teamId || snapshot.runId !== target.runId || snapshot.startGate.status !== 'started'
              || conversation?.kind !== 'session' || !meta?.sessionIdentity || !sessionIdentitiesEqual(meta.sessionIdentity, conversation.sessionIdentity)
              || ownership?.kind !== 'team' || ownership.roleId !== 'leader' || ownership.teamId !== target.teamId || ownership.teamRunId !== target.runId
              || !snapshot.roles.some((role) => role.roleId === 'leader' && role.runId === target.runId
                && sessionIdentitiesEqual(role.sessionIdentity, conversation.sessionIdentity))) {
              throw new Error('The current team run leader session is required');
            }
            if (Object.keys(request).length !== 10 || ![request.teamId, request.runId, request.nodeId, request.sourcePort,
              request.sourceNodeExecutionId, request.commandId, request.idempotencyKey].every((value) => readNonEmptyString(value) !== null)
              || !Number.isSafeInteger(request.batchId) || request.batchId <= 0 || !isTeamReworkLimit(request.maxReworks)
              || !isTeamGraphVersion(request.expectedGraphVersion)) throw new Error('A valid rework continuation request is required');
            const scope = resolveTeamRuntimeScope(target.teamId, target.runId);
            if (scope.kind !== 'agent' || scope.agentId !== conversation.sessionIdentity.agentId
              || !runtimeEndpointsEqual(scope.endpoint, conversation.sessionIdentity.endpoint)) throw new Error('The current team run leader scope is required');
            const existing = get().reworkContinuations[key];
            if (existing) {
              if (!equalTeamDesignValue(existing.input, request) || !sessionIdentitiesEqual(existing.leaderIdentity, conversation.sessionIdentity)
                || !equalTeamDesignValue(existing.scope, scope)) throw new Error('The original rework continuation request and leader are required');
              continuation = existing;
            } else {
              const blocked = snapshot.graph.rework.blocked.find((entry) => entry.batchId === request.batchId
                && entry.sourceNodeId === request.nodeId && entry.sourcePort === request.sourcePort
                && entry.sourceNodeExecutionId === request.sourceNodeExecutionId);
              if (!blocked || request.maxReworks <= blocked.maxReworks || request.maxReworks <= blocked.used) {
                throw new Error('A matching blocked rework and a higher rework limit are required');
              }
              continuation = { input: request, leaderIdentity: conversation.sessionIdentity, scope, status: 'unconfirmed', error: null };
              set((state) => ({ reworkContinuations: { ...state.reworkContinuations, [key]: continuation } }));
            }
            if (continuation.status === 'acknowledged') return;
            await continueTeamRunRework({ ...continuation.input, scope: continuation.scope });
            continuation = { ...continuation, status: 'acknowledged', error: null };
            if (get().reworkContinuations[key]) set((state) => ({ reworkContinuations: { ...state.reworkContinuations, [key]: continuation } }));
          }, { requestId: request.idempotencyKey });
          if (continuation && get().reworkContinuations[key] === continuation) set((state) => ({ reworkContinuations: withoutKey(state.reworkContinuations, key) }));
        } catch (cause) {
          if (continuation && get().reworkContinuations[key] === continuation) {
            if (continuation.status === 'unconfirmed' && cause instanceof Error && isTeamDesignFailure(cause.cause)
              && REWORK_CONTINUE_REJECTIONS.has(cause.cause.errorCode)) {
              set((state) => ({ reworkContinuations: withoutKey(state.reworkContinuations, key) }));
            } else {
              continuation = { ...continuation, status: continuation.status === 'acknowledged' ? 'acknowledged' : 'outcome-unknown',
                error: cause instanceof Error ? cause.message : String(cause) };
              set((state) => ({ reworkContinuations: { ...state.reworkContinuations, [key]: continuation } }));
            }
          }
          throw cause;
        }
      },
      exitDesign: async (requestedTarget) => {
        const target = { ...requestedTarget };
        await mutateTeamDesign(target, 'design-exit', 'reconciled', () => {
          const snapshot = get().designByRunId[target.runId]?.snapshot;
          if (snapshot?.teamId !== target.teamId || snapshot.runId !== target.runId
            || snapshot.startGate.status !== 'designing'
            || !snapshot.designEpoch || snapshot.startGate.designEpoch !== snapshot.designEpoch) {
            throw new Error('Team design snapshot is required');
          }
          return exitTeamDesign({ ...target, scope: resolveTeamRuntimeScope(target.teamId, target.runId), designEpoch: snapshot.designEpoch });
        });
      },
      submitRunGraphPatch: (requestedTarget, operations, base) => {
        if (operations.some((operation) => operation.op === 'set_node_position' && !isTeamDesignPatchOperation(operation))) {
          return Promise.reject(new Error(i18n.t('common:calls.values.invalidRequest')));
        }
        if (operations.length === 0) return Promise.resolve();
        const target = { ...requestedTarget };
        if (operations.every((operation) => operation.op === 'set_node_position')) {
          try {
            return submitRunLayout(target, operations);
          } catch (error) {
            return Promise.reject(error);
          }
        }
        return mutateTeamDesign(target, 'run-graph-patch', 'acknowledged', (requestId) => prepareRunGraphPatch(target, operations, requestId, base)());
      },
      retryRunLayoutSave: (target) => {
        try {
          resolveTeamMeta(get().teams, target.teamId);
          const key = designTargetKey(target);
          if (deletionOwnsTarget(useTeamsStore.getState(), target.teamId, target.runId) || actionInFlightByKey.has(`design:${key}`)) throw new Error('Team run mutation is already pending');
          const entry = layoutWrites.get(key);
          return entry ? drainRunLayout(entry) : Promise.resolve();
        } catch (error) {
          return Promise.reject(error);
        }
      },
      createRoleSession: (requestedTarget, roleId, requestId) => {
        const target = { ...requestedTarget };
        const snapshot = get().designByRunId[target.runId]?.snapshot;
        if (snapshot?.teamId !== target.teamId || snapshot.runId !== target.runId) {
          return Promise.reject(new Error('Team run snapshot is required'));
        }
        const key = JSON.stringify([target.teamId, target.runId, requestId]);
        const existing = roleSessionCreations.get(key);
        if (existing && existing.roleId !== roleId) return Promise.reject(new Error('Team role session request conflicts with the original role'));
        if (existing?.promise) return existing.promise;
        const actionKey = `design:${designTargetKey(target)}`;
        if (deletionOwnsTarget(useTeamsStore.getState(), target.teamId, target.runId) || actionInFlightByKey.has(actionKey)) return Promise.reject(new Error('Team run mutation is already pending'));
        const creation: RoleSessionCreation = existing ?? { roleId, removed: false };
        const action = { operation: `role-session-create:${requestId}`, removed: false, promise: Promise.resolve() };
        const requireCurrentRun = () => {
          const current = get().designByRunId[target.runId]?.snapshot;
          if (creation.removed || current?.teamId !== target.teamId || current.runId !== target.runId
            || !get().teams.some((team) => team.id === target.teamId)) {
            throw new Error('Team run is no longer available');
          }
        };
        creation.promise = Promise.resolve().then(async () => {
          try {
            await waitForRunLayout(target);
            requireCurrentRun();
            const frozenTarget = { ...target, scope: resolveTeamRuntimeScope(target.teamId, target.runId) };
            if (!creation.sessionRef) {
              creation.receipt ??= await createTeamRoleSession({ ...frozenTarget, roleId, idempotencyKey: requestId });
              requireCurrentRun();
              const call = await waitForCall(creation.receipt, 'organization', { timeoutMs: null });
              requireCurrentRun();
              if (call.command !== 'team.roleSessionCreate'
                || !await matchesOrganizationIdentity(call.detail.teamId, call.detail.teamIdHash, target.teamId)
                || !await matchesOrganizationIdentity(call.detail.runId, call.detail.runIdHash, target.runId)) {
                throw new Error('Team role session result does not match the requested run');
              }
              if (call.status !== 'succeeded') {
                creation.receipt = undefined;
                throw new Error(call.status === 'unknown' ? 'Team role session creation outcome is unknown' : 'Team role session creation was not confirmed');
              }
              if (call.detail.outcome !== 'created' || call.detail.roleSession?.roleId !== roleId) {
                throw new Error('Team role session creation was not confirmed');
              }
              creation.sessionRef = call.detail.roleSession.sessionRef;
            }
            requireCurrentRun();
            await get().refreshDesignSnapshot(target, { invalidate: true });
            requireCurrentRun();
            const binding = get().designByRunId[target.runId]?.snapshot?.roles
              .find((role) => role.roleId === roleId && role.sessionRef === creation.sessionRef);
            if (!binding) throw new Error('Created Team role session is not available in the run snapshot');
            roleSessionCreations.delete(key);
            return binding;
          } finally {
            creation.promise = undefined;
            if (!creation.receipt && !creation.sessionRef) roleSessionCreations.delete(key);
            if (actionInFlightByKey.get(actionKey) === action) {
              actionInFlightByKey.delete(actionKey);
              if (!creation.removed) set((state) => {
                const current = state.designByRunId[target.runId];
                return current?.snapshot?.teamId === target.teamId ? { designByRunId: { ...state.designByRunId, [target.runId]: {
                  ...current, mutationPending: deletionOwnsTarget(state, target.teamId, target.runId),
                } } } : {};
              });
            }
          }
        });
        action.promise = creation.promise.then(() => {}, () => {});
        roleSessionCreations.set(key, creation);
        actionInFlightByKey.set(actionKey, action);
        set((state) => ({ designByRunId: { ...state.designByRunId, [target.runId]: {
          ...state.designByRunId[target.runId]!, mutationPending: true,
        } } }));
        return creation.promise;
      },
      runIdsByTeamId: {},
      runListByTeamId: {},
      loadingByTeamId: {},
      errorByTeamId: {},
      planTeamSkillCreation: (candidate) => planTeamSkillCreation(get(), candidate),
      createTeam: (input) => {
        const plan = planTeamSkillCreation(get(), input);
        if (plan.action === 'open_existing') {
          set({ activeTeamId: plan.teamId });
          return plan.teamId;
        }
        if (plan.action === 'replace_required') {
          throw new Error(`TeamSkill ${input.teamSkillPackage.name} already exists at version ${plan.currentVersion}. Replace it explicitly before using version ${plan.incomingVersion}.`);
        }

        const now = Date.now();
        const id = `team-${now}`;
        const team = toTeamMeta(input, id, now);
        set((state) => ({
          teams: [...state.teams, team],
          activeTeamId: id,
          runIdsByTeamId: { ...state.runIdsByTeamId, [id]: [] },
          runListByTeamId: { ...state.runListByTeamId, [id]: [] },
        }));
        return id;
      },
      createManualTeam: (input) => {
        const now = Date.now();
        const id = createRequestId('team');
        const team = toManualTeamMeta(input, id, now);
        set((state) => ({
          teams: [...state.teams, team],
          activeTeamId: id,
          runIdsByTeamId: { ...state.runIdsByTeamId, [id]: [] },
          runListByTeamId: { ...state.runListByTeamId, [id]: [] },
        }));
        return id;
      },
      createManualTeamWithProgress: async (input) => {
        if (Object.values(get().manualTeamCreationsByTeamId).some((creation) => (creation?.status === 'running' || creation?.status === 'cleaning_up')
          && equalTeamDesignValue(creation.candidate, input))) {
          throw new Error(i18n.t('teams:create.manualProgress.alreadyRunning'));
        }
        const candidate = freezeManualTeamCandidate(input);
        const teamId = get().createManualTeam(candidate);
        const startedAt = Date.now();
        set((state) => ({
          manualTeamCreationId: teamId,
          manualTeamCreationsByTeamId: { ...state.manualTeamCreationsByTeamId, [teamId]: {
            status: 'running', cleanup: 'none', teamId, runId: null, candidate, startedAt, endedAt: null,
            phase: 'submitting', materialized: false, provisionReceipt: null, preparationObserved: false, progress: null, failure: null, loadingFailure: null,
          } },
        }));
        return get().continueManualTeamCreation(teamId);
      },
      continueManualTeamCreation: async (teamId) => {
        await runActionOnce(`${teamId}:manual-create`, async () => {
          const initial = get().manualTeamCreationsByTeamId[teamId];
          if (!initial || initial.runId !== null || initial.status !== 'running'
            && (initial.status !== 'unconfirmed' || !initial.provisionReceipt)) {
            throw new Error(i18n.t('teams:create.manualProgress.unconfirmedDescription'));
          }
          if (initial.status === 'unconfirmed') updateManualTeamCreation(teamId, (current) => ({
            ...current, status: 'running', cleanup: 'none', endedAt: null, failure: null,
          }));
          let callbackFailure: TeamCreationFailure | null = null;
          const onFailure = (failure: TeamCreationFailure) => {
            callbackFailure ??= { ...failure };
            updateManualTeamCreation(teamId, (current) => ({ ...current, failure: { ...failure } }));
          };
          try {
            await get().provisionTeamAgents(teamId, {
              errorFeedback: 'caller', onFailure, receipt: initial.provisionReceipt ?? undefined,
              onAccepted: (provisionReceipt) => updateManualTeamCreation(teamId, (current) => ({ ...current, provisionReceipt })),
              onUpdate: (call) => observeManualTeamProvision(teamId, call),
            });
            updateManualTeamCreation(teamId, (current) => ({ ...current, materialized: true, provisionReceipt: null }));
            const run = await get().createRun(teamId, {
              errorFeedback: 'caller', onFailure,
              onPhase: (phase, runId) => updateManualTeamCreation(teamId, (current) => ({ ...current, phase, runId })),
            });
            updateManualTeamCreation(teamId, (current) => ({
              ...current, status: 'created', cleanup: 'none', runId: run.runId, phase: 'created', endedAt: Date.now(),
            }));
          } catch (error) {
            const observed = get().manualTeamCreationsByTeamId[teamId]!;
            const provisionFailed = error instanceof ConfirmedTeamProvisionFailure;
            const failure = callbackFailure ?? observed.failure
              ?? (provisionFailed ? null : classifyTeamCreationFailure(error, observed.phase === 'initializing_sessions' ? observed.phase : 'submitting'));
            const current = { ...observed, failure, provisionReceipt: provisionFailed ? null : observed.provisionReceipt };
            if (provisionFailed && !observed.materialized) {
              updateManualTeamCreation(teamId, () => ({ ...current, status: 'cleaning_up', cleanup: 'none', endedAt: null }));
              try {
                await get().deleteTeam(teamId, { errorFeedback: 'caller' });
                updateManualTeamCreation(teamId, () => ({ ...current, status: 'failed', cleanup: 'confirmed', endedAt: Date.now() }));
              } catch {
                updateManualTeamCreation(teamId, () => ({ ...current, status: 'unconfirmed', cleanup: 'unknown', endedAt: Date.now() }));
              }
            } else {
              updateManualTeamCreation(teamId, () => ({ ...current, status: 'unconfirmed', cleanup: 'none', endedAt: Date.now() }));
            }
            throw error;
          }
        });
        const creation = get().manualTeamCreationsByTeamId[teamId];
        if (creation?.status !== 'created') throw new Error(i18n.t('teams:create.manualProgress.unconfirmedDescription'));
        return { teamId, runId: creation.runId };
      },
      retryManualTeamIntroductions: async (teamId) => {
        const creation = get().manualTeamCreationsByTeamId[teamId];
        if (creation?.status !== 'created' || !creation.provisionReceipt && !creation.progress?.members.some((status) => status !== 'completed')) return;
        if (!creation.provisionReceipt && (creation.failure?.reason === 'observation_interrupted' || creation.failure?.reason === 'outcome_unknown')) return;
        updateManualTeamCreation(teamId, (current) => ({
          ...current, status: 'retrying_introductions', runId: creation.runId, cleanup: 'none', endedAt: null, failure: null,
        }));
        let failure: TeamCreationFailure | null = null;
        try {
          await get().provisionTeamAgents(teamId, {
            errorFeedback: 'caller', receipt: creation.provisionReceipt ?? undefined,
            onFailure: (observed) => { failure = { ...observed }; },
            onAccepted: (provisionReceipt) => updateManualTeamCreation(teamId, (current) => ({ ...current, provisionReceipt })),
            onUpdate: (call) => observeManualTeamProvision(teamId, call),
          });
          updateManualTeamCreation(teamId, (current) => ({ ...current, provisionReceipt: null }));
        } catch (error) {
          if (error instanceof ConfirmedTeamProvisionFailure) {
            updateManualTeamCreation(teamId, (current) => ({ ...current, provisionReceipt: null }));
          }
          failure ??= classifyTeamCreationFailure(error, 'generating_introductions');
          updateManualTeamCreation(teamId, (current) => ({ ...current, failure }));
        } finally {
          updateManualTeamCreation(teamId, (current) => ({
            ...current, status: 'created', runId: creation.runId, phase: 'created', cleanup: 'none', endedAt: Date.now(),
          }));
        }
      },
      resetManualTeamCreation: () => {
        const state = get();
        const current = state.manualTeamCreationId ? state.manualTeamCreationsByTeamId[state.manualTeamCreationId] : null;
        if (current?.status !== 'running' && current?.status !== 'cleaning_up' && current?.status !== 'retrying_introductions') {
          set({ manualTeamCreationId: null });
        }
      },
      replaceTeamSkillVersion: (input) => {
        requireDeletionIdle(input.teamId);
        const current = resolveTeamMeta(get().teams, input.teamId);
        const candidateScope = runtimeInstanceScope(input.candidate.runtimeScope.endpoint);
        if (!runtimeEndpointsEqual(resolveTeamRuntimeScope(current.id).endpoint, candidateScope.endpoint)) {
          throw new Error('TeamSkill replacement must keep the same runtime endpoint');
        }
        if (current.teamSkillVersion !== input.expectedCurrentVersion) {
          throw new Error(`TeamSkill version changed from ${input.expectedCurrentVersion} to ${current.teamSkillVersion}.`);
        }
        if (current.teamSkillName !== input.candidate.teamSkillPackage.name) {
          throw new Error(`TeamSkill replacement must keep the same name: ${current.teamSkillName}`);
        }
        const duplicate = get().teams.find((team) => (
          team.id !== input.teamId
          && runtimeEndpointsEqual(resolveTeamRuntimeScope(team.id).endpoint, candidateScope.endpoint)
          && team.teamSkillName === input.candidate.teamSkillPackage.name
          && team.teamSkillVersion === input.candidate.teamSkillPackage.version
        ));
        if (duplicate) {
          set({ activeTeamId: duplicate.id });
          return duplicate.id;
        }
        const now = Date.now();
        set((state) => ({
          teams: state.teams.map((team) => {
            const packagePath = input.candidate.packagePath.trim();
            return team.id === input.teamId
              ? {
                ...team,
                name: input.candidate.displayName.trim() || team.name,
                teamSkillVersion: input.candidate.teamSkillPackage.version,
                runtimeScope: candidateScope,
                teamSkillDescription: input.candidate.teamSkillPackage.description,
                packagePath,
                sourcePath: packagePath,
                activeRunId: undefined,
                updatedAt: now,
              }
              : team;
          }),
          activeTeamId: input.teamId,
          errorByTeamId: { ...state.errorByTeamId, [input.teamId]: undefined },
        }));
        return input.teamId;
      },
      setActiveTeam: (teamId) => set({ activeTeamId: teamId }),
      setActiveRun: (teamId, runId) => {
        const state = get();
        resolveTeamMeta(state.teams, teamId);
        if (runId && !(state.runIdsByTeamId[teamId] ?? []).includes(runId)) {
          throw new Error(`Team run does not belong to team: ${teamId}`);
        }
        set((state) => ({
          teams: state.teams.map((team) => team.id === teamId ? { ...team, activeRunId: runId ?? undefined, updatedAt: Date.now() } : team),
        }));
      },
      deleteTeam: async (teamId, options) => deleteTarget({ teamId }, options),
      provisionTeamAgents: async (teamId, options) => {
        if (!options?.receipt) requireDeletionIdle(teamId);
        const team = resolveTeamMeta(get().teams, teamId);
        let traceId = createSessionTraceId('team-provision');
        const started = traceId ? performance.now() : 0;
        let admitted = false;
        let failure: TeamCreationFailure | null = null;
        logSessionTrace('renderer.team.provision.start', traceId, () => ({
          teamHash: summarizeIdentifier(team.id).hash,
          sourceType: team.sourceType,
          memberCount: team.manualTeam?.members.length ?? null,
        }));
        set((state) => ({
          loadingByTeamId: { ...state.loadingByTeamId, [teamId]: true },
          ...(options?.errorFeedback === 'caller' ? {} : { errorByTeamId: { ...state.errorByTeamId, [teamId]: undefined } }),
        }));
        try {
          const receipt = options?.receipt ?? await provisionTeamAgents({
            scope: resolveTeamRuntimeScope(teamId),
            teamId: team.id,
            packagePath: team.packagePath,
            idempotencyKey: idempotencyKey(team.id, provisionActionKey(team)),
            ...(team.sourceType ? { sourceType: team.sourceType } : {}),
            ...(team.manualTeam ? { manualTeam: team.manualTeam } : {}),
          });
          admitted = true;
          options?.onAccepted?.(receipt);
          const callTraceId = traceId ? `session-trace:team-call:${receipt.callId.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')}` : null;
          logSessionTrace('renderer.team.provision.admitted', traceId, () => ({
            callId: receipt.callId,
            callTraceId,
            elapsedMs: performance.now() - started,
          }));
          traceId = callTraceId;
          const call = await waitForCall(receipt, 'organization', options?.onUpdate ? { timeoutMs: null, onUpdate: async (call) => {
            if (call.command !== 'team.provisionAgents'
              || !await matchesOrganizationIdentity(call.detail.teamId, call.detail.teamIdHash, team.id)) {
              throw new Error('Team provision progress does not match the requested team');
            }
            await options.onUpdate!(call);
          } } : { timeoutMs: null });
          const identityMatches = call.command === 'team.provisionAgents'
            && await matchesOrganizationIdentity(call.detail.teamId, call.detail.teamIdHash, team.id);
          logSessionTrace('renderer.team.provision.terminal', traceId, () => ({
            callId: receipt.callId,
            commandMatches: call.command === 'team.provisionAgents',
            identityMatches,
            status: call.status,
            outcome: call.detail.outcome,
            nativeInstalled: call.detail.provision?.nativeInstalled ?? null,
            commit: call.detail.provision?.commit ?? null,
            elapsedMs: performance.now() - started,
          }));
          if (identityMatches && call.detail.creationFailure) failure = { ...call.detail.creationFailure };
          if (call.command !== 'team.provisionAgents'
            || !identityMatches
            || call.status !== 'succeeded' || call.detail.outcome !== 'materialized'
            || call.detail.provision?.nativeInstalled !== true || call.detail.provision.commit !== 'committed') {
            const message = call.status === 'unknown'
              ? 'Team provision outcome is unknown'
              : 'Team provision was not confirmed';
            if (identityMatches && isConfirmedProvisionFailure(call)) throw new ConfirmedTeamProvisionFailure(message);
            if (identityMatches && (call.status === 'unknown' || call.detail.outcome === 'outcome_unknown' || call.detail.provision?.commit === 'outcome_unknown')) {
              failure ??= { stage: 'submitting', reason: 'outcome_unknown' };
            }
            throw new Error(message);
          }
        } catch (error) {
          logSessionTrace('renderer.team.provision.error', traceId, () => ({
            error: summarizeError(error),
            elapsedMs: performance.now() - started,
          }));
          if (!(error instanceof ConfirmedTeamProvisionFailure)) {
            failure ??= classifyTeamCreationFailure(error, 'submitting', admitted ? 'observation_interrupted' : 'unavailable');
          }
          reportTeamError(teamId, error, options);
          if (failure) options?.onFailure?.(failure);
          throw error;
        } finally {
          set((state) => state.teams.some((team) => team.id === teamId) ? {
            loadingByTeamId: { ...state.loadingByTeamId, [teamId]: deletionOwnsTarget(state, teamId) },
          } : state);
        }
      },
      createRun: async (teamId, options) => {
        requireDeletionIdle(teamId);
        const state = get();
        const team = resolveTeamMeta(state.teams, teamId);
        const runId = createGeneratedTeamRunId();
        let phase: 'initializing_sessions' | 'loading_team' = 'initializing_sessions';
        let failure: TeamCreationFailure | null = null;
        let created: TeamRunSummary | undefined;
        set((state) => ({
          loadingByTeamId: { ...state.loadingByTeamId, [teamId]: true },
          ...(options?.errorFeedback === 'caller' ? {} : { errorByTeamId: { ...state.errorByTeamId, [teamId]: undefined } }),
        }));
        try {
          options?.onPhase?.(phase, runId);
          const payload = {
            scope: resolveTeamRuntimeScope(teamId),
            teamId: team.id,
            packagePath: team.packagePath,
            runId,
            idempotencyKey: idempotencyKey(team.id, `create:${runId}`),
            ...(team.sourceType ? { sourceType: team.sourceType } : {}),
          };
          created = options?.onFailure
            ? await createTeamRun(payload, { onFailure: (observed) => { failure ??= { ...observed }; } })
            : await createTeamRun(payload);
          const createdRunId = created.runId;
          if (!get().teams.some((team) => team.id === teamId)) return created;
          set((state) => ({
            teams: state.teams.map((team) => team.id === teamId ? { ...team, activeRunId: createdRunId, updatedAt: Date.now() } : team),
            runIdsByTeamId: { ...state.runIdsByTeamId, [teamId]: appendRunId(state.runIdsByTeamId[teamId], createdRunId) },
          }));
          phase = 'loading_team';
          options?.onPhase?.(phase, createdRunId);
          await get().loadRun(teamId, createdRunId);
          return created;
        } catch (error) {
          reportTeamError(teamId, error, created ? undefined : options);
          if (created) return created;
          failure ??= classifyTeamCreationFailure(error, phase);
          options?.onFailure?.(failure);
          throw error;
        } finally {
          set((state) => state.teams.some((team) => team.id === teamId) ? {
            loadingByTeamId: { ...state.loadingByTeamId, [teamId]: deletionOwnsTarget(state, teamId) },
          } : state);
        }
      },
      loadRun: async (teamId, runId) => {
        try {
          const reads = await Promise.allSettled([
            get().syncRunList(teamId, runId),
            get().refreshSnapshot(teamId, { force: true, runId, errorFeedback: 'caller' }),
          ]);
          const failedRead = reads.find((result) => result.status === 'rejected');
          if (failedRead?.status === 'rejected') throw failedRead.reason;
          updateManualTeamCreation(teamId, (current) => current.runId === runId ? { ...current, loadingFailure: null } : current);
        } catch (error) {
          const loadingFailure = { ...classifyTeamCreationFailure(error, 'loading_team'), stage: 'loading_team' as const };
          updateManualTeamCreation(teamId, (current) => current.runId === runId ? { ...current, loadingFailure } : current);
          throw error;
        }
      },
      syncRunList: async (teamId, runId) => enqueueRunList(teamId, { kind: 'read', runId }),
      deleteRun: async (teamId, runId = resolveActiveRunId(get(), teamId), options) => deleteTarget({ teamId, runId }, options),
      refreshSnapshot: async (teamId, options) => {
        const team = get().teams.find((team) => team.id === teamId);
        if (!team) return;
        const runId = options?.runId ?? team.activeRunId;
        if (!runId) return;
        const key = designTargetKey({ teamId, runId });
        const inFlight = snapshotReads.get(key);
        const entry = inFlight ?? { dirty: false, removed: false, promise: Promise.resolve() };
        if (inFlight) {
          if (options?.force) entry.dirty = true;
        } else {
          snapshotReads.set(key, entry);
          entry.promise = Promise.resolve().then(async () => {
            if (entry.removed) return;
            const accepted = get().runSnapshotsByRunId[runId];
            if (accepted?.snapshot?.run && accepted.teamId !== teamId) throw new Error('Team run does not belong to team');
            const previous = accepted?.teamId === teamId ? accepted : undefined;
            set((state) => ({ runSnapshotsByRunId: { ...state.runSnapshotsByRunId, [runId]: {
              teamId, snapshot: previous?.snapshot ?? null, loading: true, error: previous?.error ?? null,
            } } }));
            try {
              const scope = resolveTeamRuntimeScope(teamId, runId);
              do {
                if (entry.removed || !get().teams.some((team) => team.id === teamId)) return;
                entry.dirty = false;
                let snapshot: TeamRunSnapshotRecord;
                try {
                  const eventCursor = acceptedRunSnapshot(get(), teamId, runId)?.nextEventCursor;
                  snapshot = await readTeamRunSnapshot({ scope, teamId, runId, eventCursor, eventLimit: 200, includeMessages: false });
                } catch (error) {
                  if (entry.removed) return;
                  if (entry.dirty) continue;
                  throw error;
                }
                if (entry.removed) return;
                if (entry.dirty) continue;
                set((state) => state.teams.some((team) => team.id === teamId)
                  ? teamRunSnapshotPatch(teamId, runId, snapshot, state) : state);
              } while (entry.dirty);
            } catch (error) {
              if (!entry.removed) set((state) => {
                const current = state.runSnapshotsByRunId[runId];
                return current?.teamId === teamId ? { runSnapshotsByRunId: { ...state.runSnapshotsByRunId, [runId]: {
                  ...current, loading: false, error: error instanceof Error ? error.message : String(error),
                } } } : {};
              });
              throw error;
            }
          }).finally(() => {
            if (snapshotReads.get(key) === entry) snapshotReads.delete(key);
          });
        }
        try {
          await entry.promise;
        } catch (error) {
          if (!entry.removed && get().teams.find((team) => team.id === teamId)?.activeRunId === runId) {
            reportTeamError(teamId, error, options);
          }
          throw error;
        }
      },
      exportGraphYaml: async (teamId, requestedRunId) => {
        const state = get();
        const runId = requestedRunId ?? resolveActiveRunId(state, teamId);
        set((state) => ({
          errorByTeamId: { ...state.errorByTeamId, [teamId]: undefined },
        }));
        try {
          await waitForRunLayout({ teamId, runId });
          return await exportTeamRunGraphYaml({ runId, scope: resolveTeamRuntimeScope(teamId, runId) });
        } catch (error) {
          set((state) => ({
            errorByTeamId: {
              ...state.errorByTeamId,
              [teamId]: error instanceof Error ? error.message : String(error),
            },
          }));
          throw error;
        }
      },
      importGraphYaml: async (teamId, yaml, requestedRunId) => {
        const runId = requestedRunId ?? resolveActiveRunId(get(), teamId);
        let result: TeamGraphYamlImportResult | undefined;
        set((state) => ({ errorByTeamId: { ...state.errorByTeamId, [teamId]: undefined } }));
        try {
          await mutateTeamDesign({ teamId, runId }, 'run-graph-import', 'reconciled', async (requestId) => {
            result = await importTeamRunGraphYaml({ runId, scope: resolveTeamRuntimeScope(teamId, runId), yaml, idempotencyKey: requestId });
          });
          if (!result) throw new Error('Team graph import was not confirmed');
          return result;
        } catch (error) {
          reportTeamError(teamId, error);
          throw error;
        }
      },
      resumeRun: async (teamId) => {
        if (hasTeamDeletion(get(), teamId)) throw new Error('Team deletion is already pending');
        await runActionOnce(idempotencyKey(teamId, 'resume'), async (requestId) => {
          await enqueueRunList(teamId, { kind: 'resume', requestId });
          await get().refreshSnapshot(teamId, { force: true });
        });
      },
      cancelRun: async (teamId, reason, requestedRunId) => {
        const state = get();
        const runId = requestedRunId ?? resolveActiveRunId(state, teamId);
        await mutateTeamDesign({ teamId, runId }, 'run-cancel', 'acknowledged', (requestId) => cancelTeamRun({
          scope: resolveTeamRuntimeScope(teamId, runId), runId, reason, idempotencyKey: requestId,
        }), {
          requestId: idempotencyKey(teamId, `cancel:${runId}`),
          key: (requestId) => teamWriteKey('cancelled', requestId),
          committed: (result) => result.state === 'cancelled',
        });
      },
      resolveApproval: async ({ teamId, runId }, approvalId, decision, note) => {
        await mutateTeamDesign({ teamId, runId }, `approval:${approvalId}:${decision}`, 'reconciled', async (requestId) => {
          const current = get();
          const latest = selectTeamRunApprovals(current, teamId, runId).find((row) => row.approvalId === approvalId);
          if (!latest || !isTeamApprovalActionable(latest, selectTeamApprovalRunEligibility(current, teamId, runId))) {
            throw new Error('A pending node approval is required');
          }
          await resolveTeamApproval({
            scope: resolveTeamRuntimeScope(teamId, runId),
            runId,
            approvalId,
            decision,
            note,
            idempotencyKey: requestId,
          });
        }, { errorFeedback: 'caller', key: (requestId) => teamWriteKey('approval', `${approvalId}\0${requestId}`) });
      },
      submitDecision: async (teamId, decision, note) => {
        const state = get();
        const runId = resolveActiveRunId(state, teamId);
        requireDeletionIdle(teamId, runId);
        const run = acceptedRunSnapshot(state, teamId, runId)?.run
          ?? state.runListByTeamId[teamId]?.find((run) => run.runId === runId);
        if (!run) {
          throw new Error(`Team run is required: ${teamId}`);
        }
        if (run.status !== 'waiting_for_user') {
          return;
        }
        const actionKey = idempotencyKey(
          teamId,
          `decision:${run.runId}:${run.currentStageId ?? 'no-stage'}:${run.revision}:${decision}`,
        );
        await runActionOnce(actionKey, async () => {
          await submitTeamRunDecision({
            scope: resolveTeamRuntimeScope(teamId, runId),
            runId: run.runId,
            decision,
            note,
            idempotencyKey: actionKey,
          });
          await get().refreshSnapshot(teamId, { force: true });
        });
      },
    }),
    {
      name: 'teams-runtime-store',
      version: 7,
      migrate: (persisted) => {
        if (!persisted || typeof persisted !== 'object' || Array.isArray(persisted)) {
          return { teams: [], activeTeamId: null, runIdsByTeamId: {}, runListByTeamId: {}, pendingDeletions: [] };
        }
        const state = persisted as { teams?: unknown; activeTeamId?: unknown };
        const teams = Array.isArray(state.teams) ? state.teams.filter(isTeamMeta) : [];
        const activeTeamId = typeof state.activeTeamId === 'string' && teams.some((team) => team.id === state.activeTeamId)
          ? state.activeTeamId
          : null;
        return { teams, activeTeamId, runIdsByTeamId: {}, runListByTeamId: {}, pendingDeletions: [] };
      },
      merge: (persisted, current) => {
        const saved = persisted as Partial<ReturnType<typeof persistedTeams>> | undefined;
        const pendingDeletions = Array.isArray(saved?.pendingDeletions) ? saved.pendingDeletions.filter((item) =>
          isRecord(item) && typeof item.teamId === 'string' && item.teamId.length > 0
          && (item.runId === undefined || typeof item.runId === 'string' && item.runId.length > 0)
          && isRecord(item.receipt) && item.receipt.accepted === true && isCallId(item.receipt.callId)) : [];
        return { ...current, ...saved, pendingDeletions };
      },
      onRehydrateStorage: () => (state) => {
        if (state?.pendingDeletions.length) queueMicrotask(() => {
          for (const item of useTeamsStore.getState().pendingDeletions) {
            if (![...deletionFlights].some((flight) => flight.receipt?.callId === item.receipt.callId)) {
              void runDeletion({ teamId: item.teamId, runId: item.runId }, item.receipt).catch(() => {});
            }
          }
        });
      },
      storage: teamStorage && {
        getItem(name) {
          persistedTeamState = undefined;
          return teamStorage.getItem(name);
        },
        setItem(name, value) {
          if (shallow(value.state, persistedTeamState)) return;
          teamStorage.setItem(name, value);
          persistedTeamState = value.state;
        },
        removeItem(name) {
          teamStorage.removeItem(name);
          persistedTeamState = undefined;
        },
      },
      partialize: persistedTeams,
    },
  ),
);
