import type { SessionIdentity } from '@/types/desktop/runtime-address';
import type { WorkspacePage, WorkspacePane, WorkspaceSessionPromotion } from './extensions';

export interface WorkspacePageRequest {
  readonly sessionIdentity: SessionIdentity;
  readonly page: WorkspacePage;
  /** Cross-owner requests have no source pane. */
  readonly target?: WorkspacePane;
}

export interface GlobalWorkspacePageRequest {
  readonly page: WorkspacePage;
  readonly target?: WorkspacePane;
}

export const WORKSPACE_PAGE_OPEN_EVENT = 'workspace:open-page';
export const WORKSPACE_GLOBAL_PAGE_OPEN_EVENT = 'workspace:open-global-page';
export const WORKSPACE_CHAT_SHOW_EVENT = 'workspace:show-chat';
export const WORKSPACE_SESSION_PROMOTED_EVENT = 'workspace:session-promoted';

let pendingGlobalWorkspacePage: GlobalWorkspacePageRequest | null = null;

export function promoteWorkspaceSession(promotion: WorkspaceSessionPromotion): void {
  window.dispatchEvent(new CustomEvent(WORKSPACE_SESSION_PROMOTED_EVENT, { detail: promotion }));
}

export function showWorkspaceChat(): void {
  window.dispatchEvent(new Event(WORKSPACE_CHAT_SHOW_EVENT));
}

export function openWorkspacePage(request: WorkspacePageRequest): void {
  window.dispatchEvent(new CustomEvent(WORKSPACE_PAGE_OPEN_EVENT, { detail: request }));
}

export function openGlobalWorkspacePage(request: GlobalWorkspacePageRequest): void {
  pendingGlobalWorkspacePage = request;
  window.dispatchEvent(new CustomEvent(WORKSPACE_GLOBAL_PAGE_OPEN_EVENT, { detail: request }));
}

export function queueGlobalWorkspacePage(request: GlobalWorkspacePageRequest): void {
  pendingGlobalWorkspacePage = request;
}

export function consumePendingGlobalWorkspacePage(): GlobalWorkspacePageRequest | null {
  const next = pendingGlobalWorkspacePage;
  pendingGlobalWorkspacePage = null;
  return next;
}
