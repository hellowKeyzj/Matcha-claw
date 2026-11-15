import i18n from '@/i18n';
import { hostApiFetch, resolveSingleCapabilityScope } from '@/lib/host-api';
import { AppError } from '@/lib/error-model';
import { decodeTeamCreationFailure, type TeamCreationFailure, type TeamCreationStage } from '@/types/call-log/organization';
import { runtimeEndpointsEqual, runtimeInstanceScope, validateRuntimeEndpointRef, validateSessionIdentity, type RuntimeScope } from '@/types/desktop/runtime-address';
import type { ManualTeamProvisionRecord, TeamCreationObserver } from '@/plugins/teams/types/team-creation';
export type { ManualTeamMemberProvisionRecord, ManualTeamProvisionRecord } from '@/plugins/teams/types/team-creation';
import {
  createSessionTraceId,
  logSessionTrace,
  summarizeError,
  summarizeIdentifier,
  summarizeTeamGraphPort,
} from '@/lib/session-trace';
import type { CapabilityTarget } from '@/types/desktop/capability-target';
import type { CallReceipt } from '@/types/call-log';
import { decodeCallReceipt } from '@/types/call-log/receipt';
import type { TeamSkillDependencyEntry } from '@/types/team-workspace';
import { isTeamApprovalProjection, isTeamArtifactProjection, isTeamNodeContinuations, isTeamNodeOutput, isTeamNodeReviewHistory, isTeamNodeReviewMessages, isTeamRunLifecycle, isTeamRunMessage, isTeamRunMessagePage, isTeamRunRecordProjection, isTeamRunSummaryProjection, isTeamSkillDependencyPlan, isTeamSkillPackage, isTeamSkillPackageInspection, type TeamSkillPackage, type TeamSkillPackageInspection, type TeamDependencyPreparationPlan, type TeamApprovalRecord, type TeamApprovalResolutionDecision, type TeamApprovalStatus, type TeamArtifactRecord, type TeamEvidenceRefRecord, type TeamFailureItemRecord, type TeamMessageRecord, type TeamNodeContinuationRecord, type TeamNodeOutput, type TeamNodeReviewHistory, type TeamNodeReviewListQuery, type TeamNodeReviewMessages, type TeamNodeReviewMessagesQuery, type TeamRunMessagePage, type TeamRunRecord, type TeamRunLifecycle, type TeamRunSummary } from '@/types/team-workspace';
export type { RunWorkspaceProjection, TeamApprovalRecord, TeamApprovalResolutionDecision, TeamApprovalStatus, TeamArtifactRecord, TeamEvidenceRefRecord, TeamFailureItemRecord, TeamMessageKind, TeamMessageRecord, TeamNodeContinuationRecord, TeamRunMessagePage, TeamRunRecord, TeamRunStatus, TeamRunSummary } from '@/types/team-workspace';
import {
  decodeTeamDesignMutation,
  decodeTeamDesignSnapshot,
  isTeamDesignFailure,
  isTeamDesignPatchOperation,
  isTeamGraphReworkProjection,
  type TeamRunReworkContinueInput,
  type TeamDesignSnapshot,
  type TeamDesignTarget,
  type TeamGraphEdgeAction,
  type TeamGraphEdgePayloadPolicyRecord,
  type TeamGraphPatchOperation,
  type TeamGraphSnapshotRecord,
  type TeamRoleBindingRecord,
  type TeamRunStartGateProjection,
} from '@/types/team-design';
export type {
  TeamGraphEdgeAction,
  TeamGraphEdgePayloadPolicyRecord,
  TeamGraphEdgeRecord,
  TeamGraphLayoutRecord,
  TeamGraphNodePositionRecord,
  TeamGraphNodeRecord,
  TeamGraphPatchOperation,
  TeamGraphSnapshotRecord,
  TeamRoleBindingRecord,
  TeamRunStartGateProjection,
  TeamStartGateStatus,
} from '@/types/team-design';

export type TeamRuntimeOperationId =
  | 'team.packageValidate'
  | 'team.packageInspect'
  | 'team.dependencyPlan'
  | 'team.provisionAgents'
  | 'team.delete'
  | 'team.runCreate'
  | 'team.runList'
  | 'team.triggerList'
  | 'team.webhookTriggerFire'
  | 'team.runSnapshot'
  | 'team.nodeOutput'
  | 'team.nodeReviewHistory'
  | 'team.roleSessionCreate'
  | 'team.designStart'
  | 'team.runStart'
  | 'team.runReworkContinue'
  | 'team.designExit'
  | 'team.designSnapshot'
  | 'team.designGraphPatch'
  | 'team.runDiagnostics'
  | 'team.runDecisionSubmit'
  | 'team.resume'
  | 'team.approvalResolve'
  | 'team.graphSave'
  | 'team.graphPatch'
  | 'team.graphContext'
  | 'team.graphExportYaml'
  | 'team.graphImportYaml'
  | 'team.triggerFire'
  | 'team.nodePromptRetryDue'
  | 'team.nodeEvent'
  | 'team.runCancel'
  | 'team.runDelete';

export type {
  TeamSkillDependencyEntry,
  TeamDependencyPlanItemKind,
  TeamDependencyPlanItemStatus,
  TeamDependencyPlanItemSeverity,
  TeamDependencyPlanItem,
  TeamDependencyPreparationPlan,
} from '@/types/team-workspace';

export interface TeamSkillDependencies {
  skills: TeamSkillDependencyEntry[];
  tools: TeamSkillDependencyEntry[];
}

export interface TeamSkillValidationIssue {
  code: string;
  message: string;
  path?: string;
}

export type { TeamSkillSelectionId, TeamSkillPackage } from '@/types/team-workspace';

export type TeamSkillPackageValidationResult =
  | { status: 'valid'; package: TeamSkillPackage }
  | { status: 'invalid' | 'unavailable' };

export type TeamSourceType = 'teamskill' | 'manual';

export type TeamDependencyPreparationPlanResult =
  | { status: 'available'; plan: TeamDependencyPreparationPlan }
  | { status: 'invalid' | 'unavailable' };

export type TeamStageStatus = 'pending' | 'running' | 'waiting_for_user' | 'passed' | 'failed' | 'skipped' | 'cancelled';
export type TeamDecisionType = 'retry' | 'proceed_degraded' | 'abort';
export type TeamWorkflowPlanStatus = 'planned';
export type TeamDispatchGroupStatus = 'queued' | 'completed' | 'failed';
export type TeamDispatchTaskStatus = 'queued' | 'completed' | 'failed' | 'cancelled' | 'stale';
export type TeamNodePromptDeliveryAttemptStatus = 'pending' | 'delivering' | 'delivered' | 'retry_scheduled' | 'failed' | 'cancelled';
export type TeamGateStatus = 'open' | 'passed' | 'failed';

export interface TeamWorkflowTaskPlan {
  taskId: string;
  roleId: string;
  title: string;
  prompt: string;
  dependsOnTaskIds: string[];
  outputArtifactKind?: string;
}

export interface TeamRunWorkflowPlan {
  workflowPlanId: string;
  runId: string;
  title: string;
  summary?: string;
  status: TeamWorkflowPlanStatus;
  tasks: TeamWorkflowTaskPlan[];
  idempotencyKey: string;
  createdAt: number;
}

export interface TeamDispatchGroupRecord {
  dispatchGroupId: string;
  runId: string;
  workflowPlanId: string;
  groupId: string;
  taskIds: string[];
  status: TeamDispatchGroupStatus;
  idempotencyKey: string;
  createdAt: number;
  completedAt?: number;
}

export interface TeamDispatchTaskRecord {
  dispatchTaskId: string;
  runId: string;
  workflowPlanId: string;
  dispatchGroupId: string;
  groupId: string;
  taskId: string;
  roleId: string;
  dispatchId: string;
  status: TeamDispatchTaskStatus;
  idempotencyKey: string;
  createdAt: number;
  completedAt?: number;
  artifactId?: string;
  statusReason?: string;
}

