import { equals } from '@serenity-js/assertions';
import { Interaction, Wait, notes } from '@serenity-js/core';
import { Click, CssClasses, Hover, isEnabled } from '@serenity-js/web';
import { Subagents, type MatchaAgentSlot } from '../abilities/subagents.ability.js';
import { ChatModelPage } from '../pages/chat-model.page.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { AnchorWorkspaceFileReads } from './workspace-file.interaction.js';

export const PrepareWorkspaceAgentSwitch = () => Interaction.where('#actor installs two different files at the same relative path in two confirmed managed workspaces', async actor => {
  const { primary, peer } = await actor.abilityTo(Subagents).prepareWorkspaceAgentSwitch();
  await notes().set('workspaceFile', primary).performAs(actor);
  await notes().set('workspaceOtherFile', peer).performAs(actor);
  await AnchorWorkspaceFileReads().performAs(actor);
});

export const SwitchWorkspaceAgentDraft = (slot: MatchaAgentSlot) => Interaction.where(`#actor starts an empty draft from the ${slot} Agent sidebar row`, async actor => {
  const name = await actor.answer(notes<Record<'matchaLifecycle' | 'matchaPeerLifecycle', { name: string }>>().get(slot === 'primary' ? 'matchaLifecycle' : 'matchaPeerLifecycle').name);
  await Hover.over(ChatModelPage.agent('Matcha Agent', name)).performAs(actor);
  await Wait.until(ChatModelPage.newDraft('Matcha Agent', name), isEnabled()).performAs(actor);
  await Click.on(ChatModelPage.newDraft('Matcha Agent', name)).performAs(actor);
  await Wait.until(CssClasses.of(ChatModelPage.agentState('Matcha Agent', name)).as(classes => classes.includes('bg-secondary/50')), equals(true)).performAs(actor);
});

type SwitchNotes = { workspaceAgentSwitchAt: number; workspaceAgentSwitchPath: string | null; workspaceAgentSwitchTab: string };

export const ObserveWorkspaceAgentSwitch = (phase: Parameters<Subagents['observeWorkspaceAgentSwitch']>[0]) => Interaction.where(`#actor records the real directory and preview at ${phase}`, async actor => {
  const saved = notes<SwitchNotes>();
  await actor.abilityTo(Subagents).observeWorkspaceAgentSwitch(phase, {
    directory: WorkspaceFilePage.workspaceDirectorySelector,
    preview: await actor.answer(saved.get('workspaceAgentSwitchTab')),
    text: WorkspaceFilePage.textPreviewSelector,
  }, await actor.answer(saved.get('workspaceAgentSwitchAt')), await actor.answer(saved.get('workspaceAgentSwitchPath')));
});
