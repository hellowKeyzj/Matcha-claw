import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  Download,
  ImagePlus,
  Info,
  Loader2,
  Play,
  Plus,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { invokeIpc } from '@/lib/api-client';
import { useAccountStore } from '@/plugins/account/stores/account';
import {
  collectDiagnosticsArchive,
  exportDiagnosticsArchive,
} from '@/plugins/settings/services/diagnostics-archive';
import type { WorkspacePageProps } from '@/plugins/workspace/extensions';
import { FEEDBACK_LIMITS } from '@/types/desktop/feedback';
import {
  fileToBase64,
  releaseFeedbackAttachments,
  stageFeedbackAttachment,
  submitFeedbackIssue,
  type FeedbackKind,
  type FeedbackSeverity,
  type SubmitFeedbackIssueResult,
} from './api';

type MediaAttachmentItem = Readonly<{
  localId: string;
  attachmentId: string | null;
  category: 'image' | 'video';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  previewUrl: string;
  staging: boolean;
}>;

type SubmitPhase = 'idle' | 'diagnostics' | 'submitting';

const ALLOWED_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const ALLOWED_VIDEO_EXT = new Set(['.mp4', '.webm', '.mov']);

function classifyMediaFile(file: File): 'image' | 'video' | null {
  const mime = (file.type || '').split(';', 1)[0].trim().toLowerCase();
  if (
    mime === 'image/png'
    || mime === 'image/jpeg'
    || mime === 'image/jpg'
    || mime === 'image/webp'
    || mime === 'image/gif'
  ) {
    return 'image';
  }
  if (mime === 'video/mp4' || mime === 'video/webm' || mime === 'video/quicktime') {
    return 'video';
  }
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (ALLOWED_IMAGE_EXT.has(ext)) return 'image';
  if (ALLOWED_VIDEO_EXT.has(ext)) return 'video';
  return null;
}

