/**
 * @jest-environment node
 */

// lib/audit/describe.ts: names for the audit page, looked up at read time
// (the trail stores ids only).

jest.mock('server-only', () => ({}));

const mockUsers = jest.fn();
const mockActivities = jest.fn();
const mockCorrections = jest.fn();
jest.mock('@/app/db', () => ({
  prisma: {
    user: { findMany: (args: unknown) => mockUsers(args) },
    activity: { findMany: (args: unknown) => mockActivities(args) },
    dataCorrectionRequest: {
      findMany: (args: unknown) => mockCorrections(args),
    },
  },
}));

import { describeAuditEvents } from '@/lib/audit/describe';

const ADMIN = '4c4b1087-9b81-4bed-bc7c-d20a8a28ebe9';
const event = (
  id: string,
  actorId: string | null,
  targetType: string | null = null,
  targetId: string | null = null
) => ({ id, actorId, targetType, targetId });

beforeEach(() => {
  jest.clearAllMocks();
  mockUsers.mockResolvedValue([
    { id: ADMIN, fullName: 'Eliane Mota', email: 'eliane@example.com' },
    { id: 'user-2', fullName: 'Ana Souza', email: 'ana@example.com' },
  ]);
  mockActivities.mockResolvedValue([
    { id: 'act-1', name: 'Animais (Fonema /S/)' },
  ]);
  mockCorrections.mockResolvedValue([
    { id: 'corr-1', user: { fullName: 'Ana Souza' } },
  ]);
});

describe('describeAuditEvents', () => {
  it('names the actor and the activity of an edit (the reported case)', async () => {
    const names = await describeAuditEvents([
      event('e1', ADMIN, 'Activity', 'act-1'),
    ]);
    expect(names.get('e1')).toEqual({
      actor: { name: 'Eliane Mota', email: 'eliane@example.com' },
      actorDeleted: false,
      target: 'Animais (Fonema /S/)',
      targetDeleted: false,
    });
  });

  it('marks deleted users and activities instead of inventing names', async () => {
    const names = await describeAuditEvents([
      event('e1', 'gone-user', 'Activity', 'gone-activity'),
    ]);
    expect(names.get('e1')).toEqual({
      actor: null,
      actorDeleted: true,
      target: null,
      targetDeleted: true,
    });
  });

  it('describes user, correction, topic and free-sample targets', async () => {
    const names = await describeAuditEvents([
      event('u', ADMIN, 'User', 'user-2'),
      event('c', ADMIN, 'DataCorrectionRequest', 'corr-1'),
      event('t', ADMIN, 'LibraryTopicPublicContent', 'r-forte'),
      event('f', ADMIN, 'FreeSampleSelection', '2026-12'),
    ]);
    expect(names.get('u')?.target).toBe('Ana Souza (ana@example.com)');
    expect(names.get('c')?.target).toBe('Pedido de Ana Souza');
    expect(names.get('t')?.target).toBe('Fonema /R/ forte');
    expect(names.get('f')?.target).toBe('dezembro de 2026');
  });

  it('handles events without actor or target (machine, security)', async () => {
    const names = await describeAuditEvents([event('m', null)]);
    expect(names.get('m')).toEqual({
      actor: null,
      actorDeleted: false,
      target: null,
      targetDeleted: false,
    });
  });

  it('loads each kind once for a whole page (no query per row)', async () => {
    await describeAuditEvents([
      event('1', ADMIN, 'Activity', 'act-1'),
      event('2', ADMIN, 'Activity', 'act-1'),
      event('3', 'user-2', 'User', 'user-2'),
    ]);
    expect(mockUsers).toHaveBeenCalledTimes(1);
    expect(mockActivities).toHaveBeenCalledTimes(1);
    expect(mockCorrections).not.toHaveBeenCalled();
    const userIds = mockUsers.mock.calls[0][0].where.id.in as string[];
    expect(userIds.sort()).toEqual([ADMIN, 'user-2'].sort());
    expect(mockActivities.mock.calls[0][0].where.id.in).toEqual(['act-1']);
  });
});
