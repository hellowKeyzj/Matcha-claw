import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal, SquarePen, Trash2 } from 'lucide-react';
import { formatTeamRunLabel } from '@/plugins/teams/hooks/use-team-run-labels';
import { useTeamSessionProjection } from '@/plugins/teams/session-projection';
import { openTeamRun, useTeamSessionNavigation } from '@/plugins/teams/session-navigation';
import type { TeamMeta } from '@/plugins/teams/types/team';
import { cn } from '@/lib/utils';
import { TeamAvatarStack } from '@/plugins/teams/TeamAvatarStack';
import { TeamRunStatusIndicator } from '@/plugins/teams/TeamRunStatusIndicator';
import { subscribeTeamChanges } from '@/plugins/teams/services/team-events';
import { selectTeamDeletionPending, useTeamsStore } from '@/plugins/teams/store';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';

const rowClass = 'flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] leading-5 outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring';
const iconClass = 'flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40';

type TeamDeletion = { teamId: string; teamName: string };

const TeamRunRow = memo(function TeamRunRow({ teamId, runId, label, status, isActive, onOpenRun }: {
  teamId: string; runId: string; label: string; status: string; isActive: boolean;
  onOpenRun: (teamId: string, runId: string) => void;
}) {
  const { t } = useTranslation('teams');
  const deleting = useTeamsStore((state) => selectTeamDeletionPending(state, teamId, runId));
  return <button type="button" className={cn(rowClass, 'w-full', isActive ? 'bg-secondary text-foreground' : 'text-muted-foreground')}
    title={`${label}\n${runId}`} aria-busy={deleting || undefined} aria-current={isActive ? 'true' : undefined} onClick={() => onOpenRun(teamId, runId)}>
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {deleting ? <span className="shrink-0 text-xs text-muted-foreground">{t('deletion.pending')}</span>
      : <TeamRunStatusIndicator status={status} className="max-w-[65%] shrink-0" />}
  </button>;
});

