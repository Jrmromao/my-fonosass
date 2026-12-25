import { apiError, apiOk } from '@/lib/api/response';
import { isSpacePhotoId } from '@/lib/clinics/cover';
import {
  revalidateClinicPages,
  toClinicOwnerView,
} from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import {
  getOwnSpacePhotoKey,
  isClinicVisible,
  removeSpacePhoto,
} from '@/lib/clinics/service';
import { createS3Client } from '@/lib/files/s3Client';
import { logger } from '@/lib/logger';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Params = { params: Promise<{ photoId: string }> };

/** One of the owner's photos, for the panel (works before publishing). */
export async function GET(request: NextRequest, { params }: Params) {
  const guard = await guardClinicRoute(request, {
    mutation: false,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  const { photoId } = await params;
  if (!isSpacePhotoId(photoId)) {
    return apiError('Foto não encontrada.', 404, { noStore: true });
  }
  try {
    const key = await getOwnSpacePhotoKey(guard.user.id, photoId);
    if (!key) return apiError('Foto não encontrada.', 404, { noStore: true });
    const object = await createS3Client().send(
      new GetObjectCommand({ Bucket: process.env.AWS_S3_BUCKET_NAME, Key: key })
    );
    const body = await object.Body?.transformToByteArray();
    if (!body) return apiError('Foto não encontrada.', 404, { noStore: true });
    return new Response(Buffer.from(body), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    logger.error('clinics', 'Failed to load own space photo', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível carregar a foto.', 500, {
      noStore: true,
    });
  }
}

/** Remove a photo of the space. */
export async function DELETE(request: NextRequest, { params }: Params) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  const { photoId } = await params;
  if (!isSpacePhotoId(photoId)) {
    return apiError('Foto não encontrada.', 404, { noStore: true });
  }
  try {
    const clinic = await removeSpacePhoto(guard.user.id, photoId);
    revalidateClinicPages(clinic);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, await isClinicVisible(clinic.id)) },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível remover a foto.', {
      userId: guard.user.id,
    });
  }
}
