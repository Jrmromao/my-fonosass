'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { useAdminReleases } from '@/hooks/useAdminReleases';
import { useState } from 'react';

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
/** Hand-written highlights: always shown in full, never cut at 10. */
const HIGHLIGHTS = 'Destaques';
export const VISIBLE_ITEMS = 10;

/** A list that shows the first 10 items and a "Ver todos (N)" button. */
function ItemList({
  items,
  className,
  limit = VISIBLE_ITEMS,
}: {
  items: string[];
  className: string;
  limit?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, limit);
  return (
    <>
      <ul className={className}>
        {shown.map((item) => (
          <li key={item}>
            <Inline text={item} />
          </li>
        ))}
      </ul>
      {items.length > limit && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-2 text-sm font-semibold text-coral-800 hover:underline dark:text-coral-300"
        >
          {expanded ? 'Ver menos' : `Ver todos (${items.length})`}
        </button>
      )}
    </>
  );
}

/** Admin > Changelog: what shipped in each release (docs/releases/*.md). */
export function ReleaseNotesPanel() {
  const { data: result, isLoading, isError } = useAdminReleases();
  const data = result?.releases;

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
                  <ItemList
                    items={section.items}
                    limit={
                      section.title === HIGHLIGHTS
                        ? section.items.length
                        : VISIBLE_ITEMS
                    }
                    className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-700 marker:text-neutral-400 dark:text-neutral-300"
                  />
                </div>
              ))}

            {release.sections
              .filter((section) => section.title === INTERNAL)
              .map((section) => (
                <details key={section.title} className="mt-6">
                  <summary className="cursor-pointer text-sm font-semibold text-neutral-600 dark:text-neutral-400">
                    {section.title} ({section.items.length})
                  </summary>
                  <ItemList
                    items={section.items}
                    className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-600 marker:text-neutral-400 dark:text-neutral-400"
                  />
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
