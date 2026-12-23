'use client';

import { cn } from '@/lib/utils';
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import {
  useDashboardTheme,
  type ThemePreference,
} from './DashboardThemeProvider';

const OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Sistema', icon: Monitor },
];

/**
 * Full-width, icon-only Claro / Escuro / Sistema segmented control
 * (dashboard user menu). A sliding thumb marks the selected option.
 */
export function ThemeSwitcher({ className }: { className?: string }) {
  const { preference, setPreference } = useDashboardTheme();
  const selectedIndex = Math.max(
    0,
    OPTIONS.findIndex((o) => o.value === preference)
  );

  return (
    <div
      role="group"
      aria-label="Tema"
      className={cn(
        'relative grid h-9 grid-cols-3 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800',
        className
      )}
    >
      {/* Thumb: one third of the inner width, slid to the selected column. */}
      <span
        aria-hidden
        className="absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-md bg-white shadow-sm ring-1 ring-neutral-900/5 transition-transform duration-200 ease-out motion-reduce:transition-none dark:bg-neutral-700 dark:ring-white/10"
        style={{ transform: `translateX(${selectedIndex * 100}%)` }}
      />
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const selected = preference === value;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={selected}
            aria-label={label}
            title={label}
            onClick={() => setPreference(value)}
            className={cn(
              'relative z-10 flex items-center justify-center rounded-md transition-colors',
              'outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60 focus-visible:ring-offset-0',
              selected
                ? 'text-neutral-900 dark:text-white'
                : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white'
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
