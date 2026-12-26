import { apiError } from '@/lib/api/response';
import { isSpacePhotoId } from '@/lib/clinics/cover';
import { getVisibleSpacePhotoKey } from '@/lib/clinics/service';
import { isClinicsEnabled } from '@/lib/features';
import { createS3Client } from '@/lib/files/s3Client';
import { logger } from '@/lib/logger';
import { isValidHandle } from '@/lib/public-profile/handle';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Public photo of the space of a visible clinic (docs/specs/clinica-site,
 * R6). The S3 object stays private; offline clinics stop serving it.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ handle: string; photoId: string }> }
) {
  const { handle, photoId } = await params;
  if (
    !isClinicsEnabled() ||
    !isValidHandle(handle) ||
    !isSpacePhotoId(photoId)
  ) {
    return apiError('Não encontrado.', 404);
  }
  try {
    const key = await getVisibleSpacePhotoKey(handle, photoId);
    if (!key) return apiError('Não encontrado.', 404);
    const object = await createS3Client().send(
      new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET_NAME, Key: key })
    );
    const body = await object.Body?.transformToByteArray();
    if (!body) return apiError('Não encontrado.', 404);
    return new Response(Buffer.from(body), {
      headers: {
        'Content-Type': 'image/webp',
        // The id is a random uuid that changes per upload: safe to cache.
        'Cache-Control': 'public, max-age=300, s-maxage=600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    logger.error('clinics', 'Failed to serve space photo', error);
    return apiError('Não foi possível carregar a foto.', 500);
  }
}
