import { apiError } from '@/lib/api/response';
import { isPublicProfileEnabled } from '@/lib/features';
import { createS3Client } from '@/lib/files/s3Client';
import { logger } from '@/lib/logger';
import { isValidHandle } from '@/lib/public-profile/handle';
import { getVisiblePhotoKey } from '@/lib/public-profile/service';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Public photo of a visible profile. The S3 object stays private; this route
 * serves it only while the profile is public, with a short shared cache so an
 * unpublished profile's photo stops being served within minutes.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  if (!isPublicProfileEnabled() || !isValidHandle(slug)) {
    return apiError('Não encontrado.', 404);
  }
  try {
    const key = await getVisiblePhotoKey(slug);
    if (!key) return apiError('Não encontrado.', 404);
    const object = await createS3Client().send(
      new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET_NAME, Key: key })
    );
    const body = await object.Body?.transformToByteArray();
    if (!body) return apiError('Não encontrado.', 404);
    return new Response(Buffer.from(body), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=300, s-maxage=600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    logger.error('public-profile', 'Failed to serve photo', error);
    return apiError('Não foi possível carregar a foto.', 500);
  }
}
