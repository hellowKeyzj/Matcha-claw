import { Fragment, useMemo, type ReactNode } from 'react';
import { useContributions } from '@/plugin-host/react';
import { messageTagRenderers, type MessageTagContext } from './extensions';
import type { MessageTagView as TagView } from './message-tags';
import type { AttachedFileMeta } from './attachments';
import { MessageTagEnvironmentContext } from './message-tag-environment';

export function MessageTagProvider({ context, rawInputLabel, children }: {
  context: Omit<MessageTagContext, 'role'>;
  rawInputLabel?: string;
  children: ReactNode;
}) {
  const renderers = useContributions(messageTagRenderers);
  const value = useMemo(() => ({ renderers, context, rawInputLabel }), [renderers, context, rawInputLabel]);
  return <MessageTagEnvironmentContext.Provider value={value}>{children}</MessageTagEnvironmentContext.Provider>;
}

export function MessageTagView({ view, sessionIdentity, onOpenFile, canOpenFilePath, renderText }: {
  view: TagView;
  sessionIdentity?: MessageTagContext['sessionIdentity'];
  onOpenFile?: (file: AttachedFileMeta) => boolean | void;
  canOpenFilePath?: (path: string) => boolean;
  renderText?: (text: string, key: string) => ReactNode;
}) {
  return view.parts.map((part) => {
    const key = `${part.kind}:${part.start}`;
    if (part.kind === 'text') return <Fragment key={key}>{renderText
      ? renderText(part.text, key)
      : part.text.trim() ? <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{part.text}</p> : null}</Fragment>;
    const Component = part.block.renderer.component;
    if (Component) return <Component key={key} block={part.block} sessionIdentity={sessionIdentity} onOpenFile={onOpenFile} canOpenFilePath={canOpenFilePath} />;
    const text = part.block.presentation.text;
    return text.trim() ? <Fragment key={key}>{renderText
      ? renderText(text, key)
      : <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{text}</p>}</Fragment> : null;
  });
}
