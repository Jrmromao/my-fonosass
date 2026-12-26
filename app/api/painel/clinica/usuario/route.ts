import { apiError, apiOk } from '@/lib/api/response';
import { HANDLE_TAKEN } from '@/lib/clinics/errors';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { isClinicHandleAvailable } from '@/lib/clinics/service';
import { handleProblem, normalizeHandle } from '@/lib/public-profile/handle';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Live check of the clinic @ (shared namespace with profiles, R1). */
export async function GET(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: false,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;

  const raw = new URL(request.url).searchParams.get('nome') ?? '';
  if (raw.length > 40) {
    return apiError('Nome de usuário muito longo.', 400, { noStore: true });
  }
  const handle = normalizeHandle(raw);
  const problem = handleProblem(handle);
  if (problem) {
    return apiOk(
      { handle, available: false, message: problem },
      { noStore: true }
    );
  }
  try {
    const available = await isClinicHandleAvailable(guard.user.id, handle);
    return apiOk(
      { handle, available, ...(available ? {} : { message: HANDLE_TAKEN }) },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(
      error,
      'Não foi possível verificar o nome de usuário.',
      { userId: guard.user.id }
    );
  }
}
