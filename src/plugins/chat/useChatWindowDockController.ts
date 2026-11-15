import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { selectChatContainerWidth, useLayoutStore } from '@/app/layout/store';
import { invokeIpc } from '@/lib/api-client';
import {
  CHAT_WORKSPACE_LAYOUT,
  clampChatSidePanelWidth,
  type ChatWindowDockPhase,
} from '@/app/layout/workspace';

interface WindowRightDockResult {
  appliedWidth: number;
}

interface WindowRightDockOptions {
  resizeWindow?: boolean;
  currentDockWidth?: number;
}

type ChatWindowDockState =
  | { phase: 'closed' }
  | {
    phase: 'opening' | 'closing';
    sidePanelWidth: number;
    mainWidth: number;
    baseWidth: number;
    appliedDockWidth: number;
  }
  | {
    phase: 'open';
    widthAnchor: { panelWidth: number; dockWidth: number };
    baseWidth: number;
    appliedDockWidth: number;
  };

interface UseChatWindowDockControllerOptions {
  enabled: boolean;
  panelOpen: boolean;
  inline?: boolean;
  preferredWidth: number;
  renderWidth: number;
  containerWidth: number;
  chatLayoutRef: RefObject<HTMLDivElement | null>;
  openPanel: () => void;
  closePanel: () => void;
  setPanelWidth: (width: number, commit?: boolean) => void;
}

function normalizeWidth(width: number): number {
  return Math.max(0, Math.round(width));
}

function normalizePanelWidth(width: number, containerWidth: number): number {
  return clampChatSidePanelWidth(normalizeWidth(width), containerWidth || Number.POSITIVE_INFINITY);
}

function readLayoutWidth(chatLayoutRef: RefObject<HTMLDivElement | null>): number {
  return normalizeWidth(chatLayoutRef.current?.getBoundingClientRect().width ?? window.innerWidth);
}

function readMainWidth(chatLayoutRef: RefObject<HTMLDivElement | null>): number {
  const stageNode = chatLayoutRef.current?.firstElementChild;
  if (stageNode instanceof HTMLElement) {
    const measuredWidth = normalizeWidth(stageNode.getBoundingClientRect().width);
    if (measuredWidth > 0) {
      return measuredWidth;
    }
  }
  return Math.max(1, readLayoutWidth(chatLayoutRef));
}

function resolveDockedMainWidth(layoutWidth: number, sidePanelWidth: number): number {
  return Math.max(1, normalizeWidth(layoutWidth) - sidePanelWidth - CHAT_WORKSPACE_LAYOUT.paneResizerWidth);
}

function resolvePanelWidth(state: Extract<ChatWindowDockState, { phase: 'open' }>, preferredWidth: number, containerWidth: number): number {
  const width = state.appliedDockWidth > 0
    ? state.widthAnchor.panelWidth + state.appliedDockWidth - state.widthAnchor.dockWidth
    : preferredWidth;
  return normalizePanelWidth(width, containerWidth);
}

function getAppliedDockWidth(result: WindowRightDockResult | unknown): number {
  if (!result || typeof result !== 'object' || !('appliedWidth' in result)) {
    return 0;
  }
  const appliedWidth = (result as { appliedWidth: unknown }).appliedWidth;
  return typeof appliedWidth === 'number' && Number.isFinite(appliedWidth)
    ? normalizeWidth(appliedWidth)
    : 0;
}

function waitForNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    let resolved = false;
    const timeoutId = window.setTimeout(finish, 80);
    function finish() {
      if (resolved) {
        return;
      }
      resolved = true;
      window.clearTimeout(timeoutId);
      resolve();
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(finish);
    });
  });
}

function waitForWindowWidth(width: number, direction: 'expand' | 'shrink'): Promise<void> {
  const targetWidth = normalizeWidth(width);
  return new Promise((resolve) => {
    const finish = () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('resize', checkWidth);
      resolve();
    };
    const checkWidth = () => {
      const currentWidth = normalizeWidth(window.innerWidth);
      if (direction === 'expand' ? currentWidth >= targetWidth - 1 : currentWidth <= targetWidth + 1) finish();
    };
    const timeoutId = window.setTimeout(finish, 800);
    window.addEventListener('resize', checkWidth);
    checkWidth();
  });
}

function publishRightDockLayout(phase: ChatWindowDockPhase, dockWidth: number, baseWidth: number, sidePanelWidth: number): void {
  const store = useLayoutStore.getState();
  const layout = { phase, dockWidth: normalizeWidth(dockWidth), baseWidth: Math.max(1, normalizeWidth(baseWidth)), sidePanelWidth };
  const previous = store.viewportRightDockLayout;
  if (previous?.phase === layout.phase && previous.dockWidth === layout.dockWidth && previous.baseWidth === layout.baseWidth && previous.sidePanelWidth === layout.sidePanelWidth) return;
  store.setViewportRightDockLayout(layout);
}

