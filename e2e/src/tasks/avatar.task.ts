import { Ensure, equals } from '@serenity-js/assertions';
import { Check, Task, Wait } from '@serenity-js/core';
import { Click, Navigate, isVisible } from '@serenity-js/web';
import { AttachAvatar, ObserveAvatar, PlanAvatarCleanup, RememberAvatar } from '../interactions/avatar.interaction.js';
import { AppearancePage } from '../pages/appearance.page.js';
import { AvatarBaselineWasSaved, AvatarClearIsEnabled, AvatarNeedsCleanup, AvatarPreviewCount } from '../questions/avatar.question.js';
import { EnterChat } from './chat.task.js';

const EnterAvatarSettings = () => Task.where('#actor opens the normal General settings avatar controls',
  EnterChat(), Click.on(AppearancePage.openSettings), Wait.until(AppearancePage.settings, isVisible()),
  Click.on(AppearancePage.general), Wait.until(AppearancePage.uploadAvatar, isVisible()),
);
export const OpenAvatarSettings = () => Task.where('#actor remembers an empty avatar without replacing an existing personal image',
  EnterAvatarSettings(), RememberAvatar(), Ensure.that(AvatarPreviewCount(), equals(0)),
  Ensure.that(AvatarClearIsEnabled(), equals(false)), ObserveAvatar(false),
);
export const RejectInvalidAvatars = () => Task.where('#actor sees non-image and damaged-image errors without storing or previewing either file',
  AttachAvatar('non-image'), Wait.until(AppearancePage.avatarTypeErrors, isVisible()),
  Ensure.that(AvatarPreviewCount(), equals(0)), Ensure.that(AvatarClearIsEnabled(), equals(false)), ObserveAvatar(false),
  AttachAvatar('corrupt'), Wait.until(AppearancePage.avatarDecodeErrors, isVisible()),
  Ensure.that(AvatarPreviewCount(), equals(0)), Ensure.that(AvatarClearIsEnabled(), equals(false)), ObserveAvatar(false),
);
export const UploadAndReloadAvatar = () => Task.where('#actor uploads a wide image and sees its centered 128px square survive a Renderer reload',
  AttachAvatar('valid'), Wait.until(AvatarPreviewCount(), equals(1)), Ensure.that(AvatarClearIsEnabled(), equals(true)), ObserveAvatar(true),
  Navigate.reloadPage(), EnterAvatarSettings(), Ensure.that(AvatarPreviewCount(), equals(1)),
  Ensure.that(AvatarClearIsEnabled(), equals(true)), ObserveAvatar(true),
);
export const ClearAndReloadAvatar = () => Task.where('#actor clears only the confirmed owned avatar and verifies the empty preference after reload',
  PlanAvatarCleanup(), Check.whether(AvatarNeedsCleanup(), equals(true)).andIfSo(Click.on(AppearancePage.clearAvatar)),
  Wait.until(AvatarPreviewCount(), equals(0)), Ensure.that(AvatarClearIsEnabled(), equals(false)), ObserveAvatar(false),
  Navigate.reloadPage(), EnterAvatarSettings(), Ensure.that(AvatarPreviewCount(), equals(0)),
  Ensure.that(AvatarClearIsEnabled(), equals(false)), ObserveAvatar(false),
);
export const RestoreAvatar = () => Task.where('#actor restores only their confirmed avatar change through its normal clear control',
  Check.whether(AvatarBaselineWasSaved(), equals(true)).andIfSo(EnterAvatarSettings(), ClearAndReloadAvatar()),
);
