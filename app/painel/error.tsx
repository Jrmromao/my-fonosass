'use client';

import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import { openReportIssue } from '@/lib/support/reportIssue';
import * as Sentry from '@sentry/nextjs';
import { AlertTriangle, Flag, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';

/** A panel page that broke: the menu stays, with retry and report. */
export default function PanelError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    // warn, not error: logger.error would report to Sentry a second time.
    logger.warn('error', 'Panel page error');
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
      <AlertTriangle className="h-8 w-8 text-coral-700" aria-hidden />
      <h1 className="font-display text-xl font-bold text-neutral-900 dark:text-neutral-100">
        Algo deu errado nesta página
      </h1>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Tente de novo. Se continuar, conte o que você estava fazendo.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          type="button"
          onClick={reset}
          className="bg-coral-700 text-white hover:bg-coral-800"
        >
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          Tentar de novo
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            openReportIssue(
              `A página não carregou${error.digest ? ` (código ${error.digest})` : ''}`
            )
          }
        >
          <Flag className="mr-2 h-4 w-4" aria-hidden />
          Reportar problema
        </Button>
      </div>
    </div>
  );
}
