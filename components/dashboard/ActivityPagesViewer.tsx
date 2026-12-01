'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Page {
  id: string;
  name: string;
  fileType: string;
  url: string;
  thumbnailUrl: string | null;
}

const isImage = (p: Page) => p.fileType.startsWith('image/');

/**
 * Every page of an activity (admin): the current page large, then a strip
 * of numbered thumbnails. Used by Revisão and the Atividades preview, so a
 * reviewer sees all pages before approving, not only the first.
 */
export function ActivityPagesViewer({
  activityId,
  activityName,
}: {
  activityId: string;
  activityName: string;
}) {
  const [index, setIndex] = useState(0);
  const { data, isLoading, isError, refetch } = useQuery<Page[]>({
    queryKey: ['admin-activity-pages', activityId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/activities/${activityId}/pages`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error('failed');
      return json.data.pages ?? [];
    },
    // Signed URLs last 5 minutes.
    staleTime: 4 * 60_000,
  });

  useEffect(() => setIndex(0), [activityId]);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="aspect-[3/4] w-full rounded-xl sm:aspect-[4/3]" />
        <div className="flex gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-12 rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
        Não foi possível carregar as páginas.{' '}
        <button
          type="button"
          onClick={() => refetch()}
          className="font-semibold text-coral-700 underline underline-offset-4 dark:text-coral-300"
        >
          Tentar de novo
        </button>
      </p>
    );
  }

  if (data.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-600 dark:border-neutral-700 dark:text-neutral-400">
        Esta atividade não tem páginas.
      </p>
    );
  }

  const current = data[Math.min(index, data.length - 1)];
  const go = (i: number) => setIndex(Math.max(0, Math.min(data.length - 1, i)));

  return (
    <section aria-label="Páginas da atividade" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
          Página {index + 1} de {data.length}
        </p>
        {data.length > 1 && (
          <div className="flex gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 w-9 p-0"
              onClick={() => go(index - 1)}
              disabled={index === 0}
              aria-label="Página anterior"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 w-9 p-0"
              onClick={() => go(index + 1)}
              disabled={index === data.length - 1}
              aria-label="Próxima página"
            >
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950">
        {isImage(current) ? (
          // Signed S3 URL, changes every few minutes: next/image would cache
          // nothing useful here.
          <img
            src={current.url}
            alt={`${activityName}, página ${index + 1}`}
            className="mx-auto max-h-[70vh] w-auto max-w-full object-contain"
          />
        ) : (
          <iframe
            src={current.url}
            title={`${activityName}, página ${index + 1} (PDF)`}
            className="h-[70vh] w-full"
          />
        )}
      </div>

      {data.length > 1 && (
        <ol
          className="flex gap-2 overflow-x-auto pb-1"
          aria-label="Escolher página"
        >
          {data.map((page, i) => (
            <li key={page.id} className="shrink-0">
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === index ? 'true' : undefined}
                aria-label={`Ver página ${i + 1}`}
                className={cn(
                  'relative flex h-16 w-12 items-center justify-center overflow-hidden rounded-md border-2 bg-white transition-colors dark:bg-neutral-900',
                  i === index
                    ? 'border-coral-500'
                    : 'border-transparent ring-1 ring-neutral-200 hover:ring-neutral-400 dark:ring-neutral-700'
                )}
              >
                {page.thumbnailUrl ? (
                  <img
                    src={page.thumbnailUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <FileText className="h-5 w-5 text-neutral-400" aria-hidden />
                )}
                <span className="absolute bottom-0 right-0 rounded-tl bg-neutral-900/75 px-1 text-[10px] font-semibold text-white">
                  {i + 1}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
