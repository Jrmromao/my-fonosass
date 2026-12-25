import { apiError, apiOk } from '@/lib/api/response';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { getOwnClinic } from '@/lib/clinics/service';
import { getHandleClickStats } from '@/lib/public-profile/shortLinkService';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Short link clicks of the owner's own clinic, last 30 days
 * (docs/specs/encurtador-perfil, R7). The handle comes from her clinic,
 * never from the request.
 */
export async function GET(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: false,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  try {
    const clinic = await getOwnClinic(guard.user.id);
    if (!clinic) {
      return apiError('Cadastre a clínica primeiro.', 404, { noStore: true });
    }
    return apiOk(await getHandleClickStats(clinic.handle), { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível carregar os cliques.', {
      userId: guard.user.id,
    });
  }
}
