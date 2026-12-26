/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockDb = {
  create: jest.fn<(a: any) => Promise<unknown>>(),
  update: jest.fn<(a: any) => Promise<unknown>>(),
  findMany: jest.fn<(a: any) => Promise<unknown[]>>(),
  deleteMany: jest.fn<(a: any) => Promise<unknown>>(),
};
const mockSend = jest.fn<(e: unknown) => Promise<boolean>>();
jest.mock('server-only', () => ({}));
jest.mock('@/app/db', () => ({
  prisma: {
    // Read on use: the mock is hoisted above the declaration of mockDb.
    get accountEvent() {
      return mockDb;
    },
  },
}));
jest.mock('@/lib/account/historyEmails', () => ({
  sendEventEmail: (e: unknown) => mockSend(e),
}));

import {
  recordAccountEvent,
  runAccountHistoryJob,
} from '@/lib/account/history';
import { eventLabel } from '@/lib/account/eventTypes';

// docs/specs/historico-conta: R1 (no duplicates), R3 (retry), R4 (retention).

const event = {
  userId: 'user_1',
  type: 'payment_failed' as const,
  email: true,
};

beforeEach(() => {
  mockDb.create.mockReset().mockResolvedValue({ id: 'ev_1' });
  mockDb.update.mockReset().mockResolvedValue({});
  mockDb.findMany.mockReset().mockResolvedValue([]);
  mockDb.deleteMany.mockReset().mockResolvedValue({ count: 0 });
  mockSend.mockReset().mockResolvedValue(true);
});

describe('recordAccountEvent', () => {
  it('should record and mark the e-mail as sent', async () => {
    await recordAccountEvent(event);
    expect(mockDb.update.mock.calls[0][0].data).toMatchObject({
      emailStatus: 'SENT',
    });
  });

  it('should mark a failed send so it can be retried', async () => {
    mockSend.mockRejectedValue(new Error('resend down'));
    await recordAccountEvent(event);
    expect(mockDb.update.mock.calls[0][0].data).toMatchObject({
      emailStatus: 'FAILED',
    });
  });

  it('should neither repeat the event nor its e-mail', async () => {
    mockDb.create.mockRejectedValue({ code: 'P2002' });
    await recordAccountEvent({ ...event, dedupeKey: 'evt_1' });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('should still send the e-mail when only the record fails', async () => {
    mockDb.create.mockRejectedValue(new Error('db down'));
    await expect(recordAccountEvent(event)).resolves.toBeUndefined();
    expect(mockSend).toHaveBeenCalledTimes(1);
  });
});

describe('runAccountHistoryJob', () => {
  it('should resend unsent e-mails below the attempt limit', async () => {
    mockDb.findMany.mockResolvedValue([
      { id: 'ev_1', ...event, metadata: {}, emailAttempts: 1, clinicId: null },
    ]);
    expect((await runAccountHistoryJob()).resent).toBe(1);
    expect(mockDb.findMany.mock.calls[0][0].where.emailAttempts).toEqual({
      lt: 3,
    });
  });

  it('should keep billing events 5 years and the rest 12 months', async () => {
    await runAccountHistoryJob(new Date('2027-06-15T00:00:00Z'));
    const [billing, other] = mockDb.deleteMany.mock.calls[0][0].where.OR;
    expect(billing.type.in).toContain('payment_failed');
    expect(billing.createdAt.lt.getUTCFullYear()).toBe(2022);
    expect(other.type.in).toContain('clinic_page_updated');
    expect(other.createdAt.lt.getUTCFullYear()).toBe(2026);
  });
});

describe('eventLabel', () => {
  it('should write amounts and dates in pt-BR', () => {
    expect(eventLabel('payment_succeeded', { amount: 2900 })).toMatch(
      /R\$\s29,00/
    );
    expect(
      eventLabel('access_ending', {
        clinicName: 'Talk',
        until: '2027-02-04T12:00:00Z',
      })
    ).toBe('O acesso pago pela Talk termina em 04/02/2027');
  });
});
