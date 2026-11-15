import { Interaction, notes } from '@serenity-js/core';
import { Clear, Click, Text, Value } from '@serenity-js/web';
import { ApplicationPlugin } from '../abilities/application-plugin.ability.js';
import { UseChat } from '../abilities/use-chat.ability.js';
import { ApplicationDevelopmentListPage } from '../pages/application-plugin-development-list.page.js';
import { ApplicationPluginPage } from '../pages/application-plugin.page.js';
import { ChatPage } from '../pages/chat.page.js';

export const BeginApplicationDevelopmentList = () => Interaction.where('#actor independently reads the real development list and installed catalog before opening the page', async actor => {
  await notes().set('applicationDevelopmentListBaseline', await actor.abilityTo(ApplicationPlugin).beginDevelopmentList()).performAs(actor);
});
export const RefreshApplicationDevelopmentList = () => Interaction.where('#actor clicks the real refresh and observes the same control finish its request', async actor => {
  const refresh = ApplicationDevelopmentListPage.refresh;
  const label = await actor.answer(Text.of(refresh));
  await actor.abilityTo(ApplicationPlugin).observeDevelopmentListRefresh(label, () => Click.on(refresh).performAs(actor));
});
export const ObserveApplicationDevelopmentList = (phase: Parameters<ApplicationPlugin['observeDevelopmentList']>[0]) => Interaction.where(`#actor preserves the ${phase} view and the independently read application inventories`, async actor => {
  const saved = notes<{
    applicationDevelopmentListBaseline: Parameters<ApplicationPlugin['observeDevelopmentList']>[1];
    applicationDevelopmentListView: NonNullable<Parameters<ApplicationPlugin['observeDevelopmentList']>[2]>;
    applicationDevelopmentListStartedAt: number;
  }>();
  const baseline = await actor.answer(saved.get('applicationDevelopmentListBaseline'));
  const ui = phase === 'restored' ? null : await actor.answer(saved.get('applicationDevelopmentListView'));
  const startedAt = phase === 'restored' ? undefined : await actor.answer(saved.get('applicationDevelopmentListStartedAt'));
  await actor.abilityTo(ApplicationPlugin).observeDevelopmentList(phase, baseline, ui, startedAt);
});

export const PrepareApplicationDevelopmentPreview = (version: '1.0.0' | '1.1.0') => Interaction.where(`#actor uploads only the owned development preview version ${version} without installing it`, async actor => {
  const preview = await actor.abilityTo(ApplicationPlugin).prepareDevelopmentPreview(version);
  await notes().set('applicationDevelopmentPreview', preview).performAs(actor);
});
export const ObserveApplicationDevelopmentPreview = (phase: Parameters<ApplicationPlugin['observeDevelopmentPreview']>[0]) => Interaction.where(`#actor verifies the ${phase} iframe against the exact native preview revision`, async actor => {
  const startedAt = await actor.answer(notes<{ applicationDevelopmentPreviewStartedAt: number }>().get('applicationDevelopmentPreviewStartedAt'));
  await actor.abilityTo(ApplicationPlugin).observeDevelopmentPreview(phase, startedAt);
});
export const SubmitIncompleteDevelopmentPackage = () => Interaction.where('#actor submits an incomplete update and verifies the original frame still works after rejection', async actor => {
  const startedAt = await actor.answer(notes<{ applicationDevelopmentPreviewStartedAt: number }>().get('applicationDevelopmentPreviewStartedAt'));
  await actor.abilityTo(ApplicationPlugin).submitIncompleteDevelopmentPackage(startedAt);
});
export const StopApplicationDevelopmentPreview = () => Interaction.where('#actor stops only the development instance created for this preview', actor =>
  actor.abilityTo(ApplicationPlugin).stopDevelopmentPreview(),
);

export const BeginApplicationPluginAuthoring = () => Interaction.where('#actor prepares an owned multiline draft and records the original Chat and application inventories', async actor => {
  const chat = await actor.abilityTo(UseChat).applicationDraftFacts();
  const draft = await actor.abilityTo(ApplicationPlugin).beginAuthoring(chat);
  await notes().set('applicationPluginAuthoring', { draft }).performAs(actor);
});
export const ObserveApplicationPluginDraft = (phase: 'staged' | 'restored') => Interaction.where(`#actor verifies the exact ${phase} draft, unchanged Chat and native application facts`, async actor => {
  const chat = await actor.abilityTo(UseChat).applicationDraftFacts();
  await actor.abilityTo(ApplicationPlugin).observeAuthoring(phase, chat);
});
export const ClearApplicationPluginDraft = () => Interaction.where('#actor clears only the exact owned text in the original Chat selection', async actor => {
  const view = await actor.abilityTo(UseChat).applicationDraftView();
  if (actor.abilityTo(ApplicationPlugin).ownsAuthoringDraft(view)) await Clear.theValueOf(ChatPage.input).performAs(actor);
});

