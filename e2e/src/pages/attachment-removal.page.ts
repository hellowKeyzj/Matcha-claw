import { By, PageElement } from '@serenity-js/web';

const composer = PageElement.located(By.css('[data-testid="chat-composer"]'));
const body = PageElement.located(By.css('body'));
const preview = body.element(By.role('dialog', { name: 'e2e-attachment.png', exact: true }));

export const AttachmentRemovalPage = {
  attachments: composer.elements(By.css('button[aria-label^="Remove "]')),
  remove: composer.element(By.role('button', { name: 'Remove e2e-attachment.png', exact: true })),
  ownedAttachments: composer.elements(By.role('button', { name: 'Remove e2e-attachment.png', exact: true })),
  dialogs: body.elements(By.role('dialog')),
  previews: body.elements(By.role('dialog', { name: 'e2e-attachment.png', exact: true })),
  title: preview.element(By.role('heading')),
  close: preview.element(By.role('button', { name: /^(关闭预览|Close preview|プレビューを閉じる|Закрыть предпросмотр)$/ })),
  alerts: preview.elements(By.role('alert')),
};
