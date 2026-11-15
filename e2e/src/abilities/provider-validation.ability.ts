import { Ability } from '@serenity-js/core';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { licensedProfileRoot, profileMode } from '../config/electron.js';
import { UseElectron } from './use-electron.ability.js';

const publicAccountFields = new Set([
  'id', 'provider', 'label', 'enabled', 'kind', 'endpoint', 'protocol', 'mediaProtocol', 'authMode', 'revision',
]);
const mutationCommands = new Set(['providerAccounts.replace', 'providerAccounts.delete', 'providerModels.replace', 'providerRouting.replace']);
type PublicRow = Record<string, unknown>;
type Catalogs = { accounts: PublicRow[]; models: PublicRow[]; routing: PublicRow };

function record(value: unknown): PublicRow {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Public provider response is not an object');
  return value as PublicRow;
}

export class ProviderValidation extends Ability {
  readonly label = `e2e-provider-validation-${randomUUID()}`;
  readonly modelId = `e2e-provider-validation-model-${randomUUID()}`;
  private baseline?: Catalogs;
  private accountId?: string;
  private confirmedAccount?: PublicRow;
  private credentialStatus?: PublicRow;
  private submissionCalls?: Set<string>;
  private deletionCalls?: Set<string>;
  private submissionConfirmed = false;
  private deletionConfirmed = false;
  private readonly confirmations: PublicRow[] = [];
  private callsBefore = new Set<string>();
  private readonly observations: { phase: string; catalogs: Catalogs; mutations: PublicRow[] }[] = [];

  constructor(private readonly electron: UseElectron) { super(); }

  async prepare() {
    if (profileMode !== 'licensed' || resolve(this.electron.profileRoot) !== resolve(licensedProfileRoot) || this.baseline) {
      throw new Error('Provider validation requires a single baseline in the fixture-owned licensed profile');
    }
    this.baseline = await this.catalogs();
    const routing = record(this.baseline.routing.routing);
    if (!Array.isArray(routing.routes)) throw new Error('Provider routing has no routes');
    const chat = routing.routes.map(record).filter(route => route.capability === 'chat');
    if (chat.length !== 1 || record(chat[0]!.primary).modelId !== 'personal/gpt-6-luna'
      || !Array.isArray(chat[0]!.fallbacks) || chat[0]!.fallbacks.length !== 0) {
      throw new Error('Provider validation must preserve the authorized gpt-6-luna default with no fallback');
    }
    this.callsBefore = new Set((await this.listMutationCalls()).map(call => String(call.callId)));
    await this.observe('baseline', this.baseline);
    return { label: this.label, modelId: this.modelId, publicFieldsOnly: this.hasOnlyPublicAccountFields(this.baseline.accounts) };
  }

  async markSubmitted(): Promise<void> {
    if (!this.baseline || this.submissionCalls || !isDeepStrictEqual(await this.catalogs(), this.baseline)) {
      throw new Error('The local provider account requires an unchanged baseline and must not be submitted twice');
    }
    this.submissionCalls = new Set((await this.listMutationCalls()).map(call => String(call.callId)));
  }

  async markDeletionSubmitted(): Promise<void> {
    if (!this.accountId || !this.submissionConfirmed || this.deletionCalls) throw new Error('Only one deletion of the confirmed provider UUID is allowed');
    await this.observeModel();
    this.deletionCalls = new Set((await this.listMutationCalls()).map(call => String(call.callId)));
  }

  async observeEmptyKeyRejection() {
    const catalogs = await this.catalogs();
    await this.observe('empty-key-rejected', catalogs);
    return { unchanged: isDeepStrictEqual(catalogs, this.baseline), publicFieldsOnly: this.hasOnlyPublicAccountFields(catalogs.accounts) };
  }

