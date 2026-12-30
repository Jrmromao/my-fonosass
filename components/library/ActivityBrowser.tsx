'use client';

import { UpgradeDialog } from '@/components/dashboard/UpgradeDialog';
import {
  PrintableInstructions,
  printInstructions,
} from '@/components/library/PrintableInstructions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { TONES, type ToneClasses } from '@/components/library/tones';
import { useActivityDownload } from '@/hooks/useActivityDownload';
import { label, subjectLabel } from '@/lib/activityLabels';
import type { LibraryActivity, LibraryResponse } from '@/lib/activityLibrary';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Download, Eye, FileText, Lock, Printer } from 'lucide-react';
import { useState } from 'react';

// Activities of one library topic (or a search): a grid of thumbnails and
// "Mostrar mais". Clicking a thumbnail
// downloads the activity (or opens the plans for free users); the eye button
// opens the details with a larger preview and "Imprimir instruções".

const PAGE_SIZE = 24;

export interface ActivityBrowserProps {
  /** Sent to /api/activities/search, e.g. { phoneme: 'S' } or { search }. */
  filter: Record<string, string>;
  /** Shown when there are no results. */
  emptyText: string;
  /** Show the topic under each name (useful in search results). */
  showSubject?: boolean;
  /** Group color of the topic: frames the thumbnails. Default: sky. */
  tone?: ToneClasses;
  /** Keep showing the old results (dimmed) while a new filter loads. */
  keepPreviousResults?: boolean;
}