function clearRightDockLayout(): void {
  const store = useLayoutStore.getState();
  if (store.viewportRightDockLayout) store.setViewportRightDockLayout(null);
}

export function useChatWindowDockController({
  enabled,
  panelOpen,
  inline = false,
  preferredWidth,
  renderWidth,
  containerWidth,
  chatLayoutRef,
  openPanel,
  closePanel,
  setPanelWidth,
}: UseChatWindowDockControllerOptions) {
  const [dockState, setDockState] = useState<ChatWindowDockState>({ phase: 'closed' });
  const dockStateRef = useRef(dockState);
  const mountedRef = useRef(true);
  const transitionSeqRef = useRef(0);
  const enabledRef = useRef(enabled && !inline);
  const inlineRef = useRef(inline);
  const panelOpenRef = useRef(panelOpen);
  const preferredWidthRef = useRef(preferredWidth);
  const renderWidthRef = useRef(renderWidth);
  const containerWidthRef = useRef(containerWidth);
  const openPanelRef = useRef(openPanel);
  const closePanelRef = useRef(closePanel);
  const setPanelWidthRef = useRef(setPanelWidth);

  enabledRef.current = enabled && !inline;
  inlineRef.current = inline;
  panelOpenRef.current = panelOpen;
  preferredWidthRef.current = preferredWidth;
  renderWidthRef.current = renderWidth;
  containerWidthRef.current = containerWidth;
  openPanelRef.current = openPanel;
  closePanelRef.current = closePanel;
  setPanelWidthRef.current = setPanelWidth;

  const commitDockState = useCallback((nextState: ChatWindowDockState, preferredWidth = preferredWidthRef.current) => {
    if (nextState.phase === 'opening') {
      publishRightDockLayout('opening', nextState.sidePanelWidth + CHAT_WORKSPACE_LAYOUT.paneResizerWidth, nextState.baseWidth, nextState.sidePanelWidth);
    } else if (nextState.phase !== 'closed') {
      const sidePanelWidth = nextState.phase === 'open'
        ? resolvePanelWidth(nextState, preferredWidth, Number.POSITIVE_INFINITY)
        : nextState.sidePanelWidth;
      publishRightDockLayout(nextState.phase, nextState.appliedDockWidth, nextState.baseWidth, sidePanelWidth);
    } else {
      clearRightDockLayout();
    }
    dockStateRef.current = nextState;
    setDockState((current) => current.phase === 'open' && nextState.phase === 'open'
      && current.baseWidth === nextState.baseWidth && current.appliedDockWidth === nextState.appliedDockWidth
      && current.widthAnchor.panelWidth === nextState.widthAnchor.panelWidth && current.widthAnchor.dockWidth === nextState.widthAnchor.dockWidth
      ? current : nextState);
  }, []);

  const setWindowRightDockWidth = useCallback(async (width: number, options?: WindowRightDockOptions) => {
    try {
      return getAppliedDockWidth(await invokeIpc<WindowRightDockResult>('window:setRightDockWidth', normalizeWidth(width), options));
    } catch (error) {
      console.warn('[chat-side-panel] failed to sync window right dock width', error);
      return 0;
    }
  }, []);

  const openSidePanel = useCallback(async (options?: { flush?: boolean }) => {
    if (!enabledRef.current) {
      openPanelRef.current();
      return;
    }
    const flush = options?.flush !== false;
    if (dockStateRef.current.phase !== 'closed') {
      openPanelRef.current();
      return;
    }

    const seq = ++transitionSeqRef.current;
    const baseWindowWidth = normalizeWidth(window.innerWidth);
    const sidePanelWidth = normalizePanelWidth(preferredWidthRef.current, Number.POSITIVE_INFINITY);
    const requestedDockWidth = sidePanelWidth + CHAT_WORKSPACE_LAYOUT.paneResizerWidth;
    const mainWidth = readMainWidth(chatLayoutRef);
    const openingState: ChatWindowDockState = {
      phase: 'opening',
      sidePanelWidth,
      mainWidth,
      baseWidth: baseWindowWidth,
      appliedDockWidth: 0,
    };
    const beginOpening = () => {
      commitDockState(openingState);
      openPanelRef.current();
    };
    if (flush) {
      flushSync(beginOpening);
    } else {
      beginOpening();
    }

    if (!mountedRef.current || transitionSeqRef.current !== seq || !enabledRef.current) return;
    const appliedDockWidth = await setWindowRightDockWidth(requestedDockWidth, { currentDockWidth: 0 });
    const openingCancelled = () => (
      !mountedRef.current || transitionSeqRef.current !== seq || !enabledRef.current
    );
    if (openingCancelled()) return;
    if (appliedDockWidth > 0) {
      await waitForWindowWidth(baseWindowWidth + appliedDockWidth, 'expand');
      if (openingCancelled()) return;
    }

    const layoutWidth = readLayoutWidth(chatLayoutRef);
    const finalSidePanelWidth = normalizePanelWidth(
      appliedDockWidth > 0
        ? Math.max(CHAT_WORKSPACE_LAYOUT.sidePanelMinWidth, appliedDockWidth - CHAT_WORKSPACE_LAYOUT.paneResizerWidth)
        : preferredWidthRef.current,
      layoutWidth,
    );
    const baseWidth = Math.max(1, normalizeWidth(window.innerWidth) - appliedDockWidth);
    const completeOpening = () => {
      commitDockState({
        phase: 'open',
        widthAnchor: { panelWidth: finalSidePanelWidth, dockWidth: appliedDockWidth },
        baseWidth,
        appliedDockWidth,
      });
    };
    if (flush) {
      flushSync(completeOpening);
    } else {
      completeOpening();
    }
  }, [chatLayoutRef, commitDockState, setWindowRightDockWidth]);

  const closeSidePanel = useCallback(async (options?: { flush?: boolean }) => {
    if (!mountedRef.current) return;
    if (inlineRef.current) {
      closePanelRef.current();
      return;
    }
    const flush = options?.flush !== false;
    const currentState = dockStateRef.current;
    if (currentState.phase === 'closing') return;
    if (currentState.phase === 'closed') {
      closePanelRef.current();
      return;
    }
    const seq = ++transitionSeqRef.current;
    const { appliedDockWidth, baseWidth } = currentState;
    const beginClosing = () => {
      const sidePanelWidth = currentState.phase === 'open'
        ? resolvePanelWidth(currentState, preferredWidthRef.current, readLayoutWidth(chatLayoutRef))
        : currentState.sidePanelWidth;
      commitDockState({ phase: 'closing', sidePanelWidth, mainWidth: readMainWidth(chatLayoutRef), baseWidth, appliedDockWidth });
    };
    if (flush) {
      flushSync(beginClosing);
    } else {
      beginClosing();
    }

    try {
      if (appliedDockWidth > 0 || currentState.phase === 'opening') await waitForNextPaint();
      if (!mountedRef.current || transitionSeqRef.current !== seq) return;
      // A maximized window may still own a normal-window expansion to reclaim on restore.
      await setWindowRightDockWidth(0, { currentDockWidth: appliedDockWidth });
      if (appliedDockWidth > 0) await waitForWindowWidth(baseWidth, 'shrink');
    } finally {
      if (mountedRef.current && transitionSeqRef.current === seq) {
        const completeClosing = () => {
          commitDockState({ phase: 'closed' });
          closePanelRef.current();
        };
        if (flush) {
          flushSync(completeClosing);
        } else {
          completeClosing();
        }
      }
    }
  }, [chatLayoutRef, commitDockState, setWindowRightDockWidth]);

  const toggleSidePanel = useCallback(() => {
    if (panelOpenRef.current || dockStateRef.current.phase !== 'closed') {
      void closeSidePanel();
    } else {
      void openSidePanel();
    }
  }, [closeSidePanel, openSidePanel]);

  const updateSidePanelWidth = useCallback((nextWidth: number | undefined, commit: boolean) => {
    const currentState = dockStateRef.current;
    const store = useLayoutStore.getState();
    const layoutWidth = store.chatWorkspaceWidth > 0 ? selectChatContainerWidth(store) : containerWidthRef.current;
    const currentWidth = currentState.phase === 'open'
      ? resolvePanelWidth(currentState, preferredWidthRef.current, layoutWidth)
      : renderWidthRef.current;
    const requestedWidth = normalizePanelWidth(nextWidth ?? currentWidth, Number.POSITIVE_INFINITY);
    const resizeSidebar = !inlineRef.current && currentState.phase === 'open' && store.chatWorkspaceWidth > 0;
    const sidePanelWidth = normalizePanelWidth(requestedWidth, resizeSidebar ? store.chatWorkspaceWidth : layoutWidth);
    if (resizeSidebar) store.setSidePanelResized(true);
    setPanelWidthRef.current(sidePanelWidth, commit);
    if (inlineRef.current || currentState.phase !== 'open') return;
    commitDockState({
      ...currentState,
      widthAnchor: { panelWidth: sidePanelWidth, dockWidth: currentState.appliedDockWidth },
    }, sidePanelWidth);
  }, [commitDockState]);

  const resizeSidePanelWidth = useCallback((nextWidth: number) => {
    updateSidePanelWidth(nextWidth, false);
  }, [updateSidePanelWidth]);

  const commitSidePanelWidth = useCallback((nextWidth?: number) => {
    updateSidePanelWidth(nextWidth, true);
  }, [updateSidePanelWidth]);

  useEffect(() => {
    let active = true;
    let pending = false;
    let running = false;
    const syncDockedPanelWidth = async () => {
      pending = true;
      if (running) return;
      running = true;
      try {
        while (active && pending) {
          pending = false;
          const currentState = dockStateRef.current;
          if (!enabledRef.current || currentState.phase !== 'open') continue;
          const seq = transitionSeqRef.current;
          const appliedDockWidth = await setWindowRightDockWidth(
            resolvePanelWidth(currentState, preferredWidthRef.current, readLayoutWidth(chatLayoutRef)) + CHAT_WORKSPACE_LAYOUT.paneResizerWidth,
            { resizeWindow: false },
          );
          const latest = dockStateRef.current;
          if (!active || !mountedRef.current || !enabledRef.current || transitionSeqRef.current !== seq || latest.phase !== 'open') continue;
          const baseWidth = Math.max(1, normalizeWidth(window.innerWidth) - appliedDockWidth);
          if (latest.appliedDockWidth === appliedDockWidth && latest.baseWidth === baseWidth) continue;
          const dockResumed = appliedDockWidth > 0 && latest.appliedDockWidth === 0;
          commitDockState({
            ...latest,
            widthAnchor: dockResumed
              ? { panelWidth: normalizePanelWidth(preferredWidthRef.current, readLayoutWidth(chatLayoutRef)), dockWidth: appliedDockWidth }
              : latest.widthAnchor,
            baseWidth,
            appliedDockWidth,
          });
        }
      } finally {
        running = false;
      }
    };
    window.addEventListener('resize', syncDockedPanelWidth);
    return () => {
      active = false;
      window.removeEventListener('resize', syncDockedPanelWidth);
    };
  }, [chatLayoutRef, commitDockState, setWindowRightDockWidth]);

  useLayoutEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      transitionSeqRef.current += 1;
      if (dockStateRef.current.phase !== 'closed') void setWindowRightDockWidth(0);
      dockStateRef.current = { phase: 'closed' };
      clearRightDockLayout();
    };
  }, [setWindowRightDockWidth]);

  useLayoutEffect(() => {
    if (!enabled || inline) {
      if (dockStateRef.current.phase !== 'closed') {
        transitionSeqRef.current += 1;
        commitDockState({ phase: 'closed' });
        void setWindowRightDockWidth(0);
      }
      clearRightDockLayout();
      return;
    }
    if (panelOpen && dockStateRef.current.phase === 'closed') {
      void openSidePanel({ flush: false });
    } else if (!panelOpen && dockStateRef.current.phase !== 'closed') {
      void closeSidePanel({ flush: false });
    }
  }, [closeSidePanel, commitDockState, enabled, inline, openSidePanel, panelOpen, setWindowRightDockWidth]);

  return useMemo(() => {
    const phase: ChatWindowDockPhase = inline ? enabled && panelOpen ? 'open' : 'closed'
      : dockState.phase;
    const sidePanelMounted = phase !== 'closed';
    const sidePanelWidth = inline || dockState.phase === 'closed' ? renderWidth
      : dockState.phase === 'open' ? resolvePanelWidth(dockState, preferredWidth, containerWidth) : dockState.sidePanelWidth;
    const sidePanelMainWidth = inline || dockState.phase === 'closed' ? null
      : dockState.phase === 'open' ? resolveDockedMainWidth(containerWidth, sidePanelWidth) : dockState.mainWidth;
    return {
      phase,
      sidePanelMounted,
      sidePanelExpanded: panelOpen || sidePanelMounted,
      sidePanelMode: 'docked' as const,
      sidePanelWidth,
      sidePanelMainWidth,
      sidePanelVisible: sidePanelMounted,
      toggleSidePanel,
      openSidePanel,
      closeSidePanel,
      resizeSidePanelWidth,
      commitSidePanelWidth,
    };
  }, [closeSidePanel, commitSidePanelWidth, containerWidth, dockState, enabled, inline, openSidePanel, panelOpen, preferredWidth, renderWidth, resizeSidePanelWidth, toggleSidePanel]);
}