  async confirmAccount() {
    if (!this.submissionCalls || !this.baseline) throw new Error('No UI provider submission was armed');
    const catalogs = await this.catalogs();
    const account = this.findOwnedAccount(catalogs.accounts);
    if (!account || typeof account.id !== 'string' || account.revision !== 1) throw new Error('The unique local provider account was not committed at revision 1');
    const deadline = Date.now() + 60_000;
    await this.confirmMutation(this.submissionCalls, 'providerAccounts.replace', 'replaceAccount', account.id, 'stored', deadline, 1);
    await this.confirmMutation(this.submissionCalls, 'providerModels.replace', 'replaceModels', account.id, 'stored', deadline);
    this.accountId = account.id;
    this.confirmedAccount = account;
    this.submissionConfirmed = true;
    await this.observeModel();
    const status = await this.read(`/api/provider-accounts/${encodeURIComponent(this.accountId)}/has-api-key`);
    if (Object.keys(status).length !== 1 || typeof status.hasKey !== 'boolean') throw new Error('Credential status must expose only the hasKey boolean');
    this.credentialStatus = status;
    await this.observe('account-and-model-confirmed', await this.catalogs());
    return {
      provider: account.provider, authMode: account.authMode, enabled: account.enabled,
      publicFieldsOnly: this.hasOnlyPublicAccountFields(catalogs.accounts),
      credentialStatusOnly: Object.keys(status).length === 1 && typeof status.hasKey === 'boolean',
      hasNoStoredKey: status.hasKey === false,
    };
  }

  async observeModel(phase = 'committed-model') {
    if (!this.accountId || !this.baseline || !this.submissionConfirmed) throw new Error('The local provider account and model submission were not confirmed');
    const catalogs = await this.catalogs();
    const owned = catalogs.models.filter(model => model.accountId === this.accountId);
    const state = {
      count: owned.length,
      modelMatches: owned[0]?.modelId === this.modelId,
      chatOnly: isDeepStrictEqual(owned[0]?.capabilities, ['chat']),
      otherModelsUnchanged: isDeepStrictEqual(catalogs.models.filter(model => model.accountId !== this.accountId), this.baseline.models),
    };
    await this.observe(phase, catalogs);
    if (state.count !== 1 || !state.modelMatches || !state.chatOnly || !state.otherModelsUnchanged
      || !isDeepStrictEqual(catalogs.accounts.find(account => account.id === this.accountId), this.confirmedAccount)
      || !isDeepStrictEqual(catalogs.accounts.filter(account => account.id !== this.accountId), this.baseline.accounts)
      || !isDeepStrictEqual(catalogs.routing, this.baseline.routing)) {
      throw new Error('The UI submission did not preserve the single chat model, other accounts/models and exact default routing');
    }
    return state;
  }

  async findCleanupTarget(): Promise<boolean> {
    if (!this.baseline) return false;
    if (this.deletionCalls) throw new Error('Provider deletion was already submitted; it must not be repeated');
    const account = this.findOwnedAccount((await this.catalogs()).accounts);
    if (!account) {
      if (this.submissionCalls) throw new Error('Provider submission outcome is unconfirmed; no mutation was repeated and no existing account was deleted');
      return false;
    }
    if (!this.submissionConfirmed) await this.confirmAccount();
    return true;
  }

  async confirmRestored(): Promise<boolean> {
    if (!this.baseline) throw new Error('Provider restoration has no baseline');
    if (this.deletionCalls) {
      if (!this.accountId) throw new Error('Provider deletion has no confirmed account identity');
      await this.confirmMutation(this.deletionCalls, 'providerAccounts.delete', 'deleteAccount', this.accountId, 'deleted', Date.now() + 60_000, 1);
      this.deletionConfirmed = true;
    }
    const catalogs = await this.catalogs();
    await this.observe('restored', catalogs);
    return isDeepStrictEqual(catalogs, this.baseline);
  }

  private findOwnedAccount(accounts: PublicRow[]): PublicRow | undefined {
    const matches = accounts.filter(account => account.label === this.label);
    if (matches.length === 0) return undefined;
    const account = matches[0]!;
    if (!this.baseline || matches.length !== 1 || account.provider !== 'ollama' || account.authMode !== 'local'
      || account.kind !== 'chat' || typeof account.id !== 'string'
      || !/^ollama-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(account.id)
      || this.baseline.accounts.some(previous => previous.id === account.id)
      || (this.accountId !== undefined && account.id !== this.accountId)) {
      throw new Error('The cleanup target does not match this case\'s unique local provider identity');
    }
    return account;
  }

