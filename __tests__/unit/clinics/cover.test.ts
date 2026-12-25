/**
 * @jest-environment node
 */
import {
  coverPath,
  coverVersion,
  isSpacePhotoId,
  newCoverKey,
  newSpacePhotoKey,
  processCover,
  processSpacePhoto,
  spacePhotoId,
  spacePhotoPath,
} from '@/lib/clinics/cover';
import { PhotoError } from '@/lib/public-profile/photo';
import sharp from 'sharp';

describe('processCover (docs/specs/clinica-site, R2)', () => {
  it('should produce a 1600x600 WebP without metadata', async () => {
    const input = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: '#3366aa' },
    })
      .jpeg()
      .withMetadata({
        exif: { IFD0: { Copyright: 'segredo', Artist: 'GPS aqui' } },
      })
      .toBuffer();
    const out = await processCover(input);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(600);
    expect(meta.exif).toBeUndefined();
    expect(out.toString('latin1')).not.toContain('segredo');
  });

  it('should refuse bytes that are not an image', async () => {
    await expect(
      processCover(Buffer.from('not an image'))
    ).rejects.toBeInstanceOf(PhotoError);
  });

  it('should build a private key and a public path without the clinic id', () => {
    const key = newCoverKey('clinic123');
    expect(key).toMatch(/^clinics\/clinic123\/cover-[0-9a-f-]{36}\.webp$/);
    const path = coverPath('clinica.fala', key);
    expect(path).toMatch(
      /^\/api\/clinicas\/capa\/clinica\.fala\?v=[0-9a-f-]{12}$/
    );
    expect(path).not.toContain('clinic123');
    expect(coverVersion(key)).toHaveLength(12);
  });
});

describe('photos of the space (docs/specs/clinica-site, R6)', () => {
  it('should fit inside 1200x900 without cropping or enlarging', async () => {
    const tall = await sharp({
      create: { width: 900, height: 2400, channels: 3, background: '#557799' },
    })
      .jpeg()
      .toBuffer();
    const meta = await sharp(await processSpacePhoto(tall)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.height).toBe(900);
    expect(meta.width).toBe(338); // ratio kept
    const small = await sharp({
      create: { width: 300, height: 200, channels: 3, background: '#557799' },
    })
      .png()
      .toBuffer();
    expect((await sharp(await processSpacePhoto(small)).metadata()).width).toBe(
      300
    );
  });

  it('should expose only the random id publicly', () => {
    const key = newSpacePhotoKey('clinic123');
    const id = spacePhotoId(key);
    expect(isSpacePhotoId(id)).toBe(true);
    expect(isSpacePhotoId('../x')).toBe(false);
    expect(spacePhotoPath('clinica.fala', key)).toBe(
      `/api/clinicas/fotos/clinica.fala/${id}`
    );
    expect(spacePhotoPath('clinica.fala', key)).not.toContain('clinic123');
  });
});
