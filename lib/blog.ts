import fs from 'fs';
import matter from 'gray-matter';
import path from 'path';
import { z } from 'zod';
import { latestPostModified, postLastModified } from './blog/dates';

export { latestPostModified, postLastModified };

const postsDirectory = path.join(process.cwd(), 'app/blog/posts');

/** Same shape as real blog slugs; also blocks path traversal. */
export const BLOG_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const WORDS_PER_MINUTE = 200;

function isRealDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** YYYY-MM-DD. YAML parses unquoted dates into Date objects, so accept those too. */
const dateSchema = z.preprocess(
  (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'a data deve usar o formato AAAA-MM-DD')
    .refine(isRealDate, 'a data não existe no calendário')
);

const faqItemSchema = z.object({
  question: z.string().trim().min(1),
  answer: z.string().trim().min(1),
});

export const blogFrontMatterSchema = z.object({
  title: z.string().trim().min(1),
  excerpt: z.string().trim().min(1),
  date: dateSchema,
  /** Last substantive edit (YYYY-MM-DD). Drives dateModified and sitemap lastmod. */
  updated: dateSchema.optional(),
  author: z.string().trim().min(1),
  authorRole: z.string().trim().min(1).optional(),
  authorInstagram: z.url().optional(),
  category: z.string().trim().min(1).optional(),
  tags: z.array(z.string().trim().min(1)).default([]),
  featured: z.boolean().default(false),
  /** Rendered as a visible FAQ section plus FAQPage JSON-LD. */
  faq: z.array(faqItemSchema).default([]),
  seo: z
    .object({
      title: z.string().trim().min(1),
      description: z.string().trim().min(1),
      keywords: z.array(z.string().trim().min(1)).default([]),
    })
    .optional(),
});

export type BlogFrontMatter = z.infer<typeof blogFrontMatterSchema>;

export interface BlogPost extends BlogFrontMatter {
  slug: string;
  content: string;
  readingTime: number;
}

export function calculateReadingTime(content: string): number {
  const wordCount = content.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));
}

/**
 * Parses and validates a post. Throws with the slug and every invalid field,
 * so a malformed post fails the build instead of rendering broken pages.
 */
export function parseBlogPost(slug: string, fileContents: string): BlogPost {
  if (!BLOG_SLUG_PATTERN.test(slug)) {
    throw new Error(
      `Post de blog "${slug}.md": o nome do arquivo deve usar letras minúsculas, números e hífens`
    );
  }

  const { data, content } = matter(fileContents);
  const parsed = blogFrontMatterSchema.safeParse(data);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Post de blog "${slug}.md" inválido: ${issues}`);
  }

  return {
    ...parsed.data,
    slug,
    content,
    readingTime: calculateReadingTime(content),
  };
}

function readPostFile(fileName: string): BlogPost {
  const slug = fileName.replace(/\.md$/, '');
  const fileContents = fs.readFileSync(
    path.join(postsDirectory, fileName),
    'utf8'
  );
  return parseBlogPost(slug, fileContents);
}

function compareByDateDesc(a: BlogPost, b: BlogPost): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  return a.slug.localeCompare(b.slug);
}

// Posts are static files shipped with the deployment, so in production they
// can be read once per process. In development the cache is skipped so edits
// show up without a restart.
let cachedPosts: BlogPost[] | null = null;

export function getAllPosts(): BlogPost[] {
  if (cachedPosts && process.env.NODE_ENV === 'production') {
    return cachedPosts;
  }

  const posts = fs
    .readdirSync(postsDirectory)
    .filter((name) => name.endsWith('.md'))
    .map(readPostFile)
    .sort(compareByDateDesc);

  cachedPosts = posts;
  return posts;
}

export function getPostBySlug(slug: string): BlogPost | null {
  if (!BLOG_SLUG_PATTERN.test(slug)) return null;

  try {
    return readPostFile(`${slug}.md`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export function getFeaturedPosts(): BlogPost[] {
  return getAllPosts().filter((post) => post.featured);
}

export function getPostsByTag(tag: string): BlogPost[] {
  return getAllPosts().filter((post) =>
    post.tags.some((t) => t.toLowerCase() === tag.toLowerCase())
  );
}
