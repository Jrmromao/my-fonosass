import { apiError } from '@/lib/api/response';
import { getPreviewImageKey, previewAccess } from '@/lib/clinics/service';
import { isClinicsEnabled } from '@/lib/features';
import { createS3Client } from '@/lib/files/s3Client';
import { logger } from '@/lib/logger';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { auth } from '@clerk/nextjs/server';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Logo or cover for the clinic preview page: owner or admin only, whatever
 * the clinic status; private cache. 404 for everyone else.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; tipo: string }> }
) {
  const { id, tipo } = await params;
  if (
    !isClinicsEnabled() ||
    !/^(logo|capa|foto-[0-9a-f-]{36})$/.test(tipo) ||
    !/^[a-z0-9]{10,40}$/i.test(id)
  ) {
    return apiError('Não encontrado.', 404, { noStore: true });
  }
  const { userId } = await auth();
  if (!userId) {
    return apiError('Faça login para continuar.', 401, { noStore: true });
  }
  try {
    if (!(await previewAccess(userId, id))) {
      return apiError('Não encontrado.', 404, { noStore: true });
    }
    const key = await getPreviewImageKey(id, tipo);
    if (!key) return apiError('Não encontrado.', 404, { noStore: true });
    const object = await createS3Client().send(
      new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET_NAME, Key: key })
    );
    const body = await object.Body?.transformToByteArray();
    if (!body) return apiError('Não encontrado.', 404, { noStore: true });
    return new Response(Buffer.from(body), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    logger.error('clinics', 'Failed to serve preview image', error, {
      clinicId: id,
    });
    return apiError('Não foi possível carregar a imagem.', 500, {
      noStore: true,
    });
  }
}
