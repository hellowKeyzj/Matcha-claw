import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait } from '@serenity-js/core';
import { Clear, Click, Enter, Navigate, Press, isEnabled, isVisible } from '@serenity-js/web';
import { ConfirmSearchSettingsUnchanged, RememberSearchSettings } from '../interactions/search-settings.interaction.js';
import { SearchSettingsPage } from '../pages/search-settings.page.js';
import { SearchDefaultsValidation, SearchDraftIsEnabled, SearchDrawerName, SearchDrawerTimeout, SearchEngineNames, SearchMarkerNames, SearchNoMatchingSources, SearchProxy, SearchProxyValidation, SearchResultCount, SearchRuntimeNames, SearchSettingsBaseline, SearchSettingsBaselineWasSaved, SearchSettingsBusy, SearchSettingsMarker, SearchTimeout } from '../questions/search-settings.question.js';
import { EnterChat } from './chat.task.js';

export const OpenSearchSettings = () => Task.where('#actor opens Web search settings through the normal local application navigation',
  EnterChat(), Click.on(SearchSettingsPage.openSettings), Wait.until(SearchSettingsPage.settings, isVisible()),
  Click.on(SearchSettingsPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(SearchSettingsBusy(), equals(false)),
  Wait.until(SearchSettingsPage.sources, isVisible()),
);
export const RememberSearchSettingsBaseline = () => Task.where('#actor saves the search configuration baseline before editing only a draft',
  RememberSearchSettings(), Ensure.that(SearchSettingsPage.discards.count(), equals(0)),
);
export const ExerciseSearchSourceDraft = () => Task.where('#actor searches an absent source, cancels adding, edits a temporary source draft and discards it',
  Enter.theValue(SearchSettingsMarker()).into(SearchSettingsPage.search),
  Wait.until(SearchSettingsPage.rows.count(), equals(0)), Ensure.that(SearchNoMatchingSources(), equals(true)),
  Click.on(SearchSettingsPage.add), Wait.until(SearchSettingsPage.addForms.count(), equals(1)),
  Ensure.that(SearchSettingsPage.submitDraft.isEnabled(), equals(false)),
  Enter.theValue(SearchSettingsMarker()).into(SearchSettingsPage.exactName), Press.the('Escape'),
  Wait.until(SearchSettingsPage.addForms.count(), equals(0)), Ensure.that(SearchSettingsPage.discards.count(), equals(0)),
  Click.on(SearchSettingsPage.add), Enter.theValue(SearchSettingsMarker()).into(SearchSettingsPage.exactName),
  Click.on(SearchSettingsPage.submitDraft), Wait.until(SearchSettingsPage.addForms.count(), equals(0)),
  Wait.until(SearchEngineNames(), equals(SearchMarkerNames())),
  Ensure.that(SearchDraftIsEnabled(), equals(true)), Wait.until(SearchSettingsPage.discard, isEnabled()),
  Click.on(SearchSettingsPage.configure), Wait.until(SearchSettingsPage.drawers.count(), equals(1)),
  Ensure.that(SearchDrawerName(), equals(SearchSettingsMarker())), Enter.theValue('17').into(SearchSettingsPage.drawerTimeout),
  Click.on(SearchSettingsPage.drawerClose), Wait.until(SearchSettingsPage.drawers.count(), equals(0)),
  Click.on(SearchSettingsPage.configure), Wait.until(SearchSettingsPage.drawers.count(), equals(1)),
  Ensure.that(SearchDrawerTimeout(), equals('')),
  Click.on(SearchSettingsPage.drawerClose), Wait.until(SearchSettingsPage.drawers.count(), equals(0)),
  Click.on(SearchSettingsPage.discard), Wait.until(SearchSettingsPage.discards.count(), equals(0)),
  Wait.until(SearchSettingsPage.rows.count(), equals(0)), Ensure.that(SearchNoMatchingSources(), equals(true)),
  ConfirmSearchSettingsUnchanged(), Clear.theValueOf(SearchSettingsPage.search),
);
const DiscardSearchDraft = () => Task.where('#actor discards invalid input without saving or starting a service',
  Click.on(SearchSettingsPage.discard), Wait.until(SearchSettingsPage.discards.count(), equals(0)),
  Ensure.that(SearchSettingsPage.footerAlerts.count(), equals(0)), ConfirmSearchSettingsUnchanged(),
);
const InvalidSearchNumber = (field: 'results' | 'timeout', value: string) => Task.where(`#actor sees ${field}=${value} rejected by the real draft validation`,
  Check.whether(field, equals('results')).andIfSo(Enter.theValue(value).into(SearchSettingsPage.resultCount))
    .otherwise(Enter.theValue(value).into(SearchSettingsPage.timeout)),
  Wait.until(SearchDefaultsValidation(), equals(true)), Ensure.that(SearchSettingsPage.save.isEnabled(), equals(false)), DiscardSearchDraft(),
);
export const ExerciseSearchSettingsValidation = () => Task.where('#actor browses both peer integrations and checks numeric/proxy validation without submitting',
  Click.on(SearchSettingsPage.runtimes), Wait.until(SearchRuntimeNames(), equals(['OpenClaw', 'matcha-agent'])),
  Click.on(SearchSettingsPage.advanced),
  Ensure.that(SearchResultCount(), equals(SearchSettingsBaseline().config.resultCount.as(value => String(value)))),
  Ensure.that(SearchTimeout(), equals(SearchSettingsBaseline().config.requestTimeoutSeconds.as(value => String(value)))),
  Ensure.that(SearchProxy(), equals(SearchSettingsBaseline().as(baseline => baseline.config.proxyUrl ?? ''))),
  InvalidSearchNumber('results', '0'), InvalidSearchNumber('results', '11'),
  InvalidSearchNumber('timeout', '0'), InvalidSearchNumber('timeout', '121'),
  Enter.theValue('ftp://127.0.0.1:9').into(SearchSettingsPage.proxy), Wait.until(SearchProxyValidation(), equals(true)),
  Ensure.that(SearchSettingsPage.save.isEnabled(), equals(false)), DiscardSearchDraft(),
);
export const ReloadSearchSettings = () => Task.where('#actor reloads the same Renderer and confirms all discarded drafts left canonical configuration untouched',
  Navigate.reloadPage(), OpenSearchSettings(), ConfirmSearchSettingsUnchanged(),
  Ensure.that(SearchSettingsPage.discards.count(), equals(0)),
);
export const RestoreSearchSettingsUi = () => Task.where('#actor closes any source drawer and discards only their local draft before leaving settings',
  Check.whether(SearchSettingsPage.drawers.count(), equals(1)).andIfSo(
    Click.on(SearchSettingsPage.drawerClose), Wait.until(SearchSettingsPage.drawers.count(), equals(0)),
  ),
  Check.whether(SearchSettingsBaselineWasSaved(), equals(true)).andIfSo(
    Check.whether(SearchSettingsPage.discards.count(), equals(1)).andIfSo(DiscardSearchDraft()),
    Navigate.reloadPage(), OpenSearchSettings(), ConfirmSearchSettingsUnchanged(),
  ),
);
