import { prisma } from '@/app/db';
import { isKitsEnabled } from '@/lib/features';
import { createS3Client } from '@/lib/files/s3Client';
import { FOUNDER } from '@/lib/founder';
import { kitSlugSchema } from '@/lib/kits/schema';
import { getPublicKit } from '@/lib/kits/service';
import { logger } from '@/lib/logger';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';

export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Kit de atividades do Almanaque da Fala';

const dataUrl = async (input: Buffer, width: number) =>
  `data:image/png;base64,${(await sharp(input).resize({ width }).png().toBuffer()).toString('base64')}`;

/** Free sheets only: a paid activity is never drawn sharp here (R7). */
async function sheets(fileIds: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const id of fileIds.slice(0, 2)) {
    try {
      const file = await prisma.activityFile.findUnique({
        where: { id },
        select: { s3Key: true },
      });
      if (!file) continue;
      const object = await createS3Client().send(
        new GetObjectCommand({
          Bucket: process.env.AWS_S3_BUCKET_NAME || 'fonosapp',
          Key: file.s3Key,
        })
      );
      const bytes = await object.Body?.transformToByteArray();
      if (bytes) out.push(await dataUrl(Buffer.from(bytes), 320));
    } catch (error) {
      logger.warn('kits', 'Sheet left out of the link preview', {
        reason: error instanceof Error ? error.name : 'unknown',
      });
    }
  }
  return out;
}

export default async function KitPreviewImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const slug = kitSlugSchema.safeParse((await params).slug);
  const kit =
    isKitsEnabled() && slug.success ? await getPublicKit(slug.data) : null;
  if (!kit) return new Response(null, { status: 404 });

  const images = await sheets(kit.freeImageFileIds);
  const photo = kit.author.photo
    ? await dataUrl(
        await readFile(join(process.cwd(), 'public', FOUNDER.photo)),
        200
      )
    : null;

  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        background: '#e8d0a8',
        color: '#2e1065',
        padding: 64,
        justifyContent: 'space-between',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: images.length ? 620 : 1070,
        }}
      >
        <div style={{ display: 'flex', fontSize: 30 }}>Almanaque da Fala</div>
        <div style={{ display: 'flex', fontSize: 72, lineHeight: 1.1 }}>
          {kit.title}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          {photo && (
            <img
              src={photo}
              width={100}
              height={100}
              style={{ borderRadius: 50, objectFit: 'cover' }}
            />
          )}
          <div style={{ display: 'flex', fontSize: 30 }}>
            {kit.activities.length} atividades · {kit.author.name}
          </div>
        </div>
      </div>
      {images.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {images.map((src) => (
            <img
              key={src.slice(-40)}
              src={src}
              width={220}
              height={310}
              style={{
                objectFit: 'contain',
                background: '#fff',
                borderRadius: 10,
              }}
            />
          ))}
        </div>
      )}
    </div>,
    size
  );
}