export interface TeamStageRecord {
  runId: string;
  stageId: string;
  title: string;
  executor: string;
  roleId?: string;
  gateType?: string;
  status: TeamStageStatus;
  attempt: number;
  maxAttempts: number;
  outputArtifactIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface TeamNodePromptDeliveryAttemptRecord {
  deliveryRecordId: string;
  runId: string;
  nodeId: string;
  nodeExecutionId: string;
  taskId: string;
  roleId: string;
  toAgentId: string;
  localSessionId: string;
  kind: 'node.prompt';
  title: string;
  prompt: string;
  status: TeamNodePromptDeliveryAttemptStatus;
  idempotencyKey: string;
  causationId: string;
  createdAt: number;
  updatedAt?: number;
  attempt?: number;
  maxAttempts?: number;
  nextRetryAt?: number;
  lastError?: string;
  deliveringAt?: number;
  deliveredAt?: number;
}

export interface TeamDispatchRecord {
  dispatchId: string;
  runId: string;
  stageId: string;
  roleId: string;
  promptRef: string;
  kickbackIds: string[];
  idempotencyKey: string;
  createdAt: number;
  workflowPlanId?: string;
  dispatchGroupId?: string;
  groupId?: string;
  taskId?: string;
}

export interface TeamDispatchExecutionRecord {
  executionRecordId: string;
  runId: string;
  dispatchId: string;
  stageId: string;
  roleId: string;
  executionId?: string;
  childLocalSessionId?: string;
  spawnMode?: 'run' | 'session';
  status: 'claimed' | 'queued' | 'completed' | 'failed' | 'stale' | 'cancelled';
  statusReason?: string;
  staleAt?: number;
  idempotencyKey: string;
  createdAt: number;
}

export interface TeamGateRecord {
  gateId: string;
  runId: string;
  stageId: string;
  gateType: string;
  subjectArtifactId?: string;
  relatedTaskId?: string;
  blocking: boolean;
  summary: string;
  verdict?: string;
  passed?: boolean;
  status: TeamGateStatus;
  failureItems: TeamFailureItemRecord[];
  idempotencyKey: string;
  createdAt: number;
  resolvedAt?: number;
  resolutionSummary?: string;
}

export interface TeamKickbackRecord {
  kickbackId: string;
  runId: string;
  stageId: string;
  fromRoleId: string;
  toRoleId: string;
  gateId?: string;
  artifactId?: string;
  taskId?: string;
  failureItems: TeamFailureItemRecord[];
  messageId: string;
  idempotencyKey: string;
  createdAt: number;
  resolvedAt?: number;
}

export interface TeamDecisionRecord {
  decisionId: string;
  runId: string;
  stageId: string;
  decision: TeamDecisionType;
  note?: string;
  idempotencyKey: string;
  createdAt: number;
}

export interface TeamEventRecord {
  eventId: string;
  runId: string;
  revision: number;
  type: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

export interface TeamRunDiagnostics {
  runId: string;
  recoveredFromStorage: boolean;
  storageRoot: string;
  budgets: {
    totalWallClockBudgetMs?: number;
    totalTokenBudget?: number;
    roleWallClockBudgetMs: Record<string, number>;
    roleTokenBudget: Record<string, number>;
    elapsedMs?: number;
    wallClockExceeded: boolean;
  };
  limits: {
    maxArtifactContentBytes: number;
    maxMessageBodyBytes: number;
    staleDispatchExecutionMs: number;
  };
  staleDispatchExecutions: TeamDispatchExecutionRecord[];
  counts: Record<string, number>;
}

export interface TeamGraphInboundEdgeStateRecord {
  edgeId: string;
  sourceNodeId: string;
  sourcePort: string;
  targetPort: string;
  action: TeamGraphEdgeAction;
  payload: TeamGraphEdgePayloadPolicyRecord;
  status: 'available' | 'waiting';
  sourceNodeExecutionId?: string;
  artifactIds: string[];
  updatedAt?: number;
}

export interface TeamGraphNodeInputStateRecord {
  nodeId: string;
  status: 'waiting' | 'ready';
  inboundEdges: TeamGraphInboundEdgeStateRecord[];
  activationEdges: TeamGraphInboundEdgeStateRecord[];
  arrivedActivationEdges: TeamGraphInboundEdgeStateRecord[];
  waitingActivationEdges: TeamGraphInboundEdgeStateRecord[];
  updatedAt?: number;
}

export interface TeamNodeExecutionRecord {
  runId: string;
  nodeId: string;
  nodeExecutionId?: string;
  attemptId?: string;
  attemptNumber?: number;
  currentAttempt?: boolean;
  reason?: string;
  executionRecordId?: string;
  executionId?: string;
  stageId?: string;
  roleId?: string;
  status: string;
  statusReason?: string;
  summary?: string;
  startedAt?: number;
  completedAt?: number;
  createdAt?: number;
  updatedAt?: number;
  inputSummary?: Record<string, unknown>;
  outputSummary?: Record<string, unknown>;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  result?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface TeamGraphAttemptInputContextRecord {
  edgeId: string;
  action: TeamGraphEdgeAction;
  sourceNodeId: string;
  sourcePort: string;
  targetPort: string;
  sourceNodeExecutionId: string;
  sourceAttemptId: string;
  sourceResult?: Record<string, unknown>;
  artifactIds: string[];
  arrivedAt: number;
}

export interface TeamNodeDeliveryRecord {
  runId?: string;
  nodeId: string;
  deliveryId: string;
  taskId: string;
  roleId: string;
  attemptId: string;
  attemptNumber: number;
  inputContexts: TeamGraphAttemptInputContextRecord[];
  status: 'queued';
  createdAt: number;
}

export interface TeamRunSnapshot {
  run: TeamRunRecord | null;
  lifecycle: TeamRunLifecycle;
  graph: TeamGraphSnapshotRecord | null;
  nodeInputStates: TeamGraphNodeInputStateRecord[];
  nodeExecutions: TeamNodeExecutionRecord[];
  nodeDeliveries: TeamNodeDeliveryRecord[];
  nodeContinuations: TeamNodeContinuationRecord[];
  roles: TeamRoleBindingRecord[];
  stages: TeamStageRecord[];
  workflowPlan: TeamRunWorkflowPlan | null;
  dispatchGroups: TeamDispatchGroupRecord[];
  dispatchTasks: TeamDispatchTaskRecord[];
  approvals: TeamApprovalRecord[];
  artifacts: TeamArtifactRecord[];
  dispatches: TeamDispatchRecord[];
  dispatchExecutions: TeamDispatchExecutionRecord[];
  messages: TeamMessageRecord[];
  messagePage: TeamRunMessagePage | null;
  nodePromptDeliveries: TeamNodePromptDeliveryAttemptRecord[];
  gates: TeamGateRecord[];
  kickbacks: TeamKickbackRecord[];
  decisions: TeamDecisionRecord[];
  diagnostics: TeamRunDiagnostics;
  events: TeamEventRecord[];
  startGate?: TeamRunStartGateProjection | null;
  nextEventCursor: number;
}

export interface TeamRuntimeOperationReceipt {
  success?: boolean;
  code?: string;
  operationId?: TeamRuntimeOperationId;
  message?: string;
  outcome?: string;
}

export interface TeamRunDecisionSubmitResult extends TeamRuntimeOperationReceipt {
  runId?: string;
  stageId?: string;
  decisionId?: string;
  decision?: TeamDecisionType;
  sequence?: number;
  replayed?: boolean;
  run?: TeamRunSummary;
  snapshot?: TeamRunSnapshot;
}

export interface TeamApprovalResolveResult extends TeamRuntimeOperationReceipt {
  success?: true;
  outcome?: 'recorded' | 'replayed';
  runId?: string;
  approvalId?: string;
  decision?: TeamApprovalResolutionDecision;
  status?: TeamApprovalStatus;
  approval?: TeamApprovalRecord;
  run?: TeamRunSummary;
  snapshot?: TeamRunSnapshot;
}

export type TeamTriggerSourceKind = 'cron' | 'webhook';

export interface TeamTriggerRecord {
  teamId: string;
  runId: string;
  startNodeId: string;
  trigger: { kind: 'webhook' } | { kind: 'cron'; expression: string };
}

export interface TeamTriggerListResult {
  triggers: TeamTriggerRecord[];
}

export interface TeamWebhookTriggerFireResult extends TeamRuntimeOperationReceipt {
  success: true;
  fired: boolean;
  runId: string;
  outcome: 'recorded' | 'replayed';
}

export interface TeamTriggerFireResult extends TeamRuntimeOperationReceipt {
  success?: true;
  fired?: boolean;
  runId?: string;
  outcome?: 'recorded' | 'replayed';
  snapshot?: TeamRunSnapshot;
}

export interface TeamGraphSaveResult extends TeamRuntimeOperationReceipt {
  success?: true;
  runId?: string;
  saved?: true;
  outcome?: 'available';
  snapshot?: TeamRunSnapshot;
}

export type TeamNodeEventKind = 'progress' | 'request_input' | 'request_approval' | 'reject' | 'complete';

export interface TeamGraphPatchInput {
  baseGraphId?: string;
  baseWorkflowPlanId?: string;
  operations: TeamGraphPatchOperation[];
}

export interface TeamAgentCommandResult extends TeamRuntimeOperationReceipt {
  success?: true;
  runId?: string;
  accepted?: boolean;
  saved?: true;
  record?: Record<string, unknown>;
  snapshot?: TeamRunSnapshot;
}

export interface TeamGraphContextNodeRecord {
  nodeId: string;
  nodeExecutionId?: string;
  status: string;
  outputPort?: string;
}

export interface TeamGraphContextEdgeRecord {
  edgeId: string;
  sourceNodeId: string;
  targetNodeId: string;
}

export interface TeamGraphContextResult {
  teamId: string;
  runId: string;
  graphStatus: string;
  nodes: TeamGraphContextNodeRecord[];
  edges: TeamGraphContextEdgeRecord[];
  pendingApprovalIds: string[];
  recentEventIds: string[];
}

export interface TeamNodePromptRetryDueItemResult {
  deliveryId: string;
  nodeId: string;
  nodeExecutionId?: string;
  resolution: Record<string, unknown>;
}

export interface TeamNodePromptRetryDueResult {
  runId: string;
  processedDeliveryRecordIds: string[];
  nextRetryAt?: number | null;
  items: TeamNodePromptRetryDueItemResult[];
}

export interface TeamGraphYamlExportResult {
  runId: string;
  fileName: string;
  yaml: string;
}

export interface TeamGraphYamlImportResult extends TeamRuntimeOperationReceipt {
  runId?: string;
  imported: true;
}

export interface TeamRunCancelResult {
  success: true;
  runId: string;
  state: 'cancelling' | 'cancelled' | 'tombstoned';
}

export interface TeamWebhookAuthProjection {
  success: true;
  enabled: true;
  source: 'environment' | 'settings';
  headerName: 'x-matchaclaw-webhook-token';
  authorizationScheme: 'Bearer';
  maskedToken: string;
  copySupported: false;
}

const TEAM_RUNTIME_CAPABILITY_ID = 'team.runtime';

export async function readTeamWebhookAuth(): Promise<TeamWebhookAuthProjection> {
  return await hostApiFetch<TeamWebhookAuthProjection>('/api/runtime-host/team-webhook-auth');
}

type TeamRuntimeResponseDecoder<T> = (payload: unknown) => T;

type TeamRuntimeSelection = { scope: RuntimeScope };

async function teamRuntimeApi<T>(payload: {
  operationId: TeamRuntimeOperationId;
  target: CapabilityTarget | null;
  input: Record<string, unknown>;
  scope: RuntimeScope;
}, decode?: TeamRuntimeResponseDecoder<T>): Promise<T> {
  const operations = payload.operationId === 'team.designGraphPatch' ? payload.input.operations
    : payload.operationId === 'team.graphPatch' && isRecord(payload.input.patch) ? payload.input.patch.operations : undefined;
  if (Array.isArray(operations) && operations.some((operation) => isRecord(operation)
    && operation.op === 'set_node_position' && !isTeamDesignPatchOperation(operation))) {
    throw new AppError('CONFIG', i18n.t('common:calls.values.invalidRequest'));
  }
  const traceId = createSessionTraceId(`team-runtime:${payload.operationId}`);
  let scope: Awaited<ReturnType<typeof resolveSingleCapabilityScope>>;
  try {
    const source = payload.scope;
    if (!source || (source.kind !== 'agent' && source.kind !== 'runtime-instance')) throw new Error('Select a real runtime Agent for this team.');
    scope = await resolveSingleCapabilityScope(TEAM_RUNTIME_CAPABILITY_ID, runtimeInstanceScope(source.endpoint));
  } catch (error) {
    logSessionTrace('renderer.team.runtime.scope-error', traceId, () => ({
      ...summarizeTeamRuntimeRequest(payload),
      error: summarizeError(error),
    }));
    throw error;
  }

  logSessionTrace('renderer.team.runtime.request', traceId, () => ({
    ...summarizeTeamRuntimeRequest(payload),
    ...summarizeTeamGraphRequest(payload.operationId, payload.input),
  }));
  try {
    const response = await hostApiFetch<unknown>('/api/capabilities/execute', {
      method: 'POST',
      body: JSON.stringify({
        id: TEAM_RUNTIME_CAPABILITY_ID,
        operationId: payload.operationId,
        scope,
        target: payload.target,
        input: payload.input,
      }),
      timeoutMs: 60_000,
      traceId,
    });
    const result = decode ? decode(response) : response as T;
    logSessionTrace('renderer.team.runtime.response', traceId, () => ({
      operationId: payload.operationId,
      contract: decode ? 'decoded' : 'raw',
      ...summarizeTeamGraphResponse(payload.operationId, payload.input, result),
      ...(isRecord(result) && result.accepted === true && typeof result.callId === 'string'
        && /^[0-9a-f]{32}$/.test(result.callId)
        ? { callId: result.callId, callTraceId: `session-trace:team-call:${result.callId.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')}` }
        : {}),
    }));
    return result;
  } catch (error) {
    logSessionTrace('renderer.team.runtime.error', traceId, () => ({
      ...summarizeTeamRuntimeRequest(payload),
      error: summarizeError(error),
    }));
    throw error;
  }
}

function summarizeTeamRuntimeRequest(payload: {
  operationId: TeamRuntimeOperationId;
  target: CapabilityTarget | null;
  input: Record<string, unknown>;
}): Record<string, unknown> {
  const target = isRecord(payload.target) ? payload.target : null;
  return {
    operationId: payload.operationId,
    targetKind: readString(target, 'kind'),
    teamId: summarizeIdentifier(readString(payload.input, 'teamId') ?? readString(target, 'teamId')),
    runId: summarizeIdentifier(readString(payload.input, 'runId') ?? readString(target, 'runId')),
    approvalId: summarizeIdentifier(readString(payload.input, 'approvalId') ?? readString(target, 'approvalId')),
    packagePath: summarizeIdentifier(readString(payload.input, 'packagePath') ?? readString(target, 'packagePath')),
    webhookPath: summarizeIdentifier(readString(payload.input, 'webhookPath')),
    sessionKey: summarizeIdentifier(readString(payload.input, 'sessionKey')),
    promptRunId: summarizeIdentifier(readString(payload.input, 'promptRunId')),
    sourceType: readString(payload.input, 'sourceType'),
    phase: readString(payload.input, 'phase'),
    decision: readString(payload.input, 'decision'),
    event: readString(payload.input, 'event'),
  };
}

function summarizeTeamGraphEdge(value: unknown) {
  const edge = isRecord(value) ? value : null;
  return {
    edgeHash: summarizeIdentifier(readString(edge, 'edgeId')).hash,
    sourceNodeHash: summarizeIdentifier(readString(edge, 'sourceNodeId')).hash,
    targetNodeHash: summarizeIdentifier(readString(edge, 'targetNodeId')).hash,
    sourcePort: summarizeTeamGraphPort(readString(edge, 'sourcePort')),
    targetPort: summarizeTeamGraphPort(readString(edge, 'targetPort')),
  };
}

function summarizeTeamGraphEdges(edges: readonly unknown[]) {
  return { total: edges.length, truncated: edges.length > 32, items: edges.slice(0, 32).map(summarizeTeamGraphEdge) };
}

function summarizeTeamGraphRequest(operationId: TeamRuntimeOperationId, input: Record<string, unknown>) {
  if (operationId !== 'team.designGraphPatch' && operationId !== 'team.graphPatch' && operationId !== 'team.graphSave') return {};
  const patch = operationId === 'team.graphPatch' && isRecord(input.patch) ? input.patch : input;
  const operations = Array.isArray(patch.operations) ? patch.operations : [];
  const graph = isRecord(input.graph) ? input.graph : null;
  return {
    runHash: summarizeIdentifier(readString(input, 'runId')).hash,
    ...(operationId === 'team.graphSave' ? {
      edges: summarizeTeamGraphEdges(Array.isArray(graph?.edges) ? graph.edges : []),
    } : {
      operations: {
        total: operations.length,
        truncated: operations.length > 32,
        items: operations.slice(0, 32).map((operation: unknown, index: number) => {
          if (!isRecord(operation)) return { index, op: 'unknown' };
          switch (operation.op) {
            case 'add_edge':
            case 'replace_edge': return { index, op: operation.op, ...summarizeTeamGraphEdge(operation.edge) };
            case 'remove_edge': return { index, op: operation.op, edgeHash: summarizeIdentifier(readString(operation, 'edgeId')).hash };
            case 'add_node':
            case 'replace_node':
            case 'remove_node':
            case 'set_node_position':
            case 'set_rework_limit':
            case 'set_metadata': return { index, op: operation.op };
            default: return { index, op: 'unknown' };
          }
        }),
      },
    }),
    ...(operationId === 'team.designGraphPatch' ? {
      versionHash: summarizeIdentifier(readString(input, 'expectedGraphVersion')).hash,
      epochHash: summarizeIdentifier(readString(input, 'designEpoch')).hash,
    } : {}),
  };
}

function summarizeTeamGraphResponse(operationId: TeamRuntimeOperationId, input: Record<string, unknown>, result: unknown) {
  if (operationId === 'team.runSnapshot' && isRecord(result)) {
    const run = isRecord(result.run) ? result.run : null;
    const graph = isRecord(result.graph) ? result.graph : null;
    return {
      runHash: summarizeIdentifier(readString(input, 'runId')).hash,
      snapshotRunHash: summarizeIdentifier(readString(run, 'runId')).hash,
      revision: typeof run?.revision === 'number' ? run.revision : null,
      graphRunHash: summarizeIdentifier(readString(graph, 'runId')).hash,
      graphHash: summarizeIdentifier(readString(graph, 'graphId')).hash,
      workflowPlanHash: summarizeIdentifier(readString(graph, 'workflowPlanId')).hash,
      edges: Array.isArray(graph?.edges) ? summarizeTeamGraphEdges(graph.edges) : null,
    };
  }
  if (operationId === 'team.designSnapshot' || operationId === 'team.designGraphPatch') {
    const snapshot = result as TeamDesignSnapshot;
    return {
      runHash: summarizeIdentifier(snapshot.runId).hash,
      versionHash: summarizeIdentifier(snapshot.graphVersion).hash,
      epochHash: summarizeIdentifier(snapshot.designEpoch).hash,
      graphHash: summarizeIdentifier(snapshot.graph.graphId).hash,
      workflowPlanHash: summarizeIdentifier(snapshot.graph.workflowPlanId).hash,
      success: snapshot.success,
      edges: summarizeTeamGraphEdges(snapshot.graph.edges),
    };
  }
  if ((operationId === 'team.graphPatch' || operationId === 'team.graphSave') && isRecord(result)) {
    return {
      runHash: summarizeIdentifier(readString(result, 'runId')).hash,
      success: result.success === true,
      saved: result.saved === true,
    };
  }
  return {};
}

function readString(record: Record<string, unknown> | null, key: string): string | null {
  const value = record?.[key];
  return typeof value === 'string' ? value : null;
}

export async function validateTeamSkillPackage(payload: {
  scope: RuntimeScope;
  packagePath: string;
}): Promise<TeamSkillPackageValidationResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.packageValidate',
    target: { kind: 'team', packagePath: payload.packagePath },
    input: { packagePath: payload.packagePath },
  }, decodeTeamSkillPackageValidation);
}

