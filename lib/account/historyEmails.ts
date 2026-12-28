import 'server-only';
import { prisma } from '@/app/db';
import type { AccountEventType, EventMetadata } from './eventTypes';

/**
 * The e-mail of each history event, built only from the stored event so the
 * daily job can send it again. Returns false when it did not go out.
 */

export interface EmailEvent {
  userId: string;
  type: AccountEventType;
  clinicId: string | null;
  metadata: EventMetadata;
}

const asDate = (value: unknown): Date | null =>
  typeof value === 'string' ? new Date(value) : null;
const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

type ContinuationReason =
  'owner_cancelled' | 'clinic_suspended' | 'removed' | 'billing_self' | 'left';

export async function sendEventEmail(event: EmailEvent): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: event.userId },
    select: { email: true, fullName: true },
  });
  if (!user?.email) return false;
  const meta = event.metadata;
  const { EmailService } = await import('@/services/emailService');
  const to = {
    to: user.email,
    userName: user.fullName,
    clinicName: text(meta.clinicName),
  };

  let result: unknown;
  switch (event.type) {
    case 'subscription_started':
      result = await EmailService.sendSubscriptionConfirmed(
        user.email,
        user.fullName,
        {
          amount: Number(meta.amount) / 100,
          interval: meta.interval === 'year' ? 'year' : 'month',
          renewsAt: asDate(meta.until)!,
        }
      );
      break;
    case 'cancellation_scheduled':
    case 'subscription_ended':
      result = await EmailService.sendSubscriptionCancelled(
        user.email,
        user.fullName,
        event.type === 'cancellation_scheduled' ? asDate(meta.until) : null
      );
      break;
    case 'payment_failed':
      result = await EmailService.sendPaymentFailed(user.email, user.fullName);
      break;
    case 'seat_accepted':
      result = await EmailService.sendClinicSeatAccepted({
        ...to,
        ownSubscriptionEndsAt: asDate(meta.until),
        overdueCancelled: meta.overdueCancelled === true,
      });
      break;
    case 'clinic_member_joined': {
      const member = await prisma.user.findUnique({
        where: { id: text(meta.memberUserId) },
        select: { fullName: true },
      });
      if (!member) return false;
      result = await EmailService.sendClinicInviteAccepted({
        to: user.email,
        ownerName: user.fullName,
        memberName: member.fullName,
        clinicName: to.clinicName,
        result: meta.result as 'paid' | 'paid_after_own' | 'self',
        ownSubscriptionEndsAt: asDate(meta.until),
      });
      break;
    }
    case 'role_granted':
    case 'role_removed':
      result = await EmailService.sendClinicRoleChanged({
        ...to,
        granted: event.type === 'role_granted',
      });
      break;
    case 'billing_requested':
      result = await EmailService.sendClinicBillingRequest(to);
      break;
    case 'access_ending':
    case 'access_reminder':
      result = await EmailService.sendClinicContinuationQuestion({
        ...to,
        accessUntil: asDate(meta.until)!,
        kind: event.type === 'access_ending' ? 'question' : 'reminder',
        reason: meta.reason as ContinuationReason,
        canKeepOwn: meta.canKeepOwn === true,
      });
      break;
    case 'access_ended':
      result = await EmailService.sendClinicAccessEnded(to);
      break;
    case 'payment_resumed':
      result = await EmailService.sendClinicPaymentResumed(to);
      break;
    default:
      return true;
  }
  return result !== false;
}
