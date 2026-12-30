import { Skeleton } from '@/components/ui/skeleton';

const GROUP =
  'divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-700 dark:bg-neutral-900';

/** Same shape as the kit editor: header, sheets, fields, page preview. */
export function KitEditorSkeleton() {
  return (
    <div
      role="status"
      className="min-h-screen bg-neutral-50 dark:bg-background"
    >
      <span className="sr-only">Carregando o kit…</span>
      <div aria-hidden>
        <div className="flex items-center gap-3 border-b border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900 sm:px-8">
          <Skeleton className="h-9 w-9" />
          <Skeleton className="h-6 w-56" />
          <Skeleton className="ml-auto h-10 w-28" />
        </div>
        <div className="mx-auto grid max-w-2xl gap-10 px-4 py-6 sm:px-8 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <div className={GROUP}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2">
                  <Skeleton className="h-[72px] w-[54px] rounded-md" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
            <div className={GROUP}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex gap-6 px-5 py-5">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 flex-1" />
                </div>
              ))}
            </div>
          </div>
          <div className="hidden xl:block">
            <Skeleton className="mx-auto h-[40rem] w-[21rem] rounded-[2.5rem]" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Rows of the kit list while it loads. */
export function KitListSkeleton() {
  return (
    <div role="status" className={GROUP}>
      <span className="sr-only">Carregando os kits…</span>
      {[0, 1].map((i) => (
        <div key={i} aria-hidden className="flex items-center gap-4 px-4 py-3">
          <Skeleton className="h-[72px] w-24 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
      ))}
    </div>
  );
}