export async function inspectTeamSkillPackage(payload: {
  scope: RuntimeScope;
  sourceAgentId?: string;
  packagePath: string;
}): Promise<TeamSkillPackageInspection> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.packageInspect',
    target: { kind: 'team', packagePath: payload.packagePath },
    input: { packagePath: payload.packagePath, ...(payload.sourceAgentId ? { sourceAgentId: payload.sourceAgentId } : {}) },
  }, (response) => {
    if (isTeamSkillPackageInspection(response)) return response;
    return teamRuntimeDecodeFailure();
  });
}

export async function planTeamDependencies(payload: {
  scope: RuntimeScope;
  sourceAgentId?: string;
  packagePath: string;
}): Promise<TeamDependencyPreparationPlanResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.dependencyPlan',
    target: { kind: 'team', packagePath: payload.packagePath },
    input: { packagePath: payload.packagePath, ...(payload.sourceAgentId ? { sourceAgentId: payload.sourceAgentId } : {}) },
  }, decodeTeamDependencyPreparationPlan);
}

export async function provisionTeamAgents(payload: {
  scope: RuntimeScope;
  sourceAgentId?: string;
  teamId: string;
  packagePath: string;
  idempotencyKey: string;
  sourceType?: TeamSourceType;
  manualTeam?: ManualTeamProvisionRecord;
}): Promise<CallReceipt> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.provisionAgents',
    target: { kind: 'team', teamId: payload.teamId, packagePath: payload.packagePath },
    input: {
      teamId: payload.teamId,
      packagePath: payload.packagePath,
      idempotencyKey: payload.idempotencyKey,
      ...(payload.sourceType ? { sourceType: payload.sourceType } : {}),
      ...(payload.sourceAgentId ? { sourceAgentId: payload.sourceAgentId } : {}),
      ...(payload.manualTeam ? { manualTeam: toManualTeamProvisionInput(payload.manualTeam) } : {}),
    },
  }, decodeCallReceipt);
}

