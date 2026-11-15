import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, MessageSquare } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/button';
import { MarkdownPreview } from '@/plugins/files/MarkdownPreview';
import { useContributions } from '@/plugin-host/react';
import { messageTagRenderers } from '@/plugins/message-rendering/extensions';
import { presentMessageTags } from '@/plugins/message-rendering/message-tags';
import { MessageTagView } from '@/plugins/message-rendering/message-tag-view';
import type { AttachedFileMeta } from '@/plugins/message-rendering/attachments';
import { selectTeamRuntimeScope, useTeamsStore } from '../store';
import { useChatStore } from '@/plugins/chat/store';
import { useWorkspace } from '@/plugins/workspace/context';
import type { TeamGraphEdgeRecord, TeamGraphNodeRecord, TeamRoleBindingRecord } from '@/types/team-design';
import type { RunWorkspaceProjection, TeamArtifactRecord, TeamNodeOutput, TeamRunMessagePage } from '@/types/team-workspace';
import { buildRuntimeEndpointKey, runtimeInstanceScope, type RuntimeEndpointRef, type TeamRunScope } from '@/types/desktop/runtime-address';
import { readTeamNodeOutput, type TeamMessageRecord, type TeamNodeExecutionRecord } from '../services/team-runtime-client';
import { mergeTeamMessagePage } from '../services/team-message-pages';
import { TeamNodeDeliveries } from './TeamNodeDeliveries';
import { TeamFilePreview } from './TeamFilePreview';
import { useTeamFilePreview } from './team-file-preview-context';
import type { TeamGraphNodeDetailTab, TeamNodeDeliverySelection } from './team-node-editor-types';

function FullResponse({ message, teamId, runId, files, disabled }: {
  message: TeamMessageRecord;
  teamId: string;
  runId: string;
  files: ReadonlyMap<string, TeamNodeDeliverySelection>;
  disabled: boolean;
}) {
  const { t, i18n } = useTranslation('teams');
  const [open, setOpen] = useState(false);
  const renderers = useContributions(messageTagRenderers);
  const { ready, selectFile } = useTeamFilePreview();
  const canOpenFilePath = useCallback((path: string) => !disabled && ready && files.has(path.replace(/\\/g, '/')), [disabled, files, ready]);
  const openFile = useCallback((file: AttachedFileMeta) => {
    const selection = file.filePath && files.get(file.filePath.replace(/\\/g, '/'));
    if (disabled || !ready || !selection) return false;
    selectFile(selection);
    return true;
  }, [disabled, files, ready, selectFile]);
  const complete = message.bodyComplete && message.bodyOffset === 0;
  const view = useMemo(() => open && complete ? presentMessageTags(message.body, renderers, {
    role: 'assistant', source: { kind: 'team-run', teamId, runId },
  }, complete) : null, [complete, message.body, open, renderers, runId, teamId]);

  return <section className="min-w-0 space-y-2 border-t border-[hsl(var(--shell-border))] pt-5 first:border-0 first:pt-0">
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer break-words rounded-sm text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]">
        {t('workspace.fullResponse')}
        {message.createdAt > 0 ? <time className="ml-3 text-xs font-normal text-muted-foreground" dateTime={new Date(message.createdAt).toISOString()}>{new Date(message.createdAt).toLocaleString(i18n.language)}</time> : null}
      </summary>
      {view ? <div className="mt-3 min-h-16"><Suspense fallback={<p role="status" className="py-4 text-sm text-muted-foreground">{t('workspace.loading')}</p>}><MessageTagView view={view} onOpenFile={openFile} canOpenFilePath={canOpenFilePath} renderText={(text, key) => <MarkdownPreview filePath={`team-result:${message.messageId}:${key}`} markdown={text} />} /></Suspense></div> : null}
    </details>
    {!complete ? <p role="status" className="text-sm text-muted-foreground">{t('workspace.partialOutput')}</p> : null}
  </section>;
}

