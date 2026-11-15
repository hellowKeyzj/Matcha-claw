import type { ComponentType, CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { defineExtensionPoint } from '@/plugin-host/core';
import type { SessionIdentity } from '@/types/desktop/runtime-address';

export interface WorkspaceLayout {
  readonly position: 'left' | 'right' | 'top' | 'full';
  readonly fullscreen: boolean;
}

export type WorkspaceCloseHandler = (signal: AbortSignal) => boolean | Promise<boolean>;

export interface WorkspaceSessionPromotion {
  readonly draftId: string;
  readonly fromScopeKey: string;
  readonly toScopeKey: string;
}

export interface WorkspacePageProps {
  sessionIdentity?: SessionIdentity;
  workspaceDraftId?: string;
  visible: boolean;
  width: number;
  layout: WorkspaceLayout;
  onLayoutChange: (layout: Partial<WorkspaceLayout>) => void;
  onClose: () => void;
  registerCloseHandler: (handler: WorkspaceCloseHandler) => () => void;
  onSendMessage?: (text: string) => void | Promise<void>;
  onOpenLink?: (url: string) => void | Promise<void>;
}

export interface WorkspacePage {
  readonly id: string;
  readonly providerId: string;
  readonly title: string;
  readonly icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  readonly badge?: 'preview';
  readonly initialPane?: WorkspacePane;
  readonly render: (props: WorkspacePageProps) => ReactNode;
  readonly mount?: 'active';
  readonly lifetime?: 'workspace';
  readonly promoteWithDraft?: boolean;
  readonly retainOnSessionChange?: (sessionIdentity: SessionIdentity | null) => boolean;
  readonly workspaceDraftId?: string;
  readonly onSelect?: () => void | Promise<void>;
  readonly onClose?: () => void | Promise<void>;
}

export type WorkspacePane = 'main' | 'side';
export type WorkspacePageTarget = WorkspacePane | 'same' | 'opposite';

export interface WorkspaceController {
  readonly scopeKey: string;
  readonly draftId?: string;
  readonly sessionIdentity: SessionIdentity | null;
  readonly pages: readonly WorkspacePage[];
  readonly activePageId: string | null;
  readonly activePageIds: Readonly<Record<WorkspacePane, string | null>>;
  readonly pagePlacements: Readonly<Record<string, WorkspacePane>>;
  readonly open: boolean;
  readonly layout: WorkspaceLayout;
  /** Relative targets use the caller's pane, not the last active page. */
  openPage(page: WorkspacePage, options?: { activate?: boolean; target?: WorkspacePageTarget }): void;
  syncPages(providerId: string, pages: readonly WorkspacePage[]): void;
  activatePage(id: string, options?: { reveal?: boolean; target?: WorkspacePageTarget }): void;
  movePage(id: string, pane: WorkspacePane): void;
  showChat(): void;
  removePage(id: string): void;
  closePage(id: string): Promise<void>;
  show(): void;
  hide(): void;
  setLayout(patch: Partial<WorkspaceLayout>): void;
  registerCloseHandler(id: string, handler: WorkspaceCloseHandler): () => void;
}

export interface WorkspaceLauncherContext {
  readonly sessionIdentity: SessionIdentity | null;
  readonly scopeKey: string;
  readonly workspace: WorkspaceController;
}

export interface WorkspaceLauncher {
  readonly id: string;
  readonly order: number;
  readonly label: string;
  readonly defaultLabel?: string;
  readonly icon: LucideIcon;
  readonly execute: (context: WorkspaceLauncherContext) => void | Promise<void>;
}

export interface WorkspacePaneStyle {
  readonly header: CSSProperties;
  readonly body: CSSProperties;
  readonly dropTarget: CSSProperties;
}

export interface WorkspacePanelProps {
  readonly visible: boolean;
  readonly width: number;
  readonly mainVisible: boolean;
  readonly mainWidth: number;
  readonly mainActions?: ReactNode;
  readonly mainStyle: WorkspacePaneStyle;
  readonly sideStyle: WorkspacePaneStyle;
  readonly mode: 'docked' | 'overlay';
  readonly onHide: () => void;
  readonly onSendMessage?: (text: string) => void | Promise<void>;
  readonly onOpenLink?: (url: string) => void | Promise<void>;
}

export const workspaceLaunchers = defineExtensionPoint<WorkspaceLauncher>('workspace.launchers');
export const workspacePanels = defineExtensionPoint<{ readonly id: string; readonly component: ComponentType<WorkspacePanelProps> }>('workspace.panels');
