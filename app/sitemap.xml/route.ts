import { prisma } from '@/app/db';
import { getAllPosts, latestPostModified, postLastModified } from '@/lib/blog';
import { BLOG_AUTHORS, blogAuthorPath } from '@/lib/blog/authors';
import { isClinicsEnabled, isPublicProfileEnabled } from '@/lib/features';
import {
  CITY_PAGES_PATH,
  cityPath,
  profilePath,
} from '@/lib/public-profile/options';
import { sitemapEntries as publicProfileSitemap } from '@/lib/public-profile/service';
import { getPublicTopicCounts } from '@/lib/publicCatalog';
import { PUBLIC_ACTIVITIES_PATH, listPublicTopics } from '@/lib/publicTopics';
import { ROLETA_PHONEME_KEYS } from '@/lib/games/roletaWords';
import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

const BASE_URL = 'https://www.almanaquedafala.com.br';

interface SitemapEntry {
  url: string;
  /** Only real modification dates. Google ignores lastmod when it is always "now". */
  lastModified?: string;
}

// Indexable public pages. /comunidade and /recursos-gratuitos are left out
// while they are noindex (no published resources yet).
const STATIC_PATHS = [
  '/',
  '/faq',
  '/contato',
  '/privacidade',
  '/termos',
  '/cookies',
  '/lgpd',
];

function toDate(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toISOString();
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function getResourceEntries(): Promise<SitemapEntry[]> {
  try {
    const resources = await prisma.resource.findMany({
      // Only free resources are public pages (OWASP 2026-12-25, H1).
      where: { isPublished: true, isFree: true },
      select: { id: true, slug: true, updatedAt: true },
    });
    return resources.map((resource) => ({
      url: `${BASE_URL}/recursos-gratuitos/${resource.slug || resource.id}`,
      lastModified: resource.updatedAt.toISOString(),
    }));
  } catch (error) {
    // A database hiccup must not take the whole sitemap down.
    logger.error('sitemap-xml', 'Sitemap: could not load resources', error);
    return [];
  }
}

// Public profiles and city pages with enough profiles (perfil público, R8).
async function getPublicProfileEntries(): Promise<SitemapEntry[]> {
  if (!isPublicProfileEnabled()) return [];
  try {
    const { profiles, cities } = await publicProfileSitemap();
    const states = [...new Set(cities.map((c) => c.uf))];
    return [
      { url: `${BASE_URL}${CITY_PAGES_PATH}` },
      ...states.map((uf) => ({
        url: `${BASE_URL}${CITY_PAGES_PATH}/${uf.toLowerCase()}`,
      })),
      ...cities.map((c) => ({
        url: `${BASE_URL}${cityPath(c.uf, c.citySlug)}`,
        lastModified: c.lastModified.toISOString(),
      })),
      ...profiles.map((p) => ({
        url: `${BASE_URL}${profilePath(p.slug)}`,
        lastModified: p.updatedAt.toISOString(),
      })),
    ];
  } catch (error) {
    logger.error(
      'sitemap-xml',
      'Sitemap: could not load public profiles',
      error
    );
    return [];
  }
}

// Topic pages appear once they have activities; refresh hourly so new ones
// show up without a deploy.
export const revalidate = 3600;

// Visible clinics (docs/specs/clinicas, R9).
async function getClinicEntries(): Promise<SitemapEntry[]> {
  if (!isClinicsEnabled()) return [];
  try {
    const { listSitemapClinics } = await import('@/lib/clinics/service');
    return (await listSitemapClinics()).map((c) => ({
      url: `${BASE_URL}${profilePath(c.handle)}`,
      lastModified: c.updatedAt.toISOString(),
    }));
  } catch (error) {
    logger.error('sitemap-xml', 'Sitemap: could not load clinics', error);
    return [];
  }
}

async function getTopicEntries(): Promise<SitemapEntry[]> {
  const counts = await getPublicTopicCounts();
  return [
    { url: `${BASE_URL}${PUBLIC_ACTIVITIES_PATH}` },
    ...listPublicTopics()
      .filter((topic) => (counts.get(topic.publicSlug) ?? 0) > 0)
      .map((topic) => ({
        url: `${BASE_URL}${PUBLIC_ACTIVITIES_PATH}/${topic.publicSlug}`,
      })),
  ];
}

export async function GET() {
  const posts = getAllPosts();
  const blogLastModified = latestPostModified(posts);
  const authorEntries: SitemapEntry[] = Object.values(BLOG_AUTHORS).map(
    (author) => {
      const last = latestPostModified(
        posts.filter((post) => post.author === author.name)
      );
      return {
        url: `${BASE_URL}${blogAuthorPath(author.slug)}`,
        ...(last ? { lastModified: toDate(last) } : {}),
      };
    }
  );

  const entries: SitemapEntry[] = [
    ...STATIC_PATHS.map((path) => ({
      url: path === '/' ? BASE_URL : `${BASE_URL}${path}`,
    })),
    {
      url: `${BASE_URL}/blog`,
      ...(blogLastModified ? { lastModified: toDate(blogLastModified) } : {}),
    },
    ...posts.map((post) => ({
      url: `${BASE_URL}/blog/${post.slug}`,
      lastModified: toDate(postLastModified(post)),
    })),
    ...authorEntries,
    ...ROLETA_PHONEME_KEYS.map((slug) => ({
      url: `${BASE_URL}/jogos/roleta/${slug}`,
    })),
    ...(await getTopicEntries()),
    ...(await getResourceEntries()),
    ...(await getPublicProfileEntries()),
    ...(await getClinicEntries()),
  ];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) =>
      `  <url>
    <loc>${escapeXml(entry.url)}</loc>${
      entry.lastModified ? `\n    <lastmod>${entry.lastModified}</lastmod>` : ''
    }
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new NextResponse(sitemap, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
