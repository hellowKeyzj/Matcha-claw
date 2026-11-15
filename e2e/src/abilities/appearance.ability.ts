import { Ability } from '@serenity-js/core';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { UseElectron } from './use-electron.ability.js';

type Theme = 'light' | 'dark' | 'system';
type Language = 'en' | 'zh' | 'ja' | 'ru';
type AppearanceState = { theme: Theme; language: Language; other: Record<string, unknown>; resolved: string | undefined; rootClasses: string[]; bodyClasses: string[]; systemDark: boolean; background: string };

export class Appearance extends Ability {
  private baseline?: AppearanceState;
  private runtimeSettings?: unknown;
  private observations: { state: AppearanceState; matches: boolean }[] = [];
  private avatarBaseline?: { avatar: string | null; other: Record<string, unknown> };
  private ownedAvatar?: string;
  private readonly avatarObservations: { present: boolean; digest: string | null; width: number | null; height: number | null; pixels: number[][]; unrelatedSettingsUnchanged: boolean }[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  private async state(): Promise<AppearanceState> {
    return this.electron.page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state;
      if (!saved || !['light', 'dark', 'system'].includes(saved.theme) || !['en', 'zh', 'ja', 'ru'].includes(saved.language)) throw new Error('Persisted appearance preferences are unavailable');
      const { theme, language } = saved;
      const other = Object.fromEntries(Object.entries(saved).filter(([key]) => !['theme', 'language', 'initialized'].includes(key)));
      return { theme, language, other, resolved: document.documentElement.dataset.themeSurface,
        rootClasses: Array.from(document.documentElement.classList), bodyClasses: Array.from(document.body.classList),
        systemDark: matchMedia('(prefers-color-scheme: dark)').matches, background: getComputedStyle(document.body).backgroundColor };
    });
  }

  private async runtime(): Promise<unknown> {
    const reply = await this.electron.fetchHostApi({ path: '/api/settings', method: 'GET' });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Public runtime settings are unavailable');
    return reply.data.json;
  }

  async remember(): Promise<{ theme: Theme; language: Language }> {
    if (this.baseline) throw new Error('Appearance baseline must be captured only once');
    this.runtimeSettings = await this.runtime();
    this.baseline = await this.state();
    return { theme: this.baseline.theme, language: this.baseline.language };
  }

  async observe(theme: Theme, language: Language): Promise<boolean> {
    if (!this.baseline) throw new Error('Appearance baseline is unavailable');
    await this.electron.page.waitForFunction(expected => {
      const saved = JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state;
      const resolved = expected.theme === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' : expected.theme;
      const root = document.documentElement;
      return saved?.theme === expected.theme && saved?.language === expected.language
        && root.dataset.themeSurface === resolved && root.classList.contains(resolved) && !root.classList.contains(resolved === 'dark' ? 'light' : 'dark')
        && !document.body.classList.contains('light') && !document.body.classList.contains('dark');
    }, { theme, language }, { timeout: 15_000 });
    const state = await this.state();
    const matches = isDeepStrictEqual(state.other, this.baseline.other) && isDeepStrictEqual(await this.runtime(), this.runtimeSettings);
    this.observations.push({ state, matches });
    const index = this.observations.length;
    await this.electron.page.screenshot({ path: join(this.electron.outputDirectory, `appearance-${index}-${theme}-${language}.png`) });
    await writeFile(join(this.electron.outputDirectory, 'appearance.json'), JSON.stringify({
      baseline: { theme: this.baseline.theme, language: this.baseline.language },
      observations: this.observations.map(({ state, matches }) => ({ theme: state.theme, language: state.language, resolved: state.resolved,
        rootClasses: state.rootClasses, bodyClasses: state.bodyClasses, systemDark: state.systemDark, background: state.background, unrelatedSettingsUnchanged: matches })),
      modelMessagesSubmitted: 0,
    }, null, 2));
    if (!matches) throw new Error('Appearance changes altered unrelated preferences or public runtime settings');
    return true;
  }

  private async avatarState(): Promise<{ avatar: string | null; other: Record<string, unknown> }> {
    const state = await this.state();
    const { userAvatarDataUrl, ...other } = state.other;
    if (userAvatarDataUrl !== null && typeof userAvatarDataUrl !== 'string') throw new Error('Persisted user avatar is unavailable');
    return { avatar: userAvatarDataUrl, other: { theme: state.theme, language: state.language, ...other } };
  }

  async rememberAvatar(): Promise<void> {
    if (this.avatarBaseline) throw new Error('Avatar baseline must be captured only once');
    const state = await this.avatarState();
    if (state.avatar !== null) throw new Error('Avatar journey requires an empty dedicated-profile avatar; existing images will not be replaced');
    this.runtimeSettings = await this.runtime();
    this.avatarBaseline = state;
  }

  async attachAvatar(kind: 'valid' | 'non-image' | 'corrupt'): Promise<void> {
    if (!this.avatarBaseline || (await this.avatarState()).avatar !== null) throw new Error('Avatar selection requires the exact empty baseline');
    const image = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="128"><path fill="#f00" d="M0 0h64v128H0z"/><path fill="#00a000" d="M64 0h128v128H64z"/><path fill="#00f" d="M192 0h64v128h-64z"/></svg>';
    await this.electron.page.locator('[data-testid="settings-page"] input[type="file"][accept="image/*"]').setInputFiles({
      name: kind === 'valid' ? 'e2e-avatar.svg' : kind === 'non-image' ? 'e2e-avatar.txt' : 'e2e-avatar.png',
      mimeType: kind === 'valid' ? 'image/svg+xml' : kind === 'non-image' ? 'text/plain' : 'image/png',
      buffer: Buffer.from(kind === 'valid' ? image : 'Owned E2E non-image contents'),
    });
    if (kind === 'valid') {
      await this.electron.page.waitForFunction(() => {
        const avatar = JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state?.userAvatarDataUrl;
        return typeof avatar === 'string' && avatar.startsWith('data:image/png;base64,');
      }, undefined, { timeout: 15_000 });
      this.ownedAvatar = (await this.avatarState()).avatar!;
    }
  }

  async observeAvatar(present: boolean): Promise<boolean> {
    if (!this.avatarBaseline) throw new Error('Avatar baseline is unavailable');
    const state = await this.avatarState();
    const expected = present ? this.ownedAvatar : null;
    if ((present && !expected) || state.avatar !== expected) throw new Error('User avatar differs from the exact owned image or empty baseline');
    if (present) await this.electron.page.waitForFunction(expected => {
      const matches = Array.from(document.querySelectorAll<HTMLImageElement>('[data-testid="settings-page"] img')).filter(image => image.src === expected);
      return matches.length === 1 && matches[0].complete && matches[0].naturalWidth > 0;
    }, expected, { timeout: 15_000 });
    const rendered = await this.electron.page.evaluate(expected => {
      const images = Array.from(document.querySelectorAll<HTMLImageElement>('[data-testid="settings-page"] img'));
      if (!expected) {
        if (images.some(image => image.src.startsWith('data:image/'))) throw new Error('Cleared avatar preview is still present');
        return { width: null, height: null, pixels: [] as number[][] };
      }
      const matches = images.filter(image => image.src === expected);
      if (matches.length !== 1 || !matches[0].complete) throw new Error('One loaded owned avatar preview is required');
      const image = matches[0];
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Avatar pixel readback is unavailable');
      context.drawImage(image, 0, 0);
      return { width: image.naturalWidth, height: image.naturalHeight,
        pixels: [0, 64, 127].map(x => Array.from(context.getImageData(x, 64, 1, 1).data)) };
    }, expected);
    const unchanged = isDeepStrictEqual(state.other, this.avatarBaseline.other) && isDeepStrictEqual(await this.runtime(), this.runtimeSettings);
    this.avatarObservations.push({ present: state.avatar !== null, digest: state.avatar ? createHash('sha256').update(state.avatar).digest('hex') : null, ...rendered, unrelatedSettingsUnchanged: unchanged });
    await writeFile(join(this.electron.outputDirectory, 'avatar.json'), JSON.stringify({
      baselineEmpty: true, observations: this.avatarObservations, originalAvatarRestored: state.avatar === null,
      uploadBoundary: 'Real HTML file input; native OS picker not exercised', modelMessagesSubmitted: 0,
    }, null, 2));
    if (!unchanged || present && (rendered.width !== 128 || rendered.height !== 128
      || rendered.pixels.some(pixel => !isDeepStrictEqual(pixel, [0, 160, 0, 255])))) {
      throw new Error('Avatar center crop, output dimensions or unrelated settings differ from the expected values');
    }
    return true;
  }

  async avatarNeedsCleanup(): Promise<boolean> {
    if (!this.avatarBaseline) return false;
    const state = await this.avatarState();
    if (state.avatar !== null && state.avatar !== this.ownedAvatar) throw new Error('Avatar ownership is unknown; do not clear an unconfirmed image');
    return state.avatar !== null;
  }
}
