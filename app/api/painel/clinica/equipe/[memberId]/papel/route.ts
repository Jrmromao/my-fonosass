import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import {
  clinicErrorResponse,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { idSchema, memberRoleSchema } from '@/lib/clinics/schema';
import { setMemberRole } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Promote to administrator or back (docs/specs/clinica-papeis, R1). */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ memberId: string }> }
) {
  const guard = await guardClinicRoute(request, {
    mutation: true,
    subscriber: true,
  });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).memberId);
  const body = memberRoleSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!id.success || !body.success) {
    return apiError('Pedido inválido.', 400, { noStore: true });
  }
  try {
    await setMemberRole(guard.user.id, id.data, body.data.role);
    await recordAudit({
      action: AuditAction.CLINIC_MEMBER_ROLE,
      actorType: 'USER',
      actorId: guard.user.id,
      targetType: 'ClinicMember',
      targetId: id.data,
      metadata: { role: body.data.role },
      request,
    });
    return apiOk({ role: body.data.role }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível alterar o papel.', {
      userId: guard.user.id,
    });
  }
}
