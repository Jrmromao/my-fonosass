import { apiError, apiOk } from '@/lib/api/response';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { idSchema } from '@/lib/clinics/schema';
import { resendInvite } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** New link and e-mail for a pending invitation (R3). */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    return apiError('Convite inválido.', 400, { noStore: true });
  }
  try {
    await resendInvite(guard.user.id, id.data);
    return apiOk({ resent: true }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível reenviar o convite.', {
      userId: guard.user.id,
    });
  }
}
