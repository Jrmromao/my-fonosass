// Author profiles shown on blog posts and on /blog/autora/<slug>. Client-safe
// (no fs, no Prisma) so BlogPostClient can render the same data as JSON-LD.

import { FOUNDER_SPECIALTIES, FOUNDER_TRAINING } from '@/lib/founder';

export interface BlogAuthor {
  slug: string;
  name: string;
  role: string;
  crfa: string;
  specialties: string;
  training: string;
  instagram: string;
  photo: string;
  /** Short bio for metadata and Person JSON-LD. */
  bio: string;
}

export const BLOG_AUTHORS: Record<string, BlogAuthor> = {
  'eliane-mota': {
    slug: 'eliane-mota',
    name: 'Eliane Mota',
    role: 'Fonoaudióloga',
    crfa: 'CRFa 3-10032',
    specialties: FOUNDER_SPECIALTIES,
    training: FOUNDER_TRAINING,
    instagram: 'https://www.instagram.com/fonoeliane',
    photo: '/images/eliane_head.png',
    bio: `Fonoaudióloga clínica (CRFa 3-10032), especialista em ${FOUNDER_SPECIALTIES}, com ${FOUNDER_TRAINING}. Criadora do Almanaque da Fala.`,
  },
};

export function blogAuthorPath(slug: string): string {
  return `/blog/autora/${slug}`;
}

function nameToSlug(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getBlogAuthorBySlug(slug: string): BlogAuthor | null {
  return BLOG_AUTHORS[slug] ?? null;
}

export function getBlogAuthorByName(name: string): BlogAuthor | null {
  const slug = nameToSlug(name);
  const author = BLOG_AUTHORS[slug];
  return author && author.name === name ? author : null;
}
