import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import {
  revalidateProfilePages,
  toOwnerView,
} from '@/lib/public-profile/ownerView';
import {
  PhotoError,
  photoProblem,
  PHOTO_MAX_BYTES,
} from '@/lib/public-profile/photo';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import {
  getOwnProfile,
  isProfileVisible,
  PublicProfileError,
  removePhoto,
  setPhoto,
} from '@/lib/public-profile/service';
import { createS3Client } from '@/lib/files/s3Client';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The owner's own photo, for the panel preview (also before publishing). */
export async function GET(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: false });
  if ('response' in guard) return guard.response;
  try {
    const profile = await getOwnProfile(guard.user.id);
    if (!profile?.photoKey)
      return apiError('Sem foto.', 404, { noStore: true });
    const object = await createS3Client().send(
      new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: profile.photoKey,
      })
    );
    const body = await object.Body?.transformToByteArray();
    if (!body) return apiError('Sem foto.', 404, { noStore: true });
    return new Response(Buffer.from(body), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    logger.error('public-profile', 'Failed to load own photo', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível carregar a foto.', 500, {
      noStore: true,
    });
  }
}

/** Upload or replace the profile photo (multipart field "foto"). */
export async function POST(request: NextRequest) {
  const guard = await guardProfileOwner(request, {
    mutation: true,
    rateLimitType: 'fileUpload',
  });
  if ('response' in guard) return guard.response;

  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > PHOTO_MAX_BYTES + 64 * 1024) {
    return apiError('A foto pode ter até 5 MB.', 400, { noStore: true });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get('foto');
  if (!file || typeof file === 'string') {
    return apiError('Escolha uma foto.', 400, { noStore: true });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const problem = photoProblem(file, bytes);
  if (problem) return apiError(problem, 400, { noStore: true });

  try {
    const profile = await setPhoto(guard.user.id, bytes);
    revalidateProfilePages(profile);
    const visible = await isProfileVisible(guard.user.id);
    return apiOk(toOwnerView(profile, visible), { noStore: true });
  } catch (error) {
    if (error instanceof PhotoError) {
      return apiError(error.message, 400, { noStore: true });
    }
    if (error instanceof PublicProfileError) {
      return apiError(error.message, error.status, { noStore: true });
    }
    logger.error('public-profile', 'Failed to save photo', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível salvar a foto.', 500, { noStore: true });
  }
}

/** Remove the profile photo. */
export async function DELETE(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: true });
  if ('response' in guard) return guard.response;
  try {
    const profile = await removePhoto(guard.user.id);
    if (!profile)
      return apiError('Perfil não encontrado.', 404, { noStore: true });
    revalidateProfilePages(profile);
    const visible = await isProfileVisible(guard.user.id);
    return apiOk(toOwnerView(profile, visible), { noStore: true });
  } catch (error) {
    logger.error('public-profile', 'Failed to remove photo', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível remover a foto.', 500, { noStore: true });
  }
}
