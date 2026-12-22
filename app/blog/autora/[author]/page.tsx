import ConversionCTA from '@/components/blog/ConversionCTA';
import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { getAllPosts, type BlogPost } from '@/lib/blog';
import {
  BLOG_AUTHORS,
  blogAuthorPath,
  getBlogAuthorBySlug,
} from '@/lib/blog/authors';
import { SITE_URL } from '@/lib/blog/structuredData';
import { founderBio } from '@/lib/founder';
import { safeJsonLd } from '@/lib/security/jsonLd';
import { SHARE_IMAGES } from '@/lib/shareImage';
import { generateBreadcrumbStructuredData } from '@/lib/seo-utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ChevronLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamicParams = false;

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

interface AuthorPageProps {
  params: Promise<{ author: string }>;
}

export function generateStaticParams() {
  return Object.keys(BLOG_AUTHORS).map((author) => ({ author }));
}

function formatPostDate(date: string): string {
  return format(new Date(`${date}T12:00:00`), "dd 'de' MMMM 'de' yyyy", {
    locale: ptBR,
  });
}

function getAuthorPosts(authorName: string): BlogPost[] {
  return getAllPosts().filter((post) => post.author === authorName);
}

export async function generateMetadata({
  params,
}: AuthorPageProps): Promise<Metadata> {
  const author = getBlogAuthorBySlug((await params).author);
  if (!author) return { title: 'Autora não encontrada' };

  const url = `${SITE_URL}${blogAuthorPath(author.slug)}`;
  const description = `${author.name} é ${author.role.toLowerCase()} (${author.crfa}), especialista em ${author.specialties}. Artigos sobre terapia infantil.`;

  return {
    title: `${author.name}, ${author.role.toLowerCase()}`,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: `${author.name}, ${author.role.toLowerCase()}`,
      description,
      type: 'profile',
      url,
      siteName: 'Almanaque da Fala',
      locale: 'pt_BR',
      images: SHARE_IMAGES,
    },
    twitter: {
      card: 'summary_large_image',
      title: `${author.name}, ${author.role.toLowerCase()}`,
      description,
      images: [SHARE_IMAGES[0].url],
    },
  };
}

export default async function BlogAuthorPage({ params }: AuthorPageProps) {
  const author = getBlogAuthorBySlug((await params).author);
  if (!author) notFound();

  const authorUrl = `${SITE_URL}${blogAuthorPath(author.slug)}`;
  const posts = getAuthorPosts(author.name);

  const profileJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url: authorUrl,
    mainEntity: {
      '@type': 'Person',
      '@id': `${authorUrl}#person`,
      name: author.name,
      jobTitle: author.role,
      description: author.bio,
      image: `${SITE_URL}${author.photo}`,
      url: authorUrl,
      sameAs: [author.instagram],
      worksFor: {
        '@type': 'Organization',
        name: 'Almanaque da Fala',
        url: SITE_URL,
      },
    },
  };

  const breadcrumbJsonLd = generateBreadcrumbStructuredData([
    { name: 'Início', url: SITE_URL },
    { name: 'Blog', url: `${SITE_URL}/blog` },
    { name: author.name, url: authorUrl },
  ]);

  return (
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(profileJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }}
      />
      <SharedNavbar tone="lavender" />

      <main id="main-content" className="pb-16 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-4xl px-6">
          <Link
            href="/blog"
            className={`mb-6 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-violet-950 shadow-sm hover:bg-violet-50 ${FOCUS_RING}`}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Blog
          </Link>

          <header className="rounded-3xl bg-white p-6 sm:p-10">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <Image
                src={author.photo}
                alt={`Foto de ${author.name}`}
                width={176}
                height={176}
                priority
                className="h-32 w-32 shrink-0 rounded-full object-cover object-[50%_30%] sm:h-44 sm:w-44"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium text-neutral-600">Autora</p>
                <h1 className="mt-1 font-display text-3xl font-bold text-violet-950 sm:text-4xl">
                  {author.name}
                </h1>
                <p className="mt-2 text-base font-medium text-neutral-700">
                  {author.role} · {author.crfa}
                </p>
                <p className="mt-4 text-base leading-relaxed text-neutral-600">
                  {founderBio(author.name, author.crfa)}
                </p>
              </div>
            </div>
            <div className="mt-6 border-t border-neutral-100 pt-5">
              <a
                href={author.instagram}
                target="_blank"
                rel="nofollow noopener noreferrer"
                className={`rounded-sm text-sm font-semibold text-coral-800 underline decoration-coral-300 underline-offset-4 hover:decoration-coral-500 ${FOCUS_RING}`}
              >
                Instagram da autora
              </a>
            </div>
          </header>

          <section
            aria-labelledby="artigos-autora"
            className="mt-6 rounded-3xl bg-white p-6 sm:p-8"
          >
            <h2
              id="artigos-autora"
              className="font-display text-xl font-bold text-violet-950"
            >
              Artigos escritos por {author.name}
            </h2>
            {posts.length === 0 ? (
              <p className="mt-4 text-base text-neutral-600">
                Os primeiros artigos serão publicados em breve.
              </p>
            ) : (
              <ul className="mt-5 space-y-4">
                {posts.map((post) => (
                  <li key={post.slug}>
                    <Link
                      href={`/blog/${post.slug}`}
                      className={`block rounded-2xl border border-neutral-200 p-5 transition-colors hover:bg-violet-50 ${FOCUS_RING}`}
                    >
                      <p className="text-xs font-medium text-neutral-600">
                        {formatPostDate(post.date)} · {post.readingTime} min de
                        leitura
                      </p>
                      <h3 className="mt-1 font-display text-lg font-bold text-violet-950">
                        {post.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                        {post.excerpt}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ConversionCTA className="mt-6" />
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
