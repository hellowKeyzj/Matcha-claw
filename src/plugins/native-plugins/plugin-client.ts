import { hostApiFetchDecoded } from '@/lib/host-api';
import { waitForCall } from '@/lib/call-log-await';
import type { CallStatus } from '@/types/call-log';
import { decodeCallReceipt } from '@/types/call-log/receipt';
import type { PluginCallOutcome, PluginConfigurationOutcome } from '@/types/call-log/plugins';
import { pluginRuntime, type PluginConfigurationInput, type PluginOperationInput, type PluginScope } from '@/types/plugins';

export async function configurePlugin(pluginId: string, enabled: boolean, scope?: PluginScope): Promise<PluginConfigurationOutcome> {
  const input = { runtime: pluginRuntime(scope), ...(scope === undefined ? {} : { scope }), pluginId, enabled };
  const { command, status, detail } = await mutate('/api/plugins/configuration', input);
  const requiresPluginId = input.runtime === 'openclaw' && (status === 'succeeded' || status === 'failed');
  if (command !== 'plugins.setEnabled' || detail.kind !== 'configuration' || detail.enabled !== enabled
    || ((requiresPluginId || detail.pluginId !== null) && detail.pluginId !== pluginId)) {
    throw new Error('Invalid plugin configuration identity');
  }
  if (detail.outcome === 'defaultsUnconfirmed') {
    if (status !== 'failed' || input.runtime !== 'openclaw') throw new Error('Invalid plugin terminal outcome');
    return detail.outcome;
  }
  return terminalOutcome(status, detail.outcome);
}

export async function operatePlugin(
  pluginId: string,
  operation: 'install' | 'update' | 'uninstall',
  scope?: PluginScope,
): Promise<PluginCallOutcome> {
  const input = { runtime: pluginRuntime(scope), ...(scope === undefined ? {} : { scope }), pluginId, operation };
  const { status, detail } = await mutate('/api/plugins/operation', input);
  if (detail.kind !== 'operation' || (detail.pluginId !== null && detail.pluginId !== pluginId) || detail.operation !== operation) {
    throw new Error('Invalid plugin operation identity');
  }
  return terminalOutcome(status, detail.outcome);
}

async function mutate(path: string, input: PluginConfigurationInput | PluginOperationInput) {
  const receipt = await hostApiFetchDecoded(path, decodeCallReceipt, { method: 'POST', body: JSON.stringify(input) });
  return waitForCall(receipt, 'plugins');
}

function terminalOutcome(status: CallStatus, outcome: PluginCallOutcome | null): PluginCallOutcome {
  if (status === 'unknown') return 'unknown';
  if (status === 'succeeded' && outcome === 'configured') return outcome;
  if (status === 'rejected' && outcome === 'rejected') return outcome;
  throw new Error('Invalid plugin terminal outcome');
}
