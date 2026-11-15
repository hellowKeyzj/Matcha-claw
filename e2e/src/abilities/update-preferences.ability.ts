import { Ability } from '@serenity-js/core';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { UseElectron } from './use-electron.ability.js';
import { electronAppRoot } from '../config/electron.js';

type Preferences = { autoCheckUpdate: boolean; version: string; other: Record<string, unknown> };

export class UpdatePreferences extends Ability {
  private baseline?: Preferences;
  private expectedVersion?: string;
  private runtimeSettings?: unknown;
  private readonly observations: { enabled: boolean; version: string; unrelatedSettingsUnchanged: boolean }[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  private async state(): Promise<Preferences> {
    return this.electron.page.evaluate(async () => {
      const saved = JSON.parse(localStorage.getItem('matchaclaw-settings') ?? 'null')?.state;
      if (!saved || typeof saved.autoCheckUpdate !== 'boolean') throw new Error('Persisted update preference is unavailable');
      const bridge = (window as unknown as { electron: { ipcRenderer: { invoke(channel: string): Promise<unknown> } } }).electron;
      const version = await bridge.ipcRenderer.invoke('app:version');
      if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version)) throw new Error('Actual app version is unavailable');
      const other = Object.fromEntries(Object.entries(saved).filter(([key]) => !['autoCheckUpdate', 'initialized'].includes(key)));
      return { autoCheckUpdate: saved.autoCheckUpdate, version, other };
    });
  }

  private async runtime(): Promise<unknown> {
    const reply = await this.electron.fetchHostApi({ path: '/api/settings', method: 'GET' });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Public runtime settings are unavailable');
    return reply.data.json;
  }

  async remember(): Promise<{ enabled: boolean; version: string }> {
    if (this.baseline) throw new Error('Update preference baseline must be captured only once');
    const manifest = JSON.parse(await readFile(join(electronAppRoot, 'package.json'), 'utf8')) as { version: string };
    this.expectedVersion = manifest.version;
    this.runtimeSettings = await this.runtime();
    const state = await this.state();
    if (state.version !== this.expectedVersion) throw new Error('Public app version differs from the built application manifest');
    this.baseline = state;
    return { enabled: state.autoCheckUpdate, version: this.expectedVersion };
  }

  async observe(enabled: boolean): Promise<boolean> {
    if (!this.baseline) throw new Error('Update preference baseline is unavailable');
    const state = await this.state();
    const unchanged = isDeepStrictEqual(state.other, this.baseline.other) && isDeepStrictEqual(await this.runtime(), this.runtimeSettings);
    this.observations.push({ enabled: state.autoCheckUpdate, version: state.version, unrelatedSettingsUnchanged: unchanged });
    await writeFile(join(this.electron.outputDirectory, 'update-preferences.json'), JSON.stringify({
      baseline: { enabled: this.baseline.autoCheckUpdate, version: this.baseline.version }, manifestVersion: this.expectedVersion, observations: this.observations,
      originalPreferenceRestored: state.autoCheckUpdate === this.baseline.autoCheckUpdate,
      manualUpdateChecksSubmitted: 0, downloadsSubmitted: 0, installsSubmitted: 0, modelMessagesSubmitted: 0,
      updaterCoverage: 'Preferences and manifest-backed product version only; existing E2E update handlers do not exercise the production updater or exclude automatic check IPC',
    }, null, 2));
    if (state.autoCheckUpdate !== enabled || state.version !== this.expectedVersion || !unchanged) {
      throw new Error('Update preference, app version or unrelated settings differ from the exact expected values');
    }
    return true;
  }
}
