/**
 * Cron Page
 * Manage scheduled tasks
 */
import { useEffect, useLayoutEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  Plus,
  Clock,
  Bot,
  Play,
  Trash2,
  Edit,
  RefreshCw,
  X,
  Calendar,
  AlertCircle,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Loader2,
  Timer,
  History,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadingState } from '@/components/common/LoadingSpinner';
import { TaskCenterPageTitle } from '@/plugins/tasks/components/task-center/page-title';
import {
  TaskCenterEmptyState,
  TaskCenterStatusFilter,
  TaskCenterSurface,
  TaskCenterToolbar,
} from '@/plugins/tasks/components/task-center/surface';
import { initCronEvents, useCronStore } from '@/plugins/tasks/stores/cron';
import { isRuntimeEndpointReady, isRuntimeEndpointStarting, selectManagementEndpoint, selectManagementRuntime, useRuntimeEndpointsStore } from '@/plugins/runtime/directory';
import { agentScope as createAgentScope, buildCapabilityScopeKey, buildRuntimeEndpointKey, runtimeInstanceScope, type RuntimeEndpointRef } from '@/types/desktop/runtime-address';
import { useSkillsStore } from '@/plugins/skills/stores/skills';
import { useSubagentsStore } from '@/plugins/agents/stores/subagents';
import { hostChannelsFetchSnapshot } from '@/plugins/channels/channel-runtime';
import { resolveModelCatalogEntry, resolveModelRuntimeReference } from '@/plugins/providers/services/provider-models';
import { useDelayedFlag } from '@/lib/use-delayed-flag';
import { formatRelativeTime, cn } from '@/lib/utils';
import { toast } from 'sonner';
import type { CronJob, CronJobCreateInput, CronJobUpdateInput, ScheduleType } from '@/types/cron';
import { CHANNEL_NAMES, type ChannelType } from '@/types/channel';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

const periodicOptions: { type: ScheduleType; expr: string }[] = [
  { type: 'hourly', expr: '0 * * * *' },
  { type: 'daily', expr: '0 9 * * *' },
  { type: 'weekdays', expr: '0 9 * * 1-5' },
  { type: 'weekly', expr: '0 9 * * 1' },
  { type: 'custom', expr: '' },
];

const DEFAULT_CRON_EXPR = '0 9 * * *';

type ScheduleMode = 'periodic' | 'once' | 'every';

type ScheduleForm = {
  mode: ScheduleMode;
  periodicType: ScheduleType;
  cronExpr: string;
  onceDate: string;
  onceTime: string;
};

type BuildScheduleResult =
  | { ok: true; schedule: CronJobCreateInput['schedule'] }
  | { ok: false; errorKey: 'toast.scheduleRequired' | 'toast.onceTimeRequired' | 'toast.onceFutureRequired' };

type DeliveryChannelAccount = {
  accountId: string;
  name: string;
};

type DeliveryChannelGroup = {
  channelType: string;
  accounts: DeliveryChannelAccount[];
  defaultAccountId?: string;
};

type CronStatusFilter = 'all' | 'active' | 'running' | 'paused' | 'failed';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function normalizeCronDeliveryChannel(channelType: string): string {
  const normalized = channelType.trim();
  if (normalized === 'wechat') {
    return 'openclaw-weixin';
  }
  return normalized;
}

function padDatePart(value: number): string {
  return String(value).padStart(2, '0');
}

function toLocalDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;
}

function toLocalTimeInputValue(date: Date): string {
  return `${padDatePart(date.getHours())}:${padDatePart(date.getMinutes())}:${padDatePart(date.getSeconds())}.${String(date.getMilliseconds()).padStart(3, '0')}`;
}

function createDefaultOnceDateTime(): { onceDate: string; onceTime: string } {
  const nextHour = new Date(Date.now() + 60 * 60_000);
  return {
    onceDate: toLocalDateInputValue(nextHour),
    onceTime: toLocalTimeInputValue(nextHour),
  };
}

function getCronExprFromSchedule(schedule: CronJob['schedule'] | undefined): string | undefined {
  return typeof schedule === 'string' ? schedule : schedule?.kind === 'cron' ? schedule.expr : undefined;
}

function getPeriodicTypeFromCron(expr: string): ScheduleType {
  const matched = periodicOptions.find((option) => option.expr === expr && option.type !== 'custom');
  return matched?.type ?? 'custom';
}

function createScheduleForm(schedule: CronJob['schedule'] | undefined): ScheduleForm {
  const defaultOnce = createDefaultOnceDateTime();
  if (typeof schedule === 'object' && schedule.kind === 'at') {
    const at = new Date(schedule.at);
    if (!Number.isNaN(at.getTime())) {
      return {
        mode: 'once',
        periodicType: 'daily',
        cronExpr: DEFAULT_CRON_EXPR,
        onceDate: toLocalDateInputValue(at),
        onceTime: toLocalTimeInputValue(at),
      };
    }
  }

  const expr = getCronExprFromSchedule(schedule) ?? DEFAULT_CRON_EXPR;
  return {
    mode: typeof schedule === 'object' && schedule.kind === 'every' ? 'every' : 'periodic',
    periodicType: getPeriodicTypeFromCron(expr),
    cronExpr: expr,
    onceDate: defaultOnce.onceDate,
    onceTime: defaultOnce.onceTime,
  };
}

function scheduleFormCronExpr(form: ScheduleForm): string {
  return form.periodicType === 'custom'
    ? form.cronExpr.trim()
    : periodicOptions.find((option) => option.type === form.periodicType)?.expr ?? DEFAULT_CRON_EXPR;
}

function scheduleChangedFrom(initial: ScheduleForm, next: ScheduleForm): boolean {
  if (initial.mode !== next.mode) return true;
  if (next.mode === 'periodic') return scheduleFormCronExpr(initial) !== scheduleFormCronExpr(next);
  return next.mode === 'once' && (next.onceDate !== initial.onceDate
    || normalizeTimeInput(next.onceTime) !== normalizeTimeInput(initial.onceTime));
}

// Native time inputs may strip :00 or trailing fractional zeros without changing the local time.
function normalizeTimeInput(value: string): string {
  const [time, fraction = ''] = value.split('.');
  return `${time.length === 5 ? `${time}:00` : time}.${fraction.padEnd(3, '0')}`;
}

function buildScheduleInput(form: ScheduleForm, timezone?: string): BuildScheduleResult {
  if (form.mode === 'periodic') {
    const expr = scheduleFormCronExpr(form);
    if (!expr) {
      return { ok: false, errorKey: 'toast.scheduleRequired' };
    }
    return { ok: true, schedule: { kind: 'cron', expr, ...(timezone ? { tz: timezone } : {}) } };
  }

  if (!form.onceDate || !form.onceTime) {
    return { ok: false, errorKey: 'toast.onceTimeRequired' };
  }
  const onceAt = new Date(`${form.onceDate}T${form.onceTime}`);
  if (Number.isNaN(onceAt.getTime()) || onceAt.getTime() <= Date.now()) {
    return { ok: false, errorKey: 'toast.onceFutureRequired' };
  }
  return { ok: true, schedule: { kind: 'at', at: onceAt.toISOString() } };
}

