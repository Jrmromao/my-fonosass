import 'server-only';

import { prisma } from '@/app/db';
import { getFreeSamples } from '@/lib/access';
import { TYPE_LABELS, label } from '@/lib/activityLabels';
import { getTopicAbout } from '@/lib/libraryTopicContent';
import {
  findPublicTopic,
  listPublicTopics,
  publicAbout,
  type PublicTopic,
} from '@/lib/publicTopics';
import { ActivityStatus, type ActivityType } from '@prisma/client';
import { cache } from 'react';

// Data for the public topic pages. Only names, types and counts: never file
// keys or URLs. Thumbnails: free samples sharp from /api/free-preview, the
// rest small and blurred from /api/public-preview.

// Same rule as the signed-in library counts (app/api/library/counts).
const VISIBLE = { status: ActivityStatus.PUBLISHED, isPublic: true } as const;

const MAX_LISTED = 60;

export interface PublicActivity {
  id: string;
  title: string;
  typeLabel: string;
}

export interface PublicFreeSample {
  id: string;
  title: string;
  typeLabel: string;
  /** Image file served sharp by /api/free-preview. */
  imageFileId: string;
}

export interface PublicTopicData {
  count: number;
  about: string;
  activities: PublicActivity[];
  freeSamples: PublicFreeSample[];
}

// Names are stored as "Animais (Fonema /S/)"; the page already names the phoneme.
function cleanTitle(name: string): string {
  return name.replace(/\s*\(Fonema\s*\/[^/]*\/\)\s*$/i, '').trim();
}

function whereFor(topic: PublicTopic) {
  return 'phoneme' in topic.filter
    ? { ...VISIBLE, phoneme: topic.filter.phoneme }
    : { ...VISIBLE, type: topic.filter.type as ActivityType };
}

/** Published activity count per public slug. Empty map if the DB fails. */
export async function getPublicTopicCounts(): Promise<Map<string, number>> {
  try {
    const [byPhoneme, byType] = await Promise.all([
      prisma.activity.groupBy({
        by: ['phoneme'],
        where: VISIBLE,
        _count: { _all: true },
      }),
      prisma.activity.groupBy({
        by: ['type'],
        where: VISIBLE,
        _count: { _all: true },
      }),
    ]);
    const phonemeCounts = new Map(
      byPhoneme.map((g) => [g.phoneme, g._count._all])
    );
    const typeCounts = new Map<string, number>(
      byType.map((g) => [g.type, g._count._all])
    );
    return new Map(
      listPublicTopics().map((topic) => [
        topic.publicSlug,
        'phoneme' in topic.filter
          ? (phonemeCounts.get(topic.filter.phoneme) ?? 0)
          : (typeCounts.get(topic.filter.type) ?? 0),
      ])
    );
  } catch (error) {
    console.error('[atividades] failed to load counts', error);
    return new Map();
  }
}

/**
 * Everything a topic page shows. Empty data if the DB fails. Cached per
 * request: generateMetadata and the page both call it.
 */
export function getPublicTopicData(
  topic: PublicTopic
): Promise<PublicTopicData> {
  // react.cache compares arguments by identity, so key on the slug.
  return loadTopicData(topic.publicSlug);
}

const loadTopicData = cache(async function loadTopicData(
  publicSlug: string
): Promise<PublicTopicData> {
  const topic = findPublicTopic(publicSlug);
  if (!topic) return { count: 0, about: '', activities: [], freeSamples: [] };
  const fallbackAbout = publicAbout(topic.about);
  try {
    const where = whereFor(topic);
    const [count, rows, about, samples] = await Promise.all([
      prisma.activity.count({ where }),
      prisma.activity.findMany({
        where,
        select: { id: true, name: true, type: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: MAX_LISTED,
      }),
      getTopicAbout(topic.slug),
      getFreeSamples(),
    ]);

    const inTopic = samples.filter((s) =>
      'phoneme' in topic.filter
        ? s.phoneme === topic.filter.phoneme
        : s.type === topic.filter.type
    );

    return {
      count,
      about: about ? publicAbout(about) : fallbackAbout,
      activities: rows.map((row) => ({
        id: row.id,
        title: cleanTitle(row.name),
        typeLabel: label(TYPE_LABELS, row.type),
      })),
      freeSamples: inTopic.map((s) => ({
        id: s.id,
        title: cleanTitle(s.name),
        typeLabel: label(TYPE_LABELS, s.type),
        imageFileId: s.imageFileId,
      })),
    };
  } catch (error) {
    console.error(`[atividades] failed to load ${topic.publicSlug}`, error);
    return { count: 0, about: fallbackAbout, activities: [], freeSamples: [] };
  }
});
