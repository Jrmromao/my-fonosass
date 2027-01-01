import { prisma } from '@/app/db';
import { stripe } from '@/lib/stripe';
import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

export async function POST() {
  try {
    const { userId } = await auth();

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user from database
    const user = await prisma.user.findUnique({
      where: { clerkUserId: userId },
      include: {
        subscriptions: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Check if user has an active subscription
    if (!user.subscriptions?.paymentId) {
      return NextResponse.json(
        { error: 'No active subscription found' },
        { status: 404 }
      );
    }

    // paymentId stores the Stripe *subscription* id (set by the webhook); the
    // portal needs the customer id, so resolve it from the subscription.
    const stripeSubscription = await stripe.subscriptions.retrieve(
      user.subscriptions.paymentId
    );
    const customerId =
      typeof stripeSubscription.customer === 'string'
        ? stripeSubscription.customer
        : stripeSubscription.customer.id;

    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      locale: 'pt-BR',
      return_url: `${process.env.NEXT_PUBLIC_APP_URL}/painel/perfil?tab=assinatura`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    logger.error('create-portal', 'Error creating portal session', error);
    return NextResponse.json(
      { error: 'Error creating portal session' },
      { status: 500 }
    );
  }
}