const TeamSessionGroup = memo(function TeamSessionGroup({ team, query, syncPending, onOpenRun, onDelete }: {
  team: TeamMeta;
  query: string;
  syncPending: boolean;
  onOpenRun: (teamId: string, runId: string) => void;
  onDelete: (team: TeamDeletion) => void;
}) {
  const { t } = useTranslation('common');
  const { t: tTeams } = useTranslation('teams');
  const runs = useTeamSessionProjection((state) => state.runListByTeamId[team.id]);
  const teamError = useTeamsStore((state) => state.errorByTeamId[team.id]);
  const deleting = useTeamsStore((state) => selectTeamDeletionPending(state, team.id));
  const createRun = useTeamSessionNavigation((state) => state.createRun);
  const [isExpanded, setExpanded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(false);
  const expanded = isExpanded || Boolean(query);
  const visibleRuns = useMemo(() => {
    if (!expanded || !runs?.length) return [];
    const rows = [];
    const loadingLabel = t('status.loading');
    for (const { runId, taskNumber, status } of runs) {
      const label = formatTeamRunLabel(taskNumber, tTeams) ?? loadingLabel;
      if (!query || label.toLocaleLowerCase().includes(query)) rows.push({ runId, taskNumber, status, label });
    }
    return rows.sort((left, right) => right.taskNumber - left.taskNumber);
  }, [expanded, query, runs, t, tTeams]);

  const newRun = async () => {
    if (creating || deleting) return;
    setCreating(true);
    setCreateError(false);
    try {
      const run = await createRun(team.id);
      onOpenRun(team.id, run.runId);
    } catch {
      setCreateError(true);
    } finally {
      setCreating(false);
    }
  };

  if (query && visibleRuns.length === 0) return null;
  return (
    <section>
      <div className="group/team relative flex items-center gap-0.5 rounded-md px-1 hover:bg-secondary/70">
        <button type="button" className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md text-left text-[13px] leading-5 font-medium text-foreground outline-none group-hover/team:pr-14 group-focus-within/team:pr-14 group-has-[[data-state=open]]/team:pr-14 [@media(hover:none)]:pr-14 focus-visible:ring-2 focus-visible:ring-ring" aria-expanded={expanded}
          aria-busy={deleting || undefined} onClick={() => setExpanded((current) => !current)}>
          <TeamAvatarStack teamId={team.id} />
          <span className="min-w-0 flex-1 truncate">{team.name}</span>
          {deleting && <span className="shrink-0 text-xs text-muted-foreground">{tTeams('deletion.pending')}</span>}
        </button>
        <div className="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5 opacity-0 group-hover/team:pointer-events-auto group-hover/team:opacity-100 group-focus-within/team:pointer-events-auto group-focus-within/team:opacity-100 has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><button type="button" className={cn(iconClass, 'h-6 w-6')} aria-label={t('teams:list.actions', { name: team.name })}><MoreHorizontal aria-hidden="true" className="h-3.5 w-3.5" /></button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="text-destructive" disabled={deleting} onSelect={() => onDelete({ teamId: team.id, teamName: team.name })}><Trash2 aria-hidden="true" className="h-3.5 w-3.5" />{t('teams:list.delete')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <button type="button" className={cn(iconClass, 'h-6 w-6')} aria-label={t('switchboard.newRun')} title={t('switchboard.newRun')}
            disabled={creating || deleting} onClick={() => void newRun()}><SquarePen className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      {teamError && <p role="alert" className="px-2 py-1 text-xs text-destructive">{teamError}</p>}
      {createError && <p role="alert" className="px-2 py-1 text-xs text-destructive">{t('switchboard.newRunFailed')}</p>}
      {expanded && <div className="mb-1 space-y-0.5 border-l border-border/50 pl-1">
        {visibleRuns.length === 0 && !syncPending && <p className="px-2 py-2 text-xs text-muted-foreground">{t('sidebar.noAgentSessions')}</p>}
        {visibleRuns.map((run) => <TeamRunRow key={run.runId} teamId={team.id} runId={run.runId} label={run.label} status={run.status}
          isActive={team.activeRunId === run.runId} onOpenRun={onOpenRun} />)}
      </div>}
    </section>
  );
});

export const TeamSessionsSidebar = memo(function TeamSessionsSidebar({ query }: { query: string }) {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const teams = useTeamSessionProjection((state) => state.teams);
  const syncRunList = useTeamSessionNavigation((state) => state.syncRunList);
  const deleteTeam = useTeamsStore((state) => state.deleteTeam);
  const [deletingTeam, setDeletingTeam] = useState<TeamDeletion | null>(null);
  // Each membership keeps its own in-flight reads and failed scopes across unrelated changes and effect replay.
  const observed = useRef(new Map<string, Set<string | undefined>>());
  const [syncState, setSyncState] = useState<ReadonlyMap<string, 'ready' | 'failed'>>(() => new Map());
  const syncPending = teams.some((team) => !syncState.has(team.id));
  const showLoading = useTeamSessionProjection((state) => syncPending && !state.teams.some((team) => state.runListByTeamId[team.id]?.length));
  const sync = useCallback(async (teamId: string, runId?: string, initial = false) => {
    const failures = observed.current.get(teamId);
    if (!failures) return;
    const rejected = await (runId === undefined ? syncRunList(teamId) : syncRunList(teamId, runId)).then(() => false, () => true);
    if (observed.current.get(teamId) !== failures) return;
    const wasFailed = failures.size > 0;
    if (rejected) failures.add(runId);
    else if (runId === undefined) failures.clear();
    else failures.delete(runId);
    const failed = failures.size > 0;
    if (initial || wasFailed !== failed) setSyncState((current) => new Map(current).set(teamId, failed ? 'failed' : 'ready'));
  }, [syncRunList]);

  useEffect(() => {
    const entries = observed.current;
    const reconcile = (teams: readonly TeamMeta[]) => {
      const ids = new Set(teams.map((team) => team.id));
      let removed = false;
      for (const id of entries.keys()) {
        if (!ids.has(id)) { entries.delete(id); removed = true; }
      }
      for (const id of ids) {
        if (entries.has(id)) continue;
        entries.set(id, new Set());
        void sync(id, undefined, true);
      }
      if (removed) setSyncState((current) => new Map([...current].filter(([id]) => ids.has(id))));
    };
    const disposeTeams = useTeamsStore.subscribe((state, previous) => {
      if (state.teams !== previous.teams) reconcile(state.teams);
    });
    const disposeChanges = subscribeTeamChanges((change) => {
      if (change.kind === 'resync') {
        for (const id of entries.keys()) void sync(id);
      } else if (change.kind === 'team') {
        if (change.list) void sync(change.teamId);
      } else if (change.projections.list !== 'none' && change.teamId !== null) {
        void sync(change.teamId, change.runId);
      }
    });
    reconcile(useTeamsStore.getState().teams);
    return () => { disposeTeams(); disposeChanges(); };
  }, [sync]);
  const openRun = useCallback((teamId: string, runId: string) => {
    void openTeamRun(navigate, teamId, runId).catch((error: unknown) => toast.error(error instanceof Error ? error.message : String(error)));
  }, [navigate]);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return (
    <div data-testid="team-list-scroll-area" className="space-y-0.5">
      {teams.some((team) => syncState.get(team.id) === 'failed') && <p role="alert" className="px-2 text-xs text-destructive">{t('status.error')}</p>}
      {showLoading && (
        <div role="status" aria-label={t('status.loading')} className="space-y-2 px-2 py-2">
          <div className="h-6 rounded-md bg-secondary" /><div className="h-6 rounded-md bg-secondary" />
        </div>
      )}
      {teams.map((team) => <TeamSessionGroup key={team.id} team={team} query={normalizedQuery} syncPending={!syncState.has(team.id)} onOpenRun={openRun} onDelete={setDeletingTeam} />)}
      {!syncPending && <p className="px-2 py-3 text-xs text-muted-foreground [section~&]:hidden">{t(normalizedQuery ? 'switchboard.noSearchResults' : 'sidebar.noTeams')}</p>}
      {deletingTeam && createPortal(<ConfirmDialog key={deletingTeam.teamId} open title={t('teams:list.delete')} message={t('teams:list.deleteConfirm', { name: deletingTeam.teamName })}
        confirmLabel={t('actions.delete')} cancelLabel={t('actions.cancel')} variant="destructive" onCancel={() => setDeletingTeam(null)}
        onError={(error) => toast.error(t('teams:deletion.unavailable', { name: deletingTeam.teamName }), { description: error instanceof Error ? error.message : String(error) })}
        onConfirm={async () => {
          let accepted = false;
          try {
            await deleteTeam(deletingTeam.teamId, { errorFeedback: 'caller', onAccepted: () => {
              accepted = true;
              setDeletingTeam((current) => current === deletingTeam ? null : current);
            } });
            toast.success(t('teams:deletion.teamDeleted', { name: deletingTeam.teamName }));
          } catch (error) {
            if (!accepted) throw error;
          }
        }} />, document.body)}
    </div>
  );
});
