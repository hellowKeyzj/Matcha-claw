import { Interaction, notes } from '@serenity-js/core';
import { Text } from '@serenity-js/web';
import { ProviderValidation } from '../abilities/provider-validation.ability.js';
import { ProviderValidationPage } from '../pages/provider-validation.page.js';

export const PrepareProviderValidation = () => Interaction.where('#actor records public provider facts and allocates unique resource names', async actor => {
  const prepared = await actor.abilityTo(ProviderValidation).prepare();
  await notes().set('providerValidationLabel', prepared.label).performAs(actor);
  await notes().set('providerValidationModelId', prepared.modelId).performAs(actor);
  await notes().set('providerValidationPublicFieldsOnly', prepared.publicFieldsOnly).performAs(actor);
});

export const ObserveProviderValidationEmptyKey = () => Interaction.where('#actor reads the public catalogs and routing after empty-key rejection', async actor => {
  const state = await actor.abilityTo(ProviderValidation).observeEmptyKeyRejection();
  await notes().set('providerValidationEmptyKey', state).performAs(actor);
});

export const MarkProviderValidationSubmission = () => Interaction.where('#actor arms the single combined account and model UI submission', async actor => {
  await actor.abilityTo(ProviderValidation).markSubmitted();
});

export const RequireProviderValidationSubmissionSuccess = () => Interaction.where('#actor retains any unified form rejection instead of retrying the write', async actor => {
  if (await actor.answer(ProviderValidationPage.formErrors.count()) !== 0) {
    throw new Error(`The local provider account/model form was not saved: ${await actor.answer(Text.of(ProviderValidationPage.invalidKey))}`);
  }
  if (await actor.answer(ProviderValidationPage.dialogs.count()) !== 0) throw new Error('The provider form did not close after its single submission');
});

export const MarkProviderValidationDeletion = () => Interaction.where('#actor records the single deletion of the confirmed provider UUID', async actor => {
  await actor.abilityTo(ProviderValidation).markDeletionSubmitted();
});

export const ConfirmProviderValidationAccount = () => Interaction.where('#actor confirms both owned mutation receipts, the public local account and absent stored key', async actor => {
  const account = await actor.abilityTo(ProviderValidation).confirmAccount();
  await notes().set('providerValidationAccount', account).performAs(actor);
});

export const ObserveProviderValidationModel = (phase = 'committed-model') => Interaction.where(`#actor reads the committed model catalog after ${phase} without changing routing`, async actor => {
  const model = await actor.abilityTo(ProviderValidation).observeModel(phase);
  await notes().set('providerValidationModel', model).performAs(actor);
});

export const FindProviderValidationCleanupTarget = () => Interaction.where('#actor reconciles the same submission before binding cleanup to its owned UUID', async actor => {
  const present = await actor.abilityTo(ProviderValidation).findCleanupTarget();
  await notes().set('providerValidationCleanupTarget', present).performAs(actor);
});

export const ConfirmProviderValidationCleanup = () => Interaction.where('#actor confirms the deletion receipt and exact account, model and routing restoration', async actor => {
  const restored = await actor.abilityTo(ProviderValidation).confirmRestored();
  await notes().set('providerValidationRestored', restored).performAs(actor);
});