export async function deleteTeamInstance(payload: {
  scope: RuntimeScope;
  teamId: string;
}): Promise<CallReceipt> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.delete',
    target: { kind: 'team', teamId: payload.teamId },
    input: { kind: 'team', teamId: payload.teamId },
  }, decodeCallReceipt);
}

export function classifyTeamCreationFailure(
  error: unknown,
  stage: TeamCreationStage,
  fallbackReason: 'unavailable' | 'observation_interrupted' = 'unavailable',
): TeamCreationFailure {
  const record = isRecord(error) ? error : null;
  const details = isRecord(record?.details) ? record.details : null;
  const source = decodeTeamCreationFailure(details?.creationFailure);
  if (source) return source;
  if (record?.code === 'TIMEOUT' || record?.code === 'ABORTED'
    || (error instanceof Error && error.name === 'AbortError')) {
    return { stage, reason: 'observation_interrupted' };
  }
  if (record?.code === 'INVALID_RESPONSE') return { stage, reason: 'invalid_response' };
  switch (details?.status) {
    case 401: return { stage, reason: 'authorization_invalid' };
    case 403: return { stage, reason: 'permission_denied' };
    case 429: return { stage, reason: 'rate_limited' };
    case 400: return { stage, reason: 'invalid_input' };
    default: return { stage, reason: record?.code === 'NETWORK' || record?.code === 'UNAVAILABLE' ? 'unavailable' : fallbackReason };
  }
}

