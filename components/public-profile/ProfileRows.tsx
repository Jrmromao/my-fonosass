'use client';

import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

/** Grouped "label, value" rows of the profile (perfil-clinica-ux, R8). */

export function RowGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
        {title}
      </h2>
      <div className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-700 dark:bg-neutral-900">
        {children}
      </div>
    </section>
  );
}

export function Row({
  label,
  value,
  empty = 'Adicionar',
  onClick,
}: {
  label: string;
  value?: ReactNode;
  empty?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-5 py-4 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-coral-700 dark:hover:bg-neutral-800 sm:grid-cols-[9rem_1fr_auto]"
    >
      <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 sm:text-sm">
        {label}
      </span>
      <span className="col-start-1 min-w-0 break-words text-sm text-neutral-900 dark:text-neutral-100 sm:col-start-2">
        {value || (
          <span className="font-semibold text-coral-800 dark:text-coral-300">
            {empty}
          </span>
        )}
      </span>
      <ChevronRight
        className="col-start-2 row-span-2 row-start-1 h-4 w-4 text-neutral-400 dark:text-neutral-500 sm:col-start-3 sm:row-span-1"
        aria-hidden
      />
    </button>
  );
}

export function Tags({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
        >
          {item}
        </span>
      ))}
    </span>
  );
}
