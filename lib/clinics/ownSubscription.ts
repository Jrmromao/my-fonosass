import 'server-only';
import { prisma } from '@/app/db';

/**
 * The professional's own Stripe subscription, as seen by the clinic flows
 * (docs/specs/clinicas, D4b). Test subscriptions (no paymentId) are never
 * sent to Stripe.
 */
export interface OwnSubscription {
  stripeId: string;
  periodEnd: Date;
}

/** Active, Stripe-managed subscription still in period, or null. */
export async function findOwnStripeSubscription(
  userId: string,
  now: Date = new Date()
): Promise<OwnSubscription | null> {
  const sub = await prisma.subscription.findUnique({
    where: { userId },
    select: {
      status: true,
      tier: true,
      paymentId: true,
      currentPeriodEnd: true,
    },
  });
  if (
    !sub ||
    sub.status !== 'ACTIVE' ||
    sub.tier !== 'PRO' ||
    !sub.paymentId ||
    !sub.currentPeriodEnd ||
    sub.currentPeriodEnd <= now
  ) {
    return null;
  }
  return { stripeId: sub.paymentId, periodEnd: sub.currentPeriodEnd };
}

/** Whether the subscription already ends at the period end (set by the user). */
export async function isCancelScheduledInStripe(
  stripeId: string
): Promise<boolean> {
  const { stripe } = await import('@/lib/stripe');
  const sub = await stripe.subscriptions.retrieve(stripeId);
  return Boolean(sub.cancel_at_period_end || sub.cancel_at);
}

/** Schedule (or undo) the cancellation at the end of the paid period. */
export async function setCancelAtPeriodEnd(
  stripeId: string,
  cancel: boolean
): Promise<void> {
  const { stripe } = await import('@/lib/stripe');
  await stripe.subscriptions.update(stripeId, {
    cancel_at_period_end: cancel,
  });
}
