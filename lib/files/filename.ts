// Download file names and the Content-Disposition header. Pure functions
// (no Prisma/S3), so they can be shared by the API and the UI.

import { phonemeLabel, subjectLabel } from '@/lib/activityLabels';

export const DOWNLOAD_BRAND = 'Almanaque da Fala';

const MAX_BASE_LENGTH = 120;

/** Removes characters that are invalid in file names on Windows/macOS. */
export function cleanPart(value: string): string {
  return value
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '');
}

/**
 * "B" -> "Fonema B"; "R_FORTE" -> "Fonema R forte"; "ARQ_S" -> "Arquifonema S".
 * Activities without a phoneme use their category ("Cores", "Linguagem"...).
 */
function subjectPart(phoneme: string | null | undefined, type: string): string {
  const label = subjectLabel(phoneme, type);
  if (!phoneme) return cleanPart(label);
  // "/b/" is the plain form of the code "B": show the code in upper case.
  if (label === `/${phoneme.toLowerCase()}/`) {
    return cleanPart(`Fonema ${phoneme}`);
  }
  // "/R/ forte" starts with the phoneme: "Fonema R forte". Others already name
  // themselves ("Arquifonema /S/", "Encontro consonantal /r/").
  return cleanPart(label.startsWith('/') ? `Fonema ${label}` : label);
}

/** "Almanaque da Fala - Fonema B - Nome da atividade" (no extension). */
export function downloadBaseName(activity: {
  name: string;
  phoneme: string | null | undefined;
  type: string;
}): string {
  const subject = subjectPart(activity.phoneme, activity.type);
  const name = cleanPart(activity.name) || 'Atividade';
  const base = [DOWNLOAD_BRAND, subject, name].filter(Boolean).join(' - ');
  return base.length > MAX_BASE_LENGTH
    ? base.slice(0, MAX_BASE_LENGTH).trim()
    : base;
}

/**
 * Name of one saved page. A single-page activity has no page suffix:
 * "<base>.pdf" or "<base> (página 2 de 4).pdf".
 */
export function pageFileName(
  base: string,
  ext: string,
  page: { number: number; total: number }
): string {
  const suffix =
    page.total > 1 ? ` (página ${page.number} de ${page.total})` : '';
  return `${base}${suffix}.${ext}`;
}

/** File extension for a saved download, from its MIME type. */
export function extensionFor(fileType: string): string {
  if (fileType === 'application/pdf') return 'pdf';
  if (fileType === 'image/png') return 'png';
  if (fileType === 'image/jpeg') return 'jpg';
  if (fileType === 'image/webp') return 'webp';
  return 'pdf';
}

/** RFC 6266 header: plain ASCII fallback plus the UTF-8 name (accents). */
export function contentDisposition(fileName: string): string {
  const ascii = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  const utf8 = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

/** Reads the UTF-8 (or plain) file name back from a Content-Disposition. */
export function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (star) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      /* fall through to the plain name */
    }
  }
  const plain = /filename="([^"]+)"/i.exec(header);
  return plain ? plain[1] : null;
}
