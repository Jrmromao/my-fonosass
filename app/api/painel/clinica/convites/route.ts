import { apiError, apiOk } from '@/lib/api/response';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { inviteSchema } from '@/lib/clinics/schema';
import { createInvite } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Invite a professional by e-mail (R3, R4c). The answer never says whether
 * the address has an account.
 */
export async function POST(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;

  const parsed = inviteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return apiError('Revise os campos destacados.', 400, {
      noStore: true,
      fields: parsed.error.flatten().fieldErrors,
    });
  }
  try {
    const invite = await createInvite(
      guard.user.id,
      parsed.data.email,
      parsed.data.billing
    );
    return apiOk(invite, { status: 201, noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível enviar o convite.', {
      userId: guard.user.id,
    });
  }
}
