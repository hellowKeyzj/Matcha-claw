import { notes } from '@serenity-js/core';
import { Text } from '@serenity-js/web';
import { SlashSkillsPage } from '../pages/slash-skills.page.js';

type SlashNotes = { slashSkillsTarget: { id: string; name: string; text: string; noMatch: string }; slashSkillsOpened: boolean; slashSkillsSidebarVisible: boolean };
export const SlashSkillsWereSaved = () => notes<SlashNotes>().has('slashSkillsTarget');
export const SlashSkillsWereOpened = () => notes<SlashNotes>().has('slashSkillsOpened');
export const SlashSkillsSidebarWasVisible = () => notes<SlashNotes>().get('slashSkillsSidebarVisible');
export const SlashSkillsTarget = () => notes<SlashNotes>().get('slashSkillsTarget');
export const SlashSkillId = () => SlashSkillsTarget().as(target => target.id);
export const SlashSkillNoMatch = () => SlashSkillsTarget().as(target => target.noMatch);
export const SlashSkillSearchText = () => SlashSkillsTarget().as(target => `/${target.id.toUpperCase()}`);
export const SlashSkillSelectedText = () => SlashSkillsTarget().as(target => `${target.text} `);
export const SlashSkillQueryText = (uppercase: boolean) => SlashSkillsTarget().as(target => `${target.text} /${uppercase ? target.id.toUpperCase() : target.id}`);
export const SlashSkillOwnedTexts = () => SlashSkillsTarget().as(target => [
  '', '/', `/${target.id.toUpperCase()}`, `/${target.noMatch}`, `${target.text} `,
  `${target.text} /${target.id.toUpperCase()}`, `${target.text} /${target.id}`,
]);
export const SlashSkillRemoveLabel = () => SlashSkillsTarget().as(target => `remove skill ${target.name}`);
export const SlashSkillOption = () => SlashSkillId().as(id => `[role="listbox"] [role="option"]:has(> span:last-child:text-is(${JSON.stringify(`/${id}`)}))`);
export const SlashSkillSelectedId = () => Text.of(SlashSkillsPage.selectedId);
export const SlashSkillEmptyText = () => Text.of(SlashSkillsPage.empty);
