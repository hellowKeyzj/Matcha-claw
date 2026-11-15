import { Interaction, notes } from '@serenity-js/core';
import { UseElectron } from '../abilities/use-electron.ability.js';

async function runtimeSettings(electron: UseElectron): Promise<unknown> {
  const reply = await electron.fetchHostApi({ path: '/api/settings', method: 'GET' });
  if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Public runtime settings are unavailable');
  return reply.data.json;
}
export const RememberAdvancedRuntimeSettings = () => Interaction.where('#actor records unrelated canonical settings without reading tokens or commands', async actor => {
  await notes().set('advancedSettingsRuntime', await runtimeSettings(actor.abilityTo(UseElectron))).performAs(actor);
});
export const ConfirmAdvancedRuntimeSettings = () => Interaction.where('#actor confirms developer-mode and viewer interaction left canonical runtime settings unchanged', async actor => {
  const baseline = await actor.answer(notes<{ advancedSettingsRuntime: unknown }>().get('advancedSettingsRuntime'));
  const current = await runtimeSettings(actor.abilityTo(UseElectron));
  if (JSON.stringify(current) !== JSON.stringify(baseline)) throw new Error('Developer settings interaction changed unrelated canonical runtime settings');
  await notes().set('advancedSettingsUnchanged', true).performAs(actor);
});
