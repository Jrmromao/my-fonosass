'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Maximize2 } from 'lucide-react';
import { useState } from 'react';

/**
 * A thumbnail that opens the sheet large, to review it. The large preview is
 * served only to admins, subscribers and for free samples.
 */
export function SheetZoom({
  id,
  title,
  className,
  children,
}: {
  id: string;
  title: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Ampliar ${title}`}
        onClick={() => setOpen(true)}
        className={`relative shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 ${className ?? ''}`}
      >
        {children}
        <span
          aria-hidden
          className="absolute bottom-1 right-1 grid h-5 w-5 place-items-center rounded bg-neutral-900/80 text-white"
        >
          <Maximize2 className="h-3 w-3" />
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[94vh] max-w-2xl overflow-y-auto bg-white dark:bg-neutral-900">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>Primeira página da atividade.</DialogDescription>
          </DialogHeader>
          <img
            src={`/api/activities/${id}/preview?w=960`}
            alt={title}
            className="mx-auto max-h-[75vh] w-auto rounded-md border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-white"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
