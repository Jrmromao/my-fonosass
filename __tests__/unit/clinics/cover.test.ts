/**
 * @jest-environment node
 */
import {
  coverPath,
  coverVersion,
  newCoverKey,
  processCover,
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
