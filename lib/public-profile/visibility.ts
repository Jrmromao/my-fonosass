import type { Prisma } from '@prisma/client';

/**
 * Subscription tiers whose profiles can be public. Early-adopter phase
 * (design D9): every active subscriber. When the Profissional plan exists,
 * this becomes that tier only.
 */
export const PROFILE_TIERS = ['PRO'] as const;

/**
 * The one rule for "this profile is public" (R3, R6): published, not blocked
 * by an admin, has a slug, and the owner's subscription is active and in
 * period (same rule as lib/access.ts hasActiveSubscription). Computed on every
 * query, so a lapsed subscription hides the profile without a job.
 */
export function visibleProfileWhere(
  now: Date = new Date()
): Prisma.PublicProfileWhereInput {
  return {
    published: true,
    moderationBlocked: false,
    slug: { not: null },
    user: {
      subscriptions: {
        is: {
          status: 'ACTIVE',
          tier: { in: [...PROFILE_TIERS] },
          OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
        },
      },
    },
  };
}
