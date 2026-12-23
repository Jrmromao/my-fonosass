import ExampleWord from '@/components/landing/ExampleWord';
import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { getPublicTopicCounts } from '@/lib/publicCatalog';
import {
  PUBLIC_ACTIVITIES_PATH,
  listPublicTopics,
  type PublicTopic,
} from '@/lib/publicTopics';
import { PHONEME_GROUPS } from '@/lib/phonemes';
import type { Metadata } from 'next';
import Link from 'next/link';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Atividades para estimular a fala e a linguagem, para imprimir',
  description:
    'Atividades de fonoaudiologia para estimular a fala e a linguagem, organizadas por fonema e por tema (linguagem, cores, animais, números), para imprimir e usar na terapia com crianças.',
  alternates: { canonical: PUBLIC_ACTIVITIES_PATH },
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

// Same order and headings as the library on the landing page.
const SECTIONS: { id: string; title: string; description: string }[] = [
  ...PHONEME_GROUPS.map((g) => ({
    id: g.id,
    title: g.title,
    description: g.description,
  })),
  {
    id: 'linguagem',
    title: 'Linguagem',
    description:
      'Vocabulário, compreensão e expressão, independente do fonema.',
  },
  {
    id: 'temas',
    title: 'Outros',
    description: 'Temas de vocabulário e categorias, independente do fonema.',
  },
];

function TopicCard({ topic, count }: { topic: PublicTopic; count: number }) {
  const available = count > 0;
  return (
    <Link
      href={`${PUBLIC_ACTIVITIES_PATH}/${topic.publicSlug}`}
      className={`group flex h-full flex-col justify-between gap-5 rounded-lg p-4 transition-colors ${
        available
          ? 'border-2 border-sky-300 bg-sky-100 hover:border-neutral-900 hover:bg-neutral-900'
          : 'border border-neutral-200 bg-white hover:bg-neutral-50'
      } ${focusRing}`}
    >
      <span className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <span
          className={`font-semibold ${topic.example ? 'font-phoneme text-base' : 'font-display text-base'} ${
            available
              ? 'text-neutral-900 group-hover:text-white'
              : 'text-neutral-600'
          }`}
        >
          {topic.shortName}
        </span>
        <span
          className={`text-xs ${
            available
              ? 'text-neutral-600 group-hover:text-neutral-300'
              : 'text-neutral-600'
          }`}
        >
          {available
            ? `${count} ${count === 1 ? 'atividade' : 'atividades'}`
            : 'Em breve'}
        </span>
      </span>
      {topic.example && (
        <ExampleWord
          word={topic.example}
          className={`font-display text-2xl font-bold ${
            available
              ? 'text-neutral-900 group-hover:text-white'
              : 'text-neutral-600'
          }`}
          decorationClass={
            available ? 'decoration-coral-500' : 'decoration-neutral-300'
          }
        />
      )}
    </Link>
  );
}

export default async function AtividadesPage() {
  const counts = await getPublicTopicCounts();
  const topics = listPublicTopics();

  return (
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <SharedNavbar tone="lavender" />

      <main id="main-content" className="pb-16 pt-28 md:pb-20 md:pt-32">
        <div className="mx-auto max-w-6xl px-6">
          <header className="mb-10 max-w-2xl">
            <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
              Atividades para estimular a fala e a linguagem
            </h1>
            <p className="mt-3 text-base leading-relaxed text-neutral-600">
              Materiais para imprimir e usar na terapia da fala com crianças,
              organizados por fonema e por tema. Escolha um fonema ou um tema
              para ver as atividades disponíveis.
            </p>
          </header>

          <div className="space-y-12">
            {SECTIONS.map((section) => {
              const items = topics.filter((t) => t.groupId === section.id);
              if (items.length === 0) return null;
              return (
                <section
                  key={section.id}
                  aria-labelledby={`grupo-${section.id}`}
                >
                  <div className="mb-4 flex flex-col sm:flex-row sm:items-baseline sm:gap-3">
                    <h2
                      id={`grupo-${section.id}`}
                      className="font-display text-lg font-bold text-violet-950"
                    >
                      {section.title}
                    </h2>
                    <p className="text-sm text-neutral-600">
                      {section.description}
                    </p>
                  </div>
                  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {items.map((topic) => (
                      <li key={topic.publicSlug}>
                        <TopicCard
                          topic={topic}
                          count={counts.get(topic.publicSlug) ?? 0}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
