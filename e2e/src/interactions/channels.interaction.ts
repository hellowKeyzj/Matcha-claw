import { Interaction, Log, notes } from '@serenity-js/core';
import { Selected, Text } from '@serenity-js/web';
import { CallLog } from '../abilities/call-log.ability.js';
import { Channels } from '../abilities/channels.ability.js';
import { ChannelsPage } from '../pages/channels.page.js';

export const ObserveChannelsPublicState = () => Interaction.where('#actor reads the selected runtime through the public Channels status and snapshot routes', async actor => {
  const runtime = await actor.answer(notes<{ channelsRuntime: 'openclaw' | 'matcha-agent' }>().get('channelsRuntime'));
  const result = await actor.abilityTo(Channels).readPublicState(runtime);
  await notes<{ channelsPublicState: typeof result }>().set('channelsPublicState', result).performAs(actor);
});

export const ObserveChannelsRejections = () => Interaction.where('#actor submits invalid read-only Channels requests containing a synthetic canary', async actor => {
  const result = await actor.abilityTo(Channels).readRejections();
  await notes<{ channelsRejections: typeof result }>().set('channelsRejections', result).performAs(actor);
});

type DraftBaseline = Awaited<ReturnType<Channels['prepareAddDraft']>>;
const draftNotes = () => notes<{ channelsDraftBaseline: DraftBaseline }>();

export const PrepareChannelsAddDraft = () => Interaction.where('#actor records the native channel audit anchor and the real Matcha Agent roster', async actor => {
  const baseline = await actor.abilityTo(Channels).prepareAddDraft(actor.abilityTo(CallLog));
  await draftNotes().set('channelsDraftBaseline', baseline).performAs(actor);
});

export const ObserveChannelsDraftInventory = (runtime: 'openclaw' | 'matcha-agent', phase: 'before' | 'after') =>
  Interaction.where(`#actor compares the ${runtime} channel inventory ${phase} cancellation with the page count`, async actor => {
    const displayed = await actor.answer(Text.of(ChannelsPage.total));
    await actor.abilityTo(Channels).observeAddDraft(runtime, phase, Number(displayed.trim()));
  });

export const ObserveChannelBindingAgents = () => Interaction.where('#actor verifies the binding form uses exactly the real native Agent choices', async actor => {
  const { agents, defaultAgentId } = await actor.answer(draftNotes().get('channelsDraftBaseline'));
  const names = await actor.answer(Text.ofAll(ChannelsPage.bindingAgents));
  const selected = await actor.answer(Selected.valueOf(ChannelsPage.bindingAgent));
  await Log.the({ phase: 'binding-agents', agents, defaultAgentId, names, selected }).performAs(actor);
  if (selected !== defaultAgentId || JSON.stringify(names) !== JSON.stringify(agents.map(agent => agent.displayName))) {
    throw new Error('Matcha Weixin binding defaults or choices disagree with the real runtime Agent directory');
  }
});

export const ConfirmChannelsDraftUnchanged = () => Interaction.where('#actor verifies no channel login, validation, configuration or other mutation was admitted', async actor => {
  const { anchor } = await actor.answer(draftNotes().get('channelsDraftBaseline'));
  await actor.abilityTo(Channels).confirmAddDraftUnchanged(actor.abilityTo(CallLog), anchor);
});
