import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

/** A collapsible settings block: closed until she needs it. */
export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="group rounded-2xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {title}
          </h3>
          <span className="mt-1 block text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            {description}
          </span>
        </span>
        <ChevronDown
          className="h-5 w-5 shrink-0 text-neutral-500 transition-transform group-open:rotate-180 dark:text-neutral-400"
          aria-hidden
        />
      </summary>
      <div className="border-t border-neutral-100 p-6 dark:border-neutral-800">
        {children}
      </div>
    </details>
  );
}
