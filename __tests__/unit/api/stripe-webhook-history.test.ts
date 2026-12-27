/**
 * Stripe webhook -> account history (docs/specs/historico-conta, R1), with
 * the invoice in both API shapes (the subscription id moved in "basil").
 */
const mockConstructEvent = jest.fn();
const mockRetrieve = jest.fn();
const mockRecord = jest.fn(async (_e: any) => undefined);
const mockOwnerFailed = jest.fn(async (..._a: unknown[]) => undefined);
const mockUpdateMany = jest.fn(async (_a: any) => ({ count: 1 }));

jest.mock('@/lib/stripe', () => ({
  stripe: {
    webhooks: { constructEvent: (...a: unknown[]) => mockConstructEvent(...a) },
    subscriptions: {
      update: jest.fn(),
      retrieve: (...a: unknown[]) => mockRetrieve(...a),
    },
  },
}));
jest.mock('@/lib/webhooks/idempotency', () => ({
  claimWebhookEvent: jest.fn().mockResolvedValue(true),
  releaseWebhookEvent: jest.fn(),
}));
jest.mock('@/app/db', () => ({
  prisma: {
    subscription: { updateMany: (a: unknown) => mockUpdateMany(a) },
    clinicMember: { count: async () => 0 },
  },
}));
jest.mock('@clerk/nextjs/server', () => ({
  clerkClient: async () => ({ users: { updateUser: jest.fn() } }),
}));
jest.mock('@/lib/account/history', () => ({
  recordAccountEvent: (e: unknown) => mockRecord(e),
}));
jest.mock('@/lib/clinics/lifecycle', () => ({
  onOwnerPaymentFailed: (...a: unknown[]) => mockOwnerFailed(...a),
  onOwnerStoppedPaying: jest.fn(),
  onOwnerResumedPaying: jest.fn(),
}));

import { POST } from '@/app/api/webhooks/stripe/route';

function deliver(type: string, object: unknown) {
  mockConstructEvent.mockReturnValue({ id: 'evt_1', type, data: { object } });
  return POST({
    text: async () => '{}',
    headers: new Headers({ 'stripe-signature': 'sig' }),
  } as unknown as Request);
}

const shapes: [string, object][] = [
  ['before basil', { subscription: 'sub_1' }],
  ['basil', { parent: { subscription_details: { subscription: 'sub_1' } } }],
];

beforeEach(() => {
  jest.clearAllMocks();
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
  process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
  mockRetrieve.mockResolvedValue({
    id: 'sub_1',
    metadata: { userId: 'user_1' },
    items: { data: [{}] },
  });
});

describe.each(shapes)('invoice events, %s shape', (_name, link) => {
  it('should record a failed payment for the payer and her clinic', async () => {
    await deliver('invoice.payment_failed', { ...link, amount_due: 2900 });

    expect(mockRetrieve).toHaveBeenCalledWith('sub_1');
    expect(mockUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'PAST_DUE' }),
      })
    );
    expect(mockRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user_1',
        type: 'payment_failed',
        dedupeKey: 'evt_1:payment_failed',
        email: true,
      })
    );
    expect(mockOwnerFailed).toHaveBeenCalledWith(
      'user_1',
      2900,
      'evt_1:clinic_payment_failed'
    );
  });

  it('should record a confirmed payment', async () => {
    await deliver('invoice.payment_succeeded', { ...link, amount_paid: 2900 });

    expect(mockRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'payment_succeeded',
        metadata: { amount: 2900 },
      })
    );
  });
});

describe('invoice without anything paid', () => {
  it('should not record a payment for a trial invoice', async () => {
    await deliver('invoice.payment_succeeded', {
      subscription: 'sub_1',
      amount_paid: 0,
    });
    expect(mockRecord).not.toHaveBeenCalled();
  });
});

describe('subscription ended', () => {
  it('should record it and e-mail only when no cancellation was scheduled', async () => {
    const sub = { id: 'sub_1', metadata: { userId: 'user_1' } };
    await deliver('customer.subscription.deleted', sub);
    expect(mockRecord).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'subscription_ended', email: true })
    );

    await deliver('customer.subscription.deleted', {
      ...sub,
      cancel_at_period_end: true,
    });
    expect(mockRecord).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'subscription_ended', email: false })
    );
  });
});