export async function createTeamRun(payload: {
  scope: RuntimeScope;
  sourceAgentId?: string;
  teamId?: string;
  packagePath: string;
  runId?: string;
  idempotencyKey: string;
  sourceType?: TeamSourceType;
}, options?: TeamCreationObserver): Promise<TeamRunSummary> {
  let failure: TeamCreationFailure | null = null;
  try {
    return await teamRuntimeApi({
      scope: payload.scope,
      operationId: 'team.runCreate',
      target: { kind: 'team', packagePath: payload.packagePath, ...(payload.teamId ? { teamId: payload.teamId } : {}) },
      input: {
        ...(payload.teamId ? { teamId: payload.teamId } : {}),
        packagePath: payload.packagePath,
        ...(payload.runId ? { runId: payload.runId } : {}),
        idempotencyKey: payload.idempotencyKey,
        ...(payload.sourceType ? { sourceType: payload.sourceType } : {}),
        ...(payload.sourceAgentId ? { sourceAgentId: payload.sourceAgentId } : {}),
      },
    }, (response) => {
      if (isRecord(response) && response.outcome === 'outcome-unknown'
        && hasExactKeys(response, ['outcome', ...(Object.hasOwn(response, 'creationFailure') ? ['creationFailure'] : [])])) {
        const source = Object.hasOwn(response, 'creationFailure') ? decodeTeamCreationFailure(response.creationFailure) : undefined;
        if (source === null) throw new AppError('INVALID_RESPONSE', 'Team runtime response is unavailable');
        failure = source ?? { stage: 'initializing_sessions', reason: 'outcome_unknown' };
        throw new Error('Team run creation outcome is unknown');
      }
      try {
        return decodeTeamRunSummary(response);
      } catch (error) {
        failure = { stage: 'initializing_sessions', reason: 'invalid_response' };
        throw error;
      }
    });
  } catch (error) {
    failure ??= classifyTeamCreationFailure(error, 'initializing_sessions');
    options?.onFailure?.(failure);
    throw error;
  }
}

export interface TeamRunListItem extends TeamRunRecord {
  sessions: TeamRoleBindingRecord[];
}

export async function listTeamRuns(payload: {
  scope: RuntimeScope;
  teamId: string;
  runId?: string;
}): Promise<{ teamId: string; runs: TeamRunListItem[] }> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.runList',
    target: { kind: 'team', teamId: payload.teamId },
    input: { teamId: payload.teamId, ...(payload.runId ? { runId: payload.runId } : {}) },
  }, (response) => decodeTeamRunList(response, payload.teamId, payload.runId));
}

export async function listTeamRunTriggers(payload: {
  scope: RuntimeScope;
  teamId?: string;
}): Promise<TeamTriggerListResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.triggerList',
    target: payload.teamId ? { kind: 'team', teamId: payload.teamId } : { kind: 'team' },
    input: {},
  });
}

export async function fireTeamWebhookTrigger(payload: {
  scope: RuntimeScope;
  webhookPath: string;
  idempotencyKey: string;
}): Promise<TeamWebhookTriggerFireResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.webhookTriggerFire',
    target: { kind: 'team' },
    input: {
      webhookPath: payload.webhookPath,
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeTeamWebhookTriggerFire);
}

export async function resumeTeam(payload: {
  scope: RuntimeScope;
  teamId: string;
  idempotencyKey: string;
}): Promise<{ success: true; teamId: string; restoredRunIds: string[]; activeRunIds: string[]; skippedTerminalRunIds: string[]; runs: TeamRunListItem[] }> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.resume',
    target: { kind: 'team', teamId: payload.teamId },
    input: { teamId: payload.teamId, idempotencyKey: payload.idempotencyKey },
  }, (response) => {
    if (!isRecord(response) || !hasExactKeys(response, ['success', 'teamId', 'restoredRunIds', 'activeRunIds', 'skippedTerminalRunIds', 'runs'])
      || response.success !== true || response.teamId !== payload.teamId
      || !['restoredRunIds', 'activeRunIds', 'skippedTerminalRunIds'].every((key) => isStringArray(response[key]))) return teamRuntimeDecodeFailure();
    decodeTeamRunList({ teamId: response.teamId, runs: response.runs }, payload.teamId);
    return response as { success: true; teamId: string; restoredRunIds: string[]; activeRunIds: string[]; skippedTerminalRunIds: string[]; runs: TeamRunListItem[] };
  });
}

export async function submitTeamRunDecision(payload: {
  scope: RuntimeScope;
  runId: string;
  decision: TeamDecisionType;
  note?: string;
  idempotencyKey: string;
}): Promise<TeamRunDecisionSubmitResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.runDecisionSubmit',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      runId: payload.runId,
      decision: payload.decision,
      ...(payload.note ? { note: payload.note } : {}),
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeTeamRunDecisionSubmit);
}

export async function resolveTeamApproval(payload: {
  scope: RuntimeScope;
  runId: string;
  approvalId: string;
  decision: TeamApprovalResolutionDecision;
  note?: string;
  idempotencyKey: string;
}): Promise<TeamApprovalResolveResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.approvalResolve',
    target: { kind: 'team-approval', runId: payload.runId, approvalId: payload.approvalId },
    input: {
      runId: payload.runId,
      approvalId: payload.approvalId,
      decision: payload.decision,
      ...(payload.note ? { note: payload.note } : {}),
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeTeamApprovalResolve);
}

export async function startTeamDesign(payload: TeamDesignTarget & TeamRuntimeSelection & { idempotencyKey: string }): Promise<{ success: true; outcome: 'designing' }> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.designStart',
    target: { kind: 'team', teamId: payload.teamId },
    input: { teamId: payload.teamId, runId: payload.runId, idempotencyKey: payload.idempotencyKey },
  }, (value) => decodeTeamDesignMutation(value, 'designing'));
}

export async function startTeamRun(payload: TeamDesignTarget & TeamRuntimeSelection & {
  designEpoch: string | null;
  expectedGraphVersion: string;
  idempotencyKey: string;
}): Promise<{ success: true; outcome: 'started' }> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.runStart',
    target: { kind: 'team', teamId: payload.teamId },
    input: {
      teamId: payload.teamId,
      runId: payload.runId,
      designEpoch: payload.designEpoch,
      expectedGraphVersion: payload.expectedGraphVersion,
      idempotencyKey: payload.idempotencyKey,
    },
  }, (value) => decodeTeamDesignMutation(value, 'started'));
}

export async function continueTeamRunRework(payload: TeamRunReworkContinueInput & TeamRuntimeSelection): Promise<{ success: true; outcome: 'continued' }> {
  const { scope, ...input } = payload;
  return await teamRuntimeApi({
    scope,
    operationId: 'team.runReworkContinue',
    target: { kind: 'team-run', runId: payload.runId },
    input,
  }, (value) => {
    if (isTeamDesignFailure(value)) throw new Error(value.error, { cause: value });
    if (!isRecord(value) || !hasExactKeys(value, ['success', 'outcome']) || value.success !== true || value.outcome !== 'continued') {
      return teamRuntimeDecodeFailure();
    }
    return { success: true, outcome: 'continued' };
  });
}

export async function exitTeamDesign(payload: TeamDesignTarget & TeamRuntimeSelection & { designEpoch: string }): Promise<{ success: true; outcome: 'intake' }> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.designExit',
    target: { kind: 'team', teamId: payload.teamId },
    input: { teamId: payload.teamId, runId: payload.runId, designEpoch: payload.designEpoch },
  }, (value) => decodeTeamDesignMutation(value, 'intake'));
}

