'use client';

import { BatchWorkspace } from '@/components/batch/BatchWorkspace';
import { useQuery } from '@tanstack/react-query';

export interface PendingActivity {
  id: string;
  name: string;
  phoneme: string;
  type: string;
  status: string;
  createdAt: string;
  description: string;
  author?: string | null;
  pageCount?: number;
  thumbnailUrl?: string | null;
  files?: { id: string; s3Key: string; fileType: string }[];
  /** From the batch upload: joined and completed in its own workspace. */
  fromBatch?: boolean;
}

export const PENDING_KEY = ['admin-pending-activities'];

/** Pending activities, shared by the Revisão tab and its count badge. */
export function usePendingActivities(enabled = true) {
  return useQuery<PendingActivity[]>({
    queryKey: PENDING_KEY,
    enabled,
    queryFn: async () => {
      const res = await fetch('/api/admin/activities/pending');
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error('failed');
      return data.activities ?? [];
    },
    staleTime: 30_000,
    // Others (and the batch upload) add to the queue between visits.
    refetchOnMount: 'always',
    // Each read signs new image addresses: not on every window focus.
    refetchOnWindowFocus: false,
  });
}

export function ActivityReviewPanel() {
  return <BatchWorkspace />;
}
