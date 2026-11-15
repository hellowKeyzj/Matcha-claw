import type { TeamCreationFailure } from '../../../../../src/types/call-log/organization';
import { decodeCallReceipt } from '../../../../../src/types/call-log/receipt';
import { decodeTeamDesignMutation, decodeTeamDesignSnapshot, isTeamDesignFailure } from '../../../../../src/types/team-design';
import { isTeamApprovalProjection, isTeamArtifactProjection, isTeamNodeContinuations, isTeamNodeOutput, isTeamNodeReviewHistory, isTeamNodeReviewMessages, isTeamNodeReviewQuery, isTeamRunLifecycle, isTeamRunMessagePage, isTeamRunRecordProjection, isTeamRunSummaryProjection, isTeamSkillPackageInspection } from '../../../../../src/types/team-workspace';
import type { RuntimeHostDeliveryIssuer } from '../../issuer';
import { isRecord, sendLoopbackJsonDelivery } from '../client';

const ENDPOINT = '/api/team/runtime/execute';
const INVALID = { success: false, error: 'Team runtime request is invalid' } as const;
const UNAVAILABLE = { success: false, error: 'Team runtime operation is unavailable' } as const;

export type TeamRuntimeTransportResponse = Readonly<{
  status: 200 | 202 | 400 | 500 | 503;
  body: unknown;
}>;

export interface TeamRuntimeTransport {
  execute(request: unknown, traceId?: string): Promise<TeamRuntimeTransportResponse>;
}

export function createTeamRuntimeTransport(
  issuer: RuntimeHostDeliveryIssuer,
  runtimeHostTransportPort: number,
  fetcher: typeof fetch = fetch,
): TeamRuntimeTransport {
  return {
    async execute(request, traceId): Promise<TeamRuntimeTransportResponse> {
      const delivery = await sendLoopbackJsonDelivery({
        port: runtimeHostTransportPort,
        path: ENDPOINT,
        issuer,
        decision: {
          endpoint: ENDPOINT,
          scope: 'team.runtime',
          capability: 'team.runtime',
          subject: 'team-runtime-execute',
        },
        method: 'POST',
        fetcher,
        body: withTrace(request, traceId),
      });
      if (delivery.outcome !== 'response') {
        return { status: 503, body: withCreationFailure(UNAVAILABLE, request, delivery.reason) };
      }
      const response = delivery.response;
      if (isRecord(request) && (request.operationId === 'team.provisionAgents' || request.operationId === 'team.delete' || request.operationId === 'team.runDelete' || request.operationId === 'team.roleSessionCreate')) {
        if (response?.status === 202) {
          try {
            return { status: 202, body: decodeCallReceipt(response.body) };
          } catch {
            return { status: 503, body: withCreationFailure(UNAVAILABLE, request, 'invalid_response') };
          }
        }
        if (response?.status === 200) return { status: 503, body: withCreationFailure(UNAVAILABLE, request, 'invalid_response') };
      } else if (response?.status === 200) {
        if (isRecord(request) && request.operationId === 'team.runReworkContinue') {
          if (isTeamDesignFailure(response.body)) return { status: 200, body: response.body };
          return isRecord(response.body) && Object.keys(response.body).length === 2
            && response.body.success === true && response.body.outcome === 'continued'
            ? { status: 200, body: response.body }
            : { status: 503, body: UNAVAILABLE };
        }
        if (isRecord(request) && (request.operationId === 'team.designStart' || request.operationId === 'team.runStart' || request.operationId === 'team.designExit' || request.operationId === 'team.designSnapshot' || request.operationId === 'team.designGraphPatch')) {
          if (isTeamDesignFailure(response.body)) return { status: 200, body: response.body };
          try {
            const body = (request.operationId === 'team.designSnapshot' || request.operationId === 'team.designGraphPatch')
              && isRecord(request.target) && typeof request.target.teamId === 'string'
              && isRecord(request.input) && typeof request.input.runId === 'string'
              ? decodeTeamDesignSnapshot(response.body, { teamId: request.target.teamId, runId: request.input.runId })
              : decodeTeamDesignMutation(response.body, request.operationId === 'team.designExit' ? 'intake' : request.operationId === 'team.runStart' ? 'started' : 'designing');
            return { status: 200, body };
          } catch {
            return { status: 503, body: UNAVAILABLE };
          }
        }
        if (isRecord(request) && !validRunProjection(request, response.body)) {
          return { status: 503, body: withCreationFailure(UNAVAILABLE, request, 'invalid_response') };
        }
        return { status: 200, body: response.body };
      }
      if (response?.status === 400) return { status: 400, body: response.body ?? INVALID };
      if (response?.status === 500) return { status: 500, body: response.body ?? UNAVAILABLE };
      const reason = response.status === 401 ? 'authorization_invalid'
        : response.status === 503 && isRecord(response.body) && response.body.code === 'TIMEOUT' ? 'observation_interrupted' : undefined;
      return { status: 503, body: withCreationFailure(response.body ?? UNAVAILABLE, request, reason) };
    },
  };
}

