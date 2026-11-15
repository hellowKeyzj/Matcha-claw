import { Interaction, notes } from '@serenity-js/core';
import { AccessManagement } from '../abilities/access-management.ability.js';

export const PrepareAccessManagement = () => Interaction.where('#actor reads the original public Access, interconnect and network facts without submitting commands', async actor => {
  const baseline = await actor.abilityTo(AccessManagement).prepare();
  await notes().set('accessManagement', baseline).performAs(actor);
});
export const RecordAccessManagement = (phase: string) => Interaction.where(`#actor verifies unchanged native Access facts after ${phase}`, async actor => {
  const ui = await actor.answer(notes().get('accessManagementUi'));
  await actor.abilityTo(AccessManagement).observe(phase, ui);
});
