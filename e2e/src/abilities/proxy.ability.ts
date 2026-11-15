import { Ability } from '@serenity-js/core';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:net';
import { SettingsDesired, type Settings } from './settings-desired.ability.js';

type Purpose = 'enabled' | 'disabled' | 'restore';

export class UseProxy extends Ability {
  private server?: Server;
  private original?: Settings;
  private target = '';
  private bypassRules = '';

  constructor(private readonly settings: SettingsDesired) { super(); }

  async prepare() {
    if (this.original) throw new Error('Proxy resources were already prepared for this case');
    const original = await this.settings.remember('proxy');
    if (original.proxyServer !== original.proxyServer.trim() || original.proxyBypassRules !== original.proxyBypassRules.trim()) {
      throw new Error('The proxy baseline cannot round-trip exactly through the current UI');
    }
    this.original = original;
    const server = createServer(socket => socket.destroy());
    this.server = server;
    await new Promise<void>((accept, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', accept);
    });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Proxy E2E could not reserve its own loopback endpoint');
    // An owned destination only: no proxy protocol, forwarding, or synthetic business response.
    this.target = `http://127.0.0.1:${address.port}`;
    this.bypassRules = [original.proxyBypassRules, `e2e-proxy-${randomUUID()}.invalid`].filter(Boolean).join(';');
    return { server: this.target, bypassRules: this.bypassRules, baseline: structuredClone(original) };
  }

  async beginSave(purpose: Purpose): Promise<void> {
    if (!this.original) throw new Error('Proxy save requires a known baseline');
    await this.settings.beginSave(purpose === 'restore' ? this.original : {
      ...this.original, proxyEnabled: purpose === 'enabled', proxyServer: this.target, proxyBypassRules: this.bypassRules,
    });
  }

  async confirmSave() { return this.settings.confirmSave(); }
  async observeCurrent(): Promise<boolean> { return this.settings.observeCurrent(); }
  async prepareCleanup(): Promise<'none' | 'discard' | 'restore'> { return this.settings.cleanupAction(); }

  async close(): Promise<void> {
    const server = this.server;
    if (server?.listening) await new Promise<void>((accept, reject) => server.close(error => error ? reject(error) : accept()));
    this.server = undefined;
  }
}
