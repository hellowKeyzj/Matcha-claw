import { Ensure, equals, isGreaterThan } from '@serenity-js/assertions';
import { Check, Duration, List, Log, Question, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, isVisible, Navigate, TakeScreenshot } from '@serenity-js/web';
import {
  ObserveDashboardResponses, PrepareDashboardSessionDetail, PrepareDashboardUsage, ReadDashboardSessionDetail,
  ReadPublicDashboardUsage, ReconcileDashboardUsage, RecordDashboardSessionDetail, RecordDashboardUsage,
  StopDashboardResponseObservation as DetachDashboardResponses,
} from '../interactions/usage-history.interaction.js';
import { EnterChat } from './chat.task.js';
import { UsageHistoryPage } from '../pages/usage-history.page.js';
import {
  DashboardOriginalRuntime, DashboardRuntimeName, DashboardSessionDetailObservation, DashboardUsageHasNoErrors, DashboardUsageHasSettled,
  DashboardUsageMatchesPublicProjection, DashboardUsageObservation, DashboardUsageWasPrepared,
} from '../questions/usage-history.question.js';
import { DashboardDetailIdentity, DashboardDetailIsUnavailable, DashboardUnavailableDetail, SaveDashboardUnavailableDetail } from '../questions/usage-detail-unavailable.question.js';
import { DashboardAllPages } from '../questions/usage-pagination.question.js';

export const StopDashboardResponseObservation = () => Task.where('#actor preserves original page usage responses and releases its debugger observation', DetachDashboardResponses());

