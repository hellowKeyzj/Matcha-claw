import { test } from '../../fixtures/serenity.js';
import { BrowseApplicationDevelopmentList, CloseApplicationDevelopmentList, ConfirmApplicationDevelopmentListUnchanged, RestoreApplicationDevelopmentWorkspace } from '../../tasks/application-plugin-development-list.task.js';

test('从工作区打开插件开发预览，刷新和关闭重开均显示真实空列表，不改变已安装插件', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(BrowseApplicationDevelopmentList());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [CloseApplicationDevelopmentList(), RestoreApplicationDevelopmentWorkspace(), ConfirmApplicationDevelopmentListUnchanged()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Development preview list failed; original and independent cleanup failures are retained');
});
