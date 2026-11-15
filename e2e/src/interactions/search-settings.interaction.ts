import { Interaction, notes } from '@serenity-js/core';
import { UseElectron } from '../abilities/use-electron.ability.js';

type SearchFacts = { revision: number; appliedRevision: number | null; config: Record<string, unknown>; settings: unknown };
async function read(electron: UseElectron, path: string): Promise<Record<string, unknown>> {
  const reply = await electron.fetchHostApi({ path, method: 'GET' });
  if (!reply.ok || !reply.data.ok || reply.data.status !== 200 || !reply.data.json || typeof reply.data.json !== 'object') {
    throw new Error(`Search settings public read failed: ${path}`);
  }
  return reply.data.json as Record<string, unknown>;
}
async function facts(electron: UseElectron): Promise<SearchFacts> {
  const snapshot = await read(electron, '/api/search');
  if (!Number.isSafeInteger(snapshot.revision) || !(snapshot.appliedRevision === null || Number.isSafeInteger(snapshot.appliedRevision))
    || !snapshot.config || typeof snapshot.config !== 'object' || !Array.isArray(snapshot.engines)) throw new Error('Public search snapshot is invalid');
  const config = snapshot.config as Record<string, unknown>;
  if (!Array.isArray(config.engines) || !Array.isArray(config.runtimes) || typeof config.resultCount !== 'number'
    || typeof config.requestTimeoutSeconds !== 'number' || !(config.proxyUrl === null || typeof config.proxyUrl === 'string')) throw new Error('Public search config is invalid');
  return { revision: Number(snapshot.revision), appliedRevision: snapshot.appliedRevision as number | null, config, settings: await read(electron, '/api/settings') };
}
export const RememberSearchSettings = () => Interaction.where('#actor records canonical search config, revisions and unrelated runtime settings without writing them', async actor => {
  const baseline = await facts(actor.abilityTo(UseElectron));
  const marker = `e2e-search-draft-${Date.now()}`;
  if (JSON.stringify(baseline.config).includes(marker)) throw new Error('Search draft marker already exists');
  await notes().set('searchSettingsBaseline', baseline).performAs(actor);
  await notes().set('searchSettingsMarker', marker).performAs(actor);
});
export const ConfirmSearchSettingsUnchanged = () => Interaction.where('#actor confirms draft editing, discard and reload changed neither canonical config nor revisions', async actor => {
  const before = await actor.answer(notes<{ searchSettingsBaseline: SearchFacts }>().get('searchSettingsBaseline'));
  const after = await facts(actor.abilityTo(UseElectron));
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Search draft interaction changed canonical config, revisions or unrelated runtime settings');
  await notes().set('searchSettingsUnchanged', true).performAs(actor);
});
