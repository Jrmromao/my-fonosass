'use client';

import type { PendingActivity } from '@/components/dashboard/ActivityReviewPanel';
import { missingMetadata, shortName } from '@/lib/activities/batch';
import { FileText } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { type BatchMetadata, BatchReviewForm } from './BatchReviewForm';
import { Stage } from './Stage';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-coral-700';

/** Step 2: the queue, the sheet and its data side by side. */
export function BatchReview({
  queue,
  currentId,
  onSelect,
  onSaved,
  onPublished,
  onReject,
}: {
  queue: PendingActivity[];
  currentId: string | null;
  onSelect: (id: string) => void;
  onSaved: (id: string, saved: BatchMetadata) => void;
  onPublished: (id: string, saved: BatchMetadata) => void;
  onReject: (activity: PendingActivity) => void;
}) {
  const index = Math.max(
    0,
    queue.findIndex((a) => a.id === currentId)
  );
  const current = queue[index];
  const row = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    row.current?.scrollIntoView?.({ block: 'nearest' });
  }, [current?.id]);

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-13rem)] lg:min-h-[36rem] lg:grid-cols-[200px_minmax(0,1fr)_360px] lg:grid-rows-1 xl:grid-cols-[230px_minmax(0,1fr)_380px]">
      <ul
        aria-label="Fila"
        className="max-h-60 divide-y divide-neutral-100 overflow-y-auto rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900 lg:max-h-none"
      >
        {queue.map((a) => {
          const on = a.id === current.id;
          return (
            <li key={a.id}>
              <button
                ref={on ? row : undefined}
                type="button"
                aria-current={on ? 'true' : undefined}
                onClick={() => onSelect(a.id)}
                className={`flex w-full items-center gap-3 px-3 py-2.5 text-left ${focusRing} ${on ? 'bg-neutral-100 dark:bg-neutral-800' : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/50'}`}
              >
                <span className="grid h-12 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-neutral-100 ring-1 ring-black/10 dark:bg-neutral-800">
                  {a.thumbnailUrl ? (
                    <img
                      src={a.thumbnailUrl}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <FileText
                      className="h-4 w-4 text-neutral-400"
                      aria-hidden
                    />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {shortName(a.name)}
                  </span>
                  <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                    {a.pageCount === 1 ? '1 página' : `${a.pageCount} páginas`}
                    {missingMetadata(a).length === 0 ? ' · pronta' : ''}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Stage key={`${current.id}-${current.pageCount}`} id={current.id} />
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900 lg:overflow-y-auto">
        <BatchReviewForm
          key={current.id}
          activity={current}
          onSaved={onSaved}
          onPublished={onPublished}
          onSkip={() => onSelect(queue[(index + 1) % queue.length].id)}
          onReject={() => onReject(current)}
        />
      </div>
    </div>
  );
}
