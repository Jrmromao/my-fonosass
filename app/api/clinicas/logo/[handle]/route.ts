import { apiError } from '@/lib/api/response';
import { getVisibleLogoKey } from '@/lib/clinics/service';
import { isClinicsEnabled } from '@/lib/features';
import { createS3Client } from '@/lib/files/s3Client';
import { logger } from '@/lib/logger';
import { isValidHandle } from '@/lib/public-profile/handle';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Public logo of a visible clinic (D8); the S3 object stays private. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params;
  if (!isClinicsEnabled() || !isValidHandle(handle)) {
    return apiError('Não encontrado.', 404);
  }
  try {
    const key = await getVisibleLogoKey(handle);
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
    logger.error('clinics', 'Failed to serve logo', error);
    return apiError('Não foi possível carregar a logo.', 500);
  }
}
