import 'server-only';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/app/db';
import { getFreeSamples } from '@/lib/access';
import { TYPE_LABELS, label, phonemeLabel } from '@/lib/activityLabels';
import { FOUNDER } from '@/lib/founder';
import { cleanTitle } from '@/lib/freePreview';
import { saoPauloDay } from '@/lib/public-profile/shortLink';
import { slugify } from '@/lib/text/slugify';
import { logger } from '@/lib/logger';
import { Prisma } from '@prisma/client';
import type { KitInput } from './schema';

/** Shareable kits (docs/specs/kits-compartilhaveis). */

export class KitError extends Error {
  constructor(
    public status: 400 | 404,
    message: string
  ) {
    super(message);
    this.name = 'KitError';
  }
}

const VISIBLE = { status: 'PUBLISHED', isPublic: true } as const;

export interface KitActivityView {
  id: string;
  title: string;
  description: string;
  free: boolean;
  /** Sharp image for free samples, blurred teaser otherwise (R2, R3). */
  image: string;
}

export interface KitView {
  slug: string;
  title: string;
  tip: string;
  ageRange: string | null;
  phoneme: string | null;
  author: { name: string; crfa: string | null; photo: string | null };
  activities: KitActivityView[];
  /** File ids of the free images, for the link preview (server only). */
  freeImageFileIds: string[];
  /** Zip downloads since the kit was published. */
  downloads?: number;
}

const oneLine = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > 110 ? `${clean.slice(0, 107).trimEnd()}...` : clean;
};

/** The published kit as visitors see it, or null (R4). */
export function getPublicKit(slug: string): Promise<KitView | null> {
  return buildKit({ slug, published: true });
}

/** The same page for a draft, for the admin's preview only. */
export function getKitPreview(id: string): Promise<KitView | null> {
  return buildKit({ id });
}

async function buildKit(where: Prisma.KitWhereInput): Promise<KitView | null> {
  const kit = await prisma.kit.findFirst({
    where,
    include: {
      stats: { select: { downloads: true } },
      author: {
        select: {
          fullName: true,
          publicProfile: { select: { displayName: true, crfa: true } },
        },
      },
      items: {
        where: { activity: VISIBLE },
        orderBy: { position: 'asc' },
        select: {
          activity: {
            select: {
              id: true,
              name: true,
              description: true,
              phoneme: true,
              type: true,
            },
          },
        },
      },
    },
  });
  // A draft being put together may still be empty in the preview.
  if (!kit || (kit.published && kit.items.length === 0)) return null;

  const samples = await getFreeSamples();
  const imageOf = new Map(samples.map((s) => [s.id, s.imageFileId]));
  const freeImageFileIds: string[] = [];
  const activities = kit.items.map(({ activity }) => {
    const fileId = imageOf.get(activity.id);
    if (fileId) freeImageFileIds.push(fileId);
    return {
      id: activity.id,
      title: cleanTitle(activity.name),
      description: oneLine(activity.description),
      free: !!fileId,
      image: fileId
        ? `/api/free-preview/${fileId}?w=512`
        : `/api/public-preview/${activity.id}`,
    };
  });

  const phonemes = new Set(kit.items.map((i) => i.activity.phoneme));
  const [only] = phonemes;

  return {
    downloads: (kit.stats ?? []).reduce((sum, d) => sum + d.downloads, 0),
    slug: kit.slug,
    title: kit.title,
    tip: kit.tip,
    ageRange: kit.ageRange,
    phoneme:
      phonemes.size === 1 && only
        ? `Fonema ${phonemeLabel(only)}`
        : phonemes.size === 1
          ? label(TYPE_LABELS, kit.items[0].activity.type)
          : null,
    author: authorOf(kit.author),
    activities,
    freeImageFileIds,
  };
}

/** The curator's own page data; Eliane's is the one on the landing page. */
function authorOf(user: {
  fullName: string;
  publicProfile: { displayName: string; crfa: string } | null;
}): KitView['author'] {
  const name = user.publicProfile?.displayName ?? user.fullName.trim();
  if (!name || name === FOUNDER.name) {
    return { name: FOUNDER.name, crfa: FOUNDER.crfa, photo: FOUNDER.photo };
  }
  const crfa = user.publicProfile?.crfa;
  return { name, crfa: crfa ? `CRFa ${crfa}` : null, photo: null };
}

