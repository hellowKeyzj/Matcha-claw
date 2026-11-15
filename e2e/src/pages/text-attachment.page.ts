import type { Answerable } from '@serenity-js/core';
import { By, PageElement } from '@serenity-js/web';

const composer = PageElement.located(By.css('[data-testid="chat-composer"]'));
const remove = (name: Answerable<string>) => composer.element(By.role('button', { name, exact: true }));
const chip = (name: Answerable<string>) => remove(name).element(By.xpath('parent::div'));

export const TextAttachmentPage = {
  remove,
  owned: (name: Answerable<string>) => composer.elements(By.role('button', { name, exact: true })),
  name: (name: Answerable<string>) => chip(name).element(By.css('span.truncate')),
  loading: (name: Answerable<string>) => chip(name).elements(By.css('svg.animate-spin')),
  errors: (name: Answerable<string>) => chip(name).elements(By.css('svg.lucide-circle-alert')),
  previews: composer.elements(By.css('button[aria-label^="Preview "]')),
};
