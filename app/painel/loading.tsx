import {
  HeaderBandSkeleton,
  LoadingShell,
} from '@/components/layout/PageSkeletons';
import { Skeleton } from '@/components/ui/skeleton';

// Fallback for any dashboard page without its own loading.tsx (Painel, etc.):
// header band and one content block, nothing page-specific.
export default function DashboardLoading() {
  return (
    <LoadingShell>
      <HeaderBandSkeleton />
      <div className="p-4">
        <Skeleton className="h-72 w-full rounded-2xl bg-white dark:bg-neutral-900" />
      </div>
    </LoadingShell>
  );
}