const VerifyDashboardUsage = (window: '7d' | '30d' | 'all' = '7d', group: 'model' | 'day' = 'model', page = 1) => Task.where(`#actor verifies exact native usage, coverage and ${window}/${group}/page-${page} presentation`,
  ReconcileDashboardUsage(DashboardUsageMatchesPublicProjection(window, group, page), DashboardUsageObservation(), { window, group, page }),
  notes().set('usageHistoryUi', DashboardUsageObservation()), RecordDashboardUsage(),
);
export const OpenDashboardUsage = () => Task.where('#actor opens Dashboard through the UI and reads its selected runtime public usage projection',
  EnterChat(), Navigate.reloadPage(), EnterChat(), ObserveDashboardResponses(),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.navigation, isVisible()), Click.on(UsageHistoryPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.heading, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(DashboardUsageHasSettled(), equals(true)),
  Ensure.that(DashboardUsageHasNoErrors(), equals(true)),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.selectedRuntime, isVisible()),
  PrepareDashboardUsage(), ReadPublicDashboardUsage(), VerifyDashboardUsage(),
);
const SelectDashboardRuntime = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor selects the real ${runtime} Dashboard endpoint`,
  Click.on(UsageHistoryPage.runtime(DashboardRuntimeName(runtime))),
  Wait.until(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime), equals(DashboardRuntimeName(runtime))),
  ReadPublicDashboardUsage(), VerifyDashboardUsage(),
);
const BrowseDashboardFilters = () => Task.where('#actor changes returned-record filters, grouping and available pagination without requesting new model usage',
  Check.whether(UsageHistoryPage.records.count(), equals(1)).andIfSo(
    Click.on(UsageHistoryPage.allTime), VerifyDashboardUsage('all'),
    Check.whether(UsageHistoryPage.pagination.count(), equals(1)).andIfSo(
      Check.whether(UsageHistoryPage.next.isEnabled(), equals(true)).andIfSo(
        Click.on(UsageHistoryPage.next), VerifyDashboardUsage('all', 'model', 2),
        Click.on(UsageHistoryPage.previous), VerifyDashboardUsage('all'),
      ),
    ),
    Click.on(UsageHistoryPage.byTime), VerifyDashboardUsage('all', 'day'),
    Click.on(UsageHistoryPage.thirtyDays), VerifyDashboardUsage('30d', 'day'),
    Click.on(UsageHistoryPage.byModel), VerifyDashboardUsage('30d'),
    Click.on(UsageHistoryPage.sevenDays), VerifyDashboardUsage(),
  ),
);
export const BrowsePeerDashboardUsage = () => Task.where('#actor verifies both peer usage contracts and returns without mixed runtime data',
  SelectDashboardRuntime('openclaw'), BrowseDashboardFilters(),
  SelectDashboardRuntime('matcha-agent'), BrowseDashboardFilters(),
  SelectDashboardRuntime('openclaw'),
);
export const BrowseDashboardPagination = () => Task.where('#actor verifies every real OpenClaw page and resets pagination through the ordinary controls',
  SelectDashboardRuntime('openclaw'), Click.on(UsageHistoryPage.allTime), VerifyDashboardUsage('all'),
  Ensure.that(DashboardAllPages().as(pages => pages.length), isGreaterThan(2)),
  List.of(DashboardAllPages().as(pages => pages.slice(1))).forEach(async ({ actor, item }) => {
    await actor.attemptsTo(Click.on(UsageHistoryPage.next), VerifyDashboardUsage('all', 'model', item));
  }),
  Ensure.that(UsageHistoryPage.next.isEnabled(), equals(false)), TakeScreenshot.of('Dashboard final OpenClaw usage page'),
  List.of(DashboardAllPages().as(pages => pages.slice(0, -1).reverse())).forEach(async ({ actor, item }) => {
    await actor.attemptsTo(Click.on(UsageHistoryPage.previous), VerifyDashboardUsage('all', 'model', item));
  }),
  Ensure.that(UsageHistoryPage.previous.isEnabled(), equals(false)),
  Click.on(UsageHistoryPage.next), VerifyDashboardUsage('all', 'model', 2),
  Click.on(UsageHistoryPage.byTime), VerifyDashboardUsage('all', 'day'),
  Click.on(UsageHistoryPage.next), VerifyDashboardUsage('all', 'day', 2),
  Click.on(UsageHistoryPage.thirtyDays), VerifyDashboardUsage('30d', 'day'),
  Click.on(UsageHistoryPage.allTime), Click.on(UsageHistoryPage.byModel), VerifyDashboardUsage('all'),
  Click.on(UsageHistoryPage.next), VerifyDashboardUsage('all', 'model', 2),
  Click.on(UsageHistoryPage.runtime(DashboardRuntimeName('matcha-agent'))),
  Wait.until(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime), equals(DashboardRuntimeName('matcha-agent'))),
  VerifyDashboardUsage('all'),
  Click.on(UsageHistoryPage.runtime(DashboardRuntimeName('openclaw'))),
  Wait.until(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime), equals(DashboardRuntimeName('openclaw'))),
  VerifyDashboardUsage('all'),
  Click.on(UsageHistoryPage.byTime), VerifyDashboardUsage('all', 'day'),
  Click.on(UsageHistoryPage.thirtyDays), VerifyDashboardUsage('30d', 'day'),
  Click.on(UsageHistoryPage.byModel), VerifyDashboardUsage('30d'),
  Click.on(UsageHistoryPage.sevenDays), VerifyDashboardUsage(),
);
const RecordSessionDetail = (phase: 'opened' | 'reopened' | 'collapsed', index = 0) => Task.where(`#actor records the ${phase} exact session timeseries`,
  notes().set('usageDetailUi', DashboardSessionDetailObservation(index)), RecordDashboardSessionDetail(phase),
);
const BrowseSessionDetail = () => Task.where('#actor opens, closes and reopens the first real returned session without leaving its runtime',
  Click.on(UsageHistoryPage.allTime), VerifyDashboardUsage('all'), PrepareDashboardSessionDetail(0),
  Ensure.that(UsageHistoryPage.detailButtons.count(), equals(0)), Click.on(UsageHistoryPage.detailToggle(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.detailLoading.count(), equals(0)),
  Ensure.that(UsageHistoryPage.detailErrors.count(), equals(0)), ReadDashboardSessionDetail(), RecordSessionDetail('opened'),
  Click.on(UsageHistoryPage.detailToggle(0)), Wait.until(UsageHistoryPage.detailSections(0).count(), equals(0)), RecordSessionDetail('collapsed'),
  Click.on(UsageHistoryPage.detailToggle(0)), Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.detailLoading.count(), equals(0)), RecordSessionDetail('reopened'),
  Click.on(UsageHistoryPage.detailToggle(0)), Wait.until(UsageHistoryPage.detailButtons.count(), equals(0)),
  Click.on(UsageHistoryPage.sevenDays), VerifyDashboardUsage(),
);
export const BrowsePeerDashboardSessionDetails = () => Task.where('#actor verifies real session timeseries in both peer runtimes and returns without mixed details',
  SelectDashboardRuntime('openclaw'), BrowseSessionDetail(),
  SelectDashboardRuntime('matcha-agent'), BrowseSessionDetail(),
  SelectDashboardRuntime('openclaw'), Ensure.that(UsageHistoryPage.detailButtons.count(), equals(0)),
);

