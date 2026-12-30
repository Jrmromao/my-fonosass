import { prisma } from '@/app/db';
import { canPreview, getPreview } from '@/lib/files/preview';
import sharp from 'sharp';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { logger } from '@/lib/logger';

// Public teaser for the /atividades pages: page 1 of a published library
// activity, small (320px) and blurred, so colors and layout show but the
// content can't be read or reused. Built from the cached 480px library
// preview (lib/files/preview.ts), already watermarked at upload. Never the
// original file and never other pages. The free samples are shown sharp by
// /api/free-preview; downloads stay gated by /api/files/[fileId]/download.
// Signed-in users keep /api/activities/[id]/preview (any page, 960px).

// pdf.js and the canvas binding need the Node.js runtime.
export const runtime = 'nodejs';

// Source width (the cached library thumbnail) and what visitors get.
const SOURCE_WIDTH = 480;
const WIDTH = 320;
// Gaussian sigma at 320px. 6 still showed lines of text as readable-ish
// dark bars; 14 leaves soft shapes and colors only. (Shrinking to a tiny
// image and enlarging it was tried: the cubic upscale re-sharpens edges into
// fake text.) Changing this? Bump TEASER_VERSION so the CDN refetches.
const BLUR_SIGMA = 14;
// Production ids are cuids; seeds and imports may use other short ids. Any
// short id of safe characters (the query is parameterized anyway).
const paramsSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/),
});

// Shared by everyone. A day at the CDN, so an unpublished activity drops out
// within a day.
const CACHE =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=3600';

const notFound = () =>
  NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return notFound();

  try {
    // Same cover choice as the library card: an image page if there is one
    // (cheaper, usually the sheet itself), otherwise the PDF.
    const files = await prisma.activityFile.findMany({
      where: {
        activityId: parsed.data.id,
        activity: { status: 'PUBLISHED', isPublic: true },
      },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }, { name: 'asc' }],
      select: { id: true, s3Key: true, fileType: true },
    });
    const file =
      files.find((f) => f.fileType.startsWith('image/')) ??
      files.find((f) => canPreview(f.fileType));
    if (!file) return notFound();

    const source = await getPreview(file, SOURCE_WIDTH);
    if (!source) return notFound();

    const teaser = await sharp(source)
      .resize({ width: WIDTH })
      .blur(BLUR_SIGMA)
      .webp({ quality: 70 })
      .toBuffer();

    return new Response(new Uint8Array(teaser), {
      status: 200,
      headers: {
        'Content-Type': 'image/webp',
        'Content-Disposition': 'inline',
        'Cache-Control': CACHE,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    logger.error('public-preview', '[public-preview] failed', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load preview' },
      { status: 500 }
    );
  }
}
