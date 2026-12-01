import {
  HeaderBandSkeleton,
  LoadingShell,
} from '@/components/layout/PageSkeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function LibraryTopicLoading() {
  return (
    <LoadingShell>
      <HeaderBandSkeleton description={false}>
        <Skeleton className="mt-4 h-4 w-96 max-w-full bg-white dark:bg-neutral-900" />
        <Skeleton className="mt-2 h-4 w-64 max-w-full bg-white dark:bg-neutral-900" />
      </HeaderBandSkeleton>
      <div className="m-4 rounded-3xl bg-white dark:bg-neutral-900 p-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[3/4] w-full" />
          ))}
        </div>
      </div>
    </LoadingShell>
  );
}
