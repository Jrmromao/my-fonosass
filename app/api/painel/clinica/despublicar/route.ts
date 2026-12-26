import { apiOk } from '@/lib/api/response';
import {
  revalidateClinicPages,
  toClinicOwnerView,
} from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { unpublishClinic } from '@/lib/clinics/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Take the clinic page offline (R2). The team keeps its access. */
export async function POST(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  try {
    const clinic = await unpublishClinic(guard.user.id);
    revalidateClinicPages(clinic);
    return apiOk(
      { clinic: toClinicOwnerView(clinic, false) },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(
      error,
      'Não foi possível tirar a clínica do ar.',
      {
        userId: guard.user.id,
      }
    );
  }
}
