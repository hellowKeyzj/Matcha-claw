import { create } from 'zustand';
import { CHAT_WORKSPACE_LAYOUT, NAVIGATION_RAIL_WIDTH, clampPaneWidth, getSidebarLayoutContainerWidth, getSidebarResizeMaxWidth, resolveChatWorkspaceLayout, type ChatWindowDockPhase } from './workspace';

interface ViewportRightDockLayout {
  phase: ChatWindowDockPhase;
  dockWidth: number;
  baseWidth: number;
  sidePanelWidth: number;
}

interface LayoutState {
  sidebarVisible: boolean;
  sidePanelResized: boolean;
  sidebarWidth: number;
  chatWorkspaceWidth: number;
  viewportTakeover: boolean;
  viewportRightDockLayout: ViewportRightDockLayout | null;
  setSidebarVisible: (value: boolean) => void;
  setSidePanelResized: (value: boolean) => void;
  toggleSidebar: () => void;
  setSidebarWidth: (value: number, containerWidth: number) => void;
  setChatWorkspaceWidth: (value: number) => void;
  setViewportTakeover: (value: boolean) => void;
  clearViewportTakeover: () => void;
  setViewportRightDockLayout: (value: ViewportRightDockLayout | null) => void;
}

export function selectViewportMainFlexWidth(state: LayoutState): number | null {
  const dock = state.viewportRightDockLayout;
  return dock && dock.dockWidth > 0
    ? Math.max(1, dock.baseWidth - (state.viewportTakeover ? 0 : NAVIGATION_RAIL_WIDTH) + dock.dockWidth)
    : null;
}

export function selectSidebarContainerWidth(state: LayoutState): number {
  const dock = state.viewportRightDockLayout;
  const baseWidth = dock && dock.dockWidth > 0
    ? dock.baseWidth - (state.viewportTakeover ? 0 : NAVIGATION_RAIL_WIDTH)
    : state.chatWorkspaceWidth;
  return getSidebarLayoutContainerWidth(state.chatWorkspaceWidth, baseWidth, dock?.phase === 'open');
}

export function selectChatWorkspaceLayout(state: LayoutState) {
  const sidebar = resolveChatWorkspaceLayout({
    containerWidth: selectSidebarContainerWidth(state),
    sidebarVisible: state.sidebarVisible && !state.viewportTakeover,
    sidebarWidth: state.sidebarWidth,
  });
  const dock = state.viewportRightDockLayout;
  if (!state.sidePanelResized || !dock || dock.phase === 'opening') return sidebar;
  return {
    ...sidebar,
    sidebarOccupiedWidth: Math.min(sidebar.sidebarOccupiedWidth, Math.max(
      0,
      state.chatWorkspaceWidth - dock.sidePanelWidth - CHAT_WORKSPACE_LAYOUT.paneResizerWidth - CHAT_WORKSPACE_LAYOUT.chatMainMinWidth,
    )),
  };
}

export function selectChatContainerWidth(state: LayoutState): number {
  return state.chatWorkspaceWidth - selectChatWorkspaceLayout(state).sidebarOccupiedWidth;
}

const SIDEBAR_VISIBLE_STORAGE_KEY = 'layout:sidebar-visible';
const SIDEBAR_WIDTH_STORAGE_KEY = 'layout:sidebar-width';

function readStoredSidebarVisible(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(SIDEBAR_VISIBLE_STORAGE_KEY);
    if (raw == null) {
      return true;
    }
    return raw !== '0';
  } catch {
    return true;
  }
}

function readStoredSidebarWidth(): number {
  if (typeof window === 'undefined') {
    return CHAT_WORKSPACE_LAYOUT.sidebarDefaultWidth;
  }
  try {
    const raw = Number(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY) || CHAT_WORKSPACE_LAYOUT.sidebarDefaultWidth);
    if (!Number.isFinite(raw)) {
      return CHAT_WORKSPACE_LAYOUT.sidebarDefaultWidth;
    }
    return clampPaneWidth(raw, CHAT_WORKSPACE_LAYOUT.sidebarMinWidth, CHAT_WORKSPACE_LAYOUT.sidebarMaxWidth);
  } catch {
    return CHAT_WORKSPACE_LAYOUT.sidebarDefaultWidth;
  }
}

function persistSidebarVisible(value: boolean) {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(SIDEBAR_VISIBLE_STORAGE_KEY, value ? '1' : '0');
  } catch {
    // ignore localStorage failures
  }
}

function persistSidebarWidth(value: number) {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(value));
  } catch {
    // ignore localStorage failures
  }
}

export const useLayoutStore = create<LayoutState>((set) => ({
  sidebarVisible: readStoredSidebarVisible(),
  sidePanelResized: false,
  sidebarWidth: readStoredSidebarWidth(),
  chatWorkspaceWidth: 0,
  viewportTakeover: false,
  viewportRightDockLayout: null,
  setSidebarVisible: (sidebarVisible) => {
    persistSidebarVisible(sidebarVisible);
    set({ sidebarVisible, sidePanelResized: false });
  },
  setSidePanelResized: (sidePanelResized) => {
    set((state) => state.sidePanelResized === sidePanelResized ? state : { sidePanelResized });
  },
  toggleSidebar: () => {
    set((state) => {
      const sidebarVisible = !state.sidebarVisible || selectChatWorkspaceLayout(state).sidebarOccupiedWidth === 0;
      persistSidebarVisible(sidebarVisible);
      return { sidebarVisible, sidePanelResized: false };
    });
  },
  setSidebarWidth: (value, containerWidth) => {
    const sidebarWidth = clampPaneWidth(
      value,
      CHAT_WORKSPACE_LAYOUT.sidebarMinWidth,
      getSidebarResizeMaxWidth(containerWidth),
    );
    persistSidebarWidth(sidebarWidth);
    set({ sidebarWidth });
  },
  setChatWorkspaceWidth: (chatWorkspaceWidth) => {
    set((state) => state.chatWorkspaceWidth === chatWorkspaceWidth ? state : { chatWorkspaceWidth });
  },
  setViewportTakeover: (viewportTakeover) => {
    set({ viewportTakeover });
  },
  clearViewportTakeover: () => {
    set({ viewportTakeover: false });
  },
  setViewportRightDockLayout: (viewportRightDockLayout) => {
    set((state) => ({ viewportRightDockLayout, sidePanelResized: viewportRightDockLayout ? state.sidePanelResized : false }));
  },
}));
