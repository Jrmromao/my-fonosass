import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import {
  clinicErrorResponse,
  guardClinicAdmin,
} from '@/lib/clinics/routeGuard';
import { idSchema, seatLimitSchema } from '@/lib/clinics/schema';
import { setSeatLimit } from '@/lib/clinics/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Admin sets the clinic's seat limit (R4a); 422 below the seats in use. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const guard = await guardClinicAdmin(request, { mutation: true });
  if ('response' in guard) return guard.response;
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    return apiError('Clínica não encontrada.', 404, { noStore: true });
  }
  const body = seatLimitSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!body.success) {
    return apiError('Informe um número de vagas entre 1 e 100.', 400, {
      noStore: true,
    });
  }
  try {
    const clinic = await setSeatLimit(id.data, body.data.seatLimit);
    await recordAudit({
      action: AuditAction.CLINIC_SEATS,
      actorType: 'ADMIN',
      actorId: guard.adminId,
      targetType: 'Clinic',
      targetId: clinic.id,
      metadata: { seatLimit: clinic.seatLimit },
      request,
    });
    return apiOk({ seatLimit: clinic.seatLimit }, { noStore: true });
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível alterar as vagas.', {
      clinicId: id.data,
    });
  }
}
