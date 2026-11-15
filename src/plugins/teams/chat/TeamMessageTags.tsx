import { ArrowUpRight, FileImage, FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { buildArtifactPreviewTargetFromPath } from '@/plugins/files/types';
import type { MessageTagProps } from '@/plugins/message-rendering/extensions';
import type { TeamTagData } from './message-tags';

const bodyClass = 'min-w-0 whitespace-pre-wrap break-words text-sm leading-7 [overflow-wrap:anywhere]';
const disclosureClass = 'cursor-pointer break-words rounded-sm text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]';

function TagFiles({ files, onOpenFile, canOpenFilePath, label }: Pick<MessageTagProps, 'onOpenFile' | 'canOpenFilePath'> & { files: string[]; label: string }) {
  const { t } = useTranslation('teams');
  if (!files.length) return null;
  return <ul aria-label={label} className="m-0 min-w-0 list-none space-y-0.5 p-0">
    {files.map((path) => {
      const target = buildArtifactPreviewTargetFromPath(path);
      const Icon = target.contentType === 'image' ? FileImage : FileText;
      const disabled = !onOpenFile || Boolean(canOpenFilePath && !canOpenFilePath(path));
      return <li key={path} className="min-w-0"><button type="button" disabled={disabled}
        aria-label={t('delivery.openFile', { path })} title={path}
        className="group flex min-h-8 min-w-0 max-w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-foreground/80 transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
        onClick={() => !disabled && onOpenFile?.({ fileName: target.fileName, filePath: path, mimeType: target.mimeType, fileSize: 0, preview: null, source: 'message-ref' })}>
        <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 break-words [overflow-wrap:anywhere]">{target.fileName}</span>
        {!disabled && <ArrowUpRight aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />}
      </button></li>;
    })}
  </ul>;
}

export function TeamMessageTag({ block, onOpenFile, canOpenFilePath }: MessageTagProps) {
  const { t } = useTranslation('teams');
  const data = block.presentation.data as TeamTagData;
  if (data.kind === 'pending') return <p role="status" className="text-sm text-muted-foreground">{t('messageTags.pending')}</p>;
  if (data.kind === 'invalid' || data.kind === 'repair') return <details className="min-w-0">
    <summary className={disclosureClass}>{t(`messageTags.${data.kind}`)}</summary>
    <div className={`mt-2 ${bodyClass}`}>{block.body}</div>
  </details>;
  if (data.kind === 'upstream') return <details className="min-w-0">
    <summary className={disclosureClass}>{t('messageTags.upstream')}</summary>
    {data.entries ? <ol className="mt-2 min-w-0 space-y-3">
      {data.entries.map((entry, index) => <li key={index} className="min-w-0 space-y-1">
        {entry.sourceNodeId ? <p className="break-words text-xs text-muted-foreground">{entry.sourceNodeId}</p> : null}
        {entry.kind === 'human_decision' ? <>
          <p className="text-xs font-medium">{t('workspace.humanReview')} · {t(`messageTags.humanDecisions.${entry.decision}`)}</p>
          {entry.note ? <p className={bodyClass}>{entry.note}</p> : null}
        </> : <>
          <p className={bodyClass}>{entry.summary}</p>
          {entry.decision ? <p className="text-xs text-muted-foreground">{t(`messageTags.${entry.decision === 'completed' ? 'completed' : entry.decision === 'rework' ? 'rework' : entry.decision === 'needs_human' ? 'needsHuman' : 'unknown'}`, { decision: entry.decision })}</p> : null}
          <TagFiles files={entry.files} onOpenFile={onOpenFile} canOpenFilePath={canOpenFilePath} label={t('workspace.inputFiles')} />
        </>}
      </li>)}
    </ol> : <div className={`mt-2 ${bodyClass}`}>{block.body}</div>}
  </details>;
  const decision = data.value.decision;
  return <section aria-label={t('messageTags.declaration')} className="min-w-0 space-y-2 border-l-2 border-border/60 py-0.5 pl-3">
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className="font-medium">{t('messageTags.declaration')}</span>
      <span aria-hidden="true">·</span>
      <span className="min-w-0 break-words [overflow-wrap:anywhere]">{t(`messageTags.${decision === 'completed' ? 'completed' : decision === 'rework' ? 'rework' : decision === 'needs_human' ? 'needsHuman' : 'unknown'}`, { decision })}</span>
    </div>
    <p className="m-0 whitespace-pre-wrap break-words text-[13px] leading-6 text-foreground/85 [overflow-wrap:anywhere]">{data.value.summary}</p>
    {data.value.files.length ? <TagFiles files={data.value.files} onOpenFile={onOpenFile} canOpenFilePath={canOpenFilePath} label={t('messageTags.files')} />
      : <p className="text-xs text-muted-foreground">{t('messageTags.noFiles')}</p>}
  </section>;
}
