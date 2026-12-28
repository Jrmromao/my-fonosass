import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Nothing to show yet: say what goes here and offer the next step. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-neutral-100 text-neutral-500 dark:bg-neutral-800 dark:text-neutral-300">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-neutral-900 dark:text-neutral-100">
        {title}
      </p>
      {children && (
        <p className="mt-1 max-w-sm text-sm text-neutral-600 dark:text-neutral-300">
          {children}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
