/**
 * Stripe webhook -> clinic side effects (docs/specs/clinicas, R4c, R4d):
 * the owner scheduling, undoing or losing her subscription asks or clears
 * the paid team; a clinic-origin checkout switches her to "Só vincular"; a
 * cancellation scheduled by a clinic acceptance does not send the generic
 * "assinatura cancelada" e-mail.
 */
const mockConstructEvent = jest.fn();
const mockSubUpdate = jest.fn();
const mockSubRetrieve = jest.fn();
const mockMemberCount = jest.fn(async (_a: unknown) => 0);
const mockSendCancelled = jest.fn();
const mockStopped = jest.fn(async (_u: string, _d: Date) => 1);
const mockResumed = jest.fn(async (_u: string) => 1);
const mockOwnStarted = jest.fn(async (_u: string) => undefined);

jest.mock('@/lib/stripe', () => ({
  stripe: {
    webhooks: { constructEvent: (...a: unknown[]) => mockConstructEvent(...a) },
    subscriptions: {
      update: (...a: unknown[]) => mockSubUpdate(...a),
      retrieve: (...a: unknown[]) => mockSubRetrieve(...a),
    },
  },
}));
jest.mock('@/lib/webhooks/idempotency', () => ({
  claimWebhookEvent: jest.fn().mockResolvedValue(true),
  releaseWebhookEvent: jest.fn(),
}));
jest.mock('@/app/db', () => ({
  prisma: {
    subscription: {
      upsert: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    user: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ email: 'a@b.com', fullName: 'Ana' }),
    },
    clinicMember: { count: (a: unknown) => mockMemberCount(a) },
  },
}));
jest.mock('@clerk/nextjs/server', () => ({
  clerkClient: async () => ({ users: { updateUser: jest.fn() } }),
}));
jest.mock('@/services/emailService', () => ({
  EmailService: {
    sendSubscriptionCancelled: (...a: unknown[]) => mockSendCancelled(...a),
    sendSubscriptionConfirmed: jest.fn(),
  },
}));
jest.mock('@/lib/clinics/lifecycle', () => ({
  onOwnerStoppedPaying: (u: string, d: Date) => mockStopped(u, d),
  onOwnerResumedPaying: (u: string) => mockResumed(u),
}));
jest.mock('@/lib/clinics/team', () => ({
  onOwnSubscriptionStarted: (u: string) => mockOwnStarted(u),
}));

import { POST } from '@/app/api/webhooks/stripe/route';

const period = {
  items: {
    data: [
      {
        price: { unit_amount: 3990, recurring: { interval: 'month' } },
        current_period_start: 1_800_000_000,
        current_period_end: 1_802_592_000,
      },
    ],
  },
};

function deliver(type: string, object: unknown, previous?: unknown) {
  mockConstructEvent.mockReturnValue({
    id: `evt_${type}_${Math.random()}`,
    type,
    data: { object, ...(previous ? { previous_attributes: previous } : {}) },
  });
  return POST({
    text: async () => '{}',
    headers: new Headers({ 'stripe-signature': 'sig' }),
  } as unknown as Request);
}

const sub = (extra: Record<string, unknown>) => ({
  id: 'sub_owner',
  status: 'active',
  metadata: { userId: 'owner-1', clerkUserId: 'clerk-owner' },
  ...period,
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
  process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
  mockMemberCount.mockResolvedValue(0);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Stripe webhook: clinic hooks', () => {
  it('should ask the paid team when the owner schedules her cancellation, with the cancellation date', async () => {
    const cancelAt = 1_802_592_000;
    const res = await deliver(
      'customer.subscription.updated',
      sub({ cancel_at_period_end: true, cancel_at: cancelAt }),
      { cancel_at_period_end: false }
    );
    expect(res.status).toBe(200);
    expect(mockStopped).toHaveBeenCalledWith(
      'owner-1',
      new Date(cancelAt * 1000)
    );
    expect(mockSendCancelled).toHaveBeenCalledTimes(1);
  });

  it('should clear the question when the owner undoes the cancellation', async () => {
    await deliver(
      'customer.subscription.updated',
      sub({ cancel_at_period_end: false, cancel_at: null }),
      { cancel_at_period_end: true }
    );
    expect(mockResumed).toHaveBeenCalledWith('owner-1');
    expect(mockStopped).not.toHaveBeenCalled();
  });

  it('should not send the generic cancellation e-mail when a clinic acceptance scheduled it', async () => {
    mockMemberCount.mockResolvedValue(1);
    await deliver(
      'customer.subscription.updated',
      sub({ cancel_at_period_end: true, cancel_at: 1_802_592_000 }),
      { cancel_at_period_end: false }
    );
    expect(mockSendCancelled).not.toHaveBeenCalled();
  });

  it('should ask the team when the owner subscription ends without notice', async () => {
    await deliver(
      'customer.subscription.deleted',
      sub({ status: 'canceled', cancel_at_period_end: false })
    );
    expect(mockStopped).toHaveBeenCalledWith('owner-1', expect.any(Date));
  });

  it('should switch her to "Só vincular" after a clinic-origin checkout is paid', async () => {
    mockSubRetrieve.mockResolvedValue(sub({}));
    await deliver('checkout.session.completed', {
      id: 'cs_1',
      mode: 'subscription',
      subscription: 'sub_own',
      payment_status: 'no_payment_required', // trial
      metadata: { clerkUserId: 'clerk-pro', userId: 'pro-1', origin: 'clinic' },
    });
    expect(mockOwnStarted).toHaveBeenCalledWith('pro-1');
  });

  it('should do nothing for clinics when the flag is off, and never fail the webhook because of them', async () => {
    process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'false';
    await deliver(
      'customer.subscription.updated',
      sub({ cancel_at_period_end: true, cancel_at: 1_802_592_000 }),
      { cancel_at_period_end: false }
    );
    expect(mockStopped).not.toHaveBeenCalled();

    process.env.NEXT_PUBLIC_CLINICS_ENABLED = 'true';
    mockStopped.mockRejectedValueOnce(new Error('db down'));
    const res = await deliver(
      'customer.subscription.updated',
      sub({ cancel_at_period_end: true, cancel_at: 1_802_592_000 }),
      { cancel_at_period_end: false }
    );
    expect(res.status).toBe(200);
  });
});
