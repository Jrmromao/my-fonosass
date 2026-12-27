import { Skeleton } from '@/components/ui/skeleton';

/**
 * Same shape as the profile and clinic editors (header, rows, page preview),
 * so nothing jumps when the data arrives. Announced once.
 */
export function EditorSkeleton({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-neutral-50 dark:bg-background"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden>
        <div className="flex items-center gap-3 border-b border-neutral-200 bg-white px-4 py-4 dark:border-neutral-800 dark:bg-neutral-900 sm:px-8">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="ml-auto h-10 w-32" />
        </div>
        <div className="mx-auto grid max-w-2xl gap-10 px-4 py-6 sm:px-8 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <div className="flex items-center gap-4 rounded-2xl border border-neutral-200 bg-white px-5 py-4 dark:border-neutral-700 dark:bg-neutral-900">
              <Skeleton className="h-11 w-11 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-64 max-w-full" />
              </div>
            </div>
            {[4, 3].map((rows, group) => (
              <div key={group}>
                <Skeleton className="mb-2 h-3 w-24" />
                <div className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-700 dark:bg-neutral-900">
                  {Array.from({ length: rows }, (_, i) => (
                    <div key={i} className="flex items-center gap-6 px-5 py-5">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-4 flex-1" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="hidden xl:block">
            <Skeleton className="mx-auto h-[40rem] w-[21rem] rounded-[2.5rem]" />
          </div>
        </div>
      </div>
    </div>
  );
}
