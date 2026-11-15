import { notes } from '@serenity-js/core';
import { CssClasses, Text } from '@serenity-js/web';
import { BrowserSettingsPage } from '../pages/browser-settings.page.js';

type BrowserMode = 'iab' | 'native' | 'relay' | 'off';
type BrowserSettingsNotes = {
  browserSettingsBaseline: { browserMode: BrowserMode };
  browserSettingsMatch: boolean;
  browserSettingsCleanup: 'none' | 'discard' | 'restore';
};
export const BrowserSettingsBaseline = () => notes<BrowserSettingsNotes>().get('browserSettingsBaseline');
export const BrowserSettingsMatch = () => notes<BrowserSettingsNotes>().get('browserSettingsMatch');
export const BrowserSettingsCleanup = () => notes<BrowserSettingsNotes>().get('browserSettingsCleanup');
export const BrowserModeName = (mode: BrowserMode) => mode === 'iab' ? /^(内置浏览器|Built-in browser|内蔵ブラウザ|Встроенный браузер)(?:\s|$)/
  : mode === 'native' ? /^(独立浏览器|Dedicated browser|専用ブラウザ|Отдельный браузер)(?:\s|$)/
    : mode === 'relay' ? /^(Chrome 扩展|Chrome extension|Chrome 拡張機能|Расширение Chrome)(?:\s|$)/
      : /^(关闭|Off|オフ|Выключено)(?:\s|$)/;
export const BrowserModeExplanation = (mode: BrowserMode) => mode === 'iab' ? /^(当前使用内置浏览器|Built-in browser is active|内蔵ブラウザを使用中|Встроенный браузер активен)$/
  : mode === 'native' ? /^(当前使用独立浏览器|Dedicated browser is active|専用ブラウザを使用中|Отдельный браузер активен)$/
    : mode === 'off' ? /^(Agent 浏览器已禁用|Agent browsing is disabled|Agent のブラウザ操作は無効です|Браузер для агента отключён)$/
      : /^(打开 Chrome 扩展管理页面并启用开发者模式|Open Chrome Extensions and enable Developer mode|Chrome 拡張機能ページを開き、デベロッパーモードを有効にする|Откройте страницу расширений Chrome и включите режим разработчика)$/;
export const BrowserModeExplanationMatches = (mode: BrowserMode) => Text.ofAll(BrowserSettingsPage.explanations).as(texts => texts.some(text => BrowserModeExplanation(mode).test(text)));
export const BrowserModeIsSelected = (name: RegExp) => CssClasses.of(BrowserSettingsPage.mode(name)).as(classes => classes.includes('border-primary'));
