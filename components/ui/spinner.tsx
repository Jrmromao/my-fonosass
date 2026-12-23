import { Loader2 } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * Brand spinner (coral). Decorative by default (`aria-hidden`); pass `label`
 * when it stands alone so screen readers announce it ("Carregando...").
 */
export function Spinner({
  className,
  label,
}: {
  className?: string;
  label?: string;
}) {
  return (
    <>
      <Loader2
        className={cn(
          'h-5 w-5 animate-spin text-coral-700 motion-reduce:animate-pulse',
          className
        )}
        aria-hidden
      />
      {label && <span className="sr-only">{label}</span>}
    </>
  );
}

/** Centered spinner block for sections and pages waiting on data. */
export function LoadingBlock({
  label = 'Carregando...',
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-3 py-16 text-sm text-neutral-600 dark:text-neutral-400',
        className
      )}
    >
      <Spinner className="h-8 w-8" />
      <span>{label}</span>
    </div>
  );
}
