import { useCallback, useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { SettingsSectionProps } from '@/app/extensions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  getDesktopStorageStatus,
  openDesktopStorageDirectory,
  type DesktopStorageDirectory,
  type DesktopStorageStatus,
} from '@/lib/desktop-storage';

const STORAGE_DIRECTORIES = ['desktop', 'host', 'openClaw', 'matchaAgent'] as const;

function StorageDirectoryRow({ directory, path }: { directory: DesktopStorageDirectory; path: string }) {
  const { t } = useTranslation('settings');
  const [opening, setOpening] = useState(false);
  const name = t(`storage.directories.${directory}`);
  const handleOpen = useCallback(async () => {
    if (opening) return;
    setOpening(true);
    try {
      await openDesktopStorageDirectory(directory);
    } catch {
      toast.error(t('storage.openFailed'));
    } finally {
      setOpening(false);
    }
  }, [directory, opening, t]);

  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <h4 className="text-sm font-medium">{name}</h4>
        <p dir="ltr" className="select-text break-all font-mono text-sm">{path}</p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0 self-start sm:self-center"
        onClick={handleOpen}
        disabled={opening}
        aria-busy={opening}
        aria-label={t('storage.openDirectory', { name })}
      >
        <FolderOpen aria-hidden="true" className="h-4 w-4" />
        {t(opening ? 'storage.opening' : 'storage.openFolder')}
      </Button>
    </div>
  );
}

export default function StorageSection({ active }: SettingsSectionProps) {
  const { t } = useTranslation('settings');
  const [status, setStatus] = useState<DesktopStorageStatus | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [readAttempt, setReadAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void getDesktopStorageStatus().then(
      (result) => {
        if (!cancelled) {
          setStatus(result);
          setReadFailed(false);
        }
      },
      () => {
        if (!cancelled) {
          setStatus(null);
          setReadFailed(true);
        }
      },
    );
    return () => { cancelled = true; };
  }, [active, readAttempt]);

  const handleRetry = useCallback(() => {
    setReadFailed(false);
    setReadAttempt((value) => value + 1);
  }, []);

  if (!active) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('storage.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {status ? (
          <div className="divide-y divide-border">
            {status.kind === 'unified' ? (
              <StorageDirectoryRow directory="root" path={status.root} />
            ) : STORAGE_DIRECTORIES.map((directory) => (
              <StorageDirectoryRow key={directory} directory={directory} path={status.directories[directory]} />
            ))}
          </div>
        ) : readFailed ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-muted-foreground">{t('storage.readFailed')}</p>
            <Button type="button" variant="outline" size="sm" onClick={handleRetry}>
              {t('storage.retry')}
            </Button>
          </div>
        ) : (
          <div role="status" aria-label={t('storage.loading')}>
            <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
              <div className="h-4 w-28 rounded bg-muted" />
              <div className="h-5 w-3/4 rounded bg-muted" />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
