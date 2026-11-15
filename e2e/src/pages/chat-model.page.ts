import { By, PageElement } from '@serenity-js/web';

const pane = PageElement.located(By.css('[data-testid="agent-sessions-pane"]'));
const dialog = PageElement.located(By.role('dialog', { name: /^(切换当前 Agent 模型|Switch model for this chat)$/ }));
const agent = (runtime: 'OpenClaw' | 'Matcha Agent', name: string) => pane.element(By.css(`button[aria-controls][title=${JSON.stringify(`${runtime} / ${name}`)}]`));

export const ChatModelPage = {
  picker: PageElement.located(By.css('[data-testid="chat-model-picker"]')),
  agent,
  agentState: (runtime: 'OpenClaw' | 'Matcha Agent', name: string) => agent(runtime, name).element(By.xpath('parent::div')),
  newDraft: (runtime: 'OpenClaw' | 'Matcha Agent', name: string) => agent(runtime, name).element(By.xpath('ancestor::section[1]'))
    .element(By.role('button', { name: /^(与 .+ 新建会话|New session with .+)$/ })),
  dialogs: PageElement.located(By.css('body')).elements(By.role('dialog', { name: /^(切换当前 Agent 模型|Switch model for this chat)$/ })),
  search: dialog.element(By.role('searchbox', { name: /^(搜索模型或服务商|Search models or providers)$/ })),
  options: dialog.elements(By.role('radio')),
  target: dialog.element(By.role('radio', { name: 'personal/gpt-6-luna', exact: true })),
  empty: dialog.element(By.role('status')),
};
