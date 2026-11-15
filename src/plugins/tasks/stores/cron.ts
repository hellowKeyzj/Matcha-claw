/**
 * Cron State Store
 * Manages scheduled task state
 */
import { create } from 'zustand';
import { hostApiFetch } from '@/lib/host-api';
import {
  buildRuntimeEndpointKey,
  runtimeInstanceScope,
  runtimeScopeQuery,
  validateRuntimeEndpointRef,
  type RuntimeEndpointRef,
  type RuntimeInstanceScope,
} from '@/types/desktop/runtime-address';
import { subscribeHostEvent } from '@/lib/host-events';
import { waitForCronMutation } from '@/plugins/tasks/services/cron-call';
import type { CronMutationOperation } from '@/plugins/tasks/services/cron-call';
import type { CronJob, CronJobCreateInput, CronJobUpdateInput } from '@/types/cron';

interface CronState {
  endpoint: RuntimeEndpointRef | null;
  jobs: CronJob[];
  snapshotReady: boolean;
  initialLoading: boolean;
  refreshing: boolean;
  mutating: boolean;
  mutatingByJobId: Record<string, number>;
  error: string | null;
  
  // Actions
  setEndpoint: (endpoint: RuntimeEndpointRef | null) => void;
  fetchJobs: (options?: { silent?: boolean }) => Promise<void>;
  createJob: (input: CronJobCreateInput) => Promise<CronJob>;
  updateJob: (id: string, input: CronJobUpdateInput) => Promise<void>;
  deleteJob: (id: string) => Promise<void>;
  toggleJob: (id: string, enabled: boolean) => Promise<void>;
  triggerJob: (id: string) => Promise<{ ran: boolean; reason?: string }>;
}

let cronListRead: Promise<void> | null = null;
let cronEventCleanup: (() => void) | null = null;
let cronListRevision = 0;
let cronScopeGeneration = 0;
let globalCronMutationCount = 0;
const SCHEDULER_CRON_CAPABILITY_ID = 'scheduler.cron';

type CronTriggerOutcome = 'accepted' | 'skipped' | 'failed' | 'outcome-unknown';
type CronTriggerSkipReason = 'already-running' | 'not-due' | 'invalid-spec' | 'disabled' | 'stopped';
type CronTriggerResult = {
  outcome: CronTriggerOutcome;
  reason?: CronTriggerSkipReason;
};

async function cronMutationRequest<TResult>(
  scope: RuntimeInstanceScope,
  path: string,
  operationId: CronMutationOperation,
  input: Record<string, unknown>,
  target: { kind: 'cron-job'; jobId?: string },
): Promise<TResult> {
  const receipt = await hostApiFetch<unknown>(path, {
    method: 'POST',
    body: JSON.stringify({
      id: SCHEDULER_CRON_CAPABILITY_ID,
      operationId,
      scope,
      target,
      input,
    }),
  });
  return await waitForCronMutation(receipt, operationId, scope, target.jobId) as TResult;
}

async function cronTriggerRequest(scope: RuntimeInstanceScope, id: string): Promise<CronTriggerResult> {
  const result = await hostApiFetch<unknown>('/api/capabilities/execute', {
    method: 'POST',
    body: JSON.stringify({
      id: SCHEDULER_CRON_CAPABILITY_ID,
      operationId: 'cron.trigger',
      scope,
      target: { kind: 'cron-job', jobId: id },
      input: { id },
    }),
  });
  if (!isRecord(result) || typeof result.success !== 'boolean' || !isRecord(result.result)
    || !isCronTriggerOutcome(result.result.outcome)
    || (result.result.reason !== undefined && !isCronTriggerSkipReason(result.result.reason))
    || (result.result.outcome !== 'skipped' && result.result.reason !== undefined)) {
    throw new Error('Invalid Cron trigger response');
  }
  return {
    outcome: result.result.outcome,
    ...(result.result.reason === undefined ? {} : { reason: result.result.reason }),
  };
}

function isCronTriggerOutcome(value: unknown): value is CronTriggerOutcome {
  return value === 'accepted' || value === 'skipped' || value === 'failed' || value === 'outcome-unknown';
}