function formatPlatform(platform: string | undefined): string {
  if (platform === 'win32') return 'Windows';
  if (platform === 'darwin') return 'macOS';
  if (platform === 'linux') return 'Linux';
  return platform || 'Desktop';
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FeedbackWorkspacePage({ visible, onClose, registerCloseHandler }: WorkspacePageProps) {
  const { t, i18n } = useTranslation('feedback');
  const navigate = useNavigate();
  const location = useLocation();
  const accountStatus = useAccountStore((state) => state.status);
  const accountUser = useAccountStore((state) => state.user);
  const isSignedIn = accountStatus === 'signedIn' && Boolean(accountUser);

  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [severity, setSeverity] = useState<FeedbackSeverity>('major');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [diagInfoOpen, setDiagInfoOpen] = useState(false);
  const [attachments, setAttachments] = useState<MediaAttachmentItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [previewItem, setPreviewItem] = useState<MediaAttachmentItem | null>(null);
  const [submitPhase, setSubmitPhase] = useState<SubmitPhase>('idle');
  const [receipt, setReceipt] = useState<SubmitFeedbackIssueResult | null>(null);
  const [exportingLocal, setExportingLocal] = useState(false);
  const [appVersion, setAppVersion] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const diagWrapRef = useRef<HTMLDivElement>(null);
  const attachmentsRef = useRef<MediaAttachmentItem[]>(attachments);
  attachmentsRef.current = attachments;

  const isStagingAny = attachments.some((item) => item.staging);
  const busy = submitPhase !== 'idle';
  const busyRef = useRef(busy);
  busyRef.current = busy;

  // Prevent closing the tab while a submission is actively in flight.
  useEffect(() => registerCloseHandler(() => !busyRef.current), [registerCloseHandler]);

  // Read live app version for the on-demand diagnostics popover.
  useEffect(() => {
    let active = true;
    void invokeIpc<string>('app:version')
      .then((version) => {
        if (active && typeof version === 'string' && version.trim()) {
          setAppVersion(version.startsWith('v') ? version : `v${version}`);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  // Close diagnostics popover on outside click.
  useEffect(() => {
    if (!diagInfoOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!diagWrapRef.current?.contains(event.target as Node)) {
        setDiagInfoOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [diagInfoOpen]);

  // Dismiss open lightbox or diagnostics popover on Escape while this tab is visible.
  useEffect(() => {
    if (!visible || (!previewItem && !diagInfoOpen)) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (previewItem) {
        setPreviewItem(null);
      } else if (diagInfoOpen) {
        setDiagInfoOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [diagInfoOpen, previewItem, visible]);

  // Clean up object URLs and unsubmitted staged temp files when the page unmounts.
  useEffect(() => {
    return () => {
      const current = attachmentsRef.current;
      for (const item of current) {
        URL.revokeObjectURL(item.previewUrl);
      }
      const stagedIds = current
        .map((item) => item.attachmentId)
        .filter((id): id is string => Boolean(id));
      if (stagedIds.length > 0) {
        void releaseFeedbackAttachments(stagedIds);
      }
    };
  }, []);

  const addMediaFiles = useCallback(async (files: FileList | File[]) => {
    if (busyRef.current) return;
    const incoming = Array.from(files);
    if (incoming.length === 0) return;

    const remainingSlots = FEEDBACK_LIMITS.mediaCount - attachmentsRef.current.length;
    if (remainingSlots <= 0) {
      toast.error(t('errors.tooManyAttachments'));
      return;
    }

    const accepted: Array<{ file: File; category: 'image' | 'video' }> = [];
    let totalBytes = attachmentsRef.current.reduce((sum, item) => sum + item.sizeBytes, 0);
    for (const file of incoming) {
      if (accepted.length >= remainingSlots) {
        toast.error(t('errors.tooManyAttachments'));
        break;
      }
      const category = classifyMediaFile(file);
      if (!category) {
        toast.error(t('errors.unsupportedType'));
        continue;
      }
      if (category === 'image' && file.size > FEEDBACK_LIMITS.imageBytes) {
        toast.error(t('errors.imageTooLarge'));
        continue;
      }
      if (category === 'video' && file.size > FEEDBACK_LIMITS.videoBytes) {
        toast.error(t('errors.videoTooLarge'));
        continue;
      }
      if (totalBytes + file.size > FEEDBACK_LIMITS.totalBytes) {
        toast.error(t('errors.totalTooLarge'));
        continue;
      }
      totalBytes += file.size;
      accepted.push({ file, category });
    }

    if (accepted.length === 0) return;

    const optimisticItems: MediaAttachmentItem[] = accepted.map(({ file, category }) => ({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      attachmentId: null,
      category,
      fileName: file.name || (category === 'image' ? 'screenshot.png' : 'recording.mp4'),
      mimeType: file.type || (category === 'image' ? 'image/png' : 'video/mp4'),
      sizeBytes: file.size,
      previewUrl: URL.createObjectURL(file),
      staging: true,
    }));

    setAttachments((prev) => [...prev, ...optimisticItems]);

    await Promise.all(
      accepted.map(async ({ file }, index) => {
        const item = optimisticItems[index];
        try {
          const base64 = await fileToBase64(file);
          const staged = await stageFeedbackAttachment({
            fileName: item.fileName,
            mimeType: item.mimeType,
            base64,
          });
          setAttachments((prev) =>
            prev.map((entry) =>
              entry.localId === item.localId
                ? {
                  ...entry,
                  attachmentId: staged.attachmentId,
                  mimeType: staged.mimeType,
                  sizeBytes: staged.sizeBytes,
                  staging: false,
                }
                : entry,
            ),
          );
        } catch {
          URL.revokeObjectURL(item.previewUrl);
          setAttachments((prev) => prev.filter((entry) => entry.localId !== item.localId));
          toast.error(t('errors.stageFailed'));
        }
      }),
    );
  }, [t]);

  const removeAttachment = useCallback((localId: string) => {
    const target = attachmentsRef.current.find((item) => item.localId === localId);
    if (!target) return;
    URL.revokeObjectURL(target.previewUrl);
    setAttachments((prev) => prev.filter((item) => item.localId !== localId));
    if (previewItem?.localId === localId) {
      setPreviewItem(null);
    }
    if (target.attachmentId) {
      void releaseFeedbackAttachments([target.attachmentId]);
    }
  }, [previewItem]);

  const handlePaste = useCallback((event: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(event.clipboardData?.items ?? []);
    const mediaFiles = items
      .filter((item) => item.type.startsWith('image/') || item.type.startsWith('video/'))
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file));
    if (mediaFiles.length > 0) {
      event.preventDefault();
      void addMediaFiles(mediaFiles);
      toast.success(t('toast.pasted', { count: mediaFiles.length }));
    }
  }, [addMediaFiles, t]);

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragOver(false);
    }
  }, []);

  const handleDrop = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (event.dataTransfer?.files?.length) {
      void addMediaFiles(event.dataTransfer.files);
    }
  }, [addMediaFiles]);

  const handleSubmit = useCallback(async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      toast.error(t('errors.titleRequired'));
      titleInputRef.current?.focus();
      return;
    }
    if (isStagingAny || busy) return;

    let diagnosticsArchiveId: string | undefined;
    if (includeDiagnostics) {
      setSubmitPhase('diagnostics');
      try {
        const archive = await collectDiagnosticsArchive();
        if (archive.bytes > FEEDBACK_LIMITS.diagnosticsBytes) {
          setSubmitPhase('idle');
          toast.error(t('errors.diagnosticsTooLarge'));
          return;
        }
        const mediaBytes = attachmentsRef.current.reduce((sum, item) => sum + item.sizeBytes, 0);
        if (mediaBytes + archive.bytes > FEEDBACK_LIMITS.totalBytes) {
          setSubmitPhase('idle');
          toast.error(t('errors.totalTooLarge'));
          return;
        }
        diagnosticsArchiveId = archive.archiveId;
      } catch {
        setSubmitPhase('idle');
        toast.error(t('errors.diagnosticsFailed'));
        return;
      }
    }

    setSubmitPhase('submitting');
    try {
      const stagedIds = attachmentsRef.current
        .map((item) => item.attachmentId)
        .filter((id): id is string => Boolean(id));
      const result = await submitFeedbackIssue({
        title: cleanTitle,
        description: description.trim(),
        kind,
        severity: kind === 'feature' ? 'minor' : severity,
        attachmentIds: stagedIds,
        diagnosticsArchiveId,
        clientRoute: location.pathname,
        clientLocale: i18n.language || navigator.language || 'en',
      });
      for (const item of attachmentsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
      attachmentsRef.current = [];
      setAttachments([]);
      setReceipt(result);
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t('errors.submitFailed'));
    } finally {
      setSubmitPhase('idle');
    }
  }, [busy, description, i18n.language, includeDiagnostics, isStagingAny, kind, location.pathname, severity, t, title]);

  const handleComposerKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      void handleSubmit();
    }
  }, [handleSubmit]);

  const handleReset = useCallback(() => {
    setReceipt(null);
    setTitle('');
    setDescription('');
    setKind('bug');
    setSeverity('major');
    setIncludeDiagnostics(true);
    setTimeout(() => titleInputRef.current?.focus(), 0);
  }, []);

  const handleLocalDiagnosticsExport = useCallback(async () => {
    setExportingLocal(true);
    try {
      const archive = await collectDiagnosticsArchive();
      const result = await exportDiagnosticsArchive(archive.archiveId);
      if (result.status === 'saved') {
        toast.success(t('guest.exported'));
      } else if (result.status === 'cancelled') {
        toast.info(t('guest.exportCancelled'));
      } else {
        toast.error(t('guest.exportFailed'));
      }
    } catch {
      toast.error(t('guest.exportFailed'));
    } finally {
      setExportingLocal(false);
    }
  }, [t]);

  if (!isSignedIn) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-card px-6 py-8">
        <div className="mx-auto my-auto flex w-full max-w-[400px] flex-col items-center py-4 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-500">
            <User className="h-5 w-5" />
          </div>
          <h2 className="text-[15px] font-semibold text-foreground">{t('guest.title')}</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{t('guest.subtitle')}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              {t('guest.signIn')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={exportingLocal}
              onClick={() => { void handleLocalDiagnosticsExport(); }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-secondary/40 px-4 text-xs font-medium text-foreground transition-colors hover:bg-secondary disabled:opacity-50"
            >
              {exportingLocal ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              {exportingLocal ? t('guest.exporting') : t('guest.exportLocal')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (receipt) {
    const receiptSummary = receipt.attachmentCount > 0 && receipt.hasDiagnostics
      ? t('receipt.withBoth', { count: receipt.attachmentCount })
      : receipt.attachmentCount > 0
        ? t('receipt.withMedia', { count: receipt.attachmentCount })
        : receipt.hasDiagnostics
          ? t('receipt.withDiagnostics')
          : t('receipt.plain');

    return (
      <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-card px-6 py-8">
        <div className="mx-auto my-auto flex w-full max-w-[400px] flex-col items-center py-4 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-500">
            <Check className="h-5 w-5 stroke-[2.4]" />
          </div>
          <div className="font-mono text-2xl font-bold tracking-tight text-foreground">#{receipt.id}</div>
          <h2 className="mt-1.5 line-clamp-2 text-[15px] font-semibold text-foreground">{receipt.title}</h2>
          <p className="mt-1.5 text-xs text-muted-foreground">{receiptSummary}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
            >
              {t('actions.submitAnother')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center rounded-full border border-border bg-secondary/40 px-4 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              {t('actions.done')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const submitLabel = submitPhase === 'diagnostics'
    ? t('actions.collectingDiagnostics')
    : submitPhase === 'submitting'
      ? t('actions.submitting')
      : isStagingAny
        ? t('composer.uploading')
        : t('actions.submit');

  return (
    <div
      className="relative flex h-full min-h-0 flex-col bg-card"
      onPaste={handlePaste}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onKeyDown={handleComposerKeyDown}
    >
      {dragOver && (
        <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-500/70 bg-emerald-500/10 text-emerald-600 backdrop-blur-[2px] dark:text-emerald-300">
          <Upload className="h-6 w-6" />
          <span className="text-sm font-semibold">{t('composer.dropHint')}</span>
        </div>
      )}

      {/* Full-width slim type & severity toolbar */}
      <div className="shrink-0 border-b border-border/60 px-6 py-3">
        <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-center justify-between gap-2.5">
          <div
            role="radiogroup"
            aria-label={t('tabTitle')}
            className="inline-flex items-center gap-0.5 rounded-full border border-border/80 bg-secondary/75 p-0.5"
          >
            {(
              [
                { id: 'bug', dot: 'bg-rose-500' },
                { id: 'feature', dot: 'bg-emerald-500' },
                { id: 'experience', dot: 'bg-amber-500' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={kind === opt.id}
                onClick={() => setKind(opt.id)}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all',
                  kind === opt.id
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span className={cn('h-[6px] w-[6px] rounded-full', opt.dot)} />
                {t(`kind.${opt.id}`)}
              </button>
            ))}
          </div>

          {kind !== 'feature' && (
            <div className="inline-flex items-center gap-1">
              {(['minor', 'major', 'blocker'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverity(sev)}
                  className={cn(
                    'inline-flex h-7 items-center rounded-full border px-2.5 text-xs font-medium transition-colors',
                    severity === sev
                      ? sev === 'blocker'
                        ? 'border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-400'
                        : sev === 'major'
                          ? 'border-orange-500/35 bg-orange-500/12 text-orange-600 dark:text-orange-400'
                          : 'border-border bg-secondary text-foreground'
                      : 'border-transparent text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  {t(`severity.${sev}`)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full-bleed borderless writing canvas */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="mx-auto flex min-h-0 w-full max-w-[820px] flex-1 flex-col px-6 pb-4 pt-6">
          <input
            ref={titleInputRef}
            type="text"
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t('composer.titlePlaceholder')}
            className="w-full shrink-0 border-0 border-b border-border/50 bg-transparent pb-3.5 text-[20px] font-semibold tracking-tight text-foreground outline-none transition-colors placeholder:font-medium placeholder:text-muted-foreground/55 focus:border-foreground/25"
          />

          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t('composer.bodyPlaceholder')}
            className="mt-4 min-h-0 w-full flex-1 resize-none overflow-y-auto border-0 bg-transparent text-[14.5px] leading-[1.78] text-foreground outline-none placeholder:text-muted-foreground/55"
          />
        </div>
      </div>

      {/* Conditional attachment thumbnail strip docked directly above the footer */}
      {attachments.length > 0 && (
        <div className="shrink-0 border-t border-border/50 bg-secondary/15 px-6 py-3">
          <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-center gap-2.5">
            {attachments.map((item) => (
              <div
                key={item.localId}
                className="group relative h-[64px] w-[100px] shrink-0 overflow-hidden rounded-xl border border-border bg-card transition-transform hover:-translate-y-0.5"
              >
                <button
                  type="button"
                  className="h-full w-full focus-visible:outline-none"
                  aria-label={t('composer.previewAttachment')}
                  onClick={() => setPreviewItem(item)}
                >
                  {item.category === 'image' ? (
                    <img src={item.previewUrl} alt={item.fileName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-secondary text-muted-foreground">
                      <Play className="h-4 w-4 fill-current" />
                      <span className="max-w-[88px] truncate px-1 font-mono text-[10px]">
                        {formatSize(item.sizeBytes)}
                      </span>
                    </div>
                  )}
                </button>

                {item.staging && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                )}

                <button
                  type="button"
                  aria-label={t('composer.removeAttachment')}
                  disabled={busy}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeAttachment(item.localId);
                  }}
                  className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity hover:bg-rose-500 group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}

            {attachments.length < FEEDBACK_LIMITS.mediaCount && (
              <button
                type="button"
                disabled={busy}
                title={t('composer.addMediaTitle')}
                aria-label={t('composer.addMediaTitle')}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-[64px] w-[64px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed border-border text-muted-foreground transition-colors hover:border-emerald-500/60 hover:bg-emerald-500/5 hover:text-emerald-600 dark:hover:text-emerald-400"
              >
                <Plus className="h-4 w-4" />
                <span className="font-mono text-[10px] font-medium">
                  {attachments.length}/{FEEDBACK_LIMITS.mediaCount}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Grounded full-width bottom action bar */}
      <div className="shrink-0 border-t border-border/60 bg-secondary/20 px-6 py-3.5">
        <div className="mx-auto flex w-full max-w-[820px] flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || attachments.length >= FEEDBACK_LIMITS.mediaCount}
              title={t('composer.addMediaTitle')}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card/80 px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{t('composer.addMedia')}</span>
              {attachments.length > 0 && (
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {attachments.length}/{FEEDBACK_LIMITS.mediaCount}
                </span>
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) {
                  void addMediaFiles(event.target.files);
                }
                event.target.value = '';
              }}
            />

            <span aria-hidden="true" className="h-4 w-px bg-border/70" />

            <div ref={diagWrapRef} className="relative flex items-center gap-1">
              <button
                type="button"
                role="switch"
                aria-checked={includeDiagnostics}
                onClick={() => setIncludeDiagnostics((prev) => !prev)}
                className={cn(
                  'inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors',
                  includeDiagnostics
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-foreground'
                    : 'border-border bg-card/80 text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'relative h-3.5 w-6 rounded-full transition-colors',
                    includeDiagnostics ? 'bg-emerald-500' : 'bg-muted-foreground/35',
                  )}
                >
                  <span
                    className={cn(
                      'absolute left-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-transform',
                      includeDiagnostics && 'translate-x-2.5',
                    )}
                  />
                </span>
                <span>{t('diagnostics.toggle')}</span>
              </button>

              <button
                type="button"
                aria-label={t('diagnostics.inspectAria')}
                aria-expanded={diagInfoOpen}
                onClick={() => setDiagInfoOpen((prev) => !prev)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <Info className="h-3.5 w-3.5" />
              </button>

              {diagInfoOpen && (
                <div className="absolute bottom-full left-0 z-30 mb-2.5 w-[272px] rounded-xl border border-border bg-popover p-3 text-xs shadow-lg">
                  <div className="mb-2 font-medium text-popover-foreground">{t('diagnostics.snapshotTitle')}</div>
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{t('diagnostics.version')}</span>
                      <span className="font-mono text-popover-foreground">{appVersion || '—'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{t('diagnostics.platform')}</span>
                      <span className="font-mono text-popover-foreground">
                        {formatPlatform(window.electron?.platform)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{t('diagnostics.route')}</span>
                      <span className="truncate font-mono text-popover-foreground">{location.pathname}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{t('diagnostics.account')}</span>
                      <span className="truncate font-mono text-popover-foreground">
                        {accountUser?.email || accountUser?.username}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{t('diagnostics.logs')}</span>
                      <span className="font-mono text-popover-foreground">{t('diagnostics.logsValue')}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={busy || isStagingAny || !title.trim()}
            onClick={() => { void handleSubmit(); }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy || isStagingAny ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{submitLabel}</span>
            {!busy && !isStagingAny ? <ArrowRight className="h-3.5 w-3.5" /> : null}
          </button>
        </div>
      </div>

      {/* Full-window Media Lightbox */}
      {previewItem && typeof document !== 'undefined'
        ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('composer.previewAttachment')}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm"
            onClick={() => setPreviewItem(null)}
          >
            <div
              className="w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5 text-xs">
                <span className="truncate font-mono text-foreground">
                  {previewItem.fileName} · {formatSize(previewItem.sizeBytes)}
                </span>
                <button
                  type="button"
                  aria-label={t('composer.closePreview')}
                  onClick={() => setPreviewItem(null)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex max-h-[70vh] items-center justify-center bg-black p-4">
                {previewItem.category === 'image' ? (
                  <img
                    src={previewItem.previewUrl}
                    alt={previewItem.fileName}
                    className="max-h-[64vh] max-w-full rounded-lg object-contain"
                  />
                ) : (
                  <video
                    src={previewItem.previewUrl}
                    controls
                    autoPlay
                    className="max-h-[64vh] max-w-full rounded-lg"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}
