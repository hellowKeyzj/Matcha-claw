import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Attribute, Click, Press, Select, isEnabled, isVisible } from '@serenity-js/web';
import { ObserveCallLogClosed, ObserveCallLogDetail, ObserveCallLogList, OpenCallLogDetail, PrepareCallLog, RefreshCallLog } from '../interactions/call-log.interaction.js';
import { CallLogPage } from '../pages/call-log.page.js';
import { CallLogCurrentFilters, CallLogDetail, CallLogOriginalFilters, CallLogOriginalWasSaved } from '../questions/call-log.question.js';
import { EnterChat } from './chat.task.js';

const settled = () => Wait.upTo(Duration.ofSeconds(45)).until(Attribute.called('aria-busy').of(CallLogPage.table), equals('false'));
const observe = (phase: string, module = '', status = '', page = 1) => Task.where(`#actor checks the ${phase} list`,
  settled(), ObserveCallLogList(phase, module, status, page),
);

export const OpenCallLog = () => Task.where('#actor opens Settings and the real Call Log page',
  EnterChat(), Click.on(CallLogPage.openSettings), Wait.until(CallLogPage.settings, isVisible()), Click.on(CallLogPage.navigation),
  Wait.until(CallLogPage.heading, isVisible()), settled(), notes().set('callLogOriginal', CallLogCurrentFilters()), PrepareCallLog(),
);

export const BrowseRecordedCalls = () => Task.where('#actor reads Call Log pages, filters and the exact diagnostic call without any writes',
  Select.value('').from(CallLogPage.moduleFilter), Select.value('').from(CallLogPage.status), observe('all'),
  Ensure.that(CallLogPage.next, isEnabled()), Click.on(CallLogPage.next), observe('page-2', '', '', 2),
  Click.on(CallLogPage.previous), observe('previous'),
  RefreshCallLog(), observe('refresh'),
  Select.value('diagnostics').from(CallLogPage.moduleFilter), observe('module', 'diagnostics'),
  Select.value('succeeded').from(CallLogPage.status), observe('succeeded', 'diagnostics', 'succeeded'),
  OpenCallLogDetail(), Wait.until(CallLogPage.technical, isVisible()),
  Ensure.that(CallLogPage.expandedTechnical.count(), equals(0)), Click.on(CallLogPage.technical),
  notes().set('callLogDetail', CallLogDetail()), ObserveCallLogDetail(),
  Press.the('Escape'), Wait.until(CallLogPage.dialogs.count(), equals(0)), ObserveCallLogClosed(),
  Select.value('waiting').from(CallLogPage.status), observe('empty', 'diagnostics', 'waiting'),
);

export const RestoreCallLogFilters = () => Task.where('#actor closes only the Call Log drawer and restores the initially selected filters',
  Check.whether(CallLogOriginalWasSaved(), equals(true)).andIfSo(
    Check.whether(CallLogPage.dialogs.count(), equals(0)).andIfSo().otherwise(Click.on(CallLogPage.close), Wait.until(CallLogPage.dialogs.count(), equals(0))),
    Select.value(CallLogOriginalFilters().moduleValue).from(CallLogPage.moduleFilter), Select.value(CallLogOriginalFilters().status).from(CallLogPage.status),
    settled(), Ensure.that(CallLogCurrentFilters(), equals(CallLogOriginalFilters())), Ensure.that(CallLogPage.previous.isEnabled(), equals(false)),
  ),
);

export const ReturnFromCallLog = () => Task.where('#actor returns from Settings to the original usable Chat', EnterChat());
