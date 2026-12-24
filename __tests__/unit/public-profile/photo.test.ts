/**
 * @jest-environment node
 */
import {
  PhotoError,
  photoPath,
  photoProblem,
  photoVersion,
  processPhoto,
  newPhotoKey,
  PHOTO_MAX_BYTES,
} from '@/lib/public-profile/photo';
import sharp from 'sharp';

const pngOf = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 200, g: 120, b: 90 },
    },
  })
    .png()
    .toBuffer();

describe('photoProblem', () => {
  it('should accept a real PNG', async () => {
    const bytes = await pngOf(40, 40);
    expect(
      photoProblem({ type: 'image/png', size: bytes.length }, bytes)
    ).toBeNull();
  });

  it('should reject other types, files over 5 MB and bytes that do not match the type', async () => {
    const bytes = await pngOf(40, 40);
    expect(photoProblem({ type: 'image/gif', size: 10 }, bytes)).toMatch(
      /JPG, PNG ou WebP/
    );
    expect(
      photoProblem({ type: 'image/png', size: PHOTO_MAX_BYTES + 1 }, bytes)
    ).toMatch(/5 MB/);
    expect(
      photoProblem({ type: 'image/jpeg', size: bytes.length }, bytes)
    ).toMatch(/imagem válida/);
    const fake = Buffer.from('<script>alert(1)</script>');
    expect(
      photoProblem({ type: 'image/png', size: fake.length }, fake)
    ).toMatch(/imagem válida/);
  });
});

describe('processPhoto', () => {
  it('should output a 512x512 WebP without EXIF', async () => {
    const withExif = await sharp(await pngOf(900, 600))
      .jpeg()
      .withMetadata({ exif: { IFD0: { Copyright: 'pessoa', Make: 'Camera' } } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const out = await processPhoto(withExif);
    const meta = await sharp(out).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 512, height: 512 });
    expect(meta.exif).toBeUndefined();
  });

  it('should throw a PhotoError for bytes that are not an image', async () => {
    await expect(
      processPhoto(Buffer.from('not an image'))
    ).rejects.toBeInstanceOf(PhotoError);
  });
});

describe('photo keys and URLs', () => {
  it('should use a random key under the user folder', () => {
    const a = newPhotoKey('user123');
    expect(a).toMatch(/^public-profiles\/user123\/[0-9a-f-]{36}\.webp$/);
    expect(newPhotoKey('user123')).not.toBe(a);
  });

  it('should never put the user id in the public URL', () => {
    const key = newPhotoKey('user123');
    const url = photoPath('ana.souza', key);
    expect(url).toMatch(
      /^\/api\/perfil-publico\/foto\/ana\.souza\?v=[0-9a-f-]{12}$/
    );
    expect(url).not.toContain('user123');
    expect(photoVersion(key)).toHaveLength(12);
  });
});
