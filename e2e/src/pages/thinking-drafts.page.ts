import { By, PageElement } from '@serenity-js/web';

const dialog = PageElement.located(By.role('dialog', { name: /^(切换当前 Agent 模型|Switch model for this chat|モデルを切り替え|Переключить модель)$/ }));

export const ThinkingDraftsPage = {
  slider: dialog.element(By.role('slider', { name: /^(思考强度|Thinking effort|思考強度|Глубина размышления)$/ })),
  sliders: dialog.elements(By.css('input[type="range"]')),
};