export async function readTeamDesignSnapshot(target: TeamDesignTarget & TeamRuntimeSelection): Promise<TeamDesignSnapshot> {
  return await teamRuntimeApi({
    scope: target.scope,
    operationId: 'team.designSnapshot',
    target: { kind: 'team', teamId: target.teamId },
    input: { teamId: target.teamId, runId: target.runId },
  }, (value) => decodeTeamDesignSnapshot(value, target));
}

export async function patchTeamDesignGraph(payload: TeamDesignTarget & TeamRuntimeSelection & {
  designEpoch: string;
  expectedGraphVersion: string;
  commandId: string;
  idempotencyKey: string;
  operations: TeamGraphPatchOperation[];
}): Promise<TeamDesignSnapshot> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.designGraphPatch',
    target: { kind: 'team', teamId: payload.teamId },
    input: {
      teamId: payload.teamId,
      runId: payload.runId,
      designEpoch: payload.designEpoch,
      expectedGraphVersion: payload.expectedGraphVersion,
      commandId: payload.commandId,
      idempotencyKey: payload.idempotencyKey,
      operations: payload.operations,
    },
  }, (value) => decodeTeamDesignSnapshot(value, payload));
}

export async function createTeamRoleSession(payload: TeamDesignTarget & TeamRuntimeSelection & {
  roleId: string;
  idempotencyKey: string;
}): Promise<CallReceipt> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.roleSessionCreate',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      teamId: payload.teamId,
      runId: payload.runId,
      roleId: payload.roleId,
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeCallReceipt);
}

export async function readTeamRunSnapshot(payload: TeamDesignTarget & {
  scope: RuntimeScope;
  eventCursor?: number;
  eventLimit?: number;
} & ({ includeMessages?: true; messageCursor?: NonNullable<TeamRunMessagePage['nextCursor']> } | { includeMessages: false; messageCursor?: never })): Promise<TeamRunSnapshot> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.runSnapshot',
    target: { kind: 'team-run', teamId: payload.teamId, runId: payload.runId },
    input: {
      teamId: payload.teamId,
      runId: payload.runId,
      ...(typeof payload.eventCursor === 'number' ? { eventCursor: payload.eventCursor } : {}),
      ...(typeof payload.eventLimit === 'number' ? { eventLimit: payload.eventLimit } : {}),
      ...(payload.includeMessages === false ? { includeMessages: false } : {}),
      ...(payload.messageCursor ? { messageCursor: payload.messageCursor } : {}),
    },
  }, (response) => decodeTeamRunSnapshot(response, payload, payload.includeMessages !== false));
}

export async function readTeamNodeOutput(payload: {
  scope: RuntimeScope;
  teamId: string;
  runId: string;
  nodeId: string;
  cursor?: NonNullable<TeamRunMessagePage['nextCursor']>;
}): Promise<TeamNodeOutput> {
  const { scope, teamId, runId, nodeId, cursor } = payload;
  return await teamRuntimeApi({
    scope, operationId: 'team.nodeOutput',
    target: { kind: 'team-run', teamId, runId },
    input: { teamId, runId, nodeId, ...(cursor ? { cursor } : {}) },
  }, (response) => {
    if (isTeamNodeOutput(response, runId, nodeId)) return response;
    return teamRuntimeDecodeFailure();
  });
}

export async function listTeamNodeReviews(payload: {
  scope: RuntimeScope;
  teamId: string;
  runId: string;
  nodeId: string;
  cursor?: TeamNodeReviewListQuery['cursor'];
}): Promise<TeamNodeReviewHistory> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.nodeReviewHistory',
    target: { kind: 'team-run', teamId: payload.teamId, runId: payload.runId },
    input: {
      teamId: payload.teamId, runId: payload.runId, nodeId: payload.nodeId,
      query: { kind: 'list', ...(payload.cursor ? { cursor: payload.cursor } : {}) },
    },
  }, (response) => {
    if (isTeamNodeReviewHistory(response, payload.runId, payload.nodeId)) return response;
    throw new AppError('INVALID_RESPONSE', 'Team runtime response is unavailable');
  });
}

export async function readTeamNodeReviewMessages(payload: {
  scope: RuntimeScope;
  teamId: string;
  runId: string;
  nodeId: string;
  query: TeamNodeReviewMessagesQuery;
}): Promise<TeamNodeReviewMessages> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.nodeReviewHistory',
    target: { kind: 'team-run', teamId: payload.teamId, runId: payload.runId },
    input: { teamId: payload.teamId, runId: payload.runId, nodeId: payload.nodeId, query: payload.query },
  }, (response) => {
    if (isTeamNodeReviewMessages(response, payload.runId, payload.nodeId, payload.query)) return response;
    throw new AppError('INVALID_RESPONSE', 'Team runtime response is unavailable');
  });
}

export async function readTeamRunDiagnostics(payload: {
  scope: RuntimeScope;
  runId: string;
}): Promise<TeamRunDiagnostics> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.runDiagnostics',
    target: { kind: 'team-run', runId: payload.runId },
    input: { runId: payload.runId },
  });
}

export async function saveTeamRunGraphProjection(payload: {
  scope: RuntimeScope;
  runId: string;
  graph: TeamGraphSnapshotRecord;
  idempotencyKey: string;
}): Promise<TeamGraphSaveResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.graphSave',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      runId: payload.runId,
      graph: payload.graph,
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeTeamGraphSave);
}

export async function submitTeamRunGraphPatch(payload: {
  scope: RuntimeScope;
  runId: string;
  summary: string;
  patch: TeamGraphPatchInput;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
}): Promise<TeamAgentCommandResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.graphPatch',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      runId: payload.runId,
      summary: payload.summary,
      patch: payload.patch,
      idempotencyKey: payload.idempotencyKey,
      ...(payload.metadata ? { metadata: payload.metadata } : {}),
    },
  }, decodeTeamAgentCommandAvailable);
}

export async function readTeamRunGraphContext(payload: {
  scope: RuntimeScope;
  teamId: string;
  runId: string;
  view: 'current_node' | 'currentNode' | 'graph_summary' | 'graphSummary';
  nodeExecutionId?: string;
}): Promise<TeamGraphContextResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.graphContext',
    target: { kind: 'team-run', teamId: payload.teamId, runId: payload.runId },
    input: {
      teamId: payload.teamId,
      runId: payload.runId,
      view: payload.view,
      ...(payload.nodeExecutionId ? { nodeExecutionId: payload.nodeExecutionId } : {}),
    },
  });
}

export async function exportTeamRunGraphYaml(payload: {
  scope: RuntimeScope;
  runId: string;
}): Promise<TeamGraphYamlExportResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.graphExportYaml',
    target: { kind: 'team-run', runId: payload.runId },
    input: { runId: payload.runId },
  }, decodeTeamGraphYamlExport);
}

export async function importTeamRunGraphYaml(payload: {
  scope: RuntimeScope;
  runId: string;
  yaml: string;
  idempotencyKey: string;
}): Promise<TeamGraphYamlImportResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.graphImportYaml',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      runId: payload.runId,
      yaml: payload.yaml,
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeTeamGraphYamlImport);
}

export async function fireTeamRunTrigger(payload: {
  scope: RuntimeScope;
  runId: string;
  startNodeId: string;
  triggerSource: TeamTriggerSourceKind;
  payloadSummary?: string;
  idempotencyKey: string;
}): Promise<TeamTriggerFireResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.triggerFire',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      runId: payload.runId,
      startNodeId: payload.startNodeId,
      triggerSource: payload.triggerSource,
      ...(payload.payloadSummary ? { payloadSummary: payload.payloadSummary } : {}),
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeTeamTriggerFire);
}

export async function wakeDueTeamRunNodePromptRetries(payload: {
  scope: RuntimeScope;
  runId: string;
}): Promise<TeamNodePromptRetryDueResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.nodePromptRetryDue',
    target: { kind: 'team-run', runId: payload.runId },
    input: { runId: payload.runId },
  }, decodeTeamNodePromptRetryDue);
}

