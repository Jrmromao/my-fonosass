import type { Prisma } from '@prisma/client';
import { DAY_MS, GRACE_DAYS } from './options';

/**
 * Access given by a clinic seat (docs/specs/clinicas, D4a/D4b). Pure Prisma
 * filters, shared by hasActiveSubscription, the public-profile visibility
 * rule and the clinic pages, so the three never disagree.
 */

export function graceStart(now: Date): Date {
  return new Date(now.getTime() - GRACE_DAYS * DAY_MS);
}

/** Owner subscription that is active now (the clinic "is paying"). */
export function ownerPayingSubscription(
  now: Date
): Prisma.SubscriptionWhereInput {
  return {
    status: 'ACTIVE',
    tier: 'PRO',
    OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
  };
}

/** Clinic that is paying right now: approved, not suspended, owner active. */
export function clinicPayingWhere(now: Date): Prisma.ClinicWhereInput {
  return {
    status: 'APPROVED',
    suspended: false,
    owner: { subscriptions: { is: ownerPayingSubscription(now) } },
  };
}

/**
 * Clinic that still covers its paid seats: paying, or stopped less than
 * GRACE_DAYS ago (suspension, or the owner's subscription ended). Computed
 * from the data, so access never depends on a webhook or job having run.
 *
 * Owner subscription: active and in period (or its period ended less than
 * GRACE_DAYS ago), or no longer active and changed less than GRACE_DAYS ago
 * (the webhook updates the row when it goes inactive; an immediate
 * cancellation can leave a future period end that must not count).
 */
export function clinicCoversWhere(now: Date): Prisma.ClinicWhereInput {
  const since = graceStart(now);
  return {
    status: 'APPROVED',
    OR: [{ suspended: false }, { suspendedAt: { gt: since } }],
    owner: {
      subscriptions: {
        is: {
          OR: [
            { status: 'ACTIVE', tier: 'PRO', currentPeriodEnd: null },
            { status: 'ACTIVE', tier: 'PRO', currentPeriodEnd: { gt: since } },
            // subscription.deleted also sets tier FREE, so no tier here.
            { status: { not: 'ACTIVE' }, updatedAt: { gt: since } },
          ],
        },
      },
    },
  };
}

/** A membership that gives full access now (seat or grace). */
export function seatAccessWhere(now: Date): Prisma.ClinicMemberWhereInput {
  return {
    OR: [
      { status: 'ACTIVE', billing: 'CLINIC', clinic: clinicCoversWhere(now) },
      // INVITED covers a former member invited again during her grace period.
      {
        status: { in: ['ACTIVE', 'ENDED', 'INVITED'] },
        accessUntil: { gt: now },
      },
    ],
  };
}

/** Clinic visible to the public (D5). */
export function visibleClinicWhere(now: Date): Prisma.ClinicWhereInput {
  return { ...clinicPayingWhere(now), published: true };
}
