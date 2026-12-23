import { SHARE_IMAGES } from '@/lib/shareImage';
import ActivityCardGrid, {
  type ActivityCard,
} from '@/components/atividades/ActivityCardGrid';
import LibraryCtaLink from '@/components/atividades/LibraryCtaLink';
import TopicTabs from '@/components/atividades/TopicTabs';
import ExampleWord from '@/components/landing/ExampleWord';
import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { toneFor } from '@/components/library/tones';
import { FREE_SAMPLE_COUNT } from '@/lib/access-constants';
import { getPublicTopicData } from '@/lib/publicCatalog';
import {
  ABOUT_TAB_HASH,
  PUBLIC_ACTIVITIES_PATH,
  TEASER_VERSION,
  findPublicTopic,
  listPublicTopics,
  topicHeading,
  topicNoun,
} from '@/lib/publicTopics';
import { getTopicRelatedPosts } from '@/lib/blog/topicPosts';
import { generateBreadcrumbStructuredData } from '@/lib/seo-utils';
import { safeJsonLd } from '@/lib/security/jsonLd';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

const SITE = 'https://www.almanaquedafala.com.br';

// Counts and lists change a few times a week.
export const revalidate = 3600;
// Only the topics of the taxonomy have pages; anything else is a real 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return listPublicTopics().map((topic) => ({ slug: topic.publicSlug }));
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

// Styles for the clinical team's markdown. Not `.prose`: the typography
// plugin isn't installed and app/globals.css styles `.prose` for blog posts
// (large headings, no bullets). Child selectors so headings win over the
// sibling spacing.
const TOPIC_TEXT_CLASS = [
  'text-base leading-relaxed text-neutral-700',
  '[&>*+*]:mt-4',
  '[&>h2]:mt-8 [&>h2:first-child]:mt-0 [&>h2]:font-display [&>h2]:text-lg [&>h2]:font-bold [&>h2]:text-violet-950',
  '[&>h3]:mt-6 [&>h3]:font-semibold [&>h3]:text-neutral-900',
  '[&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-5 [&_ol]:pl-5 [&_li+li]:mt-1.5',
  '[&_strong]:font-semibold [&_strong]:text-neutral-900',
  '[&_a]:font-medium [&_a]:text-coral-800 [&_a]:underline [&_a]:underline-offset-4',
].join(' ');

