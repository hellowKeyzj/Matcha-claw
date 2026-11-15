import { test } from '../../fixtures/serenity.js';
import { ClearOwnedPeerDraft, EditAndSwitchPeerDrafts, OpenPeerDraftJourney, RestorePeerDraftJourney } from '../../tasks/chat-drafts.task.js';

test('双运行时草稿互不串线，Shift+Enter换行不发送，往返保留各自正文与原生选区，清除后恢复原空草稿', async ({ actor }) => {
  const failures: unknown[] = [];
  try {
    await actor.attemptsTo(OpenPeerDraftJourney(), EditAndSwitchPeerDrafts());
  } catch (error) { failures.push(error); }
  finally {
    for (const cleanup of [ClearOwnedPeerDraft('openclaw'), ClearOwnedPeerDraft('matcha-agent'), RestorePeerDraftJourney()]) {
      try { await actor.attemptsTo(cleanup); } catch (error) { failures.push(error); }
    }
  }
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) throw new AggregateError(failures, 'Peer draft journey failed; original and each cleanup error are retained');
});
