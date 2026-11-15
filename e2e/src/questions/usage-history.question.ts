import { Question, notes } from '@serenity-js/core';
import { Attribute, Text } from '@serenity-js/web';
import { UsageHistoryPage } from '../pages/usage-history.page.js';

type Entry = {
  timestamp: string; sessionId: string; agentId: string; model?: string; provider?: string;
  totalTokens: number; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number;
};
type History = { entries: Entry[]; coverage: { kind: 'reported' } | { kind: 'observed'; hasMore: boolean; nativeOutcomeUnknown: boolean; unknownEntries: { sessionId: string; agentId: string; timestamp: string; reason: string }[] } };
type UsageNotes = { usageHistoryProjection: { runtimeName: string; history: History }; usageHistoryRuntimes: { original: string; openclaw: string; matcha: string; locale: string; timeZone: string } };

export const DashboardRuntimeName = (runtime: 'openclaw' | 'matcha-agent') => runtime === 'openclaw'
  ? notes<UsageNotes>().get('usageHistoryRuntimes').openclaw : notes<UsageNotes>().get('usageHistoryRuntimes').matcha;
export const DashboardOriginalRuntime = () => notes<UsageNotes>().get('usageHistoryRuntimes').original;
export const DashboardUsageWasPrepared = () => notes<UsageNotes>().has('usageHistoryRuntimes');
export const DashboardUsageHasNoErrors = () => UsageHistoryPage.errors.count().as(count => count === 0);
export const DashboardUsageHasSettled = () => Question.about('Dashboard has rendered history or an explicit terminal feedback state', async actor =>
  await actor.answer(UsageHistoryPage.loading.count()) === 0
  && (await actor.answer(UsageHistoryPage.empty.isVisible()) || await actor.answer(UsageHistoryPage.emptyWindow.isVisible())
    || await actor.answer(UsageHistoryPage.records.count()) === 1 || await actor.answer(UsageHistoryPage.errors.count()) > 0),
);

export const DashboardUsageObservation = () => Question.about('the selected Dashboard presentation without changing its state', async actor => {
  const records = await actor.answer(Text.ofAll(UsageHistoryPage.records));
  const windows = [], groups = [];
  if (records.length === 1) {
    for (const [element, value] of [[UsageHistoryPage.sevenDays, '7d'], [UsageHistoryPage.thirtyDays, '30d'], [UsageHistoryPage.allTime, 'all']] as const) {
      if ((await actor.answer(Attribute.called('class').of(element)))?.split(/\s+/).includes('text-secondary-foreground')) windows.push(value);
    }
    for (const [element, value] of [[UsageHistoryPage.byModel, 'model'], [UsageHistoryPage.byTime, 'day']] as const) {
      if ((await actor.answer(Attribute.called('class').of(element)))?.split(/\s+/).includes('text-secondary-foreground')) groups.push(value);
    }
  }
  return {
    at: Date.now(), runtimeName: await actor.answer(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime)),
    heading: await actor.answer(Text.of(UsageHistoryPage.heading)), errors: await actor.answer(UsageHistoryPage.errors.count()),
    loading: await actor.answer(UsageHistoryPage.loading.count()), empty: await actor.answer(UsageHistoryPage.empty.isVisible()),
    emptyWindow: await actor.answer(UsageHistoryPage.emptyWindow.isVisible()), records, windows, groups,
    noKnownUsage: await actor.answer(UsageHistoryPage.noKnownUsage.count()), noKnownDescription: await actor.answer(UsageHistoryPage.noKnownDescription.count()),
    coverageNotes: await actor.answer(Text.ofAll(UsageHistoryPage.coverageNotes)), unknownRows: await actor.answer(Text.ofAll(UsageHistoryPage.unknownRows)),
    rows: await actor.answer(Text.ofAll(UsageHistoryPage.rows)), chartGroups: await actor.answer(Text.ofAll(UsageHistoryPage.chartGroups)),
    pagination: await actor.answer(Text.ofAll(UsageHistoryPage.pagination)),
    total: await actor.answer(Text.ofAll(UsageHistoryPage.totalTokens)), input: await actor.answer(Text.ofAll(UsageHistoryPage.inputTokens)),
    output: await actor.answer(Text.ofAll(UsageHistoryPage.outputTokens)), cache: await actor.answer(Text.ofAll(UsageHistoryPage.cacheTokens)),
    previousEnabled: records.length === 1 && await actor.answer(UsageHistoryPage.pagination.count()) === 1 ? await actor.answer(UsageHistoryPage.previous.isEnabled()) : false,
    nextEnabled: records.length === 1 && await actor.answer(UsageHistoryPage.pagination.count()) === 1 ? await actor.answer(UsageHistoryPage.next.isEnabled()) : false,
  };
});

