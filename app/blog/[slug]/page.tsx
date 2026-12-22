import BlogPostClient from '@/components/blog/BlogPostClient';
import { getAllPosts, getPostBySlug, postLastModified } from '@/lib/blog';
import { blogAuthorPath, getBlogAuthorByName } from '@/lib/blog/authors';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';

const SITE = 'https://www.almanaquedafala.com.br';

interface BlogPostPageProps {
  params: Promise<{
    slug: string;
  }>;
}

// Every post is a file in the repo and is built ahead of time, so any other
// slug is a real 404. Without this, the root loading.tsx starts streaming
// before notFound() runs and unknown slugs answered 200 ("soft 404").
export const dynamicParams = false;

export async function generateStaticParams() {
  const posts = getAllPosts();
  return posts.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    return {
      title: 'Artigo não encontrado',
      description: 'O artigo que você está procurando não foi encontrado.',
    };
  }

  // The root layout's title template appends "| Almanaque da Fala", and most
  // posts already end their SEO title with it. Strip it to avoid doubling.
  const seoTitle = (post.seo?.title || post.title).replace(
    /\s*\|\s*Almanaque da Fala\s*$/i,
    ''
  );

  const canonical = `${SITE}/blog/${post.slug}`;
  const author = getBlogAuthorByName(post.author);
  // Every post has a generated 1200x630 card at /blog/<slug>/og.
  const ogImage = {
    url: `${SITE}/blog/${post.slug}/og`,
    width: 1200,
    height: 630,
    alt: post.title,
  };

  return {
    title: seoTitle,
    description: post.seo?.description || post.excerpt,
    keywords: post.seo?.keywords || post.tags,
    authors: [
      {
        name: post.author,
        ...(author ? { url: `${SITE}${blogAuthorPath(author.slug)}` } : {}),
      },
    ],
    alternates: {
      canonical,
    },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      type: 'article',
      url: canonical,
      siteName: 'Almanaque da Fala',
      locale: 'pt_BR',
      publishedTime: post.date,
      modifiedTime: postLastModified(post),
      authors: [author ? `${SITE}${blogAuthorPath(author.slug)}` : post.author],
      tags: post.tags,
      images: [ogImage],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.excerpt,
      images: [ogImage.url],
    },
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  // Every post links to 3 others, so crawlers can reach all posts from any
  // one of them. Posts sharing a tag come first, then the most recent ones
  // (tags rarely match exactly, which left many posts with no links).
  const others = getAllPosts().filter((p) => p.slug !== post.slug);
  const byTag = others.filter((p) =>
    p.tags.some((tag) => post.tags.includes(tag))
  );
  const relatedPosts = [
    ...byTag,
    ...others.filter((p) => !byTag.includes(p)),
  ].slice(0, 3);

  return <BlogPostClient post={post} relatedPosts={relatedPosts} />;
}
