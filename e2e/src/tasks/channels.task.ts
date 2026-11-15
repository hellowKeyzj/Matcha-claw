import { Check, Duration, Task, Wait, notes } from '@serenity-js/core';
import { Ensure, equals } from '@serenity-js/assertions';
import { Click, Enter, TakeScreenshot, Text, Value } from '@serenity-js/web';
import {
  ConfirmChannelsDraftUnchanged, ObserveChannelBindingAgents, ObserveChannelsDraftInventory, ObserveChannelsPublicState,
  ObserveChannelsRejections, PrepareChannelsAddDraft,
} from '../interactions/channels.interaction.js';
import { ChannelsPage } from '../pages/channels.page.js';
import { ChannelsConfiguredCount, ChannelsDisplayedCount, ChannelsIsVisible, ChannelsRuntime } from '../questions/channels.question.js';
import { EnterChat } from './chat.task.js';

export const EnterChannels = () => Task.where('#actor reaches Channels through the ordinary sidebar without changing its runtime or accounts',
  EnterChat(),
  Click.on(ChannelsPage.navigation),
  Wait.upTo(Duration.ofSeconds(45)).until(ChannelsIsVisible(), equals(true)),
  notes<{ channelsRuntime: 'openclaw' | 'matcha-agent' }>().set('channelsRuntime', ChannelsRuntime()),
);

export const ReadChannelsPublicState = () => Task.where('#actor observes the real public Channels DTOs',
  ObserveChannelsPublicState(),
);

export const MatchChannelsSummary = () => Task.where('#actor waits for the UI count to match the ready public snapshot',
  Wait.upTo(Duration.ofSeconds(45)).until(ChannelsDisplayedCount(), equals(ChannelsConfiguredCount())),
  Ensure.that(ChannelsIsVisible(), equals(true)),
);

export const ReadChannelsRejections = () => Task.where('#actor observes strict invalid-status, unavailable-scope and invalid-control errors separately',
  ObserveChannelsRejections(),
);

export const LeaveChannels = () => Task.where('#actor returns to local Chat without changing channel configuration',
  EnterChat(),
);

const notesForDraft = () => notes<{
  channelsRuntime: 'openclaw' | 'matcha-agent';
  channelsDraftBaseline: { marker: string };
  channelsDraftRestore: boolean;
}>();
const openClawNames = ['WeChat', 'QQ Bot', 'DingTalk', 'WeCom', 'Feishu / Lark'];
const ChooseChannelRuntime = (runtime: 'openclaw' | 'matcha-agent') => Task.where(`#actor views the real ${runtime} channel setup`,
  Check.whether(ChannelsRuntime(), equals(runtime)).andIfSo().otherwise(Click.on(ChannelsPage.runtime(runtime))),
  Wait.upTo(Duration.ofSeconds(45)).until(ChannelsRuntime(), equals(runtime)),
  Wait.upTo(Duration.ofSeconds(45)).until(ChannelsIsVisible(), equals(true)),
);
const CheckBindingButtons = (save: boolean, login: boolean) => Task.where(`#actor checks binding save=${save} and login=${login}`,
  Ensure.that(ChannelsPage.bindingSave.isEnabled(), equals(save)), Ensure.that(ChannelsPage.bindingLogin.isEnabled(), equals(login)),
);

