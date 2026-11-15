import { Ensure, equals } from '@serenity-js/assertions';
import { Interaction, notes } from '@serenity-js/core';
import { Attribute, Click } from '@serenity-js/web';
import { IabBrowserTools } from '../abilities/iab-browser-tools.ability.js';
import { Subagents } from '../abilities/subagents.ability.js';
import { WorkspaceFilePage } from '../pages/workspace-file.page.js';
import { WorkspaceTabsPage } from '../pages/workspace-tabs.page.js';

type LauncherNotes = {
  workspaceLauncherLabel: string;
  workspaceLauncherDirectory: Parameters<Subagents['readWorkspaceLauncherDirectory']>[0];
  workspaceFolderPath: string | null;
  workspaceOpenedAt: number;
};
const saved = () => notes<LauncherNotes>();

export const ReadWorkspaceLauncherChoices = () => Interaction.where('#actor finds the workspace entry in the real desktop menu before dismissing it', async actor => {
  const choices = await actor.abilityTo(IabBrowserTools).readWorkspaceChoices();
  await notes().set('workspaceLauncherChoices', choices).performAs(actor);
  const label = await actor.answer(saved().get('workspaceLauncherLabel'));
  await Ensure.that(choices.items.filter(item => item.label === label).length, equals(1)).performAs(actor);
});

export const ChooseWorkspaceDirectory = () => Interaction.where('#actor selects the workspace entry in the real desktop menu', async actor => {
  await actor.abilityTo(IabBrowserTools).selectWorkspaceChoice(await actor.answer(saved().get('workspaceLauncherLabel')));
});

export const DismissWorkspaceLauncher = () => Interaction.where('#actor dismisses only the workspace launcher menu opened in this journey', async actor => {
  if (await actor.answer(saved().has('workspaceLauncherLabel')) && await actor.answer(Attribute.called('aria-expanded').of(WorkspaceTabsPage.launch)) === 'true') {
    await actor.abilityTo(IabBrowserTools).dismissWorkspaceChoices();
  }
});

export const ReadWorkspaceLauncherDirectory = () => Interaction.where('#actor reads back the exact opened directory from the native workspace', async actor => {
  await actor.abilityTo(Subagents).readWorkspaceLauncherDirectory(await actor.answer(saved().get('workspaceLauncherDirectory')));
});

export const OpenWorkspaceFolderInExplorer = () => Interaction.where('#actor clicks open in file manager and verifies the exact owned root in Explorer', async actor => {
  await actor.abilityTo(Subagents).openWorkspaceFolderInExplorer(await actor.answer(saved().get('workspaceFolderPath')),
    await actor.answer(saved().get('workspaceOpenedAt')), () => Click.on(WorkspaceFilePage.openInFileManager).performAs(actor));
});
