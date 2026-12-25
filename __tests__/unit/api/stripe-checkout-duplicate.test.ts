/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockFindSubscription = jest.fn<() => Promise<unknown>>();
const mockRetrieve = jest.fn<() => Promise<unknown>>();
const mockCheckout = jest.fn<() => Promise<unknown>>();
const mockPortal = jest.fn<(args: unknown) => Promise<unknown>>();

jest.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: 'clerk_1' }),
}));
jest.mock('@/app/db', () => ({
  prisma: { subscription: { findUnique: () => mockFindSubscription() } },
}));
jest.mock('@/lib/auth/dbUser', () => ({
  getOrCreateDbUser: async () => ({ id: 'user_1', email: 'a@example.com' }),
}));
jest.mock('@/lib/stripe', () => ({
  stripe: {
    prices: {
      retrieve: async () => ({ unit_amount: 3990, currency: 'brl' }),
    },
    subscriptions: { retrieve: () => mockRetrieve() },
    checkout: { sessions: { create: () => mockCheckout() } },
    billingPortal: {
      sessions: { create: (args: unknown) => mockPortal(args) },
    },
  },
}));

import { POST } from '@/app/api/stripe/create-checkout/route';

// Regression: a second checkout created a second Stripe subscription.

const call = () => POST({ text: async () => '' } as unknown as Request);

beforeEach(() => {
  process.env.STRIPE_MONTHLY_PRICE_ID = 'price_month';
  mockFindSubscription.mockReset().mockResolvedValue({ paymentId: 'sub_1' });
  mockRetrieve.mockReset();
  mockCheckout.mockReset().mockResolvedValue({ url: 'https://checkout' });
  mockPortal.mockReset().mockResolvedValue({ url: 'https://portal' });
});

describe('POST /api/stripe/create-checkout with an earlier subscription', () => {
  it.each(['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete'])(
    'should open the billing portal when it is %s',
    async (status) => {
      mockRetrieve.mockResolvedValue({ status, customer: 'cus_1' });

      const response = await call();

      expect(await response.json()).toEqual({ url: 'https://portal' });
      expect(mockPortal).toHaveBeenCalledWith(
        expect.objectContaining({ customer: 'cus_1' })
      );
      expect(mockCheckout).not.toHaveBeenCalled();
    }
  );

  it.each(['canceled', 'incomplete_expired'])(
    'should start a new checkout when it is %s',
    async (status) => {
      mockRetrieve.mockResolvedValue({ status, customer: 'cus_1' });

      expect(await (await call()).json()).toEqual({ url: 'https://checkout' });
    }
  );

  it('should start a checkout when Stripe does not know the stored id', async () => {
    mockRetrieve.mockRejectedValue({ code: 'resource_missing' });

    expect(await (await call()).json()).toEqual({ url: 'https://checkout' });
  });

  it('should not start a checkout when Stripe cannot be reached', async () => {
    mockRetrieve.mockRejectedValue(new Error('network'));

    expect((await call()).status).toBe(500);
    expect(mockCheckout).not.toHaveBeenCalled();
  });

  it('should start a checkout for someone who never subscribed', async () => {
    mockFindSubscription.mockResolvedValue(null);

    expect(await (await call()).json()).toEqual({ url: 'https://checkout' });
    expect(mockRetrieve).not.toHaveBeenCalled();
  });
});
