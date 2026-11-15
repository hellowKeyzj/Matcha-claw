import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Click, Enter, Navigate, Select, isEnabled, isVisible } from '@serenity-js/web';
import {
  ArmExternalConnectorSubmission, ArmExternalConnectorUpdate, BeginConnectorEditCancellation, CheckExternalConnectorCleanup,
  ObserveExternalConnector, ReadCancelledConnectorEdit, ReadConnectorProbe, ReadOriginalExternalConnectorRuntime, ReadRejectedConnectorAbsence,
  ReadRemovedConnector, ReadStoredConnector, ReadUpdatedConnector, ReleaseExternalConnectorEndpoint, RememberExternalConnectorRuntime, ReserveExternalConnector,
} from '../interactions/external-connectors.interaction.js';
import { ExternalConnectorsPage } from '../pages/external-connectors.page.js';
import {
  ExternalConnectorCleanupIsRequired, ExternalConnectorEditorMatches, ExternalConnectorObservation, ExternalConnectorResource,
  ExternalConnectorRuntimeIsAvailable, ExternalConnectorRuntimeIsSelected, ExternalConnectorSwitchState,
  ExternalConnectorRuntimeName, ExternalConnectorRuntimeWasRemembered, ExternalConnectorsHasSettled, ExternalConnectorsIsReady,
} from '../questions/external-connectors.question.js';
import { EnterChat } from './chat.task.js';

export const PrepareExternalConnector = () => Task.where('#actor prepares an exclusive connector without reading profile/configuration', ReserveExternalConnector());

