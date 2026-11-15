import { Ensure, equals, includes, not } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import {
  ProviderValidationAccountState, ProviderValidationBodyText, ProviderValidationChatIsSelected, ProviderValidationDuplicateWasRejected,
  ProviderValidationEmptyKeyState, ProviderValidationInvalidKeyIsVisible, ProviderValidationKeyCount, ProviderValidationKeyLabelCount,
  ProviderValidationKeyType, ProviderValidationKeyValue, ProviderValidationModelId, ProviderValidationModelState,
  ProviderValidationPublicFieldsOnly, ProviderValidationSavedModelCount, ProviderValidationSavedModelSummary, ProviderValidationSavedModelValue,
} from '../../questions/provider-validation.question.js';
import { EnterChat } from '../../tasks/chat.task.js';
import {
  DeleteProviderValidationAccount, DiscardProviderValidationModelDraft, DismissProviderValidationDialog, OpenProviderValidationCustomForm,
  OpenProviderValidationLocalForm, OpenProviderValidationSavedAccount, RejectProviderValidationDuplicateModel, RejectProviderValidationEmptyKey,
  ReloadProviderValidationSavedAccount, SaveProviderValidationModel, StartProviderValidation,
} from '../../tasks/provider-validation.task.js';

test('模型页自定义聊天提供商拒绝空 API key，密码输入与公开账号 DTO 不泄露凭据', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      StartProviderValidation(),
      Ensure.that(ProviderValidationPublicFieldsOnly(), equals(true)),
      OpenProviderValidationCustomForm(),
      Ensure.that(ProviderValidationKeyType(), equals('password')),
      Ensure.that(ProviderValidationKeyValue(), equals('')),
      RejectProviderValidationEmptyKey(),
      Ensure.that(ProviderValidationInvalidKeyIsVisible(), equals(true)),
      Ensure.that(ProviderValidationKeyLabelCount(), equals(1)),
      Ensure.that(ProviderValidationBodyText(), not(includes('sk-'))),
      Ensure.that(ProviderValidationEmptyKeyState(), equals({ unchanged: true, publicFieldsOnly: true })),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissProviderValidationDialog(), DeleteProviderValidationAccount(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Provider form failed; the original and each independent cleanup failure are retained');
});

test('模型页统一保存免 key Ollama 账号与聊天模型，编辑重开、重复 ID 拒绝、取消与重载保留原值，精确删除自建资源且默认路由不变', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      StartProviderValidation(),
      Ensure.that(ProviderValidationPublicFieldsOnly(), equals(true)),
      OpenProviderValidationLocalForm(),
      Ensure.that(ProviderValidationKeyCount(), equals(0)),
      SaveProviderValidationModel(),
      Ensure.that(ProviderValidationAccountState(), equals({
        provider: 'ollama', authMode: 'local', enabled: true, publicFieldsOnly: true, credentialStatusOnly: true, hasNoStoredKey: true,
      })),
      Ensure.that(ProviderValidationSavedModelSummary(), equals(ProviderValidationModelId())),
      Ensure.that(ProviderValidationModelState(), equals({ count: 1, modelMatches: true, chatOnly: true, otherModelsUnchanged: true })),
      OpenProviderValidationSavedAccount(),
      Ensure.that(ProviderValidationSavedModelCount(), equals(1)),
      Ensure.that(ProviderValidationSavedModelValue(), equals(ProviderValidationModelId())),
      Ensure.that(ProviderValidationChatIsSelected(), equals('true')),
      RejectProviderValidationDuplicateModel(),
      Ensure.that(ProviderValidationDuplicateWasRejected(), equals(true)),
      Ensure.that(ProviderValidationModelState(), equals({ count: 1, modelMatches: true, chatOnly: true, otherModelsUnchanged: true })),
      DiscardProviderValidationModelDraft(),
      Ensure.that(ProviderValidationSavedModelCount(), equals(1)),
      Ensure.that(ProviderValidationSavedModelValue(), equals(ProviderValidationModelId())),
      Ensure.that(ProviderValidationChatIsSelected(), equals('true')),
      ReloadProviderValidationSavedAccount(),
      Ensure.that(ProviderValidationSavedModelCount(), equals(1)),
      Ensure.that(ProviderValidationSavedModelValue(), equals(ProviderValidationModelId())),
      Ensure.that(ProviderValidationChatIsSelected(), equals('true')),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [DismissProviderValidationDialog(), DeleteProviderValidationAccount(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Provider account/model validation failed; the original and each independent cleanup failure are retained');
});
