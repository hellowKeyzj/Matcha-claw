import { test } from '../../fixtures/serenity.js';
import { EnterChat } from '../../tasks/chat.task.js';
import { ReloadStorageLocations, VerifyStorageLocations } from '../../tasks/storage-locations.task.js';

test('数据位置页面精确显示专用Profile内的四个真实目录，往返与重载后保持一致且不打开外部文件夹', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(VerifyStorageLocations(), EnterChat(), VerifyStorageLocations(), ReloadStorageLocations());
  } catch (error) { failures.push(error); }
  finally {
    try { await actor.attemptsTo(EnterChat()); } catch (error) { failures.push(error); }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Storage location verification failed; navigation cleanup failure is retained');
});
