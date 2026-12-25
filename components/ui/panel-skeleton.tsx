import { Skeleton } from './skeleton';

/**
 * First load of a panel page (form on the left, cards on the right): the
 * layout appears at once and fills in, instead of a "Carregando…" line.
 * Announced once to screen readers.
 */
export function PanelSkeleton({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_340px]"
    >
      <span className="sr-only">{label}</span>
      <div className="space-y-4 rounded-3xl bg-white p-6 dark:bg-neutral-900">
        <Skeleton className="h-6 w-48" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-11 w-40" />
      </div>
      <div className="space-y-4">
        {Array.from({ length: 2 }, (_, i) => (
          <div
            key={i}
            className="space-y-3 rounded-3xl bg-white p-6 dark:bg-neutral-900"
          >
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
