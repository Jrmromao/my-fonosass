'use client';

import { notify } from '@/lib/ui/notify';

/**
 * Old shadcn-style toast API, kept for the screens that already call it.
 * Its <Toaster> was never mounted, so these toasts never showed; they now go
 * to the app toaster (components/ui/app-toaster.tsx). New code uses
 * lib/ui/notify.ts directly.
 */
interface ToastInput {
  title?: string;
  description?: string;
  variant?: 'default' | 'destructive';
}

function toast({ title, description, variant }: ToastInput) {
  const heading = title ?? description ?? '';
  const detail = title ? description : undefined;
  const id =
    variant === 'destructive'
      ? notify.error(heading, detail)
      : notify.success(heading, detail);
  return { id };
}

function useToast() {
  return { toast };
}

export { useToast, toast };
