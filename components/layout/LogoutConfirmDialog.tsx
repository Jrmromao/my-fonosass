'use client';

import { Logo } from '@/components/brand/Logo';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { useState } from 'react';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Signs the user out; the dialog shows "Saindo…" until it settles. */
  onConfirm: () => Promise<void>;
}

const pill =
  'flex h-11 w-full items-center justify-center rounded-full text-sm font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-neutral-900 disabled:opacity-60';

/**
 * Small "Sair do Almanaque da Fala?" confirmation (X.com style): logo, one
 * line, and two stacked full-width buttons. Focus starts on Cancelar, so
 * Enter or Escape never signs out by accident.
 */
export function LogoutConfirmDialog({ open, onOpenChange, onConfirm }: Props) {
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    try {
      await onConfirm();
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
    >
      <AlertDialogContent
        className="max-w-[320px] gap-0 rounded-2xl border-0 bg-white p-8 shadow-xl dark:bg-neutral-900 sm:rounded-2xl"
        onOpenAutoFocus={(e) => {
          // Default to the safe choice.
          e.preventDefault();
          document.getElementById('logout-cancel')?.focus();
        }}
      >
        <div className="mb-4 flex justify-center">
          <Logo size="icon" href={null} />
        </div>
        <AlertDialogTitle className="text-xl font-bold text-neutral-900 dark:text-neutral-100">
          Sair do Almanaque da Fala?
        </AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
          Você pode entrar de novo a qualquer momento.
        </AlertDialogDescription>

        <div className="mt-6 flex flex-col gap-3">
          {/* Plain buttons, not AlertDialogAction: the dialog stays open
              (showing "Saindo…") until signOut finishes. */}
          <button
            type="button"
            onClick={confirm}
            disabled={pending}
            className={cn(
              pill,
              'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'
            )}
          >
            {pending ? 'Saindo…' : 'Sair'}
          </button>
          <button
            id="logout-cancel"
            type="button"
            onClick={() => onOpenChange(false)}
            disabled={pending}
            className={cn(
              pill,
              'border border-neutral-300 text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800'
            )}
          >
            Cancelar
          </button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
