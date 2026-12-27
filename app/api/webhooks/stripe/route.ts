import { recordAccountEvent } from '@/lib/account/history';
import { prisma } from '@/app/db';
import {
  claimWebhookEvent,
  releaseWebhookEvent,
} from '@/lib/webhooks/idempotency';
import { stripe } from '@/lib/stripe';
import { clerkClient } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import type { Stripe } from 'stripe';
import { logger } from '@/lib/logger';
import { AuditAction, recordAudit } from '@/lib/audit/audit';

/** The subscription of an invoice, in both API shapes (moved in "basil"). */
function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const raw = invoice as unknown as {
    subscription?: string | { id: string } | null;
    parent?: {
      subscription_details?: {
        subscription?: string | { id: string } | null;
      } | null;
    } | null;
  };
  const value =
    raw.subscription ?? raw.parent?.subscription_details?.subscription;
  return typeof value === 'string' ? value : (value?.id ?? null);
}

/**
 * Clinic side effects of a subscription event (docs/specs/clinicas, R4d).
 * Logged, never thrown: the billing update above must not be replayed
 * because of them (the clinic job and the access rule are the safety net).
 */
async function clinicHook(label: string, fn: () => Promise<unknown>) {
  try {
    const { isClinicsEnabled } = await import('@/lib/features');
    if (!isClinicsEnabled()) return;
    await fn();
  } catch (error) {
    logger.error('stripe-webhook', `Clinic hook failed: ${label}`, error);
  }
}

/** Whether the cancellation was scheduled by a clinic acceptance (D4b). */
async function cancelledByClinic(userId: string): Promise<boolean> {
  try {
    const { isClinicsEnabled } = await import('@/lib/features');
    if (!isClinicsEnabled()) return false;
    const { prisma } = await import('@/app/db');
    return (
      (await prisma.clinicMember.count({
        where: { userId, ownCancelScheduled: true, status: 'ACTIVE' },
      })) > 0
    );
  } catch {
    return false;
  }
}

// Helper function to update Clerk user metadata with subscription details
async function updateClerkUserMetadata(
  clerkUserId: string,
  status: string,
  tier: string,
  subscriptionId?: string,
  currentPeriodEnd?: number
) {
  if (!clerkUserId) return;

  try {
    const clerk = await clerkClient();

    const metadata = {
      subscription: {
        status,
        tier,
        ...(subscriptionId && { subscriptionId }),
        ...(currentPeriodEnd && {
          currentPeriodEnd: new Date(currentPeriodEnd * 1000).toISOString(),
        }),
      },
    };

    await clerk.users.updateUser(clerkUserId, { privateMetadata: metadata });
  } catch (error) {
    logger.error('stripe-webhook', 'Failed to update Clerk metadata', error, {
      clerkUserId,
    });
  }
}

// ─── Subscription emails ─────────────────────────────────────

// Since API version 2025-03-31 (we use basil) the billing period lives on the
// subscription items, not on the subscription. Fall back to the old field.
type PeriodFields = {
  current_period_start?: number;
  current_period_end?: number;
};

function periodSeconds(
  subscription: Stripe.Subscription,
  edge: 'start' | 'end'
): number | undefined {
  const key = edge === 'start' ? 'current_period_start' : 'current_period_end';
  const item = subscription.items?.data?.[0] as PeriodFields | undefined;
  return (subscription as PeriodFields)[key] ?? item?.[key];
}

/** Period boundary as a Date; undefined (Prisma skips the field) if missing. */
function periodDate(
  subscription: Stripe.Subscription,
  edge: 'start' | 'end'
): Date | undefined {
  const seconds = periodSeconds(subscription, edge);
  return seconds ? new Date(seconds * 1000) : undefined;
}

function isCancelScheduled(sub: Partial<Stripe.Subscription>): boolean {
  return Boolean(sub.cancel_at_period_end || sub.cancel_at);
}