function isWeChatDeliveryChannel(channelType: string): boolean {
  return normalizeCronDeliveryChannel(channelType) === 'openclaw-weixin';
}

function isSupportedCronDeliveryChannel(channelType: string): boolean {
  const channel = normalizeCronDeliveryChannel(channelType);
  return channel.length > 0 && channel !== 'last';
}

function parseDeliveryChannelGroups(snapshot: unknown): DeliveryChannelGroup[] {
  if (!isRecord(snapshot)) {
    return [];
  }
  const channelOrder = Array.isArray(snapshot.channelOrder)
    ? snapshot.channelOrder.filter((item): item is string => typeof item === 'string')
    : [];
  const channelMap = isRecord(snapshot.channels) ? snapshot.channels : {};
  const channelAccounts = isRecord(snapshot.channelAccounts) ? snapshot.channelAccounts : {};
  const defaultAccountMap = isRecord(snapshot.channelDefaultAccountId) ? snapshot.channelDefaultAccountId : {};
  const orderedChannelTypes = channelOrder.length > 0 ? channelOrder : Object.keys(channelMap);
  const groups: DeliveryChannelGroup[] = [];
  for (const channelType of orderedChannelTypes) {
    const summary = channelMap[channelType];
    if (!isRecord(summary)) {
      continue;
    }
    const configured = summary.configured === true || summary.running === true;
    if (!configured) {
      continue;
    }
    const accountsRaw = Array.isArray(channelAccounts[channelType]) ? channelAccounts[channelType] : [];
    const accounts: DeliveryChannelAccount[] = [];
    for (const account of accountsRaw) {
      if (!isRecord(account)) {
        continue;
      }
      const accountId = typeof account.accountId === 'string' ? account.accountId.trim() : '';
      if (!accountId) {
        continue;
      }
      const accountName = typeof account.name === 'string' && account.name.trim()
        ? account.name.trim()
        : accountId;
      accounts.push({ accountId, name: accountName });
    }
    const defaultAccountId = typeof defaultAccountMap[channelType] === 'string'
      ? defaultAccountMap[channelType].trim()
      : undefined;
    groups.push({
      channelType,
      accounts,
      ...(defaultAccountId ? { defaultAccountId } : {}),
    });
  }
  return groups;
}

function parseCronSchedule(schedule: CronJob['schedule'], t: TFunction<'cron'>): string {
  if (typeof schedule === 'string') return parseCronExpr(schedule, t);
  switch (schedule.kind) {
    case 'cron':
      return `${parseCronExpr(schedule.expr, t)}${schedule.tz ? ` (${schedule.tz})` : ''}`;
    case 'every': {
      const ms = schedule.everyMs;
      if (ms % 86_400_000 === 0) return t('schedule.everyDays', { count: ms / 86_400_000 });
      if (ms % 3_600_000 === 0) return t('schedule.everyHours', { count: ms / 3_600_000 });
      if (ms % 60_000 === 0) return t('schedule.everyMinutes', { count: ms / 60_000 });
      return t('schedule.everySeconds', { count: ms / 1000 });
    }
    case 'at':
      return t('schedule.onceAt', { time: formatCronDateTime(schedule.at) });
    case 'on-exit':
      return t('schedule.onExit');
    case 'stream':
      return t('schedule.stream');
  }
}

// Parse a plain cron expression string to human-readable text
function parseCronExpr(cron: string, t: TFunction<'cron'>): string {
  const option = periodicOptions.find((entry) => entry.expr === cron && entry.type !== 'custom');
  if (option) return t(`periodic.${option.type}`);
  if (cron === '* * * * *') return t('presets.everyMinute');
  if (cron === '*/5 * * * *') return t('presets.every5Min');
  if (cron === '*/15 * * * *') return t('presets.every15Min');
  if (cron === '0 18 * * *') return t('presets.daily6pm');
  if (cron === '0 9 1 * *') return t('presets.monthly1st');

  return cron;
}

function isFailedCronJob(job: CronJob): boolean {
  return Boolean(job.lastRun && !job.lastRun.success);
}

function matchesCronStatusFilter(job: CronJob, filter: CronStatusFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') return job.enabled;
  if (filter === 'running') return Boolean(job.runningAt);
  if (filter === 'paused') return !job.enabled;
  return isFailedCronJob(job);
}

