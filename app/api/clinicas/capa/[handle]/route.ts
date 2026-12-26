import { apiError } from '@/lib/api/response';
import { getVisibleCoverKey } from '@/lib/clinics/service';
import { isClinicsEnabled } from '@/lib/features';
import { createS3Client } from '@/lib/files/s3Client';
import { logger } from '@/lib/logger';
import { isValidHandle } from '@/lib/public-profile/handle';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Public cover of a visible clinic (docs/specs/clinica-site, R2). The S3
 * object stays private; a clinic that goes offline stops serving it.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params;
  if (!isClinicsEnabled() || !isValidHandle(handle)) {
    return apiError('Não encontrado.', 404);
  }
  try {
    const key = await getVisibleCoverKey(handle);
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
    logger.error('clinics', 'Failed to serve cover', error);
    return apiError('Não foi possível carregar a capa.', 500);
  }
}
