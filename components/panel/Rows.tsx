'use client';

import { ChevronRight, Lock } from 'lucide-react';
import type { ReactNode } from 'react';

/** Grouped "label, value" rows of the editors (perfil-clinica-ux, R8). */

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

const GRID =
  'grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-5 py-4 text-left sm:grid-cols-[9rem_1fr_auto]';
const ICON =
  'col-start-2 row-span-2 row-start-1 h-4 w-4 text-neutral-400 dark:text-neutral-500 sm:col-start-3 sm:row-span-1';

export function Row({
  label,
  value,
  empty = 'Adicionar',
  tags,
  locked = false,
  onClick,
}: {
  label: string;
  value?: ReactNode;
  /** A list value; when empty the row says so, like any other. */
  tags?: readonly string[];
  empty?: string;
  /** Shown, but this person may not change it. */
  locked?: boolean;
  onClick: () => void;
}) {
  const shown = tags ? tags.length > 0 && <Tags items={tags} /> : value;
  const content = (
    <>
      <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 sm:text-sm">
        {label}
      </span>
      <span className="col-start-1 min-w-0 break-words text-sm text-neutral-900 dark:text-neutral-100 sm:col-start-2">
        {shown ||
          (locked ? (
            <span className="text-neutral-500 dark:text-neutral-400">
              Não informado
            </span>
          ) : (
            <span className="font-semibold text-coral-800 dark:text-coral-300">
              {empty}
            </span>
          ))}
      </span>
    </>
  );

  if (locked) {
    return (
      <div className={GRID}>
        {content}
        <Lock className={ICON} aria-label="Só a responsável altera" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`${GRID} transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-coral-700 dark:hover:bg-neutral-800`}
    >
      {content}
      <ChevronRight className={ICON} aria-hidden />
    </button>
  );
}

function Tags({ items }: { items: readonly string[] }) {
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
