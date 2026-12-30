/**
 * Batch upload (docs/specs/envio-em-lote): placeholder metadata, and what must
 * be completed before one of these activities can be approved. Shared by the
 * server and the Revisão form.
 */
import { ACTIVITY_CATEGORIES } from '@/lib/activityCategories';
import { PHONEMES } from '@/lib/phonemes';

export const MAX_BATCH_FILES = 250;
export const TITLE_PREFIX = 'A completar';
export const PLACEHOLDER_DESCRIPTION = 'A completar na revisão.';

export const fileBaseName = (name: string) => name.replace(/\.[^.]+$/, '');

export const placeholderTitle = (fileName: string) =>
  `${TITLE_PREFIX}: ${fileBaseName(fileName)}`.slice(0, 100);

/** What to call it on screen while it has no title: the file, or its number. */
export function shortName(name: string): string {
  const base = name.replace(`${TITLE_PREFIX}: `, '');
  // WhatsApp exports: "00000999-PHOTO-2026-12-29-11-17-53".
  const photo = /^0*(\d+)-PHOTO-/.exec(base);
  return photo ? `Foto ${photo[1]}` : base;
}

export const moveItem = <T>(list: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export interface ActivityMetadata {
  name: string;
  description: string;
  type: string;
  phoneme: string;
}

export const categoryOfType = (type: string) =>
  ACTIVITY_CATEGORIES.find((c) => c.type === type);

/** What is still a placeholder, in the words the screen uses. */
export function missingMetadata(activity: ActivityMetadata): string[] {
  const name = activity.name.trim();
  const description = activity.description.trim();
  const category = categoryOfType(activity.type);
  return [
    (name.length < 3 || name.startsWith(TITLE_PREFIX)) && 'título',
    (description.length < 10 || description === PLACEHOLDER_DESCRIPTION) &&
      'descrição',
    !category && 'categoria',
    category?.requiresPhoneme &&
      !PHONEMES.includes(activity.phoneme) &&
      'fonema',
  ].filter((item): item is string => !!item);
}
