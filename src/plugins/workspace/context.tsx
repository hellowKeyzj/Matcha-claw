import { createContext, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import i18n from '@/i18n';
import { sessionIdentitiesEqual, validateSessionIdentity, type SessionIdentity } from '@/types/desktop/runtime-address';
import {
  consumePendingGlobalWorkspacePage,
  WORKSPACE_CHAT_SHOW_EVENT,
  WORKSPACE_GLOBAL_PAGE_OPEN_EVENT,
  WORKSPACE_PAGE_OPEN_EVENT,
  type GlobalWorkspacePageRequest,
  type WorkspacePageRequest,
} from './actions';
import type { WorkspaceCloseHandler, WorkspaceController, WorkspaceLayout, WorkspacePage, WorkspacePane, WorkspaceSessionPromotion } from './extensions';
import { getProviderPane, resolveWorkspacePane } from './page-placement';

const DEFAULT_LAYOUT: WorkspaceLayout = { position: 'right', fullscreen: false };

const WorkspaceContext = createContext<Readonly<Record<WorkspacePane, WorkspaceController>> | null>(null);
const WorkspaceSourcePaneContext = createContext<WorkspacePane>('main');

export function WorkspaceSourcePane({ pane, children }: { pane: WorkspacePane; children: ReactNode }) {
  return <WorkspaceSourcePaneContext.Provider value={pane}>{children}</WorkspaceSourcePaneContext.Provider>;
}

type PageLifecycle = {
  handlers: Map<string, WorkspaceCloseHandler>;
  closing: Map<string, { controller: AbortController; promise: Promise<void> }>;
};
type PageScope = PageLifecycle & { key: string; draftId?: string };
type PageState = {
  scope: PageScope;
  pages: readonly WorkspacePage[];
  activePageId: string | null;
  activePageIds: Record<WorkspacePane, string | null>;
  pagePlacements: Record<string, WorkspacePane>;
  open: boolean;
  layout: WorkspaceLayout;
};

function emptyState(scope: PageScope): PageState {
  return { scope, pages: [], activePageId: null, activePageIds: { main: null, side: null }, pagePlacements: {}, open: false, layout: DEFAULT_LAYOUT };
}

function withoutPages(state: PageState, ids: ReadonlySet<string>): PageState {
  const pages = state.pages.filter((page) => !ids.has(page.id));
  if (pages.length === state.pages.length) return state;
  const pagePlacements = Object.fromEntries(pages.map((page) => [page.id, state.pagePlacements[page.id]]));
  const activePageIds = { ...state.activePageIds };
  for (const pane of ['main', 'side'] as const) {
    const active = activePageIds[pane];
    if (!active || !ids.has(active)) continue;
    const index = state.pages.filter((page) => state.pagePlacements[page.id] === pane).findIndex((page) => page.id === active);
    const remaining = pages.filter((page) => pagePlacements[page.id] === pane);
    activePageIds[pane] = pane === 'main' ? null : remaining[Math.min(index, remaining.length - 1)]?.id ?? null;
  }
  const activePageId = state.activePageId && !ids.has(state.activePageId) ? state.activePageId : activePageIds.main ?? activePageIds.side;
  return { ...state, pages, pagePlacements, activePageIds, activePageId };
}

function changeScope(state: PageState, scope: PageScope, sessionIdentity: SessionIdentity | null, promotion?: WorkspaceSessionPromotion): PageState {
  const isPromotion = promotion && state.scope.key === promotion.fromScopeKey
    && state.scope.draftId === promotion.draftId && scope.key === promotion.toScopeKey && scope.draftId === promotion.draftId;
  const removed = new Set(state.pages.filter((page) => page.lifetime !== 'workspace' && !(isPromotion && page.promoteWithDraft)
    && !page.retainOnSessionChange?.(sessionIdentity)).map((page) => page.id));
  return { ...withoutPages(state, removed), scope };
}

function withPageDraft(page: WorkspacePage, previous: WorkspacePage | undefined, draftId?: string): WorkspacePage {
  const workspaceDraftId = page.promoteWithDraft ? previous?.workspaceDraftId ?? draftId : undefined;
  return page.workspaceDraftId === workspaceDraftId ? page : { ...page, workspaceDraftId };
}

function activate(state: PageState, id: string, pane = state.pagePlacements[id], reveal = true): PageState {
  const placed = placePage(state, id, pane);
  const next = { ...placed, activePageId: id, activePageIds: { ...placed.activePageIds, [pane]: id } };
  if (!reveal) return next;
  return pane === 'side' ? { ...next, open: true } : { ...next, layout: leaveSideFullscreen(next.layout) };
}

function leaveSideFullscreen(layout: WorkspaceLayout): WorkspaceLayout {
  return { ...layout, position: layout.position === 'full' ? 'right' : layout.position, fullscreen: false };
}

function placePage(state: PageState, id: string, pane: WorkspacePane): PageState {
  const source = state.pagePlacements[id];
  if (source === pane) return state;
  const pagePlacements = { ...state.pagePlacements, [id]: pane };
  const activePageIds = source && state.activePageIds[source] === id ? { ...state.activePageIds,
    [source]: source === 'main' ? null : state.pages.find((page) => pagePlacements[page.id] === source)?.id ?? null } : state.activePageIds;
  const activePageId = state.activePageId === id ? activePageIds.main ?? activePageIds.side : state.activePageId;
  return { ...state, pagePlacements, activePageIds, activePageId };
}

function clearLifecycle(lifecycle: PageLifecycle): void {
  for (const entry of lifecycle.closing.values()) entry.controller.abort();
  lifecycle.closing.clear();
  lifecycle.handlers.clear();
}

export function WorkspaceProvider({ scopeKey, draftId, promotion, sessionIdentity, children }: {
  scopeKey: string;
  draftId?: string;
  promotion?: WorkspaceSessionPromotion;
  sessionIdentity: SessionIdentity | null;
  children: ReactNode;
}) {
  const scope = useMemo<PageScope>(() => ({ key: scopeKey, draftId, handlers: new Map(), closing: new Map() }), [scopeKey, draftId]);
  const workspaceLifecycle = useMemo<PageLifecycle>(() => ({ handlers: new Map(), closing: new Map() }), []);
  const [stored, setState] = useState(() => emptyState(scope));
  const state = stored.scope === scope ? stored : changeScope(stored, scope, sessionIdentity, promotion);
  if (stored.scope !== scope) setState(state);
  const current = useRef(state);
  useLayoutEffect(() => { current.current = state; }, [state]);
  const alive = useRef(false);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearLifecycle(workspaceLifecycle);
    };
  }, [workspaceLifecycle]);
  useLayoutEffect(() => () => clearLifecycle(scope), [scope]);

  const openPage = useCallback((page: WorkspacePage, options: Parameters<WorkspaceController['openPage']>[1], sourcePane?: WorkspacePane) => {
    const target = resolveWorkspacePane(options?.target, sourcePane);
    setState((previous) => {
      if (previous.scope !== scope) return previous;
      const index = previous.pages.findIndex((entry) => entry.id === page.id);
      const pages = [...previous.pages];
      const nextPage = withPageDraft(page, pages[index], sessionIdentity ? undefined : scope.draftId);
      if (index < 0) pages.push(nextPage);
      else pages[index] = nextPage;
      const pane = target ?? (index < 0 ? page.initialPane ?? 'side' : previous.pagePlacements[page.id]);
      const next = { ...previous, pages,
        open: target === undefined && index < 0 && pane === 'main' && previous.activePageIds.side === null ? false : previous.open };
      return options?.activate === false ? placePage(next, page.id, pane) : activate(next, page.id, pane);
    });
  }, [scope, sessionIdentity]);
  const syncPages = useCallback((providerId: string, updates: readonly WorkspacePage[]) => {
    setState((previous) => {
      if (previous.scope !== scope) return previous;
      const incoming = new Map(updates.map((page) => [page.id, page]));
      const removed = new Set(previous.pages.filter((page) => page.providerId === providerId && !incoming.has(page.id)).map((page) => page.id));
      for (const id of removed) {
        scope.closing.get(id)?.controller.abort();
        workspaceLifecycle.closing.get(id)?.controller.abort();
      }
      const next = withoutPages(previous, removed);
      const pages = next.pages.map((page) => {
        if (page.providerId !== providerId) return page;
        const update = incoming.get(page.id)!;
        incoming.delete(page.id);
        return withPageDraft(update, page, sessionIdentity ? undefined : scope.draftId);
      });
      const pagePlacements = { ...next.pagePlacements };
      const selectedProviderPane = getProviderPane(previous, providerId);
      for (const page of incoming.values()) {
        pages.push(withPageDraft(page, undefined, sessionIdentity ? undefined : scope.draftId));
        pagePlacements[page.id] = page.initialPane ?? selectedProviderPane;
      }
      return { ...next, pages, pagePlacements };
    });
  }, [scope, sessionIdentity, workspaceLifecycle]);
  const activatePage = useCallback((id: string, options: Parameters<WorkspaceController['activatePage']>[1], sourcePane?: WorkspacePane) => {
    const target = resolveWorkspacePane(options?.target, sourcePane);
    setState((previous) => previous.scope === scope && previous.pages.some((page) => page.id === id)
      ? activate(previous, id, target, options?.reveal !== false) : previous);
  }, [scope]);
  const movePage = useCallback((id: string, pane: WorkspacePane) => {
    setState((previous) => {
      if (previous.scope !== scope || !previous.pages.some((page) => page.id === id) || previous.pagePlacements[id] === pane) return previous;
      return activate({ ...previous, layout: leaveSideFullscreen(previous.layout) }, id, pane);
    });
  }, [scope]);
  const showChat = useCallback(() => setState((previous) => previous.scope === scope ? { ...previous,
    activePageIds: { ...previous.activePageIds, main: null }, layout: leaveSideFullscreen(previous.layout) } : previous), [scope]);
  const removePage = useCallback((id: string) => {
    if (current.current.scope !== scope) return;
    scope.closing.get(id)?.controller.abort();
    workspaceLifecycle.closing.get(id)?.controller.abort();
    setState((previous) => previous.scope === scope ? withoutPages(previous, new Set([id])) : previous);
  }, [scope, workspaceLifecycle]);
  const registerCloseHandler = useCallback((id: string, handler: WorkspaceCloseHandler) => {
    const page = current.current.scope === scope ? current.current.pages.find((entry) => entry.id === id) : undefined;
    const lifecycle = page?.lifetime === 'workspace' ? workspaceLifecycle : scope;
    if (lifecycle.handlers.has(id)) throw new Error(i18n.t('common:appFrame.closeOwnerExists'));
    lifecycle.handlers.set(id, handler);
    return () => {
      if (lifecycle.handlers.get(id) !== handler) return;
      lifecycle.handlers.delete(id);
      lifecycle.closing.get(id)?.controller.abort();
    };
  }, [scope, workspaceLifecycle]);
  const closePage = useCallback((id: string): Promise<void> => {
    const page = current.current.scope === scope ? current.current.pages.find((entry) => entry.id === id) : undefined;
    if (!page) return Promise.resolve();
    const lifecycle = page.lifetime === 'workspace' ? workspaceLifecycle : scope;
    const pending = lifecycle.closing.get(id);
    if (pending) return pending.promise;
    const isCurrent = (state: PageState) => (page.lifetime === 'workspace' || state.scope === scope)
      && state.pages.some((entry) => entry.id === id && entry.lifetime === page.lifetime);
    const controller = new AbortController();
    const promise = Promise.resolve().then(async () => {
      const handler = lifecycle.handlers.get(id);
      if (handler) {
        setState((previous) => isCurrent(previous) ? activate(previous, id) : previous);
        if (await handler(controller.signal) !== true) return;
      }
      if (controller.signal.aborted || !alive.current || !isCurrent(current.current)) return;
      await page.onClose?.();
      if (!controller.signal.aborted && alive.current) setState((previous) => isCurrent(previous) ? withoutPages(previous, new Set([id])) : previous);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted && alive.current && isCurrent(current.current)) toast.error(error instanceof Error ? error.message : i18n.t('workspace:closeFailed'));
    }).finally(() => {
      if (lifecycle.closing.get(id)?.controller === controller) lifecycle.closing.delete(id);
    });
    lifecycle.closing.set(id, { controller, promise });
    return promise;
  }, [scope, workspaceLifecycle]);
  const show = useCallback(() => setState((previous) => previous.scope === scope ? { ...previous, open: true } : previous), [scope]);
  const hide = useCallback(() => setState((previous) => previous.scope === scope ? { ...previous, open: false, layout: { ...previous.layout, fullscreen: false } } : previous), [scope]);
  const setLayout = useCallback((patch: Partial<WorkspaceLayout>) => setState((previous) => previous.scope === scope ? { ...previous, layout: { ...previous.layout, ...patch } } : previous), [scope]);

  const select = useEffectEvent(() => {
    const page = current.current.pages.find((entry) => entry.id === current.current.activePageId);
    if (!page?.onSelect) return;
    void Promise.resolve().then(page.onSelect).catch((error: unknown) => {
      if (alive.current && current.current.scope === scope) toast.error(error instanceof Error ? error.message : i18n.t('workspace:openFailed'));
    });
  });
  useEffect(() => { select(); }, [scope, state.activePageId]);
  useEffect(() => {
    window.addEventListener(WORKSPACE_CHAT_SHOW_EVENT, showChat);
    return () => window.removeEventListener(WORKSPACE_CHAT_SHOW_EVENT, showChat);
  }, [showChat]);
  useEffect(() => {
    const receive = (event: Event) => {
      const request = (event as CustomEvent<WorkspacePageRequest>).detail;
      if (!sessionIdentity || !request || validateSessionIdentity(request.sessionIdentity)
        || !sessionIdentitiesEqual(sessionIdentity, request.sessionIdentity)
        || (request.target !== undefined && request.target !== 'main' && request.target !== 'side')) return;
      openPage(request.page, { target: request.target });
    };
    window.addEventListener(WORKSPACE_PAGE_OPEN_EVENT, receive);
    return () => window.removeEventListener(WORKSPACE_PAGE_OPEN_EVENT, receive);
  }, [sessionIdentity, openPage]);
  useEffect(() => {
    const apply = (request: GlobalWorkspacePageRequest | null) => {
      if (!request || (request.target !== undefined && request.target !== 'main' && request.target !== 'side')) return;
      openPage(request.page, { target: request.target });
    };
    apply(consumePendingGlobalWorkspacePage());
    const receive = (event: Event) => {
      consumePendingGlobalWorkspacePage();
      apply((event as CustomEvent<GlobalWorkspacePageRequest>).detail);
    };
    window.addEventListener(WORKSPACE_GLOBAL_PAGE_OPEN_EVENT, receive);
    return () => window.removeEventListener(WORKSPACE_GLOBAL_PAGE_OPEN_EVENT, receive);
  }, [openPage]);

  const navigation = useMemo(() => {
    const forPane = (pane: WorkspacePane): Pick<WorkspaceController, 'openPage' | 'activatePage'> => ({
      openPage: (page, options) => openPage(page, options, pane),
      activatePage: (id, options) => activatePage(id, options, pane),
    });
    return { main: forPane('main'), side: forPane('side') };
  }, [openPage, activatePage]);
  const value = useMemo(() => {
    const workspace = { scopeKey, draftId, sessionIdentity, pages: state.pages, activePageId: state.activePageId,
      activePageIds: state.activePageIds, pagePlacements: state.pagePlacements, open: state.open, layout: state.layout,
      syncPages, movePage, showChat, removePage, closePage, show, hide, setLayout, registerCloseHandler };
    return { main: { ...workspace, ...navigation.main }, side: { ...workspace, ...navigation.side } };
  }, [scopeKey, draftId, sessionIdentity, state, navigation, syncPages, movePage, showChat, removePage, closePage, show, hide, setLayout, registerCloseHandler]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceController {
  const workspace = useContext(WorkspaceContext);
  const pane = useContext(WorkspaceSourcePaneContext);
  if (!workspace) throw new Error('WorkspaceProvider is missing');
  return workspace[pane];
}
