import { getHistoryPage, historyQuerySchema } from '@/lib/account/historyView';
import { apiError, apiOk } from '@/lib/api/response';
import { requireClinic } from '@/lib/clinics/permissions';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * The clinic's history, for the responsible and administrators (R3). A lapsed
 * subscription does not hide it: it is where she sees what happened.
 */
export async function GET(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: false,
    subscriber: false,
  });
  if ('response' in guard) return guard.response;
  const query = historyQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams)
  );
  if (!query.success) {
    return apiError('Pedido inválido.', 400, { noStore: true });
  }
  try {
    const clinic = await requireClinic(guard.user.id, 'history');
    const { items, pagination } = await getHistoryPage(
      { userId: clinic.ownerId, clinicId: clinic.id },
      query.data.page
    );
    return apiOk({ items }, { noStore: true, pagination });
  } catch (error) {
    return clinicErrorResponse(
      error,
      'Não foi possível carregar o histórico.',
      {
        userId: guard.user.id,
      }
    );
  }
}
