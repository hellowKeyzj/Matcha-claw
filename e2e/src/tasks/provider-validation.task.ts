import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Duration, Task, Wait } from '@serenity-js/core';
import { Click, Enter, Navigate, isEnabled, isVisible } from '@serenity-js/web';
import {
  ConfirmProviderValidationAccount, ConfirmProviderValidationCleanup, FindProviderValidationCleanupTarget,
  MarkProviderValidationDeletion, MarkProviderValidationSubmission, ObserveProviderValidationEmptyKey,
  ObserveProviderValidationModel, PrepareProviderValidation, RequireProviderValidationSubmissionSuccess,
} from '../interactions/provider-validation.interaction.js';
import { ProviderValidationPage } from '../pages/provider-validation.page.js';
import {
  ProviderValidationDuplicateWasRejected, ProviderValidationHasCleanupTarget, ProviderValidationInvalidKeyIsVisible,
  ProviderValidationLabel, ProviderValidationModelId, ProviderValidationSubmissionHasSettled,
  ProviderValidationWasPrepared, ProviderValidationWasRestored,
} from '../questions/provider-validation.question.js';
import { EnterChat } from './chat.task.js';

export const StartProviderValidation = () => Task.where('#actor enters Models from Chat and records the public starting state',
  EnterChat(),
  Click.on(ProviderValidationPage.navigation),
  Wait.until(ProviderValidationPage.heading, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(ProviderValidationPage.refresh, isEnabled()),
  PrepareProviderValidation(),
);

const OpenProviderValidationDialog = () => Task.where('#actor opens the provider brand picker in the Models management card',
  Click.on(ProviderValidationPage.add),
  Wait.until(ProviderValidationPage.dialogs.count(), equals(1)),
);

export const OpenProviderValidationCustomForm = () => Task.where('#actor selects the current custom chat-provider form without entering a credential',
  OpenProviderValidationDialog(),
  Click.on(ProviderValidationPage.custom),
  Wait.until(ProviderValidationPage.kind, isVisible()),
  Wait.until(ProviderValidationPage.protocol, isVisible()),
  Wait.until(ProviderValidationPage.apiKey, isVisible()),
);

export const RejectProviderValidationEmptyKey = () => Task.where('#actor submits the empty API key and reads the unchanged public catalogs and routing',
  Click.on(ProviderValidationPage.submit),
  Wait.until(ProviderValidationInvalidKeyIsVisible(), equals(true)),
  ObserveProviderValidationEmptyKey(),
);

export const OpenProviderValidationLocalForm = () => Task.where('#actor selects Ollama and names an independent local account without supplying a key',
  OpenProviderValidationDialog(),
  Click.on(ProviderValidationPage.ollama),
  Wait.until(ProviderValidationPage.baseUrl, isVisible()),
  Enter.theValue(ProviderValidationLabel()).into(ProviderValidationPage.name),
);

export const OpenProviderValidationSavedAccount = () => Task.where('#actor reopens only the confirmed owned account through its Edit button',
  Wait.until(ProviderValidationPage.edit(ProviderValidationLabel()), isEnabled()),
  Click.on(ProviderValidationPage.edit(ProviderValidationLabel())),
  Wait.until(ProviderValidationPage.dialogs.count(), equals(1)),
  Wait.until(ProviderValidationPage.modelInputs.count(), equals(1)),
  Wait.until(ProviderValidationPage.submit, isEnabled()),
);

export const SaveProviderValidationModel = () => Task.where('#actor saves the no-key local account and its explicit Chat model in one unified form submission',
  Wait.until(ProviderValidationPage.addModel, isEnabled()),
  Click.on(ProviderValidationPage.addModel),
  Enter.theValue(ProviderValidationModelId()).into(ProviderValidationPage.modelInputs.last()),
  Click.on(ProviderValidationPage.lastModelChat),
  MarkProviderValidationSubmission(),
  Click.on(ProviderValidationPage.submit),
  Wait.upTo(Duration.ofSeconds(60)).until(ProviderValidationSubmissionHasSettled(), equals(true)),
  RequireProviderValidationSubmissionSuccess(),
  Wait.until(ProviderValidationPage.dialogs.count(), equals(0)),
  ConfirmProviderValidationAccount(),
  Wait.until(ProviderValidationPage.header(ProviderValidationLabel()), isVisible()),
  ObserveProviderValidationModel(),
);

export const RejectProviderValidationDuplicateModel = () => Task.where('#actor submits a duplicate model draft and reads the still-single committed model',
  Click.on(ProviderValidationPage.addModel),
  Enter.theValue(ProviderValidationModelId()).into(ProviderValidationPage.modelInputs.last()),
  Click.on(ProviderValidationPage.lastModelChat),
  Click.on(ProviderValidationPage.submit),
  Wait.until(ProviderValidationDuplicateWasRejected(), equals(true)),
  ObserveProviderValidationModel(),
);

export const DismissProviderValidationDialog = () => Task.where('#actor closes the unfinished provider form without saving it',
  Check.whether(ProviderValidationPage.dialogs.count(), equals(0)).andIfSo().otherwise(
    Ensure.that(ProviderValidationPage.dialogs.count(), equals(1)),
    Click.on(ProviderValidationPage.cancel),
    Wait.until(ProviderValidationPage.dialogs.count(), equals(0)),
  ),
);

export const DiscardProviderValidationModelDraft = () => Task.where('#actor cancels the duplicate draft and reopens the unchanged single saved model',
  DismissProviderValidationDialog(),
  OpenProviderValidationSavedAccount(),
  ObserveProviderValidationModel(),
);

export const ReloadProviderValidationSavedAccount = () => Task.where('#actor reloads the same Renderer and reopens the persisted owned account without resubmitting it',
  DismissProviderValidationDialog(),
  Navigate.reloadPage(),
  EnterChat(),
  Click.on(ProviderValidationPage.navigation),
  Wait.until(ProviderValidationPage.heading, isVisible()),
  Wait.upTo(Duration.ofSeconds(45)).until(ProviderValidationPage.refresh, isEnabled()),
  OpenProviderValidationSavedAccount(),
  ObserveProviderValidationModel('reloaded-model'),
);

export const DeleteProviderValidationAccount = () => Task.where('#actor removes only this case\'s confirmed UUID and checks exact catalog and routing restoration',
  Check.whether(ProviderValidationWasPrepared(), equals(true)).andIfSo(
    FindProviderValidationCleanupTarget(),
    Check.whether(ProviderValidationHasCleanupTarget(), equals(true)).andIfSo(
      Wait.until(ProviderValidationPage.header(ProviderValidationLabel()), isVisible()),
      Wait.upTo(Duration.ofSeconds(60)).until(ProviderValidationPage.delete(ProviderValidationLabel()), isEnabled()),
      MarkProviderValidationDeletion(),
      Click.on(ProviderValidationPage.delete(ProviderValidationLabel())),
    ),
    ConfirmProviderValidationCleanup(),
    Wait.until(ProviderValidationPage.headers(ProviderValidationLabel()).count(), equals(0)),
    Ensure.that(ProviderValidationWasRestored(), equals(true)),
  ),
);
