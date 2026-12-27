'use client';

import { BusyLabel } from '@/components/ui/busy-label';
import { type ReactNode, useEffect, useRef } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/** One step of a guided first-time creation (perfil-clinica-ux, R1). */
export function SetupShell({
  label,
  step,
  total,
  title,
  hint,
  busy,
  submitText,
  onSubmit,
  onBack,
  children,
}: {
  /** What is being created, for screen readers. */
  label: string;
  step: number;
  total: number;
  title: string;
  hint: string;
  busy: boolean;
  submitText: string;
  onSubmit: (e: React.FormEvent) => void;
  onBack: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(step);

  // Screen readers and keyboard users land on the new step.
  useEffect(() => {
    if (first.current !== step) heading.current?.focus();
    first.current = -1;
  }, [step]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <form
        onSubmit={onSubmit}
        noValidate
        className="space-y-6 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-700 dark:bg-neutral-900 sm:p-8"
      >
        <div>
          <p className="text-sm font-semibold text-coral-800 dark:text-coral-300">
            Passo {step + 1} de {total}
          </p>
          <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={1}
            aria-valuemax={total}
            aria-valuenow={step + 1}
            className="mt-2 flex gap-1.5"
          >
            {Array.from({ length: total }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-coral-700' : 'bg-neutral-200 dark:bg-neutral-700'}`}
              />
            ))}
          </div>
          <h2
            ref={heading}
            tabIndex={-1}
            className="mt-4 font-display text-2xl font-bold text-neutral-900 focus:outline-none dark:text-neutral-100"
          >
            {title}
          </h2>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
            {hint}
          </p>
        </div>

        {children}

        <div className="flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={onBack}
              className={`inline-flex h-11 items-center rounded-md border border-neutral-300 bg-white px-5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 ${focusRing}`}
            >
              Voltar
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={busy}
            aria-busy={busy}
            className={`inline-flex h-11 items-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white hover:bg-coral-800 disabled:opacity-60 ${focusRing}`}
          >
            <BusyLabel busy={busy} busyText="Criando…">
              {submitText}
            </BusyLabel>
          </button>
        </div>
      </form>
    </div>
  );
}
