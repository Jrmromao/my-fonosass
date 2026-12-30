'use client';

import type { PendingActivity } from '@/components/dashboard/ActivityReviewPanel';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MAX_ACTIVITY_PAGES } from '@/lib/activities/uploadLimits';
import { shortName } from '@/lib/activities/batch';
import { FileText, Maximize2 } from 'lucide-react';
import { useState } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';
const QUIET = `rounded-md text-sm font-medium text-neutral-300 hover:text-white dark:text-neutral-600 dark:hover:text-neutral-900 ${focusRing}`;

/** Tap the sheets that are one activity, in page order, and join. */
export function MergeGrid({
  queue,
  onMerge,
  onSplit,
}: {
  queue: PendingActivity[];
  onMerge: (ids: string[]) => Promise<boolean>;
  onSplit: (id: string) => Promise<boolean>;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [zoomed, setZoomed] = useState<PendingActivity | null>(null);
  const [busy, setBusy] = useState(false);
  const [joinedFirst, setJoinedFirst] = useState(false);
  const joined = queue.filter((a) => (a.pageCount ?? 1) > 1).length;
  // Upload order by default: pages of one activity tend to sit side by side.
  const shown = joinedFirst
    ? [...queue].sort((a, b) => (b.pageCount ?? 1) - (a.pageCount ?? 1))
    : queue;
  // What was picked and is still pending.
  const chosen = picked.filter((id) => queue.some((a) => a.id === id));
  const pages = chosen.reduce(
    (n, id) => n + (queue.find((a) => a.id === id)?.pageCount ?? 1),
    0
  );
  const split =
    chosen.length === 1 &&
    (queue.find((a) => a.id === chosen[0])?.pageCount ?? 1) > 1;

  const run = async (action: () => Promise<boolean>) => {
    setBusy(true);
    if (await action()) setPicked([]);
    setBusy(false);
  };

  return (
    <div className="pb-24">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Toque nas folhas que são a mesma atividade, na ordem das páginas.
        </p>
        {joined > 0 && (
          <button
            type="button"
            aria-pressed={joinedFirst}
            onClick={() => setJoinedFirst((on) => !on)}
            className={`h-9 rounded-lg border px-3 text-sm font-semibold ${focusRing} ${joinedFirst ? 'border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900' : 'border-neutral-300 bg-white text-neutral-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100'}`}
          >
            Juntadas primeiro ({joined})
          </button>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">
        {shown.map((a) => {
          const order = chosen.indexOf(a.id) + 1;
          const name = shortName(a.name);
          const many = (a.pageCount ?? 1) > 1;
          return (
            <li key={a.id} className="group relative">
              <button
                type="button"
                aria-pressed={order > 0}
                aria-label={`${name}${many ? `, ${a.pageCount} páginas` : ''}`}
                onClick={() =>
                  setPicked(
                    order > 0
                      ? chosen.filter((id) => id !== a.id)
                      : [...chosen, a.id]
                  )
                }
                className={`relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-white ${focusRing} ${order ? 'ring-[3px] ring-neutral-900 dark:ring-neutral-100' : 'ring-1 ring-black/10 dark:ring-white/10'}`}
              >
                {a.thumbnailUrl ? (
                  <img
                    src={a.thumbnailUrl}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <FileText
                    className="mx-auto h-8 w-8 text-neutral-400"
                    aria-hidden
                  />
                )}
                {order > 0 && (
                  <span className="absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-neutral-900 text-xs font-bold text-white">
                    {order}
                  </span>
                )}
                {many && (
                  <span className="absolute bottom-2 left-2 rounded-md bg-neutral-900/85 px-2 py-0.5 text-[11px] font-bold text-white">
                    {a.pageCount} páginas
                  </span>
                )}
              </button>
              {a.thumbnailUrl && (
                <button
                  type="button"
                  aria-label={`Ampliar ${name}`}
                  onClick={() => setZoomed(a)}
                  className={`absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-md bg-neutral-900/75 text-white sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100 ${focusRing}`}
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
              <p className="mt-2 truncate text-xs text-neutral-600 dark:text-neutral-400">
                {name}
              </p>
            </li>
          );
        })}
      </ul>

      {chosen.length > 0 && (
        <div className="fixed bottom-20 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-2xl bg-neutral-900 py-2.5 pl-5 pr-3 text-white shadow-2xl dark:bg-neutral-100 dark:text-neutral-900 md:bottom-6">
          <span className="text-sm font-semibold">
            {chosen.length === 1
              ? '1 selecionada'
              : `${chosen.length} selecionadas`}
          </span>
          {split && (
            <button
              type="button"
              disabled={busy}
              className={QUIET}
              onClick={() => void run(() => onSplit(chosen[0]))}
            >
              Separar páginas
            </button>
          )}
          <button type="button" className={QUIET} onClick={() => setPicked([])}>
            Limpar
          </button>
          <button
            type="button"
            disabled={busy || chosen.length < 2 || pages > MAX_ACTIVITY_PAGES}
            onClick={() => void run(() => onMerge(chosen))}
            className={`h-10 rounded-lg bg-white px-4 text-sm font-bold text-neutral-900 disabled:opacity-50 dark:bg-neutral-900 dark:text-white ${focusRing}`}
          >
            {pages > MAX_ACTIVITY_PAGES
              ? `Máximo de ${MAX_ACTIVITY_PAGES} páginas`
              : 'Juntar em 1 atividade'}
          </button>
        </div>
      )}

      <Dialog open={!!zoomed} onOpenChange={(open) => !open && setZoomed(null)}>
        <DialogContent className="max-h-[96vh] max-w-2xl overflow-y-auto bg-white dark:bg-neutral-900">
          <DialogHeader>
            <DialogTitle>{zoomed && shortName(zoomed.name)}</DialogTitle>
            <DialogDescription>Primeira página.</DialogDescription>
          </DialogHeader>
          {zoomed?.thumbnailUrl && (
            <img src={zoomed.thumbnailUrl} alt="" className="w-full" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
