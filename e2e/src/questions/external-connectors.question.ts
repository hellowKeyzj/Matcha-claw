import { Question, notes } from '@serenity-js/core';
import { Attribute, Selected, Text, Value } from '@serenity-js/web';
import { ExternalConnectorsPage } from '../pages/external-connectors.page.js';

export const ExternalConnectorResource = () => notes<{ externalConnectorResource: { id: string; rejectedId: string; name: string; currentName: string; baseUrl: string; editedName: string; description: string; editedBaseUrl: string } }>().get('externalConnectorResource');
export const ExternalConnectorsHeadingIsVisible = () => ExternalConnectorsPage.heading.isVisible();
export const ExternalConnectorRuntimeWasRemembered = () => notes().has('externalConnectorRuntimeName');
export const ExternalConnectorRuntimeName = () => notes<{ externalConnectorRuntimeName: string }>().get('externalConnectorRuntimeName');
export const ExternalConnectorRuntimeIsAvailable = () => Question.about('the original connector management runtime is available in the UI', async actor =>
  await actor.answer(ExternalConnectorsPage.runtime(ExternalConnectorRuntimeName()).isVisible())
  || await actor.answer(ExternalConnectorsPage.onlyRuntime(ExternalConnectorRuntimeName()).isVisible()),
);
export const ExternalConnectorRuntimeIsSelected = () => Question.about('the original connector management runtime is selected in the UI', async actor =>
  await actor.answer(ExternalConnectorsPage.onlyRuntime(ExternalConnectorRuntimeName()).isPresent())
  || (await actor.answer(ExternalConnectorsPage.runtime(ExternalConnectorRuntimeName()).isPresent())
    && await actor.answer(Attribute.called('aria-checked').of(ExternalConnectorsPage.runtime(ExternalConnectorRuntimeName()))) === 'true'),
);
export const ExternalConnectorsHasSettled = () => Question.about('Connectors has a ready catalog count or an explicit error', async actor =>
  await actor.answer(ExternalConnectorsPage.readyCount.isVisible()) || await actor.answer(ExternalConnectorsPage.errors.count()) > 0,
);
export const ExternalConnectorsIsReady = () => Question.about('Connectors loaded its current scope without hiding an error', async actor =>
  await actor.answer(ExternalConnectorsPage.readyCount.isVisible()) && await actor.answer(ExternalConnectorsPage.errors.count()) === 0,
);
export const ExternalConnectorDialogIsVisible = () => ExternalConnectorsPage.dialog.isVisible();
export const ExternalConnectorRejection = () => Text.of(ExternalConnectorsPage.rejection);
export const ExternalConnectorRejectionIsVisible = () => ExternalConnectorsPage.rejection.isVisible();
export const ExternalConnectorRejectedIsAbsent = () => notes<{ externalConnectorRejectedAbsent: boolean }>().get('externalConnectorRejectedAbsent');
export const ExternalConnectorCardIsVisible = () => ExternalConnectorsPage.card(ExternalConnectorResource().currentName).isVisible();
export const ExternalConnectorId = () => Text.of(ExternalConnectorsPage.idForName(ExternalConnectorResource().currentName));
export const ExternalConnectorName = () => Text.of(ExternalConnectorsPage.nameForName(ExternalConnectorResource().currentName));
export const ExternalConnectorIsEnabled = () => ExternalConnectorsPage.enabled(ExternalConnectorResource().currentName).isVisible();
export const ExternalConnectorNeedsSessionVerification = () => ExternalConnectorsPage.unsupported(ExternalConnectorResource().currentName).isVisible();
export const ExternalConnectorCardText = () => Text.of(ExternalConnectorsPage.card(ExternalConnectorResource().currentName));
export const ExternalConnectorStoreReceipt = () => notes().get('externalConnectorStored');
export const ExternalConnectorProbeReceipt = () => notes().get('externalConnectorProbe');
export const ExternalConnectorRemoveReceipt = () => notes().get('externalConnectorRemoved');
export const ExternalConnectorCleanupIsRequired = () => notes<{ externalConnectorCleanupRequired: boolean }>().get('externalConnectorCleanupRequired');
export const ExternalConnectorDialogCount = () => ExternalConnectorsPage.dialogs.count();
export const ExternalConnectorCardCount = () => ExternalConnectorsPage.names(ExternalConnectorResource().currentName).count();
export const ExternalConnectorUpdateReceipt = () => notes().get('externalConnectorUpdated');
export const ExternalConnectorEditWasCancelled = () => notes<{ externalConnectorEditCancelled: boolean }>().get('externalConnectorEditCancelled');
export const ExternalConnectorSwitchState = () => Attribute.called('aria-checked').of(ExternalConnectorsPage.toggle(ExternalConnectorResource().currentName));
export const ExternalConnectorDescription = () => Text.ofAll(ExternalConnectorsPage.description(ExternalConnectorResource().currentName));
export const ExternalConnectorEditorMatches = (edited: boolean, enabled: boolean) => Question.about('the connector editor preserves identity, exact public fields and private-field defaults', async actor => {
  const resource = await actor.answer(ExternalConnectorResource());
  return await actor.answer(Value.of(ExternalConnectorsPage.editId)) === resource.id
    && !await actor.answer(ExternalConnectorsPage.editId.isEnabled())
    && await actor.answer(Selected.valueOf(ExternalConnectorsPage.editKind)) === 'http'
    && !await actor.answer(ExternalConnectorsPage.editKind.isEnabled())
    && await actor.answer(Value.of(ExternalConnectorsPage.editName)) === (edited ? resource.editedName : resource.name)
    && await actor.answer(Value.of(ExternalConnectorsPage.editDescription)) === (edited ? resource.description : '')
    && await actor.answer(Value.of(ExternalConnectorsPage.editBaseUrl)) === (edited ? resource.editedBaseUrl : resource.baseUrl)
    && await actor.answer(Attribute.called('aria-checked').of(ExternalConnectorsPage.editEnabled)) === String(enabled)
    && await actor.answer(Attribute.called('aria-checked').of(ExternalConnectorsPage.replaceHeaders)) === 'false'
    && !await actor.answer(ExternalConnectorsPage.editHeaders.isEnabled())
    && await actor.answer(Value.of(ExternalConnectorsPage.editHeaders)) === ''
    && await actor.answer(Value.of(ExternalConnectorsPage.editSecretHeaders)) === '';
});
export const ExternalConnectorObservation = () => Question.about('the exact owned connector card and page error collection', async actor => ({
  name: await actor.answer(ExternalConnectorName()), id: await actor.answer(ExternalConnectorId()),
  description: await actor.answer(ExternalConnectorDescription()), enabled: await actor.answer(ExternalConnectorSwitchState()),
  errors: await actor.answer(Text.ofAll(ExternalConnectorsPage.errors)),
}));
