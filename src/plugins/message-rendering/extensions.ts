import type { ComponentType } from 'react';
import type MarkdownIt from 'markdown-it';
import { defineExtensionPoint } from '@/plugin-host/core';
import type { SessionIdentity } from '@/types/desktop/runtime-address';
import type { SessionOwnership } from '@/types/desktop/session-ownership';
import type { SessionAssistantTurnSegment, SessionRenderToolCard } from '@/types/session/tool-card';
import type { AttachedFileMeta } from '@/plugins/message-rendering/attachments';
import type { ToolActivityDisclosure, ToolActivityRenderer } from './tool-renderers/types';
import type { ToolSlot } from './tool-groups';
import type { MessageLightboxState } from './chat-message-parts';
import type { MessageTagView } from './message-tags';

export interface MarkdownExtension {
  readonly id: string;
  readonly install: (renderer: MarkdownIt) => void;
}

export interface MessagePartProps {
  segment: SessionAssistantTurnSegment;
  itemKey: string;
  createdAt?: number;
  renderText?: string;
  tagView?: MessageTagView;
  projectText?: (text: string, complete: boolean) => MessageTagView;
  attachedFiles?: ReadonlyArray<AttachedFileMeta>;
  isStreaming: boolean;
  showThinking: boolean;
  collapseVersion: number;
  toolSlot?: ToolSlot;
  disclosure: ToolActivityDisclosure;
  latestBrowserTools?: ReadonlySet<SessionRenderToolCard>;
  sessionIdentity?: SessionIdentity;
  toolSessionIdentity?: SessionIdentity;
  toolIsImmutable?: boolean;
  endpointSessionId?: string | null;
  onBodyClick: () => void;
  onPreview: (item: MessageLightboxState) => void;
  onOpenFile?: (file: AttachedFileMeta) => boolean | void;
  onOpenToolSurface: (tool: SessionRenderToolCard, identity: SessionIdentity) => void;
  onRuntimeSendMessage?: (text: string) => void | Promise<void>;
  onRuntimeOpenLink?: (url: string) => void | Promise<void>;
  onRefreshMediaTask?: (taskId: string) => Promise<void>;
}

export interface MessagePartRenderer {
  readonly kind: SessionAssistantTurnSegment['kind'];
  readonly priority?: number;
  readonly component: ComponentType<MessagePartProps>;
}

export function resolveMessagePartRenderer(
  kind: SessionAssistantTurnSegment['kind'],
  renderers: readonly MessagePartRenderer[],
): MessagePartRenderer | undefined {
  let selected: MessagePartRenderer | undefined;
  for (const renderer of renderers) {
    if (renderer.kind === kind && (!selected || (renderer.priority ?? 0) > (selected.priority ?? 0))) {
      selected = renderer;
    }
  }
  return selected;
}

export interface ToolRendererContribution {
  readonly id: string;
  readonly priority?: number;
  readonly load: () => Promise<ToolActivityRenderer>;
}

export interface MarkdownContribution {
  readonly id: string;
  readonly load: () => Promise<MarkdownExtension>;
}

export interface ImagePreviewActionProps {
  readonly src: string;
  readonly fileName: string;
  readonly sessionIdentity?: SessionIdentity;
  readonly onClose: () => void;
}

export interface ImagePreviewAction {
  readonly id: string;
  readonly component: ComponentType<ImagePreviewActionProps>;
}

export interface MessageContextTag {
  readonly pluginId: string;
  readonly digest: string;
  readonly tag: string;
}

export interface MessageTagContext {
  readonly role: 'user' | 'assistant';
  readonly sessionIdentity?: SessionIdentity;
  readonly ownership?: SessionOwnership | null;
  readonly source?: { readonly kind: 'team-run'; readonly teamId: string; readonly runId: string };
}

export interface MessageTagPresentation {
  readonly text: string;
  readonly data?: unknown;
}

export interface PresentedMessageTag {
  readonly tag: string;
  readonly body: string;
  readonly complete: boolean;
  readonly presentation: MessageTagPresentation;
  readonly renderer: MessageTagRenderer;
}

export interface MessageTagProps {
  readonly block: PresentedMessageTag;
  readonly sessionIdentity?: SessionIdentity;
  readonly onOpenFile?: (file: AttachedFileMeta) => boolean | void;
  readonly canOpenFilePath?: (path: string) => boolean;
}

export interface MessageTagState {
  readonly streaming: boolean;
  readonly repeated: boolean;
  readonly trailingText: boolean;
}

export interface MessageTagRenderer {
  readonly tag: string;
  readonly matches: (context: MessageTagContext) => boolean;
  readonly present: (body: string, complete: boolean, state: MessageTagState) => MessageTagPresentation | null;
  readonly component?: ComponentType<MessageTagProps>;
}

export const messageTagRenderers = defineExtensionPoint<MessageTagRenderer>('message-rendering.tags');
export const messageContextTags = defineExtensionPoint<MessageContextTag>('message-rendering.context-tags');
export const imagePreviewActions = defineExtensionPoint<ImagePreviewAction>('message-rendering.image-preview-actions');
export const toolRenderers = defineExtensionPoint<ToolRendererContribution>('message-rendering.tools');
export const messageParts = defineExtensionPoint<MessagePartRenderer>('message-rendering.parts');
export const markdownExtensions = defineExtensionPoint<MarkdownContribution>('message-rendering.markdown');
