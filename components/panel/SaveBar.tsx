'use client';

import { BusyLabel } from '@/components/ui/busy-label';
import { useEffect } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/**
 * Stays at the bottom of the screen (above the mobile tab bar) while there is
 * something to save. Must be the last child of the form it submits.
 */
export function SaveBar({
  visible,
  busy,
  saveText,
  message = 'Você tem alterações não salvas.',
  onDiscard,
}: {
  visible: boolean;
  busy: boolean;
  saveText: string;
  message?: string;
  onDiscard?: () => void;
}) {
  // Closing or reloading the tab would lose the edits.
  const guard = visible && !!onDiscard;
  useEffect(() => {
    if (!guard) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [guard]);

  if (!visible) return null;

  return (
    <div
      data-save-bar
      className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3 shadow-lg dark:border-neutral-700 dark:bg-neutral-900 md:bottom-3"
    >
      <p className="text-sm text-neutral-700 dark:text-neutral-200">
        {message}
      </p>
      <div className="ml-auto flex gap-2">
        {onDiscard && (
          <button
            type="button"
            onClick={onDiscard}
            disabled={busy}
            className={`h-10 rounded-md px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800 ${focusRing}`}
          >
            Descartar
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className={`h-10 rounded-md bg-coral-700 px-5 text-sm font-semibold text-white hover:bg-coral-800 disabled:opacity-60 ${focusRing}`}
        >
          <BusyLabel busy={busy} busyText="Salvando…">
            {saveText}
          </BusyLabel>
        </button>
      </div>
    </div>
  );
}
