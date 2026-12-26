import { apiError, apiOk } from '@/lib/api/response';
import {
  clinicErrorResponse,
  getVerifiedPrimaryEmail,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { idSchema } from '@/lib/clinics/schema';
import { declineInvite } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Decline an invitation or a billing change (R4). The clinic is not told why. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: false,
  });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    return apiError('Convite inválido.', 400, { noStore: true });
  }
  try {
    const email = await getVerifiedPrimaryEmail(guard.clerkUserId);
    await declineInvite({
      userId: guard.user.id,
      verifiedEmail: email ?? '',
      memberId: id.data,
    });
    return apiOk({ declined: true }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível recusar o convite.', {
      userId: guard.user.id,
    });
  }
}
