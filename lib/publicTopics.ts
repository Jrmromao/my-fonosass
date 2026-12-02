// Public, indexable topic pages (/atividades/[slug]): one per library topic
// (phoneme or catalog topic), built from the same taxonomy as the signed-in
// library (lib/libraryTopics.ts). Client-safe.

import { phonemeLabel } from '@/lib/activityLabels';
import { listTopics, type LibraryTopic } from '@/lib/libraryTopics';
import { LIBRARY_PATH } from '@/lib/libraryUrl';
import { PHONEME_GROUPS, exampleWordFor } from '@/lib/phonemes';

export const PUBLIC_ACTIVITIES_PATH = '/atividades';

/** URL hash that opens the "Sobre" tab of a topic page (#sobre). */
export const ABOUT_TAB_HASH = 'sobre';

/**
 * Version of the blurred teaser images (/api/public-preview/[id]?v=N). They
 * are cached a day at the CDN; bump this when the blur changes so visitors
 * get the new images right away.
 */
export const TEASER_VERSION = 2;

export interface PublicTopic extends LibraryTopic {
  /** URL slug under /atividades, e.g. "fonema-s", "arquifonema-s", "cores". */
  publicSlug: string;
  /** Signed-in library page for the same topic. */
  libraryPath: string;
  /** "[s]apo" style example, when the taxonomy has one. */
  example?: string;
  /** Short name for headings and titles, e.g. "/s/", "Arquifonema /S/", "Cores". */
  shortName: string;
  /** True for phoneme topics (filter by phoneme), false for catalog topics. */
  isPhoneme: boolean;
}

const NOTATION_CODES = new Set(
  PHONEME_GROUPS.flatMap((g) =>
    g.entries.filter((e) => e.notation).map((e) => e.code)
  )
);

function toPublicTopic(topic: LibraryTopic): PublicTopic {
  const isPhoneme = 'phoneme' in topic.filter;
  const code = isPhoneme ? (topic.filter as { phoneme: string }).phoneme : '';
  // "fonema-s" reads like the search ("fonema s"); arquifonema and encontro
  // slugs already say what they are.
  const withPrefix = isPhoneme && NOTATION_CODES.has(code);
  return {
    ...topic,
    publicSlug: withPrefix ? `fonema-${topic.slug}` : topic.slug,
    libraryPath: `${LIBRARY_PATH}/${topic.slug}`,
    example: isPhoneme ? exampleWordFor(code) : undefined,
    shortName: isPhoneme ? phonemeLabel(code) : topic.title,
    isPhoneme,
  };
}

/** Every public topic, in library order. */
export function listPublicTopics(): PublicTopic[] {
  return listTopics().map(toPublicTopic);
}

/** Exact match only: unknown slugs have no public page. */
export function findPublicTopic(slug: string): PublicTopic | null {
  return listPublicTopics().find((t) => t.publicSlug === slug) ?? null;
}

/** Public page for a library slug ("s" → "/atividades/fonema-s"), if any. */
export function publicPathForLibrarySlug(librarySlug: string): string | null {
  const topic = listPublicTopics().find((t) => t.slug === librarySlug);
  return topic ? `${PUBLIC_ACTIVITIES_PATH}/${topic.publicSlug}` : null;
}

/** "Atividades do fonema /s/", "Atividades de arquifonema /S/", "Atividades de cores". */
export function topicHeading(topic: PublicTopic): string {
  if (
    topic.isPhoneme &&
    NOTATION_CODES.has((topic.filter as { phoneme: string }).phoneme)
  ) {
    return `Atividades do fonema ${topic.shortName}`;
  }
  return `Atividades de ${topic.shortName.charAt(0).toLowerCase()}${topic.shortName.slice(1)}`;
}

/**
 * The topic inside a sentence, notation untouched: "o fonema /R/ forte",
 * "o arquifonema /S/", "o encontro consonantal /r/", "cores".
 */
export function topicNoun(topic: PublicTopic): string {
  if (!topic.isPhoneme) {
    return topic.shortName.charAt(0).toLowerCase() + topic.shortName.slice(1);
  }
  const code = (topic.filter as { phoneme: string }).phoneme;
  if (NOTATION_CODES.has(code)) return `o fonema ${topic.shortName}`;
  return `o ${topic.shortName.charAt(0).toLowerCase()}${topic.shortName.slice(1)}`;
}

// The library paragraphs end with an instruction for signed-in users.
const LIBRARY_CLOSING = /\s*Clique na atividade para baixar e imprimir\.?\s*$/i;

/** Topic paragraph without the signed-in instruction. */
export function publicAbout(about: string): string {
  return about.replace(LIBRARY_CLOSING, '').trim();
}