export async function POST(req: Request) {
  // Authenticity is enforced by the Stripe signature below. No in-memory
  // rate limit here: it counted forged requests too, so an attacker could
  // trigger 429s for genuine Stripe deliveries.
  // Verify webhook signature
  const body = await req.text();
  const sig = req.headers.get('stripe-signature') as string;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    logger.error(
      'stripe',
      'Missing STRIPE_WEBHOOK_SECRET environment variable'
    );
    return NextResponse.json(
      { error: 'Server configuration error' },
      { status: 500 }
    );
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (error) {
    logger.error('stripe', 'Webhook signature verification failed', error);
    await recordAudit({
      action: AuditAction.WEBHOOK_SIGNATURE_INVALID,
      actorType: 'ANONYMOUS',
      targetType: 'webhook',
      targetId: 'stripe',
      request: req,
      throttleMs: 60_000,
    });
    return NextResponse.json(
      { error: 'Invalid webhook signature' },
      { status: 401 }
    );
  }
  // Idempotency: Stripe delivers at least once and retries on failure.
  // Claim the event id first; a duplicate delivery is acknowledged without
  // repeating its side effects (emails, Clerk metadata, subscription writes).
  const claimed = await claimWebhookEvent(event.id, event.type);
  if (!claimed) {
    return NextResponse.json({ success: true, duplicate: true });
  }

  const response = await handleStripeEvent(event);
  // Failed: release the claim so Stripe's retry is processed.
  if (!response.ok) await releaseWebhookEvent(event.id);
  return response;
}

