import type { ReactNode } from 'react';

import { Skeleton } from '@/components/ui/skeleton';

// Building blocks for the route-level loading.tsx files. They mirror the
// real page layout (PageHeader band, white cards) so nothing jumps when the
// page arrives. Skeletons only show after 150ms (see animate-skeleton).

/** Wrapper that announces "Carregando..." once and hides the shapes from AT. */
export function LoadingShell({ children }: { children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="h-full">
      <span className="sr-only">Carregando...</span>
      <div aria-hidden>{children}</div>
    </div>
  );
}

/** Same footprint as PageHeader: title, optional description, optional extra. */
export function HeaderBandSkeleton({
  description = true,
  children,
}: {
  description?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="px-4 pt-4">
      <div className="rounded-3xl bg-white/60 dark:bg-neutral-900/60 px-6 py-8 sm:px-8 sm:py-10">
        <Skeleton className="h-9 w-56 bg-white dark:bg-neutral-900" />
        {description && (
          <Skeleton className="mt-3 h-4 w-80 max-w-full bg-white dark:bg-neutral-900" />
        )}
        {children}
      </div>
    </div>
  );
}

/** Heading + intro text of the plain admin pages (auditoria, correções...). */
export function AdminHeadingSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-7 w-72 max-w-full bg-white dark:bg-neutral-900" />
      <Skeleton className="h-4 w-full max-w-2xl bg-white dark:bg-neutral-900" />
    </div>
  );
}
