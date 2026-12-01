import {
  HeaderBandSkeleton,
  LoadingShell,
} from '@/components/layout/PageSkeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function LibraryLoading() {
  return (
    <LoadingShell>
      <HeaderBandSkeleton>
        <Skeleton className="mt-6 h-12 w-full max-w-md rounded-2xl bg-white dark:bg-neutral-900" />
      </HeaderBandSkeleton>
      <div className="space-y-5 p-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-48 w-full rounded-2xl bg-white dark:bg-neutral-900"
          />
        ))}
      </div>
    </LoadingShell>
  );
}