export function ActivityBrowser({
  filter,
  emptyText,
  showSubject = false,
  tone = TONES.sky,
  keepPreviousResults = false,
}: ActivityBrowserProps) {
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [details, setDetails] = useState<LibraryActivity | null>(null);
  // Pages ticked in the details dialog (all of them when it opens).
  const [picked, setPicked] = useState<string[]>([]);
  const { downloadActivity, downloadingId, error, lastDownloaded } =
    useActivityDownload(() => {
      setDetails(null);
      setUpgradeOpen(true);
    });

  const openDetails = (activity: LibraryActivity) => {
    setPicked(activity.files.map((f) => f.id));
    setDetails(activity);
  };
  const togglePage = (fileId: string) =>
    setPicked((prev) =>
      prev.includes(fileId)
        ? prev.filter((id) => id !== fileId)
        : [...prev, fileId]
    );

  const query = filter;
  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isPlaceholderData,
    refetch,
  } = useInfiniteQuery<LibraryResponse>({
    queryKey: ['activities', 'browse', query],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({
        page: String(pageParam),
        limit: String(PAGE_SIZE),
      });
      Object.entries(query).forEach(([k, v]) => v && params.set(k, v));
      const res = await fetch(`/api/activities/search?${params}`);
      if (!res.ok) throw new Error('Falha ao carregar atividades');
      return res.json();
    },
    placeholderData: keepPreviousResults ? keepPreviousData : undefined,
    getNextPageParam: (last) =>
      last.pagination.page < last.pagination.totalPages
        ? last.pagination.page + 1
        : undefined,
  });

  const first = data?.pages[0];
  const activities = data?.pages.flatMap((p) => p.data) ?? [];
  const total = first?.pagination.total ?? 0;
  const showFreeBadge = first?.viewer?.canDownloadAll === false;

  /** `pageIds`: pages to download; leave out for the whole activity. */
  const start = (activity: LibraryActivity, pageIds?: string[]) => {
    if (activity.files.length === 0) return;
    if (!activity.canDownload) {
      setDetails(null);
      setUpgradeOpen(true);
      return;
    }
    downloadActivity(activity, pageIds);
  };

  return (
    <>
      {!isLoading && !isError && (
        <p
          className="mb-4 text-sm text-neutral-600 dark:text-neutral-400"
          aria-live="polite"
        >
          {total} {total === 1 ? 'atividade' : 'atividades'}
        </p>
      )}

      {lastDownloaded && (
        <p
          role="status"
          className="mb-4 rounded-md border border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950/40 px-4 py-2 text-sm text-green-900 dark:text-green-200"
        >
          &ldquo;{lastDownloaded}&rdquo; baixada. Confira a pasta de downloads.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-2 text-sm text-red-800 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {isLoading ? (
        <Grid>
          {Array.from({ length: 10 }).map((_, i) => (
            <li key={i}>
              <Skeleton className="aspect-[3/4] w-full" />
            </li>
          ))}
        </Grid>
      ) : isError ? (
        <div className="py-16 text-center text-sm text-neutral-600 dark:text-neutral-400">
          <p>Não foi possível carregar as atividades.</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => refetch()}
          >
            Tentar de novo
          </Button>
        </div>
      ) : activities.length === 0 ? (
        <div className="py-16 text-center text-sm text-neutral-600 dark:text-neutral-400">
          <p>{emptyText}</p>
        </div>
      ) : (
        <Grid stale={isPlaceholderData}>
          {activities.map((activity) => (
            <li key={activity.id}>
              <ActivityThumb
                activity={activity}
                showFreeBadge={showFreeBadge}
                showSubject={showSubject}
                tone={tone}
                downloading={downloadingId === activity.id}
                onDownload={() => start(activity)}
                onDetails={() => openDetails(activity)}
              />
            </li>
          ))}
        </Grid>
      )}

      {hasNextPage && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            onClick={() => fetchNextPage()}
            loading={isFetchingNextPage}
          >
            {isFetchingNextPage ? 'Carregando…' : 'Mostrar mais'}
          </Button>
        </div>
      )}

      <Dialog open={!!details} onOpenChange={() => setDetails(null)}>
        {/* Header and actions stay put; only the middle scrolls. */}
        <DialogContent className="flex max-h-[85vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
          {details && (
            <>
              <DialogHeader className="shrink-0 border-b border-neutral-200 dark:border-neutral-800 px-6 py-4 pr-12">
                <DialogTitle className="text-base font-semibold">
                  {details.name}
                </DialogTitle>
              </DialogHeader>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <DetailsPages
                  key={details.id}
                  activity={details}
                  picked={details.canDownload ? picked : undefined}
                  onToggle={togglePage}
                  onPickAll={() => setPicked(details.files.map((f) => f.id))}
                  onPickNone={() => setPicked([])}
                />
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {subjectLabel(details.phoneme, details.type)}
                </p>
                {details.description.trim() && (
                  <p className="whitespace-pre-line text-sm text-neutral-600 dark:text-neutral-400">
                    {details.description}
                  </p>
                )}
              </div>
              {(details.files[0] || details.description.trim()) && (
                <div className="flex shrink-0 flex-col gap-2 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-6 py-4 sm:flex-row">
                  {details.files[0] &&
                    (details.canDownload ? (
                      <Button
                        className="h-10 flex-1 bg-neutral-900 dark:bg-neutral-100 text-sm text-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
                        onClick={() =>
                          start(
                            details,
                            picked.length === details.files.length
                              ? undefined
                              : picked
                          )
                        }
                        loading={downloadingId === details.id}
                        disabled={picked.length === 0}
                      >
                        {downloadingId !== details.id && (
                          <Download className="mr-2 h-4 w-4" aria-hidden />
                        )}
                        {downloadingId === details.id
                          ? 'Baixando…'
                          : downloadLabel(details.files, picked)}
                      </Button>
                    ) : (
                      <Button
                        className="h-10 flex-1 bg-coral-700 text-sm text-white hover:bg-coral-800"
                        onClick={() => start(details)}
                      >
                        <Lock className="mr-2 h-4 w-4" aria-hidden />
                        Assinar para baixar
                      </Button>
                    ))}
                  {details.description.trim() && (
                    <Button
                      variant="outline"
                      className="h-10 flex-1 border-neutral-300 dark:border-neutral-700 text-sm font-semibold"
                      onClick={printInstructions}
                    >
                      <Printer className="mr-2 h-4 w-4" aria-hidden />
                      Imprimir instruções
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {details && <PrintableInstructions activity={details} />}

      <UpgradeDialog open={upgradeOpen} onOpenChange={setUpgradeOpen} />
    </>
  );
}

function Grid({
  children,
  stale = false,
}: {
  children: React.ReactNode;
  /** Old results still on screen while new ones load. */
  stale?: boolean;
}) {
  return (
    <ul
      aria-busy={stale || undefined}
      className={`grid grid-cols-2 gap-4 transition-opacity sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 ${stale ? 'opacity-50' : ''}`}
    >
      {children}
    </ul>
  );
}

const PREVIEWABLE = (fileType: string) =>
  fileType === 'application/pdf' || fileType.startsWith('image/');

/**
 * Details preview. One page: the large preview, as before. Several pages:
 * the selected page large, and a strip of page thumbnails to switch.
 */
function DetailsPages({
  activity,
  picked,
  onToggle,
  onPickAll,
  onPickNone,
}: {
  activity: LibraryActivity;
  /** Ticked page ids; undefined when the viewer can't download (no ticks). */
  picked?: string[];
  onToggle: (fileId: string) => void;
  onPickAll: () => void;
  onPickNone: () => void;
}) {
  const pages = activity.files;
  const [selected, setSelected] = useState(0);
  const current = pages[Math.min(selected, pages.length - 1)];

  if (pages.length <= 1) {
    return <Preview activity={activity} large className="rounded border" />;
  }

  return (
    <div className="space-y-3">
      <Preview
        activity={activity}
        fileId={
          current && PREVIEWABLE(current.fileType) ? current.id : undefined
        }
        large
        className="rounded border"
      />
      <p
        className="text-xs text-neutral-600 dark:text-neutral-400"
        aria-live="polite"
      >
        Página {selected + 1} de {pages.length}
      </p>
      {picked && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span
            className="text-neutral-600 dark:text-neutral-400"
            aria-live="polite"
          >
            {picked.length} de {pages.length} páginas para baixar
          </span>
          <button
            type="button"
            onClick={picked.length === pages.length ? onPickNone : onPickAll}
            className="font-semibold text-coral-800 dark:text-coral-300 underline-offset-2 hover:underline"
          >
            {picked.length === pages.length
              ? 'Limpar seleção'
              : 'Selecionar todas'}
          </button>
        </div>
      )}
      <ul
        className="flex gap-2 overflow-x-auto pb-1"
        aria-label="Páginas da atividade"
      >
        {pages.map((page, i) => (
          <li key={page.id} className="w-16 shrink-0">
            <button
              type="button"
              onClick={() => setSelected(i)}
              aria-label={`Ver página ${i + 1}`}
              aria-current={i === selected ? 'true' : undefined}
              className={`block w-full overflow-hidden rounded border-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-950 dark:focus-visible:outline-violet-300 ${
                i === selected
                  ? 'border-violet-950 dark:border-violet-300'
                  : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
              }`}
            >
              {PREVIEWABLE(page.fileType) ? (
                <Preview
                  activity={activity}
                  fileId={page.id}
                  className="aspect-[3/4]"
                />
              ) : (
                <span className="flex aspect-[3/4] items-center justify-center bg-neutral-50 dark:bg-neutral-800/50 text-xs text-neutral-500 dark:text-neutral-400">
                  {i + 1}
                </span>
              )}
            </button>
            {picked && (
              <label className="mt-1 flex cursor-pointer items-center justify-center gap-1.5 py-1 text-xs text-neutral-900 dark:text-neutral-100">
                <Checkbox
                  checked={picked.includes(page.id)}
                  onCheckedChange={() => onToggle(page.id)}
                  aria-label={`Baixar página ${i + 1}`}
                />
                {i + 1}
              </label>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Button text for the pages ticked in the details dialog. */
function downloadLabel(files: { id: string }[], picked: string[]): string {
  if (picked.length === 0) return 'Selecione uma página';
  if (files.length === 1) return 'Baixar';
  if (picked.length === 1) {
    const page = files.findIndex((f) => f.id === picked[0]) + 1;
    return `Baixar página ${page}`;
  }
  return picked.length === files.length
    ? `Baixar ${picked.length} páginas (um PDF)`
    : `Baixar ${picked.length} páginas selecionadas (um PDF)`;
}

/** Thumbnail, or a placeholder for activities without an image (PDF only). */
function Preview({
  activity,
  fileId,
  large = false,
  className = '',
}: {
  activity: LibraryActivity;
  /** One page (file) of the activity. Default: the activity's cover. */
  fileId?: string;
  /** Details dialog size (960 px) instead of the card thumbnail (480 px). */
  large?: boolean;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const params = new URLSearchParams();
  if (large) params.set('w', '960');
  if (fileId) params.set('file', fileId);
  const qs = params.toString();
  const src = activity.previewUrl
    ? `${activity.previewUrl}${qs ? `?${qs}` : ''}`
    : null;
  if (src && failedSrc !== src) {
    return (
      // Plain <img>: the API already serves a small, resized WebP.
      <img
        src={src}
        alt={`Prévia de ${activity.name}`}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={`w-full bg-white dark:bg-neutral-900 object-contain ${className}`}
      />
    );
  }
  return (
    <div
      className={`flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 bg-neutral-50 dark:bg-neutral-800/50 px-3 text-center ${className}`}
    >
      <FileText
        className="h-8 w-8 text-neutral-400 dark:text-neutral-500"
        aria-hidden
      />
      <span className="text-xs text-neutral-500 dark:text-neutral-400">
        Prévia indisponível
      </span>
    </div>
  );
}

function ActivityThumb({
  activity,
  showFreeBadge,
  showSubject,
  tone,
  downloading,
  onDownload,
  onDetails,
}: {
  activity: LibraryActivity;
  showFreeBadge: boolean;
  showSubject: boolean;
  tone: ToneClasses;
  downloading: boolean;
  onDownload: () => void;
  onDetails: () => void;
}) {
  const hasFile = activity.files.length > 0;

  return (
    <article className="group relative flex h-full flex-col">
      <button
        type="button"
        onClick={onDownload}
        disabled={!hasFile || downloading}
        aria-label={
          activity.canDownload
            ? `Baixar ${activity.name}`
            : `${activity.name}: assine para baixar`
        }
        className="flex flex-1 flex-col rounded-2xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-950 dark:focus-visible:outline-violet-300 disabled:cursor-wait"
      >
        <div
          className={`relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-2xl ring-2 transition-transform group-hover:-translate-y-1 motion-reduce:transition-none ${tone.tile}`}
        >
          <Preview activity={activity} className="h-full" />
          {!activity.canDownload && (
            <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-white/95 dark:bg-neutral-900/95 px-2 py-0.5 text-[11px] font-semibold text-violet-950 dark:text-violet-100 shadow-sm">
              <Lock className="h-3 w-3" aria-hidden />
              Assinantes
            </span>
          )}
          {activity.isFreeSample && showFreeBadge && (
            <span className="absolute left-2 top-2 rounded-full bg-coral-700 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
              Grátis
            </span>
          )}
          {activity.canDownload && (
            <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-violet-950 dark:bg-violet-200 px-2.5 py-1 text-xs font-semibold text-white dark:text-neutral-900 opacity-0 transition-opacity group-hover:opacity-100">
              <Download className="h-3.5 w-3.5" aria-hidden />
              {downloading ? 'Baixando…' : 'Baixar'}
            </span>
          )}
        </div>
        <span className="flex flex-col gap-0.5 px-1 pt-2">
          <span className="text-sm font-bold text-violet-950 dark:text-violet-100">
            {activity.name}
          </span>
          {showSubject && (
            <span className="text-xs text-neutral-600 dark:text-neutral-400">
              {subjectLabel(activity.phoneme, activity.type)}
            </span>
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={onDetails}
        aria-label={`Ver detalhes de ${activity.name}`}
        title="Ver detalhes"
        className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 dark:bg-neutral-900/95 text-neutral-800 dark:text-neutral-200 shadow-sm transition-colors hover:bg-neutral-900 dark:hover:bg-neutral-100 hover:text-white dark:hover:text-neutral-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-neutral-100"
      >
        <Eye className="h-4 w-4" aria-hidden />
      </button>
    </article>
  );
}