export function TeamNodeSessionActions({ teamId, runId, nodeId, disabled, onReveal }: {
  teamId: string;
  runId: string;
  nodeId: string;
  disabled: boolean;
  onReveal: () => void;
}) {
  const { t } = useTranslation('teams');
  const workspace = useWorkspace();
  const current = useTeamsStore(useShallow((state) => {
    const record = state.runSnapshotsByRunId[runId];
    const snapshot = record?.teamId === teamId && record.snapshot?.run?.runId === runId ? record.snapshot : null;
    const continuation = snapshot?.nodeContinuations.find((entry) => entry.nodeId === nodeId);
    if (!snapshot || !continuation) return null;
    const bindings = snapshot.roles.filter((role) => role.runId === runId
      && role.roleId === continuation.roleId && role.sessionRef === continuation.sessionRef);
    return bindings.length === 1 ? { continuation, binding: bindings[0] } : null;
  }));
  if (!current) return null;
  return <section className="space-y-2">
    {current.continuation.reason ? <p className="whitespace-pre-wrap break-words text-sm">{current.continuation.reason}</p> : null}
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="ghost" className="gap-1.5" disabled={disabled} onClick={() => {
        onReveal();
        workspace.showChat();
        useChatStore.getState().openSessionIdentity({ sessionIdentity: current.binding.sessionIdentity, endpointSessionId: current.binding.endpointSessionId });
      }}><MessageSquare aria-hidden="true" className="h-3.5 w-3.5" />{t('continuation.openSession')}</Button>
      {current.continuation.status === 'running' ? <span role="status" className="text-xs text-muted-foreground">{t('continuation.running')}</span> : null}
    </div>
  </section>;
}

function OutputPorts({ executions }: { executions: TeamNodeExecutionRecord[] }) {
  const { t } = useTranslation('teams');
  return executions.map((execution) => {
    const port = execution.outputSummary?.outputPort;
    return typeof port === 'string' ? <p key={execution.nodeExecutionId ?? execution.attemptId} className="text-sm"><span className="text-muted-foreground">{t('workspace.outputPort')}: </span>{t(`run.graphCanvas.portLabels.${port}`, { defaultValue: port })}</p> : null;
  });
}

