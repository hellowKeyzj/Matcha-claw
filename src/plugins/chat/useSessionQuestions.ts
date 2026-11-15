import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hostCapabilityDescribe, hostSessionQuestionList, hostSessionQuestionRespond } from '@/lib/host-api';
import { subscribeBrowserRecovery } from '@/lib/host-events';
import { useChatStore } from '@/plugins/chat/store';
import { getSessionProjectionWatermark } from '@/plugins/chat/store/store-state-helpers';
import { buildSessionIdentityKey, sessionScope, type SessionIdentity } from '@/types/desktop/runtime-address';
import { isSessionQuestionIdentity, type SessionQuestionAnswer, type SessionQuestionTarget, type SessionQuestionView } from '@/types/session-question';

export type QuestionSubmitIssue = {
  questionKey: string;
  message: 'questions.responseUnknown' | 'questions.responseFailed' | 'questions.responseAlreadySent';
};
type Projection = {
  scopeKey: string;
  questions: SessionQuestionView[];
  confirmed: boolean;
  loadFailed: boolean;
  submitIssue: QuestionSubmitIssue | null;
  submittingId: string | null;
};
const EMPTY: Projection = { scopeKey: '', questions: [], confirmed: false, loadFailed: false, submitIssue: null, submittingId: null };
export function sessionQuestionKey(target: SessionQuestionTarget): string {
  return JSON.stringify([target.sessionId, target.instanceId, target.nativeRequestId]);
}
export function useSessionQuestions(identityInput: SessionIdentity | null | undefined, endpointSessionId: string | null | undefined,
  active: boolean, ready: boolean, recoveryKey: string) {
  const scopeKey = active && isSessionQuestionIdentity(identityInput) && endpointSessionId
    ? JSON.stringify([buildSessionIdentityKey(identityInput), endpointSessionId]) : '';
  const identity = useMemo(() => scopeKey ? identityInput : null, [scopeKey]);
  const currentScope = useRef(scopeKey);
  const runtimeReady = useRef(ready);
  currentScope.current = scopeKey;
  runtimeReady.current = ready;
  const [projection, setProjection] = useState(EMPTY);
  const lane = useRef<{
    scopeKey: string;
    invalidate: () => void;
    refresh: () => void;
    respond: (target: SessionQuestionTarget, answer: SessionQuestionAnswer) => Promise<void>;
  } | null>(null);
  useEffect(() => {
    if (!identity || !scopeKey || !endpointSessionId) {
      lane.current = null;
      setProjection(EMPTY);
      return;
    }
    let live = true;
    let inFlight = false;
    let dirty = false;
    let revision = 0;
    // A manual refresh can clear only the issue shown when it was requested.
    let acknowledgedIssue: QuestionSubmitIssue | null = null;
    let state: Projection = { ...EMPTY, scopeKey };
    const isCurrent = () => live && currentScope.current === scopeKey;
    const publish = (patch: Partial<Projection>) => {
      if (!isCurrent()) return;
      state = { ...state, ...patch };
      setProjection(state);
    };
    const read = async () => {
      if (!isCurrent() || !runtimeReady.current || inFlight || state.submittingId) return;
      inFlight = true;
      dirty = false;
      const readRevision = revision;
      try {
        const { capability } = await hostCapabilityDescribe({ id: 'session.question', scope: sessionScope(identity) });
        if (!isCurrent() || revision !== readRevision || !runtimeReady.current) return;
        if (capability.availability !== 'available' || !['sessions.questions.list', 'sessions.questions.respond'].every(
          (id) => capability.operations.some((operation) => operation.id === id))) {
          publish({ questions: [], confirmed: false, loadFailed: false });
          return;
        }
        const result = await hostSessionQuestionList({ sessionIdentity: identity, endpointSessionId });
        if (!isCurrent() || revision !== readRevision || !runtimeReady.current) return;
        if (result.outcome !== 'listed') {
          publish({ confirmed: false, loadFailed: result.outcome !== 'unsupported' });
          return;
        }
        publish({
          questions: result.questions,
          confirmed: true,
          loadFailed: false,
          submitIssue: state.submitIssue === acknowledgedIssue ? null : state.submitIssue,
        });
        acknowledgedIssue = null;
      } catch {
        if (isCurrent() && revision === readRevision) publish({ confirmed: false, loadFailed: true });
      } finally {
        inFlight = false;
        if (dirty) void read();
      }
    };
    function invalidate() {
      if (!isCurrent()) return;
      revision += 1;
      dirty = true;
      if (state.confirmed) publish({ confirmed: false });
      void read();
    }
    function refresh() {
      if (!isCurrent()) return;
      acknowledgedIssue = state.submitIssue;
      invalidate();
    }
    const respond = async (target: SessionQuestionTarget, answer: SessionQuestionAnswer) => {
      if (!isCurrent() || state.submittingId) return;
      const questionKey = sessionQuestionKey(target);
      if (!runtimeReady.current || !state.confirmed || !state.questions.some((question) => sessionQuestionKey(question.target) === questionKey)) {
        publish({ submitIssue: { questionKey, message: 'questions.responseFailed' } });
        return;
      }
      revision += 1;
      dirty = true;
      publish({ submittingId: questionKey, confirmed: false, submitIssue: null });
      try {
        const result = await hostSessionQuestionRespond({ sessionIdentity: identity, target, answer });
        if (!isCurrent()) return;
        const receipt = 'receipt' in result ? result.receipt : undefined;
        const delivered = receipt?.delivery === 'sent';
        const attemptDelivery = 'responseAttemptDelivery' in result ? result.responseAttemptDelivery : undefined;
        // The receipt describes the question; attempt delivery describes this click.
        const unknown = attemptDelivery === undefined ? result.outcome === 'unknown' : attemptDelivery !== 'notSent' && attemptDelivery !== 'writeFailed';
        const message = delivered ? 'questions.responseAlreadySent' : unknown ? 'questions.responseUnknown' : 'questions.responseFailed';
        publish({
          questions: delivered ? state.questions.filter((question) => sessionQuestionKey(question.target) !== questionKey) : state.questions,
          submitIssue: result.outcome === 'responded' ? null : { questionKey, message },
        });
      } catch {
        publish({ submitIssue: { questionKey, message: 'questions.responseUnknown' } });
      } finally {
        publish({ submittingId: null });
        void read();
      }
    };
    lane.current = { scopeKey, invalidate, refresh, respond };
    publish({});
    const unsubscribe = subscribeBrowserRecovery(invalidate);
    let watermark = getSessionProjectionWatermark(useChatStore.getState, identity);
    const unsubscribeSession = useChatStore.subscribe(() => {
      const next = getSessionProjectionWatermark(useChatStore.getState, identity);
      if (next !== watermark) { watermark = next; invalidate(); }
    });
    return () => { live = false; unsubscribe(); unsubscribeSession(); if (lane.current?.scopeKey === scopeKey) lane.current = null; };
  }, [endpointSessionId, identity, scopeKey]);
  useEffect(() => { lane.current?.invalidate(); }, [ready, recoveryKey, scopeKey]);
  const refresh = useCallback(() => { if (lane.current?.scopeKey === scopeKey) lane.current.refresh(); }, [scopeKey]);
  const respond = useCallback(async (target: SessionQuestionTarget, answer: SessionQuestionAnswer) => {
    if (!scopeKey || lane.current?.scopeKey !== scopeKey) return;
    await lane.current.respond(target, answer);
  }, [scopeKey]);
  const current = projection.scopeKey === scopeKey ? projection : EMPTY;
  return { ...current, scopeKey, confirmed: current.confirmed && ready, refresh, respond };
}