const OpenVerifiedSessionDetail = (index: number) => Task.where(`#actor opens and verifies returned session detail at row ${index + 1}`,
  PrepareDashboardSessionDetail(index), Click.on(UsageHistoryPage.detailToggle(index)),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.detailLoading.count(), equals(0)),
  Ensure.that(UsageHistoryPage.detailErrors.count(), equals(0)), ReadDashboardSessionDetail(), RecordSessionDetail('opened', index),
);
const RecordExpandedSessions = (phase: string, expected: number) => Task.where(`#actor verifies ${phase} has exactly ${expected} visible session details`,
  Ensure.that(UsageHistoryPage.detailButtons.count(), equals(expected)),
  Log.the(Question.fromObject({ usageDetailStage: phase, expanded: UsageHistoryPage.detailButtons.count(), view: DashboardUsageObservation() })),
);
export const BrowseDashboardDetailIsolation = () => Task.where('#actor isolates session details between rows, windows and the two real runtimes',
  SelectDashboardRuntime('matcha-agent'), Click.on(UsageHistoryPage.allTime), VerifyDashboardUsage('all'),
  RecordExpandedSessions('matcha-before-open', 0), OpenVerifiedSessionDetail(0), OpenVerifiedSessionDetail(1),
  Ensure.that(UsageHistoryPage.detailSections(0).count(), equals(0)),
  RecordExpandedSessions('matcha-second-row-only', 1),
  Click.on(UsageHistoryPage.sevenDays), VerifyDashboardUsage(), RecordExpandedSessions('matcha-filtered', 0),
  Click.on(UsageHistoryPage.allTime), VerifyDashboardUsage('all'),
  RecordSessionDetail('reopened', 1), RecordExpandedSessions('matcha-filter-restored', 1),
  Click.on(UsageHistoryPage.runtime(DashboardRuntimeName('openclaw'))),
  Wait.until(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime), equals(DashboardRuntimeName('openclaw'))),
  VerifyDashboardUsage('all'), RecordExpandedSessions('openclaw-before-open', 0), OpenVerifiedSessionDetail(0),
  Click.on(UsageHistoryPage.runtime(DashboardRuntimeName('matcha-agent'))),
  Wait.until(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime), equals(DashboardRuntimeName('matcha-agent'))),
  VerifyDashboardUsage('all'), RecordExpandedSessions('matcha-returned', 0), OpenVerifiedSessionDetail(1),
  Click.on(UsageHistoryPage.detailToggle(1)), Wait.until(UsageHistoryPage.detailButtons.count(), equals(0)),
  RecordSessionDetail('collapsed', 1),
  Click.on(UsageHistoryPage.sevenDays), VerifyDashboardUsage(),
);

const RecordDashboardVisit = (phase: 'before-paging' | 'before-leaving' | 'returned' | 'back-on-first-page') => Task.where(`#actor records the ${phase} Dashboard route and expansion state`,
  Ensure.that(Attribute.called('aria-current').of(UsageHistoryPage.navigation), equals('page')),
  Log.the(Question.fromObject({ usageVisitStage: phase, active: Attribute.called('aria-current').of(UsageHistoryPage.navigation), expanded: UsageHistoryPage.detailButtons.count(), view: DashboardUsageObservation() })),
);
export const RevisitDashboardUsage = () => Task.where('#actor revisits Dashboard from Chat without reloading or changing the management runtime',
  SelectDashboardRuntime('openclaw'), Click.on(UsageHistoryPage.allTime), Click.on(UsageHistoryPage.byTime), VerifyDashboardUsage('all', 'day'),
  OpenVerifiedSessionDetail(0), RecordDashboardVisit('before-paging'),
  Click.on(UsageHistoryPage.next), VerifyDashboardUsage('all', 'day', 2), RecordDashboardVisit('before-leaving'),
  EnterChat(), Ensure.that(Attribute.called('aria-current').of(UsageHistoryPage.navigation).isPresent(), equals(false)),
  Log.the(Question.fromObject({ usageVisitStage: 'chat', at: Question.about('the time after Chat became usable', () => Date.now()), active: Attribute.called('aria-current').of(UsageHistoryPage.navigation).isPresent() })),
  Click.on(UsageHistoryPage.navigation), Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.heading, isVisible()),
  Ensure.that(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime), equals(DashboardRuntimeName('openclaw'))),
  VerifyDashboardUsage('all', 'day', 2), RecordDashboardVisit('returned'),
  TakeScreenshot.of('Dashboard returned on the same second page'),
  Click.on(UsageHistoryPage.previous), VerifyDashboardUsage('all', 'day'),
  Ensure.that(UsageHistoryPage.detailButtons.count(), equals(0)), RecordDashboardVisit('back-on-first-page'),
  Click.on(UsageHistoryPage.detailToggle(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.detailLoading.count(), equals(0)),
  RecordSessionDetail('reopened'),
  Click.on(UsageHistoryPage.detailToggle(0)), Wait.until(UsageHistoryPage.detailButtons.count(), equals(0)),
);

