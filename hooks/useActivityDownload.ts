'use client';

import type { DownloadResponse } from '@/lib/activityLibrary';
import { fileNameFromDisposition } from '@/lib/files/filename';
import { useEffect, useState } from 'react';

/** Starts a browser download of `href` named `name`. */
function saveAs(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
}

/**
 * Downloads an activity through POST /api/activities/[id]/download.
 * One page: the server answers a signed URL. Several pages: one PDF. Both
 * count as one download. `onRequiresSubscription` runs on a 403 for a free
 * user.
 */
export function useActivityDownload(onRequiresSubscription: () => void) {
  // Id of the activity being prepared (the whole activity, not a page).
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Name of the last activity that started downloading, for a short confirmation.
  const [lastDownloaded, setLastDownloaded] = useState<string | null>(null);
  useEffect(() => {
    if (!lastDownloaded) return;
    const t = window.setTimeout(() => setLastDownloaded(null), 4000);
    return () => window.clearTimeout(t);
  }, [lastDownloaded]);

  /**
   * `fileIds`: the pages to download; leave out for every page.
   * `title` is what the confirmation shows.
   */
  const downloadActivity = async (
    activity: { id: string; name: string },
    fileIds?: string[]
  ) => {
    setDownloadingId(activity.id);
    setError(null);
    setLastDownloaded(null);
    try {
      const res = await fetch(
        `/api/activities/${encodeURIComponent(activity.id)}/download`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileIds }),
        }
      );

      if (res.ok && res.headers.get('content-type')?.includes('pdf')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        saveAs(
          url,
          fileNameFromDisposition(res.headers.get('content-disposition')) ??
            `${activity.name}.pdf`
        );
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        setLastDownloaded(activity.name);
        return;
      }

      const json: DownloadResponse = await res.json().catch(() => ({
        success: false,
      }));
      if (res.ok && json.success && json.data?.url) {
        saveAs(json.data.url, json.data.fileName);
        setLastDownloaded(activity.name);
      } else if (res.status === 403 && json.requiresSubscription) {
        onRequiresSubscription();
      } else if (res.status === 401) {
        setError('Sua sessão expirou. Entre novamente para baixar.');
      } else {
        setError(json.error || 'Não foi possível baixar. Tente de novo.');
      }
    } catch {
      setError('Não foi possível baixar. Tente de novo.');
    } finally {
      setDownloadingId(null);
    }
  };

  return { downloadActivity, downloadingId, error, lastDownloaded };
}
