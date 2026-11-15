import { useEffect, useState } from 'react';
import { AlertCircle, Check, Circle, Loader2, Minus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AgentAvatar } from '@/plugins/agents/presentation/AgentAvatar';
import { useRuntimeEndpointsStore } from '@/plugins/runtime/directory';
import { runtimeEndpointsEqual, type NativeRuntimeEndpointRef } from '@/types/desktop/runtime-address';
import type { ManualTeamCreation, ManualTeamCreationPhase } from '@/plugins/teams/types/team-creation';

const creationSteps = [
  'submitting',
  'configuring_team',
  'verifying_team',
  'saving_team',
  'generating_introductions',
  'initializing_sessions',
  'loading_team',
] as const satisfies readonly ManualTeamCreationPhase[];

type StepStatus = 'queued' | 'running' | 'completed' | 'failed' | 'skipped' | 'unconfirmed' | 'incomplete';

function StatusIcon({ status }: { status: StepStatus }) {
  if (status === 'running') return <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin motion-reduce:animate-none" />;
  if (status === 'completed') return <Check aria-hidden="true" className="h-4 w-4" />;
  if (status === 'failed') return <X aria-hidden="true" className="h-4 w-4" />;
  if (status === 'unconfirmed' || status === 'incomplete') return <AlertCircle aria-hidden="true" className="h-4 w-4" />;
  if (status === 'skipped') return <Minus aria-hidden="true" className="h-4 w-4" />;
  return <Circle aria-hidden="true" className="h-4 w-4" />;
}

function CreationElapsed({ startedAt, endedAt }: { startedAt: number; endedAt: number | null }) {
  const { t } = useTranslation('teams');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (endedAt !== null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [endedAt]);
  const seconds = Math.max(0, Math.floor(((endedAt ?? now) - startedAt) / 1000));
  return <span className="text-xs tabular-nums text-muted-foreground">{t('create.manualProgress.elapsed', { seconds })}</span>;
}