export const DashboardSessionDetailObservation = (index: number) => Question.about('the exact selected usage row and rendered session detail', async actor => {
  const points = [];
  const count = await actor.answer(UsageHistoryPage.detailPoints(index).count());
  for (let point = 0; point < count; point++) points.push({
    timestamp: await actor.answer(Text.of(UsageHistoryPage.detailPointTimestamp(index, point))),
    total: await actor.answer(Text.of(UsageHistoryPage.detailPointTotal(index, point))),
    metrics: await actor.answer(Text.ofAll(UsageHistoryPage.detailPointMetrics(index, point))),
  });
  return {
    at: Date.now(), runtimeName: await actor.answer(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime)),
    row: await actor.answer(Text.of(UsageHistoryPage.row(index))),
    sections: await actor.answer(UsageHistoryPage.detailSections(index).count()),
    text: await actor.answer(Text.ofAll(UsageHistoryPage.detailSections(index))), points,
    expandedButtons: await actor.answer(UsageHistoryPage.detailButtons.count()),
    loading: await actor.answer(UsageHistoryPage.detailLoading.count()), errors: await actor.answer(UsageHistoryPage.detailErrors.count()),
  };
});

export const DashboardUsageMatchesPublicProjection = (window: '7d' | '30d' | 'all' = '7d', group: 'model' | 'day' = 'model', page = 1) => Question.about('Dashboard exactly matches the selected native usage entries and coverage', async actor => {
  const { runtimeName, history } = await actor.answer(notes<UsageNotes>().get('usageHistoryProjection'));
  const { locale, timeZone } = await actor.answer(notes<UsageNotes>().get('usageHistoryRuntimes'));
  const ui = await actor.answer(DashboardUsageObservation());
  const observed = history.coverage.kind === 'observed';
  const chinese = ui.heading === 'Token 用量' || ui.heading === '已记录用量';
  if (ui.runtimeName !== runtimeName || ui.errors !== 0 || ui.loading !== 0
    || ui.heading !== (observed ? chinese ? '已记录用量' : 'Recorded usage' : chinese ? 'Token 用量' : 'Token usage')) return false;
  const cutoff = ui.at - (window === '7d' ? 7 : 30) * 86_400_000;
  const filtered = history.entries.filter(entry => window === 'all' || Date.parse(entry.timestamp) >= cutoff);
  const notesExpected = [], unknownExpected = [];
  if (history.coverage.kind === 'observed') {
    if (history.coverage.unknownEntries.length > 0) notesExpected.push(chinese ? '当前返回范围内有用量未知的记录，汇总仅包含已记录用量。' : 'Some records in the returned scope have unknown usage. Totals include recorded usage only.');
    if (history.coverage.nativeOutcomeUnknown) notesExpected.push(chinese ? '当前返回范围内存在原生结果未知的执行，可能有未计量消耗；无法据此判断所选时间窗是否有缺口。' : 'The returned scope contains executions with unknown native outcomes and potentially unmetered usage. This does not identify gaps in the selected time range.');
    if (history.coverage.hasMore) notesExpected.push(chinese ? '仅显示最近有界数量的记录；时间筛选只作用于已返回记录，不代表全部历史。' : 'Only a bounded set of recent records is shown. Time filters apply to returned records, not all history.');
    unknownExpected.push(...history.coverage.unknownEntries.filter(entry => window === 'all' || Date.parse(entry.timestamp) >= cutoff));
  }
  if (JSON.stringify(ui.coverageNotes) !== JSON.stringify(notesExpected) || ui.unknownRows.length !== unknownExpected.length) return false;
  for (const [index, entry] of unknownExpected.entries()) {
    const reason = new Map([
      ['native_result_session_mismatch', chinese ? '原生结果与请求的会话不匹配' : 'The native result does not match the requested session'],
      ['native_result_identity_missing', chinese ? '原生结果缺少身份信息' : 'The native result is missing identity information'],
      ['native_execution_error_placeholder', chinese ? '原生执行仅返回错误占位结果' : 'The native execution returned only an error placeholder'],
      ['native_usage_scope_unknown', chinese ? '无法确定原生用量的计量范围' : 'The native usage accounting scope is unknown'],
      ['native_usage_missing_or_invalid', chinese ? '原生用量缺失或无效' : 'Native usage is missing or invalid'],
    ]).get(entry.reason);
    const row = ui.unknownRows.at(index);
    if (!row?.includes(entry.sessionId) || !row.includes(entry.agentId) || !reason || !row.includes(reason)) return false;
  }
  const hasContent = observed || filtered.length > 0;
  if (ui.empty !== (!observed && history.entries.length === 0) || ui.emptyWindow !== (!observed && history.entries.length > 0 && filtered.length === 0)
    || ui.noKnownUsage !== Number(observed && filtered.length === 0) || ui.noKnownDescription !== Number(observed && filtered.length === 0)) return false;
  if (!hasContent) return ui.records.length === 0 && ui.rows.length === 0 && ui.pagination.length === 0 && ui.chartGroups.length === 0
    && [ui.total, ui.input, ui.output, ui.cache].every(values => values.length === 0);
  if (ui.records.length !== 1 || Number(ui.records[0].replace(/\D/g, '')) !== filtered.length
    || JSON.stringify(ui.windows) !== JSON.stringify([window]) || JSON.stringify(ui.groups) !== JSON.stringify([group])) return false;
  if (filtered.length === 0) return ui.rows.length === 0 && ui.pagination.length === 0 && ui.chartGroups.length === 0
    && [ui.total, ui.input, ui.output, ui.cache].every(values => values.length === 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / 5));
  if (page > totalPages || JSON.stringify(ui.pagination) !== JSON.stringify([chinese ? `第 ${page} / ${totalPages} 页` : `Page ${page} / ${totalPages}`])
    || ui.previousEnabled !== (page > 1) || ui.nextEnabled !== (page < totalPages)) return false;
  const visible = filtered.slice((page - 1) * 5, page * 5);
  if (ui.rows.length !== visible.length) return false;
  for (const [index, entry] of visible.entries()) {
    const row = ui.rows.at(index);
    if (!row?.includes(entry.sessionId) || !row.includes(entry.agentId) || (entry.model && !row.includes(entry.model))
      || (entry.provider && !row.includes(entry.provider))) return false;
  }
  const total = filtered.reduce((sum, entry) => ({ total: sum.total + entry.totalTokens, input: sum.input + entry.inputTokens,
    output: sum.output + entry.outputTokens, cache: sum.cache + entry.cacheReadTokens + entry.cacheWriteTokens }), { total: 0, input: 0, output: 0, cache: 0 });
  for (const [values, expected] of [[ui.total, total.total], [ui.input, total.input], [ui.output, total.output], [ui.cache, total.cache]] as const) {
    if (values.length !== 1 || Number(values[0].replace(/\D/g, '')) !== expected) return false;
  }
  const chart = new Map<string, { label: string; tokens: number; date: number }>();
  for (const entry of filtered) {
    const date = new Date(entry.timestamp);
    const label = group === 'model' ? entry.model || 'Unknown' : new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone }).format(date);
    const current = chart.get(label) ?? { label, tokens: 0, date: date.getTime() };
    current.tokens += entry.totalTokens; chart.set(label, current);
  }
  const groups = [...chart.values()].sort((a, b) => group === 'model' ? b.tokens - a.tokens : a.date - b.date);
  const expectedGroups = group === 'model' ? groups.slice(0, 8) : groups;
  return ui.chartGroups.length === expectedGroups.length && expectedGroups.every((entry, index) => {
    const text = ui.chartGroups.at(index);
    return text?.startsWith(entry.label) && Number(text.slice(entry.label.length).replace(/\D/g, '')) === entry.tokens;
  });
});
