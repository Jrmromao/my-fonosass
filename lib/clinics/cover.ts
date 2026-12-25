import 'server-only';
import { PhotoError } from '@/lib/public-profile/photo';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

/**
 * Cover image of the clinic page (docs/specs/clinica-site, D2): 1600x600
 * WebP, rotated by EXIF, metadata stripped (sharp drops it on re-encode).
 * Upload limits and type checks reuse photoProblem/PHOTO_MAX_BYTES.
 */
export const COVER_SIZE = { width: 1600, height: 600 } as const;

export async function processCover(bytes: Buffer): Promise<Buffer> {
  try {
    return await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(COVER_SIZE.width, COVER_SIZE.height, {
        fit: 'cover',
        position: 'attention',
      })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new PhotoError('Não foi possível ler a imagem. Tente outra.');
  }
}

export function newCoverKey(clinicId: string): string {
  return `clinics/${clinicId}/cover-${randomUUID()}.webp`;
}

/** Short cache-busting version from the key, without the clinic id. */
export function coverVersion(coverKey: string): string {
  return coverKey
    .split('/')
    .pop()!
    .replace(/^cover-/, '')
    .replace(/\.webp$/, '')
    .slice(0, 12);
}

export function coverPath(handle: string, coverKey: string): string {
  return `/api/clinicas/capa/${encodeURIComponent(handle)}?v=${coverVersion(coverKey)}`;
}
