import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { idSchema } from '@/lib/clinics/schema';
import { keepOwnSubscription } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** "Manter minha assinatura": undo the cancellation scheduled on accept (R4c). */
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
    return apiError('Clínica inválida.', 400, { noStore: true });
  }
  try {
    await keepOwnSubscription(guard.user.id, id.data);
    await recordAudit({
      action: AuditAction.CLINIC_MEMBER_KEEP_OWN,
      actorType: 'USER',
      actorId: guard.user.id,
      targetType: 'Clinic',
      targetId: id.data,
      request,
    });
    return apiOk({ kept: true }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(
      error,
      'Não foi possível manter a sua assinatura.',
      { userId: guard.user.id }
    );
  }
}