// The dedicated profile retains this real aggregate even though OpenClaw cannot read its transcript (2026-11-24 navigation run1).
const unavailableSessionId = '95e90f7f-2434-4dca-98b6-a45c43c13bb8';
const CheckUnavailableSessionDetail = (phase: 'initial' | 'retry') => Task.where(`#actor observes the ${phase} unavailable detail for the exact old session`,
  Click.on(UsageHistoryPage.detailToggle(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.detailLoading.count(), equals(0)),
  SaveDashboardUnavailableDetail(),
  Log.the(Question.fromObject({ usageUnavailablePhase: phase, identity: DashboardDetailIdentity(), view: DashboardUnavailableDetail() })),
  Ensure.that(DashboardDetailIsUnavailable(unavailableSessionId), equals(true)),
  VerifyDashboardUsage('all', 'model', 2),
);
export const BrowseUnavailableDashboardDetail = () => Task.where('#actor isolates and manually retries the unavailable OpenClaw session without disturbing usage statistics',
  SelectDashboardRuntime('openclaw'), Click.on(UsageHistoryPage.allTime), VerifyDashboardUsage('all'), OpenVerifiedSessionDetail(0),
  Click.on(UsageHistoryPage.next), VerifyDashboardUsage('all', 'model', 2), PrepareDashboardSessionDetail(5),
  Ensure.that(DashboardDetailIdentity(), equals({ sessionId: unavailableSessionId, agentId: 'main' })),
  Ensure.that(UsageHistoryPage.detailButtons.count(), equals(0)),
  CheckUnavailableSessionDetail('initial'), TakeScreenshot.of('One OpenClaw session detail failed while its usage summary remains'),
  Click.on(UsageHistoryPage.detailToggle(0)), Wait.until(UsageHistoryPage.detailSections(0).count(), equals(0)),
  Ensure.that(UsageHistoryPage.detailErrors.count(), equals(0)), CheckUnavailableSessionDetail('retry'),
  Click.on(UsageHistoryPage.previous), VerifyDashboardUsage('all'),
  Ensure.that(UsageHistoryPage.detailErrors.count(), equals(0)), Ensure.that(UsageHistoryPage.detailButtons.count(), equals(0)),
  PrepareDashboardSessionDetail(0), Click.on(UsageHistoryPage.detailToggle(0)),
  Wait.upTo(Duration.ofSeconds(45)).until(UsageHistoryPage.detailLoading.count(), equals(0)),
  ReadDashboardSessionDetail(), RecordSessionDetail('reopened'),
  Click.on(UsageHistoryPage.detailToggle(0)), Wait.until(UsageHistoryPage.detailButtons.count(), equals(0)),
);

export const RestoreDashboardUsage = () => Task.where('#actor restores only the original Dashboard runtime and default filters before returning to Chat',
  Check.whether(DashboardUsageWasPrepared(), equals(true)).andIfSo(
    Check.whether(UsageHistoryPage.heading, isVisible()).andIfSo().otherwise(Click.on(UsageHistoryPage.navigation)),
    Click.on(UsageHistoryPage.runtime(DashboardOriginalRuntime())),
    Wait.until(Attribute.called('aria-label').of(UsageHistoryPage.selectedRuntime), equals(DashboardOriginalRuntime())),
    ReadPublicDashboardUsage(),
    Wait.upTo(Duration.ofSeconds(45)).until(DashboardUsageHasSettled(), equals(true)),
    Check.whether(UsageHistoryPage.records.count(), equals(1)).andIfSo(Click.on(UsageHistoryPage.byModel), Click.on(UsageHistoryPage.sevenDays)),
    VerifyDashboardUsage(),
  ),
);
