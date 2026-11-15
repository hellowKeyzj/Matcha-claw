/**
 * Cron Job Type Definitions
 * Types for scheduled tasks
 */

import { ChannelType } from './channel';

export type CronJobDeliveryMode = 'none' | 'announce';

export interface CronJobDelivery {
  mode: CronJobDeliveryMode;
  channel?: ChannelType | string;
  to?: string;
  accountId?: string;
}

/**
 * Cron job target (where to send the result)
 */
export interface CronJobTarget {
  channelType: ChannelType | string;
  channelId: string;
  channelName: string;
  recipient?: string;
}

/**
 * Cron job last run info
 */
export interface CronJobLastRun {
  time: string;
  success: boolean;
  error?: string;
  duration?: number;
}

/**
 * Gateway CronSchedule object format
 */
export type CronSchedule =
  | { kind: 'at'; at: string }
  | { kind: 'every'; everyMs: number; anchorMs?: number }
  | { kind: 'cron'; expr: string; tz?: string };

export interface CronJob {
  id: string;
  name: string;
  agentId?: string;
  effectiveAgentId?: string;
  configRevision?: string;
  sessionBound?: true;
  formReadOnly?: true;
  message?: string;
  model?: string;
  schedule: string | CronSchedule | { kind: 'on-exit' | 'stream' };
  delivery?: CronJobDelivery | { mode: 'default' | 'webhook' };
  target?: CronJobTarget;
  enabled: boolean;
  systemManaged: boolean;
  createdAt: string;
  updatedAt: string;
  lastRun?: CronJobLastRun;
  nextRun?: string;
  runningAt?: string;
}

/**
 * Input for creating a cron job from the UI.
 */
export interface CronJobCreateInput {
  name: string;
  agentId?: string;
  message: string;
  model?: string | null;
  schedule: string | CronSchedule;
  delivery?: CronJobDelivery;
  enabled?: boolean;
}

/**
 * Input for updating a cron job
 */
export interface CronJobUpdateInput {
  /** The configuration version opened by the editor, if provided by the runtime. */
  expectedConfigRevision?: string;
  name?: string;
  agentId?: string;
  message?: string;
  /** Omit to keep the override; null restores the agent's model policy. */
  model?: string | null;
  schedule?: string | CronSchedule;
  delivery?: CronJobDelivery;
  enabled?: boolean;
}

/**
 * Schedule type for UI picker
 */
export type ScheduleType = 'hourly' | 'daily' | 'weekdays' | 'weekly' | 'custom';
