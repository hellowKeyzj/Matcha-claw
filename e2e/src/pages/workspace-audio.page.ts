import { By, PageElement } from '@serenity-js/web';
import { WorkspaceFilePage } from './workspace-file.page.js';

const panel = PageElement.located(By.css(WorkspaceFilePage.visiblePanelSelector));
const decodeFailure = By.xpath('.//*[@role="status"][normalize-space(.)="预览加载失败：暂时无法预览" or normalize-space(.)="Preview failed to load: Preview unavailable" or normalize-space(.)="プレビューの読み込みに失敗しました: プレビューを利用できません" or normalize-space(.)="Не удалось загрузить предпросмотр: Предпросмотр недоступен"]');

export const WorkspaceAudioPage = {
  playerSelector: `${WorkspaceFilePage.visiblePanelSelector} audio`,
  decodeFailure: panel.element(decodeFailure),
  decodeFailures: panel.elements(decodeFailure),
};
