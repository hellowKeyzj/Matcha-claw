import type { CallModule, CallReceipt, CallRecord } from '@/types/call-log';
import { decodeCallChanged } from '@/types/call-log/decode';
import { waitForCallRecord, type CallObservationEvent, type WaitForCallOptions } from '@/types/call-log/wait';
import { getCall } from './call-log';
import { AppError } from './error-model';
import { hostApiFetch } from './host-api';
import { subscribeBrowserRecovery, subscribeHostEvent } from './host-events';

type RetainedCall<M extends CallModule> = {
  /** A foreign or incomplete terminal record must remain observable, not settle the caller. */
  verify: (terminal: CallRecord<M>) => Promise<void>;
  onUnconfirmed: (error: unknown) => void;
};

type RendererWaitOptions<M extends CallModule> = WaitForCallOptions<M> & (
  { resumeOnReconnect?: undefined } | { timeoutMs: null; resumeOnReconnect: RetainedCall<M> }
);

function subscribeCalls(listener: (event: CallObservationEvent) => void, ready?: () => void): () => void {
  const subscriptions: Array<() => void> = [];
  const cleanup = () => { for (const unsubscribe of subscriptions) unsubscribe(); };
  const resync = () => listener('resync');
  try {
    subscriptions.push(subscribeHostEvent('call:changed', (payload) => {
      let change;
      try { change = decodeCallChanged(payload); } catch { return; }
      listener(change);
    }));
    subscriptions.push(subscribeHostEvent('calls:resync', resync));
    subscriptions.push(subscribeHostEvent('runtime-host:restart', resync));
    subscriptions.push(subscribeHostEvent('runtime-host:disconnected', () => listener('disconnected')));
    subscriptions.push(subscribeBrowserRecovery(resync));
    if (ready) {
      subscriptions.push(subscribeHostEvent<{ status?: string }>('runtime-host:status', (status) => {
        if (status?.status === 'running') ready();
      }));
      window.addEventListener('online', resync);
      subscriptions.push(() => window.removeEventListener('online', resync));
    }
  } catch (error) {
    cleanup();
    throw error;
  }
  return cleanup;
}

function interruptedRead(error: unknown): boolean {
  if (!(error instanceof AppError)) return false;
  const status = error.details?.status;
  return status === undefined ? error.code === 'UNAVAILABLE' || error.code === 'NETWORK' || error.code === 'TIMEOUT'
    : status === 503 || status === 504 || status === 408;
}

export async function waitForCall<M extends CallModule>(
  receipt: CallReceipt,
  module: M,
  options?: RendererWaitOptions<M>,
): Promise<CallRecord<M>> {
  let firstRead = true;
  const read = async (callId: string) => {
    const call = await getCall(callId, options?.signal);
    if (firstRead) {
      // A disconnect before subscription can leave HTTP reads available without change hints.
      if (!['succeeded', 'failed', 'rejected', 'unknown'].includes(call.status)) {
        await hostApiFetch('/api/runtime-host/status', { signal: options?.signal });
      }
      firstRead = false;
    }
    return call;
  };
  const recovery = options?.resumeOnReconnect;
  if (!recovery) return waitForCallRecord(receipt, module, read, options, subscribeCalls);

  // Keep the hint subscription even when the read/record cannot currently be verified.
  let listener: ((event: CallObservationEvent) => void) | undefined;
  let wake: (() => void) | undefined;
  let hints = 0;
  let reported = false;
  let disconnected = false;
  const hint = (event: CallObservationEvent) => {
    if (event === 'disconnected') { disconnected = true; return; }
    if (event !== 'resync' && event.callId !== receipt.callId) return;
    hints++;
    disconnected = false;
    listener?.(event);
    wake?.();
  };
  const unsubscribe = subscribeCalls(hint, () => {
    if (disconnected || wake) hint('resync');
    else hints++; // Readiness can race a failed read; don't poll healthy calls on status broadcasts.
  });
  const abort = () => wake?.();
  options.signal?.addEventListener('abort', abort);
  try {
    for (;;) {
      options.signal?.throwIfAborted();
      let readAt: number | undefined;
      try {
        const call = await waitForCallRecord(receipt, module, (id) => { readAt = hints; return read(id); }, options, (next) => {
          listener = next;
          return () => { listener = undefined; };
        });
        await recovery.verify(call);
        return call;
      } catch (error) {
        options.signal?.throwIfAborted();
        if (readAt === undefined) throw error;
        if (!reported && !interruptedRead(error)) { reported = true; recovery.onUnconfirmed(error); }
        if (readAt === hints) {
          await new Promise<void>((resolve) => { wake = resolve; });
          wake = undefined;
        }
      }
    }
  } finally {
    options.signal?.removeEventListener('abort', abort);
    unsubscribe();
  }
}
