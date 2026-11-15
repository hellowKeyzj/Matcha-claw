import { notes } from '@serenity-js/core';

export const DashboardAllPages = () => notes<{ usageHistoryProjection: { history: { entries: unknown[] } } }>()
  .get('usageHistoryProjection').as(({ history }) => Array.from({ length: Math.ceil(history.entries.length / 5) }, (_, index) => index + 1));
