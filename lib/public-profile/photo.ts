import 'server-only';
import { matchesFileSignature } from '@/lib/security/fileValidation';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

/**
 * Profile photo (perfil público): validated, re-encoded and stored privately
 * in S3; served only through /api/perfil-publico/foto/[slug] while the
 * profile is public. Re-encoding drops EXIF (GPS, camera) and anything that
 * is not image data.
 */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PHOTO_SIZE = 512;

export class PhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhotoError';
  }
}

/** Checks type, size and file signature; returns pt-BR message on failure. */
export function photoProblem(
  file: { type: string; size: number },
  bytes: Buffer
): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return 'Envie uma foto em JPG, PNG ou WebP.';
  }
  if (file.size > PHOTO_MAX_BYTES || bytes.length > PHOTO_MAX_BYTES) {
    return 'A foto pode ter até 5 MB.';
  }
  if (!matchesFileSignature(bytes, file.type)) {
    return 'O arquivo não parece ser uma imagem válida.';
  }
  return null;
}

/** Square 512x512 WebP, rotated per EXIF, metadata stripped. */
export async function processPhoto(bytes: Buffer): Promise<Buffer> {
  try {
    return await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new PhotoError('Não foi possível ler a imagem. Tente outra foto.');
  }
}

/** New S3 key for a user's photo; the random part doubles as cache version. */
export function newPhotoKey(userId: string): string {
  return `public-profiles/${userId}/${randomUUID()}.webp`;
}

/** Cache-busting version from a key, without exposing the user id. */
export function photoVersion(photoKey: string): string {
  return photoKey
    .split('/')
    .pop()!
    .replace(/\.webp$/, '')
    .slice(0, 12);
}

/** Public URL of a visible profile's photo. */
export function photoPath(slug: string, photoKey: string): string {
  return `/api/perfil-publico/foto/${encodeURIComponent(slug)}?v=${photoVersion(photoKey)}`;
}
