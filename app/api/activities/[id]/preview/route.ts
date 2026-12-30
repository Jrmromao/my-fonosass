import { prisma } from '@/app/db';
import { isFreeSample } from '@/lib/access';
import { getOrCreateDbUser } from '@/lib/auth/dbUser';
import { getEffectiveAccess } from '@/lib/auth/viewAs';
import {
  PREVIEW_WIDTHS,
  type PreviewWidth,
  canPreview,
  getPreview,
} from '@/lib/files/preview';
import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { logger } from '@/lib/logger';

// Library thumbnail and preview for signed-in users, subscribers or not:
// page 1 of the activity's file (PDF or image) as a small WebP, inline,
// never the original. The download stays gated by
// /api/files/[fileId]/download. ?w=480 (card) or ?w=960 (details dialog);
// the 960 size only for admins, subscribers and the free samples.

// pdf.js and the canvas binding need the Node.js runtime.
export const runtime = 'nodejs';

const paramsSchema = z.object({ id: z.string().cuid() });
// Optional page: one file of the activity. Default: the activity's cover.
const fileSchema = z.string().cuid().optional().catch(undefined);
const widthSchema = z.coerce
  .number()
  .refine((w): w is PreviewWidth =>
    (PREVIEW_WIDTHS as readonly number[]).includes(w)
  )
  .catch(PREVIEW_WIDTHS[0]);

// Per user (private); the file behind an id doesn't change.
const CACHE = 'private, max-age=86400';

const SHORT = 'private, max-age=60';

/**
 * Admins, subscribers ("Ver como" respected) and free samples get any
 * size. Fails closed: no database user means the small size.
 */
async function canSeeFullSize(
  clerkUserId: string,
  activityId: string
): Promise<boolean> {
  const viewer = await getOrCreateDbUser(clerkUserId);
  if (!viewer) return false;
  const access = await getEffectiveAccess(viewer);
  if (access.isAdmin || access.subscribed) return true;
  return isFreeSample(activityId);
}

const notFound = () =>
  NextResponse.json({ success: false, error: 'Not found' }, { status: 404 });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized' },
      { status: 401 }
    );
  }

  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: 'Invalid activity id' },
      { status: 400 }
    );
  }
  const width = widthSchema.parse(
    request.nextUrl.searchParams.get('w') ?? undefined
  );
  const fileId = fileSchema.parse(
    request.nextUrl.searchParams.get('file') ?? undefined
  );

  try {
    // Only published library activities. Without ?file, prefer an image file
    // (cheaper and usually the sheet itself), otherwise the PDF. With ?file,
    // that page, which must belong to this activity.
    const files = await prisma.activityFile.findMany({
      where: {
        activityId: parsed.data.id,
        activity: { status: 'PUBLISHED', isPublic: true },
      },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, s3Key: true, fileType: true },
    });
    const file = fileId
      ? files.find((f) => f.id === fileId && canPreview(f.fileType))
      : (files.find((f) => f.fileType.startsWith('image/')) ??
        files.find((f) => canPreview(f.fileType)));
    if (!file) return notFound();

    // The large size is for people who can download the activity. Everyone
    // else (free account, activity not a free sample) gets the card size.
    const fullSize = await canSeeFullSize(userId, parsed.data.id);
    const effectiveWidth = fullSize ? width : PREVIEW_WIDTHS[0];

    const webp = await getPreview(file, effectiveWidth);
    if (!webp) return notFound();

    return new Response(new Uint8Array(webp), {
      status: 200,
      headers: {
        'Content-Type': 'image/webp',
        'Content-Disposition': 'inline',
        // A downgraded answer is cached briefly, so a new subscriber isn't
        // stuck with the small image for a day.
        'Cache-Control': fullSize || width === effectiveWidth ? CACHE : SHORT,
      },
    });
  } catch (error) {
    logger.error('preview', '[activity-preview] failed', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load preview' },
      { status: 500 }
    );
  }
}
