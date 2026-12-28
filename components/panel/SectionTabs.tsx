'use client';

import { TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ReactNode } from 'react';

/** Tab bar of the panel editors: scrolls sideways on narrow phones. */
export function SectionTabList({
  tabs,
}: {
  tabs: readonly { value: string; label: string }[];
}) {
  return (
    <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 dark:bg-neutral-900">
      {tabs.map((tab) => (
        <TabsTrigger
          key={tab.value}
          value={tab.value}
          className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-neutral-600 data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:text-neutral-300 dark:data-[state=active]:bg-neutral-100 dark:data-[state=active]:text-neutral-900"
        >
          {tab.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
}

/**
 * Stays mounted while hidden, so typed values, ids and error messages survive
 * a tab change.
 */
export function SectionPanel({
  value,
  children,
}: {
  value: string;
  children: ReactNode;
}) {
  return (
    <TabsContent
      value={value}
      forceMount
      className="mt-0 space-y-4 data-[state=inactive]:hidden"
    >
      {children}
    </TabsContent>
  );
}