export async function submitTeamRunNodeEvent(payload: {
  scope: RuntimeScope;
  runId: string;
  nodeExecutionId: string;
  event: TeamNodeEventKind;
  summary: string;
  idempotencyKey: string;
  roleId?: string;
  outputPort?: string;
  evidenceRefs?: TeamEvidenceRefRecord[];
  requestedAction?: string;
  risk?: string;
  artifactIds?: string[];
  metadata?: Record<string, unknown>;
  result?: Record<string, unknown>;
  deliveryId?: string;
  receipt?: string;
  nodeId?: string;
  attemptNumber?: number;
}): Promise<TeamAgentCommandResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.nodeEvent',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      runId: payload.runId,
      nodeExecutionId: payload.nodeExecutionId,
      event: payload.event,
      summary: payload.summary,
      idempotencyKey: payload.idempotencyKey,
      ...(payload.roleId ? { roleId: payload.roleId } : {}),
      ...(payload.outputPort ? { outputPort: payload.outputPort } : {}),
      ...(payload.evidenceRefs ? { evidenceRefs: payload.evidenceRefs } : {}),
      ...(payload.requestedAction ? { requestedAction: payload.requestedAction } : {}),
      ...(payload.risk ? { risk: payload.risk } : {}),
      ...(payload.artifactIds ? { artifactIds: payload.artifactIds } : {}),
      ...(payload.metadata ? { metadata: payload.metadata } : {}),
      ...(payload.result ? { result: payload.result } : {}),
      ...(payload.deliveryId ? { deliveryId: payload.deliveryId } : {}),
      ...(payload.receipt ? { receipt: payload.receipt } : {}),
      ...(payload.nodeId ? { nodeId: payload.nodeId } : {}),
      ...(payload.attemptNumber !== undefined ? { attemptNumber: payload.attemptNumber } : {}),
    },
  }, decodeTeamNodeEvent);
}

export async function cancelTeamRun(payload: {
  scope: RuntimeScope;
  runId: string;
  reason?: string;
  idempotencyKey: string;
}): Promise<TeamRunCancelResult> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.runCancel',
    target: { kind: 'team-run', runId: payload.runId },
    input: {
      runId: payload.runId,
      ...(payload.reason ? { reason: payload.reason } : {}),
      idempotencyKey: payload.idempotencyKey,
    },
  }, decodeTeamRunCancel);
}

export async function deleteTeamRun(payload: {
  scope: RuntimeScope;
  runId: string;
}): Promise<CallReceipt> {
  return await teamRuntimeApi({
    scope: payload.scope,
    operationId: 'team.runDelete',
    target: { kind: 'team-run', runId: payload.runId },
    input: { runId: payload.runId },
  }, decodeCallReceipt);
}

function toManualTeamProvisionInput(manualTeam: ManualTeamProvisionRecord): ManualTeamProvisionRecord {
  return {
    name: manualTeam.name,
    description: manualTeam.description,
    version: manualTeam.version,
    members: manualTeam.members.map((member) => ({
      endpoint: { ...member.endpoint },
      agentId: member.agentId,
      agentName: member.agentName,
      roleId: member.roleId,
      skills: member.skills,
      tools: member.tools,
      ...(member.model ? { model: member.model } : {}),
      isLeader: member.isLeader,
    })),
  };
}

