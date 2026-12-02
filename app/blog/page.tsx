import BlogPageClient from '@/components/blog/BlogPageClient';
import { getAllPosts } from '@/lib/blog';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Blog - Dicas e Recursos para Fonoaudiólogos',
  description:
    'Artigos especializados, dicas práticas e recursos para fonoaudiólogos brasileiros.',
  keywords: [
    'fonoaudiologia',
    'dicas fonoaudiólogo',
    'exercícios fonoaudiológicos',
  ],
  alternates: { canonical: 'https://www.almanaquedafala.com.br/blog' },
};

interface BlogPageProps {
  searchParams: Promise<{ tag?: string | string[]; page?: string | string[] }>;
}

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const params = await searchParams;
  const articles = getAllPosts();

  // Only accept tags that exist, so the URL can't inject arbitrary text.
  const rawTag = firstValue(params.tag)?.trim();
  const selectedTag =
    rawTag && articles.some((a) => a.tags.includes(rawTag)) ? rawTag : null;

  const parsedPage = Number.parseInt(firstValue(params.page) ?? '1', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return (
    <BlogPageClient articles={articles} selectedTag={selectedTag} page={page} />
  );
}
