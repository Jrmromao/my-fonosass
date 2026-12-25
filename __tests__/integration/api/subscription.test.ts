import { beforeEach, describe, expect, it } from '@jest/globals';

const mockPendingAccessEnd = jest.fn(
  async (_userId: string) => null as Date | null
);
jest.mock('@/lib/clinics/team', () => ({
  pendingClinicAccessEnd: (id: string) => mockPendingAccessEnd(id),
}));

describe('Subscription API Endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/stripe/create-checkout with origin "clinic" (docs/specs/clinicas, R4d)', () => {
    const setup = () => {
      const { auth } = require('@clerk/nextjs/server');
      const { prisma } = require('@/app/db');
      const { stripe } = require('@/lib/stripe');
      auth.mockResolvedValue({ userId: 'clerk-user-1' });
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
      });
      stripe.checkout.sessions.create.mockResolvedValue({
        url: 'https://checkout.stripe.com/s',
      });
      stripe.prices.retrieve.mockResolvedValue({
        unit_amount: 3990,
        currency: 'brl',
      });
      process.env.STRIPE_MONTHLY_PRICE_ID = 'price_123';
      process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
      process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
      return stripe;
    };
    const post = async (body: unknown) => {
      const { POST } = await import('@/app/api/stripe/create-checkout/route');
      return (POST as (r: unknown) => Promise<Response>)(
        new Request('http://localhost:3000/api/stripe/create-checkout', {
          method: 'POST',
          body: JSON.stringify(body),
        })
      );
    };

    it('should start billing when the clinic access ends (trial, card only)', async () => {
      const stripe = setup();
      const accessEnd = new Date(Date.now() + 10 * 86_400_000);
      mockPendingAccessEnd.mockResolvedValueOnce(accessEnd);
      const res = await post({ interval: 'monthly', origin: 'clinic' });
      expect(res.status).toBe(200);
      const params = stripe.checkout.sessions.create.mock.calls[0][0];
      expect(params.subscription_data).toEqual({
        trial_end: Math.floor(accessEnd.getTime() / 1000),
      });
      expect(params.payment_method_types).toEqual(['card']);
      expect(params.payment_method_options).toBeUndefined();
      expect(params.metadata).toMatchObject({
        origin: 'clinic',
        userId: 'user-1',
      });
    });

    it('should charge right away (no trial, Pix allowed) when less than 48 hours remain', async () => {
      const stripe = setup();
      mockPendingAccessEnd.mockResolvedValueOnce(
        new Date(Date.now() + 3_600_000)
      );
      await post({ origin: 'clinic' });
      const params = stripe.checkout.sessions.create.mock.calls[0][0];
      expect(params.subscription_data).toBeUndefined();
      expect(params.payment_method_types).toEqual(['card', 'pix']);
    });

    it('should ignore the origin when the clinics flag is off', async () => {
      const stripe = setup();
      process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'false';
      mockPendingAccessEnd.mockResolvedValue(
        new Date(Date.now() + 10 * 86_400_000)
      );
      await post({ origin: 'clinic' });
      expect(mockPendingAccessEnd).not.toHaveBeenCalled();
      expect(
        stripe.checkout.sessions.create.mock.calls[0][0].subscription_data
      ).toBeUndefined();
    });

    it('should return 400 for an unknown origin or extra fields', async () => {
      setup();
      expect((await post({ origin: 'outra' })).status).toBe(400);
      expect((await post({ interval: 'monthly', trial_end: 1 })).status).toBe(
        400
      );
    });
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