function decodeTeamSkillPackageValidation(payload: unknown): TeamSkillPackageValidationResult {
  if (!isRecord(payload) || typeof payload.status !== 'string') return teamRuntimeDecodeFailure();
  if ((payload.status === 'invalid' || payload.status === 'unavailable') && hasExactKeys(payload, ['status'])) {
    return { status: payload.status };
  }
  if (payload.status === 'valid' && hasExactKeys(payload, ['status', 'package']) && isTeamSkillPackage(payload.package)) {
    return payload as TeamSkillPackageValidationResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamDependencyPreparationPlan(payload: unknown): TeamDependencyPreparationPlanResult {
  if (!isRecord(payload)) return teamRuntimeDecodeFailure();
  if ((payload.status === 'invalid' || payload.status === 'unavailable') && hasExactKeys(payload, ['status'])) {
    return { status: payload.status };
  }
  const plan = payload.plan;
  if (payload.status === 'available' && hasExactKeys(payload, ['status', 'plan']) && isTeamSkillDependencyPlan(plan)) {
    return { status: 'available', plan };
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamRunSummary(payload: unknown): TeamRunSummary {
  if (isTeamRunSummaryProjection(payload)) return payload;
  throw new AppError('INVALID_RESPONSE', 'Team runtime response is unavailable');
}

function isTeamRoleBinding(payload: unknown, runId: string): payload is TeamRoleBindingRecord {
  return isRecord(payload) && payload.runId === runId && isText(payload.roleId) && isText(payload.agentId)
    && isText(payload.localSessionId) && isText(payload.endpointSessionId)
    && validateRuntimeEndpointRef(payload.endpointRef) === null
    && validateSessionIdentity(payload.sessionIdentity) === null && isRecord(payload.sessionIdentity)
    && payload.sessionIdentity.agentId === payload.agentId
    && payload.sessionIdentity.sessionKey === payload.localSessionId
    && runtimeEndpointsEqual(payload.endpointRef as TeamRoleBindingRecord['endpointRef'], payload.sessionIdentity.endpoint as TeamRoleBindingRecord['endpointRef']);
}

function decodeTeamRunList(payload: unknown, teamId: string, runId?: string): { teamId: string; runs: TeamRunListItem[] } {
  if (isTeamDesignFailure(payload)) throw new Error(payload.error, { cause: payload });
  if (!isRecord(payload) || !hasExactKeys(payload, ['teamId', 'runs']) || payload.teamId !== teamId || !Array.isArray(payload.runs)
    || runId !== undefined && payload.runs.length > 1
    || !payload.runs.every((run) => isTeamRunRecordProjection(run, ['sessions']) && isRecord(run) && Array.isArray(run.sessions)
      && (runId === undefined || run.runId === runId && (run.teamId === undefined || run.teamId === teamId))
      && run.sessions.every((role) => isTeamRoleBinding(role, run.runId)))) {
    throw new AppError('INVALID_RESPONSE', 'Team runtime response is unavailable');
  }
  return payload as { teamId: string; runs: TeamRunListItem[] };
}

function decodeTeamRunSnapshot(payload: unknown, { teamId, runId }: TeamDesignTarget, withMessages: boolean): TeamRunSnapshot {
  if (isTeamDesignFailure(payload)) throw new Error(payload.error, { cause: payload });
  if (!isRecord(payload) || !hasOnlyKeys(payload, ['run', 'lifecycle', 'graph', 'nodeInputStates', 'nodeExecutions', 'nodeDeliveries', 'nodeContinuations', 'roles', 'stages', 'workflowPlan', 'dispatchGroups', 'dispatchTasks', 'approvals', 'artifacts', 'dispatches', 'dispatchExecutions', 'messages', 'messagePage', 'nodePromptDeliveries', 'gates', 'kickbacks', 'decisions', 'unavailableSections', 'diagnostics', 'events', 'startGate', 'nextEventCursor'])
    || !isTeamRunLifecycle(payload.lifecycle)
    || !isTeamNodeContinuations(payload.nodeContinuations)
    || (payload.unavailableSections !== undefined && !isStringArray(payload.unavailableSections))) {
    throw new AppError('INVALID_RESPONSE', 'Team runtime response is unavailable');
  }
  const unavailable = payload.unavailableSections as string[] | undefined;
  const unavailableSections = [
    'nodeInputStates', 'roles', 'stages', 'workflowPlan', 'dispatchGroups', 'dispatchTasks',
    'dispatches', 'dispatchExecutions', 'messages', 'nodePromptDeliveries', 'gates', 'kickbacks',
  ];
  const arrays = [
    'roles', 'stages', 'dispatchGroups', 'dispatchTasks', 'approvals', 'artifacts', 'messages',
    'nodeExecutions', 'nodePromptDeliveries', 'dispatches', 'dispatchExecutions', 'gates', 'kickbacks', 'decisions', 'events',
  ];
  if (unavailable?.some((section) => !unavailableSections.includes(section))
    || (payload.run !== null && (!isTeamRunRecordProjection(payload.run) || payload.run.teamId !== teamId || payload.run.runId !== runId))
    || (payload.graph !== null && (!isRecord(payload.graph)
      || (payload.graph.runId !== undefined && payload.graph.runId !== runId)
      || typeof payload.graph.status !== 'string'
      || !Array.isArray(payload.graph.nodes) || !payload.graph.nodes.every(isRecord)
      || !Array.isArray(payload.graph.edges) || !payload.graph.edges.every(isRecord)
      || !isTeamGraphReworkProjection(payload.graph.rework)))
    || !arrays.every((key) => unavailable?.includes(key) || (Array.isArray(payload[key]) && payload[key].every(isRecord)))
    || !(payload.approvals as unknown[]).every((approval) => isTeamApprovalProjection(approval, runId))
    || !(payload.artifacts as unknown[]).every((artifact) => isTeamArtifactProjection(artifact, runId))
    || (!unavailable?.includes('messages') && !(payload.messages as unknown[]).every((message) => isTeamRunMessage(message, runId)))
    || (withMessages ? !isTeamRunMessagePage(payload.messagePage)
      : payload.messagePage !== null || !Array.isArray(payload.messages) || payload.messages.length !== 0)
    || (!unavailable?.includes('roles') && !(payload.roles as unknown[]).every((role) => isTeamRoleBinding(role, runId)))
    || !(payload.events as Record<string, unknown>[]).every((event) => isText(event.eventId) && event.runId === runId
      && isSafeNonNegativeInteger(event.revision) && isSafeNonNegativeInteger(event.createdAt))
    || (!unavailable?.includes('workflowPlan') && payload.workflowPlan !== null && !isRecord(payload.workflowPlan))
    || !isSafeNonNegativeInteger(payload.nextEventCursor)) {
    throw new AppError('INVALID_RESPONSE', 'Team runtime response is unavailable');
  }
  return payload as unknown as TeamRunSnapshot;
}

function decodeTeamRunDecisionSubmit(payload: unknown): TeamRunDecisionSubmitResult {
  if (isRecord(payload)
    && hasOnlyKeys(payload, ['runId', 'decisionId', 'stageId', 'decision', 'sequence', 'replayed'])
    && isText(payload.runId)
    && isText(payload.decisionId)
    && isText(payload.stageId)
    && isTeamDecisionType(payload.decision)
    && isSafeNonNegativeInteger(payload.sequence)
    && typeof payload.replayed === 'boolean') {
    return payload as TeamRunDecisionSubmitResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamApprovalResolve(payload: unknown): TeamApprovalResolveResult {
  if (isRecord(payload)
    && hasExactKeys(payload, ['success', 'outcome'])
    && payload.success === true
    && (payload.outcome === 'recorded' || payload.outcome === 'replayed')) {
    return payload as TeamApprovalResolveResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamWebhookTriggerFire(payload: unknown): TeamWebhookTriggerFireResult {
  if (isTeamDesignFailure(payload)) throw new Error(payload.error, { cause: payload });
  if (isRecordedTriggerFire(payload)) {
    return payload as TeamWebhookTriggerFireResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamGraphSave(payload: unknown): TeamGraphSaveResult {
  if (isTeamDesignFailure(payload)) throw new Error(payload.error, { cause: payload });
  if (isAvailableGraphCommand(payload)) {
    return payload as TeamGraphSaveResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamAgentCommandAvailable(payload: unknown): TeamAgentCommandResult {
  if (isTeamDesignFailure(payload)) throw new Error(payload.error, { cause: payload });
  if (isAvailableGraphCommand(payload)) {
    return payload as TeamAgentCommandResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamGraphYamlExport(payload: unknown): TeamGraphYamlExportResult {
  if (isRecord(payload)
    && hasExactKeys(payload, ['runId', 'fileName', 'yaml'])
    && isText(payload.runId)
    && isText(payload.fileName)
    && typeof payload.yaml === 'string') {
    return payload as unknown as TeamGraphYamlExportResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamGraphYamlImport(payload: unknown): TeamGraphYamlImportResult {
  if (isTeamDesignFailure(payload)) throw new Error(payload.error, { cause: payload });
  if (isRecord(payload)
    && hasExactKeys(payload, ['runId', 'imported'])
    && isText(payload.runId)
    && payload.imported === true) {
    return payload as unknown as TeamGraphYamlImportResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamTriggerFire(payload: unknown): TeamTriggerFireResult {
  if (isTeamDesignFailure(payload)) throw new Error(payload.error, { cause: payload });
  if (isRecordedTriggerFire(payload)) {
    return payload as TeamTriggerFireResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamNodePromptRetryDue(payload: unknown): TeamNodePromptRetryDueResult {
  if (isRecord(payload)
    && hasOnlyKeys(payload, ['runId', 'processedDeliveryRecordIds', 'nextRetryAt', 'items'])
    && isText(payload.runId)
    && isStringArray(payload.processedDeliveryRecordIds)
    && (payload.nextRetryAt === undefined || payload.nextRetryAt === null || isSafeNonNegativeInteger(payload.nextRetryAt))
    && Array.isArray(payload.items)
    && payload.items.every(isTeamNodePromptRetryDueItem)) {
    return payload as unknown as TeamNodePromptRetryDueResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamNodeEvent(payload: unknown): TeamAgentCommandResult {
  if (isRecord(payload)
    && hasExactKeys(payload, ['success', 'runId', 'outcome'])
    && payload.success === true
    && isText(payload.runId)
    && isText(payload.outcome)) {
    return payload as TeamAgentCommandResult;
  }
  return teamRuntimeDecodeFailure();
}

function decodeTeamRunCancel(payload: unknown): TeamRunCancelResult {
  if (isRecord(payload) && hasExactKeys(payload, ['runId', 'state'])
    && isText(payload.runId) && payload.state === 'outcome_unknown') {
    throw new Error(i18n.t('common:calls.values.outcomeUnknown'), { cause: payload });
  }
  if (isRecord(payload)
    && hasExactKeys(payload, ['success', 'runId', 'state'])
    && payload.success === true
    && isText(payload.runId)
    && (payload.state === 'cancelling' || payload.state === 'cancelled' || payload.state === 'tombstoned')) {
    return payload as unknown as TeamRunCancelResult;
  }
  return teamRuntimeDecodeFailure();
}

function isRecordedTriggerFire(payload: unknown): boolean {
  return isRecord(payload)
    && hasExactKeys(payload, ['success', 'fired', 'runId', 'outcome'])
    && payload.success === true
    && typeof payload.fired === 'boolean'
    && isText(payload.runId)
    && (payload.outcome === 'recorded' || payload.outcome === 'replayed');
}

function isAvailableGraphCommand(payload: unknown): boolean {
  return isRecord(payload)
    && hasExactKeys(payload, ['success', 'runId', 'saved', 'outcome'])
    && payload.success === true
    && isText(payload.runId)
    && payload.saved === true
    && payload.outcome === 'available';
}

function isTeamNodePromptRetryDueItem(payload: unknown): boolean {
  return isRecord(payload)
    && hasExactKeys(payload, ['deliveryId', 'nodeId', 'nodeExecutionId', 'resolution'])
    && isText(payload.deliveryId)
    && isText(payload.nodeId)
    && isText(payload.nodeExecutionId)
    && isRecord(payload.resolution);
}

function isTeamDecisionType(value: unknown): value is TeamDecisionType {
  return value === 'retry' || value === 'proceed_degraded' || value === 'abort';
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isText);
}

function isSafeNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === expected.length && expected.every((key) => Object.hasOwn(value, key));
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function teamRuntimeDecodeFailure(): never {
  throw new Error('Team runtime response is unavailable');
}
