'use client';

import { isKitsEnabled } from '@/lib/features';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { KitStack } from './KitStack';

interface LibraryKit {
  slug: string;
  title: string;
  activities: { id: string; free: boolean }[];
  downloads?: number;
}

const SHOWN = 3;

/**
 * "Kits prontos" above the library (docs/specs/kits-compartilhaveis, R9).
 * Nothing at all while there is no published kit.
 */
export function KitShelf() {
  const [all, setAll] = useState(false);
  const { data } = useQuery<LibraryKit[]>({
    queryKey: ['kits'],
    enabled: isKitsEnabled(),
    queryFn: async () => {
      const res = await fetch('/api/kits');
      const json = await res.json();
      return res.ok && json.success ? json.data : [];
    },
  });
  if (!data?.length) return null;
  const shown = all ? data : data.slice(0, SHOWN);

  return (
    <section aria-labelledby="kits-prontos" className="px-4 pt-4">
      <h2
        id="kits-prontos"
        className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
      >
        Kits prontos
      </h2>
      <ul className="divide-y divide-neutral-100 overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:divide-neutral-800 dark:border-neutral-700 dark:bg-neutral-900">
        {shown.map((kit) => {
          const free = kit.activities.filter((a) => a.free).length;
          return (
            <li key={kit.slug}>
              <Link
                href={`/kit/${kit.slug}?origem=biblioteca`}
                className="flex items-center gap-4 px-4 py-3 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-coral-700 dark:hover:bg-neutral-800"
              >
                <KitStack ids={kit.activities.map((a) => a.id)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                    {kit.title}
                  </span>
                  <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                    {kit.activities.length} atividades
                    {free > 0 ? ` · ${free} grátis` : ''}
                    {kit.downloads
                      ? ` · ${kit.downloads} ${kit.downloads === 1 ? 'download' : 'downloads'}`
                      : ''}
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 text-neutral-400 dark:text-neutral-500"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ul>
      {data.length > SHOWN && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="mt-2 rounded-sm px-1 text-sm font-semibold text-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 dark:text-coral-300"
        >
          {all ? 'Ver menos' : 'Ver todos os kits'}
        </button>
      )}
    </section>
  );
}
