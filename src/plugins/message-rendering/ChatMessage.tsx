import { useMemo, useState, memo } from 'react';
import { useContributions } from '@/plugin-host/react';
import { messageContextTags } from './extensions';
import { readTaggedMessage } from './tagged-context';
import type { ChatUserMessageItem } from '@/plugins/message-rendering/chat-render-item-model';
import { MessageShell } from '@/plugins/message-rendering/chat-message-shell';
import { UserMessageBody } from '@/plugins/message-rendering/user-message-body';
import { useLargeTextContent } from '@/plugins/message-rendering/large-text-loader';
import { ChatImageLightbox } from '@/plugins/message-rendering/ChatImageLightbox';
import { ContentNotices } from '@/plugins/message-rendering/content-notices';
import {
  UserMessageMedia,
  UserMessageMetaBar,
  type MessageLightboxState,
} from '@/plugins/message-rendering/chat-message-parts';
import type { SessionIdentity } from '@/types/desktop/runtime-address';
import type { AttachedFileMeta } from './attachments';
import { MessageTagView } from './message-tag-view';
import { useMessageTagEnvironment } from './message-tag-environment';
import { presentMessageTags } from './message-tags';

export const ChatMessage = memo(function ChatMessage({
  item,
  userAvatarImageUrl,
  sessionIdentity,
  endpointSessionId,
  onReuseMessage,
  onOpenFile,
}: ChatMessageProps) {
  const [lightboxImg, setLightboxImg] = useState<(MessageLightboxState & { sessionIdentity?: SessionIdentity }) | null>(null);
  const contextTags = useContributions(messageContextTags);
  const tagEnvironment = useMessageTagEnvironment();
  const [rawOpen, setRawOpen] = useState(false);
  const largeTextContent = useLargeTextContent({
    initialText: item.text,
    itemKey: item.key,
    largeText: item.largeText,
    sessionIdentity,
    endpointSessionId,
  });
  const message = readTaggedMessage(largeTextContent.text, contextTags, largeTextContent.complete);
  const tagView = useMemo(() => presentMessageTags(message.text, tagEnvironment.renderers,
    { ...tagEnvironment.context, role: 'user' }, largeTextContent.complete), [message.text, tagEnvironment, largeTextContent.complete]);
  const reuseMessage = () => {
    if (!onReuseMessage) return;
    const reuse = (text: string) => onReuseMessage(presentMessageTags(text, tagEnvironment.renderers,
      { ...tagEnvironment.context, role: 'user' }, true).text);
    if (item.largeText) {
      largeTextContent.loadAll(reuse);
    } else {
      reuse(item.text);
    }
  };

  const hasText = !!item.largeText || tagView.visible;
  const hasContexts = message.contexts.length > 0;
  if (!hasText && !hasContexts && item.images.length === 0 && item.attachedFiles.length === 0 && !item.contentNotices?.length) return null;

  return (
    <>
      <MessageShell
        isUser
        userAvatarImageUrl={userAvatarImageUrl}
      >
        <UserMessageMedia
          images={item.images}
          attachedFiles={item.attachedFiles}
          sessionIdentity={sessionIdentity}
          onOpenFile={onOpenFile}
          onPreview={(preview) => setLightboxImg({ ...preview, sessionIdentity })}
        />

        <ContentNotices notices={item.contentNotices} />

        {hasContexts && <div className="space-y-2">
          {message.contexts.map((context, index) => <div key={index} className="max-w-prose space-y-1 break-words text-sm">
            <p className="font-medium">{context.name}</p>
            {context.prompt !== undefined && <p className="whitespace-pre-wrap">{context.prompt}</p>}
          </div>)}
        </div>}

        {hasText && (
          <UserMessageBody
            text={tagView.text}
            loadMoreButton={largeTextContent.loadMoreButton}
          >
            {tagView.changed ? <div className="space-y-3 text-[14px] leading-[1.58]">
              <MessageTagView view={tagView} sessionIdentity={sessionIdentity} onOpenFile={onOpenFile} />
            </div> : undefined}
          </UserMessageBody>
        )}

        {tagEnvironment.rawInputLabel && tagView.changed && <details className="mt-2 text-xs text-muted-foreground" open={rawOpen} onToggle={(event) => setRawOpen(event.currentTarget.open)}>
          <summary className="cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{tagEnvironment.rawInputLabel}</summary>
          {rawOpen && <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{largeTextContent.text}</pre>}
        </details>}

        <UserMessageMetaBar
          timestamp={item.createdAt}
          onReuse={(hasText || hasContexts) && onReuseMessage ? reuseMessage : undefined}
          loading={largeTextContent.loading}
        />
      </MessageShell>

      {lightboxImg && (
        <ChatImageLightbox
          src={lightboxImg.src}
          fileName={lightboxImg.fileName}
          filePath={lightboxImg.filePath}
          mediaReference={lightboxImg.mediaReference}
          mimeType={lightboxImg.mimeType}
          sessionIdentity={lightboxImg.sessionIdentity}
          onClose={() => setLightboxImg(null)}
        />
      )}
    </>
  );
});

interface ChatMessageProps {
  item: ChatUserMessageItem;
  userAvatarImageUrl?: string | null;
  sessionIdentity?: SessionIdentity;
  endpointSessionId?: string | null;
  onReuseMessage?: (text: string) => void;
  onOpenFile?: (file: AttachedFileMeta) => boolean | void;
}
