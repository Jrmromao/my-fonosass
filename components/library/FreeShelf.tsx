'use client';

import { useActivityDownload } from '@/hooks/useActivityDownload';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface FreeActivity {
  id: string;
  name: string;
  subject: string;
}

/**
 * This month's free activities, above the library, for people without a plan.
 * The server sends none to anyone else.
 */
export function FreeShelf() {
  const router = useRouter();
  const { downloadActivity, downloadingId, error } = useActivityDownload(() =>
    router.push('/painel/assinar')
  );
  const { data } = useQuery<FreeActivity[]>({
    queryKey: ['activities', 'free'],
    queryFn: async () => {
      const res = await fetch('/api/library/gratis');
      const json = await res.json();
      return res.ok && json.success ? json.data : [];
    },
  });
  if (!data?.length) return null;

  return (
    <section aria-labelledby="gratis-do-mes" className="px-4 pt-4">
      <h2
        id="gratis-do-mes"
        className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
      >
        Grátis este mês
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {data.map((activity) => (
          <li
            key={activity.id}
            className="flex items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900"
          >
            <img
              src={`/api/activities/${activity.id}/preview?w=480`}
              alt=""
              loading="lazy"
              className="h-[72px] w-[54px] shrink-0 rounded-md border border-neutral-200 bg-white object-cover dark:border-neutral-700"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {activity.name}
              </span>
              <span className="block text-xs text-neutral-600 dark:text-neutral-400">
                {activity.subject}
              </span>
            </span>
            <button
              type="button"
              aria-label={`Baixar ${activity.name}`}
              disabled={downloadingId !== null}
              onClick={() =>
                void downloadActivity({
                  id: activity.id,
                  name: activity.name,
                })
              }
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-coral-700 px-4 text-sm font-semibold text-white hover:bg-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <Download className="h-4 w-4" aria-hidden />
              {downloadingId === activity.id ? 'Preparando…' : 'Baixar'}
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p
          role="alert"
          className="mt-2 text-sm text-coral-800 dark:text-coral-300"
        >
          {error}
        </p>
      )}
    </section>
  );
}
