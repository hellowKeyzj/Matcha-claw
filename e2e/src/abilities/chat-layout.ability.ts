import { Ability } from '@serenity-js/core';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { UseChat } from './use-chat.ability.js';
import { UseElectron } from './use-electron.ability.js';

type ChatFacts = Awaited<ReturnType<UseChat['applicationDraftFacts']>>;
type Layout = { hostWidth: number; mainWidth: number; panelWidth: number; panelOpen: boolean; sessionsVisible: boolean; sidebarPreference: string | null; composerUsable: boolean };

export class ChatLayout extends Ability {
  private baseline?: Layout;
  private preferredWidth = 0;
  private composer?: { matches: () => Promise<boolean>; dispose: () => Promise<void> };
  private observations: { label: string; layout: Layout }[] = [];
  private sessionList?: { before: ChatFacts; max: number; evidence: 'chat-sessions-resize.json' | 'chat-sessions-visibility.json'; observations: { phase: string; view: Awaited<ReturnType<ChatLayout['sessionsWidth']>>; sameComposer?: boolean }[] };

  constructor(private readonly electron: UseElectron) { super(); }

  private async sessionsWidth() {
    return this.electron.page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('[data-testid="chat-workspace-host"]');
      const sessions = document.querySelector<HTMLElement>('#chat-sessions-column');
      const resizer = document.querySelector<HTMLElement>('[data-testid="chat-sessions-resizer"]');
      if (!host || !sessions) throw new Error('Chat and its sessions column are required');
      return {
        at: Date.now(), documentStartedAt: performance.timeOrigin, host: host.clientWidth, column: sessions.getBoundingClientRect().width,
        resizer: resizer?.getBoundingClientRect().width ?? 0,
        main: document.querySelector('[data-testid="chat-stage-backdrop"]')?.parentElement?.getBoundingClientRect().width ?? 0,
        width: resizer?.getAttribute('aria-valuenow') ?? null, min: resizer?.getAttribute('aria-valuemin') ?? null,
        max: resizer?.getAttribute('aria-valuemax') ?? null, focused: resizer !== null && document.activeElement === resizer,
        stored: localStorage.getItem('layout:sidebar-width'), preference: localStorage.getItem('layout:sidebar-visible'),
      };
    });
  }

  async beginSessionsResize(before: ChatFacts): Promise<{ width: number; max: number; reloadWidth: number }> {
    const { view, width, max } = await this.rememberSessionList(before, 'chat-sessions-resize.json');
    if (!this.baseline?.sessionsVisible || max < 232 || Number(view.width) !== width || view.column !== width) {
      throw new Error('Keyboard resizing requires a visible session list with room for the new width');
    }
    return { width, max, reloadWidth: width === 216 ? 232 : 216 };
  }

  async beginSessionsVisibility(before: ChatFacts): Promise<{ visible: boolean }> {
    await this.rememberSessionList(before, 'chat-sessions-visibility.json');
    return { visible: this.baseline!.sessionsVisible };
  }

  private async rememberSessionList(before: ChatFacts, evidence: NonNullable<ChatLayout['sessionList']>['evidence']) {
    await this.remember();
    const view = await this.sessionsWidth();
    const width = Number(view.stored ?? '264');
    const max = Math.min(420, view.host - 366);
    const { composer, messages, selection } = before.ui;
    const sendDisabled = await this.electron.page.locator('[data-chat-control="send"]').isDisabled();
    const draftItems = await this.electron.page.getByTestId('chat-composer').locator(
      'button[aria-label^="Remove "], button[aria-label^="remove skill "], button[aria-label^="移除上下文 "], button[aria-label^="コンテキスト "], button[aria-label^="Удалить контекст "], [role="alert"]',
    ).count();
    const goalMode = await this.electron.page.getByTestId('chat-composer').getByRole('button', {
      name: /^(取消目标模式|Cancel goal mode|目標モードを解除|Отменить режим цели)$/,
    }).count();
    if (this.baseline?.panelOpen || composer !== '' || messages !== 0 || selection.searchOpen
      || selection.selected.length !== 0 || selection.headers.filter(header => header.active).length !== 1
      || selection.headers.some(header => header.expanded !== 'false') || !sendDisabled || draftItems + goalMode !== 0
      || !Number.isInteger(width) || width < 200 || width > max) {
      throw new Error('Reloading the session-list layout requires a closed right workspace and a clean empty Agent draft');
    }
    this.sessionList = { before, max, evidence, observations: [{ phase: 'original', view, sameComposer: true }] };
    return { view, width, max };
  }

  async observeSessionsVisibility(phase: 'collapsed' | 'reloaded-collapsed' | 'reexpanded', visible: boolean): Promise<void> {
    const state = this.sessionList!;
    const original = state.observations[0].view;
    const previous = state.observations.at(-1)!.view;
    const view = await this.sessionsWidth();
    const reloaded = phase === 'reloaded-collapsed';
    if (reloaded) {
      await this.release();
      await this.retainComposer();
    }
    const sameComposer = await this.composer!.matches();
    state.observations.push({ phase, view, sameComposer });
    await this.saveSessionList();
    const width = Number(original.stored ?? '264');
    const layout = await this.view();
    if (!sameComposer || !layout.composerUsable || layout.panelOpen || layout.sessionsVisible !== visible
      || view.host !== original.host || view.stored !== original.stored || view.preference !== (visible ? '1' : '0')
      || view.column !== (visible ? width : 0) || view.resizer !== (visible ? 6 : 0)
      || view.width !== (visible ? String(width) : null) || view.main !== view.host - view.column - view.resizer
      || (reloaded ? view.documentStartedAt <= previous.documentStartedAt : view.documentStartedAt !== previous.documentStartedAt)) {
      throw new Error(`Session-list visibility at ${phase} did not preserve the expected layout, stored width or input`);
    }
  }

  async observeSessionsResize(phase: string, expected: number): Promise<void> {
    const state = this.sessionList!;
    const view = await this.sessionsWidth();
    const reloaded = phase === 'reloaded';
    if (reloaded) {
      await this.release();
      await this.retainComposer();
    }
    const sameComposer = await this.composer!.matches();
    state.observations.push({ phase, view, sameComposer });
    await this.saveSessionList();
    if (view.width !== String(expected) || view.min !== '200' || view.max !== String(state.max) || view.main < 360
      || Math.abs(view.host - view.column - view.resizer - view.main) > 1 || view.column !== expected || view.stored !== String(expected)
      || !sameComposer || (reloaded ? view.documentStartedAt <= state.observations[0].view.documentStartedAt : !view.focused)) {
      throw new Error(`Session-list ${phase} did not show the expected actual and saved width`);
    }
  }

  async restoreSessionsWidth(width: number): Promise<void> {
    const page = this.electron.page;
    const box = await page.getByTestId('chat-sessions-resizer').boundingBox();
    const current = await this.sessionsWidth();
    if (!box || current.width === null) throw new Error('The original session-list divider is not visible');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    try {
      await page.mouse.move(x + width - current.column, y);
    } finally {
      await page.mouse.up();
    }
  }

  async confirmSessionsWidthRestored(): Promise<void> {
    const state = this.sessionList!;
    const view = await this.sessionsWidth();
    const sameDocument = view.documentStartedAt === state.observations.at(-1)!.view.documentStartedAt;
    const sameComposer = sameDocument && !!this.composer && await this.composer.matches();
    state.observations.push({ phase: 'width-restored', view, sameComposer });
    await this.saveSessionList();
    if (sameDocument && !sameComposer) throw new Error('Restoring the session-list width replaced the current draft input');
  }

  originalSessionsDraft(): ChatFacts['ui']['selection'] {
    return this.sessionList!.before.ui.selection;
  }

  async finishSessionList(after: ChatFacts): Promise<void> {
    const state = this.sessionList!;
    const original = state.observations[0].view;
    const view = await this.sessionsWidth();
    state.observations.push({ phase: 'restored', view });
    await this.saveSessionList(after);
    if (view.host !== original.host || view.width !== original.width || view.column !== original.column || view.main !== original.main
      || view.resizer !== original.resizer || view.min !== original.min || view.max !== original.max
      || (view.preference ?? '1') !== (original.preference ?? '1')
      || Number(view.stored ?? '264') !== Number(original.stored ?? '264') || !isDeepStrictEqual(after, state.before)) {
      throw new Error('The original session-list width, visibility, Chat view or native session catalogs were not restored');
    }
  }

  private async saveSessionList(after?: ChatFacts): Promise<void> {
    const { evidence, ...record } = this.sessionList!;
    await writeFile(join(this.electron.outputDirectory, evidence), JSON.stringify({ ...record, after }, null, 2));
  }

  private async view(): Promise<Layout> {
    return this.electron.page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('[data-testid="chat-workspace-host"]');
      const shell = document.querySelector<HTMLElement>('[data-testid="chat-side-panel-resizer"]')?.parentElement
        ?? document.querySelector<HTMLElement>('[data-testid="chat-stage-backdrop"]')?.parentElement?.parentElement;
      const stage = document.querySelector<HTMLElement>('[data-testid="chat-stage-backdrop"]')?.parentElement;
      const sessions = document.querySelector<HTMLElement>('#chat-sessions-column');
      const header = document.querySelector<HTMLElement>('[data-workspace-pane="side"]');
      const input = document.querySelector<HTMLTextAreaElement>('[data-testid="chat-composer-input"]');
      if (!host || !shell || !stage || !sessions || !header || !input) throw new Error('Complete Chat layout is unavailable');
      const visible = (node: HTMLElement) => node.getBoundingClientRect().width > 0 && getComputedStyle(node).visibility !== 'hidden' && getComputedStyle(node).display !== 'none';
      if (shell.dataset.panelPosition && shell.dataset.panelPosition !== 'right' || shell.dataset.panelFullscreen === 'true') throw new Error('This layout journey requires the ordinary right-docked workspace');
      return { hostWidth: host.getBoundingClientRect().width, mainWidth: stage.getBoundingClientRect().width,
        panelWidth: header.getBoundingClientRect().width,
        panelOpen: visible(header), sessionsVisible: visible(sessions), sidebarPreference: localStorage.getItem('layout:sidebar-visible'),
        composerUsable: visible(input) && !input.disabled && !input.readOnly };
    });
  }

  private async retainComposer(): Promise<void> {
    const input = await this.electron.page.getByTestId('chat-composer-input').elementHandle();
    if (!input) throw new Error('A single original Chat composer is required');
    this.composer = { matches: () => input.evaluate(node => node.isConnected && node === document.querySelector('[data-testid="chat-composer-input"]')), dispose: () => input.dispose() };
  }

  async remember(): Promise<{ sidebarVisible: boolean; panelOpen: boolean }> {
    if (this.baseline) throw new Error('Chat layout baseline must be captured only once');
    const initial = await this.view();
    if (!initial.composerUsable) throw new Error('Chat composer is not usable before layout changes');
    await this.retainComposer();
    this.preferredWidth = await this.electron.page.evaluate(() => {
      const stored = Number(sessionStorage.getItem('chat:side-panel-width'));
      return Number.isFinite(stored) && stored > 0 ? stored : 640;
    });
    this.baseline = initial;
    this.observations = [{ label: 'initial', layout: initial }];
    return { sidebarVisible: initial.sessionsVisible, panelOpen: initial.panelOpen };
  }

  private async resize(width: number, release = true): Promise<void> {
    const page = this.electron.page;
    const handle = page.getByTestId('chat-side-panel-resizer');
    await handle.waitFor();
    await page.waitForFunction(() => {
      const node = document.querySelector<HTMLElement>('[data-testid="chat-side-panel-resizer"]');
      return node && getComputedStyle(node).cursor === 'col-resize';
    }, undefined, { timeout: 15_000 });
    const box = await handle.boundingBox();
    const before = await this.view();
    if (!box || !before.panelOpen || !this.baseline) throw new Error('The saved Chat and its visible live resizer are required');
    const x = box.x + box.width / 2;
    const y = box.y + Math.min(120, box.height / 2);
    const target = x + before.panelWidth - width;
    if (target < 8 || target > before.hostWidth + 48) throw new Error('The requested drag is outside the owned workspace');
    await page.mouse.move(x, y);
    await page.mouse.down();
    let moved = false;
    try {
      await page.mouse.move(target, y, { steps: 12 });
      moved = true;
    } finally {
      if (release || !moved) await page.mouse.up();
    }
  }

  async narrow(): Promise<void> {
    await this.resize(320);
    await this.electron.page.waitForFunction(() => {
      const header = document.querySelector<HTMLElement>('[data-workspace-pane="side"]');
      return header && Math.abs(header.getBoundingClientRect().width - 320) <= 1;
    }, undefined, { timeout: 15_000 });
  }

  async dragOutAndBack(manuallyCollapsed: boolean): Promise<{ expanded: boolean; returned: boolean; originalComposer: boolean; preferenceUnchanged: boolean; mainAtLeast360: boolean }> {
    const before = await this.view();
    const box = await this.electron.page.getByTestId('chat-side-panel-resizer').boundingBox();
    if (!box || !this.composer || before.sessionsVisible === manuallyCollapsed || Math.abs(before.panelWidth - 320) > 1) throw new Error('Start a drag from the declared sidebar state and narrow panel');
    const wide = Math.floor(before.hostWidth - 340);
    if (wide <= 500 || wide > 1600) throw new Error('The actual owned window does not fit this bounded desktop layout journey');
    const originalX = box.x + box.width / 2;
    const y = box.y + Math.min(120, box.height / 2);
    let expanded: Layout;
    let returned: Layout;
    await this.resize(wide, false);
    try {
      await this.electron.page.waitForFunction(() => {
        const sessions = document.querySelector<HTMLElement>('#chat-sessions-column');
        const header = document.querySelector<HTMLElement>('[data-workspace-pane="side"]');
        return sessions && sessions.getBoundingClientRect().width === 0 && header && header.getBoundingClientRect().width > 500;
      }, undefined, { timeout: 15_000 });
      expanded = await this.view();
      this.observations.push({ label: manuallyCollapsed ? 'manual-wide' : 'auto-wide', layout: expanded });
      await this.electron.page.mouse.move(originalX, y, { steps: 12 });
      await this.electron.page.waitForFunction(manual => {
        const sessions = document.querySelector<HTMLElement>('#chat-sessions-column');
        const header = document.querySelector<HTMLElement>('[data-workspace-pane="side"]');
        return sessions && (sessions.getBoundingClientRect().width === 0) === manual && header && Math.abs(header.getBoundingClientRect().width - 320) <= 1;
      }, manuallyCollapsed, { timeout: 15_000 });
      returned = await this.view();
      this.observations.push({ label: manuallyCollapsed ? 'manual-returned' : 'auto-returned', layout: returned });
    } finally {
      await this.electron.page.mouse.up();
    }
    return { expanded: !expanded.sessionsVisible && expanded.panelWidth > before.panelWidth + 100,
      returned: returned.sessionsVisible !== manuallyCollapsed && Math.abs(returned.panelWidth - 320) <= 1,
      originalComposer: await this.composer.matches() && expanded.composerUsable && returned.composerUsable,
      preferenceUnchanged: before.sidebarPreference === expanded.sidebarPreference && before.sidebarPreference === returned.sidebarPreference,
      mainAtLeast360: expanded.mainWidth >= 359 && returned.mainWidth >= 359 };
  }

  async widen(): Promise<void> {
    const before = await this.view();
    await this.resize(Math.floor(before.hostWidth - 340));
  }

  async restoreWidth(): Promise<void> {
    if (!this.baseline) return;
    await this.resize(this.preferredWidth);
  }

  async confirmRestored(): Promise<boolean> {
    if (!this.baseline) return true;
    await this.electron.page.waitForFunction(expected => {
      const sessions = document.querySelector<HTMLElement>('#chat-sessions-column');
      const header = document.querySelector<HTMLElement>('[data-workspace-pane="side"]');
      const visible = (node: HTMLElement) => node.getBoundingClientRect().width > 0 && getComputedStyle(node).visibility !== 'hidden' && getComputedStyle(node).display !== 'none';
      return sessions && header && visible(sessions) === expected.sessionsVisible && visible(header) === expected.panelOpen
        && Math.abs(header.getBoundingClientRect().width - expected.panelWidth) <= 1;
    }, this.baseline, { timeout: 15_000 });
    const after = await this.view();
    const restored = after.sessionsVisible === this.baseline.sessionsVisible && after.panelOpen === this.baseline.panelOpen
      && Math.abs(after.panelWidth - this.baseline.panelWidth) <= 1 && !!this.composer && await this.composer.matches() && after.composerUsable;
    this.observations.push({ label: 'restored', layout: after });
    await writeFile(join(this.electron.outputDirectory, 'chat-layout.json'), JSON.stringify({ restored, observations: this.observations }, null, 2));
    if (!restored) throw new Error('The original Chat layout or original composer was not restored');
    return true;
  }

  async release(): Promise<void> {
    await this.composer?.dispose();
    this.composer = undefined;
  }
}