function isCronTriggerSkipReason(value: unknown): value is CronTriggerSkipReason {
  return value === 'already-running' || value === 'not-due' || value === 'invalid-spec' || value === 'disabled' || value === 'stopped';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function refreshCronJobsAfterChange(): void {
  if (!cronEventCleanup) return;
  cronListRevision += 1;
  void useCronStore.getState().fetchJobs({ silent: true });
}

function hasMutatingJobs(mutatingByJobId: Record<string, number>): boolean {
  return globalCronMutationCount > 0 || Object.keys(mutatingByJobId).length > 0;
}

function beginGlobalCronMutation(): void {
  globalCronMutationCount += 1;
}

function endGlobalCronMutation(): void {
  globalCronMutationCount = Math.max(0, globalCronMutationCount - 1);
}

function incrementMutatingJob(mutatingByJobId: Record<string, number>, jobId: string): Record<string, number> {
  const current = mutatingByJobId[jobId] ?? 0;
  return {
    ...mutatingByJobId,
    [jobId]: current + 1,
  };
}

function decrementMutatingJob(mutatingByJobId: Record<string, number>, jobId: string): Record<string, number> {
  const current = mutatingByJobId[jobId] ?? 0;
  if (current <= 1) {
    const next = { ...mutatingByJobId };
    delete next[jobId];
    return next;
  }
  return {
    ...mutatingByJobId,
    [jobId]: current - 1,
  };
}

function requireCronScope(endpoint: RuntimeEndpointRef | null): RuntimeInstanceScope {
  if (!endpoint) throw new Error('Select a runtime for scheduled tasks');
  return runtimeInstanceScope(endpoint);
}

function assertCronScope(generation: number): void {
  if (generation !== cronScopeGeneration) throw new Error('The scheduled-task runtime changed; the previous operation may still complete');
}

export const useCronStore = create<CronState>((set, get) => ({
  endpoint: null,
  jobs: [],
  snapshotReady: false,
  initialLoading: false,
  refreshing: false,
  mutating: false,
  mutatingByJobId: {},
  error: null,
  
  setEndpoint: (endpoint) => {
    const previous = get().endpoint;
    if ((previous ? buildRuntimeEndpointKey(previous) : null) === (endpoint ? buildRuntimeEndpointKey(endpoint) : null)) return;
    cronScopeGeneration += 1;
    cronListRead = null;
    globalCronMutationCount = 0;
    set({ endpoint, jobs: [], snapshotReady: false, initialLoading: false, refreshing: false, mutating: false, mutatingByJobId: {}, error: null });
  },

  fetchJobs: (options) => {
    const endpoint = get().endpoint;
    if (!endpoint) return Promise.resolve();
    if (cronListRead) return cronListRead;
    const scope = runtimeInstanceScope(endpoint);
    const revision = cronListRevision;
    const task = Promise.resolve().then(async () => {
      if (cronListRead !== task) return;
      const hasSnapshot = get().snapshotReady;
      if (!hasSnapshot || !options?.silent) {
        set({ initialLoading: !hasSnapshot, refreshing: hasSnapshot, error: null });
      }
      try {
        const { jobs } = await hostApiFetch<{ jobs: CronJob[] }>(`/api/cron/jobs?${runtimeScopeQuery(scope)}`);
        if (cronListRead === task && revision === cronListRevision) {
          set({ jobs, snapshotReady: true, error: null });
        }
      } catch (error) {
        if (cronListRead === task && revision === cronListRevision) {
          set({ error: error instanceof Error ? error.message : String(error) });
        }
      } finally {
        if (cronListRead === task) {
          cronListRead = null;
          if (cronEventCleanup && revision !== cronListRevision) {
            void get().fetchJobs({ silent: true });
          } else {
            set({ initialLoading: false, refreshing: false });
          }
        }
      }
    });
    cronListRead = task;
    return task;
  },
  
  createJob: async (input) => {
    const scope = requireCronScope(get().endpoint);
    const generation = cronScopeGeneration;
    if (!input.agentId?.trim()) throw new Error('Select an Agent for the scheduled task');
    beginGlobalCronMutation();
    set({ mutating: true });
    try {
      const job = await cronMutationRequest<CronJob>(
        scope,
        '/api/cron/jobs/create',
        'cron.create',
        {
          name: input.name,
          agentId: input.agentId,
          message: input.message,
          model: input.model,
          schedule: input.schedule,
          delivery: input.delivery ?? { mode: 'none' },
          enabled: input.enabled ?? true,
        },
        { kind: 'cron-job' },
      );
      assertCronScope(generation);
      refreshCronJobsAfterChange();
      return job;
    } catch (error) {
      console.error('Failed to create cron job:', error);
      throw error;
    } finally {
      if (generation === cronScopeGeneration) {
        endGlobalCronMutation();
        set((state) => ({ mutating: hasMutatingJobs(state.mutatingByJobId) }));
      }
    }
  },
  
  updateJob: async (id, input) => {
    const scope = requireCronScope(get().endpoint);
    const generation = cronScopeGeneration;
    set((state) => {
      const next = incrementMutatingJob(state.mutatingByJobId, id);
      return {
        mutatingByJobId: next,
        mutating: true,
      };
    });
    try {
      await cronMutationRequest(
        scope,
        '/api/cron/jobs/update',
        'cron.update',
        { jobId: id, ...input },
        { kind: 'cron-job', jobId: id },
      );
      assertCronScope(generation);
      refreshCronJobsAfterChange();
    } catch (error) {
      console.error('Failed to update cron job:', error);
      throw error;
    } finally {
      if (generation === cronScopeGeneration) set((state) => {
        const next = decrementMutatingJob(state.mutatingByJobId, id);
        return {
          mutatingByJobId: next,
          mutating: hasMutatingJobs(next),
        };
      });
    }
  },
  
  deleteJob: async (id) => {
    const scope = requireCronScope(get().endpoint);
    const generation = cronScopeGeneration;
    set((state) => {
      const next = incrementMutatingJob(state.mutatingByJobId, id);
      return {
        mutatingByJobId: next,
        mutating: true,
      };
    });
    try {
      await cronMutationRequest(
        scope,
        '/api/cron/jobs/delete',
        'cron.delete',
        { jobId: id },
        { kind: 'cron-job', jobId: id },
      );
      assertCronScope(generation);
      refreshCronJobsAfterChange();
    } catch (error) {
      console.error('Failed to delete cron job:', error);
      throw error;
    } finally {
      if (generation === cronScopeGeneration) set((state) => {
        const next = decrementMutatingJob(state.mutatingByJobId, id);
        return {
          mutatingByJobId: next,
          mutating: hasMutatingJobs(next),
        };
      });
    }
  },
  
  toggleJob: async (id, enabled) => {
    const scope = requireCronScope(get().endpoint);
    const generation = cronScopeGeneration;
    set((state) => {
      const next = incrementMutatingJob(state.mutatingByJobId, id);
      return {
        mutatingByJobId: next,
        mutating: true,
      };
    });
    try {
      await cronMutationRequest(
        scope,
        '/api/cron/jobs/toggle',
        'cron.toggle',
        { id, enabled },
        { kind: 'cron-job', jobId: id },
      );
      assertCronScope(generation);
      refreshCronJobsAfterChange();
    } catch (error) {
      console.error('Failed to toggle cron job:', error);
      throw error;
    } finally {
      if (generation === cronScopeGeneration) set((state) => {
        const next = decrementMutatingJob(state.mutatingByJobId, id);
        return {
          mutatingByJobId: next,
          mutating: hasMutatingJobs(next),
        };
      });
    }
  },
  
  triggerJob: async (id) => {
    const scope = requireCronScope(get().endpoint);
    const generation = cronScopeGeneration;
    set((state) => {
      const next = incrementMutatingJob(state.mutatingByJobId, id);
      return {
        mutatingByJobId: next,
        mutating: true,
      };
    });
    try {
      const result = await cronTriggerRequest(scope, id);
      assertCronScope(generation);
      refreshCronJobsAfterChange();
      if (result.outcome === 'accepted') {
        return { ran: true };
      }
      if (result.outcome === 'skipped') {
        return { ran: false, reason: result.reason ?? 'already-running' };
      }
      throw new Error(result.outcome === 'failed'
        ? 'Cron trigger was rejected'
        : 'Cron trigger outcome is unknown');
    } catch (error) {
      console.error('Failed to trigger cron job:', error);
      throw error;
    } finally {
      if (generation === cronScopeGeneration) set((state) => {
        const next = decrementMutatingJob(state.mutatingByJobId, id);
        return {
          mutatingByJobId: next,
          mutating: hasMutatingJobs(next),
        };
      });
    }
  },
}));

export function initCronEvents(): () => void {
  cronEventCleanup?.();
  const unsubscribe = subscribeHostEvent<unknown>('cron:changed', (event) => {
    if (cronEventCleanup !== cleanup || !isRecord(event) || Object.keys(event).length !== 1
      || validateRuntimeEndpointRef(event.endpoint)) return;
    const endpoint = useCronStore.getState().endpoint;
    if (!endpoint || buildRuntimeEndpointKey(endpoint) !== buildRuntimeEndpointKey(event.endpoint as RuntimeEndpointRef)) return;
    refreshCronJobsAfterChange();
  });
  const cleanup = () => {
    if (cronEventCleanup !== cleanup) return;
    cronEventCleanup = null;
    unsubscribe();
    cronListRevision += 1;
  };
  cronEventCleanup = cleanup;
  void useCronStore.getState().fetchJobs({ silent: true });
  return cleanup;
}
