import { Ability } from '@serenity-js/core';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import type { CallLog } from './call-log.ability.js';
import { repositoryRoot } from '../config/electron.js';
import type { Subagents } from './subagents.ability.js';
import type { UseChat } from './use-chat.ability.js';
import { UseElectron } from './use-electron.ability.js';

const endpoint = { kind: 'native-runtime', runtimeAdapterId: 'openclaw', runtimeInstanceId: 'local' } as const;
const scope = { kind: 'runtime-instance', endpoint } as const;
const pathCanary = 'e2e-team-private-path-canary';
const contentCanary = 'e2e-team-private-content-canary-not-a-credential';
const invalidRequest = { success: false, error: 'Team runtime request is invalid' } as const;

function boundaryReceipt(
  reply: Awaited<ReturnType<UseElectron['fetchHostApi']>>,
  expected: Record<string, unknown>,
  packageRoot?: string,
) {
  const value = reply.ok ? reply.data.json : undefined;
  const body = value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const serialized = JSON.stringify(reply);
  const encodedRoot = packageRoot ? JSON.stringify(packageRoot).slice(1, -1) : undefined;
  return {
    ipcOk: reply.ok,
    status: reply.ok ? reply.data.status : null,
    httpOk: reply.ok && reply.data.ok,
    exactBody: Object.keys(body).length === Object.keys(expected).length
      && Object.entries(expected).every(([key, expectedValue]) => body[key] === expectedValue),
    privatePathExposed: serialized.includes(pathCanary)
      || Boolean(encodedRoot && serialized.includes(encodedRoot)),
    privateContentExposed: serialized.includes(contentCanary),
  };
}

type TeamDraftFacts = Awaited<ReturnType<Subagents['draftFacts']>>;
type TeamDraftRuntime = 'OpenClaw' | 'Matcha Agent';
type TeamDraftMember = { id: string; name: string; choice: string; leader: string; remove: string };
type TeamDraftView = {
  runtime: string; search: string; name: string; choices: (string | null)[]; selected: (string | null)[];
  leaders: (string | null)[]; chosenLeader: string | null; createEnabled: boolean; alerts: number; status: string[];
};
type TeamCreateCall = { callId: string; command: string; start: number };
type TeamDraftLabels = { manualSelectAgentAriaLabel: string; manualLeaderAriaLabel: string; manualRemoveAgentAriaLabel: string; manualNoMatchingAgents: string };

type TeamSearchMeta = {
  id: string; name: string; updatedAt: number; activeRunId?: string; sourceType?: string; packagePath: string;
  runtimeScope?: { endpoint: unknown };
  manualTeam?: { members: { endpoint: unknown; agentId: string; isLeader: boolean; roleId: string }[] };
};
type TeamSearchRun = {
  runId: string; taskNumber: number; status: string; revision: number; updatedAt: number;
  sessions: { runId: string; roleId: string; agentId: string; endpointSessionId: string;
    sessionIdentity: { endpoint: unknown; agentId: string; sessionKey: string } }[];
};
type TeamRoleBinding = TeamSearchRun['sessions'][number] & { sessionRef: string; teamId: string; endpointRef: unknown; localSessionId: string; status: string };
type TeamRoleCatalogEntry = { agentId: string; endpointSessionId: string; key: string; kind: string; ownership: { kind: string; roleId: string; sessionRef: string; teamId: string; teamRunId: string };
  preferred: boolean; protocolId: string; runtimeEndpointId: string; sessionIdentity: TeamRoleBinding['sessionIdentity']; updatedAt: number };
type TeamSearchEvidence = 'team-run-search' | 'team-delete-cancel' | 'team-canvas-controls' | 'team-canvas-pan' | 'team-node-draft' | 'team-node-save' | 'team-start-cron-draft' | 'team-start-webhook-draft' | 'team-node-details' | 'team-rule-draft' | 'team-end-lifecycle' | 'team-edge-lifecycle' | 'team-edge-edit' | 'team-control-run' | 'team-rule-lifecycle' | 'team-node-position' | 'team-canvas-direction' | 'team-canvas-arrange' | 'team-rule-run' | 'team-rule-no-artifact' | 'team-start-cron-save' | 'team-start-cron-run' | 'team-human-approve' | 'team-human-deny' | 'team-human-abort' | 'team-human-dismiss' | 'team-human-details' | 'team-human-node-approval' | 'team-join-run' | 'team-join-details' | 'team-join-input-review' | 'team-human-stop' | 'team-run-delete' | 'team-graph-yaml-export' | 'team-graph-yaml-import' | 'team-graph-yaml-rejection' | 'team-assignment-draft' | 'team-assignment-lifecycle' | 'team-assignment-details' | 'team-role-session' | 'team-role-session-selection';
type TeamRuleExecutionEvidence = 'team-rule-run' | 'team-rule-no-artifact';
const teamRuleExecutions = {
  'team-rule-run': { rule: 'assert_all_upstream_completed', choice: 1, output: 'passed', actions: ['activate', 'gate', 'finish'] },
  'team-rule-no-artifact': { rule: 'assert_artifact_exists', choice: 3, output: 'failed', actions: ['activate', 'rework', 'gate', 'finish'] },
} as const;
const isTeamRuleExecution = (evidence: TeamSearchEvidence): evidence is TeamRuleExecutionEvidence => evidence in teamRuleExecutions;
const teamRuleExecution = (evidence: TeamSearchEvidence) => {
  if (!isTeamRuleExecution(evidence)) throw new Error('The exact rule execution scenario is required');
  return teamRuleExecutions[evidence];
};

type TeamHumanExecutionEvidence = 'team-human-approve' | 'team-human-deny' | 'team-human-abort' | 'team-human-dismiss' | 'team-human-details' | 'team-human-node-approval' | 'team-join-run' | 'team-join-details' | 'team-join-input-review' | 'team-human-stop';
const teamHumanExecutions = {
  'team-human-approve': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
  'team-human-deny': { decision: 'deny', status: 'denied', output: 'rejected', label: '拒绝' },
  'team-human-abort': { decision: 'abort', status: 'aborted', output: 'aborted', label: '中止' },
  'team-human-dismiss': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
  'team-human-details': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
  'team-human-node-approval': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
  'team-join-run': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
  'team-join-details': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
  'team-join-input-review': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
  'team-human-stop': { decision: 'approve', status: 'approved', output: 'approved', label: '批准' },
} as const;
const isTeamJoinExecution = (evidence: TeamSearchEvidence) => evidence === 'team-join-run' || evidence === 'team-join-details' || evidence === 'team-join-input-review';

const isTeamHumanExecution = (evidence: TeamSearchEvidence): evidence is TeamHumanExecutionEvidence => evidence in teamHumanExecutions;
const teamHumanExecution = (evidence: TeamSearchEvidence) => {
  if (!isTeamHumanExecution(evidence)) throw new Error('The exact human-decision scenario is required');
  return teamHumanExecutions[evidence];
};

type TeamCanvasSnapshot = { success: true; teamId: string; runId: string; graphVersion: string; graph: { graphId: string; workflowPlanId: string; runId: string; title: string;
  edges: unknown[]; layout: { nodePositions: Record<string, { x: number; y: number }> };
  nodes: { nodeId: string; kind: string; title?: string | null; reworkLimits: Record<string, number>; status?: string; config?: { trigger?: { mode: string; cron?: string }; rule?: string; prompt?: string } }[]; status?: string } };
type TeamNodePatch = { callIds: string[]; pending?: { phase: 'save' | 'restore' | 'create' | 'delete' | 'edge-create' | 'edge-delete' | 'edge-save' | 'edge-restore' | 'arrange' | 'end-create' | 'finish-create' | 'join-create' | 'start-gate' | 'human-gate'; anchor: string | null; callId?: string } };
type TeamYamlInput = { phase: 'import' | 'restore'; path: string; bytes: number; sha256: string; yaml: string };
type TeamYamlRejectionInput = { phase: 'unsupported' | 'foreign'; path: string; bytes: number; sha256: string; yaml: string };
type TeamYamlTrace = { line: number; sha256: string; record: { at: number; stage: string; traceId?: string; traceIdHash?: string; operationId?: string; runId?: { hash: string }; status?: number; error?: { message: { hash: string } } } };
type TeamNodeAttempt = { runId: string; nodeId: string; nodeExecutionId: string; attemptId: string; attemptNumber: number; batchId: number;
  currentAttempt: boolean; reason: string; status: string; createdAt: number; updatedAt: number; outputSummary: { outputPort: string } | null };
type TeamNodeDetailSnapshot = { run: { teamId: string; runId: string; status: string; revision: number }; lifecycle: string; startGate: { status: string };
  graph: unknown; nodeExecutions: TeamNodeAttempt[]; nodeDeliveries: unknown[]; approvals: unknown[]; artifacts: unknown[]; messages: unknown[];
  nodeContinuations: unknown[]; dispatchTasks: unknown[]; dispatches: unknown[]; dispatchExecutions: unknown[];
  events: { eventId: string; runId: string; revision: number; type: string; payload: Record<string, unknown>; createdAt: number }[];
  nextEventCursor: number; diagnostics: { counts: { events: number; attempts: number; approvals: number } } };
type TeamNodeDetailReviews = { runId: string; nodeId: string; entries: unknown[]; page: { revision: string; status: string; nextCursor: unknown } };
type TeamHumanApproval = { approvalId: string; runId: string; stageId: string; subject: string; nodeId: string; roleId: string; reason: string; requestedAction: string;
  content: { title: string; body: string; artifactIds: string[] }; risk: string; status: string; decision: string | null; note: string | null; cause: string | null;
  idempotencyKey: string; createdAt: number; resolvedAt: number | null };
type TeamAssignmentLabels = { workspace: { config: string; output: string; input: string; activity: string; approval: string;
  outputUnavailable: string; noUpstreamNodes: string; configuredInputs: string; emptyApprovals: string; attempt: string;
  executionReason: string; executionReasons: { initial: string }; created: string; updated: string; rawRecord: string }; run: { graphCanvas: {
  nodeKindLabels: { work: string; review: string }; workMember: string; reviewMember: string; workPrompt: string; reviewPrompt: string;
  sessionRef: string; selectRole: string; selectSession: string; defaultSession: string; numberedSession: string; createSession: string; roleBindingRequired: string;
  expandPrompt: string; collapsePrompt: string; optionalOutput: string; outputArtifactKind: string; cancelNode: string; saveNode: string;
  closeNode: string; statusValues: { pending: string };
} } };
type TeamAssignmentNode = { title: string; prompt: string; editedTitle: string; editedPrompt: string; artifact: string;
  nodeId?: string; selector: string; position?: { x: number; y: number }; createdVersion?: string; editedVersion?: string; reboundVersion?: string;
  details?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; anchor: string | null; at: number; callIds: string[] } };
type TeamSearchMutation = 'create-team' | 'create-run' | 'delete-run' | 'delete-team';
type TeamSearchCall = {
  callId: string; command: string; module: string; status: string; start: number; end: number | null;
  detail: { teamId: string; runId: string | null; outcome: string | null; creationFailure?: unknown; commandId?: string | null;
    provision?: { nativeInstalled: boolean; commit: string } | null; roleSession?: { roleId: string; sessionRef: string } | null };
};

const teamCreateCommands = new Set(['team.manual.materialize-and-create', 'team.lifecycle.create', 'team.skill.materialize', 'team.provisionAgents', 'team.runCreate', 'team.roleSessionCreate']);
const teamReadCommands = new Set(['team.runList', 'team.runSnapshot', 'team.designSnapshot', 'team.triggerList', 'team.nodeOutput', 'team.nodeReviewHistory', 'team.graphExportYaml']);

function isTeamMutation(call: { command: string; status: string; detail: unknown }, teamId: string) {
  const detail = call.detail as { teamId?: string; outcome?: string };
  return call.command.startsWith('team.') && detail.teamId === teamId
    && !(teamReadCommands.has(call.command) && call.status === 'succeeded' && detail.outcome === 'read');
}

export class UseTeamBoundaries extends Ability {
  private packageRoot?: string;
  private teamNamesBefore?: string[];
  private teamDraft?: {
    facts: TeamDraftFacts; teams: string[]; started: number; calls: TeamCreateCall[];
    choices: Record<TeamDraftRuntime, TeamDraftMember[]>; openclaw: TeamDraftMember; matcha: TeamDraftMember;
    draftName: string; noMatch: string; exactSearch: string; noMatchText: string; observations: unknown[];
  };
  createDialogOpeningAttempted = false;
  private searchControls?: {
    before: Awaited<ReturnType<UseTeamBoundaries['teamSearchFacts']>>; originalView: Awaited<ReturnType<UseTeamBoundaries['teamSearchView']>>;
    originalChat: Awaited<ReturnType<UseChat['applicationDraftFacts']>>; noMatch: string; observations: unknown[];
  };

  private arrangementCanvas?: { connected: () => Promise<boolean>; dispose: () => Promise<void> };
  private yamlDownload?: Promise<{ error: unknown } | undefined>;
  private yamlFileChoice?: Promise<{ error: unknown } | undefined>;

