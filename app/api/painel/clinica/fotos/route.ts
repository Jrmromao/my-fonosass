import { apiError, apiOk } from '@/lib/api/response';
import {
  revalidateClinicPages,
  toClinicOwnerView,
} from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { addSpacePhoto, isClinicVisible } from '@/lib/clinics/service';
import {
  PhotoError,
  photoProblem,
  PHOTO_MAX_BYTES,
} from '@/lib/public-profile/photo';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Add a photo of the space (multipart field "foto"; max 4, R6). */
export async function POST(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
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
    const clinic = await addSpacePhoto(guard.user.id, bytes);
    revalidateClinicPages(clinic);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, await isClinicVisible(clinic.id)) },
      { status: 201, noStore: true }
    );
  } catch (error) {
    if (error instanceof PhotoError) {
      return apiError(error.message, 400, { noStore: true });
    }
    return clinicErrorResponse(error, 'Não foi possível salvar a foto.', {
      userId: guard.user.id,
    });
  }
}
