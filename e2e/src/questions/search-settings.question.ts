import { notes } from '@serenity-js/core';
import { Attribute, Text, Value } from '@serenity-js/web';
import { SearchSettingsPage } from '../pages/search-settings.page.js';

type SearchSettingsNotes = {
  searchSettingsBaseline: { config: { resultCount: number; requestTimeoutSeconds: number; proxyUrl: string | null } };
  searchSettingsMarker: string;
  searchSettingsUnchanged: boolean;
};
export const SearchSettingsBaseline = () => notes<SearchSettingsNotes>().get('searchSettingsBaseline');
export const SearchSettingsBaselineWasSaved = () => notes<SearchSettingsNotes>().has('searchSettingsBaseline');
export const SearchSettingsMarker = () => notes<SearchSettingsNotes>().get('searchSettingsMarker');
export const SearchSettingsUnchanged = () => notes<SearchSettingsNotes>().get('searchSettingsUnchanged');
export const SearchSettingsBusy = () => Attribute.called('aria-busy').of(SearchSettingsPage.panel).as(value => value === 'true');
export const SearchEngineNames = () => Text.ofAll(SearchSettingsPage.rows);
export const SearchMarkerNames = () => SearchSettingsMarker().as(marker => [marker]);
export const SearchRuntimeNames = () => Text.ofAll(SearchSettingsPage.runtimeNames);
export const SearchDrawerTimeout = () => Value.of(SearchSettingsPage.drawerTimeout);
export const SearchNoMatchingSources = () => Text.of(SearchSettingsPage.noMatches).as(text => /^(没有匹配的搜索源|No matching sources|一致する検索エンジンはありません|Подходящие источники не найдены)$/.test(text));
export const SearchDraftIsEnabled = () => Attribute.called('data-state').of(SearchSettingsPage.rowSwitches.first()).as(value => value === 'checked');
export const SearchDrawerName = () => Text.of(SearchSettingsPage.drawerName);
export const SearchDefaultsValidation = () => Text.ofAll(SearchSettingsPage.footerAlerts).as(texts => texts.some(text => /^(语言码无效，或结果数量不在 1–10、超时不在 1–120 秒范围内。|Use a valid language code, 1–10 results, and a timeout of 1–120 seconds.|有効な言語コード、結果件数 1～10 件、タイムアウト 1～120 秒を指定してください。|Укажите корректный код языка, 1–10 результатов и тайм-аут 1–120 секунд.)$/.test(text)));
export const SearchProxyValidation = () => Text.ofAll(SearchSettingsPage.footerAlerts).as(texts => texts.some(text => /^(请输入 http、https、socks5 或 socks5h 代理端点，不含账号、密码、路径或查询参数。|Enter an http, https, socks5 or socks5h proxy endpoint without credentials, a path or query parameters.|認証情報、パス、クエリを含まない http、https、socks5、socks5h プロキシの接続先を入力してください。|Введите адрес http-, https-, socks5- или socks5h-прокси без учётных данных, пути и параметров запроса.)$/.test(text)));
export const SearchResultCount = () => Value.of(SearchSettingsPage.resultCount);
export const SearchTimeout = () => Value.of(SearchSettingsPage.timeout);
export const SearchProxy = () => Value.of(SearchSettingsPage.proxy);