  private runSearch?: {
    before: TeamDraftFacts; chat: Awaited<ReturnType<UseChat['applicationDraftFacts']>>; teams: TeamSearchMeta[];
    name: string; evidence: TeamSearchEvidence; leader: { id: string; name: string; choice: string; remove: string }; labels: { task: string; empty: string };
    originalPanelOpen: boolean; dialogBefore?: TeamDraftView; team?: TeamSearchMeta; runs: TeamSearchRun[]; observations: unknown[];
    pending?: { operation: TeamSearchMutation; anchor: string | null; callIds?: string[] }; deleted?: boolean;
    cancellation?: { anchor: string | null; teams: TeamSearchMeta[]; runs: TeamSearchRun[]; facts: TeamDraftFacts; chat: Awaited<ReturnType<UseChat['applicationDraftView']>> };
    nodeSave?: TeamNodePatch & { original: string; saved: string; selector: string };
    startCron?: TeamNodePatch & { nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot; saved?: TeamNodeDetailSnapshot; restored?: TeamNodeDetailSnapshot };
    nodeEnd?: TeamNodePatch & { title: string; nodeId?: string; selector?: string; position?: { x: number; y: number }; snapshot?: TeamCanvasSnapshot; attempts?: TeamNodeAttempt[] };
    nodeRule?: TeamNodePatch & { title: string; nodeId?: string; selector?: string; position?: { x: number; y: number }; snapshot?: TeamCanvasSnapshot; attempts?: TeamNodeAttempt[] };
    edge?: { edgeId?: string; name: string; snapshot: TeamCanvasSnapshot; createdVersion?: string };
    nodeDetails?: { snapshot: TeamNodeDetailSnapshot; reviews: TeamNodeDetailReviews };
    nodePosition?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; direction: 'horizontal' | 'vertical'; moved?: { x: number; y: number } };
    canvasDirection?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; canvas: Awaited<ReturnType<UseTeamBoundaries['teamCanvasView']>> };
    arrangement?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot; positions?: Record<string, { x: number; y: number }>; observedAt?: number };
    ruleRun?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; edgeId?: string; finishEdgeId?: string; complete?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot } };
    cronRun?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot; configured?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot }; armedAt?: number };
    joinRun?: { title: string; nodeId?: string; selector?: string; position?: { x: number; y: number }; edgeIds: string[];
      baseline: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot }; connected?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot }; waiting?: TeamNodeDetailSnapshot };
    human?: TeamNodePatch & { title: string; prompt: string; note: string; nodeId?: string; selector?: string; position?: { x: number; y: number }; edgeIds: string[];
      snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot;
      connected?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot }; waiting?: TeamNodeDetailSnapshot;
      approval?: { anchor: string | null; approvalId: string; callId?: string; outcome?: 'committed' } };
    yamlExport?: { anchor: string | null; snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot;
      callIds: string[]; downloads: { filename: string; path: string; bytes: number; sha256: string; yaml: string }[] };
    yamlImport?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot; otherNative: TeamNodeDetailSnapshot;
      nodeId: string; edgeId: string; title: string; files: TeamYamlInput[]; callIds: string[];
      pending?: { phase: 'import' | 'restore'; anchor: string | null; armedAt: number; callId?: string } };
    yamlRejection?: { snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot; otherNative: TeamNodeDetailSnapshot;
      files: TeamYamlRejectionInput[]; settled: ('unsupported' | 'foreign')[]; callIds: string[]; error: string; toast: string; pageAlertsBefore: string[];
      pending?: { phase: 'unsupported' | 'foreign'; anchor: string | null; armedAt: number; callId?: string } };
    assignmentDraft?: { labels: TeamAssignmentLabels; roleLabel: string; title: string; prompt: string; artifact: string; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot; otherNative: TeamNodeDetailSnapshot };
    assignmentLifecycle?: TeamNodePatch & { labels: TeamAssignmentLabels; roleLabel: string; nativeSnapshot: TeamNodeDetailSnapshot; otherSnapshot: TeamCanvasSnapshot; otherNative: TeamNodeDetailSnapshot;
      nodes: Record<'work' | 'review', TeamAssignmentNode> };
    roleSession?: { pending?: { anchor: string | null; at: number; callId?: string }; call?: TeamSearchCall; binding?: TeamRoleBinding; catalog?: TeamRoleCatalogEntry };
    runDelete?: { anchor: string | null; target: TeamSearchRun; targetNative: TeamNodeDetailSnapshot; survivor: TeamSearchRun; survivorSnapshot: TeamCanvasSnapshot; survivorNative: TeamNodeDetailSnapshot; callId?: string; outcome?: 'purged' };
    runStop?: { anchor: string | null; callId?: string; outcome?: 'cancelled' };
    controlRun?: { anchor: string | null; snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot; callId?: string; outcome?: 'started' | 'rejected' };
  };

  private canvasControls?: {
    teamId: string; runId: string; snapshot: TeamCanvasSnapshot; anchor: string | null;
    facts: TeamDraftFacts; chat: Awaited<ReturnType<UseChat['applicationDraftView']>>;
    teams: TeamSearchMeta[]; initial: Awaited<ReturnType<UseTeamBoundaries['teamCanvasView']>>;
    labels: { selectTool: string; panTool: string };
  };

  constructor(private readonly electron: UseElectron) { super(); }

  private async searchTeams(): Promise<TeamSearchMeta[]> {
    return this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('teams-runtime-store') ?? 'null')?.state?.teams ?? []);
  }

  async prepareRunSearch(before: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftFacts']>>, evidence: TeamSearchEvidence) {
    if (this.runSearch || chat.ui.composer !== '' || chat.ui.messages !== 0 || chat.ui.selection.selected.length !== 0
      || chat.ui.selection.searchOpen || chat.ui.selection.headers.filter(header => header.active).length !== 1) {
      throw new Error('Real Team search needs a restorable clean Agent draft');
    }
    const roster = before.rosters[1], agent = roster.agents.find(agent => agent.id === roster.defaultId && agent.kind === 'agent');
    const catalog = before.catalogs[1];
    if (!agent || catalog.sessions.length >= (evidence === 'team-role-session' || evidence === 'team-role-session-selection' ? 97 : 98)) throw new Error('A real Matcha leader and an unsaturated native session catalog are required');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('Team search locale is unavailable');
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      create: TeamDraftLabels; run: { taskLabel: string };
    };
    const common = JSON.parse(await readFile(join(repositoryRoot, 'src/i18n/locales', language, 'common.json'), 'utf8')) as { switchboard: { noSearchResults: string } };
    const leaderName = agent.name?.trim() || agent.id;
    const label = (pattern: string) => pattern.replace('{{runtimeName}}', 'Matcha Agent').replace('{{agentName}}', () => leaderName);
    const leader = { id: agent.id, name: leaderName, choice: label(labels.create.manualSelectAgentAriaLabel), remove: label(labels.create.manualRemoveAgentAriaLabel) };
    const panel = this.electron.page.locator('[data-workspace-pane="side"]');
    if (await this.electron.page.locator('[role="tab"][data-page-id]').count() !== 0) throw new Error('Do not replace existing workspace tabs during Team search');
    this.runSearch = { before, chat, teams: await this.searchTeams(), name: `e2e-run-search-${randomUUID()}`, evidence, leader,
      labels: { task: labels.run.taskLabel, empty: common.switchboard.noSearchResults }, originalPanelOpen: await panel.isVisible(), runs: [], observations: [] };
    await this.saveRunSearch();
    return { name: this.runSearch.name, leader };
  }

  async prepareTeamRunDelete() {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-run-delete' || !before || saved.runDelete || saved.pending) throw new Error('Prepare only the settled original two-Run Team for one Run deletion');
    const target = saved.runs.find(run => run.runId === before.runId)!, survivor = saved.runs.find(run => run.runId !== before.runId)!;
    const natives: TeamNodeDetailSnapshot[] = [];
    for (const run of [target, survivor]) {
      const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
        target: { kind: 'team-run', teamId: before.teamId, runId: run.runId }, input: { teamId: before.teamId, runId: run.runId, includeMessages: false },
      } });
      if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Both original native Run snapshots must be available before deletion');
      const native = reply.data.json as TeamNodeDetailSnapshot;
      if (native.run.runId !== run.runId || native.run.teamId !== before.teamId || native.run.status !== 'created' || native.lifecycle !== 'active' || native.startGate.status !== 'intake') throw new Error('Delete only an exact unstarted owned Run, not a pending execution');
      natives.push(native);
    }
    saved.runDelete = { anchor: before.anchor, target, targetNative: natives[0], survivor, survivorSnapshot: await this.readCanvasSnapshot(survivor.runId), survivorNative: natives[1] };
    saved.observations.push({ phase: 'run-delete-before', ...saved.runDelete });
    await this.saveRunSearch();
    return { selector: `button[title$=${JSON.stringify(survivor.runId)}]`, heading: saved.labels.task.replace('{{number}}', String(survivor.taskNumber).padStart(2, '0')) };
  }

  async observeTeamRunDelete(phase: 'confirmation' | 'survivor', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, deletion = saved.runDelete;
    if (saved.evidence !== 'team-run-delete' || !before || !deletion || phase === 'survivor' && deletion.outcome !== 'purged') throw new Error('Observe only the original owned Run deletion and its same-Team survivor');
    const runs = await this.readSearchRuns(), teams = await this.searchTeams(), own = teams.find(team => team.id === before.teamId)!;
    const survivorSnapshot = await this.readCanvasSnapshot(deletion.survivor.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: deletion.survivor.runId }, input: { teamId: before.teamId, runId: deletion.survivor.runId, includeMessages: false },
    } });
    const survivorNative = reply.ok && reply.data.ok && reply.data.status === 200 ? reply.data.json as TeamNodeDetailSnapshot : null;
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor), callsSinceAnchor = auditRecords.slice(0, index);
    const removed = phase === 'survivor', call = removed ? await this.readRunSearchCall(deletion.callId!) : null;
    const deletedTargetReads = call?.status === 'succeeded' && call.end !== null && call.detail.outcome === 'purged' ? callsSinceAnchor.filter(receipt => {
      const detail = receipt.detail as TeamSearchCall['detail'];
      return receipt.module === 'organization' && detail.teamId === before.teamId && detail.runId === deletion.target.runId
        && receipt.start >= call.start && receipt.end !== null && receipt.end >= call.end!
        && (receipt.command === 'team.designSnapshot' && receipt.status === 'rejected' && detail.outcome === 'rejected'
          || receipt.command === 'team.runSnapshot' && receipt.status === 'failed' && detail.outcome === 'unavailable'
            && isDeepStrictEqual(detail.creationFailure, { stage: 'loading_team', reason: 'run_missing' }));
    }) : [];
    const mutations = callsSinceAnchor.filter(receipt => !deletedTargetReads.includes(receipt) && (isTeamMutation(receipt, before.teamId)
      || ['team.runDelete', 'team.runCancel', 'team.approvalResolve'].includes(receipt.command) && (receipt.detail as { runId?: string }).runId === deletion.target.runId));
    const targetProjection = removed ? await this.electron.fetchHostApi({ path: '/api/team/public', method: 'POST', body: { teamId: before.teamId, runId: deletion.target.runId } }) : null;
    const view = await this.electron.page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0];
      const canvas = document.querySelector('[data-team-graph-canvas="true"]'), section = canvas?.closest('section');
      const stored = JSON.parse(localStorage.getItem('teams-runtime-store') ?? 'null')?.state;
      return { dialogs: dialogs.length, heading: section?.querySelector('header h1')?.textContent?.trim(), title: section?.querySelector('header h1')?.getAttribute('title'),
        nodes: Array.from(canvas?.querySelectorAll('[data-node-id]') ?? []).map(node => node.getAttribute('data-node-id')), alerts: section?.querySelectorAll('[role="alert"]').length ?? 0,
        confirmation: dialog ? { title: dialog.querySelector('h2')?.textContent, message: dialog.querySelector('p')?.textContent,
          buttons: Array.from(dialog.querySelectorAll('button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled'), focused: button === document.activeElement })) } : null,
        pendingDeletions: stored?.pendingDeletions ?? [], rows: Array.from(document.querySelectorAll('[data-testid="team-list-scroll-area"] button[title]')).filter(button => button.getAttribute('title')?.includes('\n'))
          .map(button => ({ title: button.getAttribute('title'), current: button.getAttribute('aria-current') })) };
    });
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8'));
    const common = JSON.parse(await readFile(join(repositoryRoot, 'src/i18n/locales', language, 'common.json'), 'utf8'));
    const targetLabel = saved.labels.task.replace('{{number}}', String(deletion.target.taskNumber).padStart(2, '0'));
    const survivorLabel = saved.labels.task.replace('{{number}}', String(deletion.survivor.taskNumber).padStart(2, '0'));
    const expectedFacts = structuredClone(before.facts), catalog = expectedFacts.catalogs[1] as { sessions: { endpointSessionId: string; sessionIdentity: unknown }[] };
    if (removed) catalog.sessions = catalog.sessions.filter(session => !deletion.target.sessions.some(binding => session.endpointSessionId === binding.endpointSessionId || isDeepStrictEqual(session.sessionIdentity, binding.sessionIdentity)));
    const expectedTeams = structuredClone(before.teams);
    if (removed) { const team = expectedTeams.find(team => team.id === before.teamId)!; team.activeRunId = deletion.survivor.runId; team.updatedAt = own.updatedAt; }
    const agrees = isDeepStrictEqual(survivorSnapshot, deletion.survivorSnapshot) && isDeepStrictEqual(survivorNative, deletion.survivorNative)
      && isDeepStrictEqual(runs, removed ? [deletion.survivor] : saved.runs) && isDeepStrictEqual(facts, expectedFacts) && isDeepStrictEqual(teams, expectedTeams)
      && view.dialogs === Number(!removed) && view.alerts === 0 && view.pendingDeletions.length === 0 && index >= 0
      && (removed ? call?.status === 'succeeded' && call.end !== null && call.detail.outcome === 'purged' && own.updatedAt >= call.start && own.updatedAt <= Date.now()
        && targetProjection?.ok === true && !targetProjection.data.ok && targetProjection.data.status === 404
        && isDeepStrictEqual(targetProjection.data.json, { success: false, error: 'Team public projection is unavailable' })
        && view.heading === survivorLabel && view.title === `${saved.name} / ${survivorLabel}` && isDeepStrictEqual(view.nodes, deletion.survivorSnapshot.graph.nodes.map(node => node.nodeId))
        && view.rows.some(row => row.title === `${survivorLabel}\n${deletion.survivor.runId}` && row.current === 'true') && !view.rows.some(row => row.title?.endsWith(`\n${deletion.target.runId}`))
        && mutations.length === 1 && mutations[0].callId === deletion.callId && chat.composer === '' && chat.messages === 0 && chat.route === before.chat.route
        : mutations.length === 0 && view.heading === targetLabel && view.confirmation !== null && view.confirmation.title === labels.run.delete
        && view.confirmation.message === labels.run.deleteConfirm.replace('{{name}}', targetLabel)
        && isDeepStrictEqual(view.confirmation.buttons.map(({ text, disabled }) => ({ text, disabled })), [{ text: common.actions.cancel, disabled: false }, { text: common.actions.delete, disabled: false }])
        && isDeepStrictEqual(chat, before.chat));
    saved.observations.push({ phase: `run-delete-${phase}`, at: Date.now(), survivorSnapshot, survivorNative, targetProjection, view, labels, common, teams, nativeRuns: runs, nativeFacts: facts, chat, call, auditRecords, callsSinceAnchor, deletedTargetReads, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Deleting one owned Run changed its other Run, Team, native sessions, confirmation or exact same-call evidence');
  }

  async prepareTeamYamlExport(calls: CallLog) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-graph-yaml-export' || !before || saved.yamlExport || saved.nodeEnd?.pending || saved.nodeEnd?.callIds.length !== 2 || !saved.edge?.createdVersion) throw new Error('Export only the settled owned Start to End graph');
    const snapshot = await this.readCanvasSnapshot(before.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || snapshot.graphVersion !== saved.edge.createdVersion || snapshot.graph.nodes.length !== 2 || snapshot.graph.edges.length !== 1) throw new Error('The exact connected graph and native snapshot must be available before export');
    saved.yamlExport = { anchor: await calls.auditHead('organization'), snapshot, nativeSnapshot: reply.data.json as TeamNodeDetailSnapshot,
      otherSnapshot: await this.readCanvasSnapshot(saved.runs.find(run => run.runId !== before.runId)!.runId), callIds: [], downloads: [] };
    saved.observations.push({ phase: 'yaml-export-before', ...structuredClone(saved.yamlExport) });
    await this.saveRunSearch();
  }

  armTeamYamlDownload() {
    if (this.yamlDownload) throw new Error('Wait for the original graph download; do not start another');
    this.yamlDownload = this.captureTeamYamlDownload().then(() => undefined, error => ({ error }));
  }

  async completeTeamYamlDownload() {
    if (!this.yamlDownload) throw new Error('Arm the original graph download before the menu click');
    const failure = await this.yamlDownload;
    this.yamlDownload = undefined;
    if (failure) throw failure.error;
  }

  private async captureTeamYamlDownload() {
    const saved = this.requireRunSearch(), before = this.canvasControls, exported = saved.yamlExport;
    if (!before || !exported || exported.downloads.length !== 0) throw new Error('Capture only one normal download from the prepared owned graph');
    const download = await this.electron.page.waitForEvent('download', { timeout: 15_000 });
    if (download.suggestedFilename() !== `${before.runId}.yaml`) throw new Error('The graph download filename does not identify its exact original Run');
    const directory = await mkdtemp(join(this.electron.outputDirectory, 'team-graph-yaml-')), path = join(directory, download.suggestedFilename());
    await download.saveAs(path);
    if (await download.failure() !== null) throw new Error('The normal graph YAML download failed');
    const bytes = await readFile(path), yaml = bytes.toString('utf8'), graph = exported.snapshot.graph;
    const expected = ['version: 2', ...(['graphId', 'workflowPlanId', 'runId', 'title'] as const).map(key => `${key}: ${JSON.stringify(graph[key])}`), 'nodes:',
      ...graph.nodes.flatMap(node => [`  - id: ${JSON.stringify(node.nodeId)}`, `    kind: ${node.kind}`, `    title: ${JSON.stringify(node.title)}`,
        `    reworkLimits: ${JSON.stringify(node.reworkLimits)}`, `    isControl: ${node.kind === 'end'}`]), 'edges:',
      ...graph.edges.flatMap(value => {
        const edge = value as { edgeId: string; sourceNodeId: string; sourcePort: string; targetNodeId: string; targetPort: string; action: string; payload: { includeUpstreamResult: boolean } };
        return [`  - id: ${JSON.stringify(edge.edgeId)}`, `    from: ${JSON.stringify(edge.sourceNodeId)}`, `    sourcePort: ${JSON.stringify(edge.sourcePort)}`,
          `    to: ${JSON.stringify(edge.targetNodeId)}`, `    targetPort: ${JSON.stringify(edge.targetPort)}`, `    action: ${edge.action}`, `    includeUpstreamResult: ${edge.payload.includeUpstreamResult}`];
      }), ''].join('\n');
    exported.downloads.push({ filename: download.suggestedFilename(), path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), yaml });
    await this.saveRunSearch();
    if (yaml !== expected || !bytes.equals(Buffer.from(expected, 'utf8'))) throw new Error('The downloaded graph YAML does not exactly preserve the original graph identity, UTF-8 titles, control nodes and connection');
  }

  async observeTeamYamlExport(calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, exported = saved.yamlExport;
    if (!before || !exported || exported.downloads.length !== 1) throw new Error('Verify only the same prepared graph and its one original download');
    const snapshot = await this.readCanvasSnapshot(before.runId), otherSnapshot = await this.readCanvasSnapshot(saved.runs.find(run => run.runId !== before.runId)!.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const nativeSnapshot = reply.ok && reply.data.ok && reply.data.status === 200 ? reply.data.json : null;
    const auditRecords = (await calls.auditSince('organization', exported.anchor)).flatMap(page => page.items);
    const index = exported.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === exported.anchor), callsSinceAnchor = auditRecords.slice(0, index);
    const exportCalls = callsSinceAnchor.filter(call => call.command === 'team.graphExportYaml' && (call.detail as { runId?: string }).runId === before.runId);
    const records: TeamSearchCall[] = [];
    for (const call of exportCalls) records.push(await this.readRunSearchCall(call.callId));
    exported.callIds = records.map(call => call.callId);
    const mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const view = await this.electron.page.evaluate(() => ({ dialogs: document.querySelectorAll('[role="dialog"]').length,
      menus: document.querySelectorAll('[role="menu"]').length, alerts: document.querySelector('[data-team-graph-canvas="true"]')?.closest('section')?.querySelectorAll('[role="alert"]').length ?? 0 }));
    const agrees = records.length === 1 && records[0].module === 'organization' && records[0].status === 'succeeded' && records[0].end !== null && records[0].detail.outcome === 'read'
      && isDeepStrictEqual(snapshot, exported.snapshot) && isDeepStrictEqual(nativeSnapshot, exported.nativeSnapshot) && isDeepStrictEqual(otherSnapshot, exported.otherSnapshot)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && mutations.length === 0 && view.dialogs === 0 && view.menus === 0 && view.alerts === 0 && canvas.ready && canvas.heading === before.initial.heading
      && isDeepStrictEqual(canvas.nodes.map(node => node.id).sort(), snapshot.graph.nodes.map(node => node.nodeId).sort());
    saved.observations.push({ phase: 'yaml-export-downloaded', at: Date.now(), snapshot, nativeSnapshot, otherSnapshot, teams, nativeRuns: runs, nativeFacts: facts, chat, canvas, view,
      auditRecords, callsSinceAnchor, exportCalls: records, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-graph-yaml-export-downloaded.png'), timeout: 5_000 });
    if (!agrees) throw new Error('The original YAML export Call, complete graph, native attempts, other Run or Team facts changed during download');
  }

  private async readNativeRunSnapshot(runId: string): Promise<TeamNodeDetailSnapshot> {
    const saved = this.requireRunSearch(), before = this.canvasControls!;
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId }, input: { teamId: before.teamId, runId, includeMessages: false },
    } });
    const native = reply.ok && reply.data.ok && reply.data.status === 200 ? reply.data.json as TeamNodeDetailSnapshot : null;
    if (!native || native.run.teamId !== before.teamId || native.run.runId !== runId) throw new Error('The exact owned native Run snapshot must be available');
    return native;
  }

  async prepareTeamYamlImport() {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-graph-yaml-import' || !before || saved.yamlImport || saved.pending) throw new Error('Prepare only a settled owned unstarted graph for YAML import');
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId);
    if (!isDeepStrictEqual(snapshot, before.snapshot) || snapshot.graph.nodes.length !== 1 || snapshot.graph.nodes[0].kind !== 'start'
      || snapshot.graph.edges.length !== 0 || nativeSnapshot.events.length !== 0 || nativeSnapshot.run.status !== 'created' || nativeSnapshot.startGate.status !== 'intake') throw new Error('Import only into the original empty manual Start graph');
    const other = saved.runs.find(run => run.runId !== before.runId)!, nodeId = `e2e-import-end:${randomUUID()}`, edgeId = `e2e-import-edge:${randomUUID()}`;
    const title = `E2E 导入结束 🍵 ${saved.name}`, graph = snapshot.graph;
    const header = ['version: 2', ...(['graphId', 'workflowPlanId', 'runId', 'title'] as const).map(key => `${key}: ${JSON.stringify(graph[key])}`), 'nodes:'];
    const start = [`  - id: ${JSON.stringify(graph.nodes[0].nodeId)}`, '    kind: start', `    title: ${JSON.stringify(graph.nodes[0].title)}`, '    reworkLimits: {}', '    isControl: false'];
    const imported = [...header, ...start, `  - id: ${JSON.stringify(nodeId)}`, '    kind: end', `    title: ${JSON.stringify(title)}`, '    reworkLimits: {}', '    isControl: true', 'edges:',
      `  - id: ${JSON.stringify(edgeId)}`, '    from: "start"', '    sourcePort: "completed"', `    to: ${JSON.stringify(nodeId)}`, '    targetPort: "input"', '    action: finish', '    includeUpstreamResult: true', ''].join('\n');
    const files: TeamYamlInput[] = [];
    for (const [phase, yaml] of [['import', imported], ['restore', [...header, ...start, 'edges:', ''].join('\n')]] as const) {
      const directory = await mkdtemp(join(this.electron.outputDirectory, 'team-graph-yaml-input-')), path = join(directory, `${phase}-${before.runId}.yaml`);
      const bytes = Buffer.from(yaml, 'utf8');
      await writeFile(path, bytes, { flag: 'wx' });
      files.push({ phase, path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), yaml });
    }
    saved.yamlImport = { snapshot, nativeSnapshot, otherSnapshot: await this.readCanvasSnapshot(other.runId), otherNative: await this.readNativeRunSnapshot(other.runId), nodeId, edgeId, title, files, callIds: [] };
    saved.observations.push({ phase: 'yaml-import-before', at: Date.now(), ...structuredClone(saved.yamlImport) });
    await this.saveRunSearch();
  }

  async armTeamYamlImport(phase: 'import' | 'restore', calls: CallLog) {
    const saved = this.requireRunSearch(), imported = saved.yamlImport;
    if (!imported || imported.pending || saved.pending || this.yamlFileChoice || imported.callIds.length !== (phase === 'import' ? 0 : 1)) throw new Error('Reconcile the original YAML import before choosing another file');
    const file = imported.files.find(file => file.phase === phase)!, bytes = await readFile(file.path);
    if (bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error('The exact owned YAML input changed before selection');
    imported.pending = { phase, anchor: await calls.auditHead('organization'), armedAt: Date.now() };
    await this.saveRunSearch();
    this.armTeamYamlChoice(file, 'yaml-import-file-choice');
  }

  private armTeamYamlChoice(file: TeamYamlInput | TeamYamlRejectionInput, phase: 'yaml-import-file-choice' | 'yaml-rejection-file-choice') {
    const saved = this.requireRunSearch();
    this.yamlFileChoice = this.electron.page.waitForEvent('filechooser', { timeout: 15_000 }).then(async chooser => {
      if (chooser.isMultiple()) throw new Error('The normal graph import must select only one owned YAML file');
      const openedAt = Date.now();
      await chooser.setFiles(file.path);
      saved.observations.push({ ...file, phase, operation: file.phase, openedAt, at: Date.now() });
      await this.saveRunSearch();
    }).then(() => undefined, error => ({ error }));
  }

  async completeTeamYamlChoice() {
    if (!this.yamlFileChoice) throw new Error('Observe the original file chooser before importing');
    const failure = await this.yamlFileChoice;
    this.yamlFileChoice = undefined;
    if (failure) throw failure.error;
  }

  async reconcileTeamYamlImport(calls: CallLog) {
    const saved = this.requireRunSearch(), imported = saved.yamlImport, pending = imported?.pending, before = this.canvasControls;
    if (!pending) return;
    if (!imported || !before) throw new Error('The original YAML import baseline is missing');
    const deadline = Date.now() + 35_000;
    for (;;) {
      const auditRecords = (await calls.auditSince('organization', pending.anchor)).flatMap(page => page.items);
      const index = pending.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === pending.anchor);
      if (index < 0) throw new Error('The original YAML import anchor is missing; do not resend');
      const callsSinceAnchor = auditRecords.slice(0, index), candidates = callsSinceAnchor.filter(call => call.command === 'team.graphImportYaml' && (call.detail as { runId?: string }).runId === before.runId);
      if (candidates.length > 1) throw new Error('More than one Call matches the original YAML file selection; do not guess');
      if (candidates.length === 1) {
        const call = await this.readRunSearchCall(candidates[0].callId);
        if (pending.callId && pending.callId !== call.callId) throw new Error('The original YAML import Call changed');
        pending.callId = call.callId;
        saved.observations.push({ phase: 'yaml-import-call', operation: pending.phase, anchor: pending.anchor, armedAt: pending.armedAt, call, auditRecords, callsSinceAnchor });
        await this.saveRunSearch();
        if (['failed', 'rejected', 'cancelled', 'unknown'].includes(call.status)) throw new Error('The original YAML import failed or is unknown; do not resend or delete its Run');
        if (call.status === 'succeeded' && call.end !== null) {
          if (call.command !== 'team.graphImportYaml' || call.module !== 'organization' || call.detail.teamId !== before.teamId || call.detail.runId !== before.runId || call.detail.outcome !== 'command_committed') throw new Error('The original YAML import lacks its exact committed native receipt');
          imported.callIds.push(call.callId);
          imported.pending = undefined;
          await this.saveRunSearch();
          return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The original YAML import remains unconfirmed; do not resend');
      await delay(150);
    }
  }

  async observeTeamYamlImport(phase: 'imported' | 'restored', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), imported = saved.yamlImport, before = this.canvasControls;
    if (!imported || !before || imported.pending || imported.callIds.length !== (phase === 'imported' ? 1 : 2)) throw new Error('Observe only the exact settled YAML import');
    const snapshot = await this.readCanvasSnapshot(before.runId), native = await this.readNativeRunSnapshot(before.runId), other = saved.runs.find(run => run.runId !== before.runId)!;
    const otherSnapshot = await this.readCanvasSnapshot(other.runId), otherNative = await this.readNativeRunSnapshot(other.runId);
    const expected = structuredClone(imported.snapshot), count = imported.callIds.length;
    if (phase === 'imported') {
      expected.graph.nodes.push({ nodeId: imported.nodeId, kind: 'end', title: imported.title, config: {}, reworkLimits: {}, status: 'pending',
        ...{ roleId: null, taskId: null, sourcePorts: [], targetPorts: ['input'], sourcePortActions: {}, statusReason: null } });
      expected.graph.edges.push({ edgeId: imported.edgeId, sourceNodeId: 'start', sourcePort: 'completed', targetNodeId: imported.nodeId, targetPort: 'input', action: 'finish', payload: { includeUpstreamResult: true }, status: 'waiting', dependency: null });
    }
    const expectedNative = structuredClone(imported.nativeSnapshot), callRows = saved.observations.filter((row): row is { phase: string; call: TeamSearchCall } => Boolean(row && typeof row === 'object' && 'phase' in row && row.phase === 'yaml-import-call' && 'call' in row))
      .filter(row => row.call.status === 'succeeded' && row.call.end !== null);
    let callsMatch = true;
    for (let index = 0; index < count; index++) {
      const call = callRows.find(row => row.call.callId === imported.callIds[index])!.call, revision = index + 1, event = native.events[index];
      const candidate = `team-event-${before.runId}-${call.detail.commandId}-${revision}`;
      callsMatch &&= event !== undefined && call.end !== null && event.createdAt >= call.start && event.createdAt <= call.end;
      if (event) expectedNative.events.push({ eventId: Buffer.byteLength(candidate) <= 128 ? candidate : `team-event-command:${revision}:${createHash('sha256').update(candidate).digest('hex')}`,
        runId: before.runId, revision, type: 'graph_replaced', payload: {}, createdAt: event.createdAt });
    }
    const call = callRows.find(row => row.call.callId === imported.callIds[count - 1])!.call, createdAt = native.events[count - 1]?.createdAt;
    const namespace = createHash('sha256').update(call.detail.commandId!).digest('hex');
    const nativeGraph = structuredClone(expected.graph);
    nativeGraph.edges = nativeGraph.edges.map(value => {
      const edge = value as { edgeId: string; sourceNodeId: string; sourcePort: string; targetNodeId: string; targetPort: string; action: string; payload: unknown; status: string };
      return { edgeId: edge.edgeId, sourceNodeId: edge.sourceNodeId, sourcePort: edge.sourcePort, targetNodeId: edge.targetNodeId, targetPort: edge.targetPort, action: edge.action, payload: edge.payload, status: edge.status };
    });
    expectedNative.graph = nativeGraph;
    expectedNative.nodeExecutions = expected.graph.nodes.map(node => ({ runId: before.runId, nodeId: node.nodeId, attemptId: `${node.nodeId}:attempt:1`,
      nodeExecutionId: `replace:${namespace}:${createHash('sha256').update(node.nodeId).digest('hex').slice(0, 32)}:1`, attemptNumber: 1, batchId: 1, currentAttempt: true,
      reason: 'initial', status: node.kind === 'start' ? 'ready' : 'pending', createdAt, updatedAt: createdAt, outputSummary: null } as TeamNodeAttempt)).sort((left, right) => left.nodeId.localeCompare(right.nodeId));
    expectedNative.nextEventCursor = count + 1;
    expectedNative.diagnostics.counts.attempts = expected.graph.nodes.length; expectedNative.diagnostics.counts.events = count;
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor), callsSinceAnchor = auditRecords.slice(0, index);
    const mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId) || call.command === 'team.graphImportYaml' && (call.detail as { runId?: string }).runId === before.runId);
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const view = await this.electron.page.evaluate(() => {
      const input = document.querySelector<HTMLInputElement>('input[type="file"][accept*=".yaml"]');
      return { dialogs: document.querySelectorAll('[role="dialog"]').length, menus: document.querySelectorAll('[role="menu"]').length,
        alerts: document.querySelector('[data-team-graph-canvas="true"]')?.closest('section')?.querySelectorAll('[role="alert"]').length ?? 0, inputValue: input?.value, fileCount: input?.files?.length };
    });
    const agrees = callsMatch && isDeepStrictEqual({ ...snapshot, graphVersion: imported.snapshot.graphVersion }, expected)
      && (phase === 'imported' ? snapshot.graphVersion !== imported.snapshot.graphVersion : snapshot.graphVersion === imported.snapshot.graphVersion)
      && isDeepStrictEqual(native, expectedNative) && isDeepStrictEqual(otherSnapshot, imported.otherSnapshot) && isDeepStrictEqual(otherNative, imported.otherNative)
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && canvas.ready && canvas.heading === before.initial.heading && isDeepStrictEqual(canvas.nodes.map(node => node.id).sort(), expected.graph.nodes.map(node => node.nodeId).sort())
      && index >= 0 && mutations.length === count && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...imported.callIds].sort())
      && isDeepStrictEqual(view, { dialogs: 0, menus: 0, alerts: 0, inputValue: '', fileCount: 0 });
    saved.observations.push({ phase: `yaml-import-${phase}`, at: Date.now(), snapshot, nativeSnapshot: native, otherSnapshot, otherNative, teams, nativeRuns: runs, nativeFacts: facts, chat, canvas, view, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The imported YAML definition, replacement attempts, original events, other Run or restored facts disagree');
  }

  async prepareTeamYamlRejection() {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-graph-yaml-rejection' || !before || saved.pending || saved.yamlRejection || this.yamlFileChoice) throw new Error('Prepare only the settled owned Run for rejected YAML selections');
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId), other = saved.runs.find(run => run.runId !== before.runId)!;
    if (!isDeepStrictEqual(snapshot, before.snapshot) || nativeSnapshot.events.length || nativeSnapshot.startGate.status !== 'intake') throw new Error('Rejected YAML must preserve the original unstarted Start graph');
    const otherSnapshot = await this.readCanvasSnapshot(other.runId), otherNative = await this.readNativeRunSnapshot(other.runId);
    const files: TeamYamlRejectionInput[] = [];
    for (const phase of ['unsupported', 'foreign'] as const) {
      const graph = (phase === 'foreign' ? otherSnapshot : snapshot).graph, start = graph.nodes[0];
      const yaml = [`version: ${phase === 'unsupported' ? 999 : 2}`, ...(['graphId', 'workflowPlanId', 'runId', 'title'] as const).map(key => `${key}: ${JSON.stringify(graph[key])}`),
        'nodes:', `  - id: ${JSON.stringify(start.nodeId)}`, '    kind: start', `    title: ${JSON.stringify(start.title)}`, '    reworkLimits: {}', '    isControl: false', 'edges:', ''].join('\n');
      const directory = await mkdtemp(join(this.electron.outputDirectory, 'team-graph-yaml-rejected-')), path = join(directory, `${phase}-${before.runId}.yaml`), bytes = Buffer.from(yaml, 'utf8');
      await writeFile(path, bytes, { flag: 'wx' });
      files.push({ phase, path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), yaml });
    }
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as { design: { actionFailed: string } };
    const error = 'Team runtime request is invalid';
    const pageAlertsBefore = await this.electron.page.getByRole('alert').allTextContents();
    saved.yamlRejection = { snapshot, nativeSnapshot, otherSnapshot, otherNative, files, settled: [], callIds: [], error, toast: labels.design.actionFailed.replace('{{error}}', error), pageAlertsBefore };
    saved.observations.push({ phase: 'yaml-rejection-before', at: Date.now(), ...structuredClone(saved.yamlRejection) });
    await this.saveRunSearch();
  }

  async armTeamYamlRejection(phase: 'unsupported' | 'foreign', calls: CallLog) {
    const saved = this.requireRunSearch(), rejected = saved.yamlRejection;
    if (!rejected || rejected.pending || saved.pending || this.yamlFileChoice || rejected.settled.length !== (phase === 'unsupported' ? 0 : 1)) throw new Error('Confirm the original rejected selection before choosing another file');
    const file = rejected.files.find(file => file.phase === phase)!, bytes = await readFile(file.path);
    if (bytes.length !== file.bytes || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error('The original rejected YAML input changed');
    rejected.pending = { phase, anchor: await calls.auditHead('organization'), armedAt: Date.now() };
    await this.saveRunSearch();
    this.armTeamYamlChoice(file, 'yaml-rejection-file-choice');
  }

  async reconcileTeamYamlRejection(calls: CallLog) {
    const saved = this.requireRunSearch(), rejected = saved.yamlRejection, pending = rejected?.pending, before = this.canvasControls;
    if (!pending) return;
    if (!rejected || !before) throw new Error('The original rejected YAML baseline is unavailable');
    const hash = (text: string) => { let value = 2166136261; for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619); return (value >>> 0).toString(16).padStart(8, '0'); };
    const deadline = Date.now() + 15_000;
    for (;;) {
      const rendererLog = await readFile(join(this.electron.outputDirectory, 'electron.log'), 'utf8');
      const renderer: TeamYamlTrace[] = rendererLog.split('\n').flatMap((line, index) => line.includes('"source":"renderer"') && line.includes('"operationId":"team.graphImportYaml"')
        ? [{ line: index + 1, sha256: createHash('sha256').update(line).digest('hex'), record: JSON.parse(line.slice(line.indexOf('{'))) as TeamYamlTrace['record'] }] : []);
      const requests = renderer.filter(row => row.record.stage === 'renderer.team.runtime.request' && row.record.at >= pending.armedAt && row.record.runId?.hash === hash(before.runId));
      if (requests.length > 1) throw new Error('More than one request matches the original rejected YAML selection; do not resend');
      if (requests.length === 1) {
        const request = requests[0], traceId = request.record.traceId!, traceIdHash = createHash('sha256').update(traceId).digest('hex').slice(0, 16);
        const rawLog = join(this.electron.profileRoot, 'user-data', 'logs', `matchaclaw-${new Date(request.record.at).toISOString().slice(0, 10)}.log`);
        const main: TeamYamlTrace[] = (await readFile(rawLog, 'utf8')).split('\n').flatMap((line, index) => line.includes(`"traceIdHash":"${traceIdHash}"`)
          ? [{ line: index + 1, sha256: createHash('sha256').update(line).digest('hex'), record: JSON.parse(line.slice(line.indexOf('{'))) as TeamYamlTrace['record'] }] : []);
        const replies = main.filter(row => row.record.stage === 'electron.team.runtime.transport.response'), errors = renderer.filter(row => row.record.traceId === traceId && row.record.stage === 'renderer.team.runtime.error');
        if (replies.length && errors.length) {
          const auditRecords = (await calls.auditSince('organization', pending.anchor)).flatMap(page => page.items);
          const index = pending.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === pending.anchor), callsSinceAnchor = auditRecords.slice(0, index);
          const candidates = callsSinceAnchor.filter(call => call.command === 'team.graphImportYaml' && (call.detail as { runId?: string }).runId === before.runId);
          if (candidates.length !== 1 || pending.callId && pending.callId !== candidates[0].callId) throw new Error('The original rejected YAML must have one exact native Call; do not guess or resend');
          const call = await this.readRunSearchCall(candidates[0].callId);
          pending.callId = call.callId;
          const agrees = replies.length === 1 && replies[0].record.status === 400 && errors.length === 1 && errors[0].record.error?.message.hash === hash(rejected.error)
            && main.filter(row => row.record.stage === 'electron.team.runtime.transport.request').length === 1
            && main.filter(row => row.record.stage === 'electron.team.runtime.response' && row.record.status === 400).length === 1
            && !main.some(row => row.record.stage === 'electron.team.runtime.request-invalid' || row.record.stage === 'electron.team.runtime.failure')
            && call.module === 'organization' && call.command === 'team.graphImportYaml' && call.status === 'rejected' && call.end !== null
            && call.detail.runId === before.runId && call.detail.teamId === null && call.detail.commandId === null && call.detail.outcome === 'rejected'
            && request.record.at <= call.start && call.end <= replies[0].record.at
            && index >= 0 && !callsSinceAnchor.some(row => row.callId !== call.callId && (row.command === 'team.graphImportYaml' || isTeamMutation(row, before.teamId)));
          saved.observations.push({ phase: 'yaml-rejection-response', operation: pending.phase, anchor: pending.anchor, armedAt: pending.armedAt, at: Date.now(), traceId, traceIdHash, call,
            renderer: renderer.filter(row => row.record.traceId === traceId), main, rawLog, auditRecords, callsSinceAnchor, agrees });
          await this.saveRunSearch();
          if (!agrees) throw new Error('The original YAML selection did not receive its exact native rejected Call; do not resend or delete');
          rejected.settled.push(pending.phase); rejected.callIds.push(call.callId); rejected.pending = undefined;
          await this.saveRunSearch();
          return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The original YAML rejection remains unconfirmed; do not resend or delete');
      await delay(100);
    }
  }

  async observeTeamYamlRejection(phase: 'unsupported' | 'foreign' | 'refreshed', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), rejected = saved.yamlRejection, before = this.canvasControls;
    if (!rejected || !before || rejected.pending || rejected.settled.length !== (phase === 'unsupported' ? 1 : 2)) throw new Error('Observe only confirmed original rejected YAML selections');
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId), other = saved.runs.find(run => run.runId !== before.runId)!;
    const otherSnapshot = await this.readCanvasSnapshot(other.runId), otherNative = await this.readNativeRunSnapshot(other.runId);
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const view = await this.electron.page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => {
      const section = canvas.closest('section')!, input = section.querySelector<HTMLInputElement>('input[type="file"][accept*=".yaml"]');
      return { dialogs: document.querySelectorAll('[role="dialog"]').length, menus: document.querySelectorAll('[role="menu"]').length,
        alerts: Array.from(section.querySelectorAll('[role="alert"]')).map(alert => alert.textContent), pageAlerts: Array.from(document.querySelectorAll('[role="alert"]')).map(alert => alert.textContent), inputValue: input?.value, fileCount: input?.files?.length,
        toasts: Array.from(document.querySelectorAll('li[data-sonner-toast][data-type="error"][data-visible="true"][data-removed="false"] [data-title]')).map(toast => toast.textContent) };
    });
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items), index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), importCalls = callsSinceAnchor.filter(call => call.command === 'team.graphImportYaml' && (call.detail as { runId?: string }).runId === before.runId);
    const mutations = callsSinceAnchor.filter(call => !rejected.callIds.includes(call.callId) && (call.command === 'team.graphImportYaml' || isTeamMutation(call, before.teamId)));
    const agrees = isDeepStrictEqual(snapshot, rejected.snapshot) && isDeepStrictEqual(nativeSnapshot, rejected.nativeSnapshot) && isDeepStrictEqual(otherSnapshot, rejected.otherSnapshot)
      && isDeepStrictEqual(otherNative, rejected.otherNative) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && canvas.ready && canvas.heading === before.initial.heading && isDeepStrictEqual(canvas.nodes.map(node => node.id), before.initial.nodes.map(node => node.id))
      && view.dialogs === 0 && view.menus === 0 && view.inputValue === '' && view.fileCount === 0 && isDeepStrictEqual(view.alerts, phase === 'refreshed' ? [] : [rejected.error])
      && (phase !== 'refreshed' || isDeepStrictEqual(view.pageAlerts, rejected.pageAlertsBefore))
      && (phase === 'refreshed' || view.toasts.includes(rejected.toast)) && index >= 0 && mutations.length === 0
      && importCalls.length === rejected.callIds.length && isDeepStrictEqual(importCalls.map(call => call.callId).sort(), [...rejected.callIds].sort())
      && importCalls.every(call => call.status === 'rejected' && call.end !== null && (call.detail as { outcome?: string }).outcome === 'rejected');
    saved.observations.push({ phase: `yaml-rejection-${phase}`, at: Date.now(), snapshot, nativeSnapshot, otherSnapshot, otherNative, teams, nativeRuns: runs, nativeFacts: facts, chat, canvas, view, auditRecords, callsSinceAnchor, importCalls, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Rejected YAML, exact user feedback, original attempts, other Run or refreshed graph facts disagree');
  }

  async prepareTeamAssignmentDraft() {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-assignment-draft' || !before || saved.assignmentDraft || saved.pending) throw new Error('Prepare only the settled owned assignment draft');
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId);
    const roles = (snapshot as TeamCanvasSnapshot & { roles: { roleId: string; sessionRef: string; agentId: string; endpointSessionId: string }[] }).roles;
    const binding = saved.runs.find(run => run.runId === before.runId)!.sessions[0];
    if (!isDeepStrictEqual(snapshot, before.snapshot) || roles.length !== 1 || roles[0].roleId !== 'leader' || roles[0].sessionRef !== 'rs0'
      || roles[0].agentId !== saved.leader.id || roles[0].endpointSessionId !== binding.endpointSessionId || nativeSnapshot.events.length || nativeSnapshot.startGate.status !== 'intake') throw new Error('Assignment drafts require the exact original single default role session');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as TeamAssignmentLabels;
    const other = saved.runs.find(run => run.runId !== before.runId)!;
    saved.assignmentDraft = { labels, roleLabel: `${saved.leader.name} · Matcha Agent`, title: 'E2E 未保存分工 🍵',
      prompt: '  请核对茶室清单 🍵\n保留第二行与结尾空格  \n', artifact: '  tea-report.md  ', nativeSnapshot,
      otherSnapshot: await this.readCanvasSnapshot(other.runId), otherNative: await this.readNativeRunSnapshot(other.runId) };
    saved.observations.push({ phase: 'assignment-draft-before', ...structuredClone(saved.assignmentDraft) });
    await this.saveRunSearch();
  }

  async observeTeamAssignmentDraft(kind: 'work' | 'review', phase: 'opened' | 'edited' | 'expanded' | 'collapsed' | 'invalid-role' | 'rejected-save' | 'role-restored' | 'cancelled' | 'fresh' | 'escaped', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, draft = saved.assignmentDraft;
    if (!before || !draft || saved.pending) throw new Error('Assignment observation requires the exact original owned baseline');
    const text = draft.labels.run.graphCanvas;
    const view = await this.teamAssignmentView();
    const closed = phase === 'cancelled' || phase === 'escaped', edited = !['opened', 'fresh', 'cancelled', 'escaped'].includes(phase), invalid = phase === 'invalid-role' || phase === 'rejected-save', expanded = phase === 'expanded';
    const expectedRole = { value: invalid ? '' : 'leader', label: kind === 'work' ? text.workMember : text.reviewMember, invalid: String(phase === 'rejected-save'), disabled: false,
      options: [{ value: '', text: text.selectRole, disabled: false }, { value: 'leader', text: draft.roleLabel, disabled: false }] };
    const expectedSession = invalid ? null : { value: 'rs0', label: text.sessionRef, invalid: 'false', disabled: false,
      options: [{ value: '', text: text.selectSession, disabled: false }, { value: 'rs0', text: text.defaultSession, disabled: false }] };
    const expectedEditor = closed ? null : { heading: text.nodeKindLabels[kind], title: edited ? draft.title : text.nodeKindLabels[kind],
      tabs: [{ text: draft.labels.workspace.config, selected: 'true' }], role: expectedRole, session: expectedSession,
      prompt: edited ? draft.prompt : text.nodeKindLabels[kind], promptLabel: kind === 'work' ? text.workPrompt : text.reviewPrompt, promptReadOnly: false,
      promptExpanded: String(expanded), promptToggle: expanded ? text.collapsePrompt : text.expandPrompt,
      output: kind === 'work' ? { open: edited, summary: text.optionalOutput, label: text.outputArtifactKind, value: edited ? draft.artifact : '' } : null,
      alerts: phase === 'rejected-save' ? [text.roleBindingRequired] : [], busy: 'false', containsFocus: true,
      footer: [{ text: text.cancelNode, disabled: false }, { text: text.saveNode, disabled: false }] };
    const editor = view.editor ? Object.fromEntries(Object.entries(view.editor).filter(([key]) => key !== 'promptMinHeight' && key !== 'viewportHeight')) : null;
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId), other = saved.runs.find(run => run.runId !== before.runId)!;
    const otherSnapshot = await this.readCanvasSnapshot(other.runId), otherNative = await this.readNativeRunSnapshot(other.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items), index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const agrees = view.dialogs === Number(!closed) && isDeepStrictEqual(editor, expectedEditor)
      && (closed || view.editor!.promptMinHeight! >= (expanded ? view.editor!.viewportHeight * 0.48 - 1 : 174))
      && isDeepStrictEqual(snapshot, before.snapshot) && isDeepStrictEqual(nativeSnapshot, draft.nativeSnapshot) && isDeepStrictEqual(otherSnapshot, draft.otherSnapshot) && isDeepStrictEqual(otherNative, draft.otherNative)
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat) && index >= 0 && mutations.length === 0;
    saved.observations.push({ phase: `assignment-draft-${kind}-${phase}`, view, snapshot, nativeSnapshot, otherSnapshot, otherNative, teams, nativeRuns: runs, nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'expanded' || phase === 'rejected-save' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-assignment-draft-${kind}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Assignment draft fields, exact role/session, validation, discard or complete original native facts disagree');
  }

  private async teamAssignmentView() {
    return this.electron.page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0], panel = dialog?.querySelector('[role="tabpanel"][data-state="active"]');
      const selects = panel?.querySelectorAll('select'), prompt = panel?.querySelector('textarea'), output = panel?.querySelector('details');
      const labelFor = (field: Element | undefined | null) => field ? Array.from(panel?.querySelectorAll('label') ?? []).find(label => label.htmlFor === field.id)?.textContent?.trim() : undefined;
      const select = (field: HTMLSelectElement | undefined) => field ? { value: field.value, label: labelFor(field), invalid: field.getAttribute('aria-invalid'), disabled: field.disabled,
        options: Array.from(field.options).map(option => ({ value: option.value, text: option.text, disabled: option.disabled })) } : null;
      const toggle = Array.from(panel?.querySelectorAll<HTMLButtonElement>('button[aria-expanded]') ?? []).find(button => button.hasAttribute('aria-controls'));
      return { dialogs: dialogs.length, editor: dialog ? { heading: dialog.querySelector('h2')?.textContent,
        title: panel?.querySelector<HTMLInputElement>('input')?.value, tabs: Array.from(dialog.querySelectorAll('[role="tab"]')).map(tab => ({ text: tab.textContent, selected: tab.getAttribute('aria-selected') })),
        role: select(selects?.[0]), session: select(selects?.[1]), prompt: prompt?.value, promptLabel: labelFor(prompt), promptReadOnly: prompt?.readOnly,
        promptExpanded: toggle?.getAttribute('aria-expanded'), promptToggle: toggle?.textContent?.trim(), promptMinHeight: prompt ? parseFloat(getComputedStyle(prompt).minHeight) : null,
        viewportHeight: innerHeight, output: output ? { open: output.open, summary: output.querySelector('summary')?.textContent?.trim(), label: output.querySelector('label')?.textContent?.trim(), value: output.querySelector<HTMLInputElement>('input')?.value } : null,
        alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map(alert => alert.textContent?.trim()), busy: dialog.getAttribute('aria-busy'), containsFocus: dialog.contains(document.activeElement),
        footer: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })) } : null };
    });
  }

  async prepareTeamAssignmentLifecycle() {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (!['team-assignment-lifecycle', 'team-assignment-details', 'team-role-session', 'team-role-session-selection'].includes(saved.evidence) || !before || saved.assignmentLifecycle || saved.pending) throw new Error('Prepare only the settled owned assignment lifecycle');
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId);
    const roles = (snapshot as TeamCanvasSnapshot & { roles: { roleId: string; sessionRef: string; agentId: string; endpointSessionId: string }[] }).roles;
    const binding = saved.runs.find(run => run.runId === before.runId)!.sessions[0], other = saved.runs.find(run => run.runId !== before.runId)!;
    if (!isDeepStrictEqual(snapshot, before.snapshot) || snapshot.graph.nodes.length !== 1 || snapshot.graph.nodes[0].kind !== 'start' || snapshot.graph.edges.length
      || roles.length !== 1 || roles[0].roleId !== 'leader' || roles[0].sessionRef !== 'rs0' || roles[0].agentId !== saved.leader.id || roles[0].endpointSessionId !== binding.endpointSessionId
      || nativeSnapshot.events.length || nativeSnapshot.run.status !== 'created' || nativeSnapshot.startGate.status !== 'intake') throw new Error('Assignment saving requires the exact original manual Start and single default role session');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as TeamAssignmentLabels;
    saved.assignmentLifecycle = { labels, roleLabel: `${saved.leader.name} · Matcha Agent`, nativeSnapshot,
      otherSnapshot: await this.readCanvasSnapshot(other.runId), otherNative: await this.readNativeRunSnapshot(other.runId), callIds: [],
      nodes: { work: { title: 'E2E 工作分工 🍵', prompt: '  请整理茶室清单 🍵\n保留第二行与结尾空格  \n', editedTitle: 'E2E 工作已编辑 🍵', editedPrompt: '  工作正文已修改 🍵\n第二版仍保留空格  \n', artifact: '  tea-report.md  ', selector: '' },
        review: { title: 'E2E 审核分工 🍵', prompt: '  请审核茶室清单 🍵\n保留审核结尾空格  \n', editedTitle: 'E2E 审核已编辑 🍵', editedPrompt: '  审核正文已修改 🍵\n第二版审核空格  \n', artifact: '', selector: '' } } };
    saved.observations.push({ phase: 'assignment-lifecycle-before', ...structuredClone(saved.assignmentLifecycle) });
    await this.saveRunSearch();
  }

  async observeTeamAssignmentNode(kind: 'work' | 'review', phase: 'draft' | 'selected' | 'created' | 'reopened' | 'edit-draft' | 'saved' | 'saved-reopened' | 'deleted' | 'session-empty' | 'session-rejected' | 'session-selected' | 'session-saved' | 'session-reopened', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, lifecycle = saved.assignmentLifecycle;
    if (!['team-assignment-lifecycle', 'team-assignment-details', 'team-role-session', 'team-role-session-selection'].includes(saved.evidence) || !before || !lifecycle || lifecycle.pending || saved.pending) throw new Error('Observe only the exact reconciled owned assignment');
    const node = lifecycle.nodes[kind], text = lifecycle.labels.run.graphCanvas, baseCount = kind === 'work' ? 0 : 3;
    const roleSession = ['team-role-session', 'team-role-session-selection'].includes(saved.evidence);
    const session = roleSession ? saved.roleSession : undefined, extra = session?.binding;
    const selection = saved.evidence === 'team-role-session-selection', selecting = phase.startsWith('session-');
    if (roleSession && (kind !== 'work' || !['draft', 'selected'].includes(phase) && !extra || session?.pending || session?.call && !extra)
      || selecting && (!selection || !extra)) throw new Error('Bind only a confirmed owned Work session; never guess after an unknown creation');
    const rebound = phase === 'session-saved' || phase === 'session-reopened', invalid = phase === 'session-rejected';
    const sessionRef = selecting ? phase === 'session-empty' || invalid ? '' : 'rs0' : extra?.sessionRef ?? 'rs0';
    const persistedSessionRef = rebound ? 'rs0' : extra?.sessionRef ?? 'rs0';
    const open = ['draft', 'selected', 'reopened', 'edit-draft', 'saved-reopened', 'session-empty', 'session-rejected', 'session-selected', 'session-reopened'].includes(phase), persisted = !['draft', 'selected', 'deleted'].includes(phase);
    const changed = phase === 'saved' || phase === 'saved-reopened' || selecting, editing = phase === 'edit-draft', initial = phase === 'draft';
    const count = baseCount + (phase === 'draft' || phase === 'selected' ? 0 : phase === 'deleted' ? selection ? 4 : 3 : rebound ? 3 : changed ? 2 : 1);
    const view = await this.teamAssignmentView(), snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId);
    const added = snapshot.graph.nodes.filter(candidate => !before.snapshot.graph.nodes.some(original => original.nodeId === candidate.nodeId));
    if (phase === 'created' && added.length === 1 && !node.nodeId) {
      node.nodeId = added[0].nodeId; node.selector = `[data-node-id=${JSON.stringify(node.nodeId)}]`;
      node.position = snapshot.graph.layout.nodePositions[node.nodeId]; node.createdVersion = snapshot.graphVersion;
    }
    if (selection && phase === 'saved' && !node.editedVersion) node.editedVersion = snapshot.graphVersion;
    if (selection && phase === 'session-saved' && !node.reboundVersion) node.reboundVersion = snapshot.graphVersion;
    const draftTitle = initial ? text.nodeKindLabels[kind] : phase === 'selected' ? `  ${node.title}  ` : editing ? `  ${node.editedTitle}  ` : changed ? node.editedTitle : node.title;
    const prompt = initial ? text.nodeKindLabels[kind] : editing || changed ? node.editedPrompt : node.prompt;
    const artifact = phase === 'selected' ? node.artifact : editing ? '   ' : changed || initial ? '' : node.artifact.trim();
    const expectedEditor = open ? { heading: !persisted ? text.nodeKindLabels[kind] : changed ? node.editedTitle : node.title, title: draftTitle,
      tabs: (persisted ? ['config', 'output', 'input', 'activity', 'approval'] as const : ['config'] as const).map(key => ({ text: lifecycle.labels.workspace[key], selected: String(key === 'config') })),
      role: { value: 'leader', label: kind === 'work' ? text.workMember : text.reviewMember, invalid: 'false', disabled: false,
        options: [{ value: '', text: text.selectRole, disabled: false }, { value: 'leader', text: lifecycle.roleLabel, disabled: false }] },
      session: { value: sessionRef, label: text.sessionRef, invalid: String(invalid), disabled: false,
        options: [{ value: '', text: text.selectSession, disabled: false }, { value: 'rs0', text: text.defaultSession, disabled: false },
          ...(extra ? [{ value: extra.sessionRef, text: text.numberedSession.replace('{{number}}', extra.sessionRef.slice(2)), disabled: false }] : [])] },
      prompt, promptLabel: kind === 'work' ? text.workPrompt : text.reviewPrompt, promptReadOnly: false, promptExpanded: 'false', promptToggle: text.expandPrompt,
      output: kind === 'work' ? { open: !initial && !changed, summary: text.optionalOutput, label: text.outputArtifactKind, value: artifact } : null,
      alerts: invalid ? [text.roleBindingRequired] : [], busy: 'false', containsFocus: true, footer: [...(persisted ? [{ text: '', disabled: false }] : []), { text: text.cancelNode, disabled: false }, { text: text.saveNode, disabled: false }] } : null;
    const editor = view.editor ? Object.fromEntries(Object.entries(view.editor).filter(([key]) => key !== 'promptMinHeight' && key !== 'viewportHeight')) : null;
    const expected = structuredClone(before.snapshot) as TeamCanvasSnapshot & { roles: TeamRoleBinding[] };
    if (extra) expected.roles.push(extra);
    if (persisted) {
      expected.graph.nodes.push({ nodeId: node.nodeId!, kind, title: changed ? node.editedTitle : node.title,
        config: { prompt: changed ? node.editedPrompt : node.prompt, sessionRef: persistedSessionRef, ...(kind === 'work' && !changed ? { outputArtifactKind: node.artifact.trim() } : {}) },
        roleId: 'leader', taskId: kind === 'work' ? node.nodeId : null, sourcePorts: kind === 'work' ? ['completed'] : ['completed', 'rework'], targetPorts: ['input'],
        sourcePortActions: { completed: ['activate', 'gate', 'finish'], ...(kind === 'review' ? { rework: ['rework'] } : {}) }, reworkLimits: kind === 'review' ? { rework: 3 } : {}, status: 'pending', statusReason: null } as typeof expected.graph.nodes[number]);
      expected.graph.layout.nodePositions[node.nodeId!] = node.position!;
    }
    const expectedNative = structuredClone(lifecycle.nativeSnapshot) as TeamNodeDetailSnapshot & { roles: TeamRoleBinding[] };
    if (extra) expectedNative.roles.push(extra);
    const callRows = saved.observations.filter((row): row is { phase: string; call: TeamSearchCall } => Boolean(row && typeof row === 'object' && 'phase' in row && row.phase === 'node-save-call' && 'call' in row));
    let callsMatch = lifecycle.callIds.length === count;
    for (let index = 0; index < count; index++) {
      const call = callRows.find(row => row.call.callId === lifecycle.callIds[index] && row.call.status === 'succeeded' && row.call.end !== null)?.call;
      const event = nativeSnapshot.events[index], revision = index + 1;
      callsMatch &&= Boolean(call && event && call.end !== null && call.start <= event.createdAt && event.createdAt <= call.end);
      if (call && event) {
        const candidate = `team-event-${before.runId}-${call.detail.commandId}-${revision}`;
        expectedNative.events.push({ eventId: Buffer.byteLength(candidate) <= 128 ? candidate : `team-event-command:${revision}:${createHash('sha256').update(candidate).digest('hex')}`,
          runId: before.runId, revision, type: 'graph_patch_accepted', payload: {}, createdAt: event.createdAt });
      }
    }
    expectedNative.graph = structuredClone(expected.graph);
    if (persisted) {
      const graph = expectedNative.graph as TeamCanvasSnapshot['graph'];
      graph.nodes.find(candidate => candidate.nodeId === node.nodeId)!.config = {};
      const createdAt = nativeSnapshot.events[baseCount]?.createdAt;
      expectedNative.nodeExecutions.push({ runId: before.runId, nodeId: node.nodeId!, nodeExecutionId: `${node.nodeId}:attempt:1`, attemptId: `${node.nodeId}:attempt:1`,
        attemptNumber: 1, batchId: 1, currentAttempt: true, reason: 'initial', status: 'pending', createdAt, updatedAt: createdAt, outputSummary: null } as TeamNodeAttempt);
      expectedNative.nodeExecutions.sort((left, right) => left.nodeId.localeCompare(right.nodeId));
    }
    expectedNative.nextEventCursor = count ? count + 1 : lifecycle.nativeSnapshot.nextEventCursor;
    expectedNative.diagnostics.counts.events = count; expectedNative.diagnostics.counts.attempts = expectedNative.nodeExecutions.length;
    const other = saved.runs.find(run => run.runId !== before.runId)!, otherSnapshot = await this.readCanvasSnapshot(other.runId), otherNative = await this.readNativeRunSnapshot(other.runId);
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items), index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const expectedRuns = structuredClone(saved.runs), expectedFacts = structuredClone(before.facts);
    if (extra) {
      expectedRuns.find(run => run.runId === before.runId)!.sessions.push(extra);
      (expectedFacts.catalogs[1].sessions as TeamRoleCatalogEntry[]).unshift(session!.catalog!);
    }
    const mutationIds = [...lifecycle.callIds, ...(extra ? [session!.call!.callId] : [])];
    const pageAlerts = selection ? await this.electron.page.getByRole('alert').allTextContents() : undefined;
    const agrees = view.dialogs === Number(open) && isDeepStrictEqual(editor, expectedEditor) && (!open || view.editor!.promptMinHeight! >= 174)
      && (!selection || isDeepStrictEqual(pageAlerts, invalid ? [text.roleBindingRequired] : []))
      && (!selecting || (rebound ? snapshot.graphVersion === node.reboundVersion && node.reboundVersion !== node.editedVersion : snapshot.graphVersion === node.editedVersion))
      && isDeepStrictEqual({ ...snapshot, graphVersion: before.snapshot.graphVersion }, expected) && isDeepStrictEqual(nativeSnapshot, expectedNative)
      && (persisted ? snapshot.graphVersion !== before.snapshot.graphVersion && (changed ? snapshot.graphVersion !== node.createdVersion : snapshot.graphVersion === node.createdVersion)
        && node.nodeId?.startsWith(`draft-node:${kind}:`) && node.position && Number.isSafeInteger(node.position.x) && Number.isSafeInteger(node.position.y) : snapshot.graphVersion === before.snapshot.graphVersion)
      && isDeepStrictEqual(otherSnapshot, lifecycle.otherSnapshot) && isDeepStrictEqual(otherNative, lifecycle.otherNative)
      && isDeepStrictEqual(canvas.nodes.map(candidate => candidate.id).sort(), expected.graph.nodes.map(candidate => candidate.nodeId).sort())
      && (!persisted || canvas.nodes.some(candidate => candidate.id === node.nodeId && candidate.label?.startsWith(`${changed ? node.editedTitle : node.title}: `)))
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, expectedRuns) && isDeepStrictEqual(facts, expectedFacts) && isDeepStrictEqual(chat, before.chat)
      && callsMatch && index >= 0 && mutations.length === mutationIds.length && isDeepStrictEqual(mutations.map(call => call.callId).sort(), mutationIds.sort());
    saved.observations.push({ phase: `assignment-node-${kind}-${phase}`, at: Date.now(), view, snapshot, nativeSnapshot, otherSnapshot, otherNative, canvas, teams, nativeRuns: runs, nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, ...(selection ? { pageAlerts } : {}), agrees });
    await this.saveRunSearch();
    if (['created', 'saved-reopened', 'deleted', 'session-rejected', 'session-reopened'].includes(phase) || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-assignment-node-${kind}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Saved assignment fields, complete native graph/attempt history, exact original Calls or other Run facts disagree');
    return { title: node.title, prompt: node.prompt, editedTitle: node.editedTitle, editedPrompt: node.editedPrompt, artifact: node.artifact, selector: node.selector };
  }

  async armTeamRoleSession(calls: CallLog) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (!['team-role-session', 'team-role-session-selection'].includes(saved.evidence) || !before || !saved.assignmentLifecycle || saved.roleSession || saved.assignmentLifecycle.callIds.length || saved.pending) {
      throw new Error('Create one session only from the exact original owned Work draft');
    }
    saved.roleSession = { pending: { anchor: await calls.auditHead('organization'), at: Date.now() } };
    saved.observations.push({ phase: 'role-session-armed', ...structuredClone(saved.roleSession.pending) });
    await this.saveRunSearch();
  }

  async reconcileTeamRoleSession(calls: CallLog) {
    const saved = this.requireRunSearch(), before = this.canvasControls, creation = saved.roleSession, pending = creation?.pending;
    if (!pending) return;
    if (!before || !creation) throw new Error('The owned role-session creation anchor is unavailable');
    const deadline = Date.now() + 35_000;
    for (;;) {
      const auditRecords = (await calls.auditSince('organization', pending.anchor)).flatMap(page => page.items);
      const index = pending.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === pending.anchor);
      if (index < 0) throw new Error('The original role-session Call anchor is unavailable; do not retry');
      const recent = auditRecords.slice(0, index), candidates = recent.filter(call => call.command === 'team.roleSessionCreate'
        && (call.detail as { teamId?: string; runId?: string }).teamId === before.teamId && (call.detail as { runId?: string }).runId === before.runId);
      if (candidates.length > 1) throw new Error('More than one role-session Call matches the single click; do not guess');
      if (candidates.length === 1) {
        const call = await this.readRunSearchCall(candidates[0].callId);
        if (pending.callId && pending.callId !== call.callId) throw new Error('The original role-session Call identity changed');
        pending.callId = call.callId;
        saved.observations.push({ phase: 'role-session-call', anchor: pending.anchor, call, auditRecords, callsSinceAnchor: recent });
        await this.saveRunSearch();
        if (['failed', 'rejected', 'cancelled', 'unknown'].includes(call.status)) throw new Error('The original session creation failed or is unknown; no retry or blind deletion');
        if (call.status === 'succeeded' && call.end !== null) {
          if (call.module !== 'organization' || call.command !== 'team.roleSessionCreate' || call.detail.teamId !== before.teamId || call.detail.runId !== before.runId
            || call.detail.outcome !== 'created' || !isDeepStrictEqual(call.detail.roleSession, { roleId: 'leader', sessionRef: 'rs1' })) throw new Error('The original Call has no exact new leader/rs1 creation outcome');
          creation.call = call; creation.pending = undefined;
          await this.saveRunSearch();
          return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The original role-session Call remains unconfirmed; no retry was submitted');
      await delay(150);
    }
  }

  async observeTeamRoleSession(calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, creation = saved.roleSession, lifecycle = saved.assignmentLifecycle;
    if (!['team-role-session', 'team-role-session-selection'].includes(saved.evidence) || !before || !lifecycle || !creation?.call || creation.pending || creation.binding || lifecycle.callIds.length) {
      throw new Error('Read back only the original confirmed session before saving its Work node');
    }
    const original = (before.snapshot as TeamCanvasSnapshot & { roles: TeamRoleBinding[] }).roles[0];
    const digest = createHash('sha256').update('matcha-team-role-session-v1');
    for (const part of ['endpoint:matcha', before.runId, 'leader', 'rs1']) {
      const size = Buffer.alloc(8); size.writeBigUInt64BE(BigInt(Buffer.byteLength(part))); digest.update(size).update(part);
    }
    const bytes = digest.digest().subarray(0, 16); bytes[6] = bytes[6] & 15 | 128; bytes[8] = bytes[8] & 63 | 128;
    const hex = bytes.toString('hex'), endpointSessionId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    const key = `matcha-agent:${saved.leader.id}:${endpointSessionId}`;
    const binding: TeamRoleBinding = { ...structuredClone(original), sessionRef: 'rs1', endpointSessionId, localSessionId: key,
      sessionIdentity: { ...structuredClone(original.sessionIdentity), sessionKey: key } };
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId);
    const catalog = facts.catalogs[1].sessions as TeamRoleCatalogEntry[], added = catalog.filter(entry => entry.endpointSessionId === endpointSessionId);
    const base = (before.facts.catalogs[1].sessions as TeamRoleCatalogEntry[]).find(entry => entry.endpointSessionId === original.endpointSessionId)!;
    const expectedEntry: TeamRoleCatalogEntry = { ...structuredClone(base), endpointSessionId, key, sessionIdentity: binding.sessionIdentity,
      ownership: { kind: 'team', teamId: before.teamId, teamRunId: before.runId, roleId: 'leader', sessionRef: 'rs1' }, updatedAt: added[0]?.updatedAt };
    const expected = structuredClone(before.snapshot) as TeamCanvasSnapshot & { roles: TeamRoleBinding[] }; expected.roles.push(binding);
    const expectedNative = structuredClone(lifecycle.nativeSnapshot) as TeamNodeDetailSnapshot & { roles: TeamRoleBinding[] }; expectedNative.roles.push(binding);
    const expectedRuns = structuredClone(saved.runs); expectedRuns.find(run => run.runId === before.runId)!.sessions.push(binding);
    const expectedFacts = structuredClone(before.facts); (expectedFacts.catalogs[1].sessions as TeamRoleCatalogEntry[]).unshift(expectedEntry);
    const other = saved.runs.find(run => run.runId !== before.runId)!;
    const otherSnapshot = await this.readCanvasSnapshot(other.runId), otherNative = await this.readNativeRunSnapshot(other.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const view = await this.teamAssignmentView(), text = lifecycle.labels.run.graphCanvas;
    const button = await this.electron.page.getByRole('dialog').getByRole('button', { name: text.createSession, exact: true }).evaluate(element => ({
      text: element.textContent?.trim(), disabled: element.hasAttribute('disabled'), busy: element.getAttribute('aria-busy'), focused: document.activeElement === element,
    }));
    const pageAlerts = await this.electron.page.getByRole('alert').allTextContents();
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const agrees = isDeepStrictEqual(snapshot, expected) && isDeepStrictEqual(nativeSnapshot, expectedNative) && isDeepStrictEqual(runs, expectedRuns)
      && isDeepStrictEqual(facts, expectedFacts) && added.length === 1 && isDeepStrictEqual(added[0], expectedEntry)
      && Number.isSafeInteger(expectedEntry.updatedAt) && expectedEntry.updatedAt >= creation.call.start && expectedEntry.updatedAt <= creation.call.end!
      && isDeepStrictEqual(otherSnapshot, lifecycle.otherSnapshot) && isDeepStrictEqual(otherNative, lifecycle.otherNative)
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(chat, before.chat) && pageAlerts.length === 0 && view.dialogs === 1 && view.editor?.busy === 'false'
      && view.editor.session?.value === 'rs1' && view.editor.role?.value === 'leader' && view.editor.alerts.length === 0
      && button.text === text.createSession && !button.disabled && button.busy === 'false'
      && index >= 0 && mutations.length === 1 && mutations[0].callId === creation.call.callId;
    saved.observations.push({ phase: 'role-session-created', at: Date.now(), binding, catalog: added, expectedEntry, view, button, pageAlerts, snapshot, nativeSnapshot,
      otherSnapshot, otherNative, nativeRuns: runs, nativeFacts: facts, chat, teams, auditRecords, callsSinceAnchor, mutations, agrees });
    creation.binding = binding;
    if (agrees) creation.catalog = expectedEntry;
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-role-session-created.png'), timeout: 5_000 });
    if (!agrees) throw new Error('The new session identity, independent native catalog, selected draft or complete original Run facts disagree');
  }

  async prepareTeamAssignmentDetails(kind: 'work' | 'review', calls: CallLog) {
    const saved = this.requireRunSearch(), before = this.canvasControls, lifecycle = saved.assignmentLifecycle, node = lifecycle?.nodes[kind];
    if (saved.evidence !== 'team-assignment-details' || !before || !lifecycle || !node?.nodeId || node.details || lifecycle.pending
      || lifecycle.callIds.length !== (kind === 'work' ? 2 : 5)) throw new Error('Bind details only to the exact edited and reopened owned assignment');
    node.details = { snapshot: await this.readCanvasSnapshot(before.runId), nativeSnapshot: await this.readNativeRunSnapshot(before.runId),
      anchor: await calls.auditHead('organization'), at: Date.now(), callIds: [...lifecycle.callIds] };
    saved.observations.push({ phase: `assignment-detail-${kind}-before`, ...structuredClone(node.details) });
    await this.saveRunSearch();
  }

  async observeTeamAssignmentDetails(kind: 'work' | 'review', tab: 'output' | 'input' | 'activity' | 'approval' | 'config-restored', calls: CallLog,
    facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, lifecycle = saved.assignmentLifecycle, node = lifecycle?.nodes[kind], detail = node?.details;
    if (saved.evidence !== 'team-assignment-details' || !before || !lifecycle || !node?.nodeId || !detail || lifecycle.pending) throw new Error('Inspect only the original unstarted assignment details');
    const request = { id: 'team.runtime', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId } };
    let output: { runId: string; nodeId: string; messages: unknown[]; messagePage: { revision: string; status: string; nextCursor: unknown } } | null = null;
    let reviews: TeamNodeDetailReviews | null = null;
    if (tab === 'output' || tab === 'approval') {
      const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: { ...request,
        operationId: tab === 'output' ? 'team.nodeOutput' : 'team.nodeReviewHistory', input: { teamId: before.teamId, runId: before.runId, nodeId: node.nodeId, ...(tab === 'approval' ? { query: { kind: 'list' } } : {}) } } });
      if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The exact assignment detail native read is unavailable');
      if (tab === 'output') output = reply.data.json as NonNullable<typeof output>; else reviews = reply.data.json as TeamNodeDetailReviews;
    }
    const view = await this.electron.page.locator('[role="dialog"]').evaluate(dialog => {
      const panel = dialog.querySelector<HTMLElement>('[role="tabpanel"][data-state="active"]')!, active = document.activeElement;
      return { dialogs: document.querySelectorAll('[role="dialog"]').length, heading: dialog.querySelector('h2')?.textContent,
        tabs: Array.from(dialog.querySelectorAll('[role="tab"]')).map(tab => ({ text: tab.textContent, selected: tab.getAttribute('aria-selected'), disabled: tab.hasAttribute('disabled') })),
        paragraphs: Array.from(panel.querySelectorAll('p')).map(element => element.textContent?.trim()), headings: Array.from(panel.querySelectorAll('h3')).map(element => element.textContent?.trim()),
        statuses: Array.from(panel.querySelectorAll('[role="status"]')).map(element => element.textContent?.trim()), alerts: dialog.querySelectorAll('[role="alert"]').length,
        busy: panel.querySelectorAll('[aria-busy="true"]').length, dialogBusy: dialog.getAttribute('aria-busy'), panelVisible: panel.getClientRects().length > 0,
        lists: Array.from(panel.querySelectorAll('ol,ul')).map(list => list.getAttribute('aria-label')), buttons: panel.querySelectorAll('button').length,
        activity: Array.from(panel.querySelectorAll('ol > li')).map(item => ({ heading: item.querySelector('h3')?.textContent?.trim(), status: item.querySelector(':scope > div > span')?.textContent?.trim(),
          fields: Array.from(item.querySelectorAll('dt')).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
          summary: item.querySelector('summary')?.textContent?.trim(), open: item.querySelector('details')?.open, raw: item.querySelector('pre')?.textContent, rawVisible: Boolean(item.querySelector('pre')?.getClientRects().length) })),
        retained: { title: dialog.querySelector<HTMLInputElement>('input')?.value, prompt: dialog.querySelector<HTMLTextAreaElement>('textarea')?.value,
          role: dialog.querySelectorAll<HTMLSelectElement>('select')[0]?.value, session: dialog.querySelectorAll<HTMLSelectElement>('select')[1]?.value,
          configVisible: Boolean(dialog.querySelector('input')?.getClientRects().length) }, containsFocus: dialog.contains(active),
        focusedTab: active?.getAttribute('role') === 'tab' ? active.textContent : null, focusedSummary: active?.tagName === 'SUMMARY' ? active.textContent : null,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, footer: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })) };
    });
    const snapshot = await this.readCanvasSnapshot(before.runId), nativeSnapshot = await this.readNativeRunSnapshot(before.runId), other = saved.runs.find(run => run.runId !== before.runId)!;
    const otherSnapshot = await this.readCanvasSnapshot(other.runId), otherNative = await this.readNativeRunSnapshot(other.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const auditRecords = (await calls.auditSince('organization', detail.anchor)).flatMap(page => page.items), index = detail.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === detail.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const text = lifecycle.labels.workspace, graphText = lifecycle.labels.run.graphCanvas, currentTab = tab === 'config-restored' ? 'config' : tab;
    const attempt = nativeSnapshot.nodeExecutions.find(attempt => attempt.nodeId === node.nodeId)!;
    const digest = createHash('sha256');
    for (const part of [before.teamId, before.runId, node.nodeId]) { const bytes = Buffer.from(part), size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(bytes.length)); digest.update(size).update(bytes); }
    const outputDigest = createHash('sha256').update(Buffer.alloc(8, 255));
    for (const part of [node.nodeId, before.teamId, before.runId, node.nodeId, attempt.attemptId, attempt.nodeExecutionId]) {
      const bytes = Buffer.from(part), size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(bytes.length)); outputDigest.update(size).update(bytes);
    }
    outputDigest.update(Buffer.from([0, 0]));
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const date = (value: number) => new Date(value).toLocaleString(language, { timeZone: view.timeZone });
    const activity = tab === 'activity' ? [{ heading: text.attempt.replace('{{count}}', String(attempt.attemptNumber)), status: graphText.statusValues.pending,
      fields: [{ term: text.executionReason, value: text.executionReasons.initial }, { term: text.created, value: date(attempt.createdAt) }, { term: text.updated, value: date(attempt.updatedAt) }],
      summary: text.rawRecord, open: true, raw: JSON.stringify(attempt, null, 2), rawVisible: true }] : [];
    const agrees = view.dialogs === 1 && view.heading === node.editedTitle && view.panelVisible && view.containsFocus && view.dialogBusy === 'false' && view.busy === 0 && view.alerts === 0
      && isDeepStrictEqual(view.tabs, (['config', 'output', 'input', 'activity', 'approval'] as const).map(key => ({ text: text[key], selected: String(key === currentTab), disabled: false })))
      && isDeepStrictEqual(view.retained, { title: node.editedTitle, prompt: node.editedPrompt, role: 'leader', session: 'rs0', configVisible: tab === 'config-restored' })
      && (tab === 'config-restored' || (tab === 'activity' ? view.focusedSummary === text.rawRecord : view.focusedTab === text[tab]))
      && (tab === 'config-restored' || isDeepStrictEqual(view.paragraphs, tab === 'output' ? [text.outputUnavailable] : tab === 'input' ? [text.noUpstreamNodes] : tab === 'approval' ? [text.emptyApprovals] : []))
      && (tab === 'config-restored' || isDeepStrictEqual(view.headings, tab === 'input' ? [text.configuredInputs] : activity.map(item => item.heading)))
      && isDeepStrictEqual(view.statuses, tab === 'output' ? [text.outputUnavailable] : tab === 'approval' ? [text.emptyApprovals] : [])
      && isDeepStrictEqual(view.lists, tab === 'activity' ? [null] : []) && (tab === 'config-restored' || view.buttons === 0) && isDeepStrictEqual(view.activity, activity)
      && (tab === 'config-restored' || isDeepStrictEqual(view.footer, [{ text: graphText.closeNode, disabled: false }]))
      && (tab !== 'output' || isDeepStrictEqual(output, { runId: before.runId, nodeId: node.nodeId, messages: [], messagePage: { revision: outputDigest.digest('hex'), status: 'complete', nextCursor: null } }))
      && (tab !== 'approval' || isDeepStrictEqual(reviews, { runId: before.runId, nodeId: node.nodeId, entries: [], page: { revision: digest.digest('hex'), status: 'complete', nextCursor: null } }))
      && attempt.status === 'pending' && attempt.reason === 'initial' && isDeepStrictEqual(snapshot, detail.snapshot) && isDeepStrictEqual(nativeSnapshot, detail.nativeSnapshot)
      && isDeepStrictEqual(otherSnapshot, lifecycle.otherSnapshot) && isDeepStrictEqual(otherNative, lifecycle.otherNative) && isDeepStrictEqual(teams, before.teams)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat) && index >= 0 && mutations.length === 0
      && isDeepStrictEqual(lifecycle.callIds, detail.callIds);
    saved.observations.push({ phase: `assignment-detail-${kind}-${tab}`, at: Date.now(), view, output, reviews, snapshot, nativeSnapshot, otherSnapshot, otherNative,
      language, teams, nativeRuns: runs, nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (tab === 'output' || tab === 'activity' || tab === 'approval' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${kind}-${tab}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Assignment detail content, original pending attempt, output/review identity or unchanged complete native facts disagree');
  }

  async rememberTeamDeleteCancellation(calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch();
    if (saved.pending || saved.runs.length !== 2 || saved.deleted || saved.cancellation) throw new Error('Cancel deletion only for the settled owned two-Run Team');
    saved.cancellation = { anchor: await calls.auditHead('organization'), teams: await this.searchTeams(), runs: await this.readSearchRuns(), facts, chat };
    await this.saveRunSearch();
  }

  async observeTeamDeleteFocus(phase: 'before-assertion' | 'before-dismissal') {
    const saved = this.requireRunSearch();
    const view = await this.electron.page.evaluate(() => {
      const active = document.activeElement;
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"][aria-labelledby="confirm-dialog-title"]'));
      return {
        documentFocused: document.hasFocus(), visibility: document.visibilityState,
        active: active ? { tag: active.tagName, id: active.id, role: active.getAttribute('role'), label: active.getAttribute('aria-label'),
          text: active.matches('button,[role="menuitem"]') ? active.textContent?.trim() : null } : null,
        menus: document.querySelectorAll('[role="menu"]').length,
        dialogs: dialogs.map(dialog => ({ containsFocus: dialog.contains(active),
          buttons: Array.from(dialog.querySelectorAll('button')).map(button => ({ text: button.textContent?.trim(), disabled: button.disabled, active: button === active })),
        })),
      };
    });
    saved.observations.push({ phase: `delete-focus-${phase}`, at: Date.now(), view });
    await this.saveRunSearch();
  }

  async confirmTeamDeleteCancelled(phase: string, calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = saved.cancellation;
    if (!before) throw new Error('Team deletion cancellation baseline is unavailable');
    const all = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? all.length : all.findIndex(call => call.callId === before.anchor);
    const mutations = all.slice(0, index).filter(call => isTeamMutation(call, saved.team!.id));
    const teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const agrees = index >= 0 && mutations.length === 0 && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, before.runs)
      && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat);
    saved.observations.push({ phase, teams, nativeRuns: runs, nativeFacts: facts, chat, callsSinceAnchor: all.slice(0, index), mutations, agrees });
    await this.saveRunSearch();
    if (!agrees) throw new Error('Cancelling Team deletion changed native Calls, Runs, sessions or the selected Chat');
  }

  async observeRunSearchDraft(phase: 'before' | 'restored', view: TeamDraftView) {
    const saved = this.requireRunSearch();
    if (phase === 'before') saved.dialogBefore = view;
    const agrees = phase === 'before' || isDeepStrictEqual(view, saved.dialogBefore);
    saved.observations.push({ phase: `draft-${phase}`, view, agrees });
    await this.saveRunSearch();
    if (!agrees) throw new Error('The original Team creation draft and runtime choices were not restored');
  }

  private async saveRunSearch(extra = {}) {
    await writeFile(join(this.electron.outputDirectory, `${this.requireRunSearch().evidence}.json`), JSON.stringify({ ...this.runSearch, ...extra }, null, 2));
  }

  private requireRunSearch() {
    if (!this.runSearch) throw new Error('The owned Team search baseline is unavailable');
    return this.runSearch;
  }

  async armRunSearch(operation: TeamSearchMutation, calls: CallLog) {
    const saved = this.requireRunSearch();
    await this.reconcileTeamYamlImport(calls);
    await this.reconcileTeamYamlRejection(calls);
    await this.reconcileTeamRoleSession(calls);
    await this.reconcileTeamControlRun(calls, 'cleanup');
    await this.reconcileTeamRunStop(calls);
    if (saved.pending || saved.nodeSave?.pending || saved.startCron?.pending || saved.nodeEnd?.pending || saved.nodeRule?.pending || saved.assignmentLifecycle?.pending || saved.human?.pending || saved.human?.approval && !saved.human.approval.outcome || saved.controlRun && !saved.controlRun.outcome
      || saved.deleted || operation !== 'create-team' && !saved.team) throw new Error('Reconcile the earlier owned Team operation before another click');
    if (operation === 'delete-run' && (saved.evidence !== 'team-run-delete' || !saved.runDelete || saved.runDelete.callId || saved.runDelete.outcome)) throw new Error('Delete only the prepared original owned Run once');
    saved.pending = { operation, anchor: await calls.auditHead('organization') };
    if (operation === 'delete-run') saved.runDelete!.anchor = saved.pending.anchor;
    await this.saveRunSearch();
  }

  async reconcileRunSearch(calls: CallLog) {
    const saved = this.requireRunSearch(), pending = saved.pending;
    if (!pending) return;
    const deadline = Date.now() + 35_000;
    for (;;) {
      if (!saved.team && pending.operation === 'create-team') {
        const candidates = (await this.searchTeams()).filter(team => !saved.teams.some(original => original.id === team.id) && team.name === saved.name);
        if (candidates.length > 1) throw new Error('Owned Team identity is ambiguous; no cleanup was submitted');
        if (candidates.length === 1) {
          const team = candidates[0], member = team.manualTeam?.members[0];
          if (team.sourceType !== 'manual' || team.packagePath !== `manual:${team.id}` || team.manualTeam?.members.length !== 1
            || !member?.isLeader || member.roleId !== 'leader' || member.agentId !== saved.leader.id
            || !isDeepStrictEqual(member.endpoint, { kind: 'native-runtime', runtimeAdapterId: 'matcha-agent', runtimeInstanceId: 'local' })) {
            throw new Error('The new Renderer Team does not match the exact frozen single-leader candidate');
          }
          saved.team = team;
          await this.saveRunSearch();
        }
      }
      const pages = await calls.auditSince('organization', pending.anchor);
      const all = pages.flatMap(page => page.items);
      const anchorIndex = pending.anchor === null ? all.length : all.findIndex(call => call.callId === pending.anchor);
      if (anchorIndex < 0) throw new Error('The Team operation audit lost its original anchor');
      const recent = all.slice(0, anchorIndex) as TeamSearchCall[];
      const commands = pending.operation === 'create-team' ? ['team.provisionAgents', 'team.runCreate']
        : [pending.operation === 'create-run' ? 'team.runCreate' : pending.operation === 'delete-run' ? 'team.runDelete' : 'team.delete'];
      const selected = commands.map(command => recent.filter(call => call.command === command && (pending.operation === 'delete-run'
        ? call.detail.runId === saved.runDelete!.target.runId : call.detail.teamId === saved.team?.id)));
      if (selected.some(group => group.length > 1)) throw new Error('Multiple native Calls match one owned Team click; do not guess or resend');
      if (selected.every(group => group.length === 1)) {
        const found = selected.flat();
        if (pending.callIds && !isDeepStrictEqual(pending.callIds, found.map(call => call.callId))) throw new Error('Owned Team Call identities changed');
        pending.callIds = found.map(call => call.callId);
        const records: TeamSearchCall[] = [];
        for (const call of found) records.push(await this.readRunSearchCall(call.callId));
        saved.observations.push({ phase: 'same-call', operation: pending.operation, calls: records });
        await this.saveRunSearch();
        if (records.some(call => ['failed', 'rejected', 'cancelled', 'unknown'].includes(call.status))) throw new Error('The owned Team operation did not succeed; preserve its same-call evidence without retrying');
        if (records.every(call => call.status === 'succeeded' && call.end !== null)) {
          for (const call of records) {
            const expected = call.command === 'team.provisionAgents' ? 'materialized' : call.command === 'team.runCreate' ? 'created' : call.command === 'team.runDelete' ? 'purged' : 'tombstoned';
            const exactTarget = pending.operation === 'delete-run' ? call.detail.runId === saved.runDelete!.target.runId && call.detail.teamId === null : call.detail.teamId === saved.team!.id;
            if (call.module !== 'organization' || !exactTarget || call.detail.outcome !== expected || call.detail.creationFailure
              || call.command === 'team.provisionAgents' && (call.detail.provision?.nativeInstalled !== true || call.detail.provision.commit !== 'committed')) {
              throw new Error('The exact native Team Call has no confirmed expected outcome');
            }
          }
          if (pending.operation === 'delete-team') saved.deleted = true;
          else if (pending.operation === 'delete-run') {
            const deletion = saved.runDelete!;
            if (!isDeepStrictEqual(await this.readSearchRuns(), [deletion.survivor])) throw new Error('The same Run delete must preserve exactly the original other native Run and bindings');
            deletion.callId = records[0].callId; deletion.outcome = 'purged';
          } else {
            const runId = records.find(call => call.command === 'team.runCreate')!.detail.runId;
            const runs = await this.readSearchRuns();
            const added = runs.filter(run => run.runId === runId && !saved.runs.some(original => original.runId === run.runId));
            if (added.length !== 1 || runs.length !== saved.runs.length + 1 || added[0].sessions.length !== 1
              || added[0].sessions[0].roleId !== 'leader' || added[0].sessions[0].agentId !== saved.leader.id
              || !added[0].sessions[0].endpointSessionId || added[0].taskNumber <= 0 || !Number.isInteger(added[0].taskNumber)) {
              throw new Error('The native Run list must confirm exactly one new owned single-leader Run');
            }
            saved.runs = runs;
          }
          saved.pending = undefined;
          await this.saveRunSearch();
          return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The owned Team operation remains unconfirmed; no mutation was resent');
      await delay(150);
    }
  }

  private async readRunSearchCall(callId: string): Promise<TeamSearchCall> {
    const reply = await this.electron.fetchHostApi({ path: '/api/calls/get', method: 'POST', body: { callId }, timeoutMs: 5_000 });
    const call = reply.ok ? reply.data.json as TeamSearchCall : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || call?.callId !== callId) throw new Error('Same-call Team read is unavailable');
    return call;
  }

  private async readSearchRuns(): Promise<TeamSearchRun[]> {
    const team = this.requireRunSearch().team;
    if (!team?.runtimeScope?.endpoint) throw new Error('The owned Team native endpoint is unavailable');
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runList', scope: { kind: 'runtime-instance', endpoint: team.runtimeScope.endpoint },
      target: { kind: 'team', teamId: team.id }, input: { teamId: team.id },
    } });
    const value = reply.ok ? reply.data.json as { teamId: string; runs: TeamSearchRun[] } : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || value?.teamId !== team.id || !Array.isArray(value.runs)) throw new Error('Owned Team Run list is unavailable');
    return value.runs;
  }

  private async readCanvasSnapshot(runId: string): Promise<TeamCanvasSnapshot> {
    const team = this.requireRunSearch().team!;
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.designSnapshot', scope: { kind: 'runtime-instance', endpoint: team.runtimeScope!.endpoint },
      target: { kind: 'team', teamId: team.id }, input: { teamId: team.id, runId },
    } });
    const value = reply.ok ? reply.data.json as TeamCanvasSnapshot : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || value?.success !== true || value.teamId !== team.id
      || value.runId !== runId || !/^[a-f0-9]{64}$/.test(value.graphVersion) || !Array.isArray(value.graph?.nodes) || value.graph.nodes.length === 0) {
      throw new Error('The exact owned Run needs a nonempty public native graph snapshot');
    }
    return value;
  }

  private async teamCanvasView() {
    return this.electron.page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => {
      const surface = canvas.querySelector<HTMLElement>('[aria-label][style*="transform"]');
      if (!surface || !canvas.parentElement?.parentElement) throw new Error('The current graph surface and its toolbar are required');
      const toolbar = canvas.parentElement.parentElement;
      const bounds = canvas.getBoundingClientRect(), style = getComputedStyle(canvas);
      const matrix = new DOMMatrixReadOnly(getComputedStyle(surface).transform);
      return {
        ready: !canvas.hasAttribute('inert') && getComputedStyle(canvas).opacity === '1' && bounds.width > 0 && bounds.height > 0,
        scale: matrix.a, scaleY: matrix.d, heading: canvas.closest('section')?.querySelector('header h1')?.getAttribute('title') ?? null,
        percentage: Array.from(toolbar.querySelectorAll('span')).map(element => element.textContent?.trim()).filter(text => /^\d+%$/.test(text ?? '')),
        pressed: Array.from(toolbar.querySelectorAll('button[aria-pressed="true"]')).map(button => button.getAttribute('aria-label')),
        nodes: Array.from(surface.querySelectorAll<HTMLElement>('[data-node-id]')).map(node => ({ id: node.dataset.nodeId, transform: node.style.transform,
          left: node.style.left, top: node.style.top, label: node.getAttribute('aria-label') })),
        viewport: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, cursor: (canvas as HTMLElement).style.cursor,
        scroller: { clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight, scrollWidth: canvas.scrollWidth, scrollHeight: canvas.scrollHeight,
          scrollLeft: canvas.scrollLeft, scrollTop: canvas.scrollTop, padding: [style.paddingLeft, style.paddingTop, style.paddingRight, style.paddingBottom],
          border: [style.borderLeftWidth, style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth] },
        surface: { width: surface.style.width, height: surface.style.height, transform: surface.style.transform,
          nodeTransform: surface.querySelector<HTMLElement>('[style*="translate("]')?.style.transform ?? null },
        screenNodes: Array.from(surface.querySelectorAll<HTMLElement>('[data-node-id]')).map(node => {
          const rect = node.getBoundingClientRect();
          return { id: node.dataset.nodeId, x: rect.x, y: rect.y, width: rect.width, height: rect.height };
        }),
      };
    });
  }

  async prepareTeamCanvas(calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch();
    if (saved.pending || saved.deleted || saved.runs.length !== 2 || this.canvasControls) throw new Error('Use only the settled owned two-Run Team canvas');
    const teams = await this.searchTeams(), team = teams.find(team => team.id === saved.team!.id);
    if (!team?.activeRunId || !saved.runs.some(run => run.runId === team.activeRunId)) throw new Error('The active canvas Run must belong to this owned Team');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (!['en', 'zh', 'ja', 'ru'].includes(language)) throw new Error('The real canvas locale is unavailable');
    const { run } = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as { run: { graphCanvas: { selectTool: string; panTool: string } } };
    const initial = await this.teamCanvasView(), snapshot = await this.readCanvasSnapshot(team.activeRunId);
    const activeRun = saved.runs.find(run => run.runId === team.activeRunId)!;
    const heading = `${saved.name} / ${saved.labels.task.replace('{{number}}', String(activeRun.taskNumber).padStart(2, '0'))}`;
    if (!initial.ready || initial.heading !== heading || !Number.isFinite(initial.scale) || initial.scale <= 0 || initial.scale > 1 || !initial.pressed.includes(run.graphCanvas.selectTool)
      || !isDeepStrictEqual(initial.nodes.map(node => node.id).sort(), snapshot.graph.nodes.map(node => node.nodeId).sort())) {
      throw new Error('The fitted canvas must present exactly the native owned graph nodes before zooming');
    }
    const anchor = await calls.auditHead('organization');
    this.canvasControls = { teamId: team.id, runId: team.activeRunId, snapshot, anchor, facts, chat, teams, initial, labels: run.graphCanvas };
    saved.observations.push({ phase: 'canvas-before', ...this.canvasControls });
    await this.saveRunSearch();
  }

  prepareTeamNodeDraft() {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    const node = before?.snapshot.graph.nodes[0];
    if (!['team-node-draft', 'team-start-cron-draft', 'team-start-cron-save', 'team-start-webhook-draft', 'team-node-details'].includes(saved.evidence) || !before || before.snapshot.graph.nodes.length !== 1 || node?.kind !== 'start'
      || !node.title || node.config?.trigger && node.config.trigger.mode !== 'manual') throw new Error('Use only the owned manual Start node before editing its unsaved title');
    return { original: node.title, draft: `E2E 未保存 🍵 ${saved.name}`, selector: `[data-node-id=${JSON.stringify(node.nodeId)}]` };
  }

  async observeTeamNodeDraft(phase: 'opened' | 'edited' | 'expanded' | 'collapsed' | 'cancelled' | 'reopened' | 'escape-closed', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (!before) throw new Error('The exact owned canvas baseline is required before observing its node editor');
    const expected = this.prepareTeamNodeDraft();
    const view = await this.electron.page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]')).map(dialog => {
      const rect = dialog.getBoundingClientRect(), name = dialog.querySelector<HTMLInputElement>('input');
      const active = document.activeElement;
      return { heading: dialog.querySelector('h2')?.textContent, name: name?.value, trigger: dialog.querySelector('select')?.value,
        titleFocused: active === dialog.querySelector('h2'), containsFocus: dialog.contains(active), busy: dialog.getAttribute('aria-busy'),
        togglePressed: dialog.querySelector('header button[aria-pressed]')?.getAttribute('aria-pressed'),
        bounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, viewport: { width: innerWidth, height: innerHeight },
        alerts: dialog.querySelectorAll('[role="alert"]').length };
    }));
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const closed = phase === 'cancelled' || phase === 'escape-closed', editor = view[0];
    const title = ['edited', 'expanded', 'collapsed'].includes(phase) ? expected.draft : expected.original;
    const agrees = (closed ? view.length === 0 : view.length === 1 && editor.heading === expected.original && editor.name === title
      && editor.trigger === 'manual' && editor.busy === 'false' && editor.alerts === 0 && editor.containsFocus
      && editor.togglePressed === (phase === 'expanded' ? 'true' : 'false') && (!['opened', 'reopened'].includes(phase) || editor.titleFocused))
      && index >= 0 && !mutations.length && isDeepStrictEqual(snapshot, before.snapshot) && isDeepStrictEqual(teams, before.teams)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat);
    saved.observations.push({ phase: `node-draft-${phase}`, view, expected, snapshot, nativeRuns: runs, teams, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'expanded' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-node-draft-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The unsaved Start draft, editor focus or unchanged native graph and Team facts disagree');
  }

  async observeTeamStartCron(phase: 'default' | 'hourly' | 'custom-minutes' | 'invalid-minutes' | 'invalid-save-rejected' | 'custom-hours' | 'custom-daily' | 'reopened', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-start-cron-draft' || !before) throw new Error('Observe Cron drafts only in the exact owned manual Start editor');
    const view = await this.electron.page.locator('[role="dialog"]').evaluate(dialog => ({
      heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value,
      selects: Array.from(dialog.querySelectorAll('select')).map(select => select.value),
      numbers: Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="number"]')).map(input => ({ value: input.value, invalid: input.getAttribute('aria-invalid'), min: input.min, max: input.max })),
      times: Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="time"]')).map(input => input.value),
      cron: Array.from(dialog.querySelectorAll('pre')).map(element => element.textContent?.trim()),
      statuses: Array.from(dialog.querySelectorAll('[role="status"]')).map(element => element.textContent?.trim()),
      alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map(element => element.textContent?.trim()),
      containsFocus: dialog.contains(document.activeElement),
    }));
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as { run: { graphCanvas: { startCronCustomValueRequired: string } } };
    const error = labels.run.graphCanvas.startCronCustomValueRequired, invalid = phase === 'invalid-minutes' || phase === 'invalid-save-rejected';
    const expected = phase === 'default' ? { selects: ['cron', 'every10Minutes'], cron: ['*/10 * * * *'], numbers: [], times: [] }
      : phase === 'hourly' ? { selects: ['cron', 'hourly'], cron: ['0 * * * *'], numbers: [], times: [] }
      : phase === 'custom-hours' ? { selects: ['cron', 'custom', 'intervalHours'], cron: ['0 */3 * * *'], numbers: [{ value: '3', invalid: 'false', min: '1', max: '23' }], times: [] }
      : phase === 'custom-daily' ? { selects: ['cron', 'custom', 'dailyAt'], cron: ['23 14 * * *'], numbers: [], times: ['14:23'] }
      : phase === 'reopened' ? { selects: ['manual'], cron: [], numbers: [], times: [] }
      : { selects: ['cron', 'custom', 'intervalMinutes'], cron: invalid ? [] : ['*/17 * * * *'], numbers: [{ value: invalid ? '60' : '17', invalid: String(invalid), min: '1', max: '59' }], times: [] };
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const triggerReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.triggerList', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team', teamId: before.teamId }, input: {},
    } });
    const triggers = triggerReply.ok ? triggerReply.data.json as { triggers: unknown[] } : null;
    if (!triggerReply.ok || !triggerReply.data.ok || triggerReply.data.status !== 200 || !Array.isArray(triggers?.triggers)) throw new Error('The exact owned Team trigger directory is unavailable');
    const agrees = view.heading === before.snapshot.graph.nodes[0].title && view.title === view.heading && view.containsFocus && triggers.triggers.length === 0
      && isDeepStrictEqual({ selects: view.selects, cron: view.cron, numbers: view.numbers, times: view.times }, expected)
      && isDeepStrictEqual(view.statuses, invalid ? [error] : []) && isDeepStrictEqual(view.alerts, phase === 'invalid-save-rejected' ? [error] : [])
      && index >= 0 && !mutations.length && isDeepStrictEqual(snapshot, before.snapshot) && isDeepStrictEqual(teams, before.teams)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat);
    saved.observations.push({ phase: `start-cron-${phase}`, view, errorLabel: error, triggers, snapshot, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'invalid-save-rejected' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-start-cron-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Cron draft, validation feedback or unchanged native graph and Team facts disagree');
  }

  async observeTeamStartCronSave(phase: 'before' | 'draft' | 'saved' | 'reopened' | 'restored' | 'manual-reopened', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-start-cron-save' || !before || saved.startCron?.pending) throw new Error('Observe only the reconciled owned Start Cron save');
    const node = before.snapshot.graph.nodes[0], snapshot = await this.readCanvasSnapshot(before.runId);
    const other = saved.runs.find(run => run.runId !== before.runId)!, otherSnapshot = await this.readCanvasSnapshot(other.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const triggerReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.triggerList', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team', teamId: before.teamId }, input: {},
    } });
    const triggers = triggerReply.ok ? triggerReply.data.json as { triggers: unknown[] } : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !native || !triggerReply.ok || !triggerReply.data.ok || triggerReply.data.status !== 200
      || !Array.isArray(triggers?.triggers)) throw new Error('The exact native Start attempts and owned Team trigger directory are required');
    if (phase === 'before' && !saved.startCron) saved.startCron = { nativeSnapshot: native, otherSnapshot, callIds: [] };
    const cron = saved.startCron;
    if (!cron) throw new Error('The original native Cron save baseline is unavailable');
    const count = phase === 'before' || phase === 'draft' ? 0 : phase === 'saved' || phase === 'reopened' ? 1 : 2;
    const persisted = count === 1, status = persisted ? 'pending' : 'ready', expected = structuredClone(before.snapshot);
    expected.graph.status = status; expected.graph.nodes[0].status = status;
    if (persisted) expected.graph.nodes[0].config = { trigger: { mode: 'cron', cron: '*/17 * * * *' } };
    const expectedNative = structuredClone(cron.nativeSnapshot), original = expectedNative.nodeExecutions[0];
    const appended = native.events.slice(cron.nativeSnapshot.events.length), prior = count === 2 ? cron.saved : cron.nativeSnapshot;
    expectedNative.graph = expected.graph;
    expectedNative.nodeExecutions = [{ ...original, status, updatedAt: count ? appended[count - 1]?.createdAt : original.updatedAt }];
    expectedNative.events = [...cron.nativeSnapshot.events, ...appended];
    expectedNative.diagnostics.counts.events += count;
    const firstSequence = Math.max(1, cron.nativeSnapshot.nextEventCursor);
    expectedNative.nextEventCursor = count ? firstSequence + count : cron.nativeSnapshot.nextEventCursor;
    const callsById = new Map(saved.observations.filter((value): value is { phase: string; call: TeamSearchCall } =>
      Boolean(value && typeof value === 'object' && 'phase' in value && value.phase === 'node-save-call' && 'call' in value))
      .map(value => [value.call.callId, value.call]));
    const eventDelta = appended.length === count && new Set(appended.map(event => event.eventId)).size === count && appended.every((event, index) => {
      const call = callsById.get(cron.callIds[index]);
      return call && event.type === 'graph_patch_accepted' && event.runId === before.runId && isDeepStrictEqual(event.payload, {})
        && event.eventId === `team-event-${before.runId}-${call.detail.commandId}-${firstSequence + index}`
        && event.revision === firstSequence + index && Number.isSafeInteger(event.createdAt)
        && event.createdAt >= call.start && call.end !== null && event.createdAt <= call.end;
    });
    const view = await this.electron.page.evaluate(() => ({
      dialogs: Array.from(document.querySelectorAll('[role="dialog"]')).map(dialog => ({ heading: dialog.querySelector('h2')?.textContent,
        title: dialog.querySelector<HTMLInputElement>('input')?.value, selects: Array.from(dialog.querySelectorAll('select')).map(select => select.value),
        numbers: Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="number"]')).map(input => ({ value: input.value, invalid: input.getAttribute('aria-invalid'), min: input.min, max: input.max })),
        cron: Array.from(dialog.querySelectorAll('pre')).map(element => element.textContent?.trim()), containsFocus: dialog.contains(document.activeElement),
        alerts: Array.from(dialog.querySelectorAll('[role="alert"],[role="status"]')).map(element => element.textContent?.trim()) })),
      alerts: document.querySelector('[data-team-graph-canvas="true"]')?.closest('section')?.querySelectorAll('[role="alert"]').length,
    }));
    const editor = ['draft', 'reopened', 'manual-reopened'].includes(phase), manual = phase === 'manual-reopened';
    const expectedDialogs = editor ? [{ heading: node.title, title: node.title, selects: manual ? ['manual'] : ['cron', 'custom', 'intervalMinutes'],
      numbers: manual ? [] : [{ value: '17', invalid: 'false', min: '1', max: '59' }], cron: manual ? [] : ['*/17 * * * *'], containsFocus: true, alerts: [] }] : [];
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      workspace: { config: string }; run: { graphCanvas: { statusValues: { ready: string; pending: string } } };
    };
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const agrees = node.kind === 'start' && node.nodeId === 'start' && isDeepStrictEqual(node.config, {}) && before.snapshot.graph.nodes.length === 1
      && before.snapshot.graph.edges.length === 0 && cron.nativeSnapshot.nodeExecutions.length === 1 && original.status === 'ready'
      && original.attemptId === 'start:attempt:1' && original.nodeExecutionId === original.attemptId && original.reason === 'initial'
      && original.currentAttempt && original.attemptNumber === 1 && original.batchId === 1 && original.outputSummary === null
      && original.createdAt > 0 && original.createdAt === original.updatedAt && native.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'created' && native.lifecycle === 'active' && native.startGate.status === 'intake' && triggers.triggers.length === 0
      && isDeepStrictEqual({ ...snapshot, graphVersion: before.snapshot.graphVersion }, expected)
      && (persisted ? snapshot.graphVersion !== before.snapshot.graphVersion : snapshot.graphVersion === before.snapshot.graphVersion)
      && eventDelta && isDeepStrictEqual(native, expectedNative) && (!['reopened', 'manual-reopened'].includes(phase) || isDeepStrictEqual(native, manual ? cron.restored : cron.saved))
      && (count !== 2 || Boolean(prior) && isDeepStrictEqual(appended.slice(0, 1), prior!.events.slice(cron.nativeSnapshot.events.length)))
      && isDeepStrictEqual(otherSnapshot, cron.otherSnapshot) && isDeepStrictEqual(view.dialogs, expectedDialogs) && view.alerts === 0
      && canvas.ready && canvas.nodes.length === 1 && canvas.nodes[0].id === node.nodeId
      && canvas.nodes[0].label === `${node.title}: ${labels.workspace.config}, ${labels.run.graphCanvas.statusValues[status]}`
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && cron.callIds.length === count && mutations.length === count && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...cron.callIds].sort());
    if (phase === 'saved') cron.saved = native;
    if (phase === 'restored') cron.restored = native;
    saved.observations.push({ phase: `start-cron-save-${phase}`, snapshot, nativeSnapshot: native, otherSnapshot, triggers, view, canvas, teams, nativeRuns: runs,
      nativeFacts: facts, chat, labels, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'reopened' || phase === 'manual-reopened' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-start-cron-save-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The saved Cron configuration, pending/ready transition, original attempt identity, unarmed trigger or restored native graph and Team facts disagree');
  }

  async observeTeamStartWebhook(phase: 'empty' | 'path-preview' | 'public-preview' | 'invalid-base' | 'invalid-path' | 'invalid-save-rejected' | 'empty-save-rejected' | 'reopened' | 'reopened-webhook', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-start-webhook-draft' || !before) throw new Error('Observe Webhook drafts only in the exact owned manual Start editor');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as { run: { graphCanvas: {
      startWebhookPathPreview: string; startWebhookPublicUrl: string; startWebhookPublicUrlUnavailable: string;
      startWebhookPathRequired: string; startWebhookPathInvalid: string; startWebhookPublicBaseUrlInvalid: string; copyWebhookToken: string;
    } } };
    const view = await this.electron.page.locator('[role="dialog"]').evaluate((dialog, text) => {
      const definition = (label: string) => Array.from(dialog.querySelectorAll('dt')).find(element => element.textContent?.trim() === label)?.nextElementSibling;
      const path = dialog.querySelector<HTMLInputElement>('input[required]'), base = dialog.querySelector<HTMLInputElement>('input[type="url"]');
      const publicUrl = definition(text.startWebhookPublicUrl);
      return {
        heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value,
        selects: Array.from(dialog.querySelectorAll('select')).map(select => select.value),
        path: path ? { value: path.value, invalid: path.getAttribute('aria-invalid') } : null,
        base: base ? { value: base.value, invalid: base.getAttribute('aria-invalid') } : null,
        route: definition(text.startWebhookPathPreview)?.textContent?.trim() ?? null,
        publicUrl: publicUrl?.querySelector('span')?.textContent?.trim() ?? null,
        copyUrlDisabled: publicUrl?.querySelector<HTMLButtonElement>('button')?.disabled ?? null,
        tokenCopyDisabled: Array.from(dialog.querySelectorAll('button')).find(button => button.textContent?.trim() === text.copyWebhookToken)?.disabled ?? null,
        statuses: Array.from(dialog.querySelectorAll('[role="status"]')).filter(element => !element.closest('button')).map(element => element.textContent?.trim()),
        alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map(element => element.textContent?.trim()),
        containsFocus: dialog.contains(document.activeElement),
      };
    }, labels.run.graphCanvas);
    const errorLabels = labels.run.graphCanvas, reopened = phase === 'reopened';
    const empty = phase === 'empty' || phase === 'empty-save-rejected' || phase === 'reopened-webhook', invalidPath = phase === 'invalid-path' || phase === 'invalid-save-rejected';
    const path = empty ? '' : invalidPath ? 'e2e/../blocked' : ' ///e2e-preview/// ';
    const base = phase === 'empty' || phase === 'path-preview' || phase === 'reopened-webhook' ? '' : phase === 'invalid-base' ? 'file:///e2e-preview' : 'https://e2e.example.invalid/root///';
    const route = '/api/team-runtime/webhooks/' + (empty ? '{path}' : invalidPath ? 'e2e/../blocked' : 'e2e-preview');
    const publicUrl = !base || phase === 'invalid-base' ? errorLabels.startWebhookPublicUrlUnavailable : 'https://e2e.example.invalid/root' + route;
    const expected = reopened ? { selects: ['manual'], path: null, base: null, route: null, publicUrl: null, copyUrlDisabled: null, tokenCopyDisabled: null }
      : { selects: ['webhook'], path: { value: path, invalid: String(empty || invalidPath) }, base: { value: base, invalid: String(phase === 'invalid-base') },
        route, publicUrl, copyUrlDisabled: !base || phase === 'invalid-base', tokenCopyDisabled: true };
    const statuses = empty ? [errorLabels.startWebhookPathRequired] : invalidPath ? [errorLabels.startWebhookPathInvalid]
      : phase === 'invalid-base' ? [errorLabels.startWebhookPublicBaseUrlInvalid] : [];
    const alerts = phase === 'invalid-save-rejected' ? [errorLabels.startWebhookPathInvalid] : phase === 'empty-save-rejected' ? [errorLabels.startWebhookPathRequired] : [];
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const triggerReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.triggerList', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team', teamId: before.teamId }, input: {},
    } });
    const triggers = triggerReply.ok ? triggerReply.data.json as { triggers: unknown[] } : null;
    if (!triggerReply.ok || !triggerReply.data.ok || triggerReply.data.status !== 200 || !Array.isArray(triggers?.triggers)) throw new Error('The exact owned Webhook trigger directory is unavailable');
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const { heading, title, containsFocus, statuses: actualStatuses, alerts: actualAlerts, ...fields } = view;
    const agrees = heading === before.snapshot.graph.nodes[0].title && title === heading && containsFocus
      && isDeepStrictEqual(fields, expected) && isDeepStrictEqual(actualStatuses, statuses) && isDeepStrictEqual(actualAlerts, alerts)
      && triggers.triggers.length === 0 && index >= 0 && !mutations.length && isDeepStrictEqual(snapshot, before.snapshot)
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat);
    saved.observations.push({ phase: `start-webhook-${phase}`, view, errorLabels, triggers, snapshot, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'public-preview' || phase === 'invalid-save-rejected' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-start-webhook-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Webhook preview, validation feedback or unchanged native graph and Team facts disagree');
  }

  async observeTeamNodeDetails(phase: 'config' | 'edited' | 'output' | 'input' | 'activity' | 'approval' | 'config-restored' | 'reopened' | 'output-close', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-node-details' || !before) throw new Error('Observe details only for the exact owned unstarted Start node');
    const draft = this.prepareTeamNodeDraft(), node = before.snapshot.graph.nodes[0];
    const view = await this.electron.page.locator('[role="dialog"]').evaluate(dialog => {
      const panel = dialog.querySelector<HTMLElement>('[role="tabpanel"][data-state="active"]');
      if (!panel) throw new Error('The real selected node detail panel is unavailable');
      const active = document.activeElement;
      return {
        heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value,
        tabs: Array.from(dialog.querySelectorAll('[role="tab"]')).map(tab => ({ text: tab.textContent?.trim(), selected: tab.getAttribute('aria-selected'), disabled: tab.hasAttribute('disabled') })),
        paragraphs: Array.from(panel.querySelectorAll('p')).map(element => element.textContent?.trim()),
        headings: Array.from(panel.querySelectorAll('h3')).map(element => element.textContent?.trim()),
        alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map(element => element.textContent?.trim()),
        busy: panel.querySelectorAll('[aria-busy="true"]').length, listItems: panel.querySelectorAll('li').length,
        activity: Array.from(panel.querySelectorAll('ol > li')).map(item => ({
          heading: item.querySelector('h3')?.textContent?.trim(), status: item.querySelector(':scope > div > span')?.textContent?.trim(),
          fields: Array.from(item.querySelectorAll('dt')).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
          summary: item.querySelector('summary')?.textContent?.trim(), open: item.querySelector('details')?.open,
          raw: item.querySelector('pre')?.textContent, rawVisible: Boolean(item.querySelector('pre')?.getClientRects().length),
        })),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        footerButtons: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), label: button.getAttribute('aria-label'), disabled: button.hasAttribute('disabled') })),
        containsFocus: dialog.contains(active), focusedTab: active?.getAttribute('role') === 'tab' ? active.textContent?.trim() : null,
        focusedSummary: active?.tagName === 'SUMMARY' ? active.textContent?.trim() : null,
        inputConnected: Boolean(dialog.querySelector('input')), inputVisible: Boolean(dialog.querySelector('input')?.getClientRects().length),
      };
    });
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      workspace: { config: string; output: string; input: string; activity: string; approval: string; noOutput: string; noUpstreamNodes: string; configuredInputs: string;
        emptyApprovals: string; attempt: string; executionReason: string; executionReasons: { initial: string }; created: string; updated: string; rawRecord: string };
      run: { graphCanvas: { cancelNode: string; closeNode: string; saveNode: string; deleteNode: string; statusValues: { ready: string } } };
    };
    const tab = phase === 'output-close' ? 'output' : ['output', 'input', 'activity', 'approval'].includes(phase) ? phase : 'config', details = tab !== 'config';
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const target = { kind: 'team-run', teamId: before.teamId, runId: before.runId }, nativeScope = { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint };
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: nativeScope, target, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const reviewReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.nodeReviewHistory', scope: nativeScope, target, input: { teamId: before.teamId, runId: before.runId, nodeId: node.nodeId, query: { kind: 'list' } },
    } });
    const reviews = reviewReply.ok ? reviewReply.data.json as TeamNodeDetailReviews : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || native?.run?.teamId !== before.teamId || native.run.runId !== before.runId
      || !reviewReply.ok || !reviewReply.data.ok || reviewReply.data.status !== 200 || reviews?.runId !== before.runId || reviews.nodeId !== node.nodeId) {
      throw new Error('The exact owned Run snapshot and Start review history must be available');
    }
    if (!saved.nodeDetails) saved.nodeDetails = { snapshot: native, reviews };
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const keys = ['config', 'output', 'input', 'activity', 'approval'] as const;
    const expectedTabs = keys.map(key => ({ text: labels.workspace[key], selected: String(tab === key), disabled: false }));
    const empty = tab === 'output' ? labels.workspace.noOutput : tab === 'input' ? labels.workspace.noUpstreamNodes : labels.workspace.emptyApprovals;
    const initial = native.nodeExecutions[0], attemptId = `${node.nodeId}:attempt:1`;
    const initialAttempt = native.nodeExecutions.length === 1 && initial?.runId === before.runId && initial.nodeId === node.nodeId
      && initial.attemptId === attemptId && initial.nodeExecutionId === attemptId && initial.attemptNumber === 1 && initial.batchId === 1
      && initial.currentAttempt === true && initial.reason === 'initial' && initial.status === 'ready' && initial.outputSummary === null
      && Number.isSafeInteger(initial.createdAt) && initial.createdAt > 0 && initial.updatedAt === initial.createdAt;
    const date = (value: number) => new Date(value).toLocaleString(language, { timeZone: view.timeZone });
    const activity = tab === 'activity' && initial ? [{
      heading: labels.workspace.attempt.replace('{{count}}', String(initial.attemptNumber)), status: labels.run.graphCanvas.statusValues.ready,
      fields: [{ term: labels.workspace.executionReason, value: labels.workspace.executionReasons.initial },
        { term: labels.workspace.created, value: date(initial.createdAt) }, { term: labels.workspace.updated, value: date(initial.updatedAt) }],
      summary: labels.workspace.rawRecord, open: true, raw: JSON.stringify(initial, null, 2), rawVisible: true,
    }] : [];
    const footer = labels.run.graphCanvas;
    const expectedFooter = details ? [{ text: footer.closeNode, label: null, disabled: false }]
      : [{ text: '', label: footer.deleteNode, disabled: false }, { text: footer.cancelNode, label: null, disabled: false }, { text: footer.saveNode, label: null, disabled: false }];
    const agrees = view.heading === draft.original && view.title === (phase === 'config' || phase === 'reopened' || phase === 'output-close' ? draft.original : draft.draft)
      && isDeepStrictEqual(view.tabs, expectedTabs) && view.containsFocus && view.inputConnected && view.inputVisible === !details
      && (!details || (tab === 'activity' ? view.focusedSummary === labels.workspace.rawRecord : view.focusedTab === labels.workspace[tab as keyof typeof labels.workspace])
        && isDeepStrictEqual(view.paragraphs, tab === 'activity' ? [] : [empty])
        && isDeepStrictEqual(view.headings, tab === 'input' ? [labels.workspace.configuredInputs] : activity.map(item => item.heading))
        && view.listItems === activity.length && isDeepStrictEqual(view.activity, activity))
      && !view.busy && !view.alerts.length && isDeepStrictEqual(view.footerButtons, expectedFooter)
      && isDeepStrictEqual(native, saved.nodeDetails.snapshot) && isDeepStrictEqual(reviews, saved.nodeDetails.reviews)
      && native.run.status === 'created' && native.run.revision === 1 && native.lifecycle === 'active' && native.startGate.status === 'intake' && initialAttempt
      && ['nodeDeliveries', 'approvals', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
        .every(key => Array.isArray(native[key as keyof TeamNodeDetailSnapshot]) && (native[key as keyof TeamNodeDetailSnapshot] as unknown[]).length === 0)
      && reviews.entries.length === 0 && reviews.page.status === 'complete' && reviews.page.nextCursor === null && /^[a-f0-9]{64}$/.test(reviews.page.revision)
      && isDeepStrictEqual(native.graph, snapshot.graph) && isDeepStrictEqual(snapshot, before.snapshot) && isDeepStrictEqual(teams, before.teams)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat) && index >= 0 && !mutations.length;
    saved.observations.push({ phase: `node-details-${phase}`, view, language, labels, nativeSnapshot: native, reviews, snapshot, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'activity' || phase === 'approval' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-node-details-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Node detail content, initial ready attempt, retained draft or exact unchanged native Run facts disagree');
  }

  async observeTeamRuleDraft(phase: 'palette-open' | 'palette-toggle-closed' | 'palette-escape-closed' | 'empty' | 'invalid-save-rejected' | 'pass-through' | 'all-upstream' | 'no-blocking-gate' | 'artifact-exists' | 'edited-title' | 'cancelled' | 'reopened' | 'escape-closed', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (saved.evidence !== 'team-rule-draft' || !before) throw new Error('Observe rule drafts only on the exact owned settled Run');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      workspace: { config: string }; run: { graphCanvas: { nodePalette: string; nodeKindLabels: Record<string, string>; nodePaletteDescriptions: Record<string, string>;
        scriptReviewRuleRequired: string; scriptReviewRules: Record<string, string>; scriptReviewRuleDescriptions: Record<string, string>; nodeNoConnections: string; cancelNode: string; saveNode: string } };
    };
    const text = labels.run.graphCanvas;
    const view = await this.electron.page.evaluate(paletteName => {
      const palette = Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')).find(button => button.textContent?.trim() === paletteName);
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
      const dialog = dialogs[0], panel = dialog?.querySelector('[role="tabpanel"][data-state="active"]');
      const rule = panel?.querySelector('select');
      return {
        palette: palette ? { expanded: palette.getAttribute('aria-expanded'), disabled: palette.disabled,
          choices: Array.from(palette.parentElement?.querySelectorAll<HTMLButtonElement>(':scope > div > div > button') ?? []).map(button => ({ title: button.title, text: button.textContent?.trim(), disabled: button.disabled })) } : null,
        canvasNodeIds: Array.from(document.querySelectorAll<HTMLElement>('[data-team-graph-canvas="true"] [data-node-id]')).map(node => node.dataset.nodeId),
        dialogs: dialogs.length,
        editor: dialog ? { heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value,
          tabs: Array.from(dialog.querySelectorAll('[role="tab"]')).map(tab => ({ text: tab.textContent?.trim(), selected: tab.getAttribute('aria-selected'), disabled: tab.hasAttribute('disabled') })),
          rule: rule ? { value: rule.value, invalid: rule.getAttribute('aria-invalid'), required: rule.required, disabled: rule.disabled,
            options: Array.from(rule.options).map(option => ({ value: option.value, text: option.text, disabled: option.disabled })) } : null,
          paragraphs: Array.from(panel?.querySelectorAll('p') ?? []).map(element => element.textContent?.trim()),
          alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map(element => element.textContent?.trim()),
          inputs: dialog.querySelectorAll('input').length, textareas: dialog.querySelectorAll('textarea').length, selects: dialog.querySelectorAll('select').length,
          footerButtons: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), label: button.getAttribute('aria-label'), disabled: button.hasAttribute('disabled') })),
          busy: dialog.getAttribute('aria-busy'), containsFocus: dialog.contains(document.activeElement),
        } : null,
      };
    }, text.nodePalette);
    const kinds = ['start', 'work', 'review', 'humanDecision', 'scriptReview', 'join', 'end'];
    const rules = [['pass_through', 'passThrough'], ['assert_all_upstream_completed', 'allUpstreamCompleted'], ['assert_no_blocking_gate', 'noBlockingGate'], ['assert_artifact_exists', 'artifactExists']];
    const ruleIndex = ['pass-through', 'all-upstream', 'no-blocking-gate', 'artifact-exists', 'edited-title'].indexOf(phase);
    const rule = ruleIndex >= 0 ? rules[Math.min(ruleIndex, 3)] : undefined;
    const editorOpen = !phase.startsWith('palette-') && phase !== 'cancelled' && phase !== 'escape-closed';
    const rejectedSave = phase === 'invalid-save-rejected';
    const expectedEditor = editorOpen ? {
      heading: text.nodeKindLabels.scriptReview, title: phase === 'edited-title' ? 'E2E 规则检查草稿 🍵' : text.nodeKindLabels.scriptReview,
      tabs: [{ text: labels.workspace.config, selected: 'true', disabled: false }],
      rule: { value: rule?.[0] ?? '', invalid: String(!rule), required: true, disabled: false,
        options: [{ value: '', text: text.scriptReviewRuleRequired, disabled: false }, ...rules.map(([value, key]) => ({ value, text: text.scriptReviewRules[key], disabled: false }))] },
      paragraphs: [rule ? text.scriptReviewRuleDescriptions[rule[1]] : text.scriptReviewRuleRequired, text.nodeNoConnections],
      alerts: [...(!rule ? [text.scriptReviewRuleRequired] : []), ...(rejectedSave ? [text.scriptReviewRuleRequired] : [])],
      inputs: 1, textareas: 0, selects: 1,
      footerButtons: [{ text: text.cancelNode, label: null, disabled: false }, { text: text.saveNode, label: null, disabled: false }],
      busy: 'false', containsFocus: true,
    } : null;
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const agrees = isDeepStrictEqual(view.palette, { expanded: String(phase === 'palette-open'), disabled: false,
      choices: phase === 'palette-open' ? kinds.map(kind => ({ title: text.nodePaletteDescriptions[kind], text: text.nodeKindLabels[kind], disabled: false })) : [] })
      && view.dialogs === Number(editorOpen) && isDeepStrictEqual(view.editor, expectedEditor)
      && isDeepStrictEqual(view.canvasNodeIds, before.snapshot.graph.nodes.map(node => node.nodeId))
      && isDeepStrictEqual(snapshot, before.snapshot) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs)
      && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat) && index >= 0 && !mutations.length;
    saved.observations.push({ phase: `rule-draft-${phase}`, view, labels, snapshot, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'invalid-save-rejected' || phase === 'artifact-exists' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-rule-draft-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Rule palette, missing-rule Save rejection, draft content or unchanged native Team facts disagree');
  }

  async observeTeamRuleNode(phase: 'draft' | 'selected' | 'created' | 'reopened' | 'edit-draft' | 'saved' | 'saved-reopened' | 'deleted', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (!['team-rule-lifecycle', 'team-rule-run', 'team-rule-no-artifact'].includes(saved.evidence) || !before || saved.nodeRule?.pending) throw new Error('Observe only the reconciled owned rule node lifecycle');
    saved.nodeRule ??= { title: `E2E 规则检查 🍵 ${saved.name}`, callIds: [] };
    const rule = saved.nodeRule;
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      workspace: { config: string; output: string; input: string; activity: string; approval: string };
      run: { graphCanvas: { nodeKindLabels: { scriptReview: string }; scriptReviewRuleRequired: string; scriptReviewRules: Record<string, string>;
        scriptReviewRuleDescriptions: Record<string, string>; nodeNoConnections: string; cancelNode: string; saveNode: string; deleteNode: string } };
    };
    const view = await this.electron.page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0], panel = dialog?.querySelector('[role="tabpanel"][data-state="active"]');
      const select = panel?.querySelector('select');
      return { dialogs: dialogs.length, editor: dialog ? {
        heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value,
        tabs: Array.from(dialog.querySelectorAll('[role="tab"]')).map(tab => ({ text: tab.textContent?.trim(), selected: tab.getAttribute('aria-selected'), disabled: tab.hasAttribute('disabled') })),
        rule: select ? { value: select.value, invalid: select.getAttribute('aria-invalid'), required: select.required, disabled: select.disabled,
          options: Array.from(select.options).map(option => ({ value: option.value, text: option.text, disabled: option.disabled })) } : null,
        paragraphs: Array.from(panel?.querySelectorAll('p') ?? []).map(element => element.textContent?.trim()),
        alerts: Array.from(dialog.querySelectorAll('[role="alert"]')).map(element => element.textContent?.trim()),
        inputs: dialog.querySelectorAll('input').length, selects: dialog.querySelectorAll('select').length, textareas: dialog.querySelectorAll('textarea').length,
        footerButtons: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), label: button.getAttribute('aria-label'), disabled: button.hasAttribute('disabled') })),
        busy: dialog.getAttribute('aria-busy'), containsFocus: dialog.contains(document.activeElement),
      } : null };
    });
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const added = snapshot.graph.nodes.filter(node => !before.snapshot.graph.nodes.some(original => original.nodeId === node.nodeId));
    if (phase === 'created' && added.length === 1 && !rule.nodeId) {
      rule.nodeId = added[0].nodeId;
      rule.selector = `[data-node-id=${JSON.stringify(rule.nodeId)}]`;
      rule.position = snapshot.graph.layout.nodePositions[rule.nodeId];
    }
    const choices = [['pass_through', 'passThrough'], ['assert_all_upstream_completed', 'allUpstreamCompleted'], ['assert_no_blocking_gate', 'noBlockingGate'], ['assert_artifact_exists', 'artifactExists']];
    const text = labels.run.graphCanvas, persisted = !['draft', 'selected', 'deleted'].includes(phase), changed = phase === 'saved' || phase === 'saved-reopened';
    const editing = phase === 'edit-draft', selected = phase === 'selected' || persisted, ruleKey = changed || editing ? choices[2] : isTeamRuleExecution(saved.evidence) ? choices[teamRuleExecution(saved.evidence).choice] : choices[0];
    const open = ['draft', 'selected', 'reopened', 'edit-draft', 'saved-reopened'].includes(phase);
    const tabs = phase === 'draft' || phase === 'selected' ? ['config'] as const : ['config', 'output', 'input', 'activity', 'approval'] as const;
    const expectedEditor = open ? {
      heading: persisted ? rule.title : text.nodeKindLabels.scriptReview, title: phase === 'draft' ? text.nodeKindLabels.scriptReview : rule.title,
      tabs: tabs.map(key => ({ text: labels.workspace[key], selected: String(key === 'config'), disabled: false })),
      rule: { value: selected ? ruleKey[0] : '', invalid: String(!selected), required: true, disabled: false,
        options: [{ value: '', text: text.scriptReviewRuleRequired, disabled: false }, ...choices.map(([value, key]) => ({ value, text: text.scriptReviewRules[key], disabled: false }))] },
      paragraphs: [selected ? text.scriptReviewRuleDescriptions[ruleKey[1]] : text.scriptReviewRuleRequired, text.nodeNoConnections, ...(persisted ? [text.nodeNoConnections] : [])],
      alerts: selected ? [] : [text.scriptReviewRuleRequired], inputs: 1, selects: 1, textareas: 0,
      footerButtons: [...(persisted ? [{ text: '', label: text.deleteNode, disabled: false }] : []),
        { text: text.cancelNode, label: null, disabled: false }, { text: text.saveNode, label: null, disabled: false }],
      busy: 'false', containsFocus: true,
    } : null;
    const expected = structuredClone(before.snapshot);
    if (persisted) {
      expected.graph.nodes.push({ nodeId: rule.nodeId!, kind: 'script_review', title: rule.title, config: { rule: ruleKey[0] }, roleId: null, taskId: null,
        reworkLimits: { failed: 3 }, sourcePorts: ['passed', 'failed'], targetPorts: ['input'], sourcePortActions: { passed: ['activate', 'gate', 'finish'], failed: ['activate', 'rework', 'gate', 'finish'] },
        status: 'pending', statusReason: null } as typeof expected.graph.nodes[number]);
      expected.graph.layout.nodePositions[rule.nodeId!] = rule.position!;
    }
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    if (phase === 'created' && native) { rule.snapshot = snapshot; rule.attempts = native.nodeExecutions; }
    const count = phase === 'draft' || phase === 'selected' ? 0 : phase === 'deleted' ? 3 : changed ? 2 : 1;
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const agrees = view.dialogs === Number(open) && isDeepStrictEqual(view.editor, expectedEditor)
      && isDeepStrictEqual({ ...snapshot, graphVersion: before.snapshot.graphVersion }, expected)
      && (persisted ? snapshot.graphVersion !== before.snapshot.graphVersion : snapshot.graphVersion === before.snapshot.graphVersion)
      && (!persisted || Boolean(rule.nodeId?.startsWith('draft-node:script_review:')) && rule.position !== undefined && added.length === 1
        && Number.isSafeInteger(rule.position.x) && Number.isSafeInteger(rule.position.y) && rule.snapshot !== undefined
        && (changed ? snapshot.graphVersion !== rule.snapshot.graphVersion : snapshot.graphVersion === rule.snapshot.graphVersion))
      && isDeepStrictEqual(canvas.nodes.map(node => node.id).sort(), expected.graph.nodes.map(node => node.nodeId).sort())
      && (!persisted || canvas.nodes.some(node => node.id === rule.nodeId && node.label?.startsWith(`${rule.title}: `)))
      && reply.ok && reply.data.ok && reply.data.status === 200 && native?.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'created' && native.startGate.status === 'intake' && isDeepStrictEqual(native.graph, snapshot.graph)
      && native.nodeExecutions.length === (persisted ? 2 : 1) && native.nodeExecutions.every(attempt => attempt.reason === 'initial' && attempt.currentAttempt && attempt.runId === before.runId
        && (attempt.nodeId === 'start' ? attempt.status === 'ready' : persisted && attempt.nodeId === rule.nodeId && attempt.status === 'pending'))
      && (!persisted || isDeepStrictEqual(native.nodeExecutions, rule.attempts))
      && ['nodeDeliveries', 'approvals', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
        .every(key => Array.isArray(native[key as keyof TeamNodeDetailSnapshot]) && (native[key as keyof TeamNodeDetailSnapshot] as unknown[]).length === 0)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && mutations.length === count && rule.callIds.length === count && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...rule.callIds].sort());
    saved.observations.push({ phase: `rule-node-${phase}`, view, labels, snapshot, nativeSnapshot: native, canvas, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'created' || phase === 'saved-reopened' || phase === 'deleted' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-rule-node-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Rule node UI, exact saved rule, same-call graph outcome or original Team facts disagree');
    return { title: rule.title, selector: rule.selector ?? '' };
  }

  async observeTeamEndNode(phase: 'draft' | 'created' | 'reopened' | 'deleted', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if ((!isTeamHumanExecution(saved.evidence) && !['team-end-lifecycle', 'team-edge-lifecycle', 'team-edge-edit', 'team-control-run', 'team-start-cron-run', 'team-node-position', 'team-canvas-direction', 'team-canvas-arrange', 'team-graph-yaml-export', 'team-rule-run', 'team-rule-no-artifact'].includes(saved.evidence)) || !before || saved.nodeEnd?.pending || saved.human?.pending) throw new Error('Observe only the reconciled owned End node lifecycle');
    const baseline = isTeamHumanExecution(saved.evidence) ? saved.human?.connected?.snapshot : isTeamRuleExecution(saved.evidence) ? saved.ruleRun?.snapshot : before.snapshot;
    if (!baseline) throw new Error('The exact persisted graph before adding the owned End is unavailable');
    saved.nodeEnd ??= { title: `E2E 结束 🍵 ${saved.name}`, callIds: [] };
    const end = saved.nodeEnd;
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      workspace: { config: string; output: string; input: string; activity: string; approval: string };
      run: { graphCanvas: { endConfigurationHint: string; nodeKindLabels: { end: string }; cancelNode: string; saveNode: string; deleteNode: string } };
    };
    const view = await this.electron.page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0];
      return { dialogs: dialogs.length, editor: dialog ? {
        heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value,
        paragraphs: Array.from(dialog.querySelectorAll('[role="tabpanel"][data-state="active"] p')).map(element => element.textContent?.trim()),
        tabs: Array.from(dialog.querySelectorAll('[role="tab"]')).map(tab => ({ text: tab.textContent?.trim(), selected: tab.getAttribute('aria-selected'), disabled: tab.hasAttribute('disabled') })),
        inputs: dialog.querySelectorAll('input').length, selects: dialog.querySelectorAll('select').length, textareas: dialog.querySelectorAll('textarea').length,
        alerts: dialog.querySelectorAll('[role="alert"]').length, busy: dialog.getAttribute('aria-busy'), containsFocus: dialog.contains(document.activeElement),
        footerButtons: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), label: button.getAttribute('aria-label'), disabled: button.hasAttribute('disabled') })),
      } : null };
    });
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const added = snapshot.graph.nodes.filter(node => !baseline.graph.nodes.some(original => original.nodeId === node.nodeId));
    if (phase === 'created' && added.length === 1 && !end.nodeId) {
      end.nodeId = added[0].nodeId;
      end.selector = `[data-node-id=${JSON.stringify(end.nodeId)}]`;
      end.position = snapshot.graph.layout.nodePositions[end.nodeId];
    }
    const text = labels.run.graphCanvas, editorOpen = phase === 'draft' || phase === 'reopened', created = phase === 'created' || phase === 'reopened';
    const keys = phase === 'draft' ? ['config'] as const : ['config', 'output', 'input', 'activity', 'approval'] as const;
    const expectedEditor = editorOpen ? {
      heading: phase === 'draft' ? text.nodeKindLabels.end : end.title, title: phase === 'draft' ? text.nodeKindLabels.end : end.title,
      paragraphs: [text.endConfigurationHint], tabs: keys.map(key => ({ text: labels.workspace[key], selected: String(key === 'config'), disabled: false })),
      inputs: 1, selects: 0, textareas: 0, alerts: 0, busy: 'false', containsFocus: true,
      footerButtons: [...(phase === 'reopened' ? [{ text: '', label: text.deleteNode, disabled: false }] : []),
        { text: text.cancelNode, label: null, disabled: false }, { text: text.saveNode, label: null, disabled: false }],
    } : null;
    const expected = structuredClone(baseline);
    if (created) {
      expected.graph.nodes.push({ nodeId: end.nodeId!, kind: 'end', title: end.title, config: {}, roleId: null, taskId: null, reworkLimits: {},
        sourcePorts: [], targetPorts: ['input'], sourcePortActions: {}, status: 'pending', statusReason: null } as typeof expected.graph.nodes[number]);
      expected.graph.layout.nodePositions[end.nodeId!] = end.position!;
    }
    const patch = isTeamHumanExecution(saved.evidence) ? saved.human! : isTeamRuleExecution(saved.evidence) ? saved.nodeRule! : end;
    const callsExpected = isTeamHumanExecution(saved.evidence) ? phase === 'draft' ? 2 : 3 : isTeamRuleExecution(saved.evidence) ? phase === 'draft' ? 2 : 3 : phase === 'draft' ? 0 : phase === 'created' ? 1 : phase === 'reopened' ? saved.evidence === 'team-edge-edit' ? 5 : ['team-edge-lifecycle', 'team-node-position', 'team-graph-yaml-export'].includes(saved.evidence) ? 3 : 1 : saved.evidence === 'team-edge-edit' ? 6 : ['team-edge-lifecycle', 'team-node-position', 'team-graph-yaml-export'].includes(saved.evidence) ? 4 : 2;
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const nativeReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = nativeReply.ok ? nativeReply.data.json as TeamNodeDetailSnapshot : null;
    const expectedNativeGraph = structuredClone(expected.graph);
    if (isTeamHumanExecution(saved.evidence)) expectedNativeGraph.nodes.find(node => node.kind === 'human_decision')!.config = {};
    if (isTeamRuleExecution(saved.evidence) || isTeamHumanExecution(saved.evidence)) expectedNativeGraph.edges = expectedNativeGraph.edges.map(edge => {
      const nativeEdge = { ...edge as Record<string, unknown> }; delete nativeEdge.dependency; return nativeEdge;
    });
    const agrees = view.dialogs === Number(editorOpen) && isDeepStrictEqual(view.editor, expectedEditor)
      && isDeepStrictEqual({ ...snapshot, graphVersion: baseline.graphVersion }, expected)
      && (created ? snapshot.graphVersion !== baseline.graphVersion : snapshot.graphVersion === baseline.graphVersion)
      && (!created || Boolean(end.nodeId?.startsWith('draft-node:end:')) && end.position !== undefined
        && Number.isSafeInteger(end.position.x) && Number.isSafeInteger(end.position.y)
        && added.length === 1 && canvas.nodes.some(node => node.id === end.nodeId && node.label?.startsWith(`${end.title}: `)))
      && isDeepStrictEqual(canvas.nodes.map(node => node.id).sort(), expected.graph.nodes.map(node => node.nodeId).sort())
      && nativeReply.ok && nativeReply.data.ok && nativeReply.data.status === 200 && native?.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'created' && native.startGate.status === 'intake' && isDeepStrictEqual(native.graph, expectedNativeGraph)
      && native.nodeExecutions.length === expected.graph.nodes.length && native.nodeExecutions.every(attempt => attempt.reason === 'initial'
        && attempt.runId === before.runId && attempt.currentAttempt && (attempt.nodeId === 'start' ? attempt.status === 'ready'
          : expected.graph.nodes.some(node => node.nodeId === attempt.nodeId) && attempt.status === 'pending'))
      && ['nodeDeliveries', 'approvals', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
        .every(key => Array.isArray(native[key as keyof TeamNodeDetailSnapshot]) && (native[key as keyof TeamNodeDetailSnapshot] as unknown[]).length === 0)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && mutations.length === callsExpected && patch.callIds.length === callsExpected
      && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...patch.callIds].sort())
      && (!isTeamRuleExecution(saved.evidence) || saved.ruleRun!.nativeSnapshot.nodeExecutions.every(original =>
        native.nodeExecutions.some(attempt => isDeepStrictEqual(attempt, original))));
    if (isTeamRuleExecution(saved.evidence) && phase === 'created' && agrees) { end.snapshot = snapshot; end.attempts = native!.nodeExecutions; }
    if (['team-edge-lifecycle', 'team-edge-edit', 'team-control-run', 'team-start-cron-run', 'team-canvas-arrange', 'team-graph-yaml-export'].includes(saved.evidence) && phase === 'created') {
      saved.edge = { name: `${before.snapshot.graph.nodes[0].title} → ${end.title}: completed`, snapshot };
    }
    saved.observations.push({ phase: `end-node-${phase}`, view, labels, snapshot, nativeSnapshot: native, canvas, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'created' || phase === 'deleted' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-end-node-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('End node UI, exact native add/remove graph delta, same-call outcome or unrelated Team facts disagree');
    return { title: end.title, selector: end.selector ?? '' };
  }

  async observeTeamEdge(phase: 'draft' | 'selected' | 'created' | 'reopened' | 'deleted' | 'edit-open' | 'edit-draft' | 'cancel-closed' | 'cancel-reopened'
    | 'escape-draft' | 'escape-closed' | 'escape-reopened' | 'save-draft' | 'saved' | 'saved-reopened' | 'restore-draft' | 'restored',
    calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, edge = saved.edge, end = saved.nodeEnd;
    if (!['team-edge-lifecycle', 'team-edge-edit', 'team-control-run', 'team-start-cron-run', 'team-canvas-arrange', 'team-graph-yaml-export'].includes(saved.evidence) || !before || !edge || !end?.nodeId || end.pending) throw new Error('Observe only the reconciled owned Start to End connection');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      run: { graphCanvas: { edgeConfiguration: string; sourceNode: string; targetNode: string; targetPort: string; edgeTriggerCondition: string; edgeAction: string;
        edgeDataTransfer: string; edgeAdvancedFields: string; portLabels: Record<string, string>; selectEdgeAction: string; edgeActionOptions: Record<string, string>;
        edgeActionDescriptions: Record<string, string>; includeUpstreamResult: string; cancelEdge: string; saveEdge: string; deleteEdge: string } };
    };
    const view = await this.electron.page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0];
      const fields = (parent: Element | null | undefined) => Array.from(parent?.querySelectorAll('dt') ?? []).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() }));
      const select = dialog?.querySelector('select'), checkbox = dialog?.querySelector<HTMLInputElement>('input[type="checkbox"]'), details = dialog?.querySelector('details');
      const sections = Array.from(dialog?.querySelectorAll('fieldset > section') ?? []);
      return { dialogs: dialogs.length,
        edges: Array.from(document.querySelectorAll('[data-team-graph-canvas="true"] svg path[role="button"]')).map(path => path.getAttribute('aria-label')),
        editor: dialog ? {
          heading: dialog.querySelector('h2')?.textContent, endpoints: fields(dialog.querySelector('header dl')),
          sections: sections.map(section => section.getAttribute('aria-label')),
          trigger: Array.from(sections[0]?.querySelectorAll('span') ?? []).map(element => element.textContent?.trim()),
          action: select ? { value: select.value, invalid: select.getAttribute('aria-invalid'), disabled: select.disabled,
            options: Array.from(select.options).map(option => ({ value: option.value, text: option.textContent?.trim(), disabled: option.disabled })) } : null,
          actionHint: sections[1]?.querySelector('p')?.textContent?.trim() ?? null,
          checkbox: checkbox ? { checked: checkbox.checked, disabled: checkbox.disabled, label: checkbox.parentElement?.querySelector('span')?.textContent?.trim() } : null,
          advanced: { open: details?.open, summary: details?.querySelector('summary')?.textContent?.trim(), fields: fields(details) },
          selects: dialog.querySelectorAll('select').length, inputs: dialog.querySelectorAll('input').length,
          alerts: dialog.querySelectorAll('[role="alert"]').length, containsFocus: dialog.contains(document.activeElement),
          footerButtons: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), label: button.getAttribute('aria-label'), disabled: button.hasAttribute('disabled') })),
        } : null };
    });
    if (phase === 'draft' && !edge.edgeId) edge.edgeId = view.editor?.advanced.fields[0]?.value;
    const text = labels.run.graphCanvas, persisted = !['draft', 'selected', 'deleted'].includes(phase);
    const open = !['created', 'deleted', 'cancel-closed', 'escape-closed', 'saved', 'restored'].includes(phase);
    const changedDraft = ['edit-draft', 'escape-draft', 'save-draft', 'saved-reopened'].includes(phase);
    const action = phase === 'draft' ? '' : changedDraft ? 'activate' : 'finish';
    const storedChanged = phase === 'saved' || phase === 'saved-reopened' || phase === 'restore-draft';
    const existing = persisted && phase !== 'created';
    const expectedEditor = open ? {
      heading: text.edgeConfiguration, endpoints: [{ term: text.sourceNode, value: before.snapshot.graph.nodes[0].title }, { term: text.targetNode, value: end.title }],
      sections: [text.edgeTriggerCondition, text.edgeAction, text.edgeDataTransfer], trigger: [text.edgeTriggerCondition, text.portLabels.completed],
      action: { value: action, invalid: 'false', disabled: false, options: [...(!action ? [{ value: '', text: text.selectEdgeAction, disabled: true }] : []),
        ...['activate', 'gate', 'finish'].map(value => ({ value, text: text.edgeActionOptions[value], disabled: false }))] },
      actionHint: action ? text.edgeActionDescriptions[action] : null, checkbox: { checked: !changedDraft, disabled: false, label: text.includeUpstreamResult },
      advanced: { open: phase === 'reopened', summary: text.edgeAdvancedFields, fields: [{ term: 'ID', value: edge.edgeId },
        { term: text.sourceNode, value: 'start' }, { term: text.targetNode, value: end.nodeId }, { term: text.targetPort, value: text.portLabels.input }] },
      selects: 1, inputs: 1, alerts: 0, containsFocus: true,
      footerButtons: [...(existing ? [{ text: '', label: text.deleteEdge, disabled: false }] : []),
        { text: text.cancelEdge, label: null, disabled: false }, { text: text.saveEdge, label: null, disabled: !action }],
    } : null;
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const expected = structuredClone(edge.snapshot);
    if (persisted) expected.graph.edges.push({ edgeId: edge.edgeId, sourceNodeId: 'start', targetNodeId: end.nodeId, sourcePort: 'completed', targetPort: 'input',
      action: storedChanged ? 'activate' : 'finish', payload: { includeUpstreamResult: !storedChanged }, dependency: null, status: 'waiting' });
    const count = phase === 'draft' || phase === 'selected' ? 1 : saved.evidence === 'team-edge-edit'
      ? phase === 'deleted' ? 5 : phase === 'restored' || phase === 'reopened' ? 4 : storedChanged ? 3 : 2 : persisted ? 2 : 3;
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const nativeReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = nativeReply.ok ? nativeReply.data.json as TeamNodeDetailSnapshot : null;
    const expectedNativeGraph = structuredClone(expected.graph);
    if (persisted) expectedNativeGraph.edges = [{ edgeId: edge.edgeId, sourceNodeId: 'start', targetNodeId: end.nodeId, sourcePort: 'completed', targetPort: 'input',
      action: storedChanged ? 'activate' : 'finish', payload: { includeUpstreamResult: !storedChanged }, status: 'waiting' }];
    if (phase === 'created') edge.createdVersion = snapshot.graphVersion;
    const savedVersionMatches = !persisted || phase === 'created' || (storedChanged ? snapshot.graphVersion !== edge.createdVersion : snapshot.graphVersion === edge.createdVersion);
    const agrees = savedVersionMatches && Boolean(edge.edgeId?.startsWith('draft-edge:projection:')) && view.dialogs === Number(open) && isDeepStrictEqual(view.editor, expectedEditor)
      && isDeepStrictEqual(view.edges, persisted ? [edge.name] : []) && isDeepStrictEqual({ ...snapshot, graphVersion: edge.snapshot.graphVersion }, expected)
      && (persisted ? snapshot.graphVersion !== edge.snapshot.graphVersion : snapshot.graphVersion === edge.snapshot.graphVersion)
      && isDeepStrictEqual(canvas.nodes.map(node => node.id).sort(), expected.graph.nodes.map(node => node.nodeId).sort())
      && nativeReply.ok && nativeReply.data.ok && nativeReply.data.status === 200 && native?.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'created' && native.startGate.status === 'intake' && isDeepStrictEqual(native.graph, expectedNativeGraph)
      && native.nodeExecutions.length === 2 && native.nodeExecutions.every(attempt => attempt.reason === 'initial' && attempt.currentAttempt && attempt.runId === before.runId
        && (attempt.nodeId === 'start' ? attempt.status === 'ready' : attempt.nodeId === end.nodeId && attempt.status === 'pending'))
      && ['nodeDeliveries', 'approvals', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
        .every(key => Array.isArray(native[key as keyof TeamNodeDetailSnapshot]) && (native[key as keyof TeamNodeDetailSnapshot] as unknown[]).length === 0)
      && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && end.callIds.length === count && mutations.length === count && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...end.callIds].sort());
    saved.observations.push({ phase: `edge-${phase}`, view, labels, snapshot, nativeSnapshot: native, canvas, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'reopened' || phase === 'deleted' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-edge-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Start to End connection draft, persisted native edge, same-call outcome or unchanged Team facts disagree');
    return { name: edge.name };
  }

  async observeTeamRuleConnection(phase: 'draft' | 'selected' | 'created' | 'finish-draft' | 'finish-selected' | 'finish-created', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, rule = saved.nodeRule;
    if (!isTeamRuleExecution(saved.evidence) || !before || !rule?.nodeId || !rule.snapshot || rule.pending) throw new Error('Connect only the exact committed owned rule');
    const snapshot = await this.readCanvasSnapshot(before.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const view = await this.electron.page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0];
      const sections = dialog?.querySelectorAll('fieldset > section'), select = sections?.[1]?.querySelector('select'), trigger = sections?.[0]?.querySelector('select');
      return { dialogs: dialogs.length, heading: dialog?.querySelector('h2')?.textContent ?? null, action: select?.value ?? null,
        sourcePort: trigger ? { value: trigger.value, invalid: trigger.getAttribute('aria-invalid'), options: Array.from(trigger.options).map(option => ({ value: option.value, disabled: option.disabled })) } : null,
        options: select ? Array.from(select.options).map(option => ({ value: option.value, disabled: option.disabled })) : [],
        checked: dialog?.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked ?? null,
        fields: Array.from(dialog?.querySelectorAll('dt') ?? []).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
        alerts: dialog?.querySelectorAll('[role="alert"]').length ?? 0,
        edges: Array.from(document.querySelectorAll('[data-team-graph-canvas="true"] svg path[role="button"]')).map(path => path.getAttribute('aria-label')) };
    });
    if (phase === 'draft' && native && !saved.ruleRun) saved.ruleRun = { snapshot, nativeSnapshot: native, edgeId: view.fields.find(field => field.term === 'ID')?.value };
    const finish = phase.startsWith('finish-'), step = phase.replace('finish-', '');
    const baseline = saved.ruleRun;
    if (!baseline?.edgeId || !native) throw new Error('The original native rule connection draft is unavailable');
    const sourceSnapshot = finish ? saved.nodeEnd?.snapshot : rule.snapshot;
    if (!sourceSnapshot || finish && !saved.nodeEnd?.nodeId) throw new Error('Save the exact owned End before connecting its rule output');
    if (phase === 'finish-draft' && !baseline.finishEdgeId) baseline.finishEdgeId = view.fields.find(field => field.term === 'ID')?.value;
    const edgeId = finish ? baseline.finishEdgeId : baseline.edgeId;
    if (!edgeId) throw new Error('The original rule connection identity is unavailable');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const { run } = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      run: { graphCanvas: { edgeConfiguration: string; sourceNode: string; targetNode: string; targetPort: string; portLabels: { input: string } } };
    };
    const connected = step === 'created', expected = structuredClone(sourceSnapshot);
    const sourceNodeId = finish ? rule.nodeId : 'start', targetNodeId = finish ? saved.nodeEnd!.nodeId! : rule.nodeId;
    const sourceTitle = finish ? rule.title : before.snapshot.graph.nodes[0].title!, targetTitle = finish ? saved.nodeEnd!.title : rule.title;
    const execution = teamRuleExecution(saved.evidence);
    const sourcePort = finish ? execution.output : 'completed', action = finish ? 'finish' : 'activate';
    const connection = { edgeId, sourceNodeId, targetNodeId, sourcePort, targetPort: 'input', action, payload: { includeUpstreamResult: true }, status: 'waiting' };
    if (connected) expected.graph.edges.push({ ...connection, dependency: null });
    const expectedNative = structuredClone(expected.graph); expectedNative.edges = expectedNative.edges.map(edge => {
      const nativeEdge = { ...edge as Record<string, unknown> }; delete nativeEdge.dependency; return nativeEdge;
    });
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const text = run.graphCanvas, count = (finish ? 3 : 1) + Number(connected);
    const edgeNames = expected.graph.edges.map(edge => {
      const value = edge as { sourceNodeId: string; targetNodeId: string; sourcePort: string };
      return `${expected.graph.nodes.find(node => node.nodeId === value.sourceNodeId)!.title} → ${expected.graph.nodes.find(node => node.nodeId === value.targetNodeId)!.title}: ${value.sourcePort}`;
    });
    const agrees = reply.ok && reply.data.ok && reply.data.status === 200 && native.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'created' && native.startGate.status === 'intake' && isDeepStrictEqual(native.graph, expectedNative)
      && isDeepStrictEqual({ ...snapshot, graphVersion: sourceSnapshot.graphVersion }, expected)
      && (connected ? snapshot.graphVersion !== sourceSnapshot.graphVersion : snapshot.graphVersion === sourceSnapshot.graphVersion)
      && isDeepStrictEqual(native.nodeExecutions, finish ? saved.nodeEnd!.attempts : rule.attempts) && edgeId.startsWith('draft-edge:projection:')
      && view.dialogs === Number(!connected) && view.alerts === 0 && isDeepStrictEqual([...view.edges].sort(), edgeNames.sort())
      && (connected || view.heading === text.edgeConfiguration && view.action === (step === 'draft' ? '' : action) && view.checked === true
        && isDeepStrictEqual(view.sourcePort, finish ? { value: execution.output, invalid: 'false', options: ['passed', 'failed'].map(value => ({ value, disabled: false })) } : null)
        && isDeepStrictEqual(view.options, [...(step === 'draft' ? [{ value: '', disabled: true }] : []), ...(finish ? execution.actions : ['activate', 'gate', 'finish']).map(value => ({ value, disabled: false }))])
        && isDeepStrictEqual(view.fields, [{ term: text.sourceNode, value: sourceTitle }, { term: text.targetNode, value: targetTitle },
          { term: 'ID', value: edgeId }, { term: text.sourceNode, value: sourceNodeId }, { term: text.targetNode, value: targetNodeId }, { term: text.targetPort, value: text.portLabels.input }]))
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && mutations.length === count && rule.callIds.length === count && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...rule.callIds].sort());
    saved.observations.push({ phase: `rule-connection-${phase}`, snapshot, nativeSnapshot: native, canvas, view, labels: text, teams, nativeRuns: runs,
      nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    if (connected && agrees) {
      if (finish) baseline.complete = { snapshot, nativeSnapshot: native };
      else saved.ruleRun = { snapshot, nativeSnapshot: native, edgeId: baseline.edgeId };
    }
    await this.saveRunSearch();
    if (!agrees) throw new Error('The owned rule input, explicit activation, exact native graph delta or unrelated session facts disagree');
  }

  async prepareTeamControlRun(calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, edge = saved.edge, end = saved.nodeEnd;
    if ((!isTeamHumanExecution(saved.evidence) && !['team-control-run', 'team-start-cron-run', 'team-rule-run', 'team-rule-no-artifact'].includes(saved.evidence)) || !before || end?.pending || saved.nodeRule?.pending || saved.human?.pending || saved.controlRun) {
      throw new Error('Start only the reconciled owned control or rule graph');
    }
    if (isTeamHumanExecution(saved.evidence)) {
      if (isTeamJoinExecution(saved.evidence)) {
        if (!saved.joinRun?.connected || saved.human?.callIds.length !== 7 || saved.joinRun.edgeIds.length !== 3 || !end?.nodeId) throw new Error('Commit both exact Join gates and its finish edge before Start');
      } else if (!saved.human?.connected || saved.human.callIds.length !== 4 || !end?.nodeId || saved.human.edgeIds.length !== 2) throw new Error('Commit the exact Start to Human to End chain before Start');
    } else if (isTeamRuleExecution(saved.evidence)) {
      if (!saved.ruleRun?.complete || !saved.ruleRun.finishEdgeId || !end?.nodeId || !saved.nodeRule?.nodeId || saved.nodeRule.callIds.length !== 4) throw new Error('Commit the exact Start to Rule to End chain before Start');
    } else if (!edge?.edgeId || !end?.nodeId || end.callIds.length !== (saved.evidence === 'team-start-cron-run' ? 3 : 2)) throw new Error('The exact Start to End graph must be committed before Start');
    if (saved.evidence === 'team-start-cron-run' && Date.now() % 60_000 > 55_000) await delay(61_000 - Date.now() % 60_000);
    const snapshot = await this.readCanvasSnapshot(before.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const graphMatches = isTeamJoinExecution(saved.evidence) ? isDeepStrictEqual(snapshot, saved.joinRun!.connected!.snapshot)
      && isDeepStrictEqual(native, saved.joinRun!.connected!.nativeSnapshot) && snapshot.graph.nodes.length === 4 && snapshot.graph.edges.length === 4
      : isTeamHumanExecution(saved.evidence) ? isDeepStrictEqual(snapshot, saved.human!.connected!.snapshot)
      && isDeepStrictEqual(native, saved.human!.connected!.nativeSnapshot) && snapshot.graph.nodes.length === 3 && snapshot.graph.edges.length === 2
      : saved.evidence === 'team-start-cron-run' ? Boolean(saved.cronRun?.configured)
      && isDeepStrictEqual(snapshot, saved.cronRun!.configured!.snapshot) && isDeepStrictEqual(native, saved.cronRun!.configured!.nativeSnapshot)
      : isTeamRuleExecution(saved.evidence) ? isDeepStrictEqual(snapshot, saved.ruleRun!.complete!.snapshot)
      && isDeepStrictEqual(native, saved.ruleRun!.complete!.nativeSnapshot) && snapshot.graph.nodes.length === 3
      && isDeepStrictEqual(snapshot.graph.nodes.map(node => node.kind).sort(), ['end', 'script_review', 'start'])
      && snapshot.graph.nodes.find(node => node.nodeId === saved.nodeRule!.nodeId)?.config?.rule === teamRuleExecution(saved.evidence).rule
      && snapshot.graph.edges.length === 2 : snapshot.graphVersion === edge!.createdVersion
      && snapshot.graph.nodes.length === 2 && snapshot.graph.nodes.every(node => ['start', 'end'].includes(node.kind))
      && isDeepStrictEqual(snapshot.graph.edges, [{ edgeId: edge!.edgeId, sourceNodeId: 'start', targetNodeId: end!.nodeId, sourcePort: 'completed', targetPort: 'input',
        action: 'finish', payload: { includeUpstreamResult: true }, dependency: null, status: 'waiting' }]);
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !native || native.run.runId !== before.runId || native.run.teamId !== before.teamId
      || native.run.status !== 'created' || native.startGate.status !== 'intake' || native.lifecycle !== 'active' || !graphMatches
      || !isDeepStrictEqual(facts, before.facts) || !isDeepStrictEqual(chat, before.chat)) throw new Error('The exact owned native graph and unchanged session facts are required before starting');
    saved.controlRun = { anchor: await calls.auditHead('organization'), snapshot, nativeSnapshot: native };
    saved.observations.push({ phase: 'control-run-before', at: Date.now(), ...saved.controlRun, nativeFacts: facts, chat });
    await this.saveRunSearch();
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      run: { graphCanvas: { statusValues: { completed: string; cancelled: string } } };
    };
    return { completed: labels.run.graphCanvas.statusValues.completed, cancelled: labels.run.graphCanvas.statusValues.cancelled };
  }

  async reconcileTeamControlRun(calls: CallLog, purpose: 'execution' | 'cleanup' = 'execution') {
    const saved = this.requireRunSearch(), control = saved.controlRun, before = this.canvasControls;
    if (!control || control.outcome === 'started') return;
    if (!before) throw new Error('The owned control Run start baseline is unavailable');
    const deadline = Date.now() + 35_000;
    for (;;) {
      const auditRecords = (await calls.auditSince('organization', control.anchor)).flatMap(page => page.items);
      const index = control.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === control.anchor);
      if (index < 0) throw new Error('The original control Run start Call anchor is unavailable; do not resend');
      const candidates = auditRecords.slice(0, index).filter(call => call.command === 'team.runStart'
        && (call.detail as { runId?: string }).runId === before.runId);
      if (candidates.length > 1) throw new Error('Multiple native Calls match one control Run start; do not guess');
      if (candidates.length === 1) {
        const call = await this.readRunSearchCall(candidates[0].callId);
        if (control.callId && control.callId !== call.callId) throw new Error('The original Run start Call identity changed');
        control.callId = call.callId;
        saved.observations.push({ phase: 'control-run-call', anchor: control.anchor, call, auditRecords, callsSinceAnchor: auditRecords.slice(0, index) });
        await this.saveRunSearch();
        if (call.command !== 'team.runStart' || call.module !== 'organization' || call.detail.teamId !== before.teamId || call.detail.runId !== before.runId) {
          throw new Error('The original Run start Call does not match its exact owned Team and Run');
        }
        if (call.status === 'rejected' && call.end !== null && call.detail.outcome === 'rejected') {
          control.outcome = 'rejected';
          await this.saveRunSearch();
          if (purpose === 'cleanup') {
            const snapshot = await this.readCanvasSnapshot(before.runId), runs = await this.readSearchRuns();
            const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
              id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
              target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
            } });
            const native = reply.ok ? reply.data.json : null;
            const agrees = reply.ok && reply.data.ok && reply.data.status === 200 && isDeepStrictEqual(snapshot, control.snapshot)
              && isDeepStrictEqual(native, control.nativeSnapshot) && isDeepStrictEqual(runs, saved.runs);
            saved.observations.push({ phase: 'control-run-rejected-cleanup', call, snapshot, nativeSnapshot: native, nativeRuns: runs, agrees });
            await this.saveRunSearch();
            if (!agrees) throw new Error('The rejected Start must retain its exact unstarted graph, attempts and Run bindings before cleanup');
            return;
          }
          throw new Error('The same Run start Call was rejected; no Start was resent');
        }
        if (['failed', 'rejected', 'cancelled', 'unknown'].includes(call.status)) throw new Error('The same Run start Call did not succeed; do not resend');
        if (call.status === 'succeeded' && call.end !== null) {
          if (call.detail.outcome !== 'started') throw new Error('The exact Run start Call has no native started outcome');
          control.outcome = 'started';
          await this.saveRunSearch();
          return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The original Run start remains unconfirmed; no start was resent');
      await delay(150);
    }
  }

  async observeTeamControlRun(calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), control = saved.controlRun, before = this.canvasControls;
    if (!before || control?.outcome !== 'started' || !control.callId) throw new Error('Observe completion only after confirming the original Run start Call');
    const snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const expected = structuredClone(control.snapshot) as TeamCanvasSnapshot & { startGate: { status: string }; graph: { status: string; nodes: { status: string }[]; edges: { status: string }[] } };
    expected.startGate = { status: 'started' };
    expected.graph.status = 'completed';
    for (const node of expected.graph.nodes) node.status = 'completed';
    for (const edge of expected.graph.edges) edge.status = 'satisfied';
    const expectedNativeGraph = structuredClone(control.nativeSnapshot.graph) as { status: string; nodes: { status: string }[]; edges: { status: string }[] };
    expectedNativeGraph.status = 'completed';
    for (const node of expectedNativeGraph.nodes) node.status = 'completed';
    for (const edge of expectedNativeGraph.edges) edge.status = 'satisfied';
    const view = await this.electron.page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => {
      const section = canvas.closest('section')!;
      return { dialogs: document.querySelectorAll('[role="dialog"]').length, status: section.querySelector('header > div > span[title]')?.getAttribute('title'),
        headerButtons: Array.from(section.querySelectorAll('header button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })),
        nodes: Array.from(canvas.querySelectorAll<HTMLElement>('[data-node-id]')).map(node => ({ id: node.dataset.nodeId, label: node.getAttribute('aria-label'), text: node.textContent })),
        alerts: Array.from(section.querySelectorAll('[role="alert"]')).map(element => element.textContent) };
    });
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      design: { run: string; starting: string }; run: { stop: string; graphCanvas: { statusValues: { completed: string } } };
    };
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const agrees = reply.ok && reply.data.ok && reply.data.status === 200 && native?.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'completed' && native.lifecycle === 'active' && native.startGate.status === 'started'
      && isDeepStrictEqual(snapshot, expected) && isDeepStrictEqual(native.graph, expectedNativeGraph)
      && native.nodeExecutions.length === (isTeamRuleExecution(saved.evidence) ? 3 : 2) && native.nodeExecutions.every(attempt => {
        const original = control.nativeSnapshot.nodeExecutions.find(item => item.nodeId === attempt.nodeId);
        return original && attempt.updatedAt >= original.updatedAt && isDeepStrictEqual(attempt, { ...original, status: 'completed',
          reason: attempt.nodeId === 'start' ? 'initial' : 'edge', updatedAt: attempt.updatedAt,
          outputSummary: { outputPort: isTeamRuleExecution(saved.evidence) && attempt.nodeId === saved.nodeRule?.nodeId ? teamRuleExecution(saved.evidence).output : 'completed' } });
      })
      && ['nodeDeliveries', 'approvals', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
        .every(key => Array.isArray(native[key as keyof TeamNodeDetailSnapshot]) && (native[key as keyof TeamNodeDetailSnapshot] as unknown[]).length === 0)
      && isDeepStrictEqual(runs, saved.runs.map(run => run.runId === before.runId ? { ...run, status: 'completed' } : run))
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && view.dialogs === 0 && view.alerts.length === 0 && view.status === labels.run.graphCanvas.statusValues.completed
      && !view.headerButtons.some(button => [labels.design.run, labels.design.starting, labels.run.stop].includes(button.text ?? ''))
      && view.nodes.length === (isTeamRuleExecution(saved.evidence) ? 3 : 2) && view.nodes.every(node => node.id === 'start' ? node.label?.endsWith(labels.run.graphCanvas.statusValues.completed)
        : node.id === saved.nodeRule?.nodeId ? node.text?.includes(labels.run.graphCanvas.statusValues.completed)
          : node.id === saved.nodeEnd!.nodeId && node.text?.endsWith(labels.run.graphCanvas.statusValues.completed))
      && index >= 0 && mutations.length === (isTeamRuleExecution(saved.evidence) ? 5 : 3) && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...(isTeamRuleExecution(saved.evidence) ? saved.nodeRule! : saved.nodeEnd!).callIds, control.callId].sort());
    saved.observations.push({ phase: 'control-run-completed', at: Date.now(), view, labels, snapshot, nativeSnapshot: native, teams, nativeRuns: runs,
      nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, 'team-control-run-completed.png'), timeout: 5_000 });
    if (!agrees) throw new Error('The exact Start to End Run completion, attempts, visible status or unrelated native session facts disagree');
  }

  async prepareTeamHuman() {
    const saved = this.requireRunSearch(), before = this.canvasControls;
    if (!isTeamHumanExecution(saved.evidence) || !before || saved.human) throw new Error('Prepare only the owned unstarted human-decision graph');
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The original native human-decision baseline is unavailable');
    const execution = teamHumanExecution(saved.evidence);
    saved.human = { title: `E2E 人工${execution.label} 🍵 ${saved.name}`, prompt: `请确认仅在${execution.label}后完成此测试。\n原执行与审批记录必须保留。`, note: '已核对本次自有测试，可以继续 🍵',
      callIds: [], edgeIds: [], snapshot: before.snapshot, nativeSnapshot: reply.data.json as TeamNodeDetailSnapshot,
      otherSnapshot: await this.readCanvasSnapshot(saved.runs.find(run => run.runId !== before.runId)!.runId) };
    await this.saveRunSearch();
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8'));
    return { title: saved.human.title, prompt: saved.human.prompt, note: saved.human.note, selector: '', waiting: labels.run.graphCanvas.statusValues.waitingForUser as string };
  }

  async observeTeamHuman(phase: 'draft' | 'selected' | 'created' | 'input-draft' | 'input-created' | 'finish-draft' | 'finish-created' | 'waiting' | 'approval-open' | 'note' | 'approved-open' | 'resolved-open' | 'close-closed' | 'close-reopened' | 'escape-closed' | 'escape-reopened' | 'completed',
    calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, human = saved.human;
    if (!isTeamHumanExecution(saved.evidence) || !before || !human || human.pending) throw new Error('Observe only the exact reconciled human-decision graph');
    const execution = teamHumanExecution(saved.evidence);
    const snapshot = await this.readCanvasSnapshot(before.runId), otherSnapshot = await this.readCanvasSnapshot(saved.runs.find(run => run.runId !== before.runId)!.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The exact human-decision native snapshot is unavailable');
    const native = reply.data.json as TeamNodeDetailSnapshot;
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8'));
    const text = labels.run.graphCanvas;
    const nodeApproval = saved.evidence === 'team-human-node-approval' && ['approval-open', 'note', 'approved-open'].includes(phase);
    const view = await this.electron.page.evaluate(nodeApproval => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0];
      const content = nodeApproval ? dialog?.querySelector('[role="tabpanel"][data-state="active"]') : dialog;
      const canvas = document.querySelector('[data-team-graph-canvas="true"]'), section = canvas?.closest('section');
      return { dialogs: dialogs.length, status: section?.querySelector('header > div > span[title]')?.getAttribute('title'),
        headerButtons: Array.from(section?.querySelectorAll('header button') ?? []).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })),
        editor: dialog ? { heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value ?? null,
          textarea: content?.querySelector<HTMLTextAreaElement>('textarea')?.value ?? null, selects: content?.querySelectorAll('select').length,
          paragraphs: Array.from(content?.querySelectorAll('p') ?? []).map(element => element.textContent?.trim()),
          statuses: Array.from(content?.querySelectorAll('li > div span') ?? []).map(element => element.textContent?.trim()),
          fields: Array.from(content?.querySelectorAll('dt') ?? []).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
          buttons: Array.from(content?.querySelectorAll('button') ?? []).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })),
          review: nodeApproval ? { tabs: Array.from(dialog.querySelectorAll('[role="tab"][aria-selected="true"]')).map(tab => tab.textContent?.trim()),
            visible: Boolean(content?.getClientRects().length), busy: content?.querySelectorAll('[aria-busy="true"]').length, records: content?.querySelectorAll('ol > li').length,
            footer: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })) } : undefined,
          alerts: dialog.querySelectorAll('[role="alert"]').length, busy: dialog.getAttribute('aria-busy'), containsFocus: dialog.contains(document.activeElement) } : null };
    }, nodeApproval);
    const count = phase === 'draft' || phase === 'selected' ? 0 : phase === 'created' || phase === 'input-draft' ? 1 : phase === 'input-created' ? 2 : phase === 'finish-draft' ? 3 : 4;
    const dismissed = ['close-closed', 'close-reopened', 'escape-closed', 'escape-reopened'].includes(phase);
    const started = dismissed || ['waiting', 'approval-open', 'note', 'approved-open', 'resolved-open', 'completed'].includes(phase), completed = phase === 'approved-open' || phase === 'resolved-open' || phase === 'completed';
    const expected = structuredClone(human.snapshot) as TeamCanvasSnapshot & { startGate: { status: string } };
    const added = snapshot.graph.nodes.filter(node => !human.snapshot.graph.nodes.some(original => original.nodeId === node.nodeId));
    if (phase === 'created' && added.length === 1 && !human.nodeId) {
      human.nodeId = added[0].nodeId; human.selector = `[data-node-id=${JSON.stringify(human.nodeId)}]`; human.position = snapshot.graph.layout.nodePositions[human.nodeId];
    }
    if (count >= 1) {
      expected.graph.nodes.push({ nodeId: human.nodeId!, kind: 'human_decision', title: human.title, config: { prompt: human.prompt }, roleId: null, taskId: null,
        reworkLimits: { rejected: 3, aborted: 3 }, sourcePorts: ['approved', 'rejected', 'aborted'], targetPorts: ['input'],
        sourcePortActions: { approved: ['activate', 'gate', 'finish'], rejected: ['activate', 'rework', 'gate', 'finish'], aborted: ['activate', 'rework', 'gate', 'finish'] }, status: 'pending', statusReason: null } as typeof expected.graph.nodes[number]);
      expected.graph.layout.nodePositions[human.nodeId!] = human.position!;
    }
    if (count >= 3) {
      expected.graph.nodes.push({ nodeId: saved.nodeEnd!.nodeId!, kind: 'end', title: saved.nodeEnd!.title, config: {}, roleId: null, taskId: null, reworkLimits: {},
        sourcePorts: [], targetPorts: ['input'], sourcePortActions: {}, status: 'pending', statusReason: null } as typeof expected.graph.nodes[number]);
      expected.graph.layout.nodePositions[saved.nodeEnd!.nodeId!] = saved.nodeEnd!.position!;
    }
    if (phase === 'input-draft' || phase === 'finish-draft') {
      const id = view.editor?.fields.find(field => field.term === 'ID')?.value;
      if (!id?.startsWith('draft-edge:projection:') || human.edgeIds.includes(id)) throw new Error('The exact original human-decision edge draft identity is unavailable');
      human.edgeIds.push(id);
    }
    if (count >= 2) expected.graph.edges.push({ edgeId: human.edgeIds[0], sourceNodeId: 'start', targetNodeId: human.nodeId, sourcePort: 'completed', targetPort: 'input',
      action: 'activate', payload: { includeUpstreamResult: true }, dependency: null, status: 'waiting' });
    if (count >= 4) expected.graph.edges.push({ edgeId: human.edgeIds[1], sourceNodeId: human.nodeId, targetNodeId: saved.nodeEnd!.nodeId, sourcePort: execution.output, targetPort: 'input',
      action: 'finish', payload: { includeUpstreamResult: true }, dependency: null, status: 'waiting' });
    if (started) {
      expected.startGate = { status: 'started' }; expected.graph.status = completed ? 'completed' : 'waiting';
      for (const node of expected.graph.nodes) node.status = node.nodeId === 'start' || completed ? 'completed' : node.nodeId === human.nodeId ? 'waiting' : 'pending';
      expected.graph.edges = expected.graph.edges.map((value, index) => ({ ...value as Record<string, unknown>, status: completed || index === 0 ? 'satisfied' : 'waiting' }));
    }
    const graphMatches = isDeepStrictEqual({ ...snapshot, graphVersion: human.snapshot.graphVersion }, expected)
      && (count ? snapshot.graphVersion !== human.snapshot.graphVersion : snapshot.graphVersion === human.snapshot.graphVersion)
      && (!started || snapshot.graphVersion === human.connected!.snapshot.graphVersion);
    const nativeGraph = structuredClone(expected.graph);
    const nativeHuman = nativeGraph.nodes.find(node => node.kind === 'human_decision');
    // runSnapshot omits node prompts; the exact body is checked on the durable approval below.
    if (nativeHuman) nativeHuman.config = {};
    nativeGraph.edges = nativeGraph.edges.map(value => { const edge = { ...value as Record<string, unknown> }; delete edge.dependency; return edge; });
    let nativeMatches = native.run.runId === before.runId && native.run.teamId === before.teamId && native.lifecycle === 'active';
    if (!started) {
      nativeMatches &&= native.run.status === 'created' && native.startGate.status === 'intake' && native.nodeExecutions.length === expected.graph.nodes.length
        && native.nodeExecutions.every(attempt => attempt.reason === 'initial' && attempt.currentAttempt && attempt.attemptNumber === 1 && attempt.batchId === 1
          && attempt.status === (attempt.nodeId === 'start' ? 'ready' : 'pending') && attempt.createdAt === attempt.updatedAt)
        && native.approvals.length === 0;
    } else {
      const original = human.connected!.nativeSnapshot, approval = native.approvals[0] as TeamHumanApproval | undefined;
      const digest = createHash('sha256'), attemptId = `${human.nodeId}:attempt:1`;
      for (const part of [before.runId, human.nodeId!, attemptId, attemptId]) {
        const bytes = Buffer.from(part), size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(bytes.length)); digest.update(size).update(bytes);
      }
      const approvalId = `human-decision-${digest.digest('hex')}`;
      const expectedApproval = { approvalId, runId: before.runId, stageId: human.nodeId, subject: 'human_decision', nodeId: human.nodeId, roleId: 'leader', reason: 'Human decision required.',
        requestedAction: 'continue_node', content: { title: human.title, body: human.prompt, artifactIds: [] }, risk: '', status: completed ? execution.status : 'pending',
        decision: completed ? execution.decision : null, note: completed ? human.note : null, cause: completed ? 'human_decision' : null, idempotencyKey: '',
        createdAt: approval?.createdAt, resolvedAt: completed ? approval?.resolvedAt : null };
      const expectedNative = structuredClone(original);
      expectedNative.run.status = completed ? 'completed' : 'waiting_for_user'; expectedNative.startGate.status = 'started';
      expectedNative.approvals = [expectedApproval]; expectedNative.diagnostics.counts = { ...expectedNative.diagnostics.counts, approvals: 1 } as typeof expectedNative.diagnostics.counts;
      expectedNative.nodeExecutions = original.nodeExecutions.map(initial => {
        const actual = native.nodeExecutions.find(attempt => attempt.attemptId === initial.attemptId);
        if (initial.nodeId === saved.nodeEnd!.nodeId && !completed) return initial;
        return { ...initial, reason: initial.nodeId === 'start' ? 'initial' : 'edge', status: completed || initial.nodeId === 'start' ? 'completed' : 'waiting',
          updatedAt: initial.nodeId === 'start' || !completed ? approval!.createdAt : initial.nodeId === human.nodeId ? approval!.resolvedAt! : actual!.updatedAt,
          outputSummary: initial.nodeId === 'start' || completed ? { outputPort: initial.nodeId === human.nodeId ? execution.output : 'completed' } : null };
      });
      const appended = native.events.slice(original.events.length), first = original.nextEventCursor;
      const eventId = (kind: 'command' | 'approval', sequence: number) => {
        const value = `team-event-${before.runId}-${kind === 'approval' ? 'approval-' : ''}${approvalId}-${sequence}`;
        return Buffer.byteLength(value) <= 128 ? value : `team-event-${kind}:${sequence}:${createHash('sha256').update(value).digest('hex')}`;
      };
      expectedNative.events.push({ eventId: eventId('command', first), runId: before.runId, revision: first, type: 'approval_requested', payload: {}, createdAt: approval!.createdAt });
      if (completed) expectedNative.events.push({ eventId: eventId('approval', first + 1), runId: before.runId, revision: first + 1, type: 'approval_resolved', payload: {}, createdAt: approval!.resolvedAt! });
      expectedNative.nextEventCursor += completed ? 2 : 1; expectedNative.diagnostics.counts.events += completed ? 2 : 1;
      expectedNative.graph = nativeGraph;
      nativeMatches &&= approval !== undefined && Number.isSafeInteger(approval.createdAt) && approval.createdAt >= saved.controlRun!.nativeSnapshot.nodeExecutions[0].createdAt
        && appended.length === (completed ? 2 : 1) && isDeepStrictEqual(native, expectedNative)
        && (!completed || human.approval?.outcome === 'committed' && approval.resolvedAt !== null && approval.resolvedAt >= approval.createdAt)
        && (phase !== 'approval-open' && phase !== 'note' && !dismissed || isDeepStrictEqual(native, human.waiting));
    }
    nativeMatches &&= isDeepStrictEqual(native.graph, nativeGraph) && ['nodeDeliveries', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
      .every(key => (native[key as keyof TeamNodeDetailSnapshot] as unknown[]).length === 0);
    const reopened = phase === 'close-reopened' || phase === 'escape-reopened';
    const editorOpen = reopened || ['draft', 'selected', 'input-draft', 'finish-draft', 'approval-open', 'note', 'approved-open', 'resolved-open'].includes(phase), editor = view.editor;
    let uiMatches = view.dialogs === Number(editorOpen) && (!editorOpen || editor?.alerts === 0
      && editor.busy === (phase === 'input-draft' || phase === 'finish-draft' ? null : 'false') && editor.containsFocus);
    if (phase === 'draft' || phase === 'selected') uiMatches &&= editor !== null && editor.heading === text.nodeKindLabels.humanDecision && editor.title === (phase === 'draft' ? text.nodeKindLabels.humanDecision : human.title)
      && editor.textarea === (phase === 'draft' ? '' : human.prompt) && editor.selects === 0;
    if (phase === 'input-draft' || phase === 'finish-draft') uiMatches &&= editor !== null && editor.heading === text.edgeConfiguration && editor.selects === (phase === 'finish-draft' ? 2 : 1);
    if (reopened || phase === 'approval-open' || phase === 'note' || phase === 'approved-open' || phase === 'resolved-open') uiMatches &&= editor !== null && editor.heading === (nodeApproval ? human.title : completed ? labels.run.approvals : labels.workspace.pendingApprovals.replace('{{count}}', '1'))
      && editor.paragraphs.includes(human.title) && editor.fields.some(field => field.term === labels.workspace.approvalContent && field.value === human.prompt)
      && editor.statuses.includes(labels.workspace.approvalStatus[completed ? execution.status : 'pending'])
      && editor.textarea === (completed ? null : phase === 'note' || reopened ? human.note : '')
      && (completed ? editor.fields.some(field => field.term === labels.workspace.note && field.value === human.note)
        && !editor.buttons.some(button => ['approve', 'deny', 'abort'].some(decision => button.text === labels.run.approvalDecision[decision])) : ['approve', 'deny', 'abort'].every(decision => editor.buttons.some(button => button.text === labels.run.approvalDecision[decision] && !button.disabled)));
    if (nodeApproval) uiMatches &&= editor?.paragraphs.includes(labels.workspace.humanReview) === true
      && isDeepStrictEqual(editor.review, { tabs: [labels.workspace.approval], visible: true, busy: 0, records: 1, footer: [{ text: text.closeNode, disabled: false }] });
    if (started) uiMatches &&= view.status === text.statusValues[completed ? 'completed' : 'waitingForUser'];
    if (completed) uiMatches &&= !view.headerButtons.some(button => [labels.design.run, labels.design.starting, labels.run.stop].includes(button.text));
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor), callsSinceAnchor = auditRecords.slice(0, index);
    const mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId) || call.command === 'team.approvalResolve' && (call.detail as { runId?: string }).runId === before.runId);
    const expectedCalls = [...human.callIds, ...(started ? [saved.controlRun!.callId!] : []), ...(completed ? [human.approval!.callId!] : [])];
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const agrees = graphMatches && nativeMatches && uiMatches && canvas.ready && canvas.nodes.length === expected.graph.nodes.length
      && isDeepStrictEqual(otherSnapshot, human.otherSnapshot) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && isDeepStrictEqual(runs, saved.runs.map(run => started && run.runId === before.runId ? { ...run, status: completed ? 'completed' : 'waiting_for_user' } : run))
      && index >= 0 && human.callIds.length === count && isDeepStrictEqual(mutations.map(call => call.callId).sort(), expectedCalls.sort());
    if (!started && agrees && ['created', 'input-created', 'finish-created'].includes(phase)) human.connected = { snapshot, nativeSnapshot: native };
    if (phase === 'waiting' && agrees) human.waiting = native;
    saved.observations.push({ phase: `human-${phase}`, at: Date.now(), snapshot, nativeSnapshot: native, otherSnapshot, canvas, view, labels, teams, nativeRuns: runs,
      nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, graphMatches, nativeMatches, uiMatches, agrees });
    await this.saveRunSearch();
    if (started || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The exact human-decision graph, waiting approval, same attempts, visible decision or preserved Team facts disagree');
    return { title: human.title, prompt: human.prompt, note: human.note, selector: human.selector ?? '', waiting: text.statusValues.waitingForUser as string };
  }

  async observeTeamCompletedNodeDetails(node: 'human' | 'join', tab: 'output' | 'input' | 'activity' | 'approval', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, human = saved.human, owner = node === 'join' ? saved.joinRun : human;
    const complete = saved.observations.find((row): row is { phase: string; snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot } => Boolean(row && typeof row === 'object' && 'phase' in row && row.phase === `${node}-completed`));
    const expectedEvidence = node === 'human' ? 'team-human-details' : tab === 'input' || tab === 'approval' ? 'team-join-input-review' : 'team-join-details';
    if (saved.evidence !== expectedEvidence || node === 'human' && tab === 'input'
      || !before || !human?.nodeId || !owner?.nodeId || human.approval?.outcome !== 'committed' || !complete) throw new Error('Inspect only the original completed owned control node');
    const request = { id: 'team.runtime', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint }, target: { kind: 'team-run', teamId: before.teamId, runId: before.runId } };
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: { ...request, operationId: 'team.runSnapshot', input: { teamId: before.teamId, runId: before.runId, includeMessages: false } } });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The completed control-node snapshot is unavailable');
    const native = reply.data.json as TeamNodeDetailSnapshot;
    let reviews: TeamNodeDetailReviews | null = null;
    if (tab === 'approval') {
      const reviewReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: { ...request, operationId: 'team.nodeReviewHistory', input: { teamId: before.teamId, runId: before.runId, nodeId: owner.nodeId, query: { kind: 'list' } } } });
      if (!reviewReply.ok || !reviewReply.data.ok || reviewReply.data.status !== 200) throw new Error('The exact control-node review history is unavailable');
      reviews = reviewReply.data.json as TeamNodeDetailReviews;
    }
    const view = await this.electron.page.locator('[role="dialog"]').evaluate((dialog, tab) => {
      const panel = dialog.querySelector('[role="tabpanel"][data-state="active"]')!;
      return { dialogs: document.querySelectorAll('[role="dialog"]').length, heading: dialog.querySelector('h2')?.textContent,
        allTabs: Array.from(dialog.querySelectorAll('[role="tab"]')).map(tab => tab.textContent?.trim()),
        tabs: Array.from(dialog.querySelectorAll('[role="tab"][aria-selected="true"]')).map(tab => tab.textContent?.trim()),
        paragraphs: Array.from(panel.querySelectorAll('p')).map(element => element.textContent?.trim()),
        statuses: Array.from(panel.querySelectorAll('[role="status"]')).map(element => element.textContent?.trim()),
        alerts: dialog.querySelectorAll('[role="alert"]').length, busy: panel.querySelectorAll('[aria-busy="true"]').length, dialogBusy: dialog.getAttribute('aria-busy'),
        panelVisible: panel.getClientRects().length > 0, containsFocus: dialog.contains(document.activeElement), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        activity: Array.from(panel.querySelectorAll('ol > li')).map(item => ({ heading: item.querySelector('h3')?.textContent?.trim() ?? null,
          status: item.querySelector(':scope > div > span')?.textContent?.trim() ?? null,
          paragraphs: Array.from(item.querySelectorAll('p')).map(element => element.textContent?.trim()),
          fields: Array.from(item.querySelectorAll('dt')).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
          times: Array.from(item.querySelectorAll('time')).map(time => ({ dateTime: time.getAttribute('datetime'), text: time.textContent })),
          labels: Array.from(item.querySelectorAll('span')).map(element => element.textContent?.trim()),
          buttons: item.querySelectorAll('button').length, textareas: item.querySelectorAll('textarea').length,
          open: item.querySelector('details')?.open ?? null, raw: item.querySelector('pre')?.textContent ?? null, rawVisible: Boolean(item.querySelector('pre')?.getClientRects().length) })),
        headings: tab === 'input' ? Array.from(panel.querySelectorAll('h3')).map(element => element.textContent?.trim()) : undefined,
        inputs: tab === 'input' ? Array.from(panel.querySelectorAll('ul > li')).map(item => ({ heading: item.querySelector('h4')?.textContent?.trim(),
          buttons: item.querySelectorAll('button').length, textareas: item.querySelectorAll('textarea').length, paragraphs: Array.from(item.querySelectorAll('p')).map(element => element.textContent?.trim()) })) : undefined,
        lists: Array.from(panel.querySelectorAll('ol')).map(list => list.getAttribute('aria-label')),
        footer: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })) };
    }, tab);
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8'));
    const text = labels.workspace, canvas = labels.run.graphCanvas, execution = teamHumanExecution(saved.evidence), output = node === 'join' ? 'joined' : execution.output;
    const attempt = native.nodeExecutions.find(attempt => attempt.nodeId === owner.nodeId)!, approval = native.approvals[0] as TeamHumanApproval;
    const date = (value: number) => new Date(value).toLocaleString(language, { timeZone: view.timeZone });
    let expectedActivity: typeof view.activity = [];
    if (tab === 'activity') expectedActivity = [{ heading: text.attempt.replace('{{count}}', String(attempt.attemptNumber)), status: canvas.statusValues.completed,
      paragraphs: [], fields: [{ term: text.executionReason, value: text.executionReasons.edge }, { term: text.created, value: date(attempt.createdAt) },
        { term: text.updated, value: date(attempt.updatedAt) }, { term: text.outputPort, value: canvas.portLabels[output] }],
      times: [], labels: [canvas.statusValues.completed], buttons: 0, textareas: 0, open: true, raw: JSON.stringify(attempt, null, 2), rawVisible: true }];
    if (tab === 'approval' && node === 'human') expectedActivity = [{ heading: null, status: null, paragraphs: [text.humanReview, human.title],
      fields: [{ term: text.approvalContent, value: human.prompt }, { term: text.note, value: human.note }, { term: text.created, value: date(approval.createdAt) }, { term: text.resolved, value: date(approval.resolvedAt!) }],
      times: [approval.createdAt, approval.resolvedAt!].map(value => ({ dateTime: new Date(value).toISOString(), text: date(value) })),
      labels: [text.approvalStatus[execution.status]], buttons: 0, textareas: 0, open: null, raw: null, rawVisible: false }];
    const digest = createHash('sha256');
    for (const part of [before.teamId, before.runId, owner.nodeId]) { const bytes = Buffer.from(part), size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(bytes.length)); digest.update(size).update(bytes); }
    const expectedReviews = { runId: before.runId, nodeId: owner.nodeId, entries: [], page: { revision: digest.digest('hex'), status: 'complete', nextCursor: null } };
    const emptyJoinReview = node === 'join' && tab === 'approval';
    const expectedInputs = tab === 'input' ? (complete.snapshot.graph.edges as { sourceNodeId: string; targetNodeId: string }[]).filter(edge => edge.targetNodeId === owner.nodeId).map(edge => ({
      heading: `${text.source}${complete.snapshot.graph.nodes.find(source => source.nodeId === edge.sourceNodeId)!.title}`, buttons: 0, textareas: 0, paragraphs: [] })) : undefined;
    const snapshot = await this.readCanvasSnapshot(before.runId), otherSnapshot = await this.readCanvasSnapshot(saved.runs.find(run => run.runId !== before.runId)!.runId);
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor), callsSinceAnchor = auditRecords.slice(0, index);
    const mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId) || call.command === 'team.approvalResolve' && (call.detail as { runId?: string }).runId === before.runId);
    const agrees = isDeepStrictEqual(native, complete.nativeSnapshot) && isDeepStrictEqual(snapshot, complete.snapshot) && isDeepStrictEqual(otherSnapshot, human.otherSnapshot)
      && native.run.status === 'completed' && attempt.status === 'completed' && attempt.outputSummary?.outputPort === output
      && (tab !== 'approval' || isDeepStrictEqual(reviews, expectedReviews)) && view.dialogs === 1 && view.heading === owner.title
      && isDeepStrictEqual(view.allTabs, [text.config, text.output, text.input, text.activity, text.approval]) && isDeepStrictEqual(view.tabs, [text[tab]])
      && view.panelVisible && view.containsFocus && view.dialogBusy === 'false' && view.alerts === 0 && view.busy === 0
      && isDeepStrictEqual(view.statuses, emptyJoinReview ? [text.emptyApprovals] : [])
      && isDeepStrictEqual(view.paragraphs, tab === 'output' ? [`${text.outputPort}: ${canvas.portLabels[output]}`] : emptyJoinReview ? [text.emptyApprovals] : tab === 'approval' ? [text.humanReview, human.title] : [])
      && isDeepStrictEqual(view.activity, expectedActivity) && isDeepStrictEqual(view.lists, tab === 'output' || tab === 'input' || emptyJoinReview ? [] : [tab === 'approval' ? text.approval : null])
      && isDeepStrictEqual(view.headings, tab === 'input' ? [text.configuredInputs] : undefined) && isDeepStrictEqual(view.inputs, expectedInputs)
      && isDeepStrictEqual(view.footer, [{ text: canvas.closeNode, disabled: false }]) && isDeepStrictEqual(teams, before.teams)
      && isDeepStrictEqual(runs, saved.runs.map(run => run.runId === before.runId ? { ...run, status: 'completed' } : run)) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...human.callIds, saved.controlRun!.callId!, human.approval.callId!].sort());
    saved.observations.push({ phase: `${node}-detail-${tab}`, at: Date.now(), snapshot, nativeSnapshot: native, otherSnapshot, reviews, view, labels, language, teams, nativeRuns: runs,
      nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${tab}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The control-node output, raw attempt or retained review does not match the same completed native execution and unchanged Team facts');
  }

  async observeTeamJoin(phase: 'draft' | 'selected' | 'created' | 'start-gated' | 'human-gated' | 'finish-draft' | 'connected' | 'waiting' | 'waiting-config' | 'approval-open' | 'note' | 'approved-open' | 'completed' | 'completed-config',
    calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, human = saved.human, end = saved.nodeEnd;
    if (!isTeamJoinExecution(saved.evidence) || !before || !human?.nodeId || !end?.nodeId || human.pending) throw new Error('Observe only the settled owned Human and two-input Join graph');
    const snapshot = await this.readCanvasSnapshot(before.runId), otherSnapshot = await this.readCanvasSnapshot(saved.runs.find(run => run.runId !== before.runId)!.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The exact native Join snapshot is unavailable');
    const native = reply.data.json as TeamNodeDetailSnapshot;
    if (phase === 'draft' && !saved.joinRun) saved.joinRun = { title: `E2E 汇合 🍵 ${saved.name}`, edgeIds: [], baseline: { snapshot, nativeSnapshot: native } };
    const joinRun = saved.joinRun;
    if (!joinRun) throw new Error('The original Join baseline is unavailable');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8'));
    const text = labels.run.graphCanvas;
    const view = await this.electron.page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0];
      const section = document.querySelector('[data-team-graph-canvas="true"]')?.closest('section');
      return { dialogs: dialogs.length, status: section?.querySelector('header > div > span[title]')?.getAttribute('title'),
        nodes: Array.from(section?.querySelectorAll('[data-node-id]') ?? []).map(node => ({ id: node.getAttribute('data-node-id'), label: node.getAttribute('aria-label'), text: node.textContent?.trim() })),
        editor: dialog ? { heading: dialog.querySelector('h2')?.textContent, title: dialog.querySelector<HTMLInputElement>('input')?.value ?? null,
          textarea: dialog.querySelector<HTMLTextAreaElement>('textarea')?.value ?? null, selects: dialog.querySelectorAll('select').length,
          paragraphs: Array.from(dialog.querySelectorAll('p')).map(element => element.textContent?.trim()),
          statuses: Array.from(dialog.querySelectorAll('li > div span')).map(element => element.textContent?.trim()),
          fields: Array.from(dialog.querySelectorAll('dt')).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
          sections: Array.from(dialog.querySelectorAll('section[aria-label]')).map(section => ({ label: section.getAttribute('aria-label'), paragraphs: Array.from(section.querySelectorAll('p')).map(element => element.textContent?.trim()) })),
          footer: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), label: button.getAttribute('aria-label'), disabled: button.hasAttribute('disabled') })),
          buttons: Array.from(dialog.querySelectorAll('button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })),
          alerts: dialog.querySelectorAll('[role="alert"]').length, busy: dialog.getAttribute('aria-busy'), containsFocus: dialog.contains(document.activeElement) } : null };
    });
    const count = phase === 'draft' || phase === 'selected' ? 3 : phase === 'created' ? 4 : phase === 'start-gated' ? 5 : phase === 'human-gated' || phase === 'finish-draft' ? 6 : 7;
    const started = ['waiting', 'waiting-config', 'approval-open', 'note', 'approved-open', 'completed', 'completed-config'].includes(phase), completed = ['approved-open', 'completed', 'completed-config'].includes(phase);
    if (phase === 'created') {
      const added = snapshot.graph.nodes.filter(node => !joinRun.baseline.snapshot.graph.nodes.some(original => original.nodeId === node.nodeId));
      if (joinRun.nodeId || added.length !== 1 || added[0].kind !== 'join' || !added[0].nodeId.startsWith('draft-node:join:')) throw new Error('The exact newly saved Join identity is unavailable');
      joinRun.nodeId = added[0].nodeId; joinRun.selector = `[data-node-id=${JSON.stringify(joinRun.nodeId)}]`; joinRun.position = snapshot.graph.layout.nodePositions[joinRun.nodeId];
    }
    if (['start-gated', 'human-gated', 'finish-draft'].includes(phase)) {
      const id = view.editor?.fields.find(field => field.term === 'ID')?.value;
      if (!id?.startsWith('draft-edge:projection:') || joinRun.edgeIds.includes(id)) throw new Error('The original Join connection identity is unavailable');
      joinRun.edgeIds.push(id);
    }
    const expected = structuredClone(joinRun.baseline.snapshot) as TeamCanvasSnapshot & { startGate: { status: string } };
    if (count >= 4) {
      expected.graph.nodes.push({ nodeId: joinRun.nodeId!, kind: 'join', title: joinRun.title, config: {}, roleId: null, taskId: null, reworkLimits: {},
        sourcePorts: ['joined'], targetPorts: ['input'], sourcePortActions: { joined: ['activate', 'gate', 'finish'] }, status: 'pending', statusReason: null } as typeof expected.graph.nodes[number]);
      expected.graph.layout.nodePositions[joinRun.nodeId!] = joinRun.position!;
    }
    for (const [index, source, port, target, action, threshold] of [[0, 'start', 'completed', joinRun.nodeId, 'gate', 5], [1, human.nodeId, 'approved', joinRun.nodeId, 'gate', 6], [2, joinRun.nodeId, 'joined', end.nodeId, 'finish', 7]] as const) {
      if (count >= threshold) expected.graph.edges.push({ edgeId: joinRun.edgeIds[index], sourceNodeId: source, sourcePort: port, targetNodeId: target, targetPort: 'input', action,
        payload: { includeUpstreamResult: true }, dependency: null, status: 'waiting' });
    }
    if (started) {
      expected.startGate = { status: 'started' }; expected.graph.status = completed ? 'completed' : 'waiting';
      for (const node of expected.graph.nodes) node.status = completed || node.nodeId === 'start' ? 'completed' : node.nodeId === human.nodeId ? 'waiting' : 'pending';
      expected.graph.edges = expected.graph.edges.map(value => { const edge = value as Record<string, unknown>; return { ...edge, status: completed || edge.sourceNodeId === 'start' ? 'satisfied' : 'waiting' }; });
    }
    const graphMatches = isDeepStrictEqual({ ...snapshot, graphVersion: joinRun.baseline.snapshot.graphVersion }, expected)
      && (count >= 4 ? snapshot.graphVersion !== joinRun.baseline.snapshot.graphVersion : snapshot.graphVersion === joinRun.baseline.snapshot.graphVersion)
      && (!started || snapshot.graphVersion === joinRun.connected?.snapshot.graphVersion);
    const nativeGraph = structuredClone(expected.graph); nativeGraph.nodes.find(node => node.kind === 'human_decision')!.config = {};
    nativeGraph.edges = nativeGraph.edges.map(value => { const edge = { ...value as Record<string, unknown> }; delete edge.dependency; return edge; });
    const expectedNative = structuredClone(joinRun.baseline.nativeSnapshot), appended = native.events.slice(expectedNative.events.length);
    const callRows = saved.observations.filter((value): value is { phase: string; call: TeamSearchCall } => Boolean(value && typeof value === 'object' && 'phase' in value && value.phase === 'node-save-call' && 'call' in value));
    const eventId = (kind: 'command' | 'approval', cause: string, revision: number) => {
      const value = `team-event-${before.runId}-${kind === 'approval' ? 'approval-' : ''}${cause}-${revision}`;
      return Buffer.byteLength(value) <= 128 ? value : `team-event-${kind}:${revision}:${createHash('sha256').update(value).digest('hex')}`;
    };
    let eventsMatch = true;
    for (let index = 3; index < count; index++) {
      const call = callRows.find(row => row.call.callId === human.callIds[index])?.call, event = native.events[index], revision = index + 1;
      eventsMatch &&= call !== undefined && event !== undefined && call.end !== null && event.createdAt >= call.start && event.createdAt <= call.end;
      if (call && event) expectedNative.events.push({ eventId: eventId('command', call.detail.commandId!, revision), runId: before.runId, revision, type: 'graph_patch_accepted', payload: {}, createdAt: event.createdAt });
    }
    if (count >= 4) expectedNative.nodeExecutions.push({ attemptId: `${joinRun.nodeId}:attempt:1`, nodeExecutionId: `${joinRun.nodeId}:attempt:1`, nodeId: joinRun.nodeId!, runId: before.runId,
      attemptNumber: 1, batchId: 1, currentAttempt: true, reason: 'initial', status: 'pending', outputSummary: null, createdAt: native.events[3].createdAt, updatedAt: native.events[3].createdAt });
    expectedNative.nodeExecutions.sort((left, right) => left.nodeId.localeCompare(right.nodeId));
    if (started) {
      const approval = native.approvals[0] as TeamHumanApproval, digest = createHash('sha256'), attemptId = `${human.nodeId}:attempt:1`;
      for (const part of [before.runId, human.nodeId, attemptId, attemptId]) { const bytes = Buffer.from(part), size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(bytes.length)); digest.update(size).update(bytes); }
      const approvalId = `human-decision-${digest.digest('hex')}`;
      expectedNative.approvals = [{ approvalId, runId: before.runId, stageId: human.nodeId, subject: 'human_decision', nodeId: human.nodeId, roleId: 'leader', reason: 'Human decision required.',
        requestedAction: 'continue_node', content: { title: human.title, body: human.prompt, artifactIds: [] }, risk: '', status: completed ? 'approved' : 'pending',
        decision: completed ? 'approve' : null, note: completed ? human.note : null, cause: completed ? 'human_decision' : null, idempotencyKey: '', createdAt: approval.createdAt, resolvedAt: completed ? approval.resolvedAt : null }];
      expectedNative.run.status = completed ? 'completed' : 'waiting_for_user'; expectedNative.startGate.status = 'started';
      expectedNative.nodeExecutions = expectedNative.nodeExecutions.map(initial => {
        if (!completed && initial.nodeId === end.nodeId) return initial;
        const actual = native.nodeExecutions.find(attempt => attempt.attemptId === initial.attemptId)!;
        return { ...initial, reason: initial.nodeId === 'start' ? 'initial' : 'edge', status: completed || initial.nodeId === 'start' ? 'completed' : initial.nodeId === human.nodeId ? 'waiting' : 'pending',
          updatedAt: !completed || initial.nodeId === 'start' ? approval.createdAt : initial.nodeId === human.nodeId ? approval.resolvedAt! : actual.updatedAt,
          outputSummary: completed || initial.nodeId === 'start' ? { outputPort: initial.nodeId === human.nodeId ? 'approved' : initial.nodeId === joinRun.nodeId ? 'joined' : 'completed' } : null };
      });
      expectedNative.events.push({ eventId: eventId('command', approvalId, count + 1), runId: before.runId, revision: count + 1, type: 'approval_requested', payload: {}, createdAt: approval.createdAt });
      if (completed) expectedNative.events.push({ eventId: eventId('approval', approvalId, count + 2), runId: before.runId, revision: count + 2, type: 'approval_resolved', payload: {}, createdAt: approval.resolvedAt! });
      eventsMatch &&= Number.isSafeInteger(approval.createdAt) && approval.createdAt >= saved.controlRun!.nativeSnapshot.nodeExecutions[0].createdAt
        && (!completed || human.approval?.outcome === 'committed' && Number.isSafeInteger(approval.resolvedAt) && approval.resolvedAt! >= approval.createdAt);
    }
    expectedNative.graph = nativeGraph; expectedNative.nextEventCursor = expectedNative.events.length + 1;
    expectedNative.diagnostics.counts = { ...expectedNative.diagnostics.counts, attempts: expectedNative.nodeExecutions.length, events: expectedNative.events.length, approvals: Number(started) };
    const nativeMatches = eventsMatch && isDeepStrictEqual(native, expectedNative) && appended.length === count - 3 + (started ? completed ? 2 : 1 : 0)
      && (!['waiting-config', 'approval-open', 'note'].includes(phase) || isDeepStrictEqual(native, joinRun.waiting));
    const edgeOpen = ['start-gated', 'human-gated', 'finish-draft'].includes(phase), configOpen = ['draft', 'selected', 'waiting-config', 'completed-config'].includes(phase), approvalOpen = ['approval-open', 'note', 'approved-open'].includes(phase), editor = view.editor;
    let uiMatches = view.dialogs === Number(edgeOpen || configOpen || approvalOpen) && (!editor || editor.alerts === 0 && editor.busy === (edgeOpen ? null : 'false') && editor.containsFocus);
    if (configOpen) uiMatches &&= editor !== null && editor.heading === (phase === 'draft' || phase === 'selected' ? text.nodeKindLabels.join : joinRun.title)
      && editor.title === (phase === 'draft' ? text.nodeKindLabels.join : joinRun.title) && editor.textarea === null && editor.selects === 0
      && isDeepStrictEqual(editor.sections, [{ label: text.nodeIncomingConnections, paragraphs: [text.joinConfigurationHint, ...(started ? [human.snapshot.graph.nodes[0].title, `${text.edgeTriggerCondition} · ${text.portLabels.completed}`, human.title, `${text.edgeTriggerCondition} · ${text.portLabels.approved}`] : [text.nodeNoConnections])] },
        { label: text.nodeOutgoingConnections, paragraphs: started ? [] : [text.nodeNoConnections] }]);
    if (configOpen && started) uiMatches &&= editor?.fields.some(field => field.term === text.portLabels.joined && field.value === end.title) === true;
    if (edgeOpen) uiMatches &&= editor !== null && editor.heading === text.edgeConfiguration && editor.selects === (phase === 'start-gated' ? 0 : 1)
      && (phase === 'finish-draft' || editor.fields.some(field => field.term === text.edgeAction && field.value === text.edgeActionOptions.gate));
    if (approvalOpen) uiMatches &&= editor !== null && editor.heading === (completed ? labels.run.approvals : labels.workspace.pendingApprovals.replace('{{count}}', '1'))
      && editor.paragraphs.includes(human.title) && editor.fields.some(field => field.term === labels.workspace.approvalContent && field.value === human.prompt)
      && editor.statuses.includes(labels.workspace.approvalStatus[completed ? 'approved' : 'pending']) && editor.textarea === (completed ? null : phase === 'note' ? human.note : '')
      && (completed ? editor.fields.some(field => field.term === labels.workspace.note && field.value === human.note) && !editor.buttons.some(button => ['approve', 'deny', 'abort'].some(decision => button.text === labels.run.approvalDecision[decision]))
        : ['approve', 'deny', 'abort'].every(decision => editor.buttons.some(button => button.text === labels.run.approvalDecision[decision] && !button.disabled)));
    if (started) uiMatches &&= view.status === text.statusValues[completed ? 'completed' : 'waitingForUser'] && view.nodes.every(node => node.id === 'start'
      ? node.label?.endsWith(text.statusValues.completed) : node.text?.includes(text.statusValues[completed ? 'completed' : node.id === human.nodeId ? 'waiting' : 'pending']));
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView(), auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor), callsSinceAnchor = auditRecords.slice(0, index);
    const mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId) || call.command === 'team.approvalResolve' && (call.detail as { runId?: string }).runId === before.runId);
    const agrees = graphMatches && nativeMatches && uiMatches && canvas.ready && view.nodes.length === expected.graph.nodes.length && human.callIds.length === count
      && isDeepStrictEqual(otherSnapshot, human.otherSnapshot) && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && isDeepStrictEqual(runs, saved.runs.map(run => started && run.runId === before.runId ? { ...run, status: completed ? 'completed' : 'waiting_for_user' } : run))
      && index >= 0 && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...human.callIds, ...(started ? [saved.controlRun!.callId!] : []), ...(completed ? [human.approval!.callId!] : [])].sort());
    if (phase === 'connected' && agrees) joinRun.connected = { snapshot, nativeSnapshot: native };
    if (phase === 'waiting' && agrees) { joinRun.waiting = native; human.waiting = native; }
    saved.observations.push({ phase: `join-${phase}`, at: Date.now(), snapshot, nativeSnapshot: native, otherSnapshot, canvas, view, labels, teams, nativeRuns: runs, nativeFacts: facts, chat,
      auditRecords, callsSinceAnchor, mutations, graphMatches, nativeMatches, uiMatches, agrees });
    await this.saveRunSearch();
    if (started || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The exact Join gates, pending partial input, original approval, completed joined output or unrelated native facts disagree');
    return { title: joinRun.title, selector: joinRun.selector ?? '' };
  }

  async armTeamRunStop(calls: CallLog) {
    const saved = this.requireRunSearch();
    if (saved.evidence !== 'team-human-stop' || !saved.human?.waiting || saved.human.approval || saved.runStop || saved.controlRun?.outcome !== 'started') throw new Error('Stop only the exact waiting owned Human Run once');
    saved.runStop = { anchor: await calls.auditHead('organization') };
    await this.saveRunSearch();
  }

  async reconcileTeamRunStop(calls: CallLog) {
    const saved = this.requireRunSearch(), stop = saved.runStop;
    if (!stop || stop.outcome) return;
    const runId = this.canvasControls!.runId, deadline = Date.now() + 35_000;
    for (;;) {
      const auditRecords = (await calls.auditSince('organization', stop.anchor)).flatMap(page => page.items);
      const index = stop.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === stop.anchor);
      if (index < 0) throw new Error('The original Stop Call anchor is unavailable; do not resend');
      const candidates = auditRecords.slice(0, index).filter(call => call.command === 'team.runCancel' && (call.detail as { runId?: string }).runId === runId);
      if (candidates.length > 1) throw new Error('Multiple Stop Calls match one click; do not guess');
      if (candidates.length === 1) {
        const call = await this.readRunSearchCall(candidates[0].callId);
        if (stop.callId && stop.callId !== call.callId) throw new Error('The original Stop Call identity changed');
        stop.callId = call.callId;
        saved.observations.push({ phase: 'run-stop-call', anchor: stop.anchor, call, auditRecords, callsSinceAnchor: auditRecords.slice(0, index) });
        await this.saveRunSearch();
        if (['failed', 'rejected', 'unknown', 'cancelled'].includes(call.status)) throw new Error('The original Stop did not confirm cancellation; no Stop was resent');
        if (call.status === 'succeeded' && call.end !== null) {
          if (call.module !== 'organization' || call.detail.runId !== runId || call.detail.outcome !== 'cancelled') throw new Error('The original Stop Call has no exact cancelled outcome');
          stop.outcome = 'cancelled'; await this.saveRunSearch(); return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The original Stop remains unconfirmed; no Stop was resent');
      await delay(150);
    }
  }

  async observeTeamRunStop(phase: 'cancelled' | 'review' | 'closed', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, human = saved.human, stop = saved.runStop;
    const waiting = saved.observations.find((row): row is { phase: string; snapshot: TeamCanvasSnapshot; nativeSnapshot: TeamNodeDetailSnapshot } => Boolean(row && typeof row === 'object' && 'phase' in row && row.phase === 'human-waiting'));
    if (saved.evidence !== 'team-human-stop' || !before || !human?.nodeId || stop?.outcome !== 'cancelled' || !waiting) throw new Error('Observe only the confirmed original owned Run cancellation');
    const snapshot = await this.readCanvasSnapshot(before.runId), otherSnapshot = await this.readCanvasSnapshot(saved.runs.find(run => run.runId !== before.runId)!.runId);
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('The exact cancelled native Run snapshot is unavailable');
    const native = reply.data.json as TeamNodeDetailSnapshot, approval = native.approvals[0] as TeamHumanApproval, cancelledAt = approval?.resolvedAt;
    const expected = structuredClone(waiting.snapshot), expectedNative = structuredClone(waiting.nativeSnapshot);
    expected.graph.status = 'cancelled'; expected.graph.nodes.find(node => node.nodeId === human.nodeId)!.status = 'cancelled';
    expectedNative.run.status = 'cancelled'; expectedNative.lifecycle = 'cancelled';
    const graph = expectedNative.graph as { status: string; nodes: { nodeId: string; status: string }[] };
    graph.status = 'cancelled'; graph.nodes.find(node => node.nodeId === human.nodeId)!.status = 'cancelled';
    const attempt = expectedNative.nodeExecutions.find(attempt => attempt.nodeId === human.nodeId)!;
    attempt.status = 'cancelled'; attempt.updatedAt = cancelledAt!;
    expectedNative.approvals = [{ ...waiting.nativeSnapshot.approvals[0] as TeamHumanApproval, status: 'aborted', decision: 'abort', cause: 'run_cancelled', note: null, resolvedAt: cancelledAt }];
    const revision = expectedNative.events.length + 1, candidate = `team-event-${before.runId}-approval-${approval?.approvalId}-${revision}`;
    expectedNative.events.push({ eventId: Buffer.byteLength(candidate) <= 128 ? candidate : `team-event-approval:${revision}:${createHash('sha256').update(candidate).digest('hex')}`,
      runId: before.runId, revision, type: 'approval_resolved', payload: {}, createdAt: cancelledAt! });
    expectedNative.nextEventCursor++; expectedNative.diagnostics.counts.events++;
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8'));
    const view = await this.electron.page.evaluate(() => {
      const section = document.querySelector('[data-team-graph-canvas="true"]')!.closest('section')!, dialogs = Array.from(document.querySelectorAll('[role="dialog"]')), dialog = dialogs[0];
      const panel = dialog?.querySelector('[role="tabpanel"][data-state="active"]');
      return { dialogs: dialogs.length, status: section.querySelector('header > div > span[title]')?.getAttribute('title'),
        headerButtons: Array.from(section.querySelectorAll('header button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })),
        buttons: Array.from(section.querySelectorAll('button')).map(button => button.textContent?.trim()),
        nodes: Array.from(section.querySelectorAll('[data-node-id]')).map(node => ({ id: node.getAttribute('data-node-id'), label: node.getAttribute('aria-label'), text: node.textContent?.trim() })),
        alerts: section.querySelectorAll('[role="alert"]').length, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        review: dialog && panel ? { heading: dialog.querySelector('h2')?.textContent, tabs: Array.from(dialog.querySelectorAll('[role="tab"][aria-selected="true"]')).map(tab => tab.textContent?.trim()),
          visible: panel.getClientRects().length > 0, busy: panel.querySelectorAll('[aria-busy="true"]').length, alerts: dialog.querySelectorAll('[role="alert"]').length,
          paragraphs: Array.from(panel.querySelectorAll('p')).map(element => element.textContent?.trim()), labels: Array.from(panel.querySelectorAll('ol > li span')).map(element => element.textContent?.trim()),
          fields: Array.from(panel.querySelectorAll('dt')).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
          times: Array.from(panel.querySelectorAll('time')).map(time => ({ dateTime: time.getAttribute('datetime'), text: time.textContent })),
          records: panel.querySelectorAll('ol > li').length, buttons: panel.querySelectorAll('button').length, textareas: panel.querySelectorAll('textarea').length,
          footer: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })) } : null };
    });
    const date = (value: number) => new Date(value).toLocaleString(language, { timeZone: view.timeZone });
    const expectedReview = phase === 'review' ? { heading: human.title, tabs: [labels.workspace.approval], visible: true, busy: 0, alerts: 0,
      paragraphs: [labels.workspace.humanReview, human.title], labels: [labels.workspace.approvalRunCancelled],
      fields: [{ term: labels.workspace.approvalContent, value: human.prompt }, { term: labels.workspace.created, value: date(approval.createdAt) }, { term: labels.workspace.resolved, value: date(cancelledAt!) }],
      times: [approval.createdAt, cancelledAt!].map(value => ({ dateTime: new Date(value).toISOString(), text: date(value) })), records: 1, buttons: 0, textareas: 0,
      footer: [{ text: labels.run.graphCanvas.closeNode, disabled: false }] } : null;
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor), callsSinceAnchor = auditRecords.slice(0, index);
    const mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId) || ['team.approvalResolve', 'team.runCancel'].includes(call.command) && (call.detail as { runId?: string }).runId === before.runId);
    const stopCall = await this.readRunSearchCall(stop.callId!);
    const agrees = Number.isSafeInteger(cancelledAt) && cancelledAt! >= stopCall.start && stopCall.end !== null && cancelledAt! <= stopCall.end
      && isDeepStrictEqual(snapshot, expected) && isDeepStrictEqual(native, expectedNative) && isDeepStrictEqual(otherSnapshot, human.otherSnapshot)
      && view.dialogs === Number(phase === 'review') && view.status === labels.run.graphCanvas.statusValues.cancelled && view.alerts === 0
      && !view.headerButtons.some(button => [labels.design.run, labels.design.starting, labels.run.stop].includes(button.text))
      && !view.buttons.some(button => button?.startsWith(labels.workspace.pendingApprovals.replace('{{count}}', '1')))
      && view.nodes.length === 3 && view.nodes.every(node => node.id === 'start' ? node.label?.endsWith(labels.run.graphCanvas.statusValues.completed)
        : node.text?.includes(labels.run.graphCanvas.statusValues[node.id === human.nodeId ? 'cancelled' : 'pending'])) && isDeepStrictEqual(view.review, expectedReview)
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs.map(run => run.runId === before.runId ? { ...run, status: 'cancelled' } : run))
      && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat) && index >= 0
      && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...human.callIds, saved.controlRun!.callId!, stop.callId!].sort());
    saved.observations.push({ phase: `run-stop-${phase}`, at: Date.now(), snapshot, nativeSnapshot: native, otherSnapshot, view, language, labels, teams, nativeRuns: runs, nativeFacts: facts, chat,
      stopCall, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `${saved.evidence}-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The exact Run cancellation, same attempts, retained non-actionable approval or unrelated native facts disagree');
  }

  async armTeamHumanApproval(calls: CallLog) {
    const saved = this.requireRunSearch(), human = saved.human;
    if (!isTeamHumanExecution(saved.evidence) || !human?.waiting || human.approval || saved.controlRun?.outcome !== 'started') throw new Error('Resolve only the exact pending owned human decision once');
    human.approval = { anchor: await calls.auditHead('organization'), approvalId: (human.waiting.approvals[0] as TeamHumanApproval).approvalId };
    await this.saveRunSearch();
  }

  async reconcileTeamHumanApproval(calls: CallLog) {
    const saved = this.requireRunSearch(), pending = saved.human?.approval;
    if (!pending || pending.outcome) return;
    const runId = this.canvasControls!.runId, deadline = Date.now() + 35_000;
    for (;;) {
      const auditRecords = (await calls.auditSince('organization', pending.anchor)).flatMap(page => page.items);
      const index = pending.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === pending.anchor);
      if (index < 0) throw new Error('The original approval Call anchor is unavailable; do not resend');
      const candidates = auditRecords.slice(0, index).filter(call => call.command === 'team.approvalResolve' && (call.detail as { runId?: string }).runId === runId);
      if (candidates.length > 1) throw new Error('Multiple approval Calls match one click; do not guess');
      if (candidates.length === 1) {
        const call = await this.readRunSearchCall(candidates[0].callId);
        if (pending.callId && pending.callId !== call.callId) throw new Error('The original approval Call identity changed');
        pending.callId = call.callId;
        saved.observations.push({ phase: 'human-approval-call', approvalId: pending.approvalId, anchor: pending.anchor, call, auditRecords, callsSinceAnchor: auditRecords.slice(0, index) });
        await this.saveRunSearch();
        if (['failed', 'rejected', 'unknown', 'cancelled'].includes(call.status)) throw new Error('The original approval did not commit; no approval was resent');
        if (call.status === 'succeeded' && call.end !== null) {
          if (call.module !== 'organization' || call.detail.runId !== runId || call.detail.outcome !== 'command_committed') throw new Error('The original approval Call has no exact committed outcome');
          pending.outcome = 'committed'; await this.saveRunSearch(); return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The original approval remains unconfirmed; no approval was resent');
      await delay(150);
    }
  }

  async observeTeamCronRun(phase: 'before' | 'configured' | 'armed' | 'completed', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, end = saved.nodeEnd, edge = saved.edge;
    if (saved.evidence !== 'team-start-cron-run' || !before || !end?.nodeId || !edge?.edgeId || end.pending) throw new Error('Observe only the reconciled owned Cron Start to End graph');
    const snapshot = await this.readCanvasSnapshot(before.runId), other = saved.runs.find(run => run.runId !== before.runId)!;
    const otherSnapshot = await this.readCanvasSnapshot(other.runId);
    const request = { id: 'team.runtime', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint } };
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      ...request, operationId: 'team.runSnapshot', target: { kind: 'team-run', teamId: before.teamId, runId: before.runId },
      input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const triggerReply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      ...request, operationId: 'team.triggerList', target: { kind: 'team', teamId: before.teamId }, input: {},
    } });
    const triggers = triggerReply.ok ? triggerReply.data.json as { triggers: unknown[] } : null;
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !native || !triggerReply.ok || !triggerReply.data.ok
      || triggerReply.data.status !== 200 || !Array.isArray(triggers?.triggers)) throw new Error('The exact Cron graph, attempts and native trigger directory are unavailable');
    if (phase === 'before' && !saved.cronRun) saved.cronRun = { snapshot, nativeSnapshot: native, otherSnapshot };
    const cron = saved.cronRun;
    if (!cron) throw new Error('The original manual Start to End baseline is unavailable');
    const started = phase === 'armed' || phase === 'completed', completed = phase === 'completed', configured = phase !== 'before';
    const expected = structuredClone(cron.snapshot), expectedNative = structuredClone(cron.nativeSnapshot);
    if (configured) {
      expected.graph.nodes.find(node => node.nodeId === 'start')!.config = { trigger: { mode: 'cron', cron: '*/1 * * * *' } };
      expected.graph.nodes.find(node => node.nodeId === 'start')!.status = 'pending'; expected.graph.status = 'pending';
    }
    if (started) {
      const envelope = expected as TeamCanvasSnapshot & { startGate: { status: string } }; envelope.startGate = { status: 'started' };
      expectedNative.startGate.status = 'started';
    }
    const newEvents = native.events.slice(cron.nativeSnapshot.events.length), patchCall = saved.observations
      .filter((value): value is { phase: string; call: TeamSearchCall } => Boolean(value && typeof value === 'object' && 'phase' in value && value.phase === 'node-save-call' && 'call' in value))
      .find(value => value.call.callId === end.callIds[2])?.call;
    const event = newEvents[0], sequence = Math.max(1, cron.nativeSnapshot.nextEventCursor);
    const patchMatches = !configured ? newEvents.length === 0 : newEvents.length === 1 && patchCall && event
      && isDeepStrictEqual(event, { eventId: `team-event-${before.runId}-${patchCall.detail.commandId}-${sequence}`, runId: before.runId,
        revision: sequence, type: 'graph_patch_accepted', payload: {}, createdAt: event.createdAt })
      && patchCall.end !== null && event.createdAt >= patchCall.start && event.createdAt <= patchCall.end;
    const originals = cron.nativeSnapshot.nodeExecutions, updated = event?.createdAt;
    expectedNative.nodeExecutions = originals.map(attempt => configured && attempt.nodeId === 'start' ? { ...attempt, status: 'pending', updatedAt: updated! } : attempt);
    let batch = 0, firedAt = 0;
    if (completed) {
      const current = native.nodeExecutions.filter(attempt => attempt.currentAttempt), currentStart = current.find(attempt => attempt.nodeId === 'start');
      batch = currentStart?.batchId ?? 0; firedAt = currentStart?.createdAt ?? 0;
      expected.graph.status = 'completed'; for (const node of expected.graph.nodes) node.status = 'completed';
      expected.graph.edges = expected.graph.edges.map(value => ({ ...value as Record<string, unknown>, status: 'satisfied' }));
      expectedNative.run.status = 'completed';
      expectedNative.nodeExecutions = originals.flatMap(original => {
        const initial = expectedNative.nodeExecutions.find(attempt => attempt.attemptId === original.attemptId)!;
        const history = [{ ...initial, currentAttempt: false }];
        for (let number = 2; number <= batch; number++) {
          const actual = native.nodeExecutions.find(attempt => attempt.nodeId === original.nodeId && attempt.attemptNumber === number);
          if (!actual) continue;
          history.push({ ...original, attemptId: `${original.nodeId}:attempt:${number}`, nodeExecutionId: `${original.nodeId}:attempt:${number}`,
            attemptNumber: number, batchId: number, currentAttempt: number === batch, reason: original.nodeId === 'start' ? 'trigger' : 'edge',
            status: 'completed', createdAt: actual.createdAt, updatedAt: actual.updatedAt, outputSummary: { outputPort: 'completed' } });
        }
        return history;
      });
      expectedNative.diagnostics.counts.attempts = originals.length * batch;
    }
    expectedNative.graph = structuredClone(expected.graph);
    (expectedNative.graph as TeamCanvasSnapshot['graph']).edges = expected.graph.edges.map(value => { const edge = { ...value as Record<string, unknown> }; delete edge.dependency; return edge; });
    expectedNative.events = [...cron.nativeSnapshot.events, ...newEvents]; expectedNative.diagnostics.counts.events += Number(configured);
    expectedNative.nextEventCursor = configured ? sequence + 1 : cron.nativeSnapshot.nextEventCursor;
    const teams = await this.searchTeams(), runs = await this.readSearchRuns(), canvas = await this.teamCanvasView();
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      run: { stop: string; graphCanvas: { statusValues: { pending: string; completed: string } } }; design: { run: string; starting: string };
    };
    const view = await this.electron.page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => ({
      dialogs: document.querySelectorAll('[role="dialog"]').length, alerts: canvas.closest('section')?.querySelectorAll('[role="alert"]').length,
      headerButtons: Array.from(canvas.closest('section')?.querySelectorAll('header button') ?? []).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })),
      status: canvas.closest('section')?.querySelector('header > div > span[title]')?.getAttribute('title'),
    }));
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const count = configured ? 3 : 2, expectedCalls = [...end.callIds, ...(started && saved.controlRun?.callId ? [saved.controlRun.callId] : [])];
    const attemptsMatch = !completed || Number.isSafeInteger(batch) && batch >= 2 && batch <= 3 && native.nodeExecutions.length === batch * 2
      && native.nodeExecutions.filter(attempt => attempt.attemptNumber > 1).every(attempt => Number.isSafeInteger(attempt.createdAt)
        && attempt.createdAt >= (Math.floor(cron.armedAt! / 60_000) + attempt.attemptNumber - 1) * 60_000
        && attempt.createdAt < (Math.floor(cron.armedAt! / 60_000) + attempt.attemptNumber) * 60_000
        && attempt.updatedAt >= attempt.createdAt && attempt.updatedAt <= Date.now())
      && native.nodeExecutions.filter(attempt => attempt.nodeId === 'start' && attempt.attemptNumber > 1).every(attempt => {
        const target = native.nodeExecutions.find(value => value.nodeId === end.nodeId && value.attemptNumber === attempt.attemptNumber);
        return target?.createdAt === attempt.createdAt && target.updatedAt === attempt.updatedAt;
      });
    const graphMatches = isDeepStrictEqual({ ...snapshot, graphVersion: cron.snapshot.graphVersion }, expected)
      && (configured ? snapshot.graphVersion !== cron.snapshot.graphVersion : snapshot.graphVersion === cron.snapshot.graphVersion)
      && (!started || snapshot.graphVersion === cron.configured!.snapshot.graphVersion);
    const agrees = patchMatches && graphMatches && attemptsMatch && isDeepStrictEqual(native, expectedNative) && native.run.teamId === before.teamId && native.run.runId === before.runId
      && originals.length === 2 && originals.every(attempt => attempt.reason === 'initial' && attempt.attemptNumber === 1 && attempt.batchId === 1 && attempt.currentAttempt)
      && cron.snapshot.graph.nodes.length === 2 && cron.snapshot.graph.edges.length === 1 && cron.snapshot.graph.nodes.find(node => node.nodeId === 'start')?.config?.trigger === undefined
      && isDeepStrictEqual(triggers, { triggers: started ? [{ teamId: before.teamId, runId: before.runId, startNodeId: 'start', trigger: { kind: 'cron', expression: '*/1 * * * *' } }] : [] })
      && (!started || saved.controlRun?.outcome === 'started') && isDeepStrictEqual(otherSnapshot, cron.otherSnapshot)
      && canvas.ready && view.dialogs === 0 && view.alerts === 0 && canvas.nodes.length === 2
      && (!started || !view.headerButtons.some(button => [labels.design.run, labels.design.starting, labels.run.stop].includes(button.text ?? '')))
      && (!configured || view.status === labels.run.graphCanvas.statusValues[completed ? 'completed' : 'pending'])
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs.map(run => completed && run.runId === before.runId ? { ...run, status: 'completed' } : run))
      && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat) && index >= 0 && end.callIds.length === count
      && mutations.length === expectedCalls.length && isDeepStrictEqual(mutations.map(call => call.callId).sort(), expectedCalls.sort());
    const at = Date.now();
    if (phase === 'configured' && agrees) cron.configured = { snapshot, nativeSnapshot: native };
    if (phase === 'armed' && agrees) cron.armedAt = at;
    saved.observations.push({ phase: `cron-run-${phase}`, at, snapshot, nativeSnapshot: native, otherSnapshot, triggers, canvas, view, labels, batch, firedAt,
      teams, nativeRuns: runs, nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-cron-run-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The real timed Cron batch, armed trigger, exact native graph, attempts or unchanged owned Team facts disagree');
  }

  async observeTeamRuleExecutionDetails(tab: 'output' | 'activity') {
    const saved = this.requireRunSearch(), before = this.canvasControls, rule = saved.nodeRule;
    if (!isTeamRuleExecution(saved.evidence) || !before || !rule?.nodeId || saved.controlRun?.outcome !== 'started') throw new Error('Inspect only the confirmed owned rule execution');
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const view = await this.electron.page.locator('[role="dialog"]').evaluate(dialog => {
      const panel = dialog.querySelector('[role="tabpanel"][data-state="active"]')!;
      return { heading: dialog.querySelector('h2')?.textContent,
        tabs: Array.from(dialog.querySelectorAll('[role="tab"]')).filter(tab => tab.getAttribute('aria-selected') === 'true').map(tab => tab.textContent?.trim()),
        paragraphs: Array.from(panel.querySelectorAll('p')).map(element => element.textContent?.trim()), alerts: dialog.querySelectorAll('[role="alert"]').length,
        busy: panel.querySelectorAll('[aria-busy="true"]').length, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        activity: Array.from(panel.querySelectorAll('ol > li')).map(item => ({ heading: item.querySelector('h3')?.textContent?.trim(),
          status: item.querySelector(':scope > div > span')?.textContent?.trim(), fields: Array.from(item.querySelectorAll('dt')).map(term => ({ term: term.textContent?.trim(), value: term.nextElementSibling?.textContent?.trim() })),
          open: item.querySelector('details')?.open, raw: item.querySelector('pre')?.textContent, rawVisible: Boolean(item.querySelector('pre')?.getClientRects().length) })),
        footer: Array.from(dialog.querySelectorAll('footer button')).map(button => ({ text: button.textContent?.trim(), disabled: button.hasAttribute('disabled') })) };
    });
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const labels = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      workspace: { output: string; activity: string; outputPort: string; attempt: string; executionReason: string; executionReasons: { edge: string }; created: string; updated: string };
      run: { graphCanvas: { closeNode: string; statusValues: { completed: string }; portLabels: { passed: string; failed: string } } };
    };
    const output = teamRuleExecution(saved.evidence).output;
    const attempt = native?.nodeExecutions.find(attempt => attempt.nodeId === rule.nodeId), text = labels.workspace, canvas = labels.run.graphCanvas;
    const date = (value: number) => new Date(value).toLocaleString(language, { timeZone: view.timeZone });
    const expectedActivity = tab === 'activity' && attempt ? [{ heading: text.attempt.replace('{{count}}', String(attempt.attemptNumber)), status: canvas.statusValues.completed,
      fields: [{ term: text.executionReason, value: text.executionReasons.edge }, { term: text.created, value: date(attempt.createdAt) },
        { term: text.updated, value: date(attempt.updatedAt) }, { term: text.outputPort, value: canvas.portLabels[output] }],
      open: true, raw: JSON.stringify(attempt, null, 2), rawVisible: true }] : [];
    const agrees = reply.ok && reply.data.ok && reply.data.status === 200 && native?.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'completed' && attempt?.status === 'completed' && attempt.reason === 'edge' && attempt.outputSummary?.outputPort === output
      && view.heading === rule.title && isDeepStrictEqual(view.tabs, [text[tab]]) && view.alerts === 0 && view.busy === 0
      && isDeepStrictEqual(view.paragraphs, tab === 'output' ? [`${text.outputPort}: ${canvas.portLabels[output]}`] : [])
      && isDeepStrictEqual(view.activity, expectedActivity) && isDeepStrictEqual(view.footer, [{ text: canvas.closeNode, disabled: false }]);
    saved.observations.push({ phase: `rule-execution-${tab}`, at: Date.now(), nativeSnapshot: native, view, labels, language, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-rule-execution-${tab}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The rule output branch or expanded execution record does not match its exact completed native attempt');
  }

  prepareTeamNodeSave() {
    const saved = this.requireRunSearch(), before = this.canvasControls, node = before?.snapshot.graph.nodes[0];
    if (saved.evidence !== 'team-node-save' || !before || before.snapshot.graph.nodes.length !== 1 || node?.kind !== 'start'
      || !node.title || node.config?.trigger && node.config.trigger.mode !== 'manual') throw new Error('Save only the settled owned manual Start title');
    saved.nodeSave ??= { original: node.title, saved: `E2E 已保存 🍵 ${saved.name}`, selector: `[data-node-id=${JSON.stringify(node.nodeId)}]`, callIds: [] };
    return { original: saved.nodeSave.original, saved: saved.nodeSave.saved, selector: saved.nodeSave.selector };
  }

  async armTeamNodeSave(phase: NonNullable<TeamNodePatch['pending']>['phase'], calls: CallLog) {
    const saved = this.requireRunSearch(), endLifecycle = ['team-end-lifecycle', 'team-edge-lifecycle', 'team-edge-edit', 'team-control-run', 'team-start-cron-run', 'team-node-position', 'team-canvas-direction', 'team-canvas-arrange', 'team-graph-yaml-export'].includes(saved.evidence);
    const patch = ['team-assignment-lifecycle', 'team-assignment-details', 'team-role-session', 'team-role-session-selection'].includes(saved.evidence) ? saved.assignmentLifecycle : isTeamHumanExecution(saved.evidence) ? saved.human : saved.evidence === 'team-start-cron-save' ? saved.startCron : ['team-rule-lifecycle', 'team-rule-run', 'team-rule-no-artifact'].includes(saved.evidence) ? saved.nodeRule : endLifecycle ? saved.nodeEnd : saved.nodeSave;
    const phases = saved.evidence === 'team-role-session-selection' ? ['create', 'save', 'restore', 'delete'] : saved.evidence === 'team-role-session' ? ['create', 'save', 'delete'] : ['team-assignment-lifecycle', 'team-assignment-details'].includes(saved.evidence) ? ['create', 'save', 'delete', 'create', 'save', 'delete'] : isTeamJoinExecution(saved.evidence) ? ['create', 'edge-create', 'end-create', 'join-create', 'start-gate', 'human-gate', 'finish-create'] : isTeamHumanExecution(saved.evidence) ? ['create', 'edge-create', 'end-create', 'finish-create'] : saved.evidence === 'team-start-cron-run' ? ['create', 'edge-create', 'save'] : isTeamRuleExecution(saved.evidence) ? ['create', 'edge-create', 'end-create', 'finish-create'] : saved.evidence === 'team-canvas-arrange' ? ['create', 'edge-create', 'arrange'] : saved.evidence === 'team-node-position' ? ['create', 'save', 'restore', 'delete'] : saved.evidence === 'team-rule-lifecycle' ? ['create', 'save', 'delete'] : saved.evidence === 'team-edge-edit' ? ['create', 'edge-create', 'edge-save', 'edge-restore', 'edge-delete', 'delete']
      : ['team-edge-lifecycle', 'team-control-run', 'team-graph-yaml-export'].includes(saved.evidence) ? ['create', 'edge-create', 'edge-delete', 'delete'] : endLifecycle ? ['create', 'delete'] : ['save', 'restore'];
    if (!patch || patch.pending || saved.pending || saved.deleted || phases[patch.callIds.length] !== phase) {
      throw new Error('Reconcile the original node graph Call before another owned UI mutation');
    }
    patch.pending = { phase, anchor: await calls.auditHead('organization') };
    await this.saveRunSearch();
  }

  async reconcileTeamNodeSave(calls: CallLog) {
    const saved = this.requireRunSearch(), nodeSave = ['team-assignment-lifecycle', 'team-assignment-details', 'team-role-session', 'team-role-session-selection'].includes(saved.evidence) ? saved.assignmentLifecycle : isTeamHumanExecution(saved.evidence) ? saved.human : saved.evidence === 'team-start-cron-save' ? saved.startCron : ['team-rule-lifecycle', 'team-rule-run', 'team-rule-no-artifact'].includes(saved.evidence) ? saved.nodeRule
      : ['team-end-lifecycle', 'team-edge-lifecycle', 'team-edge-edit', 'team-control-run', 'team-start-cron-run', 'team-node-position', 'team-canvas-direction', 'team-canvas-arrange', 'team-graph-yaml-export'].includes(saved.evidence) ? saved.nodeEnd : saved.nodeSave;
    const pending = nodeSave?.pending, before = this.canvasControls;
    if (!pending) return;
    if (!nodeSave || !before) throw new Error('The owned node save baseline is unavailable');
    const deadline = Date.now() + 35_000;
    for (;;) {
      const auditRecords = (await calls.auditSince('organization', pending.anchor)).flatMap(page => page.items);
      const index = pending.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === pending.anchor);
      if (index < 0) throw new Error('The original node save Call anchor is unavailable; do not resend');
      const candidates = auditRecords.slice(0, index).filter(call => call.command === 'team.graphPatch'
        && (call.detail as { runId?: string }).runId === before.runId);
      if (candidates.length > 1) throw new Error('Multiple Calls match the same node save click; do not guess');
      if (candidates.length === 1) {
        const call = await this.readRunSearchCall(candidates[0].callId);
        if (pending.callId && pending.callId !== call.callId) throw new Error('The original node save Call identity changed');
        pending.callId = call.callId;
        saved.observations.push({ phase: 'node-save-call', operation: pending.phase, anchor: pending.anchor, call, auditRecords, callsSinceAnchor: auditRecords.slice(0, index) });
        await this.saveRunSearch();
        if (['failed', 'rejected', 'cancelled', 'unknown'].includes(call.status)) throw new Error('The same node save Call failed or remains unknown; do not resend');
        if (call.status === 'succeeded' && call.end !== null) {
          if (call.command !== 'team.graphPatch' || call.module !== 'organization' || call.detail.teamId !== before.teamId
            || call.detail.runId !== before.runId || call.detail.outcome !== 'command_committed') throw new Error('The exact owned node patch has no committed native outcome');
          nodeSave.callIds.push(call.callId);
          nodeSave.pending = undefined;
          await this.saveRunSearch();
          return;
        }
      }
      if (Date.now() >= deadline) throw new Error('The original node save remains unconfirmed; no mutation was resent');
      await delay(150);
    }
  }

  async observeTeamNodeSave(phase: 'before' | 'saved' | 'restored', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, nodeSave = saved.nodeSave;
    if (!before || !nodeSave || nodeSave.pending) throw new Error('Observe only a reconciled owned node save');
    const snapshot = await this.readCanvasSnapshot(before.runId), runs = await this.readSearchRuns(), teams = await this.searchTeams();
    const expected = structuredClone(before.snapshot);
    if (phase === 'saved') expected.graph.nodes[0].title = nodeSave.saved;
    const comparable = { ...snapshot, graphVersion: before.snapshot.graphVersion };
    const expectedCalls = phase === 'before' ? 0 : phase === 'saved' ? 1 : 2;
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const versionMatches = phase === 'saved' ? snapshot.graphVersion !== before.snapshot.graphVersion : snapshot.graphVersion === before.snapshot.graphVersion;
    const stableRuns = runs.map(run => {
      const original = saved.runs.find(value => value.runId === run.runId);
      return run.runId === before.runId && original ? { ...run, revision: original.revision, updatedAt: original.updatedAt } : run;
    });
    const canvas = await this.teamCanvasView(), title = phase === 'saved' ? nodeSave.saved : nodeSave.original;
    const agrees = versionMatches && isDeepStrictEqual(comparable, expected) && isDeepStrictEqual(stableRuns, saved.runs)
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && canvas.nodes.length === 1 && canvas.nodes[0].id === before.snapshot.graph.nodes[0].nodeId && canvas.nodes[0].label?.startsWith(`${title}: `)
      && index >= 0 && nodeSave.callIds.length === expectedCalls && mutations.length === expectedCalls
      && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...nodeSave.callIds].sort());
    saved.observations.push({ phase: `node-save-${phase}`, snapshot, nativeRuns: runs, teams, nativeFacts: facts, chat, canvas,
      auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    if (phase === 'saved' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-node-save-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Saved node title, exact native graph delta, same-call outcomes or unrelated Team facts disagree');
  }

  async prepareTeamNodePosition() {
    const saved = this.requireRunSearch(), before = this.canvasControls, end = saved.nodeEnd;
    if (saved.evidence !== 'team-node-position' || !before || !end?.nodeId || !end.position || end.pending || end.callIds.length !== 1 || saved.nodePosition) {
      throw new Error('Move only the reconciled owned End node with its exact persisted position');
    }
    const snapshot = await this.readCanvasSnapshot(before.runId), canvas = await this.teamCanvasView();
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const { run } = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      run: { graphCanvas: { verticalLayout: string; horizontalLayout: string } };
    };
    const vertical = canvas.pressed.includes(run.graphCanvas.verticalLayout), horizontal = canvas.pressed.includes(run.graphCanvas.horizontalLayout);
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !native || native.run.runId !== before.runId || native.run.teamId !== before.teamId
      || native.run.status !== 'created' || native.startGate.status !== 'intake' || !isDeepStrictEqual(native.graph, snapshot.graph)
      || !isDeepStrictEqual(snapshot.graph.layout.nodePositions[end.nodeId], end.position) || snapshot.graph.nodes.length !== 2 || snapshot.graph.edges.length !== 0
      || vertical === horizontal || !canvas.ready || !canvas.pressed.includes(before.labels.selectTool)) throw new Error('The exact two-node native graph and one selected layout direction are required');
    saved.nodePosition = { snapshot, nativeSnapshot: native, direction: vertical ? 'vertical' : 'horizontal' };
    saved.observations.push({ phase: 'node-position-before', ...saved.nodePosition, canvas, labels: run.graphCanvas });
    await this.saveRunSearch();
  }

  async dragTeamNodePosition(direction: 'forward' | 'back') {
    const saved = this.requireRunSearch(), baseline = this.canvasControls, position = saved.nodePosition, end = saved.nodeEnd;
    if (saved.evidence !== 'team-node-position' || !baseline || !position || !end?.nodeId || !end.position || !end.pending
      || end.pending.phase !== (direction === 'forward' ? 'save' : 'restore')) throw new Error('Anchor the exact owned layout mutation before its one pointer gesture');
    const before = await this.teamCanvasView(), node = before.screenNodes.find(node => node.id === end.nodeId);
    if (!node || !before.ready || !before.pressed.includes(baseline.labels.selectTool) || !Number.isFinite(before.scale) || before.scale <= 0) throw new Error('Use the visible owned node and real Select tool');
    const forward = { x: Math.round(64 / before.scale), y: Math.round(40 / before.scale) };
    const projectedDelta = direction === 'forward' ? forward : position.moved ? position.direction === 'vertical'
      ? { x: end.position.y - position.moved.y, y: end.position.x - position.moved.x }
      : { x: end.position.x - position.moved.x, y: end.position.y - position.moved.y } : null;
    if (!projectedDelta) throw new Error('Restore only the previously confirmed owned position');
    if (direction === 'forward') position.moved = position.direction === 'vertical'
      ? { x: end.position.x + forward.y, y: end.position.y + forward.x } : { x: end.position.x + forward.x, y: end.position.y + forward.y };
    const from = { x: node.x + node.width / 2, y: node.y + 34 }, to = { x: from.x + projectedDelta.x * before.scale, y: from.y + projectedDelta.y * before.scale }, box = before.viewport;
    if (![from, to].every(point => point.x > box.x + 48 && point.x < box.x + box.width - 48 && point.y > box.y + 64 && point.y < box.y + box.height - 80)) {
      throw new Error('Keep the owned node gesture outside ports, toolbars and edge auto-scroll regions');
    }
    const page = this.electron.page, failures: unknown[] = [];
    let heldCursor: string | undefined;
    await this.saveRunSearch();
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      heldCursor = await page.locator(`[data-team-graph-canvas="true"] ${end.selector}`).evaluate(node => getComputedStyle(node).cursor);
      await page.mouse.move(to.x, to.y, { steps: 8 });
    } catch (error) { failures.push(error); }
    finally { try { await page.mouse.up(); } catch (error) { failures.push(error); } }
    saved.observations.push({ phase: `node-position-pointer-${direction}`, before, from, to, projectedDelta, heldCursor, expected: direction === 'forward' ? position.moved : end.position, errors: failures.map(String) });
    await this.saveRunSearch();
    if (failures.length) throw new AggregateError(failures, 'Owned node pointer drag failed; mouse release failures are retained');
  }

  async observeTeamNodePosition(phase: 'moved' | 'restored', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, position = saved.nodePosition, end = saved.nodeEnd;
    if (saved.evidence !== 'team-node-position' || !before || !position?.moved || !end?.nodeId || !end.position || end.pending) throw new Error('Observe only the original confirmed layout Call');
    const expectedPosition = phase === 'moved' ? position.moved : end.position;
    const snapshot = await this.readCanvasSnapshot(before.runId), canvas = await this.teamCanvasView(), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null, expected = structuredClone(position.snapshot);
    expected.graph.layout.nodePositions[end.nodeId] = expectedPosition;
    const expectedNativeGraph = structuredClone(expected.graph);
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const count = phase === 'moved' ? 2 : 3, projected = position.direction === 'vertical' ? { x: expectedPosition.y, y: expectedPosition.x } : expectedPosition;
    const node = canvas.nodes.find(node => node.id === end.nodeId);
    const view = await this.electron.page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => ({
      dialogs: document.querySelectorAll('[role="dialog"]').length, alerts: canvas.closest('section')?.querySelectorAll('[role="alert"]').length,
    }));
    const agrees = isDeepStrictEqual(snapshot, expected) && snapshot.graphVersion === position.snapshot.graphVersion
      && reply.ok && reply.data.ok && reply.data.status === 200 && native?.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'created' && native.startGate.status === 'intake' && isDeepStrictEqual(native.graph, expectedNativeGraph)
      && isDeepStrictEqual(native.nodeExecutions, position.nativeSnapshot.nodeExecutions)
      && ['nodeDeliveries', 'approvals', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
        .every(key => isDeepStrictEqual(native[key as keyof TeamNodeDetailSnapshot], position.nativeSnapshot[key as keyof TeamNodeDetailSnapshot]))
      && canvas.ready && canvas.pressed.includes(before.labels.selectTool) && node?.left === `${projected.x}px` && node.top === `${projected.y}px`
      && isDeepStrictEqual(canvas.nodes.map(node => node.id).sort(), position.snapshot.graph.nodes.map(node => node.nodeId).sort())
      && view.dialogs === 0 && view.alerts === 0 && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(teams, before.teams)
      && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat) && index >= 0 && mutations.length === count && end.callIds.length === count
      && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...end.callIds].sort());
    saved.observations.push({ phase: `node-position-${phase}`, snapshot, nativeSnapshot: native, canvas, view, teams, nativeRuns: runs, nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-node-position-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('The exact owned node position, unchanged graph definition and attempts, same layout Call or original Team facts disagree');
  }

  async observeTeamCanvasDirection(phase: 'before' | 'horizontal' | 'restored', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, end = saved.nodeEnd;
    if (saved.evidence !== 'team-canvas-direction' || !before || !end?.nodeId || !end.position || end.pending || end.callIds.length !== 1) throw new Error('Change direction only for the settled owned two-node graph');
    const snapshot = await this.readCanvasSnapshot(before.runId), canvas = await this.teamCanvasView(), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    if (phase === 'before' && native && !saved.canvasDirection) saved.canvasDirection = { snapshot, nativeSnapshot: native, canvas };
    const baseline = saved.canvasDirection;
    if (!baseline) throw new Error('The exact native direction baseline is unavailable');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const { run } = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      run: { graphCanvas: { verticalLayout: string; horizontalLayout: string } };
    };
    const ports = await this.electron.page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => Array.from(canvas.querySelectorAll<HTMLElement>('[data-node-id]')).map(node => ({
      nodeId: node.dataset.nodeId, ports: Array.from(node.querySelectorAll('button')).map(port => {
        const rect = port.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      }),
    })));
    const horizontal = phase === 'horizontal', projected = horizontal ? end.position : { x: end.position.y, y: end.position.x };
    const node = canvas.nodes.find(node => node.id === end.nodeId);
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const portGeometry = ports.length === 2 && ports.every(row => {
      const node = canvas.screenNodes.find(node => node.id === row.nodeId), port = row.ports[0];
      if (!node || row.ports.length !== 1 || !port || !['start', end.nodeId].includes(row.nodeId ?? '')) return false;
      const x = node.x + node.width * (horizontal ? Number(row.nodeId === 'start') : 0.5);
      const y = node.y + node.height * (horizontal ? 0.5 : Number(row.nodeId === 'start'));
      return Math.abs(port.x - x) < 1.5 && Math.abs(port.y - y) < 1.5;
    });
    const agrees = reply.ok && reply.data.ok && reply.data.status === 200 && native?.run.runId === before.runId && native.run.teamId === before.teamId
      && native.run.status === 'created' && native.startGate.status === 'intake' && isDeepStrictEqual(native.graph, snapshot.graph)
      && isDeepStrictEqual(snapshot, baseline.snapshot) && isDeepStrictEqual(native, baseline.nativeSnapshot)
      && snapshot.graph.nodes.length === 2 && snapshot.graph.edges.length === 0 && end.position.x !== end.position.y
      && isDeepStrictEqual(snapshot.graph.layout.nodePositions[end.nodeId], end.position)
      && canvas.ready && canvas.pressed.includes(before.labels.selectTool) && !canvas.pressed.includes(before.labels.panTool)
      && canvas.pressed.includes(horizontal ? run.graphCanvas.horizontalLayout : run.graphCanvas.verticalLayout)
      && !canvas.pressed.includes(horizontal ? run.graphCanvas.verticalLayout : run.graphCanvas.horizontalLayout)
      && canvas.heading === baseline.canvas.heading && canvas.scale > 0 && canvas.scale <= 1 && Math.abs(canvas.scaleY - canvas.scale) < 0.00001
      && isDeepStrictEqual(canvas.percentage, [`${Math.round(canvas.scale * 100)}%`]) && node?.left === `${projected.x}px` && node.top === `${projected.y}px` && portGeometry
      && isDeepStrictEqual(canvas.nodes.map(node => node.id).sort(), snapshot.graph.nodes.map(node => node.nodeId).sort())
      && (phase !== 'restored' || isDeepStrictEqual(canvas.nodes, baseline.canvas.nodes))
      && isDeepStrictEqual(teams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat)
      && index >= 0 && mutations.length === 1 && mutations[0].callId === end.callIds[0];
    saved.observations.push({ phase: `canvas-direction-${phase}`, snapshot, nativeSnapshot: native, canvas, ports, labels: run.graphCanvas, teams, nativeRuns: runs,
      nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-canvas-direction-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Direction selection, canonical coordinate projection, port geometry, unchanged native graph or original Team facts disagree');
  }

  async observeTeamArrangement(phase: 'before' | 'arranged' | 'away' | 'reopened', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), before = this.canvasControls, end = saved.nodeEnd, edge = saved.edge;
    if (saved.evidence !== 'team-canvas-arrange' || !before || !end?.nodeId || !edge?.edgeId || end.pending) throw new Error('Arrange only the exact reconciled owned Start to End graph');
    const snapshot = await this.readCanvasSnapshot(before.runId), other = saved.runs.find(run => run.runId !== before.runId)!;
    const otherSnapshot = await this.readCanvasSnapshot(other.runId), canvas = await this.teamCanvasView(), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
      id: 'team.runtime', operationId: 'team.runSnapshot', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
      target: { kind: 'team-run', teamId: before.teamId, runId: before.runId }, input: { teamId: before.teamId, runId: before.runId, includeMessages: false },
    } });
    const native = reply.ok ? reply.data.json as TeamNodeDetailSnapshot : null;
    if (phase === 'before' && native && !saved.arrangement) {
      saved.arrangement = { snapshot, nativeSnapshot: native, otherSnapshot };
      const original = await this.electron.page.locator('[data-team-graph-canvas="true"]').elementHandle();
      if (!original) throw new Error('The original arrangement canvas is unavailable');
      this.arrangementCanvas = { connected: () => original.evaluate(node => node.isConnected), dispose: () => original.dispose() };
    }
    const baseline = saved.arrangement;
    if (!baseline || !native || !this.arrangementCanvas) throw new Error('The original arrangement and native attempts are required');
    if (phase === 'arranged' && !baseline.positions) baseline.positions = snapshot.graph.layout.nodePositions;
    const positions = phase === 'before' ? baseline.snapshot.graph.layout.nodePositions : baseline.positions;
    if (!positions) throw new Error('The original arrangement Call has no persisted positions');
    const expected = structuredClone(baseline.snapshot), expectedNative = structuredClone(baseline.nativeSnapshot.graph) as TeamCanvasSnapshot['graph'];
    expected.graph.layout.nodePositions = positions; expectedNative.layout.nodePositions = positions;
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    const { run } = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as {
      run: { graphCanvas: { verticalLayout: string; autoLayout: string } };
    };
    const view = await this.electron.page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => {
      const section = canvas.closest('section')!;
      return { dialogs: document.querySelectorAll('[role="dialog"]').length, alerts: Array.from(section.querySelectorAll('[role="alert"]')).map(alert => alert.textContent),
        ports: Array.from(canvas.querySelectorAll<HTMLElement>('[data-node-id]')).map(node => ({ nodeId: node.dataset.nodeId,
          ports: Array.from(node.querySelectorAll('button')).map(port => { const rect = port.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; }) })),
        edges: Array.from(canvas.querySelectorAll<SVGPathElement>('svg path[role="button"]')).map(path => {
          const length = path.getTotalLength(), start = path.getPointAtLength(0), end = path.getPointAtLength(length), matrix = path.getScreenCTM();
          if (!matrix) throw new Error('The visible edge screen transform is unavailable');
          const from = new DOMPoint(start.x, start.y).matrixTransform(matrix), to = new DOMPoint(end.x, end.y).matrixTransform(matrix);
          return { label: path.getAttribute('aria-label'), path: path.getAttribute('d'), length, from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y } };
        }) };
    });
    const originalConnected = await this.arrangementCanvas.connected(), count = phase === 'before' ? 2 : 3;
    const auditRecords = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? auditRecords.length : auditRecords.findIndex(call => call.callId === before.anchor);
    const callsSinceAnchor = auditRecords.slice(0, index), mutations = callsSinceAnchor.filter(call => isTeamMutation(call, before.teamId));
    const activeRunId = phase === 'away' ? other.runId : before.runId;
    let context: { at: number; identity: { provider: string; agentHash: string; sessionHash: string } | null; endpointSessionId: { hash: string }; conversationKind: string } | undefined;
    if (phase === 'away' || phase === 'reopened') {
      const binding = saved.runs.find(run => run.runId === activeRunId)!.sessions[0];
      const hash = (text: string) => { let value = 2166136261; for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619); return (value >>> 0).toString(16).padStart(8, '0'); };
      const deadline = Date.now() + 12_000;
      for (;;) {
        const log = await readFile(join(this.electron.outputDirectory, 'electron.log'), 'utf8');
        const contexts = log.split('\n').filter(line => line.includes('"stage":"session.composer.context"')).map(line => JSON.parse(line.slice(line.indexOf('{'))) as NonNullable<typeof context>);
        context = contexts.find(row => row.at >= baseline.observedAt! && row.identity?.provider === 'matcha-agent' && row.identity.agentHash === hash(binding.agentId)
          && row.identity.sessionHash === hash(binding.sessionIdentity.sessionKey) && row.endpointSessionId.hash === hash(binding.endpointSessionId) && row.conversationKind === 'session');
        if (context || Date.now() >= deadline) break;
        await delay(100);
      }
    }
    const comparableTeams = teams.map(team => {
      const original = before.teams.find(row => row.id === team.id);
      return team.id === before.teamId && original ? { ...team, activeRunId: original.activeRunId, updatedAt: original.updatedAt } : team;
    });
    const start = canvas.screenNodes.find(node => node.id === 'start'), target = canvas.screenNodes.find(node => node.id === end.nodeId), route = view.edges[0];
    const arrangedGeometry = phase === 'before' || phase === 'away' || Object.keys(positions).length === 2 && ['start', end.nodeId].every(id => {
      const point = positions[id], node = canvas.nodes.find(node => node.id === id);
      return point && Number.isSafeInteger(point.x) && Number.isSafeInteger(point.y) && node?.left === `${point.y}px` && node.top === `${point.x}px`;
    }) && Boolean(start && target && route && route.label === edge.name && route.length > 0 && view.edges.length === 1
      && target.y > start.y + start.height && Math.abs(start.x + start.width / 2 - target.x - target.width / 2) < 1.5
      && Math.abs(route.from.x - start.x - start.width / 2) < 1.5 && Math.abs(route.from.y - start.y - start.height) < 1.5
      && Math.abs(route.to.x - target.x - target.width / 2) < 1.5 && Math.abs(route.to.y - target.y) < 1.5);
    const taskLabel = (runId: string) => saved.labels.task.replace('{{number}}', String(saved.runs.find(row => row.runId === runId)!.taskNumber).padStart(2, '0'));
    const heading = `${saved.name} / ${taskLabel(activeRunId)}`, expectedChat = structuredClone(before.chat);
    if (phase === 'away' || phase === 'reopened') expectedChat.selection.selected = [`${taskLabel(activeRunId)}\n${activeRunId}`];
    const agrees = reply.ok && reply.data.ok && reply.data.status === 200 && native.run.teamId === before.teamId && native.run.runId === before.runId
      && native.run.status === 'created' && native.startGate.status === 'intake' && isDeepStrictEqual(snapshot, expected) && isDeepStrictEqual(native.graph, expectedNative)
      && isDeepStrictEqual(native.nodeExecutions, baseline.nativeSnapshot.nodeExecutions)
      && ['nodeDeliveries', 'approvals', 'artifacts', 'messages', 'nodeContinuations', 'dispatchTasks', 'dispatches', 'dispatchExecutions']
        .every(key => isDeepStrictEqual(native[key as keyof TeamNodeDetailSnapshot], baseline.nativeSnapshot[key as keyof TeamNodeDetailSnapshot]))
      && (phase === 'before' || !isDeepStrictEqual(positions, baseline.snapshot.graph.layout.nodePositions)) && isDeepStrictEqual(otherSnapshot, baseline.otherSnapshot)
      && canvas.ready && canvas.heading === heading && canvas.pressed.includes(run.graphCanvas.verticalLayout) && canvas.pressed.includes(before.labels.selectTool)
      && arrangedGeometry && view.dialogs === 0 && view.alerts.length === 0 && (phase === 'away' ? canvas.nodes.length === 1 && canvas.nodes[0].id === 'start' && !view.edges.length : canvas.nodes.length === 2)
      && originalConnected === (phase === 'before' || phase === 'arranged') && teams.find(team => team.id === before.teamId)?.activeRunId === activeRunId
      && (phase !== 'away' && phase !== 'reopened' || Boolean(context))
      && isDeepStrictEqual(comparableTeams, before.teams) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, expectedChat)
      && index >= 0 && mutations.length === count && end.callIds.length === count && isDeepStrictEqual(mutations.map(call => call.callId).sort(), [...end.callIds].sort());
    const at = Date.now();
    saved.observations.push({ phase: `canvas-arrange-${phase}`, at, snapshot, nativeSnapshot: native, otherSnapshot, canvas, view, labels: run.graphCanvas,
      originalConnected, activeRunId, context, teams, nativeRuns: runs, nativeFacts: facts, chat, auditRecords, callsSinceAnchor, mutations, agrees });
    baseline.observedAt = at;
    await this.saveRunSearch();
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-canvas-arrange-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Arrangement persistence, connected-node order, rendered edge endpoints, same Call, remounted canvas or unrelated native facts disagree');
    return { older: `button[title$=${JSON.stringify(other.runId)}]`, current: `button[title$=${JSON.stringify(before.runId)}]`,
      olderHeading: `${saved.name} / ${taskLabel(other.runId)}`, currentHeading: `${saved.name} / ${taskLabel(before.runId)}` };
  }

  async releaseTeamArrangement() {
    if (!this.arrangementCanvas) return;
    await this.arrangementCanvas.dispose();
    this.arrangementCanvas = undefined;
  }

  async dragTeamCanvas(direction: 'forward' | 'back') {
    const saved = this.requireRunSearch(), baseline = this.canvasControls;
    if (!baseline || saved.evidence !== 'team-canvas-pan') throw new Error('Pointer panning requires the prepared owned Run canvas');
    const before = await this.teamCanvasView(), node = before.screenNodes[0];
    if (!node || !before.pressed.includes(baseline.labels.panTool)) throw new Error('Select the real pan tool before dragging an owned graph node');
    const from = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
    const delta = direction === 'forward' ? { x: 80, y: 48 } : { x: -80, y: -48 };
    const to = { x: from.x + delta.x, y: from.y + delta.y }, box = before.viewport;
    if (![from, to].every(point => point.x > box.x + 16 && point.x < box.x + box.width - 16 && point.y > box.y + 64 && point.y < box.y + box.height - 80)) {
      throw new Error('The real pointer gesture must remain inside the owned canvas and outside its toolbar');
    }
    const page = this.electron.page, failures: unknown[] = [];
    let heldCursor: string | undefined;
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    try {
      heldCursor = await page.locator('[data-team-graph-canvas="true"]').evaluate(canvas => (canvas as HTMLElement).style.cursor);
      await page.mouse.move(to.x, to.y, { steps: 8 });
    } catch (error) { failures.push(error); }
    finally {
      try { await page.mouse.up(); } catch (error) { failures.push(error); }
    }
    const after = await this.teamCanvasView();
    const agrees = heldCursor === 'grabbing' && after.cursor === '' && after.scale === before.scale
      && isDeepStrictEqual(after.nodes, before.nodes) && after.screenNodes.length === before.screenNodes.length
      && after.screenNodes.every((node, index) => node.id === before.screenNodes[index].id
        && Math.abs(node.x - before.screenNodes[index].x - delta.x) < 1.5 && Math.abs(node.y - before.screenNodes[index].y - delta.y) < 1.5
        && node.width === before.screenNodes[index].width && node.height === before.screenNodes[index].height);
    saved.observations.push({ phase: `pan-pointer-${direction}`, before, after, from, to, heldCursor, agrees, errors: failures.map(String) });
    await this.saveRunSearch();
    if (direction === 'forward' || !agrees) await page.screenshot({ path: join(this.electron.outputDirectory, `team-canvas-pan-${direction}.png`), timeout: 5_000 });
    if (!agrees) failures.push(new Error('Pointer panning did not move every visible node by the real screen gesture without editing its graph coordinates'));
    if (failures.length) throw new AggregateError(failures, 'Owned canvas pointer pan failed; mouse release failures are retained');
  }

  async observeTeamCanvas(phase: 'zoom-in' | 'zoom-back' | 'zoom-out' | 'fit' | 'pan-tool' | 'select-tool' | 'pan-forward' | 'pan-back' | 'pan-fit', calls: CallLog, facts: TeamDraftFacts, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const before = this.canvasControls, saved = this.requireRunSearch();
    if (!before) throw new Error('The native graph and fitted canvas baseline are unavailable');
    const view = await this.teamCanvasView(), snapshot = await this.readCanvasSnapshot(before.runId), teams = await this.searchTeams(), runs = await this.readSearchRuns();
    const all = (await calls.auditSince('organization', before.anchor)).flatMap(page => page.items);
    const index = before.anchor === null ? all.length : all.findIndex(call => call.callId === before.anchor);
    const mutations = all.slice(0, index).filter(call => isTeamMutation(call, before.teamId));
    const factor = phase === 'zoom-in' ? 1.2 : phase === 'zoom-out' ? 1 / 1.2 : 1;
    const expectedScale = before.initial.scale * factor;
    const panSelected = phase === 'pan-tool' || phase.startsWith('pan-');
    const restoredPanView = saved.evidence !== 'team-canvas-pan' || !['pan-back', 'pan-fit', 'select-tool'].includes(phase)
      || view.screenNodes.length === before.initial.screenNodes.length && view.screenNodes.every((node, index) => node.id === before.initial.screenNodes[index].id
        && Math.abs(node.x - before.initial.screenNodes[index].x) < 1.5 && Math.abs(node.y - before.initial.screenNodes[index].y) < 1.5);
    const agrees = index >= 0 && !mutations.length && restoredPanView && view.ready && view.heading === before.initial.heading && Math.abs(view.scale - expectedScale) < 0.00001 && Math.abs(view.scaleY - expectedScale) < 0.00001
      && isDeepStrictEqual(view.percentage, [`${Math.round(expectedScale * 100)}%`]) && isDeepStrictEqual(view.nodes, before.initial.nodes)
      && view.pressed.includes(panSelected ? before.labels.panTool : before.labels.selectTool)
      && !view.pressed.includes(panSelected ? before.labels.selectTool : before.labels.panTool)
      && isDeepStrictEqual(snapshot, before.snapshot) && isDeepStrictEqual(runs, saved.runs) && isDeepStrictEqual(teams, before.teams)
      && isDeepStrictEqual(facts, before.facts) && isDeepStrictEqual(chat, before.chat);
    saved.observations.push({ phase: `canvas-${phase}`, view, expectedScale, snapshot, nativeRuns: runs, teams, nativeFacts: facts, chat, mutations, auditRecords: all, callsSinceAnchor: all.slice(0, index), agrees });
    await this.saveRunSearch();
    if (!agrees || phase === 'zoom-in') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-canvas-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Canvas scale, percentage, tool, node geometry or unchanged native Team facts disagree');
  }

  runSearchCases() {
    const saved = this.requireRunSearch();
    if (saved.runs.length !== 2 || new Set(saved.runs.map(run => run.taskNumber)).size !== 2) throw new Error('Two real distinct task numbers are required');
    const runs = [...saved.runs].sort((left, right) => right.taskNumber - left.taskNumber);
    const label = (run: TeamSearchRun) => saved.labels.task.replace('{{number}}', String(run.taskNumber).padStart(2, '0'));
    return { name: saved.name, broad: `  ${saved.labels.task.split('{{number}}')[0].trim().toLocaleUpperCase()}  `, exact: `  ${label(runs[1]).toLocaleUpperCase()}  `,
      runId: runs[1].runId, selector: `button[title$=${JSON.stringify(runs[1].runId)}]` };
  }

  async observeRunSearch(phase: string, query: string, expanded: boolean, chat: Awaited<ReturnType<UseChat['applicationDraftView']>>) {
    const saved = this.requireRunSearch(), view = await this.teamSearchView(), runs = await this.readSearchRuns();
    const normalized = query.trim().toLocaleLowerCase();
    const expected = [...saved.runs].sort((left, right) => right.taskNumber - left.taskNumber)
      .map(run => ({ title: `${saved.labels.task.replace('{{number}}', String(run.taskNumber).padStart(2, '0'))}\n${run.runId}`, current: null as string | null }))
      .filter(row => expanded && (!normalized || row.title.split('\n')[0].toLocaleLowerCase().includes(normalized)));
    const active = (await this.searchTeams()).find(team => team.id === saved.team!.id)?.activeRunId;
    for (const row of expected) row.current = row.title.endsWith(`\n${active}`) ? 'true' : null;
    const own = view.groups.find(group => group.name === saved.name);
    const empty = await this.electron.page.getByTestId('team-list-scroll-area').locator(':scope > p').isVisible();
    const agrees = isDeepStrictEqual(runs, saved.runs) && view.search === query
      && (expected.length === 0 && normalized ? own === undefined : own?.expanded === String(expanded) && isDeepStrictEqual(own.runs, expected))
      && (normalized ? empty === (view.groups.length === 0) : true) && chat.composer === '' && chat.messages === 0;
    saved.observations.push({ phase, query, expanded, view, nativeRuns: runs, expected, empty, chat, agrees });
    await this.saveRunSearch();
    if (!agrees || phase === 'sorted') await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-run-search-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error('Visible Team search results, native task order, disclosure restoration or empty-state visibility disagree');
  }

  async markRunSearchOpen() {
    const saved = this.requireRunSearch();
    saved.observations.push({ phase: 'before-open', at: Date.now() });
    await this.saveRunSearch();
  }

  async confirmRunSearchOpen() {
    const saved = this.requireRunSearch(), target = saved.runs.find(run => run.runId === this.runSearchCases().runId)!, binding = target.sessions[0];
    const started = (saved.observations.find(row => (row as { phase: string }).phase === 'before-open') as { at: number }).at;
    const hash = (text: string) => { let value = 2166136261; for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619); return (value >>> 0).toString(16).padStart(8, '0'); };
    const deadline = Date.now() + 12_000;
    for (;;) {
      const log = await readFile(join(this.electron.outputDirectory, 'electron.log'), 'utf8');
      const contexts = log.split('\n').filter(line => line.includes('"stage":"session.composer.context"')).map(line => JSON.parse(line.slice(line.indexOf('{'))) as {
        at: number; identity: { provider: string; agentHash: string; sessionHash: string } | null; endpointSessionId: { hash: string }; conversationKind: string;
      }).filter(row => row.at >= started);
      const context = contexts.find(row => row.identity?.provider === 'matcha-agent' && row.identity.agentHash === hash(binding.agentId)
        && row.identity.sessionHash === hash(binding.sessionIdentity.sessionKey) && row.endpointSessionId.hash === hash(binding.endpointSessionId) && row.conversationKind === 'session');
      const team = (await this.searchTeams()).find(team => team.id === saved.team!.id);
      if (context && team?.activeRunId === target.runId && await this.electron.page.getByTestId('team-session-header').isVisible()) {
        saved.observations.push({ phase: 'opened-exact-run', target, context, team });
        await this.saveRunSearch();
        return;
      }
      if (Date.now() >= deadline) throw new Error('Opening the matched Run did not present its exact native session identity and endpointSessionId');
      await delay(100);
    }
  }

  async confirmRunSearchDeleted(after: TeamDraftFacts) {
    const saved = this.requireRunSearch();
    if (!saved.deleted || saved.pending) throw new Error('The exact owned Team delete has no confirmed same-call outcome');
    const runs = await this.readSearchRuns(), teams = await this.searchTeams();
    const catalog = after.catalogs[1] as { sessions: { endpointSessionId: string; sessionIdentity: unknown }[] };
    const ownedSessions = [...saved.runs.flatMap(run => run.sessions), ...(saved.roleSession?.binding ? [saved.roleSession.binding] : [])];
    const absent = catalog.sessions.length < 100 && ownedSessions.every(binding => !catalog.sessions.some(session =>
      session.endpointSessionId === binding.endpointSessionId || isDeepStrictEqual(session.sessionIdentity, binding.sessionIdentity)));
    let triggers: { triggers: unknown[] } | undefined;
    if (saved.evidence === 'team-start-cron-run') {
      const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'team.runtime', operationId: 'team.triggerList', scope: { kind: 'runtime-instance', endpoint: saved.team!.runtimeScope!.endpoint },
        target: { kind: 'team', teamId: saved.team!.id }, input: {},
      } });
      triggers = reply.ok && reply.data.ok && reply.data.status === 200 ? reply.data.json as { triggers: unknown[] } : undefined;
      if (!triggers || !isDeepStrictEqual(triggers, { triggers: [] })) throw new Error('Deleting the exact owned Cron Team must remove its native armed trigger');
    }
    const agrees = absent && runs.length === 0 && isDeepStrictEqual(teams, saved.teams) && isDeepStrictEqual(after, saved.before);
    saved.observations.push({ phase: 'deleted', runs, teams, after, absent, ...(triggers ? { triggers } : {}), agrees });
    await this.saveRunSearch();
    if (!agrees) throw new Error('Owned Team deletion did not restore the original Teams, native peer Agents, sessions and routing');
  }

  async restoreRunSearchChat(chat: UseChat) {
    const saved = this.runSearch;
    if (!saved) return;
    const page = this.electron.page;
    if (await page.getByTestId('chat-composer-input').inputValue() !== '' || await page.getByRole('dialog').count() !== 0) throw new Error('Do not overwrite a nonempty Team draft or dismiss an unrelated dialog');
    const title = saved.chat.ui.selection.headers.find(header => header.active)!.title;
    const header = page.getByTestId('agent-sessions-pane').locator(`button[aria-controls][title=${JSON.stringify(title)}]`);
    await header.hover();
    await header.locator('xpath=ancestor::section[1]').getByRole('button', { name: /^(与 .+ 新建会话|New session with .+)$/ }).click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="agent-sessions-pane"] button[aria-current="true"]')
      && !document.querySelector('[data-testid="team-session-header"]'), undefined, { timeout: 10_000 });
    await chat.restoreApplicationEmptyDraft(saved.chat.ui.selection);
    if (!saved.originalPanelOpen && await page.locator('[data-workspace-pane="side"]').isVisible()) {
      await page.locator('[data-workspace-pane="side"]').getByRole('button', { name: /^(收起工作区|Collapse workspace|ワークスペースを折りたたむ|Свернуть рабочую область)$/ }).click();
    }
    const after = await chat.applicationDraftFacts();
    const restored = isDeepStrictEqual(after, saved.chat) && await page.locator('[role="tab"][data-page-id]').count() === 0;
    await this.saveRunSearch({ originalChatAfter: after, originalChatRestored: restored });
    if (!restored) throw new Error('The original Agent Chat, workspace and native catalogs were not restored after Team search');
  }

  private async teamSearchFacts() {
    const teams = await this.electron.page.evaluate(() => {
      const stored = JSON.parse(localStorage.getItem('teams-runtime-store') ?? 'null');
      return (stored?.state?.teams ?? []).map((team: { id: string; name: string; activeRunId?: string; runtimeScope?: { endpoint: unknown } }) => ({
        id: team.id, name: team.name, activeRunId: team.activeRunId ?? null, endpoint: team.runtimeScope?.endpoint ?? null,
      })) as { id: string; name: string; activeRunId: string | null; endpoint: unknown }[];
    });
    const runs = [];
    for (const team of teams) {
      if (!team.endpoint) throw new Error('Existing Team has no explicit runtime endpoint; do not guess its native owner');
      const reply = await this.electron.fetchHostApi({ path: '/api/capabilities/execute', method: 'POST', body: {
        id: 'team.runtime', operationId: 'team.runList', scope: { kind: 'runtime-instance', endpoint: team.endpoint },
        target: { kind: 'team', teamId: team.id }, input: { teamId: team.id },
      } });
      const value = reply.ok ? reply.data.json as { teamId: string; runs: unknown[] } : null;
      if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || value?.teamId !== team.id || !Array.isArray(value.runs)) {
        throw new Error('The existing Team public Run list is unavailable');
      }
      runs.push(value);
    }
    return { teams, runs };
  }

  private async teamSearchView() {
    return this.electron.page.evaluate(() => {
      const pane = document.querySelector('[data-testid="agent-sessions-pane"]');
      const list = pane?.querySelector('[data-testid="team-list-scroll-area"]');
      if (!pane || !list) throw new Error('The real Teams sidebar is required');
      return {
        groups: Array.from(list.querySelectorAll('section')).map(section => ({
          name: section.querySelector('button[aria-expanded] > span.truncate')?.textContent ?? '',
          expanded: section.querySelector('button[aria-expanded]')?.getAttribute('aria-expanded') ?? null,
          runs: Array.from(section.querySelectorAll<HTMLButtonElement>('button[title]')).filter(row => row.title.includes('\n'))
            .map(row => ({ title: row.title, current: row.getAttribute('aria-current') })),
        })),
        search: pane.querySelector<HTMLInputElement>('input[type="search"]')?.value ?? null,
        selectedTab: pane.querySelector('[role="tab"][data-state="active"]')?.textContent ?? '',
      };
    });
  }

  async prepareTeamSearchControls(chat: Awaited<ReturnType<UseChat['applicationDraftFacts']>>) {
    if (this.searchControls) throw new Error('Capture the Team search controls baseline once');
    const before = await this.teamSearchFacts();
    const view = await this.teamSearchView();
    if (view.search !== null || !isDeepStrictEqual(view.groups.map(group => group.name), before.teams.map(team => team.name))) {
      throw new Error('The settled unfiltered Teams sidebar must match its existing collection');
    }
    const noMatch = `e2e-team-search-${randomUUID()}`;
    this.searchControls = { before, originalView: view, originalChat: chat, noMatch, observations: [] };
    await writeFile(join(this.electron.outputDirectory, 'team-search-controls.json'), JSON.stringify(this.searchControls, null, 2));
    return { noMatch };
  }

  async observeTeamSearchControls(phase: string, query: string | null, chat: Awaited<ReturnType<UseChat['applicationDraftFacts']>>) {
    const saved = this.searchControls;
    if (!saved) throw new Error('The Team search controls baseline is unavailable');
    const facts = await this.teamSearchFacts(), view = await this.teamSearchView();
    const chatContent = ({ ui, native }: typeof chat) => ({ native, ui: { ...ui, selection: { ...ui.selection, searchOpen: false } } });
    const agrees = isDeepStrictEqual(facts, saved.before) && isDeepStrictEqual(chatContent(chat), chatContent(saved.originalChat))
      && view.search === query && isDeepStrictEqual({ ...view, search: null }, saved.originalView);
    saved.observations.push({ phase, query, facts, view, chat, agrees });
    await writeFile(join(this.electron.outputDirectory, 'team-search-controls.json'), JSON.stringify(saved, null, 2));
    if (phase === 'whitespace' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-search-controls-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error(`Team search controls ${phase} changed the original collection, Run facts, Chat or disclosures`);
  }

  async prepareTeamDraft(facts: TeamDraftFacts, teams: string[]) {
    if (this.teamDraft) throw new Error('Capture the Team member draft baseline only once');
    const language = await this.electron.page.evaluate(() => JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.language);
    if (language !== 'en' && language !== 'zh' && language !== 'ja' && language !== 'ru') throw new Error('The active Team locale is unavailable');
    const { create } = JSON.parse(await readFile(join(repositoryRoot, 'src/plugins/teams/locales', language, 'teams.json'), 'utf8')) as { create: TeamDraftLabels };
    const members = (index: number, runtimeName: TeamDraftRuntime) => facts.rosters[index].agents.filter(agent => agent.kind === 'agent').map(agent => {
      const name = agent.name?.trim() || agent.id;
      const label = (pattern: string) => pattern.replace('{{runtimeName}}', () => runtimeName).replace('{{agentName}}', () => name);
      return { id: agent.id, name, choice: label(create.manualSelectAgentAriaLabel), leader: label(create.manualLeaderAriaLabel), remove: label(create.manualRemoveAgentAriaLabel) };
    });
    const choices = { OpenClaw: members(0, 'OpenClaw'), 'Matcha Agent': members(1, 'Matcha Agent') };
    const openclaw = choices.OpenClaw.find(member => /[a-z]/i.test(member.name) && choices.OpenClaw.filter(candidate =>
      [candidate.id, candidate.name].some(value => value.toLocaleLowerCase().includes(member.name.toLocaleLowerCase()))).length === 1);
    const matcha = choices['Matcha Agent'].find(member => member.id === facts.rosters[1].defaultId);
    if (!openclaw || !matcha || Object.values(choices).some(list => new Set(list.map(row => row.choice)).size !== list.length)) {
      throw new Error('Both peer rosters need an unambiguous eligible Agent; no fixture Agent was created');
    }
    const draftName = `e2e-team-members-${randomUUID()}`;
    const noMatch = `absent-${draftName}`;
    const exactSearch = `  ${openclaw.name.toLocaleUpperCase()}  `;
    const started = Date.now();
    const calls = await this.teamCreateCalls(started);
    this.teamDraft = { facts, teams, started, calls, choices, openclaw, matcha, draftName, noMatch, exactSearch, noMatchText: create.manualNoMatchingAgents, observations: [] };
    await this.recordTeamDraft();
    return { openclaw, matcha, draftName, noMatch, exactSearch, openClawChoices: choices.OpenClaw.map(member => member.choice), matchaChoices: choices['Matcha Agent'].map(member => member.choice) };
  }

  async observeTeamDraft(phase: string, view: TeamDraftView, expected: { runtime: TeamDraftRuntime; members: ('openclaw' | 'matcha')[]; leader: 'openclaw' | 'matcha' | null; search?: 'match' | 'absent'; named?: boolean }): Promise<void> {
    const saved = this.teamDraft;
    if (!saved) throw new Error('The original Team draft observation is unavailable');
    const members = expected.members.map(key => saved[key]);
    const order = saved.choices[expected.runtime];
    const search = expected.search === 'match' ? saved.exactSearch : expected.search === 'absent' ? saved.noMatch : '';
    const choices = expected.search === 'absent' ? [] : expected.search === 'match' ? [saved.openclaw] : order;
    const target: TeamDraftView = {
      runtime: expected.runtime, search, name: expected.named ? saved.draftName : '', choices: choices.map(row => row.choice),
      selected: choices.filter(row => members.includes(row)).map(row => row.choice), leaders: members.map(row => row.leader),
      chosenLeader: expected.leader ? saved[expected.leader].leader : null, createEnabled: members.length > 0,
      alerts: 0, status: expected.search === 'absent' ? [saved.noMatchText] : [],
    };
    const agrees = isDeepStrictEqual(view, target);
    saved.observations.push({ phase, view, target, agrees });
    await this.recordTeamDraft();
    if (phase === 'mixed-leader' || !agrees) await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `team-member-draft-${phase}.png`), timeout: 5_000 });
    if (!agrees) throw new Error(`Team member draft ${phase} differs from the native choices, selected members or single-leader state`);
  }

  async confirmTeamDraftUnchanged(facts: TeamDraftFacts, teams: string[]): Promise<void> {
    const saved = this.teamDraft;
    if (!saved) return;
    const calls = await this.teamCreateCalls(saved.started);
    const newCalls = calls.filter(call => !saved.calls.some(original => original.callId === call.callId));
    const unchanged = isDeepStrictEqual(facts, saved.facts) && isDeepStrictEqual(teams, saved.teams) && newCalls.length === 0;
    await this.recordTeamDraft({ final: { facts, teams, newCalls, unchanged } });
    if (!unchanged) throw new Error('Draft selection altered the Team list, native peer catalogs or routing, or admitted a Team creation operation');
  }

  private async teamCreateCalls(since: number): Promise<TeamCreateCall[]> {
    const matches = [];
    let before: string | null = null;
    for (let index = 0; index < 10; index++) {
      const reply = await this.electron.fetchHostApi({ path: '/api/calls/list', method: 'POST', timeoutMs: 5_000, body: { module: 'organization', before, limit: 50 } });
      const page = reply.ok ? reply.data.json as { items: TeamCreateCall[]; next: string | null } : null;
      if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !Array.isArray(page?.items)) throw new Error('The native Team creation audit is unavailable');
      matches.push(...page.items.filter(call => call.start >= since && teamCreateCommands.has(call.command)));
      if (page.next === null || page.items.some(call => call.start < since)) return matches;
      if (page.next === before) break;
      before = page.next;
    }
    throw new Error('Native Team creation audit did not reach the scenario start');
  }

  private async recordTeamDraft(extra = {}): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, 'team-member-draft.json'), JSON.stringify({ ...this.teamDraft, ...extra }, null, 2));
  }

  async prepareInvalidPackage(): Promise<void> {
    this.packageRoot = await mkdtemp(join(tmpdir(), `${pathCanary}-`));
    await writeFile(join(this.packageRoot, 'SKILL.md'), `Deliberately missing YAML frontmatter.\n${contentCanary}\n`);
    await writeFile(join(this.packageRoot, 'workflow.md'), 'Invalid package validation only; never execute.\n');
    await writeFile(join(this.packageRoot, 'dependencies.yaml'), 'skills: []\ntools: []\n');
  }

  private requirePackageRoot(): string {
    if (!this.packageRoot) throw new Error('Invalid TeamSkill temporary package has not been prepared');
    return this.packageRoot;
  }

  async validateInvalidPackage() {
    const root = this.requirePackageRoot();
    const reply = await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST',
      body: {
        id: 'team.runtime', operationId: 'team.packageValidate', scope,
        target: { kind: 'team', packagePath: root }, input: { packagePath: root },
      },
    });
    return boundaryReceipt(reply, { status: 'invalid' }, root);
  }

  async completeInvalidPackagePicker(): Promise<void> {
    await this.electron.completeNativeDirectoryPicker(this.requirePackageRoot());
  }

  rememberTeamList(names: string[]): void {
    this.teamNamesBefore = [...names].sort();
  }

  isTeamListUnchanged(names: string[]): boolean {
    const before = this.teamNamesBefore;
    if (!before) throw new Error('The original Team collection has not been observed');
    const current = [...names].sort();
    return current.length === before.length && current.every((name, index) => name === before[index]);
  }

  async removeInvalidPackage(): Promise<void> {
    if (!this.packageRoot) return;
    await rm(this.packageRoot, { recursive: true, force: true });
    this.packageRoot = undefined;
  }

  async rejectMismatchedPackageTarget() {
    const reply = await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST',
      body: {
        id: 'team.runtime', operationId: 'team.packageValidate', scope,
        target: { kind: 'team', packagePath: `${pathCanary}-target` },
        input: { packagePath: `${pathCanary}-input`, privateCanary: contentCanary },
      },
    });
    return boundaryReceipt(reply, invalidRequest);
  }

  async rejectAdditionalPackageInput() {
    const reply = await this.electron.fetchHostApi({
      path: '/api/capabilities/execute', method: 'POST',
      body: {
        id: 'team.runtime', operationId: 'team.packageValidate', scope,
        target: { kind: 'team', packagePath: pathCanary },
        input: { packagePath: pathCanary, privateCanary: contentCanary },
      },
    });
    return boundaryReceipt(reply, invalidRequest);
  }
}
