import type { Answerable } from '@serenity-js/core';
import { By, PageElement, PageElements } from '@serenity-js/web';

const summary = (chinese: string, english: string) => PageElements.located(By.xpath(
  `//main//section/div[p[normalize-space()="${chinese}" or normalize-space()="${english}"]]/p[2]`,
));

const rowSelector = '//main//section//button[span[normalize-space()="展开 session 明细" or normalize-space()="收起 session 明细" or normalize-space()="Show session details" or normalize-space()="Hide session details"]]/ancestor::div[contains(concat(" ", normalize-space(@class), " "), " rounded-lg ")][1]';
const row = (index: number) => PageElement.located(By.xpath(`(${rowSelector})[${index + 1}]`));
const detail = (index: number) => row(index).element(By.xpath('./div[3]'));

export const UsageHistoryPage = {
  navigation: PageElement.located(By.css('aside nav a[href="#/dashboard"]')),
  heading: PageElement.located(By.role('heading', { level: 1, name: /^(Token 用量|Token usage|已记录用量|Recorded usage)$/ })),
  selectedRuntime: PageElement.located(By.css('main header [role="radiogroup"] [role="radio"][aria-checked="true"], main header [role="img"][aria-label]')),
  runtime: (name: Answerable<string>) => PageElement.located(By.role('radio', { name, exact: true })),
  empty: PageElement.located(By.xpath('//main//p[normalize-space()="还没有 token 消耗历史" or normalize-space()="No token usage history yet"]')),
  emptyWindow: PageElement.located(By.xpath('//main//p[normalize-space()="当前时间范围内没有 token 消耗历史" or normalize-space()="No token usage history in this time range"]')),
  errors: PageElements.located(By.xpath('//main//p[contains(., "刷新 token 消耗历史失败") or contains(., "Failed to refresh token usage history") or normalize-space()="运行时不可用" or normalize-space()="Runtime unavailable" or normalize-space()="不支持" or normalize-space()="Unsupported" or normalize-space()="尚未就绪" or normalize-space()="Not ready"]')),
  loading: PageElements.located(By.xpath('//main//*[normalize-space()="正在加载 token 消耗历史..." or normalize-space()="Loading token usage history..."]')),
  records: PageElements.located(By.xpath('//main//section/p[starts-with(normalize-space(), "共 ") or contains(., " records")]')),
  pagination: PageElements.located(By.xpath('//main//section//p[starts-with(normalize-space(), "第 ") or starts-with(normalize-space(), "Page ")]')),
  sevenDays: PageElement.located(By.role('button', { name: /^(7 天|7 days)$/ })),
  thirtyDays: PageElement.located(By.role('button', { name: /^(30 天|30 days)$/ })),
  allTime: PageElement.located(By.role('button', { name: /^(全部|All|已返回记录|Returned records)$/ })),
  byModel: PageElement.located(By.role('button', { name: /^(按模型|By model)$/ })),
  byTime: PageElement.located(By.role('button', { name: /^(按时间|By time)$/ })),
  previous: PageElement.located(By.role('button', { name: /^(上一页|Previous)$/ })),
  next: PageElement.located(By.role('button', { name: /^(下一页|Next)$/ })),
  noKnownUsage: PageElements.located(By.xpath('//main//p[normalize-space()="当前筛选下没有已知用量记录" or normalize-space()="No known usage records match this filter"]')),
  noKnownDescription: PageElements.located(By.xpath('//main//p[normalize-space()="尚无可汇总的用量观察，不代表消耗为零。" or normalize-space()="No usage observations can be totaled here. This does not mean zero consumption."]')),
  coverageNotes: PageElements.located(By.css('main [role="note"] p')),
  unknownRows: PageElements.located(By.css('main section[aria-label="用量未知的记录"] > div, main section[aria-label="Records with unknown usage"] > div')),
  chartGroups: PageElements.located(By.xpath('//main//section/div[div/span/span[contains(@class,"bg-sky-500")]]/div[div/span[contains(@class,"truncate")]]')),
  rows: PageElements.located(By.xpath(rowSelector)),
  row,
  detail,
  detailButtons: PageElements.located(By.role('button', { name: /^(收起 session 明细|Hide session details)$/ })),
  detailToggle: (index: number) => row(index).element(By.role('button', { name: /^(展开 session 明细|收起 session 明细|Show session details|Hide session details)$/ })),
  detailSections: (index: number) => row(index).elements(By.xpath('./div[3]')),
  detailPoints: (index: number) => detail(index).elements(By.xpath('./div[contains(concat(" ", normalize-space(@class), " "), " rounded-md ")]')),
  detailPointTimestamp: (index: number, point: number) => detail(index).element(By.xpath(`./div[${point + 1}]/div[1]/span[1]`)),
  detailPointTotal: (index: number, point: number) => detail(index).element(By.xpath(`./div[${point + 1}]/div[1]/span[2]`)),
  detailPointMetrics: (index: number, point: number) => detail(index).elements(By.xpath(`./div[${point + 1}]/div[2]/span`)),
  detailLoading: PageElements.located(By.xpath('//main//div[contains(., "正在加载 session 明细...") or contains(., "Loading session details...")][not(div)]')),
  detailErrors: PageElements.located(By.xpath('//main//div[starts-with(normalize-space(), "加载 session 明细失败") or starts-with(normalize-space(), "Failed to load session details")]')),
  totalTokens: PageElements.located(By.xpath('//main//section/div[p[normalize-space()="总 token" or normalize-space()="total tokens" or normalize-space()="已记录 token" or normalize-space()="Recorded tokens"]]/p[2]')),
  inputTokens: summary('输入', 'Input'),
  outputTokens: summary('输出', 'Output'),
  cacheTokens: summary('缓存', 'Cache'),
};