  private async confirmMutation(before: Set<string>, command: string, kind: string, accountId: string, outcome: string, deadline: number, revision?: number): Promise<void> {
    let callId: string | undefined;
    while (Date.now() < deadline) {
      if (!callId) {
        const matches = (await this.listMutationCalls()).filter(call => !before.has(String(call.callId))
          && call.command === command && record(call.detail).accountId === accountId);
        if (matches.length > 1) throw new Error(`Multiple owned ${command} submissions; no resend or blind cleanup`);
        if (matches.length === 1) callId = String(matches[0]!.callId);
      }
      if (callId) {
        const call = await this.read('/api/calls/get', { callId });
        const detail = record(call.detail);
        if (call.callId !== callId || call.module !== 'provider' || call.command !== command || detail.kind !== kind
          || detail.accountId !== accountId || (revision !== undefined && detail.accountRevision !== revision)) {
          throw new Error('The provider mutation receipt changed its exact call, account or revision identity');
        }
        if (['succeeded', 'failed', 'rejected', 'unknown'].includes(String(call.status))) {
          if (!this.confirmations.some(previous => previous.callId === callId)) this.confirmations.push(call);
          await this.saveEvidence();
          if (detail.phase !== 'terminal' || detail.outcome !== outcome || detail.persisted !== 'confirmed'
            || detail.commit !== 'committed' || detail.native === null
            || (detail.diagnostic !== null && record(detail.diagnostic).reason === 'private-transaction-settle-failed')) {
            throw new Error(`Owned ${command} has no confirmed local commit (${String(call.status)}); no resend or blind cleanup`);
          }
          record(detail.native);
          return;
        }
        if (!['received', 'accepted', 'running', 'waiting'].includes(String(call.status))) throw new Error('Provider call status is invalid');
      }
      await delay(200);
    }
    throw new Error(`Owned ${command} did not settle within the original 60000ms budget; no resend or blind cleanup`);
  }

  private async listMutationCalls(): Promise<PublicRow[]> {
    const page = await this.read('/api/calls/list', { module: 'provider', limit: 200 });
    if (!Array.isArray(page.items)) throw new Error('Public provider call catalog is invalid');
    return page.items.map(record).filter(call => mutationCommands.has(String(call.command))).map(call => {
      if (call.module !== 'provider' || typeof call.callId !== 'string' || !/^[a-f0-9]{32}$/.test(call.callId)) throw new Error('Public provider mutation call ID is invalid');
      return call;
    });
  }

  private async catalogs(): Promise<Catalogs> {
    const accounts = await this.read('/api/provider-accounts');
    const models = await this.read('/api/provider-models');
    if (!Array.isArray(accounts.accounts) || !Array.isArray(models.models)) throw new Error('Public provider response has no catalog');
    return { accounts: accounts.accounts.map(record), models: models.models.map(record), routing: await this.read('/api/provider-routing') };
  }

  private hasOnlyPublicAccountFields(accounts: PublicRow[]): boolean {
    return accounts.every(account => Object.keys(account).every(field => publicAccountFields.has(field)));
  }

  private async read(path: string, body?: PublicRow): Promise<PublicRow> {
    const reply = await this.electron.fetchHostApi({ path, method: body ? 'POST' : 'GET', ...(body ? { body } : {}), timeoutMs: 5_000 });
    if (!reply.ok || reply.data.status !== 200 || !reply.data.ok) throw new Error(`Public provider read is unavailable: ${path}`);
    return record(reply.data.json);
  }

  private async observe(phase: string, catalogs: Catalogs): Promise<void> {
    if (!this.hasOnlyPublicAccountFields(catalogs.accounts)) throw new Error('The public account DTO exposed a non-public field');
    const mutations = (await this.listMutationCalls()).filter(call => !this.callsBefore.has(String(call.callId)));
    this.observations.push({ phase, catalogs, mutations });
    await this.saveEvidence();
    const expected = this.submissionConfirmed ? this.confirmations.map(call => call.callId) : [];
    if (!isDeepStrictEqual(mutations.map(call => call.callId).sort(), expected.sort())) {
      throw new Error('Provider browsing, validation or cancellation submitted an unexpected mutation');
    }
  }

  private async saveEvidence(): Promise<void> {
    await writeFile(join(this.electron.outputDirectory, `${this.label}.json`), JSON.stringify({
      label: this.label, modelId: this.modelId, accountId: this.accountId, credentialStatus: this.credentialStatus,
      baseline: this.baseline, callsBefore: [...this.callsBefore], confirmations: this.confirmations, observations: this.observations,
      submissionConfirmed: this.submissionConfirmed, deletionConfirmed: this.deletionConfirmed, modelMessagesSubmitted: 0,
    }, null, 2));
  }
}
