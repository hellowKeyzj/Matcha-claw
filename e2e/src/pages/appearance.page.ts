import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';

const settings = PageElement.located(By.css('[data-testid="settings-page"]'));
const navigation = settings.element(By.role('navigation'));
const appearance = settings.element(By.role('heading', { level: 3, name: /^(通用|General|Общие)$/ }));
const card = appearance.element(By.xpath('parent::div/parent::div'));

export const AppearancePage = {
  openSettings: PageElement.located(By.css('button[title="Settings"], button[title="设置"], button[title="設定"], button[title="Настройки"]')),
  continueLocally: PageElement.located(By.role('button', { name: /^(本地进入|离线进入|Continue locally|Continue with local features|ローカルで利用|ローカル機能を利用|Продолжить локально|Перейти к локальным функциям)$/ })),
  newChat: PageElement.located(By.role('button', { name: /^(新对话|New Chat|新しいチャット|Новый чат)$/ })),
  settings,
  title: settings.element(By.role('heading', { level: 1 })),
  general: navigation.element(By.role('button', { name: /^(通用|General|Общие)$/ })),
  appearance,
  light: card.element(By.role('button', { name: /^(浅色|Light|ライト|Светлая)$/ })),
  dark: card.element(By.role('button', { name: /^(深色|Dark|ダーク|Тёмная)$/ })),
  system: card.element(By.role('button', { name: /^(跟随系统|System|システム|Системная)$/ })),
  language: (name: Answerable<string>) => card.element(By.role('button', { name, exact: true })),
  uploadAvatar: card.element(By.role('button', { name: /^(上传头像|Upload Avatar|アバターをアップロード)$/ })),
  clearAvatar: card.element(By.role('button', { name: /^(清除头像|Clear Avatar|アバターをクリア)$/ })),
  avatarPreviews: card.elements(By.role('img', { name: /^(用户头像预览|User avatar preview|ユーザーアバタープレビュー)$/ })),
  avatarTypeErrors: PageElement.located(By.xpath('//li[@data-sonner-toast and @data-type="error"]//div[@data-title and (normalize-space(.)="请选择图片文件" or normalize-space(.)="Please choose an image file" or normalize-space(.)="画像ファイルを選択してください")]')),
  avatarDecodeErrors: PageElement.located(By.xpath('//li[@data-sonner-toast and @data-type="error"]//div[@data-title and (starts-with(normalize-space(.), "更新用户头像失败") or starts-with(normalize-space(.), "Failed to update user avatar") or starts-with(normalize-space(.), "ユーザーアバターの更新に失敗しました"))]')),
};
