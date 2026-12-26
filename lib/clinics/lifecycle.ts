import 'server-only';
import { prisma } from '@/app/db';
import { isClinicsEnabled } from '@/lib/features';
import { logger } from '@/lib/logger';
import { DAY_MS, GRACE_DAYS, REMINDER_DAYS_BEFORE } from './options';

/**
 * What happens when a clinic stops paying for a professional
 * (docs/specs/clinicas, R4c/R4d, D4b/D4c).
 */

export type StopReason =
  'owner_cancelled' | 'clinic_suspended' | 'removed' | 'billing_self' | 'left';

export function graceEnd(from: Date): Date {
  return new Date(from.getTime() + GRACE_DAYS * DAY_MS);
}

async function sendQuestion(
  memberIds: string[],
  accessUntil: Date,
  reason: StopReason,
  kind: 'question' | 'reminder'
): Promise<void> {
  if (!memberIds.length) return;
  const rows = await prisma.clinicMember.findMany({
    where: { id: { in: memberIds }, userId: { not: null } },
    select: {
      ownCancelScheduled: true,
      clinic: { select: { name: true } },
      user: { select: { email: true, fullName: true } },
    },
  });
  const { EmailService } = await import('@/services/emailService');
  for (const row of rows) {
    if (!row.user) continue;
    await EmailService.sendClinicContinuationQuestion({
      to: row.user.email,
      userName: row.user.fullName,
      clinicName: row.clinic.name,
      accessUntil,
      kind,
      reason,
      canKeepOwn: row.ownCancelScheduled,
    });
  }
}

/**
 * Record that paid access ends at `accessUntil` and ask the professionals
 * whether they want to continue (R4d). Idempotent: members already asked
 * for the same date are skipped, so a replayed webhook sends nothing.
 */
export async function askToContinue(
  memberIds: string[],
  accessUntil: Date,
  reason: StopReason
): Promise<number> {
  if (!memberIds.length) return 0;
  const pending = await prisma.clinicMember.findMany({
    where: {
      id: { in: memberIds },
      userId: { not: null },
      // NOT/not alone would skip rows where accessUntil is NULL.
      OR: [{ accessUntil: null }, { accessUntil: { not: accessUntil } }],
    },
    select: { id: true },
  });
  const ids = pending.map((m) => m.id);
  if (!ids.length) return 0;
  await prisma.clinicMember.updateMany({
    where: { id: { in: ids } },
    data: {
      accessUntil,
      continuationAskedAt: new Date(),
      continuationChoice: null,
      reminderSentAt: null,
      endNoticeSentAt: null,
    },
  });
  try {
    await sendQuestion(ids, accessUntil, reason, 'question');
  } catch (error) {
    logger.error('clinics', 'Failed to send continuation question', error, {
      count: ids.length,
    });
  }
  return ids.length;
}

/** Clear the question when the clinic pays again (R4d). */
export async function clearContinuation(memberIds: string[]): Promise<void> {
  if (!memberIds.length) return;
  await prisma.clinicMember.updateMany({
    where: { id: { in: memberIds } },
    data: {
      accessUntil: null,
      continuationAskedAt: null,
      continuationChoice: null,
      reminderSentAt: null,
      endNoticeSentAt: null,
    },
  });
}

/** Active members paid by this owner's clinic. */
async function paidMembersOfOwner(ownerUserId: string) {
  return prisma.clinicMember.findMany({
    where: {
      // An admin's own clinic never depends on her subscription (R13): no
      // grace period or e-mails when she cancels one.
      clinic: {
        ownerId: ownerUserId,
        status: 'APPROVED',
        owner: { role: { not: 'ADMIN' } },
      },
      status: 'ACTIVE',
      billing: 'CLINIC',
      userId: { not: null },
    },
    select: {
      id: true,
      user: { select: { email: true, fullName: true } },
      clinic: { select: { name: true } },
    },
  });
}

/**
 * Stripe webhook: the owner scheduled her cancellation (or her subscription
 * ended without one). Paid access ends GRACE_DAYS after `endsAt`.
 */
export async function onOwnerStoppedPaying(
  ownerUserId: string,
  endsAt: Date
): Promise<number> {
  if (!isClinicsEnabled()) return 0;
  const members = await paidMembersOfOwner(ownerUserId);
  return askToContinue(
    members.map((m) => m.id),
    graceEnd(endsAt),
    'owner_cancelled'
  );
}

/** Stripe webhook: the owner undid her cancellation before the date. */
export async function onOwnerResumedPaying(
  ownerUserId: string
): Promise<number> {
  if (!isClinicsEnabled()) return 0;
  const members = await paidMembersOfOwner(ownerUserId);
  const asked = await prisma.clinicMember.findMany({
    where: {
      id: { in: members.map((m) => m.id) },
      continuationAskedAt: { not: null },
    },
    select: { id: true },
  });
  const ids = new Set(asked.map((m) => m.id));
  await clearContinuation([...ids]);
  const { EmailService } = await import('@/services/emailService');
  for (const m of members) {
    if (!ids.has(m.id) || !m.user) continue;
    await EmailService.sendClinicPaymentResumed({
      to: m.user.email,
      userName: m.user.fullName,
      clinicName: m.clinic.name,
    });
  }
  return ids.size;
}