export const OpenExternalConnectors = () => Task.where('#actor opens the current connectors UI from local Chat',
  EnterChat(),
  Click.on(ExternalConnectorsPage.agentNavigation),
  Wait.until(ExternalConnectorsPage.connectorNavigation, isVisible()),
  Check.whether(ExternalConnectorRuntimeWasRemembered(), equals(true)).andIfSo(
    ReadOriginalExternalConnectorRuntime(),
    Wait.upTo(Duration.ofSeconds(45)).until(ExternalConnectorRuntimeIsAvailable(), equals(true)),
    Check.whether(ExternalConnectorsPage.runtime(ExternalConnectorRuntimeName()), isVisible()).andIfSo(
      Click.on(ExternalConnectorsPage.runtime(ExternalConnectorRuntimeName())),
    ),
    Wait.until(ExternalConnectorRuntimeIsSelected(), equals(true)),
    RememberExternalConnectorRuntime(),
  ),
  Click.on(ExternalConnectorsPage.connectorNavigation),
  Wait.until(ExternalConnectorsPage.heading, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(ExternalConnectorsHasSettled(), equals(true)),
  Ensure.that(ExternalConnectorsIsReady(), equals(true)),
  RememberExternalConnectorRuntime(),
  Enter.theValue('').into(ExternalConnectorsPage.search),
  Select.value('all').from(ExternalConnectorsPage.kindFilter),
  Select.value('all').from(ExternalConnectorsPage.statusFilter),
);

const FillOwnedHttpConnector = (rejected: boolean) => Task.where('#actor fills only the reserved secret-free HTTP resource',
  Click.on(ExternalConnectorsPage.add),
  Wait.until(ExternalConnectorsPage.dialog, isVisible()),
  Enter.theValue(rejected ? ExternalConnectorResource().rejectedId : ExternalConnectorResource().id).into(ExternalConnectorsPage.id),
  Select.value('http').from(ExternalConnectorsPage.kind),
  Enter.theValue(ExternalConnectorResource().currentName).into(ExternalConnectorsPage.name),
  Enter.theValue(ExternalConnectorResource().baseUrl).into(ExternalConnectorsPage.baseUrl),
);

export const SubmitRejectedExternalConnector = () => Task.where('#actor submits a non-secret canary under the forbidden Authorization header',
  FillOwnedHttpConnector(true),
  Enter.theValue('Authorization=must-not-cross').into(ExternalConnectorsPage.headers),
  ArmExternalConnectorSubmission('rejection'),
  Click.on(ExternalConnectorsPage.create),
  Wait.until(ExternalConnectorsPage.rejection, isVisible()),
);

export const ConfirmRejectedExternalConnector = () => Task.where('#actor confirms the rejection did not persist and cancels the dialog',
  ReadRejectedConnectorAbsence(),
  Click.on(ExternalConnectorsPage.cancel),
  Wait.until(ExternalConnectorsPage.dialogs.count(), equals(0)),
);

export const SaveExternalConnector = () => Task.where('#actor saves the owned HTTP connector exactly once through Electron and Rust',
  FillOwnedHttpConnector(false),
  ArmExternalConnectorSubmission('upsert'),
  Click.on(ExternalConnectorsPage.create),
  ReadStoredConnector(),
  Wait.until(ExternalConnectorsPage.dialogs.count(), equals(0)),
  Wait.until(ExternalConnectorsPage.card(ExternalConnectorResource().currentName), isVisible()),
);

export const RecordExternalConnector = (phase: string) => Task.where(`#actor verifies the ${phase} owned connector card and native fact`,
  notes().set('externalConnectorObservation', ExternalConnectorObservation()), ObserveExternalConnector(phase),
);

const OpenOwnedConnectorEditor = (edited: boolean, enabled: boolean) => Task.where('#actor opens only the confirmed owned connector editor',
  Ensure.that(ExternalConnectorsPage.dialogs.count(), equals(0)),
  Wait.until(ExternalConnectorsPage.edit(ExternalConnectorResource().currentName), isEnabled()),
  Click.on(ExternalConnectorsPage.edit(ExternalConnectorResource().currentName)),
  Wait.until(ExternalConnectorsPage.dialogs.count(), equals(1)),
  Wait.until(ExternalConnectorsPage.editDialog, isVisible()),
  Ensure.that(ExternalConnectorEditorMatches(edited, enabled), equals(true)),
);

const FillEditedConnector = () => Task.where('#actor changes only the owned connector public name, description and loopback path',
  Enter.theValue(ExternalConnectorResource().editedName).into(ExternalConnectorsPage.editName),
  Enter.theValue(ExternalConnectorResource().description).into(ExternalConnectorsPage.editDescription),
  Enter.theValue(ExternalConnectorResource().editedBaseUrl).into(ExternalConnectorsPage.editBaseUrl),
);

export const CancelExternalConnectorEdit = () => Task.where('#actor cancels unsaved public edits without a native update',
  BeginConnectorEditCancellation(), OpenOwnedConnectorEditor(false, true), FillEditedConnector(),
  Click.on(ExternalConnectorsPage.editCancel), Wait.until(ExternalConnectorsPage.dialogs.count(), equals(0)),
  ReadCancelledConnectorEdit(), RecordExternalConnector('cancelled'),
  OpenOwnedConnectorEditor(false, true), Click.on(ExternalConnectorsPage.editCancel),
  Wait.until(ExternalConnectorsPage.dialogs.count(), equals(0)),
);

export const EditExternalConnector = () => Task.where('#actor saves public edits with the same connector identity and exactly one native update',
  OpenOwnedConnectorEditor(false, true), FillEditedConnector(), ArmExternalConnectorUpdate('edit'),
  Click.on(ExternalConnectorsPage.editSave), ReadUpdatedConnector(),
  Wait.until(ExternalConnectorsPage.dialogs.count(), equals(0)),
  Wait.until(ExternalConnectorsPage.card(ExternalConnectorResource().currentName), isVisible()), RecordExternalConnector('edited'),
);

export const ToggleExternalConnector = (enabled: boolean) => Task.where(`#actor ${enabled ? 'enables' : 'disables'} only the owned connector through its real switch`,
  Wait.until(ExternalConnectorsPage.toggle(ExternalConnectorResource().currentName), isEnabled()),
  Ensure.that(ExternalConnectorSwitchState(), equals(String(!enabled))), ArmExternalConnectorUpdate(enabled ? 'enable' : 'disable'),
  Click.on(ExternalConnectorsPage.toggle(ExternalConnectorResource().currentName)), ReadUpdatedConnector(),
  Wait.until(ExternalConnectorSwitchState(), equals(String(enabled))),
  Wait.until(ExternalConnectorsPage.toggle(ExternalConnectorResource().currentName), isEnabled()),
  RecordExternalConnector(enabled ? 'enabled' : 'disabled'),
);

export const ConfirmExternalConnectorEditor = (enabled: boolean) => Task.where('#actor confirms reloaded public fields and disabled private replacement controls',
  OpenOwnedConnectorEditor(true, enabled), Click.on(ExternalConnectorsPage.editCancel),
  Wait.until(ExternalConnectorsPage.dialogs.count(), equals(0)),
);

export const ReloadExternalConnector = () => Task.where('#actor reloads the real connector UI without repeating the mutation',
  EnterChat(),
  Navigate.reloadPage(),
  OpenExternalConnectors(),
  Wait.until(ExternalConnectorsPage.card(ExternalConnectorResource().currentName), isVisible()),
);

export const ProbeExternalConnector = () => Task.where('#actor requests one UI probe and reads its real terminal observation',
  Wait.until(ExternalConnectorsPage.probe(ExternalConnectorResource().currentName), isEnabled()),
  ArmExternalConnectorSubmission('probe'),
  Click.on(ExternalConnectorsPage.probe(ExternalConnectorResource().currentName)),
  ReadConnectorProbe(),
  Wait.upTo(Duration.ofSeconds(30)).until(ExternalConnectorsPage.unsupported(ExternalConnectorResource().currentName), isVisible()),
);

export const CloseExternalConnectorDialog = () => Task.where('#actor dismisses only this scenario connector form',
  Check.whether(ExternalConnectorsPage.dialogs.count(), equals(0)).andIfSo().otherwise(
    Ensure.that(ExternalConnectorsPage.dialogs.count(), equals(1)), Click.on(ExternalConnectorsPage.closeDialog),
    Wait.until(ExternalConnectorsPage.dialogs.count(), equals(0)),
  ),
);

export const DeleteOwnedExternalConnector = () => Task.where('#actor removes only the confirmed owned connector; unresolved calls are never retried',
  CheckExternalConnectorCleanup(),
  Check.whether(ExternalConnectorCleanupIsRequired(), equals(true)).andIfSo(
    CloseExternalConnectorDialog(),
    Wait.until(ExternalConnectorsPage.remove(ExternalConnectorResource().currentName), isEnabled()),
    ArmExternalConnectorSubmission('remove'),
    Click.on(ExternalConnectorsPage.remove(ExternalConnectorResource().currentName)),
    ReadRemovedConnector(),
    Wait.until(ExternalConnectorsPage.names(ExternalConnectorResource().currentName).count(), equals(0)),
  ),
);

export const ReleaseExternalConnector = () => Task.where('#actor releases the owned loopback endpoint even when business outcome is unresolved', ReleaseExternalConnectorEndpoint());
