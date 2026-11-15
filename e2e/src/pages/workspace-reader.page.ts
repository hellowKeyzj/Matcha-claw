import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';
import { WorkspaceFilePage } from './workspace-file.page.js';

const title = /^(文件阅读器插件|File reader plugins|ファイルリーダープラグイン|Плагины: Просмотр файлов)$/;
const manager = PageElement.located(By.role('dialog'));
const confirm = manager.element(By.role('region', { name: /^(待确认的插件包|Plugin package to confirm|確認待ちのプラグインパッケージ|Пакет плагина для подтверждения)$/ }));
const importLabel = /^(导入插件|Import plugin|プラグインをインポート|Импортировать плагин)$/;
const uninstallLabel = /^(卸载插件|Uninstall plugin|プラグインをアンインストール|Удалить плагин)$/;

export const WorkspaceReaderPage = {
  manage: PageElement.located(By.css(WorkspaceFilePage.visiblePanelSelector)).element(By.role('button', { name: title })),
  managerTitle: manager.element(By.role('heading', { name: title })),
  managers: PageElement.located(By.css('body')).elements(By.css('[role="dialog"]:has(input[type="file"][accept*=".zip"])')),
  add: manager.element(By.role('button', { name: /^(添加插件|Add plugin|プラグインを追加|Добавить плагин)$/ })),
  importMenu: PageElement.located(By.role('menuitem', { name: importLabel })),
  confirmImport: manager.element(By.role('button', { name: importLabel })),
  confirmUninstall: manager.element(By.role('button', { name: uninstallLabel })),
  packageName: confirm.element(By.role('heading', { level: 2 })),
  packageId: confirm.element(By.css('p.font-mono')),
  detailId: manager.element(By.css('dl > div.col-span-2 dd')),
  detailVersion: manager.element(By.css('dl > div:first-child dd')),
  enabled: manager.element(By.role('switch')),
  more: manager.element(By.xpath('.//h2/parent::div/parent::div/button[@aria-haspopup="menu"]')),
  cancel: manager.element(By.role('button', { name: /^(取消|Cancel|キャンセル|Отмена)$/ })),
  close: manager.element(By.role('button', { name: /^(关闭插件管理|Close plugin manager|プラグイン管理を閉じる|Закрыть управление плагинами)$/ })),
  uninstall: PageElement.located(By.role('menuitem', { name: uninstallLabel })),
  installed: (name: Answerable<string>) => manager.elements(By.role('button', { name, exact: true })),
  openInstalled: (name: Answerable<string>) => manager.element(By.role('button', { name, exact: true })),
};
