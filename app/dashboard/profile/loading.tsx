import {
  HeaderBandSkeleton,
  LoadingShell,
} from '@/components/layout/PageSkeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function ProfileLoading() {
  return (
    <LoadingShell>
      <HeaderBandSkeleton description={false} />
      <div className="p-4">
        <Skeleton className="h-64 w-full rounded-3xl bg-white dark:bg-neutral-900" />
      </div>
    </LoadingShell>
  );
}
