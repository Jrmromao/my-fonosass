import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import {
  onClinicSuspended,
  onClinicUnsuspended,
} from '@/lib/clinics/lifecycle';
import { revalidateClinicPages } from '@/lib/clinics/ownerView';
import {
  clinicErrorResponse,
  guardClinicAdmin,
} from '@/lib/clinics/routeGuard';
import { idSchema, moderateClinicSchema } from '@/lib/clinics/schema';
import { moderateClinic } from '@/lib/clinics/service';
import { prisma } from '@/app/db';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const AUDIT = {
  approve: AuditAction.CLINIC_APPROVE,
  reject: AuditAction.CLINIC_REJECT,
  suspend: AuditAction.CLINIC_SUSPEND,
  unsuspend: AuditAction.CLINIC_UNSUSPEND,
  reviewed: AuditAction.CLINIC_REVIEWED,
} as const;

/**
 * Approve, reject, suspend, unsuspend or mark reviewed (R2, R11). Suspension
 * starts the team's 14-day grace and asks them whether to continue (R4d).
 */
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
  const body = moderateClinicSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!body.success) {
    return apiError('Escolha uma ação válida.', 400, {
      noStore: true,
      fields: body.error.flatten().fieldErrors,
    });
  }
  try {
    const result = await moderateClinic(id.data, body.data);
    const { clinic } = result;
    revalidateClinicPages(clinic);
    await recordAudit({
      action: AUDIT[body.data.action],
      actorType: 'ADMIN',
      actorId: guard.adminId,
      targetType: 'Clinic',
      targetId: clinic.id,
      request,
    });
    if (result.stoppedPaying) await onClinicSuspended(clinic.id);
    if (result.resumedPaying) await onClinicUnsuspended(clinic.id);
    if (body.data.action === 'approve' || body.data.action === 'reject') {
      const owner = await prisma.user.findUnique({
        where: { id: clinic.ownerId },
        select: { email: true, fullName: true },
      });
      if (owner) {
        const { EmailService } = await import('@/services/emailService');
        await EmailService.sendClinicReviewResult({
          to: owner.email,
          userName: owner.fullName,
          clinicName: clinic.name,
          approved: body.data.action === 'approve',
          reason: body.data.action === 'reject' ? body.data.reason : undefined,
        });
      }
    }
    return apiOk(
      {
        id: clinic.id,
        status: clinic.status,
        suspended: clinic.suspended,
        needsReview: clinic.needsReview,
      },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível moderar a clínica.', {
      clinicId: id.data,
    });
  }
}
