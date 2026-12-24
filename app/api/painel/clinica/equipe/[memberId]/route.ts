import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import { revalidateClinicPages } from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { changeBillingSchema, idSchema } from '@/lib/clinics/schema';
import { getOwnClinic } from '@/lib/clinics/service';
import { changeBilling, removeMember } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ memberId: string }> };

/** Switch who pays for a member or invitation (R4c). */
export async function PATCH(request: NextRequest, { params }: Params) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).memberId);
  const body = changeBillingSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!id.success || !body.success) {
    return apiError('Escolha quem paga o acesso.', 400, { noStore: true });
  }
  try {
    await changeBilling(guard.user.id, id.data, body.data.billing);
    await recordAudit({
      action: AuditAction.CLINIC_MEMBER_BILLING_CHANGE,
      actorType: 'USER',
      actorId: guard.user.id,
      targetType: 'ClinicMember',
      targetId: id.data,
      metadata: { billing: body.data.billing },
      request,
    });
    return apiOk({ billing: body.data.billing }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível alterar quem paga.', {
      userId: guard.user.id,
    });
  }
}

/** Remove a member or cancel an invitation (R4, R4a). */
export async function DELETE(request: NextRequest, { params }: Params) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).memberId);
  if (!id.success) {
    return apiError('Profissional inválida.', 400, { noStore: true });
  }
  try {
    await removeMember(guard.user.id, id.data);
    await recordAudit({
      action: AuditAction.CLINIC_MEMBER_END,
      actorType: 'USER',
      actorId: guard.user.id,
      targetType: 'ClinicMember',
      targetId: id.data,
      metadata: { reason: 'removed' },
      request,
    });
    const clinic = await getOwnClinic(guard.user.id);
    if (clinic) revalidateClinicPages(clinic);
    return apiOk({ removed: true }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível remover.', {
      userId: guard.user.id,
    });
  }
}
