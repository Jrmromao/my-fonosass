'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { useQuery } from '@tanstack/react-query';

interface Release {
  id: string;
  title: string;
  version: string | null;
  summary: string;
  sections: { title: string; items: string[] }[];
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const formatDate = (id: string) =>
  dateFormat.format(new Date(`${id}T00:00:00Z`));

/** Renders the **bold** parts of a release line; everything else is text. */
function Inline({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*]+\*\*)/)
        .map((part, i) =>
          part.startsWith('**') && part.endsWith('**') ? (
            <strong key={i}>{part.slice(2, -2)}</strong>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
    </>
  );
}

const INTERNAL = 'Interno';

/** Admin > Changelog: what shipped in each release (docs/releases/*.md). */
export function ReleaseNotesPanel() {
  const { data, isLoading, isError } = useQuery<Release[]>({
    queryKey: ['admin-releases'],
    queryFn: async () => {
      const res = await fetch('/api/admin/releases');
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error('releases');
      return json.data.releases as Release[];
    },
    staleTime: 5 * 60_000,
  });

  if (isLoading) return <Skeleton className="h-48 w-full rounded-2xl" />;

  if (isError || !data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Não foi possível carregar as novidades. Atualize a página.
      </p>
    );
  }

  if (data.length === 0) {
    return (
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Nenhuma release registrada ainda. Gere a primeira com{' '}
        <code>yarn release:notes --write</code>.
      </p>
    );
  }

  return (
    <ol className="divide-y divide-violet-200 dark:divide-neutral-800">
      {data.map((release, index) => (
        <li
          key={release.id}
          className="grid gap-4 py-10 first:pt-0 md:grid-cols-[13rem_1fr] md:gap-10"
        >
          <div className="md:sticky md:top-4 md:self-start">
            <time
              dateTime={release.id}
              className="block font-display text-lg font-bold text-violet-950 dark:text-violet-100"
            >
              {formatDate(release.id)}
            </time>
            {release.version && (
              <span className="mt-1 mr-1 inline-block rounded-full bg-violet-950 px-2 py-0.5 text-xs font-bold text-white dark:bg-violet-200 dark:text-violet-950">
                v{release.version}
              </span>
            )}
            {index === 0 && (
              <span className="mt-1 inline-block rounded-full bg-sun-300 px-2 py-0.5 text-xs font-bold text-violet-950">
                Mais recente
              </span>
            )}
          </div>

          <div className="max-w-2xl">
            {release.sections
              .filter((section) => section.title !== INTERNAL)
              .map((section) => (
                <div key={section.title} className="mt-6 first:mt-0">
                  <h4 className="text-base font-bold text-neutral-900 dark:text-neutral-100">
                    {section.title}
                  </h4>
                  <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-700 marker:text-neutral-400 dark:text-neutral-300">
                    {section.items.map((item) => (
                      <li key={item}>
                        <Inline text={item} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}

            {release.sections
              .filter((section) => section.title === INTERNAL)
              .map((section) => (
                <details key={section.title} className="mt-6">
                  <summary className="cursor-pointer text-sm font-semibold text-neutral-600 dark:text-neutral-400">
                    {section.title} ({section.items.length})
                  </summary>
                  <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-600 marker:text-neutral-400 dark:text-neutral-400">
                    {section.items.map((item) => (
                      <li key={item}>
                        <Inline text={item} />
                      </li>
                    ))}
                  </ul>
                </details>
              ))}

            {release.summary && (
              <p className="mt-6 text-xs text-neutral-500">
                {release.summary.replaceAll('`', '')}
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
