'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useState } from 'react';

interface Page {
  id: string;
  name: string;
  fileType: string;
  url: string;
  thumbnailUrl: string | null;
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700';

/** The whole page, never cropped: she has to approve all of it. */
function Sheet({ page, className }: { page: Page; className: string }) {
  return page.fileType === 'application/pdf' ? (
    <iframe
      src={`${page.url}#toolbar=0&view=Fit`}
      title={page.name}
      className={`bg-white ${className}`}
    />
  ) : (
    <img
      src={page.url}
      alt={page.name}
      className={`object-contain ${className}`}
    />
  );
}

export function Stage({ id }: { id: string }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const { data, isError } = useQuery<Page[]>({
    queryKey: ['admin-activity-pages', id],
    queryFn: async () => {
      const res = await fetch(`/api/admin/activities/${id}/pages`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error('failed');
      return json.data.pages ?? [];
    },
    // Signed URLs last 5 minutes.
    staleTime: 4 * 60_000,
  });
  const page = data?.[Math.min(index, data.length - 1)];

  return (
    <div className="relative flex h-[60vh] min-h-0 gap-4 rounded-2xl bg-neutral-100 p-4 dark:bg-neutral-800/50 lg:h-auto">
      {data && data.length > 1 && (
        <ol className="flex w-14 shrink-0 flex-col gap-2 overflow-y-auto p-1">
          {data.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                aria-label={`Página ${i + 1}`}
                aria-current={p === page ? 'page' : undefined}
                onClick={() => setIndex(i)}
                className={`relative grid h-16 w-12 place-items-center overflow-hidden rounded-md bg-white ${focusRing} ${p === page ? 'ring-2 ring-neutral-900 dark:ring-neutral-100' : 'ring-1 ring-black/10'}`}
              >
                {p.thumbnailUrl ? (
                  <img
                    src={p.thumbnailUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <FileText className="h-5 w-5 text-neutral-400" aria-hidden />
                )}
                <span className="absolute bottom-0.5 left-0.5 rounded bg-neutral-900 px-1 text-[10px] font-bold text-white">
                  {i + 1}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="min-w-0 flex-1">
        {page ? (
          <Sheet page={page} className="h-full w-full" />
        ) : (
          <p className="pt-16 text-center text-sm text-neutral-600 dark:text-neutral-400">
            {isError ? 'Não foi possível carregar a folha.' : 'Carregando…'}
          </p>
        )}
      </div>
      {page && (
        <button
          type="button"
          onClick={() => setZoom(true)}
          className={`absolute bottom-4 right-4 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-semibold dark:border-neutral-700 dark:bg-neutral-900 ${focusRing}`}
        >
          Ampliar
        </button>
      )}
      <Dialog open={zoom} onOpenChange={setZoom}>
        <DialogContent className="max-h-[96vh] max-w-4xl overflow-y-auto bg-white dark:bg-neutral-900">
          <DialogHeader>
            <DialogTitle>Folha ampliada</DialogTitle>
            <DialogDescription>{page?.name}</DialogDescription>
          </DialogHeader>
          {page &&
            (page.fileType === 'application/pdf' ? (
              <Sheet page={page} className="h-[80vh] w-full" />
            ) : (
              <img src={page.url} alt={page.name} className="w-full" />
            ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}