/** Admin suspended or unsuspended a clinic. */
export async function onClinicSuspended(clinicId: string): Promise<number> {
  const members = await prisma.clinicMember.findMany({
    where: { clinicId, status: 'ACTIVE', billing: 'CLINIC' },
    select: { id: true },
  });
  return askToContinue(
    members.map((m) => m.id),
    graceEnd(new Date()),
    'clinic_suspended'
  );
}

export async function onClinicUnsuspended(clinicId: string): Promise<number> {
  const members = await prisma.clinicMember.findMany({
    where: {
      clinicId,
      status: 'ACTIVE',
      billing: 'CLINIC',
      continuationAskedAt: { not: null },
    },
    select: {
      id: true,
      user: { select: { email: true, fullName: true } },
      clinic: { select: { name: true } },
    },
  });
  await clearContinuation(members.map((m) => m.id));
  const { EmailService } = await import('@/services/emailService');
  for (const m of members) {
    if (!m.user) continue;
    await EmailService.sendClinicPaymentResumed({
      to: m.user.email,
      userName: m.user.fullName,
      clinicName: m.clinic.name,
    });
  }
  return members.length;
}

export interface JobResult {
  reminders: number;
  endNotices: number;
  expiredInvites: number;
}

/**
 * Daily job (R4d, R3): reminder REMINDER_DAYS_BEFORE days before the date to
 * whoever has not answered, a notice when access ends, and expired
 * invitations deleted (frees the seat and the invited e-mail, LGPD).
 */
export async function runClinicAccessJob(
  now: Date = new Date()
): Promise<JobResult> {
  const reminderLimit = new Date(now.getTime() + REMINDER_DAYS_BEFORE * DAY_MS);

  const due = await prisma.clinicMember.findMany({
    where: {
      continuationAskedAt: { not: null },
      continuationChoice: null,
      reminderSentAt: null,
      accessUntil: { gt: now, lte: reminderLimit },
    },
    select: { id: true, accessUntil: true },
    take: 500,
  });
  let reminders = 0;
  for (const m of due) {
    await prisma.clinicMember.update({
      where: { id: m.id },
      data: { reminderSentAt: now },
    });
    await sendQuestion([m.id], m.accessUntil!, 'removed', 'reminder');
    reminders += 1;
  }

  const ended = await prisma.clinicMember.findMany({
    where: {
      continuationAskedAt: { not: null },
      endNoticeSentAt: null,
      accessUntil: { lte: now },
      // Subscribed on her own: no "access ended" notice. (Explicit list:
      // NOT would also skip rows where the choice is NULL.)
      OR: [
        { continuationChoice: null },
        { continuationChoice: 'FREE_ACCOUNT' },
      ],
    },
    select: {
      id: true,
      user: { select: { email: true, fullName: true } },
      clinic: { select: { name: true } },
    },
    take: 500,
  });
  const { EmailService } = await import('@/services/emailService');
  for (const m of ended) {
    await prisma.clinicMember.update({
      where: { id: m.id },
      data: { endNoticeSentAt: now },
    });
    if (m.user) {
      await EmailService.sendClinicAccessEnded({
        to: m.user.email,
        userName: m.user.fullName,
        clinicName: m.clinic.name,
      });
    }
  }

  // A former member's expired invitation goes back to ENDED, so what she was
  // promised survives; the clean-up below removes it once that is over.
  const reverted = await prisma.clinicMember.updateMany({
    where: {
      status: 'INVITED',
      expiresAt: { lte: now },
      userId: { not: null },
      OR: [{ ownCancelScheduled: true }, { accessUntil: { gt: now } }],
    },
    data: {
      status: 'ENDED',
      endedAt: now,
      invitedEmail: null,
      tokenHash: null,
    },
  });
  const expired = await prisma.clinicMember.deleteMany({
    where: { status: 'INVITED', expiresAt: { lte: now } },
  });

  // Ended memberships past their grace are no longer needed.
  await prisma.clinicMember.deleteMany({
    where: {
      status: 'ENDED',
      OR: [
        {
          OR: [{ accessUntil: null }, { accessUntil: { lte: now } }],
          endNoticeSentAt: { not: null },
        },
        // Kept only for "Manter minha assinatura"; own periods are at most a year.
        { endedAt: { lte: new Date(now.getTime() - 400 * DAY_MS) } },
      ],
    },
  });

  return {
    reminders,
    endNotices: ended.length,
    expiredInvites: expired.count + reverted.count,
  };
}