function formatCronDateTime(value: string | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function cronDeliveryChannelName(channel: string | undefined, t: TFunction<'cron'>): string {
  if (!channel) return t('delivery.automaticChannel');
  if (channel === 'last') return t('delivery.lastChannel');
  return CHANNEL_NAMES[channel as ChannelType] || channel;
}

function formatCronDeliveryText(delivery: NonNullable<CronJob['delivery']>, t: TFunction<'cron'>): string {
  switch (delivery.mode) {
    case 'none': return t('dialog.deliveryModeNone');
    case 'default': return t('delivery.default');
    case 'webhook': return t('delivery.webhook');
    case 'announce': {
      const channelName = cronDeliveryChannelName(delivery.channel, t);
      const account = delivery.accountId ? ` (${delivery.accountId})` : '';
      const target = delivery.to ? ` → ${delivery.to}` : '';
      return `${channelName}${account}${target}`;
    }
  }
}

function deliveryChangedFrom(job: CronJob, next: NonNullable<CronJobCreateInput['delivery']>): boolean {
  const previous = job.delivery;
  if ((previous?.mode ?? 'none') !== next.mode) return true;
  return previous?.mode === 'announce' && (
    normalizeCronDeliveryChannel(previous.channel ?? '') !== next.channel
    || (previous.to?.trim() ?? '') !== next.to
    || (previous.accountId?.trim() ?? '') !== next.accountId
  );
}

function cronDeliveryInputError(delivery: CronJobCreateInput['delivery'], isMatcha: boolean) {
  if (delivery?.mode !== 'announce') return null;
  if (isMatcha) return 'toast.deliveryChannelUnsupported';
  if (!delivery.channel) return 'toast.deliveryChannelRequired';
  if (!isSupportedCronDeliveryChannel(delivery.channel)) return 'toast.deliveryChannelUnsupported';
  if (!delivery.to) return 'toast.deliveryTargetRequired';
  if (!delivery.accountId) return isWeChatDeliveryChannel(delivery.channel)
    ? 'toast.deliveryAccountRequiredWeChat' : 'dialog.selectDeliveryAccount';
  return null;
}

function estimateNextRun(scheduleExpr: string): string | null {
  const now = new Date();
  const next = new Date(now.getTime());

  if (scheduleExpr === '* * * * *') {
    next.setSeconds(0, 0);
    next.setMinutes(next.getMinutes() + 1);
    return next.toLocaleString();
  }

  if (scheduleExpr === '*/5 * * * *') {
    next.setSeconds(0, 0);
    next.setMinutes(Math.floor(next.getMinutes() / 5) * 5 + 5);
    return next.toLocaleString();
  }

  if (scheduleExpr === '*/15 * * * *') {
    next.setSeconds(0, 0);
    next.setMinutes(Math.floor(next.getMinutes() / 15) * 15 + 15);
    return next.toLocaleString();
  }

  if (scheduleExpr === '0 * * * *') {
    next.setMinutes(0, 0, 0);
    next.setHours(next.getHours() + 1);
    return next.toLocaleString();
  }

  if (scheduleExpr === '0 9 * * *' || scheduleExpr === '0 18 * * *') {
    const targetHour = scheduleExpr === '0 9 * * *' ? 9 : 18;
    next.setSeconds(0, 0);
    next.setHours(targetHour, 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    return next.toLocaleString();
  }

  if (scheduleExpr === '0 9 * * 1') {
    next.setSeconds(0, 0);
    next.setHours(9, 0, 0, 0);
    const day = next.getDay();
    const daysUntilMonday = (8 - day) % 7;
    if (daysUntilMonday > 0 || next <= now) {
      next.setDate(next.getDate() + (daysUntilMonday || 7));
    }
    return next.toLocaleString();
  }

  if (scheduleExpr === '0 9 1 * *') {
    next.setSeconds(0, 0);
    next.setDate(1);
    next.setHours(9, 0, 0, 0);
    if (next <= now) next.setMonth(next.getMonth() + 1);
    return next.toLocaleString();
  }

  return null;
}

function normalizeCronFormName(value: string): string {
  return value.replace(/[\r\n]/g, '').trim();
}

function normalizeCronFormMessage(value: string): string {
  return value.replace(/\r\n?/g, '\n').trim();
}

// Create/Edit Task Dialog
interface TaskDialogProps {
  job?: CronJob;
  agents: Array<{ id: string; name: string }>;
  defaultAgentId: string;
  endpoint: RuntimeEndpointRef;
  isCurrentScope: () => boolean;
  onClose: () => void;
  onSave: (input: CronJobCreateInput | CronJobUpdateInput) => Promise<void>;
}

function TaskDialog({ job, agents, defaultAgentId, endpoint, isCurrentScope, onClose, onSave }: TaskDialogProps) {
  const isMatcha = endpoint.kind === 'native-runtime' && endpoint.runtimeAdapterId === 'matcha-agent';
  const { t } = useTranslation('cron');
  const [saving, setSaving] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const [name, setName] = useState(job?.name ?? '');
  const originalAgentId = job?.agentId ?? '';
  const [agentId, setAgentId] = useState(job ? originalAgentId : defaultAgentId);
  const resolvedAgentId = agentId === originalAgentId && job?.effectiveAgentId ? job.effectiveAgentId : agentId || undefined;
  const [message, setMessage] = useState(job?.message ?? '');
  const [selectedModel, setSelectedModel] = useState(job?.model ?? '');
  const availableModels = useSubagentsStore((state) => state.availableModels);
  const modelsLoading = useSubagentsStore((state) => state.modelsLoading);
  const loadAvailableModels = useSubagentsStore((state) => state.loadAvailableModels);
  const selectedModelEntry = resolveModelCatalogEntry(availableModels, selectedModel);
  const selectedModelLabel = selectedModelEntry?.displayLabel || selectedModel || t('dialog.followAgent');
  const resolveModelInput = (value: string | undefined) => (isMatcha ? value?.trim() : resolveModelRuntimeReference(availableModels, value)) || null;
  const originalSchedule = job?.schedule;
  const [initialScheduleForm] = useState(() => createScheduleForm(originalSchedule));
  const initialDelivery = job?.delivery?.mode === 'announce' ? job.delivery : undefined;
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(initialScheduleForm.mode);
  const [periodicType, setPeriodicType] = useState<ScheduleType>(initialScheduleForm.periodicType);
  const [cronExpr, setCronExpr] = useState(initialScheduleForm.cronExpr);
  const [onceDate, setOnceDate] = useState(initialScheduleForm.onceDate);
  const [onceTime, setOnceTime] = useState(initialScheduleForm.onceTime);
  const initialDeliveryMode = job?.delivery?.mode ?? 'none';
  const [deliveryMode, setDeliveryMode] = useState(initialDeliveryMode);
  const initialDeliveryChannel = initialDelivery?.channel?.trim() ?? '';
  const [deliveryChannel, setDeliveryChannel] = useState(initialDeliveryChannel);
  const [deliveryTarget, setDeliveryTarget] = useState(initialDelivery?.to ?? '');
  const [selectedDeliveryAccountId, setSelectedDeliveryAccountId] = useState(initialDelivery?.accountId ?? '');
  const [deliveryChannels, setDeliveryChannels] = useState<DeliveryChannelGroup[]>([]);
  const [deliveryChannelsLoading, setDeliveryChannelsLoading] = useState(false);
  const [deliveryChannelsLoaded, setDeliveryChannelsLoaded] = useState(false);
  const skillsScopeKey = useSkillsStore((state) => state.scopeKey);
  const skillsScope = useMemo(() => isMatcha
    ? resolvedAgentId?.trim() ? createAgentScope(endpoint, resolvedAgentId) : null
    : runtimeInstanceScope(endpoint), [isMatcha, endpoint, resolvedAgentId]);
  const expectedSkillsScopeKey = skillsScope && buildCapabilityScopeKey(skillsScope);
  const skills = useSkillsStore((state) => state.skills);
  const skillsInitialLoading = useSkillsStore((state) => state.initialLoading);
  const fetchSkills = useSkillsStore((state) => state.fetchSkills);
  const availableSkills = useMemo(() => skills.filter((skill) => (
    expectedSkillsScopeKey !== null
    && skillsScopeKey === expectedSkillsScopeKey
    && skill.enabled
    && skill.eligible === true
    && skill.selectable !== false
    && !skill.unavailableReason
    && !skill.missingCategories?.length
  )), [skills, skillsScopeKey, expectedSkillsScopeKey]);
  const localTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timezone = typeof originalSchedule === 'string' ? undefined : originalSchedule?.kind === 'cron' ? originalSchedule.tz : localTimezone;
  const scheduleForm = { mode: scheduleMode, periodicType, cronExpr, onceDate, onceTime };
  const schedulePreview = scheduleMode === 'periodic' && timezone === localTimezone
    ? estimateNextRun(scheduleFormCronExpr(scheduleForm)) : null;
  const deliveryChannelOptions = useMemo(() => {
    const options = [...deliveryChannels];
    if (initialDeliveryChannel && !options.some((entry) => entry.channelType === initialDeliveryChannel)) {
      options.push({ channelType: initialDeliveryChannel, accounts: [] });
    }
    return options;
  }, [deliveryChannels, initialDeliveryChannel]);
  const selectedDeliveryChannelGroup = deliveryChannelOptions.find((entry) => entry.channelType === deliveryChannel);
  const deliveryAccountOptions = selectedDeliveryChannelGroup?.accounts ?? [];
  const unlistedDeliveryAccount = selectedDeliveryAccountId
    && !deliveryAccountOptions.some((account) => account.accountId === selectedDeliveryAccountId);
  const requiresExplicitDeliveryAccount = deliveryMode === 'announce' && isWeChatDeliveryChannel(deliveryChannel);
  const agentOptions = useMemo(() => {
    const options = new Map<string, string>();
    for (const agent of agents) {
      if (!agent.id) {
        continue;
      }
      options.set(agent.id, agent.name || agent.id);
    }
    if (!job && defaultAgentId && !options.has(defaultAgentId)) {
      options.set(defaultAgentId, defaultAgentId);
    }
    if (job?.agentId && !options.has(job.agentId)) {
      options.set(job.agentId, job.agentId);
    }
    return Array.from(options, ([id, name]) => ({ id, name }));
  }, [agents, defaultAgentId, job]);
  const followingDefaultAgent = Boolean(job && !job.agentId);
  const selectedAgentName = agentOptions.find((agent) => agent.id === resolvedAgentId)?.name
    ?? resolvedAgentId ?? t('card.agentUnknown');

  useEffect(() => {
    if (!job && !isMatcha) void loadAvailableModels();
  }, [job, loadAvailableModels, isMatcha]);

  useEffect(() => {
    if (skillsScope) void fetchSkills({ silent: true, scope: skillsScope });
  }, [fetchSkills, skillsScope]);

  useEffect(() => {
    if (isMatcha) return;
    let cancelled = false;
    setDeliveryChannelsLoading(true);
    void hostChannelsFetchSnapshot(runtimeInstanceScope(endpoint))
      .then((result) => {
        if (cancelled || !result.success) {
          return;
        }
        const groups = parseDeliveryChannelGroups((result as { snapshot?: unknown }).snapshot);
        setDeliveryChannels(groups);
        setDeliveryChannelsLoaded(true);
      })
      .catch((error) => {
        if (!cancelled) {
          console.warn('Failed to load delivery channels:', error);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDeliveryChannelsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isMatcha, endpoint]);

  useEffect(() => {
    if (job || !deliveryChannelsLoaded || deliveryMode !== 'announce' || deliveryChannel.trim()) {
      return;
    }
    const firstSupported = deliveryChannels.find((entry) => isSupportedCronDeliveryChannel(entry.channelType));
    if (firstSupported?.channelType) {
      setDeliveryChannel(firstSupported.channelType);
    }
  }, [deliveryChannels, deliveryChannel, deliveryChannelsLoaded, deliveryMode, job]);

  useEffect(() => {
    if (!job && !agentId) {
      setAgentId(defaultAgentId);
    }
  }, [agentId, defaultAgentId, job]);

  useEffect(() => {
    if (deliveryMode !== 'announce' || !deliveryChannelsLoaded || selectedDeliveryAccountId) {
      return;
    }
    const currentChannel = deliveryChannelOptions.find((entry) => entry.channelType === deliveryChannel);
    const nextDefault = currentChannel?.defaultAccountId || currentChannel?.accounts[0]?.accountId || '';
    if (nextDefault) {
      setSelectedDeliveryAccountId(nextDefault);
    }
  }, [
    deliveryChannel,
    deliveryChannelOptions,
    deliveryChannelsLoaded,
    deliveryMode,
    selectedDeliveryAccountId,
  ]);

  const insertSkillInstruction = (skillName: string) => {
    const instruction = t('dialog.useSkillInstruction', { name: skillName });
    setMessage((current) => `${current}${current && !/\s$/.test(current) ? '\n' : ''}${instruction}`);
  };

  async function handleSubmit() {
    if (!isCurrentScope()) return;
    const nextName = name.trim();
    const nextMessage = message.trim();
    const nextAgentId = agentId.trim();
    const nameChanged = !job || normalizeCronFormName(nextName) !== normalizeCronFormName(job.name);
    const messageChanged = !job || normalizeCronFormMessage(nextMessage) !== normalizeCronFormMessage(job.message ?? '');
    const agentChanged = !job || nextAgentId !== originalAgentId.trim();
    if (nameChanged && !nextName) {
      toast.error(t('toast.nameRequired'));
      return;
    }
    if (messageChanged && !nextMessage) {
      toast.error(t('toast.messageRequired'));
      return;
    }
    if (!job && !nextAgentId) {
      toast.error(t('dialog.agent', { defaultValue: 'Select an Agent' }));
      return;
    }

    // Compare before validation so reselecting a past one-time task is still a no-op.
    const finalSchedule = scheduleMode !== 'every' && (!job || scheduleChangedFrom(initialScheduleForm, scheduleForm))
      ? buildScheduleInput(scheduleForm, timezone) : null;
    if (finalSchedule && !finalSchedule.ok) {
      toast.error(t(finalSchedule.errorKey));
      return;
    }

    const deliveryCandidate: CronJobCreateInput['delivery'] = deliveryMode === 'announce' ? {
      mode: 'announce',
      channel: normalizeCronDeliveryChannel(deliveryChannel),
      to: deliveryTarget.trim(),
      accountId: selectedDeliveryAccountId.trim(),
    } : deliveryMode === 'none' ? { mode: 'none' } : undefined;
    const finalDelivery = deliveryCandidate && (!job || deliveryChangedFrom(job, deliveryCandidate))
      ? deliveryCandidate : undefined;
    const deliveryError = cronDeliveryInputError(finalDelivery, isMatcha);
    if (deliveryError) {
      toast.error(t(deliveryError));
      return;
    }

    const modelChanged = !job || selectedModel.trim() !== (job.model ?? '').trim();
    const modelInput = modelChanged ? resolveModelInput(selectedModel) : undefined;
    let input: CronJobCreateInput | CronJobUpdateInput;
    if (job) {
      const patch: CronJobUpdateInput = {
        ...(nameChanged ? { name: nextName } : {}),
        ...(agentChanged && nextAgentId ? { agentId: nextAgentId } : {}),
        ...(messageChanged ? { message: nextMessage } : {}),
        ...(modelChanged && modelInput !== resolveModelInput(job.model) ? { model: modelInput } : {}),
        ...(finalDelivery ? { delivery: finalDelivery } : {}),
        ...(finalSchedule?.ok ? { schedule: finalSchedule.schedule } : {}),
      };
      if (Object.keys(patch).length === 0) {
        onClose();
        return;
      }
      input = job.configRevision === undefined ? patch : { ...patch, expectedConfigRevision: job.configRevision };
    } else {
      if (!finalSchedule?.ok) return;
      input = { name: nextName, agentId: nextAgentId, message: nextMessage, model: modelInput, schedule: finalSchedule.schedule, delivery: finalDelivery };
    }

    setSaving(true);
    try {
      await onSave(input);
      if (!mounted.current || !isCurrentScope()) return;
      onClose();
      toast.success(job ? t('toast.updated') : t('toast.created'));
    } catch (err) {
      if (mounted.current && isCurrentScope()) toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <Card
        role="dialog"
        aria-modal="true"
        aria-labelledby="cron-task-dialog-title"
        className="flex h-[94vh] max-h-[760px] w-full max-w-[1024px] flex-col overflow-hidden p-0 shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <CardHeader className="flex-row items-start justify-between space-y-0 border-b p-5">
          <div className="min-w-0">
            <CardTitle id="cron-task-dialog-title" className="text-lg">
              {job ? t('dialog.editTitle') : t('dialog.createTitle')}
            </CardTitle>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('common:actions.close', 'Close')}>
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>

        <CardContent className="min-h-0 flex-1 overflow-hidden p-0">
          <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)]">
            <aside className="min-h-0 space-y-5 overflow-y-auto border-b bg-muted/20 p-5 lg:border-b-0 lg:border-r">
              <section className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="agent">{t('dialog.agent')}</Label>
                  <Select
                    id="agent"
                    value={agentId}
                    onChange={(event) => setAgentId(event.target.value)}
                  >
                    {followingDefaultAgent && <option value="">{t('dialog.followDefaultAgent')}</option>}
                    {agentOptions.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="rounded-xl border bg-card p-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Bot className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <p className="truncate text-sm font-medium text-foreground">{selectedAgentName}</p>
                  </div>
                  {resolvedAgentId && (
                    <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{resolvedAgentId}</p>
                  )}
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="text-sm font-semibold text-foreground">{t('dialog.deliveryTitle')}</h3>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={deliveryMode === 'none' ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setDeliveryMode('none')}
                  >
                    {t('dialog.deliveryModeNone')}
                  </Button>
                  <Button
                    type="button"
                    variant={deliveryMode === 'announce' ? 'default' : 'outline'}
                    size="sm"
                    aria-disabled={isMatcha || undefined}
                    className={isMatcha ? 'cursor-not-allowed opacity-45' : undefined}
                    title={isMatcha ? t('toast.deliveryChannelUnsupported') : undefined}
                    onClick={() => {
                      if (isMatcha) return;
                      setDeliveryMode('announce');
                    }}
                  >
                    {t('dialog.deliveryModeAnnounce')}
                  </Button>
                </div>

                {initialDeliveryMode === 'default' && (
                  <Button
                    type="button"
                    variant={deliveryMode === 'default' ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() => setDeliveryMode('default')}
                  >
                    {t('delivery.default')}
                  </Button>
                )}
                {deliveryMode === 'announce' && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="delivery-channel">{t('dialog.deliveryChannel')}</Label>
                      <Select
                        id="delivery-channel"
                        value={deliveryChannel}
                        disabled={deliveryChannelsLoading}
                        onChange={(event) => {
                          const channel = event.target.value;
                          setDeliveryChannel(channel);
                          setSelectedDeliveryAccountId(channel === initialDeliveryChannel ? initialDelivery?.accountId ?? '' : '');
                        }}
                      >
                        <option value="">{t('dialog.selectDeliveryChannel')}</option>
                        {deliveryChannelOptions.map((group) => (
                          <option key={group.channelType} value={group.channelType}>
                            {cronDeliveryChannelName(group.channelType, t)}
                          </option>
                        ))}
                      </Select>
                      {deliveryMode === 'announce' && isWeChatDeliveryChannel(deliveryChannel) && (
                        <p className="text-xs text-muted-foreground">{t('dialog.deliveryWeChatRequirements')}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="delivery-account">{t('dialog.deliveryAccount')}</Label>
                      <Select
                        id="delivery-account"
                        value={selectedDeliveryAccountId}
                        disabled={deliveryAccountOptions.length === 0}
                        onChange={(event) => setSelectedDeliveryAccountId(event.target.value)}
                      >
                        <option value="" disabled>{t('dialog.selectDeliveryAccount')}</option>
                        {unlistedDeliveryAccount && <option value={selectedDeliveryAccountId}>{selectedDeliveryAccountId}</option>}
                        {deliveryAccountOptions.map((account) => (
                          <option key={account.accountId} value={account.accountId}>
                            {account.name}
                          </option>
                        ))}
                      </Select>
                      {requiresExplicitDeliveryAccount && (
                        <p className="text-xs text-muted-foreground">{t('dialog.deliveryWeChatAccountRequired')}</p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="delivery-target">{t('dialog.deliveryTarget')}</Label>
                      <Input
                        id="delivery-target"
                        placeholder={t('dialog.deliveryTargetPlaceholder')}
                        value={deliveryTarget}
                        onChange={(event) => setDeliveryTarget(event.target.value)}
                      />
                      <p className="text-xs text-muted-foreground">{t('dialog.deliveryTargetDesc')}</p>
                    </div>
                  </div>
                )}
              </section>
            </aside>

            <main className="min-h-0 overflow-y-auto p-5">
              <div className="space-y-5">
                <section className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">{t('dialog.taskName')}</Label>
                    <Input
                      id="name"
                      placeholder={t('dialog.taskNamePlaceholder')}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="message">{t('dialog.message')}</Label>
                    <div className="rounded-[calc(var(--radius-interactive)+2px)] border border-input bg-card transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/15 focus-within:shadow-[var(--shadow-focus)]">
                      <Textarea
                        id="message"
                        placeholder={t('dialog.messagePlaceholder')}
                        value={message}
                        onChange={(event) => setMessage(event.target.value)}
                        rows={7}
                        className="min-h-[180px] resize-none border-0 bg-transparent focus-visible:ring-0 focus-visible:shadow-none"
                      />
                      <div className="flex min-w-0 items-center gap-2 px-3 pb-3 pt-1">
                        {isMatcha ? (
                          <Input
                            aria-label={t('dialog.model')}
                            placeholder={t('dialog.followAgent')}
                            title={t('dialog.nativeModelHint')}
                            value={selectedModel}
                            onChange={(event) => setSelectedModel(event.target.value)}
                            className="h-8 max-w-64 font-mono text-xs"
                          />
                        ) : <DropdownMenu onOpenChange={(open) => { if (open) void loadAvailableModels(); }}>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={t('dialog.model')}
                              title={selectedModelLabel}
                              className="h-8 min-w-0 max-w-[min(65%,16rem)] shrink rounded-full px-3 text-xs text-muted-foreground"
                            >
                              <span className="truncate">{selectedModelLabel}</span>
                              {modelsLoading ? (
                                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-label={t('common:status.loading')} />
                              ) : (
                                <ChevronDown className="h-3 w-3 shrink-0" />
                              )}
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="w-72 max-h-[min(16rem,var(--radix-dropdown-menu-content-available-height))] max-w-[calc(100vw-2rem)] overflow-y-auto"
                          >
                            <DropdownMenuItem
                              disabled={modelsLoading}
                              onSelect={() => setSelectedModel('')}
                            >
                              <span className="truncate">{t('dialog.followAgent')}</span>
                            </DropdownMenuItem>
                            {selectedModel && !selectedModelEntry && (
                              <DropdownMenuItem
                                disabled={modelsLoading}
                                onSelect={() => setSelectedModel(selectedModel)}
                              >
                                <span className="truncate" title={selectedModel}>{selectedModel}</span>
                              </DropdownMenuItem>
                            )}
                            {availableModels.map((model) => (
                              <DropdownMenuItem
                                key={model.id}
                                disabled={modelsLoading}
                                onSelect={() => setSelectedModel(resolveModelRuntimeReference(availableModels, model.id) || '')}
                              >
                                <span className="truncate" title={model.displayLabel}>{model.displayLabel}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={skillsInitialLoading || availableSkills.length === 0}
                              className="h-8 shrink-0 gap-1.5 rounded-full px-3 text-xs text-muted-foreground"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              {t('dialog.skills')}
                              <ChevronDown className="h-3 w-3" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            align="start"
                            className="max-h-[min(18rem,var(--radix-dropdown-menu-content-available-height))] max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto"
                          >
                            {availableSkills.map((skill) => (
                              <DropdownMenuItem key={skill.id} onSelect={() => insertSkillInstruction(skill.name)}>
                                <span className="truncate" title={skill.name}>{skill.name}</span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="space-y-3 rounded-xl border bg-muted/20 p-4">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {t('dialog.schedulePlan', { defaultValue: 'Schedule plan' })}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {scheduleMode === 'every' && originalSchedule ? parseCronSchedule(originalSchedule, t)
                        : schedulePreview
                          ? t('dialog.schedulePreview', { time: schedulePreview, defaultValue: `Next run: ${schedulePreview}` })
                          : t('dialog.noSchedulePreview', { defaultValue: 'Next run appears after the schedule is saved.' })}
                    </p>
                  </div>
                  <div className={cn('grid gap-2 rounded-full border bg-card p-1', initialScheduleForm.mode === 'every' ? 'grid-cols-3' : 'grid-cols-2')}>
                    {initialScheduleForm.mode === 'every' && (
                      <Button
                        type="button"
                        variant={scheduleMode === 'every' ? 'secondary' : 'ghost'}
                        size="sm"
                        className="rounded-full shadow-none"
                        onClick={() => setScheduleMode('every')}
                      >
                        {t('dialog.intervalTab')}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant={scheduleMode === 'periodic' ? 'secondary' : 'ghost'}
                      size="sm"
                      className="rounded-full shadow-none"
                      onClick={() => setScheduleMode('periodic')}
                    >
                      {t('dialog.periodicTab')}
                    </Button>
                    <Button
                      type="button"
                      variant={scheduleMode === 'once' ? 'secondary' : 'ghost'}
                      size="sm"
                      className="rounded-full shadow-none"
                      onClick={() => setScheduleMode('once')}
                    >
                      {t('dialog.onceTab')}
                    </Button>
                  </div>
                  {scheduleMode === 'periodic' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2 xl:grid-cols-5">
                        {periodicOptions.map((option) => (
                          <Button
                            key={option.type}
                            type="button"
                            variant={periodicType === option.type ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setPeriodicType(option.type)}
                            className="justify-start px-3"
                          >
                            <Timer className="h-3.5 w-3.5" />
                            <span className="truncate">{t(`periodic.${option.type}`)}</span>
                          </Button>
                        ))}
                      </div>
                      {periodicType === 'custom' && (
                        <div className="space-y-1.5">
                          <Label htmlFor="cron-expr">{t('dialog.cronPlaceholder')}</Label>
                          <Input
                            id="cron-expr"
                            placeholder={t('dialog.cronPlaceholder')}
                            value={cronExpr}
                            onChange={(event) => setCronExpr(event.target.value)}
                            className="font-mono"
                          />
                        </div>
                      )}
                    </div>
                  ) : scheduleMode === 'once' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="once-date">{t('dialog.onceDate', { defaultValue: 'Date' })}</Label>
                        <Input
                          id="once-date"
                          type="date"
                          value={onceDate}
                          onChange={(event) => setOnceDate(event.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="once-time">{t('dialog.onceTime', { defaultValue: 'Time' })}</Label>
                        <Input
                          id="once-time"
                          type="time"
                          step="0.001"
                          value={onceTime}
                          onChange={(event) => setOnceTime(event.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </main>
          </div>
        </CardContent>

        <div className="flex shrink-0 justify-end gap-2 border-t bg-background p-4">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t('common:actions.cancel', 'Cancel')}
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t('common:status.saving', 'Saving...')}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                {job ? t('dialog.saveChanges') : t('dialog.createTitle')}
              </>
            )}
          </Button>
        </div>
      </Card>
    </div>
  );
}

// Job Row Component
interface CronJobCardProps {
  job: CronJob;
  agentName: string;
  isMutating: boolean;
  isCurrentScope: () => boolean;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
  onTrigger: () => Promise<{ ran: boolean; reason?: string }>;
}

function CronJobCard({ job, agentName, isMutating, isCurrentScope, onToggle, onEdit, onDelete, onTrigger }: CronJobCardProps) {
  const { t } = useTranslation('cron');
  const [triggering, setTriggering] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const isRunning = Boolean(job.runningAt);
  const failedLastRun = isFailedCronJob(job);
  const actionsDisabled = isMutating || triggering;
  const scheduleText = parseCronSchedule(job.schedule, t);
  const deliveryText = job.delivery ? formatCronDeliveryText(job.delivery, t) : undefined;
  const editRestriction = job.formReadOnly
    ? t(job.sessionBound ? 'card.sessionBoundEditUnavailable' : 'card.runtimeEditUnavailable')
    : undefined;

  const handleTrigger = async () => {
    if (!isCurrentScope()) return;
    setTriggering(true);
    try {
      const result = await onTrigger();
      if (!mounted.current || !isCurrentScope()) return;
      if (result.ran) {
        toast.success(t('toast.triggered'));
      } else if (result.reason === 'already-running') {
        toast.warning(t('toast.alreadyRunning', '任务已在执行中，请稍后重试'));
      } else {
        toast.warning(t('toast.notTriggered', '任务未触发'));
      }
    } catch (error) {
      if (!mounted.current || !isCurrentScope()) return;
      console.error('Failed to trigger cron job:', error);
      toast.error(t('toast.failedTrigger', { error: error instanceof Error ? error.message : String(error) }));
    } finally {
      if (mounted.current) setTriggering(false);
    }
  };

  const handleDelete = () => {
    onDelete();
  };

  return (
    <div
      data-testid={`cron-job-card-${job.id}`}
      className={cn(
        'grid grid-cols-[112px_minmax(0,1fr)_auto] items-center gap-5 border-b px-5 py-4 text-sm last:border-b-0 transition-colors hover:bg-muted/20',
        job.enabled && 'bg-primary/[0.012]'
      )}
    >
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <Timer className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate font-medium text-foreground" title={scheduleText}>{scheduleText}</span>
        </div>
      </div>

      <div className="min-w-0 space-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <p
            data-testid={`cron-job-card-title-${job.id}`}
            className="min-w-0 truncate text-[15px] font-semibold text-foreground"
            title={job.name}
          >
            {job.name}
          </p>
          <div className="flex shrink-0 items-center gap-1.5">
            {job.systemManaged ? <Badge variant="outline" title={t('card.systemManagedDescription')}>{t('card.systemManaged')}</Badge> : null}
            {isRunning ? (
              <Badge variant="default">{t('stats.running')}</Badge>
            ) : !job.enabled ? (
              <Badge variant="secondary">{t('stats.paused')}</Badge>
            ) : null}
            {failedLastRun ? <Badge variant="destructive">{t('stats.failed')}</Badge> : null}
            {isMutating ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
          </div>
        </div>

        {job.message?.trim() && (
          <div className="flex min-w-0 items-start gap-2 rounded-lg bg-muted/25 px-3 py-2">
            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <p className="line-clamp-2 min-w-0 text-xs leading-5 text-muted-foreground" title={job.message}>
              {job.message}
            </p>
          </div>
        )}

        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1.5">
            <Bot className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate text-foreground" title={agentName}>{agentName}</span>
          </span>
          {job.sessionBound && <span className="truncate">{t('card.sessionBound')}</span>}
          <span className="flex min-w-0 items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{job.enabled ? formatCronDateTime(job.nextRun) : '-'}</span>
          </span>
          {job.lastRun ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <History className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('card.last')}: {formatRelativeTime(job.lastRun.time)}</span>
              {job.lastRun.success ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
              )}
            </span>
          ) : null}
          {isRunning && job.runningAt ? (
            <span className="truncate">{t('stats.running')}: {formatRelativeTime(job.runningAt)}</span>
          ) : null}
          {deliveryText ? (
            <span className="truncate" title={deliveryText}>{deliveryText}</span>
          ) : null}
        </div>

        {failedLastRun && job.lastRun?.error ? (
          <p className="line-clamp-1 text-xs text-destructive" title={job.lastRun.error}>
            {job.lastRun.error}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {!job.systemManaged && (
          <div data-testid={`cron-job-card-switch-${job.id}`} className="flex shrink-0 items-center">
            <Switch
              checked={job.enabled}
              disabled={isMutating}
              aria-label={t('card.enabled')}
              onCheckedChange={onToggle}
            />
          </div>
        )}
        <div className="flex justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={handleTrigger}
          disabled={actionsDisabled || isRunning}
          title={t('card.runNow')}
          aria-label={t('card.runNow')}
        >
          {triggering ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
        </Button>
          {!job.systemManaged && (
            <>
              <Button
                variant="ghost"
                size="icon"
                className={cn('h-8 w-8', editRestriction && 'cursor-not-allowed opacity-45')}
                onClick={editRestriction ? undefined : onEdit}
                disabled={isMutating}
                aria-disabled={job.formReadOnly}
                aria-description={editRestriction}
                title={editRestriction ?? t('common:actions.edit', 'Edit')}
                aria-label={t('common:actions.edit', 'Edit')}
              >
                <Edit className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive hover:text-destructive"
                onClick={handleDelete}
                disabled={isMutating}
                title={t('common:actions.delete', 'Delete')}
                aria-label={t('common:actions.delete', 'Delete')}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface CronProps {
  embedded?: boolean;
}

export function Cron({ embedded = false }: CronProps) {
  const { t } = useTranslation('cron');
  const {
    jobs,
    snapshotReady,
    initialLoading,
    refreshing,
    mutating,
    mutatingByJobId,
    error,
    fetchJobs,
    createJob,
    updateJob,
    toggleJob,
    deleteJob,
    triggerJob,
    setEndpoint,
    endpoint: storeEndpoint,
  } = useCronStore();
  const endpoint = useRuntimeEndpointsStore(selectManagementEndpoint);
  const runtime = useRuntimeEndpointsStore(selectManagementRuntime);
  const endpointKey = endpoint ? buildRuntimeEndpointKey(endpoint) : '';
  const selectionGeneration = useMemo(() => Symbol(endpointKey), [endpointKey]);
  const selectionRef = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    selectionRef.current = selectionGeneration;
    return () => { selectionRef.current = null; };
  }, [selectionGeneration]);
  const defaultAgentId = runtime?.agents.find((agent) => agent.agentId === runtime.defaultAgentId)?.agentId ?? runtime?.agents[0]?.agentId ?? '';
  const isCurrentScope = useCallback(() => {
    const currentRuntime = selectManagementRuntime(useRuntimeEndpointsStore.getState());
    const currentEndpoint = useCronStore.getState().endpoint;
    return selectionRef.current === selectionGeneration
      && currentRuntime !== null && isRuntimeEndpointReady(currentRuntime)
      && buildRuntimeEndpointKey(currentRuntime.endpointRef) === endpointKey
      && currentEndpoint !== null && buildRuntimeEndpointKey(currentEndpoint) === endpointKey;
  }, [endpointKey, selectionGeneration]);
  const [dialog, setDialog] = useState<{ job?: CronJob } | null>(null);
  const editingJob = dialog?.job;
  const [jobToDelete, setJobToDelete] = useState<{ id: string } | null>(null);
  const [statusFilter, setStatusFilter] = useState<CronStatusFilter>('all');

  const isRuntimeReady = Boolean(runtime && isRuntimeEndpointReady(runtime));
  const runtimePreparing = Boolean(runtime && isRuntimeEndpointStarting(runtime));
  const scopeReady = endpointKey === (storeEndpoint ? buildRuntimeEndpointKey(storeEndpoint) : '');
  const availableAgents = runtime?.agents.map((agent) => ({ id: agent.agentId, name: agent.displayName || agent.agentId })) ?? [];
  const runtimeWarning = !endpoint
    ? t('common:runtimeScope.selectRuntime')
    : t(runtimePreparing ? 'common:runtimeScope.starting' : 'common:runtimeScope.unavailable', { runtime: runtime?.displayName });
  const manualRefreshBusy = refreshing || mutating;
  const hasSnapshot = scopeReady && snapshotReady;
  const showInitialLoading = isRuntimeReady && !hasSnapshot && (!scopeReady || initialLoading || !error);
  const showRefreshingHint = useDelayedFlag(refreshing && hasSnapshot, 180);

  useLayoutEffect(() => {
    setEndpoint(endpoint);
  }, [endpoint, setEndpoint]);

  useLayoutEffect(() => {
    setDialog(null);
    setJobToDelete(null);
    setStatusFilter('all');
  }, [endpointKey]);

  useEffect(() => {
    if (!endpoint || !isRuntimeReady) return;
    return initCronEvents();
  }, [endpoint, isRuntimeReady]);

  const scopedJobs = useMemo(() => scopeReady ? jobs : [], [jobs, scopeReady]);

  // Statistics
  const cronStatusCounts = useMemo(() => ({
    total: scopedJobs.length,
    active: scopedJobs.filter((job) => job.enabled).length,
    running: scopedJobs.filter((job) => Boolean(job.runningAt)).length,
    paused: scopedJobs.filter((job) => !job.enabled).length,
    failed: scopedJobs.filter(isFailedCronJob).length,
  }), [scopedJobs]);
  const statusFilterOptions = useMemo(() => ([
    {
      value: 'all' as const,
      label: t('filters.all', { defaultValue: 'All' }),
      count: cronStatusCounts.total,
    },
    {
      value: 'active' as const,
      label: t('filters.active', { defaultValue: 'Active' }),
      count: cronStatusCounts.active,
    },
    {
      value: 'running' as const,
      label: t('filters.running', { defaultValue: 'Running' }),
      count: cronStatusCounts.running,
    },
    {
      value: 'paused' as const,
      label: t('filters.paused', { defaultValue: 'Paused' }),
      count: cronStatusCounts.paused,
    },
    {
      value: 'failed' as const,
      label: t('filters.failed', { defaultValue: 'Failed' }),
      count: cronStatusCounts.failed,
    },
  ]), [cronStatusCounts, t]);
  const filteredJobs = useMemo(
    () => scopedJobs.filter((job) => matchesCronStatusFilter(job, statusFilter)),
    [scopedJobs, statusFilter],
  );

  const handleSave = useCallback(async (input: CronJobCreateInput | CronJobUpdateInput) => {
    if (!isCurrentScope()) throw new Error(runtimeWarning);
    if (editingJob) {
      await updateJob(editingJob.id, input);
    } else {
      await createJob(input as CronJobCreateInput);
    }
    if (!isCurrentScope()) throw new Error(runtimeWarning);
  }, [isCurrentScope, editingJob, runtimeWarning, createJob, updateJob]);

  const handleToggle = useCallback(async (id: string, enabled: boolean) => {
    if (!isCurrentScope()) return;
    try {
      await toggleJob(id, enabled);
      if (isCurrentScope()) toast.success(enabled ? t('toast.enabled') : t('toast.paused'));
    } catch {
      if (isCurrentScope()) toast.error(t('toast.failedUpdate'));
    }
  }, [isCurrentScope, toggleJob, t]);

  return (
    <div className="space-y-5">
      {!embedded && (
        <TaskCenterPageTitle title={t('title')} subtitle={t('subtitle')} />
      )}

      <TaskCenterToolbar
        actions={(
          <>
            {showRefreshingHint && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t('common:status.loading', 'Loading...')}
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              aria-label={t('refresh')}
              title={t('refresh')}
              onClick={() => { void fetchJobs(); }}
              disabled={!isRuntimeReady || !scopeReady || manualRefreshBusy}
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setDialog({});
              }}
              disabled={!isRuntimeReady || !scopeReady || mutating}
            >
              <Plus className="h-4 w-4" />
              {t('newTask')}
            </Button>
          </>
        )}
      >
        {statusFilterOptions.map((option) => (
          <TaskCenterStatusFilter
            key={option.value}
            label={option.label}
            count={hasSnapshot ? option.count : undefined}
            active={statusFilter === option.value}
            onClick={() => setStatusFilter(option.value)}
          />
        ))}
      </TaskCenterToolbar>

      {!isRuntimeReady && (
        <Card className={runtimePreparing ? 'border-border bg-muted/30' : 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/10'}>
          <CardContent className="flex items-center gap-3 py-4">
            {runtimePreparing ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : (
              <AlertCircle className="h-5 w-5 text-yellow-600" />
            )}
            <span className={runtimePreparing ? 'text-muted-foreground' : 'text-yellow-700 dark:text-yellow-400'}>
              {runtimeWarning}
            </span>
          </CardContent>
        </Card>
      )}

      {scopeReady && error && (
        <Card className="border-destructive">
          <CardContent className="flex items-center gap-2 py-4 text-destructive">
            <AlertCircle className="h-5 w-5" />
            {error}
          </CardContent>
        </Card>
      )}

      {showInitialLoading ? (
        <LoadingState label={t('common:status.loading', 'Loading...')} />
      ) : !hasSnapshot ? null : scopedJobs.length === 0 ? (
        <TaskCenterSurface>
          <TaskCenterEmptyState
            icon={Clock}
            title={t('empty.title')}
            description={t('empty.description')}
          >
            <Button
              onClick={() => {
                setDialog({});
              }}
              disabled={!isRuntimeReady || !scopeReady}
            >
              <Plus className="h-4 w-4" />
              {t('empty.create')}
            </Button>
          </TaskCenterEmptyState>
        </TaskCenterSurface>
      ) : (
        <TaskCenterSurface>
          {filteredJobs.length === 0 ? (
            <TaskCenterEmptyState
              icon={Clock}
              title={t('list.noMatches', { defaultValue: 'No scheduled tasks match this filter.' })}
            />
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[760px] divide-y">
                {filteredJobs.map((job) => {
                  const agentId = job.effectiveAgentId ?? job.agentId;
                  return (
                    <CronJobCard
                      key={`${endpointKey}:${job.id}`}
                      job={job}
                      agentName={availableAgents.find((agent) => agent.id === agentId)?.name ?? agentId ?? t('card.agentUnknown')}
                      isMutating={!isRuntimeReady || Boolean(mutatingByJobId[job.id])}
                      isCurrentScope={isCurrentScope}
                      onToggle={(enabled) => handleToggle(job.id, enabled)}
                      onEdit={() => {
                        if (isCurrentScope()) setDialog({ job });
                      }}
                      onDelete={() => { if (isCurrentScope()) setJobToDelete({ id: job.id }); }}
                      onTrigger={async () => {
                        if (!isCurrentScope()) throw new Error(runtimeWarning);
                        const result = await triggerJob(job.id);
                        if (!isCurrentScope()) throw new Error(runtimeWarning);
                        return result;
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </TaskCenterSurface>
      )}

      {/* Create/Edit Dialog */}
      {dialog && endpoint && scopeReady && (
        <TaskDialog
          key={`task:${endpointKey}`}
          job={editingJob}
          agents={availableAgents}
          defaultAgentId={defaultAgentId}
          endpoint={endpoint}
          isCurrentScope={isCurrentScope}
          onClose={() => {
            setDialog((current) => current === dialog ? null : current);
          }}
          onSave={handleSave}
        />
      )}

      <ConfirmDialog
        key={`delete:${endpointKey}`}
        open={scopeReady && !!jobToDelete}
        title={t('common:actions.confirm', 'Confirm')}
        message={t('card.deleteConfirm')}
        confirmLabel={t('common:actions.delete', 'Delete')}
        cancelLabel={t('common:actions.cancel', 'Cancel')}
        variant="destructive"
        onConfirm={async () => {
          if (jobToDelete && isCurrentScope()) {
            await deleteJob(jobToDelete.id);
            if (!isCurrentScope()) return;
            setJobToDelete(null);
            toast.success(t('toast.deleted'));
          }
        }}
        onError={(deleteError) => {
          if (!isCurrentScope()) return;
          toast.error(t('toast.failedDelete', { error: deleteError instanceof Error ? deleteError.message : String(deleteError) }));
        }}
        onCancel={() => setJobToDelete(null)}
      />
    </div>
  );
}

export default Cron;
