import { Ensure, equals } from '@serenity-js/assertions';
import { test } from '../../fixtures/serenity.js';
import { WikiLibraryUnchanged } from '../../questions/wiki-library.question.js';
import {
  BrowseWikiLibrary, CancelWikiLibraryCreation, OpenWikiLibrary, ReloadWikiLibrary, RestoreWikiLibraryUi,
} from '../../tasks/wiki-library.task.js';
import { EnterChat } from '../../tasks/chat.task.js';

test('Wiki 首页经导航进入，搜索、刷新、新建必填校验与取消及重载不改变资料库登记和当前选择', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(
      OpenWikiLibrary(), BrowseWikiLibrary(), CancelWikiLibraryCreation(), ReloadWikiLibrary(),
      Ensure.that(WikiLibraryUnchanged(), equals(true)),
    );
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [RestoreWikiLibraryUi(), EnterChat()]) {
      try { await actor.attemptsTo(cleanup); }
      catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Wiki library browsing failed; original and cleanup failures are retained');
});
