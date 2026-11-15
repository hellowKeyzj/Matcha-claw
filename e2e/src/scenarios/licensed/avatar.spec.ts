import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { AvatarMatches } from '../../questions/avatar.question.js';
import { ClearAndReloadAvatar, OpenAvatarSettings, RejectInvalidAvatars, RestoreAvatar, UploadAndReloadAvatar } from '../../tasks/avatar.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('用户头像拒绝无效文件，上传后居中裁为128像素并重载保留，清除后恢复原偏好', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenAvatarSettings(), RejectInvalidAvatars(), UploadAndReloadAvatar(), ClearAndReloadAvatar(),
      Ensure.that(AvatarMatches(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreAvatar(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Avatar journey failed; original and restoration errors are retained');
});
