import { Ban, CheckCircle2, Circle, Clock3, Loader2, Pause, Square, XCircle, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import type { TeamRunStatus } from '@/types/team-workspace';

const statusPresentation: Record<TeamRunStatus | 'draft' | 'pending' | 'waiting' | 'ready' | 'passed', { icon: LucideIcon; label: string; tone: string }> = {
  created: { icon: Circle, label: 'pending', tone: 'text-muted-foreground' },
  provisioning: { icon: Loader2, label: 'provisioning', tone: 'text-blue-600 dark:text-blue-400' },
  waiting_for_user: { icon: Clock3, label: 'waitingForUser', tone: 'text-amber-700 dark:text-amber-400' },
  running: { icon: Loader2, label: 'running', tone: 'text-blue-600 dark:text-blue-400' },
  paused: { icon: Pause, label: 'paused', tone: 'text-amber-700 dark:text-amber-400' },
  cancelling: { icon: Square, label: 'cancelling', tone: 'text-muted-foreground' },
  completed: { icon: CheckCircle2, label: 'completed', tone: 'text-emerald-700 dark:text-emerald-400' },
  failed: { icon: XCircle, label: 'failed', tone: 'text-destructive' },
  cancelled: { icon: Ban, label: 'cancelled', tone: 'text-muted-foreground' },
  draft: { icon: Circle, label: 'draft', tone: 'text-muted-foreground' },
  pending: { icon: Circle, label: 'pending', tone: 'text-muted-foreground' },
  waiting: { icon: Clock3, label: 'waiting', tone: 'text-amber-700 dark:text-amber-400' },
  ready: { icon: Circle, label: 'ready', tone: 'text-muted-foreground' },
  passed: { icon: CheckCircle2, label: 'passed', tone: 'text-emerald-700 dark:text-emerald-400' },
};

export function TeamRunStatusIndicator({ status, className }: { status: string; className?: string }) {
  const { t } = useTranslation('teams');
  const presentation = Object.hasOwn(statusPresentation, status)
    ? statusPresentation[status as keyof typeof statusPresentation] : undefined;
  const StatusIcon = presentation?.icon ?? Circle;
  const label = presentation ? t(`run.graphCanvas.statusValues.${presentation.label}`) : status;
  return <span className={cn('inline-flex min-w-0 items-center gap-1 text-[11px] leading-4', presentation?.tone ?? 'text-muted-foreground', className)} title={label}>
    <StatusIcon aria-hidden="true" strokeWidth={1.75} className={cn('h-3.5 w-3.5 shrink-0', (status === 'running' || status === 'provisioning') && 'motion-safe:animate-spin')} />
    <span className="truncate">{label}</span>
  </span>;
}
