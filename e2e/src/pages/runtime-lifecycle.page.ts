import { By } from '@serenity-js/web';
import { AdvancedSettingsPage } from './advanced-settings.page.js';

const { settings, openSettings } = AdvancedSettingsPage;
const row = (title: string) => settings.element(By.xpath(`.//*[@role="listitem"][.//span[normalize-space(.)="${title}"]]`));
const hostRow = row('Runtime Host');
const openClawRow = row('OpenClaw');
const matchaRow = row('matcha-agent');
const status = By.xpath('./div[2]/span');
const repairDialog = By.role('dialog', { name: /^(修复 OpenClaw？|Repair OpenClaw\?|OpenClaw を修復しますか？|Восстановить OpenClaw\?)$/ });
const repair = settings.element(repairDialog);

export const RuntimeLifecyclePage = {
  openSettings, settings,
  runtimeStatus: settings.element(By.role('navigation')).element(By.role('button', { name: /^(Runtime Status|运行状态|ランタイム状態)$/ })),
  hostRow,
  hostStatus: hostRow.element(status).describedAs('Runtime Host status in Settings'),
  openClawStatus: openClawRow.element(status).describedAs('OpenClaw status in Settings'),
  matchaStatus: matchaRow.element(status).describedAs('Matcha Agent status in Settings'),
  matchaRefresh: matchaRow.element(By.role('button', { name: /^(刷新|Refresh|更新|Обновить)$/ })),
  openClawRepair: openClawRow.element(By.role('button', { name: /^(修复|Repair|修復|Восстановить)$/ })),
  repairDialogs: settings.elements(repairDialog),
  repairConfirm: repair.element(By.role('button', { name: /^(停止并修复|Stop and repair|停止して修復|Остановить и восстановить)$/ })),
  repairCancel: repair.element(By.role('button', { name: /^(取消|Cancel|キャンセル|Отмена)$/ })),
};
