import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useTeamsStore } from '@/plugins/teams/store';

export function formatTeamRunLabel(taskNumber: number | undefined, t: TFunction<'teams'>): string | undefined {
  if (taskNumber === undefined || !Number.isInteger(taskNumber) || taskNumber <= 0 || taskNumber > 0xffff_ffff) return undefined;
  return t('run.taskLabel', { number: String(taskNumber).padStart(2, '0') });
}

export function useTeamRunHeading(teamId: string, runId: string) {
  const { t } = useTranslation('teams');
  const { taskNumber, status } = useTeamsStore(useShallow((state) => {
    const record = state.runSnapshotsByRunId[runId];
    const detail = record?.teamId === teamId ? record.snapshot?.run : undefined;
    const run = detail?.runId === runId && (detail.teamId === undefined || detail.teamId === teamId)
      ? detail : state.runListByTeamId[teamId]?.find((row) => row.runId === runId && (row.teamId === undefined || row.teamId === teamId));
    return { taskNumber: run?.taskNumber, status: run?.status };
  }));
  return { label: formatTeamRunLabel(taskNumber, t), status };
}
