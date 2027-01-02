import { isAdmin } from '@/lib/auth/adminPage';
import { createS3Client } from '@/lib/files/s3Client';
import { logger } from '@/lib/logger';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { NextResponse } from 'next/server';

// Screenshots of /painel/ajuda. They live in S3 (private), not in public/.
const PREFIX = 'help/admin/';
const FILE_NAME = /^[a-z][a-z-]{0,60}\.webp$/;

const notFound = () => new NextResponse(null, { status: 404 });

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> }
) {
  // 404 for non-admins, like the page itself.
  if (!(await isAdmin())) return notFound();

  const { file } = await params;
  if (!FILE_NAME.test(file)) return notFound();

  try {
    const object = await createS3Client().send(
      new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: `${PREFIX}${file}`,
      })
    );
    if (!object.Body) return notFound();

    return new NextResponse(object.Body.transformToWebStream(), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    // A missing object and a denied read both end here; the log tells which.
    logger.error('ajuda-images', 'Failed to read help image', error);
    return notFound();
  }
}