function validRunProjection(request: Record<string, unknown>, body: unknown): boolean {
  if (request.operationId === 'team.packageInspect') return isTeamSkillPackageInspection(body);
  if (request.operationId === 'team.nodeOutput') {
    const input = request.input;
    return isRecord(input) && typeof input.runId === 'string' && typeof input.nodeId === 'string'
      && isTeamNodeOutput(body, input.runId, input.nodeId);
  }
  if (isTeamDesignFailure(body)) return true;
  if (request.operationId === 'team.runCreate') {
    return isTeamRunSummaryProjection(body) || isRecord(body) && body.outcome === 'outcome-unknown'
      && Object.keys(body).every((key) => key === 'outcome' || key === 'creationFailure');
  }
  if (request.operationId === 'team.runList' || request.operationId === 'team.resume') {
    const teamId = isRecord(request.input) ? request.input.teamId : undefined;
    const runId = request.operationId === 'team.runList' && isRecord(request.input) ? request.input.runId : undefined;
    const keys = request.operationId === 'team.runList' ? ['teamId', 'runs']
      : ['success', 'teamId', 'restoredRunIds', 'activeRunIds', 'skippedTerminalRunIds', 'runs'];
    return isRecord(body) && Object.keys(body).length === keys.length && keys.every((key) => Object.hasOwn(body, key))
      && body.teamId === teamId && Array.isArray(body.runs)
      && (runId === undefined || body.runs.length <= 1)
      && body.runs.every((run) => isTeamRunRecordProjection(run, ['sessions']) && isRecord(run) && Array.isArray(run.sessions)
        && (runId === undefined || run.runId === runId && (run.teamId === undefined || run.teamId === teamId)));
  }
  if (request.operationId === 'team.nodeReviewHistory') {
    const input = request.input;
    if (!isRecord(input) || typeof input.runId !== 'string' || typeof input.nodeId !== 'string'
      || !isTeamNodeReviewQuery(input.query)) return false;
    return input.query.kind === 'list'
      ? isTeamNodeReviewHistory(body, input.runId, input.nodeId)
      : isTeamNodeReviewMessages(body, input.runId, input.nodeId, input.query);
  }
  if (request.operationId === 'team.runSnapshot') {
    const input = isRecord(request.input) ? request.input : undefined;
    const runId = input?.runId;
    const withMessages = input?.includeMessages !== false;
    const keys = ['run', 'lifecycle', 'graph', 'nodeInputStates', 'nodeExecutions', 'nodeDeliveries', 'nodeContinuations', 'roles', 'stages', 'workflowPlan', 'dispatchGroups', 'dispatchTasks', 'approvals', 'artifacts', 'dispatches', 'dispatchExecutions', 'messages', 'messagePage', 'nodePromptDeliveries', 'gates', 'kickbacks', 'decisions', 'unavailableSections', 'diagnostics', 'events', 'startGate', 'nextEventCursor'];
    return isRecord(body) && Object.keys(body).every((key) => keys.includes(key))
      && isTeamRunLifecycle(body.lifecycle)
      && isTeamNodeContinuations(body.nodeContinuations)
      && (withMessages ? isTeamRunMessagePage(body.messagePage)
        : body.messagePage === null && Array.isArray(body.messages) && body.messages.length === 0)
      && (body.run === null || isTeamRunRecordProjection(body.run) && body.run.runId === runId)
      && typeof runId === 'string' && Array.isArray(body.approvals)
      && body.approvals.every((approval) => isTeamApprovalProjection(approval, runId))
      && Array.isArray(body.artifacts)
      && body.artifacts.every((artifact) => isTeamArtifactProjection(artifact, runId));
  }
  return true;
}

function withCreationFailure(body: unknown, request: unknown, reason: TeamCreationFailure['reason'] | undefined): unknown {
  if (!reason || !isRecord(request) || !isRecord(body) || Object.hasOwn(body, 'creationFailure')) return body;
  const stage: TeamCreationFailure['stage'] | undefined = request.operationId === 'team.provisionAgents' ? 'submitting'
    : request.operationId === 'team.runCreate' ? 'initializing_sessions'
      : request.operationId === 'team.runList' || request.operationId === 'team.runSnapshot' ? 'loading_team' : undefined;
  return stage ? { ...body, creationFailure: { stage, reason } satisfies TeamCreationFailure } : body;
}

function withTrace(request: unknown, traceId: string | undefined): unknown {
  if (!traceId || !isRecord(request)) return request;
  return { ...request, traceId };
}
