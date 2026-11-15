import { Question, notes } from '@serenity-js/core';
import { Attribute, Text, Value } from '@serenity-js/web';
import { AccountPage } from '../pages/account.page.js';
import { ApplicationPluginPage } from '../pages/application-plugin.page.js';

type PluginNotes = {
  applicationPlugin: { id: string; name: string; digest: string };
  applicationPluginState: { installed: boolean; enabled: boolean };
  applicationPluginSurface: { version: string; clicks: number };
  applicationPluginCleanup: boolean;
  applicationPluginSidebarCollapsed: boolean;
  applicationPluginCatalogUnchanged: boolean;
};
export const ApplicationPluginIdentity = () => notes<PluginNotes>().get('applicationPlugin');
export const ApplicationPluginState = () => notes<PluginNotes>().get('applicationPluginState');
export const ApplicationPluginSurface = () => notes<PluginNotes>().get('applicationPluginSurface');
export const ApplicationPluginCleanupRequired = () => notes<PluginNotes>().get('applicationPluginCleanup');
export const ApplicationPluginCatalogUnchanged = () => notes<PluginNotes>().get('applicationPluginCatalogUnchanged');
export const ApplicationPluginInvalidPackageMessage = () => Text.ofAll(ApplicationPluginPage.errors).as(messages =>
  messages.length === 1 && /ZIP end directory is missing\./.test(messages[0]),
);
export const ApplicationPluginSidebarIsCollapsed = () => AccountPage.expandSidebar.isVisible();
export const ApplicationPluginSidebarWasCollapsed = () => notes<PluginNotes>().get('applicationPluginSidebarCollapsed');
export const ApplicationPluginSidebarWasSaved = () => notes<PluginNotes>().has('applicationPluginSidebarCollapsed');
export const ApplicationPluginReplacementMatches = () => Question.about('the package confirmation names the original and replacement versions', async actor =>
  /^(替换同 ID 插件（v1\.0\.0 → v1\.1\.0），失败保留旧版。|Replaces the plugin with the same ID \(v1\.0\.0 → v1\.1\.0\). The old version is kept if the update fails\.)$/.test(await actor.answer(Text.of(ApplicationPluginPage.replacement))),
);
export const ApplicationPluginRollbackTargetMatches = () => Question.about('the restore confirmation names exactly the retained original version', async actor =>
  /^(将恢复至 v1\.0\.0。|Will restore v1\.0\.0\.)$/.test(await actor.answer(Text.of(ApplicationPluginPage.rollbackTarget))),
);
export const ApplicationPluginBrowseIdentity = () => notes<{ applicationPluginBrowse: { id: string; name: string; queries: { id: string; name: string; description: string; absent: string }; originalQuery: string } }>().get('applicationPluginBrowse');
export const ApplicationPluginBrowseWasPrepared = () => notes().has('applicationPluginBrowse');
export const ApplicationPluginAuthoringWasPrepared = () => notes().has('applicationPluginAuthoring');
export const ApplicationPluginAuthoringDraft = () => notes<{ applicationPluginAuthoring: { draft: string } }>().get('applicationPluginAuthoring').draft;
export const ApplicationPluginBrowseObservation = (detail = false) => Question.about('the current application list, search, detail and keyboard focus without changing them', async actor => {
  const items = [];
  const count = await actor.answer(ApplicationPluginPage.items.count());
  for (let index = 0; index < count; index++) items.push({
    id: await actor.answer(Attribute.called('id').of(ApplicationPluginPage.itemTitle(index))),
    name: await actor.answer(Text.of(ApplicationPluginPage.itemTitle(index))),
    description: await actor.answer(Text.ofAll(ApplicationPluginPage.itemDescription(index))),
    metadata: await actor.answer(Text.ofAll(ApplicationPluginPage.itemMetadata(index))),
    links: await actor.answer(Text.ofAll(ApplicationPluginPage.itemLinks(index))),
  });
  return {
    heading: await actor.answer(Text.of(ApplicationPluginPage.heading)), query: detail ? null : await actor.answer(Value.of(ApplicationPluginPage.search)),
    count: detail ? null : await actor.answer(Text.of(ApplicationPluginPage.installedCount)), items,
    detail: detail ? { name: await actor.answer(Text.of(ApplicationPluginPage.detailName)), id: await actor.answer(Text.of(ApplicationPluginPage.detailId)),
      version: await actor.answer(Text.of(ApplicationPluginPage.detailVersion)), origin: await actor.answer(Text.of(ApplicationPluginPage.detailOrigin)),
      description: await actor.answer(Text.ofAll(ApplicationPluginPage.detailDescription)), enabled: await actor.answer(Attribute.called('aria-checked').of(ApplicationPluginPage.enabled)),
      capabilities: await actor.answer(Text.ofAll(ApplicationPluginPage.detailCapabilities)) } : null,
    noMatches: await actor.answer(ApplicationPluginPage.noMatches.count()), clear: await actor.answer(ApplicationPluginPage.clearSearch.isPresent()) ? 1 : 0,
    focusedNames: await actor.answer(Text.ofAll(ApplicationPluginPage.focusedTitles)), searchFocused: await actor.answer(ApplicationPluginPage.focusedSearch.count()),
    errors: await actor.answer(ApplicationPluginPage.errors.count()), confirmations: await actor.answer(ApplicationPluginPage.confirmations.count()), frames: await actor.answer(ApplicationPluginPage.frames.count()),
  };
});

export const ApplicationPluginDetailMatches = (enabled: boolean, version = '1.0.0') => Question.about('the detail view matches the owned package identity, version and enablement', async actor => {
  const plugin = await actor.answer(ApplicationPluginIdentity());
  return await actor.answer(Text.of(ApplicationPluginPage.detailName)) === plugin.name
    && await actor.answer(Text.of(ApplicationPluginPage.detailId)) === plugin.id
    && await actor.answer(Text.of(ApplicationPluginPage.detailVersion)) === `v${version}`
    && await actor.answer(Attribute.called('aria-checked').of(ApplicationPluginPage.enabled)) === String(enabled);
});