function NodeOutputResponses({ endpoint, teamId, runId, nodeId, attempt, artifacts, disabled, hasOutputPort }: {
  endpoint: RuntimeEndpointRef;
  teamId: string;
  runId: string;
  nodeId: string;
  attempt: TeamNodeExecutionRecord | undefined;
  artifacts: TeamArtifactRecord[];
  disabled: boolean;
  hasOutputPort: boolean;
}) {
  const { t } = useTranslation('teams');
  const attemptStatus = attempt?.status;
  const attemptUpdatedAt = attempt?.updatedAt;
  const [page, setPage] = useState<TeamNodeOutput | null>(null);
  const lastPage = useRef<TeamNodeOutput | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState(0);
  const [scope] = useState(() => runtimeInstanceScope(endpoint));
  const files = useMemo(() => new Map(artifacts.flatMap((artifact) => artifact.files.map((filePath) => [
    filePath.replace(/\\/g, '/'), { artifactId: artifact.artifactId, filePath },
  ] as const))), [artifacts]);

  useEffect(() => {
    let current = true;
    void load();
    async function load() {
      setLoading(true);
      setError(null);
      try {
        let cursor: NonNullable<TeamRunMessagePage['nextCursor']> | undefined;
        let restarted = false;
        let merged: TeamNodeOutput | null = null;
        do {
          const next = await readTeamNodeOutput({ scope, teamId, runId, nodeId, cursor });
          if (!current) return;
          if (next.messagePage.status === 'stale' || cursor && next.messagePage.revision !== cursor.revision) {
            lastPage.current = null;
            setPage(null);
            if (restarted) throw new Error('Team node output changed while reading');
            restarted = true;
            cursor = undefined;
            merged = null;
            continue;
          }
          const previous = lastPage.current;
          if (!cursor && previous?.messagePage.revision === next.messagePage.revision && !previous.messagePage.nextCursor) return;
          merged = mergeTeamMessagePage(merged, next, cursor);
          lastPage.current = merged;
          setPage(merged);
          cursor = merged.messagePage.nextCursor ?? undefined;
        } while (cursor || merged === null);
      } catch (cause) {
        if (current) setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (current) setLoading(false);
      }
    }
    return () => { current = false; };
  }, [scope, teamId, runId, nodeId, attemptStatus, attemptUpdatedAt, request]);

  return <div aria-busy={loading} className="space-y-6">
    {loading ? <p role="status" className="flex items-center justify-center gap-2 py-5 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />{t('workspace.loading')}</p> : null}
    {error ? <div role="alert" className="flex flex-wrap items-center gap-3 py-4 text-sm"><span className="break-words text-destructive">{t('workspace.loadFailed')}: {error}</span><Button type="button" size="sm" variant="outline" onClick={() => setRequest((previous) => previous + 1)}>{t('workspace.retry')}</Button></div> : null}
    {page && !error && !loading && page.messagePage.status !== 'complete' ? <p role="status" className="text-sm text-muted-foreground">{t(page.messagePage.status === 'incomplete' ? 'workspace.messagePageIncomplete' : 'workspace.messageUnavailable')}</p> : null}
    {page?.messages.map((message) => <FullResponse key={message.messageId} message={message} teamId={teamId} runId={runId} files={files} disabled={disabled} />)}
    {page && !loading && !error && !hasOutputPort && artifacts.length === 0 && page.messages.length === 0 ? <p role="status" className="text-sm text-muted-foreground">{t('workspace.outputUnavailable')}</p> : null}
  </div>;
}

export function TeamGraphNodeDetails({ teamId, runId, node, nodes, edges, roles, artifacts, loading, fileScope, workspaceStatus, tab, initialSelection, disabled, onReveal }: {
  teamId: string;
  runId: string;
  node: TeamGraphNodeRecord;
  nodes: TeamGraphNodeRecord[];
  edges: TeamGraphEdgeRecord[];
  roles: TeamRoleBindingRecord[];
  artifacts: TeamArtifactRecord[];
  loading: boolean;
  fileScope?: TeamRunScope;
  workspaceStatus?: RunWorkspaceProjection['status'];
  tab: Exclude<TeamGraphNodeDetailTab, 'approval'>;
  initialSelection?: TeamNodeDeliverySelection;
  disabled: boolean;
  onReveal: () => void;
}) {
  const { t, i18n } = useTranslation('teams');
  const hasResponses = node.kind === 'work' || node.kind === 'review';
  const outputEndpoint = useTeamsStore(useShallow((state) => tab === 'output' && hasResponses
    ? selectTeamRuntimeScope(state, teamId, runId)?.endpoint : undefined));
  const record = useTeamsStore((store) => {
    if (tab === 'input') return undefined;
    const candidate = store.runSnapshotsByRunId[runId];
    return candidate?.teamId === teamId ? candidate : undefined;
  });
  const refreshSnapshot = useTeamsStore((store) => store.refreshSnapshot);
  const snapshot = record?.snapshot?.run?.runId === runId ? record.snapshot : null;
  const nodeArtifacts = useMemo(() => artifacts.filter((artifact) => artifact.runId === runId && artifact.nodeId === node.nodeId), [artifacts, runId, node.nodeId]);
  const executions = useMemo(() => snapshot?.nodeExecutions.filter((execution) => execution.runId === runId && execution.nodeId === node.nodeId) ?? [], [snapshot?.nodeExecutions, runId, node.nodeId]);

  useEffect(() => {
    if (tab === 'activity' && !record) void refreshSnapshot(teamId, { runId, errorFeedback: 'caller' }).catch(() => {});
  }, [teamId, runId, tab, record, refreshSnapshot]);

  const date = (value: number) => new Date(value).toLocaleString(i18n.language);
  const statusLabel = (status: string) => t(`run.graphCanvas.statusValues.${status === 'waiting_for_user' ? 'waitingForUser' : status}`, { defaultValue: status });
  const readStatus = record?.error ? <div role="alert" className="flex flex-wrap items-center gap-3 py-4 text-sm"><span className="break-words text-destructive">{t('workspace.loadFailed')}: {record.error}</span><Button type="button" size="sm" variant="outline" disabled={record.loading} onClick={() => {
    void refreshSnapshot(teamId, { runId, errorFeedback: 'caller' }).catch(() => {});
  }}>{t('workspace.retry')}</Button></div>
    : !record || record.loading ? <p role="status" className="flex items-center justify-center gap-2 py-5 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />{t('workspace.loading')}</p> : null;
  const deliveryProps = { roles, disabled, onReveal };

  if (tab === 'output') {
    const currentAttempt = executions.find((row) => row.currentAttempt);
    const showPorts = nodeArtifacts.length === 0;
    const hasOutputPort = showPorts && executions.some((execution) => typeof execution.outputSummary?.outputPort === 'string');
    return <TeamFilePreview key={tab} artifacts={nodeArtifacts} fileScope={fileScope} workspaceStatus={workspaceStatus} initialSelection={initialSelection} disabled={disabled}>
      <div className="space-y-6">
        {nodeArtifacts.length > 0 || loading ? <TeamNodeDeliveries artifacts={nodeArtifacts} loading={loading} contextTitle={node.title} {...deliveryProps} /> : null}
        {hasOutputPort ? <OutputPorts executions={executions} /> : null}
        {hasResponses ? outputEndpoint ? <NodeOutputResponses key={JSON.stringify([teamId, runId, node.nodeId, buildRuntimeEndpointKey(outputEndpoint), currentAttempt?.nodeExecutionId, currentAttempt?.attemptId])}
          endpoint={outputEndpoint} teamId={teamId} runId={runId} nodeId={node.nodeId} attempt={currentAttempt}
          artifacts={nodeArtifacts} hasOutputPort={hasOutputPort} disabled={disabled} />
          : <p role="status" className="text-sm text-muted-foreground">{t('run.runtimeUnavailable')}</p>
          : <>{readStatus}{snapshot && showPorts && !hasOutputPort ? <p role="status" className="py-4 text-sm text-muted-foreground">{t('workspace.noOutput')}</p> : null}</>}
      </div>
    </TeamFilePreview>;
  }

  if (tab === 'input') {
    const incoming = edges.filter((edge) => edge.targetNodeId === node.nodeId);
    const inputArtifacts = artifacts.filter((artifact) => artifact.runId === runId && incoming.some((edge) => edge.sourceNodeId === artifact.nodeId && edge.payload?.includeUpstreamResult !== false));
    return <TeamFilePreview key={tab} artifacts={inputArtifacts} fileScope={fileScope} workspaceStatus={workspaceStatus} disabled={disabled}>
      <section className="space-y-4">
        <h3 className="text-sm font-semibold">{t('workspace.configuredInputs')}</h3>
        {incoming.length === 0 ? <p className="text-sm text-muted-foreground">{t('workspace.noUpstreamNodes')}</p> : <ul className="divide-y">
          {incoming.map((edge) => {
            const source = nodes.find((candidate) => candidate.nodeId === edge.sourceNodeId);
            const sourceArtifacts = edge.payload?.includeUpstreamResult !== false ? inputArtifacts.filter((artifact) => artifact.nodeId === edge.sourceNodeId) : [];
            return <li key={edge.edgeId} className="min-w-0 space-y-3 py-4 first:pt-0 last:pb-0">
              <h4 className="min-w-0 break-words text-sm font-medium [overflow-wrap:anywhere]"><span className="mr-2 font-normal text-muted-foreground">{t('workspace.source')}</span>{source?.title || edge.sourceNodeId}</h4>
              {sourceArtifacts.length > 0 ? <TeamNodeDeliveries artifacts={sourceArtifacts} loading={false} contextTitle={source?.title} variant="input" {...deliveryProps} /> : null}
            </li>;
          })}
        </ul>}
      </section>
    </TeamFilePreview>;
  }

  return <div className="space-y-4">
    {readStatus}
    {snapshot && executions.length === 0 ? <p role="status" className="py-8 text-center text-sm text-muted-foreground">{t('workspace.emptyActivity')}</p> : null}
    <ol className="divide-y">
      {[...executions].reverse().map((execution, index) => <li key={execution.nodeExecutionId ?? execution.attemptId ?? index} className="space-y-4 py-5 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{t('workspace.attempt', { count: execution.attemptNumber ?? executions.length - index })}</h3><span className="text-xs text-muted-foreground">{statusLabel(execution.status)}</span></div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
          {execution.reason ? <><dt className="text-muted-foreground">{t('workspace.executionReason')}</dt><dd className="break-words">{t(`workspace.executionReasons.${execution.reason}`, { defaultValue: execution.reason })}</dd></> : null}
          {execution.createdAt ? <><dt className="text-muted-foreground">{t('workspace.created')}</dt><dd>{date(execution.createdAt)}</dd></> : null}
          {execution.startedAt ? <><dt className="text-muted-foreground">{t('workspace.started')}</dt><dd>{date(execution.startedAt)}</dd></> : null}
          {execution.completedAt ? <><dt className="text-muted-foreground">{t('workspace.finished')}</dt><dd>{date(execution.completedAt)}</dd></> : null}
          {execution.updatedAt ? <><dt className="text-muted-foreground">{t('workspace.updated')}</dt><dd>{date(execution.updatedAt)}</dd></> : null}
          {typeof execution.outputSummary?.outputPort === 'string' ? <><dt className="text-muted-foreground">{t('workspace.outputPort')}</dt><dd>{t(`run.graphCanvas.portLabels.${execution.outputSummary.outputPort}`, { defaultValue: execution.outputSummary.outputPort })}</dd></> : null}
        </dl>
        {execution.statusReason ? <p className="whitespace-pre-wrap break-words text-sm text-destructive">{execution.statusReason}</p> : null}
        {execution.summary ? <p className="whitespace-pre-wrap break-words text-sm">{execution.summary}</p> : null}
        <details className="text-xs"><summary className="cursor-pointer rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t('workspace.rawRecord')}</summary><pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-muted/40 p-4">{JSON.stringify(execution, null, 2)}</pre></details>
      </li>)}
    </ol>
  </div>;
}
