import { notes } from '@serenity-js/core';
import { CssClasses, Text } from '@serenity-js/web';
import { AppearancePage } from '../pages/appearance.page.js';

type AppearanceNotes = { appearanceBaseline: { theme: 'light' | 'dark' | 'system'; language: 'en' | 'zh' | 'ja' | 'ru' }; appearanceMatches: boolean; appearanceRestored: boolean };
export const AppearanceWasSaved = () => notes<AppearanceNotes>().has('appearanceBaseline');
export const AppearanceBaseline = () => notes<AppearanceNotes>().get('appearanceBaseline');
export const AppearanceMatches = () => notes<AppearanceNotes>().get('appearanceMatches');
export const AppearanceRestored = () => notes<AppearanceNotes>().get('appearanceRestored');
export const AppearanceTitle = () => Text.of(AppearancePage.title);
export const AppearanceLanguageLabel = () => AppearanceBaseline().language.as(language => language === 'en' ? 'English' : language === 'zh' ? '中文' : language === 'ja' ? '日本語' : 'Русский');
export const AppearanceLanguageIsSelected = (label: string) => CssClasses.of(AppearancePage.language(label)).as(classes => classes.includes('bg-[hsl(var(--shell-icon-active))]'));
