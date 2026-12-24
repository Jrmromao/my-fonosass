import { apiError, apiOk } from '@/lib/api/response';
import {
  revalidateClinicPages,
  toClinicOwnerView,
} from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { submitClinicSchema } from '@/lib/clinics/schema';
import { isClinicVisible, submitClinic } from '@/lib/clinics/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Send for approval, or put an approved clinic back online (R2). */
export async function POST(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;

  const parsed = submitClinicSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return apiError(
      'Confirme que os dados são verdadeiros e podem ficar públicos.',
      400,
      { noStore: true }
    );
  }
  try {
    const clinic = await submitClinic(guard.user.id);
    revalidateClinicPages(clinic);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, await isClinicVisible(clinic.id)) },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível enviar a clínica.', {
      userId: guard.user.id,
    });
  }
}