export const ExerciseChannelAddDrafts = () => Task.where('#actor browses OpenClaw channel types and cancels a local Matcha Weixin binding draft',
  EnterChannels(), PrepareChannelsAddDraft(), notesForDraft().set('channelsDraftRestore', true),
  ChooseChannelRuntime('openclaw'), ObserveChannelsDraftInventory('openclaw', 'before'),
  Ensure.that(Text.ofAll(ChannelsPage.availableNames), equals(openClawNames)),
  Ensure.that(ChannelsPage.catalogTitles.count(), equals(0)), Click.on(ChannelsPage.add), Wait.until(ChannelsPage.catalogTitles.count(), equals(1)),
  Ensure.that(Text.ofAll(ChannelsPage.catalogNames), equals(openClawNames)), TakeScreenshot.of('OpenClaw offers exactly five channel types'),
  Click.on(ChannelsPage.catalogClose), Wait.until(ChannelsPage.catalogTitles.count(), equals(0)), ObserveChannelsDraftInventory('openclaw', 'after'),
  ChooseChannelRuntime('matcha-agent'), ObserveChannelsDraftInventory('matcha-agent', 'before'),
  Ensure.that(Text.ofAll(ChannelsPage.availableNames), equals(['WeChat (Matcha Agent)'])),
  Ensure.that(ChannelsPage.bindingTitles.count(), equals(0)), Click.on(ChannelsPage.add), Wait.until(ChannelsPage.bindingTitles.count(), equals(1)),
  Ensure.that(ChannelsPage.catalogTitles.count(), equals(0)), ObserveChannelBindingAgents(),
  Ensure.that(Value.of(ChannelsPage.bindingId), equals('')), Ensure.that(Value.of(ChannelsPage.bindingSession), equals('')),
  Ensure.that(ChannelsPage.bindingEnabled.isSelected(), equals(true)), CheckBindingButtons(false, false),
  Enter.theValue(notesForDraft().get('channelsDraftBaseline').marker).into(ChannelsPage.bindingId), CheckBindingButtons(false, false),
  Click.on(ChannelsPage.bindingEnabled), Ensure.that(ChannelsPage.bindingEnabled.isSelected(), equals(false)), CheckBindingButtons(true, false),
  Click.on(ChannelsPage.bindingEnabled), Ensure.that(ChannelsPage.bindingEnabled.isSelected(), equals(true)), CheckBindingButtons(false, false),
  TakeScreenshot.of('Unsent Matcha Weixin binding draft'),
  Click.on(ChannelsPage.bindingClose), Wait.until(ChannelsPage.bindingTitles.count(), equals(0)),
  Click.on(ChannelsPage.add), Wait.until(ChannelsPage.bindingTitles.count(), equals(1)),
  Ensure.that(Value.of(ChannelsPage.bindingId), equals('')), Ensure.that(Value.of(ChannelsPage.bindingSession), equals('')),
  Ensure.that(ChannelsPage.bindingEnabled.isSelected(), equals(true)), CheckBindingButtons(false, false),
  Click.on(ChannelsPage.bindingClose), Wait.until(ChannelsPage.bindingTitles.count(), equals(0)), ObserveChannelsDraftInventory('matcha-agent', 'after'),
);

export const RestoreChannelAddDrafts = () => Task.where('#actor closes only this scenario channel drafts and restores the original runtime',
  Check.whether(notesForDraft().has('channelsDraftRestore'), equals(true)).andIfSo(
    Check.whether(ChannelsPage.catalogTitles.count(), equals(1)).andIfSo(Click.on(ChannelsPage.catalogClose)),
    Check.whether(ChannelsPage.bindingTitles.count(), equals(1)).andIfSo(Click.on(ChannelsPage.bindingClose)),
    Wait.until(ChannelsPage.catalogTitles.count(), equals(0)), Wait.until(ChannelsPage.bindingTitles.count(), equals(0)),
    Check.whether(notesForDraft().get('channelsRuntime'), equals('openclaw')).andIfSo(ChooseChannelRuntime('openclaw')).otherwise(ChooseChannelRuntime('matcha-agent')),
    Ensure.that(ChannelsRuntime(), equals(notesForDraft().get('channelsRuntime'))),
  ),
);

export const ConfirmChannelAddDraftsRestored = () => Task.where('#actor checks the original native channel audit even after an earlier UI failure',
  Check.whether(notesForDraft().has('channelsDraftBaseline'), equals(true)).andIfSo(ConfirmChannelsDraftUnchanged()),
);