const countLabel = (n: number) =>
  `${n} ${n === 1 ? 'atividade' : 'atividades'}`;

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const topic = findPublicTopic(slug);
  if (!topic) return {};

  const { count } = await getPublicTopicData(topic);
  const heading = topicHeading(topic);
  const path = `${PUBLIC_ACTIVITIES_PATH}/${topic.publicSlug}`;
  const description = topic.isPhoneme
    ? `${heading} prontas para imprimir, criadas e revisadas por fonoaudióloga. Material de apoio para a terapia da fala com crianças.`
    : `${heading} prontas para imprimir, criadas e revisadas por fonoaudióloga. Material de apoio para sessões de linguagem com crianças.`;

  return {
    title: `${heading} para imprimir`,
    description,
    alternates: { canonical: path },
    openGraph: {
      title: `${heading} para imprimir`,
      description,
      url: `${SITE}${path}`,
      type: 'website',
      images: SHARE_IMAGES,
    },
    // A page with no activities has nothing to offer a searcher yet.
    ...(count === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function AtividadesTopicPage({ params }: PageProps) {
  const { slug } = await params;
  const topic = findPublicTopic(slug);
  if (!topic) notFound();

  const data = await getPublicTopicData(topic);
  const heading = topicHeading(topic);
  const tone = toneFor(topic.groupId);
  const noun = topicNoun(topic);
  const siblings = listPublicTopics().filter(
    (t) => t.groupId === topic.groupId && t.publicSlug !== topic.publicSlug
  );
  const relatedPosts = getTopicRelatedPosts(topic.publicSlug);

  // Free samples first (with the badge), then the rest, newest first.
  const freeIds = new Set(data.freeSamples.map((s) => s.id));
  const cards: ActivityCard[] = [
    ...data.freeSamples.map((s) => ({
      id: s.id,
      title: s.title,
      typeLabel: s.typeLabel,
      free: true,
      // Free samples are shown sharp; the rest is a blurred teaser.
      src: `/api/free-preview/${s.imageFileId}?w=512`,
    })),
    ...data.activities
      .filter((a) => !freeIds.has(a.id))
      .map((a) => ({
        ...a,
        free: false,
        src: `/api/public-preview/${a.id}?v=${TEASER_VERSION}`,
      })),
  ];

  const activitiesContent = (
    <>
      {cards.length > 0 ? (
        <ActivityCardGrid
          cards={cards}
          libraryPath={topic.libraryPath}
          topicPhrase={heading.replace(/^Atividades /, '')}
          totalCount={data.count}
        />
      ) : (
        <p className="text-base text-neutral-600">
          As atividades deste tema estão em produção e entram na biblioteca nos
          próximos meses, sem custo extra para assinantes.
        </p>
      )}

      {data.freeSamples.length > 0 && (
        <p className="mt-6 text-sm text-neutral-600">
          As marcadas como &ldquo;Grátis&rdquo; você baixa criando uma conta. As
          demais fazem parte da assinatura.
        </p>
      )}

      {data.count > cards.length && (
        <p className="mt-4 text-sm text-neutral-600">
          E mais {data.count - cards.length} na biblioteca.
        </p>
      )}
    </>
  );

  const breadcrumb = generateBreadcrumbStructuredData([
    { name: 'Início', url: SITE },
    { name: 'Atividades', url: `${SITE}${PUBLIC_ACTIVITIES_PATH}` },
    {
      name: heading,
      url: `${SITE}${PUBLIC_ACTIVITIES_PATH}/${topic.publicSlug}`,
    },
  ]);

  return (
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumb) }}
      />
      <SharedNavbar tone="lavender" />

      <main id="main-content" className="pb-16 pt-28 md:pb-20 md:pt-32">
        <div className="mx-auto max-w-6xl px-6">
          <nav aria-label="Navegação" className="mb-6 text-sm text-neutral-600">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link
                  href="/"
                  className={`rounded-sm hover:text-neutral-900 ${focusRing}`}
                >
                  Início
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link
                  href={PUBLIC_ACTIVITIES_PATH}
                  className={`rounded-sm hover:text-neutral-900 ${focusRing}`}
                >
                  Atividades
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-neutral-900">
                {topic.shortName}
              </li>
            </ol>
          </nav>

          <header className={`rounded-3xl p-6 sm:p-10 ${tone.band}`}>
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
                  {heading}
                </h1>
                <p className="mt-4 text-base leading-relaxed text-neutral-900">
                  {data.about}
                </p>
                <p className="mt-4 text-sm font-medium text-neutral-900">
                  {data.count > 0
                    ? `${countLabel(data.count)} prontas para imprimir`
                    : 'Em breve na biblioteca'}
                </p>
                {data.publicHtml && (
                  <a
                    href={`#${ABOUT_TAB_HASH}`}
                    className={`mt-3 inline-block rounded-sm text-sm font-semibold text-neutral-900 underline decoration-neutral-400 underline-offset-4 hover:decoration-neutral-900 ${focusRing}`}
                  >
                    Saiba mais sobre {noun}
                  </a>
                )}
              </div>
              {topic.example && (
                <div className="shrink-0 rounded-2xl bg-white px-8 py-6 text-center">
                  <span className="block font-phoneme text-sm text-neutral-600">
                    {topic.shortName}
                  </span>
                  <ExampleWord
                    word={topic.example}
                    className="mt-1 block font-display text-4xl font-bold text-neutral-900"
                    decorationClass="decoration-coral-500"
                  />
                </div>
              )}
            </div>
          </header>

          <div className="mt-8 grid gap-6 lg:grid-cols-3 lg:gap-8">
            <div className="lg:col-span-2">
              {data.publicHtml ? (
                <TopicTabs
                  activitiesLabel="Atividades"
                  activitiesCount={data.count}
                  aboutLabel={`Sobre ${noun}`}
                  aboutShortLabel="Sobre"
                  activities={
                    <>
                      <h2 className="sr-only">Atividades disponíveis</h2>
                      {activitiesContent}
                    </>
                  }
                  about={
                    <>
                      {/* The tab already shows this title. */}
                      <h2 className="sr-only">Sobre {noun}</h2>
                      <div
                        className={TOPIC_TEXT_CLASS}
                        dangerouslySetInnerHTML={{ __html: data.publicHtml }}
                      />
                    </>
                  }
                />
              ) : (
                <section
                  aria-labelledby="lista-atividades"
                  className="rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8"
                >
                  <h2
                    id="lista-atividades"
                    className="font-display text-xl font-bold text-violet-950"
                  >
                    Atividades disponíveis
                  </h2>
                  <div className="mt-6">{activitiesContent}</div>
                </section>
              )}

              {relatedPosts.length > 0 && (
                <section
                  aria-labelledby="leia-tambem-topico"
                  className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8"
                >
                  <h2
                    id="leia-tambem-topico"
                    className="font-display text-xl font-bold text-violet-950"
                  >
                    Leia também
                  </h2>
                  <ul className="mt-5 grid gap-4 sm:grid-cols-2">
                    {relatedPosts.map((post) => (
                      <li key={post.slug}>
                        <Link
                          href={`/blog/${post.slug}`}
                          className={`block h-full rounded-2xl border border-neutral-200 p-4 transition-colors hover:bg-violet-50 ${focusRing}`}
                        >
                          <span className="line-clamp-3 text-sm font-semibold leading-snug text-neutral-900">
                            {post.title}
                          </span>
                          <span className="mt-2 line-clamp-3 block text-xs leading-relaxed text-neutral-600">
                            {post.excerpt}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className="space-y-4 lg:sticky lg:top-28 lg:self-start">
              <section className="rounded-2xl border border-neutral-200 bg-white p-6">
                <h2 className="text-base font-semibold text-neutral-900">
                  Como funciona
                </h2>
                <ul className="mt-3 space-y-2 text-sm leading-relaxed text-neutral-600">
                  <li>
                    Atividades prontas para imprimir, em PDF ou imagem (PNG ou
                    JPG).
                  </li>
                  <li>
                    Com a conta gratuita, você baixa as {FREE_SAMPLE_COUNT}{' '}
                    atividades marcadas como &ldquo;Grátis&rdquo;.
                  </li>
                  <li>A assinatura libera a biblioteca inteira.</li>
                </ul>
                <LibraryCtaLink
                  libraryPath={topic.libraryPath}
                  signedInLabel="Abrir na biblioteca"
                  visitorLabel="Criar conta grátis"
                  className={`mt-5 inline-flex h-10 w-full items-center justify-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 ${focusRing}`}
                />
                <Link
                  href="/#planos"
                  className={`mt-3 block rounded-sm text-center text-sm font-medium text-neutral-700 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900 ${focusRing}`}
                >
                  Ver planos
                </Link>
              </section>

              {siblings.length > 0 && (
                <section className="rounded-2xl border border-neutral-200 bg-white p-6">
                  <h2 className="text-base font-semibold text-neutral-900">
                    Outros temas
                  </h2>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {siblings.map((sibling) => (
                      <li key={sibling.publicSlug}>
                        <Link
                          href={`${PUBLIC_ACTIVITIES_PATH}/${sibling.publicSlug}`}
                          className={`inline-block rounded-md px-3 py-1.5 text-sm font-medium text-violet-950 transition-colors hover:bg-neutral-900 hover:text-white ${tone.chip} ${focusRing}`}
                        >
                          {sibling.shortName}
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={PUBLIC_ACTIVITIES_PATH}
                    className={`mt-4 inline-block rounded-sm text-sm font-medium text-neutral-700 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900 ${focusRing}`}
                  >
                    Ver todos os temas
                  </Link>
                </section>
              )}
            </aside>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
