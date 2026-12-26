import { apiError, apiOk } from '@/lib/api/response';
import { createS3Client } from '@/lib/files/s3Client';
import {
  revalidateClinicPages,
  toClinicOwnerView,
} from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import {
  getOwnClinic,
  isClinicVisible,
  removeLogo,
  setLogo,
} from '@/lib/clinics/service';
import { logger } from '@/lib/logger';
import {
  PhotoError,
  photoProblem,
  PHOTO_MAX_BYTES,
} from '@/lib/public-profile/photo';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** The owner's own logo, for the panel preview (D8). */
export async function GET(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: false,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  try {
    const clinic = await getOwnClinic(guard.user.id);
    if (!clinic?.logoKey) return apiError('Sem logo.', 404, { noStore: true });
    const object = await createS3Client().send(
      new GetObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET_NAME,
        Key: clinic.logoKey,
      })
    );
    const body = await object.Body?.transformToByteArray();
    if (!body) return apiError('Sem logo.', 404, { noStore: true });
    return new Response(Buffer.from(body), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    logger.error('clinics', 'Failed to load own logo', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível carregar a logo.', 500, {
      noStore: true,
    });
  }
}

/** Upload or replace the logo (multipart field "logo"). */
export async function POST(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
    rateLimitType: 'fileUpload',
  });
  if ('response' in guard) return guard.response;

  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > PHOTO_MAX_BYTES + 64 * 1024) {
    return apiError('A logo pode ter até 5 MB.', 400, { noStore: true });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get('logo');
  if (!file || typeof file === 'string') {
    return apiError('Escolha uma imagem.', 400, { noStore: true });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const problem = photoProblem(file, bytes);
  if (problem) return apiError(problem, 400, { noStore: true });

  try {
    const clinic = await setLogo(guard.user.id, bytes);
    revalidateClinicPages(clinic);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, await isClinicVisible(clinic.id)) },
      { noStore: true }
    );
  } catch (error) {
    if (error instanceof PhotoError) {
      return apiError(error.message, 400, { noStore: true });
    }
    return clinicErrorResponse(error, 'Não foi possível salvar a logo.', {
      userId: guard.user.id,
    });
  }
}

/** Remove the logo. */
export async function DELETE(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  try {
    const clinic = await removeLogo(guard.user.id);
    if (!clinic) {
      return apiError('Clínica não encontrada.', 404, { noStore: true });
    }
    revalidateClinicPages(clinic);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, await isClinicVisible(clinic.id)) },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível remover a logo.', {
      userId: guard.user.id,
    });
  }
}