export const BeginApplicationPluginBrowse = () => Interaction.where('#actor binds the real installed application catalog without creating or installing a package', async actor => {
  const query = await actor.answer(Value.of(ApplicationPluginPage.search));
  await notes().set('applicationPluginBrowse', await actor.abilityTo(ApplicationPlugin).beginBrowse(query)).performAs(actor);
});
export const RecordApplicationPluginBrowse = (phase: Parameters<ApplicationPlugin['observeBrowse']>[0]) => Interaction.where(`#actor independently verifies the ${phase} installed application presentation and unchanged catalog`, async actor => {
  const ui = await actor.answer(notes<{ applicationPluginBrowseUi: Parameters<ApplicationPlugin['observeBrowse']>[1] }>().get('applicationPluginBrowseUi'));
  await actor.abilityTo(ApplicationPlugin).observeBrowse(phase, ui);
});
export const FinishApplicationPluginBrowse = () => Interaction.where('#actor confirms browsing did not mutate the exact original installed catalog or revision', actor =>
  actor.abilityTo(ApplicationPlugin).finishBrowse(),
);

export const PrepareApplicationPlugin = (placement: 'page' | 'both' = 'page') => Interaction.where('#actor packs a unique local page-only application using the canonical pack command', async actor => {
  await notes().set('applicationPlugin', await actor.abilityTo(ApplicationPlugin).prepare(placement)).performAs(actor);
});
export const PrepareApplicationPluginUpdate = () => Interaction.where('#actor packs a distinct owned replacement version without changing the installed package', actor =>
  actor.abilityTo(ApplicationPlugin).prepareUpdate(),
);
export const AttachApplicationPlugin = () => Interaction.where('#actor selects only the owned ZIP through the real file upload input', actor =>
  actor.abilityTo(ApplicationPlugin).attach(),
);
export const AttachInvalidApplicationPlugin = () => Interaction.where('#actor selects an owned malformed ZIP through the real plugin upload input', actor =>
  actor.abilityTo(ApplicationPlugin).attachInvalid(),
);
export const RememberApplicationPluginCatalog = () => Interaction.where('#actor remembers the complete settled plugin catalog and revision before a non-mutating journey', actor =>
  actor.abilityTo(ApplicationPlugin).rememberCatalog(),
);
export const ConfirmApplicationPluginCatalogUnchanged = () => Interaction.where('#actor verifies inspection or cancellation left the complete plugin catalog and revision unchanged', async actor => {
  await notes().set('applicationPluginCatalogUnchanged', await actor.abilityTo(ApplicationPlugin).confirmCatalogUnchanged()).performAs(actor);
});
export const ArmApplicationPlugin = (operation: 'import' | 'update' | 'rollback' | 'disable' | 'enable' | 'uninstall') => Interaction.where(`#actor prepares one owned application plugin ${operation} without replay`, actor =>
  actor.abilityTo(ApplicationPlugin).arm(operation),
);
export const ConfirmApplicationPlugin = () => Interaction.where('#actor confirms the UI operation in the exact public owned package record', async actor => {
  await notes().set('applicationPluginState', await actor.abilityTo(ApplicationPlugin).confirm()).performAs(actor);
});
export const UseApplicationPlugin = () => Interaction.where('#actor verifies the real owned iframe and clicks its counter', async actor => {
  await notes().set('applicationPluginSurface', await actor.abilityTo(ApplicationPlugin).verifySurface()).performAs(actor);
});
export const CheckApplicationPluginCleanup = () => Interaction.where('#actor checks confirmed ownership before deciding whether to uninstall', async actor => {
  await notes().set('applicationPluginCleanup', await actor.abilityTo(ApplicationPlugin).needsCleanup()).performAs(actor);
});
export const ReleaseApplicationPlugin = () => Interaction.where('#actor removes only the settled owned ZIP fixture after confirming the original plugin list is restored', actor =>
  actor.abilityTo(ApplicationPlugin).release(),
);
