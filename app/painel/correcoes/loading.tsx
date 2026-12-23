import {
  AdminHeadingSkeleton,
  LoadingShell,
} from '@/components/layout/PageSkeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminListLoading() {
  return (
    <LoadingShell>
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <AdminHeadingSkeleton />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton
            key={i}
            className="h-14 w-full rounded-lg bg-white dark:bg-neutral-900"
          />
        ))}
      </div>
    </LoadingShell>
  );
}
