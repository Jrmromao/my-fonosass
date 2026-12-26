// This month's free activities, in the shape the public pages show.
import type { FreePreviewActivity } from '@/components/landing/FreePhonemeTile';
import type { getFreeSamples } from '@/lib/access';
import { TYPE_LABELS, label, phonemeLabel } from '@/lib/activityLabels';

// Activity names are stored as "Animais (Fonema /S/)"; the phoneme is shown
// separately on the card, so drop the suffix.
export function cleanTitle(name: string): string {
  return name.replace(/\s*\(Fonema\s*\/[^/]*\/\)\s*$/i, '').trim();
}

export function toFreePreview(
  rows: Awaited<ReturnType<typeof getFreeSamples>>
): FreePreviewActivity[] {
  return rows.map((a) => ({
    id: a.id,
    title: cleanTitle(a.name),
    phoneme: a.phoneme,
    subject: a.phoneme
      ? `Fonema ${phonemeLabel(a.phoneme)}`
      : label(TYPE_LABELS, a.type),
    imageFileId: a.imageFileId,
  }));
}
