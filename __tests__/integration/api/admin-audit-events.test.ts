/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// GET /api/admin/audit-events: admin only, standard response shape, and each
// event carries the names looked up at read time.

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), init);
    }
  }
  return { NextResponse, NextRequest: Request };
});

const mockGuard = jest.fn<() => Promise<unknown>>();
jest.mock('@/lib/activities/approval', () => ({
  guardAdminActor: () => mockGuard(),
}));

const mockRecordAudit = jest.fn(async (_: unknown) => undefined);
jest.mock('@/lib/audit/audit', () => ({
  AuditAction: { AUDIT_READ: 'admin.audit.read' },
  recordAudit: (input: unknown) => mockRecordAudit(input),
}));

const mockFindMany = jest.fn<(args: unknown) => Promise<unknown[]>>();
jest.mock('@/app/db', () => ({
  prisma: { auditEvent: { findMany: (args: unknown) => mockFindMany(args) } },
}));

const mockDescribe = jest.fn(async (_events: unknown) => new Map());
jest.mock('@/lib/audit/describe', () => ({
  describeAuditEvents: (events: unknown) => mockDescribe(events),
}));

jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const ADMIN = '4c4b1087-9b81-4bed-bc7c-d20a8a28ebe9';
const EVENT = {
  id: 'ckaudit000000000000000001',
  createdAt: new Date('2026-12-02T10:00:00Z'),
  actorType: 'ADMIN',
  actorId: ADMIN,
  action: 'admin.activity.update',
  targetType: 'Activity',
  targetId: 'cmx4rmndi0003k0081ql4b5ca',
  ip: '109.78.236.31',
  metadata: { fields: 'name,description' },
};
const NAMES = {
  actor: { name: 'Eliane Mota', email: 'eliane@example.com' },
  actorDeleted: false,
  target: 'Animais (Fonema /S/)',
  targetDeleted: false,
};

const get = async (query = '') => {
  const { GET } = await import('@/app/api/admin/audit-events/route');
  const url = new URL(`http://localhost/api/admin/audit-events${query}`);
  return GET(Object.assign(new Request(url), { nextUrl: url }) as never);
};

describe('GET /api/admin/audit-events', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGuard.mockResolvedValue({ dbUserId: ADMIN });
    mockFindMany.mockResolvedValue([EVENT]);
    mockDescribe.mockResolvedValue(new Map([[EVENT.id, NAMES]]));
  });

  it('returns events with names, in the standard shape', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const body = (await res.json()) as {
      success: boolean;
      data: {
        events: Array<Record<string, unknown>>;
        nextCursor: string | null;
      };
    };
    expect(body.success).toBe(true);
    expect(body.data.nextCursor).toBeNull();
    expect(body.data.events[0]).toMatchObject({
      id: EVENT.id,
      actorId: ADMIN,
      createdAt: '2026-12-02T10:00:00.000Z',
      names: NAMES,
    });
  });

  it('accepts uuid actor ids in the filter (Clerk-synced users)', async () => {
    const res = await get(`?actorId=${ADMIN}`);
    expect(res.status).toBe(200);
    expect(mockFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ actorId: ADMIN }),
      })
    );
  });

  it('pages with a cursor', async () => {
    mockFindMany.mockResolvedValue([
      EVENT,
      { ...EVENT, id: 'ckaudit000000000000000002' },
    ]);
    const body = (await (await get('?limit=1')).json()) as {
      data: { events: unknown[]; nextCursor: string | null };
    };
    expect(body.data.events).toHaveLength(1);
    expect(body.data.nextCursor).toBe(EVENT.id);
  });

  it('records that the trail was read', async () => {
    await get('?action=admin.');
    expect(mockRecordAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.audit.read',
        actorId: ADMIN,
        metadata: { action: 'admin.' },
      })
    );
  });

  it('400 for an invalid filter', async () => {
    const res = await get('?action=DROP%20TABLE');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false });
  });

  it('refuses non-admins with the guard response', async () => {
    const { NextResponse } = await import('next/server');
    mockGuard.mockResolvedValue({
      response: NextResponse.json(
        { success: false, error: 'Forbidden' },
        { status: 403 }
      ),
    });
    const res = await get();
    expect(res.status).toBe(403);
    expect(mockFindMany).not.toHaveBeenCalled();
  });

  it('500 without details when the database fails', async () => {
    mockFindMany.mockRejectedValue(new Error('connection refused at 10.0.0.5'));
    const res = await get();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/10\.0\.0\.5/);
  });
});
