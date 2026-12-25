import { beforeEach, describe, expect, it } from '@jest/globals';

describe('Subscription API Endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/stripe/create-checkout', () => {
    it('should create checkout session for authenticated user', async () => {
      // Arrange
      const { auth } = require('@clerk/nextjs/server');
      const { prisma } = require('@/app/db');
      const { stripe } = require('@/lib/stripe');

      auth.mockResolvedValue({ userId: 'clerk-user-1' });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
      });
      prisma.subscription.findUnique.mockResolvedValue(null);
      stripe.checkout.sessions.create.mockResolvedValue({
        url: 'https://checkout.stripe.com/session-123',
      });
      stripe.prices.retrieve.mockResolvedValue({
        unit_amount: 3990,
        currency: 'brl',
      });

      // Mock environment variable
      process.env.STRIPE_MONTHLY_PRICE_ID = 'price_123';

      // Act
      const { POST } = await import('@/app/api/stripe/create-checkout/route');
      const request = {
        url: 'http://localhost:3000/api/stripe/create-checkout',
        method: 'POST',
        headers: new Headers(),
      } as any;

      const response = await (POST as (r: unknown) => Promise<Response>)(
        request
      );
      const data = await response.json();

      // Assert
      expect(response.status).toBe(200);
      expect(data.url).toBe('https://checkout.stripe.com/session-123');
      expect(stripe.checkout.sessions.create).toHaveBeenCalledWith({
        line_items: [
          {
            price: 'price_123',
            quantity: 1,
          },
        ],
        mode: 'subscription',
        payment_method_types: ['card', 'pix'],
        payment_method_options: {
          pix: {
            mandate_options: { amount: 3990, payment_schedule: 'monthly' },
          },
        },
        success_url: expect.stringContaining(
          '/painel/perfil?tab=assinatura&checkout=success'
        ),
        cancel_url: expect.stringContaining(
          '/painel/perfil?tab=assinatura&checkout=canceled'
        ),
        metadata: {
          clerkUserId: 'clerk-user-1',
          userId: 'user-1',
        },
        customer_email: 'test@example.com',
      });
    });

    it('should return 401 for unauthenticated user', async () => {
      // Arrange
      const { auth } = require('@clerk/nextjs/server');
      auth.mockResolvedValue({ userId: null });

      // Act
      const { POST } = await import('@/app/api/stripe/create-checkout/route');
      const request = {
        url: 'http://localhost:3000/api/stripe/create-checkout',
        method: 'POST',
        headers: new Headers(),
      } as any;

      const response = await (POST as (r: unknown) => Promise<Response>)(
        request
      );
      const data = await response.json();

      // Assert
      expect(response.status).toBe(401);
      expect(data.error).toBe('Unauthorized');
    });

    it('should return 404 for user not found', async () => {
      // Arrange
      const { auth } = require('@clerk/nextjs/server');
      const { prisma } = require('@/app/db');

      auth.mockResolvedValue({ userId: 'clerk-user-1' });
      prisma.user.findUnique.mockResolvedValue(null);

      // Act
      const { POST } = await import('@/app/api/stripe/create-checkout/route');
      const request = {
        url: 'http://localhost:3000/api/stripe/create-checkout',
        method: 'POST',
        headers: new Headers(),
      } as any;

      const response = await (POST as (r: unknown) => Promise<Response>)(
        request
      );
      const data = await response.json();

      // Assert
      expect(response.status).toBe(404);
      expect(data.error).toBe('User not found');
    });

    it('should return 500 for missing price ID', async () => {
      // Arrange
      const { auth } = require('@clerk/nextjs/server');
      const { prisma } = require('@/app/db');

      auth.mockResolvedValue({ userId: 'clerk-user-1' });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
      });

      // Remove price ID
      delete process.env.STRIPE_MONTHLY_PRICE_ID;

      // Act
      const { POST } = await import('@/app/api/stripe/create-checkout/route');
      const request = {
        url: 'http://localhost:3000/api/stripe/create-checkout',
        method: 'POST',
        headers: new Headers(),
      } as any;

      const response = await (POST as (r: unknown) => Promise<Response>)(
        request
      );
      const data = await response.json();

      // Assert
      expect(response.status).toBe(500);
      expect(data.error).toBe('Server configuration error');
    });
  });

  describe('POST /api/stripe/create-portal', () => {
    it('should create portal session for pro user', async () => {
      // Arrange
      const { auth } = require('@clerk/nextjs/server');
      const { prisma } = require('@/app/db');
      const { stripe } = require('@/lib/stripe');

      auth.mockResolvedValue({ userId: 'clerk-user-1' });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        subscriptions: {
          paymentId: 'sub_123',
        },
      });
      stripe.subscriptions.retrieve.mockResolvedValue({ customer: 'cus_123' });
      stripe.billingPortal.sessions.create.mockResolvedValue({
        url: 'https://billing.stripe.com/session-123',
      });

      // Act
      const { POST } = await import('@/app/api/stripe/create-portal/route');
      const request = {
        url: 'http://localhost:3000/api/stripe/create-portal',
        method: 'POST',
        headers: new Headers(),
      } as any;

      const response = await (POST as (r: unknown) => Promise<Response>)(
        request
      );
      const data = await response.json();

      // Assert
      expect(response.status).toBe(200);
      expect(data.url).toBe('https://billing.stripe.com/session-123');
      // paymentId is a subscription id: the portal must get the customer id.
      expect(stripe.subscriptions.retrieve).toHaveBeenCalledWith('sub_123');
      expect(stripe.billingPortal.sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({ customer: 'cus_123' })
      );
    });

    it('should return 404 for user without subscription', async () => {
      // Arrange
      const { auth } = require('@clerk/nextjs/server');
      const { prisma } = require('@/app/db');

      auth.mockResolvedValue({ userId: 'clerk-user-1' });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        subscriptions: null,
      });

      // Act
      const { POST } = await import('@/app/api/stripe/create-portal/route');
      const request = {
        url: 'http://localhost:3000/api/stripe/create-portal',
        method: 'POST',
        headers: new Headers(),
      } as any;

      const response = await (POST as (r: unknown) => Promise<Response>)(
        request
      );
      const data = await response.json();

      // Assert
      expect(response.status).toBe(404);
      expect(data.error).toBe('No active subscription found');
    });
  });
});
