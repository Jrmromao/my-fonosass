import 'server-only';

import { prisma } from '@/app/db';
import { findTopic, listTopics } from '@/lib/libraryTopics';

// Paragraph of each library topic: the admin's text (LibraryTopicContent)
// when there is one, otherwise the default in lib/libraryTopics.ts.

export const TOPIC_ABOUT_MAX = 800;
/** Public page text (markdown): room for ~800 words. */
export const TOPIC_PUBLIC_MAX = 6000;

/** Paragraph for a topic page, or null for an unknown slug. */
export async function getTopicAbout(slug: string): Promise<string | null> {
  const topic = findTopic(slug);
  if (!topic) return null;
  const row = await prisma.libraryTopicContent.findUnique({
    where: { slug },
    select: { about: true },
  });
  return row?.about ?? topic.about;
}

/** Public page text (markdown) of a topic, or null when none was written. */
export async function getTopicPublicBody(slug: string): Promise<string | null> {
  const row = await prisma.libraryTopicPublicContent.findUnique({
    where: { slug },
    select: { body: true },
  });
  return row?.body ?? null;
}

export interface AdminTopicContent {
  slug: string;
  title: string;
  defaultAbout: string;
  /** Admin text, or null when the default is in use. */
  customAbout: string | null;
  updatedAt: string | null;
  /** Public page text (markdown), or null when none was written. */
  publicBody: string | null;
  publicUpdatedAt: string | null;
}

/** Every editable topic with its default and custom text (admin card). */
export async function listTopicContents(): Promise<AdminTopicContent[]> {
  const [rows, publicRows] = await Promise.all([
    prisma.libraryTopicContent.findMany({
      select: { slug: true, about: true, updatedAt: true },
    }),
    prisma.libraryTopicPublicContent.findMany({
      select: { slug: true, body: true, updatedAt: true },
    }),
  ]);
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const publicBySlug = new Map(publicRows.map((r) => [r.slug, r]));
  return listTopics().map((t) => {
    const row = bySlug.get(t.slug);
    const pub = publicBySlug.get(t.slug);
    return {
      slug: t.slug,
      title: t.title,
      defaultAbout: t.about,
      customAbout: row?.about ?? null,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      publicBody: pub?.body ?? null,
      publicUpdatedAt: pub?.updatedAt.toISOString() ?? null,
    };
  });
}