/** Business logic for one verified event. A non-2xx response makes Stripe retry. */
async function handleStripeEvent(event: Stripe.Event): Promise<NextResponse> {
  try {
    switch (event.type) {
      // Pix completes asynchronously: `completed` arrives when the mandate is
      // authorized (payment may still be pending); `async_payment_succeeded`
      // arrives when the money lands. Card payments are paid at `completed`.
      case 'checkout.session.async_payment_failed': {
        const session = event.data.object as Stripe.Checkout.Session;
        logger.warn('stripe-webhook', 'Async checkout payment failed', {
          sessionId: session.id,
        });
        // Nothing to undo: access is only granted once the session is paid.
        break;
      }

      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session;
        // 'unpaid' = Pix still pending: record the subscription, no access yet.
        const paid = session.payment_status !== 'unpaid';

        // Make sure this is a subscription checkout
        if (session.mode !== 'subscription' || !session.subscription) {
          break;
        }

        // Get metadata from the session
        const clerkUserId = session.metadata?.clerkUserId;
        const userId = session.metadata?.userId;

        if (!clerkUserId || !userId) {
          logger.error(
            'stripe',
            'Missing user IDs in checkout session metadata',
            session.id
          );
          return NextResponse.json(
            { error: 'Invalid metadata' },
            { status: 400 }
          );
        }

        // Get subscription ID
        const subscriptionId = session.subscription as string;

        // IMPORTANT: Copy metadata from checkout session to the subscription
        // This ensures the metadata is available for future subscription events
        await stripe.subscriptions.update(subscriptionId, {
          metadata: {
            clerkUserId,
            userId,
          },
        });

        // Fetch subscription details
        const subscription = (await stripe.subscriptions.retrieve(
          subscriptionId
        )) as Stripe.Subscription;

        // Update Clerk user metadata
        await updateClerkUserMetadata(
          clerkUserId,
          paid ? 'active' : 'pending',
          'PRO',
          subscriptionId,
          periodSeconds(subscription, 'end')
        );

        // Calculate period dates
        const periodStart = periodDate(subscription, 'start');
        const periodEnd = periodDate(subscription, 'end');

        // Store subscription in database
        await prisma.subscription.upsert({
          where: { userId },
          update: {
            tier: 'PRO',
            status: paid ? 'ACTIVE' : 'INACTIVE',
            paymentId: subscriptionId,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
            updatedAt: new Date(),
          },
          create: {
            userId,
            tier: 'PRO',
            status: paid ? 'ACTIVE' : 'INACTIVE',
            paymentId: subscriptionId,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
          },
        });

        // Confirmation only once paid (Pix sends it on async_payment_succeeded).
        if (!paid) break;

        // She subscribed after a clinic stopped paying for her (R4d).
        if (session.metadata?.origin === 'clinic') {
          await clinicHook('own subscription started', async () => {
            const { onOwnSubscriptionStarted } =
              await import('@/lib/clinics/team');
            await onOwnSubscriptionStarted(userId);
          });
        }

        const price = subscription.items.data[0]?.price;
        if (price?.unit_amount && periodEnd) {
          await recordAccountEvent({
            userId,
            type: 'subscription_started',
            metadata: {
              amount: price.unit_amount,
              interval: price.recurring?.interval === 'year' ? 'year' : 'month',
              until: periodEnd.toISOString(),
            },
            dedupeKey: `${event.id}:subscription_started`,
            email: true,
          });
        }

        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoiceSubscriptionId(invoice);

        if (!subscriptionId) {
          break;
        }

        // Fetch subscription to get metadata and period info
        const subscription = (await stripe.subscriptions.retrieve(
          subscriptionId
        )) as Stripe.Subscription;
        const userId = subscription.metadata?.userId;
        const clerkUserId = subscription.metadata?.clerkUserId;

        if (!userId) {
          break;
        }

        // Update subscription period in database
        await prisma.subscription.updateMany({
          where: {
            userId,
            paymentId: subscriptionId,
          },
          data: {
            status: 'ACTIVE',
            currentPeriodStart: periodDate(subscription, 'start'),
            currentPeriodEnd: periodDate(subscription, 'end'),
            updatedAt: new Date(),
          },
        });

        // Trials bill zero: nothing was paid.
        if (invoice.amount_paid > 0) {
          await recordAccountEvent({
            userId,
            type: 'payment_succeeded',
            metadata: { amount: invoice.amount_paid },
            dedupeKey: `${event.id}:payment_succeeded`,
          });
        }

        // Update Clerk if we have the clerkUserId
        if (clerkUserId) {
          await updateClerkUserMetadata(
            clerkUserId,
            'active',
            'PRO',
            subscriptionId,
            periodSeconds(subscription, 'end')
          );
        }

        break;
      }

      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionId = invoiceSubscriptionId(invoice);

        if (!subscriptionId) {
          break;
        }

        // Fetch subscription to get metadata
        const subscription = (await stripe.subscriptions.retrieve(
          subscriptionId
        )) as Stripe.Subscription;
        const userId = subscription.metadata?.userId;
        const clerkUserId = subscription.metadata?.clerkUserId;

        if (!userId) {
          break;
        }

        // Mark subscription as past_due in database
        await prisma.subscription.updateMany({
          where: {
            userId,
            paymentId: subscriptionId,
          },
          data: {
            status: 'PAST_DUE',
            updatedAt: new Date(),
          },
        });

        await recordAccountEvent({
          userId,
          type: 'payment_failed',
          metadata: { amount: invoice.amount_due ?? null },
          dedupeKey: `${event.id}:payment_failed`,
          email: true,
        });
        await clinicHook('owner payment failed', async () => {
          const { onOwnerPaymentFailed } =
            await import('@/lib/clinics/lifecycle');
          await onOwnerPaymentFailed(
            userId,
            invoice.amount_due ?? null,
            `${event.id}:clinic_payment_failed`
          );
        });

        // Update Clerk if we have the clerkUserId
        if (clerkUserId) {
          await updateClerkUserMetadata(
            clerkUserId,
            'past_due',
            'PRO',
            subscriptionId,
            periodSeconds(subscription, 'end')
          );
        }

        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const userId = subscription.metadata?.userId;
        const clerkUserId = subscription.metadata?.clerkUserId;

        if (!userId) {
          break;
        }

        // Map Stripe status to your status enum
        let status;
        switch (subscription.status) {
          case 'active':
          case 'trialing':
            status = 'ACTIVE';
            break;
          case 'past_due':
            status = 'PAST_DUE';
            break;
          default:
            status = 'INACTIVE';
        }

        // Update subscription in database
        await prisma.subscription.updateMany({
          where: {
            userId,
            paymentId: subscription.id,
          },
          data: {
            status: status as any,
            currentPeriodStart: periodDate(subscription, 'start'),
            currentPeriodEnd: periodDate(subscription, 'end'),
            updatedAt: new Date(),
          },
        });

        // Update Clerk if we have the clerkUserId
        if (clerkUserId) {
          await updateClerkUserMetadata(
            clerkUserId,
            subscription.status,
            status === 'ACTIVE' ? 'PRO' : 'FREE',
            subscription.id,
            periodSeconds(subscription, 'end')
          );
        }

        // Customer just scheduled a cancellation (e.g. in the billing portal):
        // confirm it and tell them until when they keep access.
        const previous = (event.data.previous_attributes ??
          {}) as Partial<Stripe.Subscription>;
        const cancelFieldsChanged =
          'cancel_at_period_end' in previous || 'cancel_at' in previous;
        if (
          cancelFieldsChanged &&
          !isCancelScheduled(previous) &&
          isCancelScheduled(subscription)
        ) {
          const accessUntil = subscription.cancel_at
            ? new Date(subscription.cancel_at * 1000)
            : (periodDate(subscription, 'end') ?? null);
          await recordAccountEvent({
            userId,
            type: 'cancellation_scheduled',
            metadata: { until: accessUntil?.toISOString() ?? null },
            dedupeKey: `${event.id}:cancellation_scheduled`,
            // A clinic acceptance scheduled it: she was already told (R4c).
            email: !(await cancelledByClinic(userId)),
          });
          // If she owns a clinic, its paid team is asked now (R4d).
          await clinicHook('owner cancellation scheduled', async () => {
            const { onOwnerStoppedPaying } =
              await import('@/lib/clinics/lifecycle');
            await onOwnerStoppedPaying(userId, accessUntil ?? new Date());
          });
        }

        // Cancellation undone before the date (e.g. in the billing portal).
        if (
          cancelFieldsChanged &&
          isCancelScheduled(previous) &&
          !isCancelScheduled(subscription)
        ) {
          await recordAccountEvent({
            userId,
            type: 'cancellation_undone',
            dedupeKey: `${event.id}:cancellation_undone`,
          });
          await clinicHook('owner cancellation undone', async () => {
            const { onOwnerResumedPaying } =
              await import('@/lib/clinics/lifecycle');
            await onOwnerResumedPaying(userId);
          });
        }

        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const userId = subscription.metadata?.userId;
        const clerkUserId = subscription.metadata?.clerkUserId;

        if (!userId) {
          break;
        }

        // Update subscription in database
        await prisma.subscription.updateMany({
          where: {
            userId,
            paymentId: subscription.id,
          },
          data: {
            status: 'INACTIVE',
            tier: 'FREE',
            updatedAt: new Date(),
          },
        });

        // Update Clerk if we have the clerkUserId
        if (clerkUserId) {
          await updateClerkUserMetadata(clerkUserId, 'inactive', 'FREE');
        }

        // A scheduled cancellation was already emailed when it was scheduled.
        // Otherwise (cancelled immediately, or ended after failed payments)
        // tell the customer it has ended.
        await recordAccountEvent({
          userId,
          type: 'subscription_ended',
          dedupeKey: `${event.id}:subscription_ended`,
          email: !isCancelScheduled(subscription),
        });
        if (!isCancelScheduled(subscription)) {
          // Ended without notice (failed payments, immediate cancellation):
          // her clinic's paid team keeps 14 days and is asked now (R4d).
          await clinicHook('owner subscription ended', async () => {
            const { onOwnerStoppedPaying } =
              await import('@/lib/clinics/lifecycle');
            await onOwnerStoppedPaying(userId, new Date());
          });
        }

        break;
      }

      default:
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error('stripe', 'Error processing webhook', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
