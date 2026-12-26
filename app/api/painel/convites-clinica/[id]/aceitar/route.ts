import { apiError, apiOk } from '@/lib/api/response';
import { AuditAction, recordAudit } from '@/lib/audit/audit';
import {
  clinicErrorResponse,
  getVerifiedPrimaryEmail,
  guardClinicRoute,
} from '@/lib/clinics/routeGuard';
import { acceptInviteSchema, idSchema } from '@/lib/clinics/schema';
import { acceptInvite } from '@/lib/clinics/team';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Accept an invitation or a "A clínica paga" change (R4, R4c). Binds only to
 * the confirmed primary e-mail (D4); an own Stripe subscription is set to
 * end at the period end only with `confirmOwnCancel` (D4b).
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
  const body = acceptInviteSchema.safeParse(
    (await request.json().catch(() => null)) ?? {}
  );
  if (!id.success || !body.success) {
    return apiError('Pedido inválido.', 400, { noStore: true });
  }
  const email = await getVerifiedPrimaryEmail(guard.clerkUserId);
  if (!email) {
    return apiError(
      'Confirme o seu e-mail na conta antes de aceitar o convite.',
      403,
      { noStore: true }
    );
  }
  try {
    const result = await acceptInvite({
      userId: guard.user.id,
      verifiedEmail: email,
      memberId: id.data,
      confirmOwnCancel: body.data.confirmOwnCancel === true,
      keepOwn: body.data.keepOwn === true,
    });
    await recordAudit({
      action: AuditAction.CLINIC_MEMBER_ACCEPT,
      actorType: 'USER',
      actorId: guard.user.id,
      targetType: 'ClinicMember',
      targetId: id.data,
      metadata: {
        result: result.result,
        ownCancelScheduled: result.ownCancelScheduled,
        ownSubscriptionEndsAt:
          result.ownSubscriptionEndsAt?.toISOString() ?? null,
      },
      request,
    });
    return apiOk(
      {
        accepted: true,
        result: result.result,
        ownCancelScheduled: result.ownCancelScheduled,
        ownSubscriptionEndsAt:
          result.ownSubscriptionEndsAt?.toISOString() ?? null,
      },
      { noStore: true }
    );
  } catch (error) {
    return clinicErrorResponse(error, 'Não foi possível aceitar o convite.', {
      userId: guard.user.id,
    });
  }
}