async function freeSlug(title: string): Promise<string> {
  const base = slugify(title) || 'kit';
  const taken = new Set(
    (
      await prisma.kit.findMany({
        where: { slug: { startsWith: base } },
        select: { slug: true },
      })
    ).map((k) => k.slug)
  );
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

async function assertEligible(activityIds: string[]): Promise<void> {
  const found = await prisma.activity.count({
    where: { id: { in: activityIds }, ...VISIBLE },
  });
  if (found !== activityIds.length) {
    throw new KitError(400, 'Escolha atividades publicadas.');
  }
}

const itemsOf = (activityIds: string[]) =>
  activityIds.map((activityId, position) => ({ activityId, position }));

export async function createKit(authorId: string, input: KitInput) {
  await assertEligible(input.activityIds);
  const { activityIds, ...data } = input;
  return prisma.kit.create({
    data: {
      ...data,
      authorId,
      // A draft has no public address yet; "_" never comes out of a title.
      slug: input.published ? await freeSlug(input.title) : `_${randomUUID()}`,
      items: { create: itemsOf(activityIds) },
    },
    select: { id: true, slug: true },
  });
}

/**
 * The address is set the first time the kit is published and never changes:
 * links already shared keep working.
 */
export async function updateKit(id: string, input: KitInput) {
  await assertEligible(input.activityIds);
  const { activityIds, ...data } = input;
  const current = await prisma.kit.findUnique({
    where: { id },
    select: { slug: true },
  });
  if (!current) throw new KitError(404, 'Kit não encontrado.');
  const firstPublish = input.published && current.slug.startsWith('_');
  try {
    return await prisma.kit.update({
      where: { id },
      data: {
        ...data,
        ...(firstPublish ? { slug: await freeSlug(input.title) } : {}),
        items: { deleteMany: {}, create: itemsOf(activityIds) },
      },
      select: { id: true, slug: true },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new KitError(404, 'Kit não encontrado.');
    }
    throw error;
  }
}

/** Removes the kit, its items and its counts. */
export async function deleteKit(id: string): Promise<void> {
  const { count } = await prisma.kit.deleteMany({ where: { id } });
  if (count === 0) throw new KitError(404, 'Kit não encontrado.');
}

/** An activity as the editor and the library show it. */
export interface KitActivityRef {
  id: string;
  title: string;
  /** "Fonema /s/" or the type, for the picker. */
  subject: string;
  free: boolean;
}

const REF = { id: true, name: true, phoneme: true, type: true } as const;

async function toRefs() {
  const free = new Set((await getFreeSamples()).map((s) => s.id));
  return (a: {
    id: string;
    name: string;
    phoneme: string;
    type: string;
  }): KitActivityRef => ({
    id: a.id,
    title: cleanTitle(a.name),
    subject: a.phoneme
      ? `Fonema ${phonemeLabel(a.phoneme)}`
      : label(TYPE_LABELS, a.type),
    free: free.has(a.id),
  });
}

/** Every kit with its numbers, newest first (R8). */
export async function listKits() {
  const [kits, ref] = await Promise.all([
    prisma.kit.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
          orderBy: { position: 'asc' },
          select: { activity: { select: REF } },
        },
        stats: { select: { views: true, signups: true, downloads: true } },
      },
    }),
    toRefs(),
  ]);
  return kits.map(({ items, stats, authorId: _authorId, ...kit }) => ({
    ...kit,
    activities: items.map((i) => ref(i.activity)),
    views: stats.reduce((sum, s) => sum + s.views, 0),
    signups: stats.reduce((sum, s) => sum + s.signups, 0),
    downloads: stats.reduce((sum, s) => sum + s.downloads, 0),
  }));
}

/** Published activities for the picker, by name or phoneme. */
export async function searchKitActivities(
  search: string
): Promise<KitActivityRef[]> {
  const term = search.trim().replace(/^\/|\/$/g, '');
  const [rows, ref] = await Promise.all([
    prisma.activity.findMany({
      where: {
        ...VISIBLE,
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: 'insensitive' } },
                { phoneme: { equals: term.toUpperCase() } },
              ],
            }
          : {}),
      },
      select: REF,
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    toRefs(),
  ]);
  return rows.map(ref);
}

/** Published kits for the "Kits prontos" shelf of the library (R9). */
export async function listLibraryKits() {
  const [kits, ref] = await Promise.all([
    prisma.kit.findMany({
      where: { published: true },
      orderBy: { createdAt: 'desc' },
      select: {
        slug: true,
        title: true,
        stats: { select: { downloads: true } },
        items: {
          where: { activity: VISIBLE },
          orderBy: { position: 'asc' },
          select: { activity: { select: REF } },
        },
      },
      take: 30,
    }),
    toRefs(),
  ]);
  return kits
    .filter((k) => k.items.length > 0)
    .map(({ items, stats, ...kit }) => ({
      ...kit,
      downloads: (stats ?? []).reduce((sum, d) => sum + d.downloads, 0),
      activities: items.map((i) => ref(i.activity)),
    }));
}

/** +1 for a published kit, today. Best effort: never throws. */
export async function countKit(
  slug: string,
  field: 'views' | 'signups' | 'downloads',
  now: Date = new Date()
): Promise<void> {
  try {
    const kit = await prisma.kit.findFirst({
      where: { slug, published: true },
      select: { id: true },
    });
    if (!kit) return;
    const day = new Date(`${saoPauloDay(now)}T00:00:00.000Z`);
    await prisma.kitDailyStat.upsert({
      where: { kitId_day: { kitId: kit.id, day } },
      create: { kitId: kit.id, day, [field]: 1 },
      update: { [field]: { increment: 1 } },
    });
  } catch (error) {
    logger.warn('kits', 'Kit not counted', {
      slug,
      reason: error instanceof Error ? error.name : 'unknown',
    });
  }
}
