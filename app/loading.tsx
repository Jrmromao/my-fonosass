// app/loading.tsx
import { LoadingBlock } from '@/components/ui/spinner';

export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-violet-50 dark:bg-neutral-950">
      <LoadingBlock />
    </div>
  );
}
