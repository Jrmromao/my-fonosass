import { apiOk } from '@/lib/api/response';
import {
  clinicErrorResponse,
  getVerifiedPrimaryEmail,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { getMyClinics } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Invitations addressed to her confirmed e-mail, billing changes waiting for
 * her answer, and her clinics (R3, R4, R4c, R4d). No subscription needed.
 */
export async function GET(request: NextRequest) {
  const guard = await guardClinicRoute(request, {
    mutation: false,
    subscriber: false,
  });
  if ('response' in guard) return guard.response;
  try {
    const email = await getVerifiedPrimaryEmail(guard.clerkUserId);
    // Without a confirmed e-mail only invitations already bound to her show.
    const data = await getMyClinics(guard.user.id, email ?? '');
    return apiOk(data, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(
      error,
      'Não foi possível carregar os convites.',
      {
        userId: guard.user.id,
      }
    );
  }
}
