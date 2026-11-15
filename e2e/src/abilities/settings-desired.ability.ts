import { Ability } from '@serenity-js/core';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { licensedProfileRoot, profileMode } from '../config/electron.js';
import { UseElectron, type PublicHostApiReply } from './use-electron.ability.js';

type BrowserMode = 'iab' | 'native' | 'relay' | 'off';
export type Settings = {
  browserMode: BrowserMode;
  launchAtStartup: boolean;
  gatewayAutoStart: boolean;
  proxyEnabled: boolean;
  proxyServer: string;
  proxyBypassRules: string;
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Public settings response is not an object');
  return value as Record<string, unknown>;
}
function body(reply: PublicHostApiReply): Record<string, unknown> {
  if (!reply.ok || reply.data.status !== 200 || !reply.data.ok) throw new Error('Public settings/call read is unavailable');
  return record(reply.data.json);
}

export class SettingsDesired extends Ability {
  private original?: Settings;
  private current?: Settings;
  private pending?: { expected: Settings; callIds: Set<string>; callId?: string };
  private evidenceName = '';
  private readonly confirmations: { callId: string; revision: number; settings: Settings }[] = [];
  private readonly observations: Settings[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  async remember(evidenceName: 'proxy' | 'browser-mode'): Promise<Settings> {
    if (profileMode !== 'licensed' || resolve(this.electron.profileRoot) !== resolve(licensedProfileRoot)) {
      throw new Error('Settings changes require the fixture-owned dedicated licensed E2E profile');
    }
    if (this.original) throw new Error('Settings baseline was already prepared for this case');
    this.original = await this.readSettings();
    this.current = structuredClone(this.original);
    this.evidenceName = evidenceName;
    return structuredClone(this.original);
  }

  async beginSave(expected: Settings): Promise<void> {
    if (!this.original || !this.current || this.pending) throw new Error('Settings save requires a known baseline; unresolved writes must not be retried');
    await this.requireSettings(this.current);
    if (isDeepStrictEqual(expected, this.current)) throw new Error('Settings save must represent an actual UI change');
    const callIds = new Set(await this.listCalls());
    // Arm before the only UI click; admission or timeout never permits a resend/rollback.
    this.pending = { expected: structuredClone(expected), callIds };
  }

  async confirmSave() {
    const pending = this.pending;
    if (!pending || !this.original) throw new Error('No owned settings save is awaiting confirmation');
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
      if (!pending.callId) {
        const added = (await this.listCalls()).filter(id => !pending.callIds.has(id));
        if (added.length > 1) throw new Error('Multiple settings writes observed; no ambiguous restoration is allowed');
        pending.callId = added[0];
      }
      if (pending.callId) {
        const call = body(await this.electron.fetchHostApi({
          path: '/api/calls/get', method: 'POST', body: { callId: pending.callId }, timeoutMs: 5_000,
        }));
        const detail = record(call.detail);
        if (call.callId !== pending.callId || call.module !== 'settings' || call.command !== 'settings.replace'
          || detail.operation !== 'replaceDesired') throw new Error('Settings call identity is invalid');
        if (['succeeded', 'failed', 'rejected', 'unknown'].includes(String(call.status))) {
          const settlement = record(detail.settlement);
          if (call.status !== 'succeeded' || settlement.outcome !== 'confirmed'
            || !Number.isSafeInteger(settlement.revision) || Number(settlement.revision) <= 0
            || detail.failure !== null || detail.launchAtStartup !== this.original.launchAtStartup) {
            throw new Error(`Settings outcome is not confirmed (${String(call.status)}); no retry or automatic restoration`);
          }
          await this.requireSettings(pending.expected);
          this.current = structuredClone(pending.expected);
          this.confirmations.push({ callId: pending.callId, revision: Number(settlement.revision), settings: structuredClone(this.current) });
          this.pending = undefined;
          await this.saveEvidence();
          return { status: 'succeeded', outcome: 'confirmed', exactPublicSettings: true };
        }
        if (!['received', 'accepted', 'running', 'waiting'].includes(String(call.status))) throw new Error('Settings call status is invalid');
      }
      await delay(200);
    }
    throw new Error(`Settings outcome is unresolved${pending.callId ? ` (${pending.callId})` : ''}; do not resend or restore`);
  }

  async observeCurrent(): Promise<boolean> {
    if (!this.current || this.pending) throw new Error('Settings have no confirmed expected state');
    await this.requireSettings(this.current);
    this.observations.push(structuredClone(this.current));
    await this.saveEvidence();
    return true;
  }

  async cleanupAction(): Promise<'none' | 'discard' | 'restore'> {
    if (this.pending) throw new Error(`Settings outcome is unknown${this.pending.callId ? ` (${this.pending.callId})` : ''}; retain the dedicated profile for reconciliation, do not resend or restore`);
    if (!this.original) return 'none';
    if (!this.current) throw new Error('Current settings are unavailable');
    await this.requireSettings(this.current);
    return isDeepStrictEqual(this.current, this.original) ? 'discard' : 'restore';
  }

  private async requireSettings(expected: Settings): Promise<void> {
    if (!isDeepStrictEqual(await this.readSettings(), expected)) {
      throw new Error('Public settings changed outside this case or differ from the exact submitted values; no blind overwrite');
    }
  }

  private async readSettings(): Promise<Settings> {
    const value = body(await this.electron.fetchHostApi({ path: '/api/settings', method: 'GET', timeoutMs: 5_000 }));
    if (Object.keys(value).sort().join(',') !== 'browserMode,gatewayAutoStart,launchAtStartup,proxyBypassRules,proxyEnabled,proxyServer'
      || !['iab', 'native', 'relay', 'off'].includes(String(value.browserMode)) || typeof value.launchAtStartup !== 'boolean'
      || typeof value.gatewayAutoStart !== 'boolean' || typeof value.proxyEnabled !== 'boolean'
      || typeof value.proxyServer !== 'string' || typeof value.proxyBypassRules !== 'string') throw new Error('Public settings DTO is invalid');
    return value as Settings;
  }

  private async listCalls(): Promise<string[]> {
    const catalog = body(await this.electron.fetchHostApi({ path: '/api/calls/list', method: 'POST', body: { module: 'settings', limit: 200 }, timeoutMs: 5_000 }));
    if (!Array.isArray(catalog.items)) throw new Error('Public settings call catalog is invalid');
    return catalog.items.map(record).filter(call => call.command === 'settings.replace').map(call => {
      if (call.module !== 'settings' || typeof call.callId !== 'string' || !/^[a-f0-9]{32}$/.test(call.callId)) throw new Error('Public settings call ID is invalid');
      return call.callId;
    });
  }

  private async saveEvidence(): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, `settings-desired-${this.evidenceName}.json`), JSON.stringify({
      baseline: this.original, confirmations: this.confirmations, observations: this.observations,
      originalSettingsRestored: isDeepStrictEqual(this.current, this.original), modelMessagesSubmitted: 0,
    }, null, 2));
  }
}
