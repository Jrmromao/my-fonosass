import 'server-only';
import { prisma } from '@/app/db';
import { logger } from '@/lib/logger';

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

export type OwnBilling =
  | { kind: 'renewing'; stripeId: string; periodEnd: Date }
  | { kind: 'overdue'; stripeId: string };

// Stripe statuses with a charge still to be collected and no paid access.
const OVERDUE = new Set(['past_due', 'unpaid', 'incomplete', 'paused']);
const ENDED = new Set(['canceled', 'incomplete_expired']);

/**
 * What her own subscription would still charge, asked to Stripe because our
 * row can lag behind. Null when there is nothing to change: no subscription,
 * already ended or already ending at the period end.
 */
export async function findOwnBilling(
  userId: string,
  now: Date = new Date()
): Promise<OwnBilling | null> {
  const row = await prisma.subscription.findUnique({
    where: { userId },
    select: { paymentId: true },
  });
  if (!row?.paymentId) return null;
  const { stripe } = await import('@/lib/stripe');
  let remote;
  try {
    remote = await stripe.subscriptions.retrieve(row.paymentId);
  } catch (error) {
    if ((error as { code?: string }).code === 'resource_missing') return null;
    throw error;
  }
  if (OVERDUE.has(remote.status)) {
    return { kind: 'overdue', stripeId: row.paymentId };
  }
  if (ENDED.has(remote.status)) return null;
  if (remote.cancel_at_period_end || remote.cancel_at) return null;
  const own = await findOwnStripeSubscription(userId, now);
  if (own) return { kind: 'renewing', ...own };
  // Renewed in Stripe but our row is late: still stop the next charge.
  const end = remote.items?.data?.[0]?.current_period_end;
  if (!end) return null;
  return {
    kind: 'renewing',
    stripeId: row.paymentId,
    periodEnd: new Date(end * 1000),
  };
}

/**
 * End an overdue subscription now and void what was not paid: she had no
 * access in that period. A failed void is only logged, because Stripe stops
 * collecting once the subscription is cancelled.
 */
export async function cancelOverdueSubscription(
  stripeId: string
): Promise<void> {
  const { stripe } = await import('@/lib/stripe');
  await stripe.subscriptions.cancel(stripeId);
  try {
    const open = await stripe.invoices.list({
      subscription: stripeId,
      status: 'open',
    });
    for (const invoice of open.data) {
      if (invoice.id) await stripe.invoices.voidInvoice(invoice.id);
    }
  } catch (error) {
    logger.error('clinics', 'Failed to void open invoices', error, {
      subscriptionId: stripeId,
    });
  }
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
