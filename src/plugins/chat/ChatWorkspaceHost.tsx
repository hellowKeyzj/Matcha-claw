import { memo, useCallback, useEffect, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { AgentSessionsPane } from '@/plugins/chat/AgentSessionsPane';
import { Chat } from '@/plugins/chat';
import { selectChatWorkspaceLayout, selectSidebarContainerWidth, useLayoutStore } from '@/app/layout/store';
import { CHAT_WORKSPACE_LAYOUT, getSidebarResizeMaxWidth } from '@/app/layout/workspace';
import { useShallow } from 'zustand/react/shallow';
import { isTraceEnabled } from '@/lib/trace-logger';

interface ChatWorkspaceHostProps {
  takeoverMode: 'none' | 'workspace';
}

const STARTUP_TRACE_PREFIX = '[startup-trace]';
const ChatPane = memo(Chat);

export function ChatWorkspaceHost({
  takeoverMode,
}: ChatWorkspaceHostProps) {
  const { t } = useTranslation();
  const workspaceFullscreen = takeoverMode === 'workspace';
  const sidebarVisible = useLayoutStore((state) => state.sidebarVisible);
  const setSidebarWidth = useLayoutStore((state) => state.setSidebarWidth);
  const layoutContainerWidth = useLayoutStore(selectSidebarContainerWidth);
  const workspaceLayout = useLayoutStore(useShallow(selectChatWorkspaceLayout));
  const hostRef = useRef<HTMLDivElement>(null);
  const resizeGestureRef = useRef<{ pointerId: number; element: HTMLDivElement; offset: number; cursor: string; userSelect: string } | null>(null);
  const sessionsVisible = sidebarVisible && workspaceLayout.sidebarOccupiedWidth > 0 && !workspaceFullscreen;

  useLayoutEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const applyResize = () => useLayoutStore.getState().setChatWorkspaceWidth(node.clientWidth);
    applyResize();
    const observer = new ResizeObserver(applyResize);
    observer.observe(node);
    return () => {
      observer.disconnect();
      const store = useLayoutStore.getState();
      store.setChatWorkspaceWidth(0);
      store.setSidePanelResized(false);
    };
  }, []);

  const finishSessionsResize = useCallback(() => {
    const gesture = resizeGestureRef.current;
    if (!gesture) return;
    resizeGestureRef.current = null;
    if (gesture.element.hasPointerCapture(gesture.pointerId)) gesture.element.releasePointerCapture(gesture.pointerId);
    document.body.style.cursor = gesture.cursor;
    document.body.style.userSelect = gesture.userSelect;
  }, []);

  useEffect(() => {
    window.addEventListener('blur', finishSessionsResize);
    return () => {
      window.removeEventListener('blur', finishSessionsResize);
      finishSessionsResize();
    };
  }, [finishSessionsResize, sessionsVisible]);

  const startSessionsResize = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || resizeGestureRef.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeGestureRef.current = {
      pointerId: event.pointerId,
      element: event.currentTarget,
      offset: event.clientX - event.currentTarget.getBoundingClientRect().left,
      cursor: document.body.style.cursor,
      userSelect: document.body.style.userSelect,
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const moveSessionsResize = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = resizeGestureRef.current;
    if (gesture?.pointerId !== event.pointerId) return;
    if (!(event.buttons & 1)) {
      finishSessionsResize();
      return;
    }
    const rect = hostRef.current?.getBoundingClientRect();
    if (rect) setSidebarWidth(event.clientX - rect.left - gesture.offset, layoutContainerWidth);
  };

  useEffect(() => {
    if (!isTraceEnabled()) return;
    console.info(JSON.stringify({
      prefix: STARTUP_TRACE_PREFIX,
      traceScope: 'renderer-boundary',
      source: 'chat-workspace-host',
      phase: 'mounted',
      at: Date.now(),
      takeoverMode,
    }));
  }, [takeoverMode]);

  return (
    <div
      ref={hostRef}
      data-testid="chat-workspace-host"
      data-takeover-mode={takeoverMode}
      className="flex h-full min-w-0 overflow-hidden bg-card"
    >
      <div
        id="chat-sessions-column"
        inert={!sessionsVisible}
        aria-hidden={!sessionsVisible}
        className="h-full min-w-0 shrink-0 overflow-hidden bg-[hsl(var(--shell-surface-muted))]"
        style={{ width: Math.max(0, workspaceLayout.sidebarOccupiedWidth - CHAT_WORKSPACE_LAYOUT.paneResizerWidth), visibility: sessionsVisible ? undefined : 'hidden' }}
      >
        <div className="h-full" style={{ width: workspaceLayout.sidebarWidth, transform: `translateX(${Math.min(0, workspaceLayout.sidebarOccupiedWidth - workspaceLayout.sidebarWidth - CHAT_WORKSPACE_LAYOUT.paneResizerWidth)}px)` }}>
          <AgentSessionsPane />
        </div>
      </div>
      {sessionsVisible ? (
        <div
          role="separator"
          tabIndex={0}
          aria-label={t('common:sidebar.resizeSessions')}
          aria-orientation="vertical"
          aria-controls="chat-sessions-column"
          aria-valuemin={CHAT_WORKSPACE_LAYOUT.sidebarMinWidth}
          aria-valuemax={getSidebarResizeMaxWidth(layoutContainerWidth)}
          aria-valuenow={workspaceLayout.sidebarWidth}
          data-testid="chat-sessions-resizer"
          style={{ width: Math.min(CHAT_WORKSPACE_LAYOUT.paneResizerWidth, workspaceLayout.sidebarOccupiedWidth) }}
          className="group relative shrink-0 touch-none cursor-col-resize bg-[hsl(var(--shell-surface-muted))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onPointerDown={startSessionsResize}
          onPointerMove={moveSessionsResize}
          onPointerUp={finishSessionsResize}
          onPointerCancel={finishSessionsResize}
          onLostPointerCapture={finishSessionsResize}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            const nextWidth = event.key === 'Home' ? CHAT_WORKSPACE_LAYOUT.sidebarMinWidth
              : event.key === 'End' ? getSidebarResizeMaxWidth(layoutContainerWidth)
              : workspaceLayout.sidebarWidth + (event.key === 'ArrowLeft' ? -16 : 16);
            setSidebarWidth(nextWidth, layoutContainerWidth);
          }}
        >
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-px bg-[var(--divider-line)] transition-colors group-hover:bg-[var(--divider-line-hover)]" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1 overflow-hidden bg-card">
        <ChatPane />
      </div>
    </div>
  );
}
