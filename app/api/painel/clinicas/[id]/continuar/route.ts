import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { continueSchema, idSchema } from '@/lib/clinics/schema';
import { chooseFreeAccount } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * "Continuar com a conta gratuita" (R4d). Subscribing goes through the
 * checkout and deleting through the account deletion flow.
 */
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
  const body = continueSchema.safeParse(await request.json().catch(() => null));
  if (!id.success || !body.success) {
    return apiError('Escolha uma opção.', 400, { noStore: true });
  }
  try {
    await chooseFreeAccount(guard.user.id, id.data);
    await recordAudit({
      action: AuditAction.CLINIC_MEMBER_CONTINUATION,
      actorType: 'USER',
      actorId: guard.user.id,
      targetType: 'Clinic',
      targetId: id.data,
      metadata: { choice: body.data.choice },
      request,
    });
    return apiOk({ choice: body.data.choice }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível salvar a escolha.', {
      userId: guard.user.id,
    });
  }
}