export function ManualTeamCreationProgress({ creation }: { creation: ManualTeamCreation }) {
  const { t } = useTranslation('teams');
  const endpoints = useRuntimeEndpointsStore((state) => state.endpoints);
  const runtimeName = (endpoint: NativeRuntimeEndpointRef) => endpoints.find((entry) => runtimeEndpointsEqual(entry.endpointRef, endpoint))?.displayName
    ?? `${endpoint.runtimeAdapterId} · ${endpoint.runtimeInstanceId}`;
  const members = creation.candidate.manualTeam.members.filter((member) => !member.isLeader);
  const memberStatuses = creation.progress?.members ?? [];
  const completedCount = memberStatuses.filter((status) => status === 'completed').length;
  const failedCount = memberStatuses.filter((status) => status === 'failed').length;
  const runningCount = memberStatuses.filter((status) => status === 'running').length;
  const queuedCount = memberStatuses.filter((status) => status === 'queued').length;
  const activePhase = creation.phase;
  const rollingBack = activePhase === 'rolling_back';
  const currentStep = creationSteps.findIndex((step) => step === activePhase);
  const failure = creation.failure;
  const failureLocated = failure !== null && !(creation.status === 'unconfirmed' && creation.cleanup === 'none')
    && failure.reason !== 'observation_interrupted' && failure.reason !== 'outcome_unknown';
  const failureStep = failureLocated ? creationSteps.findIndex((step) => step === failure.stage) : -1;
  const retrying = creation.status === 'retrying_introductions';
  const created = creation.status === 'created' || retrying;
  const isActive = creation.status === 'running' || creation.status === 'cleaning_up' || retrying;
  const preparationSkipped = members.length === 0;
  const preparationNotObserved = !preparationSkipped && !creation.preparationObserved;
  const currentStageLabel = t(`create.manualProgress.stages.${activePhase}`);
  const introductionsPending = completedCount < members.length;

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
      <div className="rounded-2xl border border-border bg-background p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="break-words text-lg font-semibold text-foreground">{creation.candidate.displayName}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{t('create.manualProgress.currentStage', { stage: currentStageLabel })}</p>
          </div>
          <CreationElapsed startedAt={creation.startedAt} endedAt={creation.endedAt} />
        </div>
        <div aria-live="polite" aria-atomic="true" className="sr-only">
          {t(`create.manualProgress.status.${creation.status}`)}. {currentStageLabel}. {t('create.manualProgress.memberSummary', { completed: completedCount, failed: failedCount, total: members.length })}
          {isActive ? t('create.manualProgress.memberActivity', { running: runningCount, queued: queuedCount }) : null}
        </div>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {retrying ? t('create.manualProgress.retryingDescription')
            : created ? t('create.manualProgress.createdDescription')
              : creation.status === 'unconfirmed' ? t('create.manualProgress.unconfirmedDescription')
                : creation.materialized ? t('create.manualProgress.materializedDescription')
                  : isActive ? t('create.manualProgress.runningDescription') : t('create.manualProgress.failedDescription')}
        </p>
      </div>

      {created && !retrying && introductionsPending ? (
        <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
          {t('create.manualProgress.introductionsWarning')}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <ol className="space-y-1" aria-label={t('create.manualProgress.stepsLabel')}>
          {creationSteps.map((step, index) => {
            const introductionStep = step === 'generating_introductions';
            const skipped = preparationSkipped && introductionStep;
            const notObserved = preparationNotObserved && introductionStep;
            const stepFailure = step === 'loading_team' ? creation.loadingFailure : failure?.stage === step ? failure : null;
            const stepFailureLocated = stepFailure !== null && !(creation.status === 'unconfirmed' && creation.cleanup === 'none')
              && stepFailure.reason !== 'observation_interrupted' && stepFailure.reason !== 'outcome_unknown';
            const failureMember = stepFailure?.memberIndex === undefined ? null : members[stepFailure.memberIndex];
            const status: StepStatus = skipped ? 'skipped'
              : retrying && introductionStep ? 'running'
                : introductionStep && (failedCount > 0 || created && introductionsPending) ? 'incomplete'
                  : stepFailure ? stepFailureLocated ? 'failed' : 'unconfirmed'
                    : introductionStep && notObserved ? 'unconfirmed'
                      : created ? 'completed'
                        : creation.materialized && index <= creationSteps.indexOf('saving_team') ? 'completed'
                          : failureStep >= 0 ? index < failureStep ? 'completed' : 'queued'
                            : rollingBack ? step === 'submitting' ? 'completed'
                              : index <= creationSteps.indexOf('saving_team') ? 'unconfirmed' : 'queued'
                              : index < currentStep ? 'completed'
                                : index > currentStep ? 'queued'
                                  : creation.status !== 'running' ? 'unconfirmed' : 'running';
            return (
              <li key={step} aria-current={index === currentStep ? 'step' : undefined} className="relative py-2">
                {index < creationSteps.length - 1 ? <span aria-hidden="true" className="absolute bottom-0 left-4 top-9 w-px bg-border" /> : null}
                <div className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${status === 'completed' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : status === 'failed' ? 'bg-destructive/10 text-destructive' : status === 'unconfirmed' || status === 'incomplete' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : status === 'running' ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground'}`}>
                    <StatusIcon status={status} />
                  </span>
                  <span className="min-w-0 flex-1 text-sm text-foreground">{t(`create.manualProgress.stages.${step}`)}</span>
                  <span className="text-xs text-muted-foreground">{notObserved && !stepFailure ? t('create.manualProgress.stepNotObserved') : status === 'completed' ? t('create.manualProgress.stepCompleted') : t(`create.manualProgress.memberStatus.${status}`)}</span>
                </div>
                {stepFailure ? (
                  <div className={`ml-11 mt-1 space-y-1 text-xs leading-5 ${stepFailureLocated ? 'text-destructive' : 'text-amber-800 dark:text-amber-200'}`}>
                    {failureMember ? <p>{t('create.manualProgress.failureMember', { member: `${failureMember.agentName} · ${runtimeName(failureMember.endpoint)}` })}</p> : null}
                    {stepFailure.file ? <p>{t('create.manualProgress.failureFile', { file: t(`create.manualProgress.files.${stepFailure.file}`) })}</p> : null}
                    <p>{t(`create.manualProgress.failureReasons.${stepFailure.reason}`)}</p>
                  </div>
                ) : null}
              </li>
            );
          })}
          {rollingBack ? (
            <li aria-current="step" className="flex items-center gap-3 py-2 text-sm text-amber-800 dark:text-amber-200">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/10"><StatusIcon status={isActive ? 'running' : 'unconfirmed'} /></span>
              <span>{currentStageLabel}</span>
            </li>
          ) : null}
        </ol>

        <div className="min-w-0 rounded-2xl border border-border bg-background p-4">
          <h4 className="text-sm font-medium text-foreground">{t('create.manualProgress.membersTitle')}</h4>
          <p className="mt-1 text-xs text-muted-foreground">{t('create.manualProgress.memberSummary', { completed: completedCount, failed: failedCount, total: members.length })}</p>
          {members.length === 0 ? (
            <p className="mt-4 text-sm leading-6 text-muted-foreground">{t('create.manualProgress.noMembers')}</p>
          ) : preparationNotObserved && !isActive ? (
            <p className="mt-3 text-xs text-muted-foreground">{t('create.manualProgress.preparationNotObserved')}</p>
          ) : null}
          <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
            {members.map((member, index) => {
              const observedStatus = memberStatuses[index] ?? 'queued';
              const status = !isActive && (observedStatus === 'running' || observedStatus === 'queued')
                ? creation.status === 'unconfirmed' ? 'unconfirmed' : 'incomplete' : observedStatus;
              return (
                <li key={member.roleId} className="flex items-center gap-3 rounded-xl bg-muted/25 p-2.5">
                  <AgentAvatar agentId={member.agentId} agentName={member.agentName} alt="" className="h-8 w-8 border border-border" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-foreground">{member.agentName}</div>
                    <div className="truncate text-xs text-muted-foreground">{runtimeName(member.endpoint)}</div>
                    {creation.progress?.memberErrors?.[index] ? (
                      <p className="mt-1 break-words text-xs text-destructive">{t(`create.manualProgress.memberErrors.${creation.progress.memberErrors[index]}`)}</p>
                    ) : null}
                  </div>
                  <span className={`flex items-center gap-1.5 text-xs ${status === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}>
                    <StatusIcon status={status} />
                    {t(`create.manualProgress.memberStatus.${status}`)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {!isActive && !created && failure === null ? (
        <p className="text-sm leading-6 text-muted-foreground">{t('create.manualProgress.failureNotRecorded')}</p>
      ) : null}
      {!isActive && created && failure && failure.stage !== 'generating_introductions' ? (
        <p role="status" className="text-sm text-amber-800 dark:text-amber-200">{t(`create.manualProgress.failureReasons.${failure.reason}`)}</p>
      ) : null}
      {!isActive && created && creation.loadingFailure ? (
        <p role="status" className="text-sm text-amber-800 dark:text-amber-200">{t('create.manualProgress.loadingWarning')}</p>
      ) : null}
      {!created && creation.status !== 'running' ? (
        <div className={`rounded-xl border px-4 py-3 text-sm ${creation.status === 'failed' ? 'border-border bg-muted/25 text-muted-foreground' : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'}`}>
          <div className="mb-1 font-medium">{t('create.manualProgress.cleanupTitle')}</div>
          {creation.status === 'cleaning_up' ? t('create.manualProgress.cleaningUp')
            : creation.cleanup === 'confirmed' ? t('create.manualProgress.cleanupConfirmed')
              : creation.cleanup === 'unknown' ? t('create.manualProgress.cleanupUnknown')
                : t('create.manualProgress.unconfirmedDescription')}
        </div>
      ) : null}
    </div>
  );
}
