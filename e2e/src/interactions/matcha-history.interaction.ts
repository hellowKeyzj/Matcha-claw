import { Interaction, notes } from '@serenity-js/core';
import { Click } from '@serenity-js/web';
import { UseChat } from '../abilities/use-chat.ability.js';
import { UseMatchaHistory } from '../abilities/matcha-history.ability.js';
import { MatchaHistoryPage } from '../pages/matcha-history.page.js';

export const PrepareMatchaHistoryAbility = () => Interaction.where('#actor reads the real ready Matcha default Agent without changing runtime settings', async actor => {
  const preparation = await actor.abilityTo(UseMatchaHistory).prepare();
  await notes<{ matchaHistoryPreparation: typeof preparation }>().set('matchaHistoryPreparation', preparation).performAs(actor);
});

export const RememberMatchaHistoryUi = () => Interaction.where('#actor records the original empty Agent draft, disclosures and native catalogs', async actor => {
  await actor.abilityTo(UseChat).rememberOriginalAgentDraft();
  await notes().set('matchaHistoryUiSaved', true).performAs(actor);
});

export const RestoreMatchaHistoryUi = () => Interaction.where('#actor restores the original empty draft and verifies the unchanged unrelated catalogs and routing', actor =>
  actor.abilityTo(UseChat).restoreOriginalAgentDraft('matcha-history-ui'));

export const ConfirmMatchaHistoryDraftModel = () => Interaction.where('#actor confirms gpt-6-luna in the actual draft and unchanged routing before the only send', actor =>
  actor.abilityTo(UseMatchaHistory).confirmDraftModel());

export const CreateMatchaHistorySession = () => Interaction.where('#actor creates an owned Matcha history session through the current public capability', async actor => {
  const result = await actor.abilityTo(UseMatchaHistory).createSession();
  await notes<{ matchaHistorySession: typeof result }>().set('matchaHistorySession', result).performAs(actor);
});

export const LocateMatchaHistorySession = () => Interaction.where('#actor locates only the confirmed full identity by its current unambiguous native title', async actor => {
  await notes().set('matchaHistorySessionSelector', await actor.abilityTo(UseMatchaHistory).sessionSelector()).performAs(actor);
});

export const PrepareMatchaHistoryUiTurn = () => Interaction.where('#actor records existing public identities and observes native evidence before the only composer send', actor =>
  actor.abilityTo(UseMatchaHistory).prepareUiTurn());

export const CompleteMatchaHistoryTurn = () => Interaction.where('#actor observes the real Matcha run terminal rather than treating its receipt as completion', async actor => {
  const result = await actor.abilityTo(UseMatchaHistory).runRealTurn();
  await notes<{ matchaHistorySession: typeof result.session }>().set('matchaHistorySession', result.session).performAs(actor);
  await notes<{ matchaHistoryTurnCompleted: boolean }>().set('matchaHistoryTurnCompleted', result.completed).performAs(actor);
});

export const CaptureMatchaPublicHistory = () => Interaction.where('#actor reads canonical public history for this exact Matcha identity and run', async actor => {
  const snapshot = await actor.abilityTo(UseMatchaHistory).capturePublicHistory();
  await notes<{ matchaHistorySnapshot: typeof snapshot }>().set('matchaHistorySnapshot', snapshot).performAs(actor);
});

export const RecoverMatchaHistoryAfterNativeRestart = () => Interaction.where('#actor restarts only the native Matcha app-server and checks the same persisted history', async actor => {
  const recovered = await actor.abilityTo(UseMatchaHistory).recoverAfterNativeRestart();
  await notes<{ matchaHistoryRecovered: boolean }>().set('matchaHistoryRecovered', recovered).performAs(actor);
});

export const DeleteMatchaHistorySession = () => Interaction.where('#actor deletes only its confirmed owned session unless the native outcome remains unknown', async actor => {
  const cleanup = await actor.abilityTo(UseMatchaHistory).deleteOwnedSession();
  await notes<{ matchaHistoryCleanup: typeof cleanup }>().set('matchaHistoryCleanup', cleanup).performAs(actor);
});

export const PrepareMatchaSessionRename = () => Interaction.where('#actor reserves one UI rename of the exact completed owned Matcha session', actor =>
  actor.abilityTo(UseMatchaHistory).prepareUiRename());

export const ConfirmMatchaSessionRename = (stage: 'saved' | 'reloaded') => Interaction.where(`#actor verifies the native renamed title and unchanged exact history after ${stage}`, actor =>
  actor.abilityTo(UseMatchaHistory).confirmUiRename(stage));

export const PrepareMatchaSessionUiDeletion = () => Interaction.where('#actor reserves one UI deletion of its reloaded renamed Matcha identity', actor =>
  actor.abilityTo(UseMatchaHistory).prepareUiDeletion());

export const ConfirmMatchaSessionUiDeletion = () => Interaction.where('#actor verifies that the exact UI-deleted Matcha identity left the native catalog', actor =>
  actor.abilityTo(UseMatchaHistory).confirmUiDeletion());

export const CaptureMatchaMarkdown = () => Interaction.where('#actor downloads the actual UI Markdown and compares its user and assistant sections with public history', async actor => {
  const [verified] = await Promise.all([
    actor.abilityTo(UseMatchaHistory).readMarkdownDownload(),
    Click.on(MatchaHistoryPage.exportMarkdown).performAs(actor),
  ]);
  await notes<{ matchaHistoryMarkdownVerified: boolean }>().set('matchaHistoryMarkdownVerified', verified).performAs(actor);
});
