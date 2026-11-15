import { subscribeBrowserRecovery, subscribeHostEvent } from '@/lib/host-events';
import type { TeamChange } from '@/types/team-events';

export function subscribeTeamChanges(onChange: (change: TeamChange) => void): () => void {
  const resync = () => onChange({ kind: 'resync' });
  const disposeChanged = subscribeHostEvent<TeamChange>('team:changed', onChange);
  const disposeRestart = subscribeHostEvent('runtime-host:restart', resync);
  const disposeRecovery = subscribeBrowserRecovery(resync);
  return () => { disposeChanged(); disposeRestart(); disposeRecovery(); };
}
