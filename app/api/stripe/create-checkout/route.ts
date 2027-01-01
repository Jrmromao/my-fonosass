import { prisma } from '@/app/db';
import { getOrCreateDbUser } from '@/lib/auth/dbUser';
import { isClinicsEnabled } from '@/lib/features';
import { stripe } from '@/lib/stripe';
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { z } from 'zod';
import { logger } from '@/lib/logger';

// Pix Automático mandate options are accepted by the API on our pinned version
// (verified) but are newer than the installed SDK's types (stripe 18.5).
// Remove when the SDK is upgraded.
type PixMandateOptions = {
  mandate_options: {
    amount: number;
    payment_schedule:
      'weekly' | 'monthly' | 'quarterly' | 'halfyearly' | 'yearly';
  };
};
type CheckoutParams = Stripe.Checkout.SessionCreateParams & {
  payment_method_options?: Stripe.Checkout.SessionCreateParams.PaymentMethodOptions & {
    pix?: PixMandateOptions;
  };
};

// A subscription in any other status can still charge or be paid.
const ENDED_STATUSES = new Set(['canceled', 'incomplete_expired']);

/**
 * Her subscription in Stripe if it still exists, or null. A second checkout
 * would charge her twice and replace the stored id of the first one.
 */
async function findLiveSubscription(
  userId: string
): Promise<Stripe.Subscription | null> {
  const row = await prisma.subscription.findUnique({
    where: { userId },
    select: { paymentId: true },
  });
  if (!row?.paymentId) return null;
  try {
    const subscription = await stripe.subscriptions.retrieve(row.paymentId);
    return ENDED_STATUSES.has(subscription.status) ? null : subscription;
  } catch (error) {
    // Unknown id in Stripe (test or manual grant). Any other failure stops
    // the checkout: better to retry than to charge twice.
    if ((error as { code?: string }).code === 'resource_missing') return null;
    throw error;
  }
}

const bodySchema = z
  .object({
    interval: z.enum(['monthly', 'yearly']).default('monthly'),
    // Subscribing after a clinic stopped paying (docs/specs/clinicas, R4d):
    // the first charge waits until the clinic access ends.
    origin: z.enum(['clinic']).optional(),
  })
  .strict()
  .default({ interval: 'monthly' });

/** Stripe needs trial_end at least 48 hours ahead; keep a margin. */
const MIN_TRIAL_MS = 49 * 3_600_000;

export async function POST(req: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Body is optional (older callers send none): defaults to monthly.
    let json: unknown = undefined;
    try {
      const raw = typeof req.text === 'function' ? await req.text() : '';
      json = raw ? JSON.parse(raw) : undefined;
    } catch {
      return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
    }
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid interval' }, { status: 400 });
    }

    const priceId =
      parsed.data.interval === 'yearly'
        ? process.env.STRIPE_ANNUAL_PRICE_ID
        : process.env.STRIPE_MONTHLY_PRICE_ID;
    if (!priceId) {
      logger.error('stripe-checkout', 'Missing Stripe price ID', undefined, {
        interval: parsed.data.interval,
      });
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    // Get user from your database
    // Creates the row if the Clerk webhook missed this account.
    const user = await getOrCreateDbUser(userId);

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Already subscribed: send her to the billing portal to manage or fix it.
    const live = await findLiveSubscription(user.id);
    if (live) {
      const portal = await stripe.billingPortal.sessions.create({
        customer:
          typeof live.customer === 'string' ? live.customer : live.customer.id,
        locale: 'pt-BR',
        return_url: `${process.env.NEXT_PUBLIC_APP_URL}/painel/perfil?tab=assinatura`,
      });
      return NextResponse.json({ url: portal.url });
    }

    // Pix subscriptions use Pix Automático: the customer authorizes a mandate
    // in their bank app for this amount and schedule, then renewals are
    // charged automatically. The mandate must match the price, so read it.
    const price = await stripe.prices.retrieve(priceId);
    if (!price.unit_amount || price.currency !== 'brl') {
      logger.error(
        'stripe-checkout',
        'Price must be a fixed BRL amount for Pix',
        undefined,
        { priceId }
      );
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      );
    }

    // Clinic access still running: start billing when it ends (R4d). Pix
    // Automático is left out while there is a trial (not documented for
    // trials); card only. Below 48 hours there is no trial.
    let trialEnd: number | null = null;
    if (parsed.data.origin === 'clinic' && isClinicsEnabled()) {
      const { pendingClinicAccessEnd } = await import('@/lib/clinics/team');
      const accessEnd = await pendingClinicAccessEnd(user.id);
      if (accessEnd && accessEnd.getTime() - Date.now() > MIN_TRIAL_MS) {
        trialEnd = Math.floor(accessEnd.getTime() / 1000);
      }
    }

    // Create the checkout session
    const params: CheckoutParams = {
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      mode: 'subscription',
      // Explicit list (valid on the pinned API version). Pix confirms
      // asynchronously: access is granted by the webhook only once paid.
      payment_method_types: trialEnd ? ['card'] : ['card', 'pix'],
      ...(trialEnd
        ? { subscription_data: { trial_end: trialEnd } }
        : {
            payment_method_options: {
              pix: {
                mandate_options: {
                  amount: price.unit_amount,
                  payment_schedule:
                    parsed.data.interval === 'yearly' ? 'yearly' : 'monthly',
                },
              },
            },
          }),
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/painel/perfil?tab=assinatura&checkout=success`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/painel/perfil?tab=assinatura&checkout=canceled`,
      metadata: {
        clerkUserId: userId, // Clerk user ID
        userId: user.id, // Your database user ID
        ...(parsed.data.origin ? { origin: parsed.data.origin } : {}),
      },
      customer_email: user.email, // Pre-fill customer email
    };
    const session = await stripe.checkout.sessions.create(
      params as Stripe.Checkout.SessionCreateParams
    );

    // Return the URL for the client to redirect to
    return NextResponse.json({ url: session.url });
  } catch (error) {
    logger.error('create-checkout', 'Error creating checkout session', error);
    return NextResponse.json(
      { error: 'Error creating checkout session' },
      { status: 500 }
    );
  }
}
