'use client';

import { ActivityBrowser } from '@/components/library/ActivityBrowser';
import { PageHeader } from '@/components/layout/PageHeader';
import { Skeleton } from '@/components/ui/skeleton';
import { findTopic } from '@/lib/libraryTopics';
import { toneFor } from '@/components/library/tones';
import { LIBRARY_PATH } from '@/lib/libraryUrl';
import {
  ABOUT_TAB_HASH,
  PUBLIC_ACTIVITIES_PATH,
  listPublicTopics,
  topicNoun,
} from '@/lib/publicTopics';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound, useParams } from 'next/navigation';

// One topic of the library (a phoneme or a language topic): a paragraph about
// it and a grid of thumbnails. Clicking a thumbnail downloads the activity.
// When the clinical team wrote a longer text for the topic, a link opens it
// on the public page (/atividades/[slug]#sobre).

interface TopicText {
  about: string;
  hasPublicText: boolean;
}

export default function LibraryTopicPage() {
  const { topic: slug } = useParams<{ topic: string }>();
  const topic = findTopic(slug);
  // Admin text for this topic (LibraryTopicContent), or the default.
  const { data, isLoading } = useQuery<TopicText>({
    queryKey: ['library-topic', slug],
    enabled: !!topic,
    // Always re-read on open, so an admin's edit shows right away.
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      const res = await fetch(
        `/api/library/topics/${encodeURIComponent(slug)}`,
        { cache: 'no-store' }
      );
      const json: { success?: boolean; data?: Partial<TopicText> } = await res
        .json()
        .catch(() => ({}));
      if (!res.ok || typeof json.data?.about !== 'string') {
        throw new Error('Falha ao carregar o texto');
      }
      return {
        about: json.data.about,
        hasPublicText: json.data.hasPublicText === true,
      };
    },
  });
  if (!topic) notFound();
  const tone = toneFor(topic.groupId);
  // Legacy codes (e.g. "r") have no public page, so no link.
  const publicTopic = listPublicTopics().find((t) => t.slug === topic.slug);

  return (
    <div className="h-full">
      <PageHeader band={tone.band}>
        <Link
          href={LIBRARY_PATH}
          className="mb-4 inline-flex items-center gap-1 rounded-full bg-white dark:bg-neutral-900 px-3 py-1.5 text-sm font-semibold text-violet-950 dark:text-violet-100 shadow-sm hover:bg-violet-50 dark:hover:bg-violet-950/40"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Biblioteca
        </Link>
        <h1 className="font-display text-3xl font-black leading-tight text-violet-950 dark:text-violet-100 sm:text-4xl">
          {topic.title}
        </h1>
        {isLoading ? (
          <div className="mt-3 max-w-xl space-y-2" aria-hidden>
            <Skeleton className="h-4 w-full bg-white/60 dark:bg-neutral-900/60" />
            <Skeleton className="h-4 w-2/3 bg-white/60 dark:bg-neutral-900/60" />
          </div>
        ) : (
          // On error the default text is shown.
          <>
            <p className="mt-2 max-w-xl whitespace-pre-line leading-relaxed text-violet-950/80 dark:text-violet-100/80">
              {data?.about ?? topic.about}
            </p>
            {data?.hasPublicText && publicTopic && (
              <Link
                href={`${PUBLIC_ACTIVITIES_PATH}/${publicTopic.publicSlug}#${ABOUT_TAB_HASH}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-violet-950 underline decoration-violet-950/40 underline-offset-4 hover:decoration-violet-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 dark:text-violet-100 dark:decoration-violet-100/40"
              >
                Saiba mais sobre {topicNoun(publicTopic)}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
          </>
        )}
      </PageHeader>

      <div className="m-4 rounded-3xl bg-white dark:bg-neutral-900 p-6">
        <ActivityBrowser
          filter={topic.filter}
          tone={tone}
          emptyText="Em breve: as atividades deste tema estão em produção."
        />
      </div>
    </div>
  );
}
