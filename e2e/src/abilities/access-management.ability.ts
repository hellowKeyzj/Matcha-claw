import { Ability } from '@serenity-js/core';
import { isDeepStrictEqual } from 'node:util';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { UseElectron } from './use-electron.ability.js';

type Snapshot = {
  revision: number; localMemberId: string; host: { id: string; name: string };
  members: { id: string; name: string; enabled: boolean; roleIds: string[] }[];
  roles: { id: string; name: string }[];
  resources: { id: string; name: string; host: { id: string; name: string }; ownerId: string; providerId: string; sourceId: string; state: 'active' | 'paused' }[];
  grants: { id: string; resourceId: string; subject: { kind: 'member' | 'role'; id: string } }[];
};
type Peers = {
  clients: { id: string; name: string; hostId: string; memberId: string; phase: 'invited' | 'paired' }[];
  invitations: { id: string; name: string; expiresAt: number; maxUses: number; uses: number }[];
  capabilities: { sourceId: string; name: string; description: string; inputSchema: Record<string, unknown>; presentation?: { kind: string; targetId: string; targetName: string; operation: string } }[];
};
type Network = { revision: number; config: Record<string, unknown>; hasSecret: boolean; phase: string; error: string | null };
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const keys = (value: unknown, expected: string[]) => Object.keys(record(value)).length === expected.length && expected.every(key => Object.hasOwn(record(value), key));

export class AccessManagement extends Ability {
  private baseline?: { access: Snapshot; peers: Peers; network: Network };
  private readonly observations: unknown[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  private async read(path: string): Promise<unknown> {
    const reply = await this.electron.fetchHostApi({ path, method: 'GET' });
    if (!reply.ok || !reply.data.ok || reply.data.status !== 200) throw new Error('Access public reads must return HTTP 200; failures are not empty inventories');
    return reply.data.json;
  }

  private async snapshot() {
    const [access, peers, network] = await Promise.all([
      this.read('/api/access'), this.read('/api/interconnect'), this.read('/api/access-network'),
    ]);
    const a = record(access), p = record(peers), n = record(network);
    if (!keys(a, ['revision', 'localMemberId', 'host', 'members', 'roles', 'resources', 'grants']) || !Number.isSafeInteger(a.revision)
      || !keys(a.host, ['id', 'name']) || !record(a.host).id || !record(a.host).name
      || !Array.isArray(a.members) || !Array.isArray(a.roles) || !Array.isArray(a.resources) || !Array.isArray(a.grants)
      || a.members.some(value => !keys(value, ['id', 'name', 'enabled', 'roleIds']) || typeof value.name !== 'string' || typeof value.enabled !== 'boolean' || !Array.isArray(value.roleIds))
      || a.roles.some(value => !keys(value, ['id', 'name']) || typeof value.name !== 'string')
      || a.resources.some(value => !keys(value, ['id', 'name', 'host', 'ownerId', 'providerId', 'sourceId', 'state']) || !keys(value.host, ['id', 'name']) || !['active', 'paused'].includes(value.state))
      || a.grants.some(value => !keys(value, ['id', 'resourceId', 'subject']) || !keys(value.subject, ['kind', 'id']) || !['member', 'role'].includes(value.subject.kind))) {
      throw new Error('Access must expose its current public management DTO without credentials');
    }
    const value = access as Snapshot;
    for (const entries of [value.members, value.roles, value.resources, value.grants]) {
      if (entries.some(entry => typeof entry.id !== 'string' || !entry.id) || new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('Access inventory requires unique public identities');
    }
    if (!value.members.some(member => member.id === value.localMemberId)
      || value.members.some(member => member.roleIds.some(id => !value.roles.some(role => role.id === id)))
      || value.resources.some(resource => !value.members.some(member => member.id === resource.ownerId))
      || value.grants.some(grant => !value.resources.some(resource => resource.id === grant.resourceId)
        || !(grant.subject.kind === 'member' ? value.members : value.roles).some(subject => subject.id === grant.subject.id))) throw new Error('Access public relationships must resolve without inventing missing subjects');
    if (!keys(p, ['clients', 'invitations', 'capabilities']) || !Array.isArray(p.clients) || !Array.isArray(p.invitations) || !Array.isArray(p.capabilities)
      || p.clients.some(value => !keys(value, ['id', 'name', 'hostId', 'memberId', 'phase']) || !['invited', 'paired'].includes(value.phase))
      || p.invitations.some(value => !keys(value, ['id', 'name', 'expiresAt', 'maxUses', 'uses']))
      || p.capabilities.some(value => !keys(value, value.presentation === undefined ? ['sourceId', 'name', 'description', 'inputSchema'] : ['sourceId', 'name', 'description', 'inputSchema', 'presentation'])
        || typeof value.sourceId !== 'string' || typeof value.name !== 'string' || typeof value.description !== 'string')) throw new Error('Interconnect must retain its safe public directory, not pairing keys or invitation codes');
    if (!keys(n, ['revision', 'providers', 'config', 'hasSecret', 'phase', 'error', 'runtime']) || !Number.isSafeInteger(n.revision) || typeof n.hasSecret !== 'boolean'
      || Object.hasOwn(record(n.config), 'secret') || !['stopped', 'starting', 'running', 'failed'].includes(String(n.phase))) throw new Error('Access network must expose configuration and secret presence, never a secret');
    return { access: value, peers: peers as Peers, network: { revision: n.revision as number, config: n.config as Record<string, unknown>, hasSecret: n.hasSecret, phase: String(n.phase), error: n.error as string | null } };
  }

  async prepare() {
    if (this.baseline) throw new Error('Access baseline must be captured once');
    this.baseline = await this.snapshot();
    return { ...this.baseline, marker: `e2e-access-cancel-${randomUUID()}` };
  }

  async observe(phase: string, ui: unknown): Promise<void> {
    if (!this.baseline) throw new Error('Access baseline is required before observation');
    const after = await this.snapshot();
    const unchanged = isDeepStrictEqual(after, this.baseline);
    this.observations.push({ phase, ui, native: after, unchanged });
    await writeFile(join(this.electron.outputDirectory, 'access-management.json'), JSON.stringify({
      baseline: this.baseline, observations: this.observations, modelMessagesSubmitted: 0,
    }, null, 2));
    if (!unchanged) throw new Error('Access browsing or cancelled local drafts changed public permissions, pairings, capabilities or network configuration');
  }
}
