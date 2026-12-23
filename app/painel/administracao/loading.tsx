import {
  AdminHeadingSkeleton,
  LoadingShell,
} from '@/components/layout/PageSkeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function ResourcesLoading() {
  return (
    <LoadingShell>
      <div className="container mx-auto space-y-4 px-4 py-8">
        <AdminHeadingSkeleton />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-28 w-full rounded-lg bg-white dark:bg-neutral-900"
          />
        ))}
      </div>
    </LoadingShell>
  );
}
