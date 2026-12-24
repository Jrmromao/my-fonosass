import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Exportação de e-mails capturados (app/api/admin/leads/route.ts):
// exige admin, valida a data, registra auditoria e devolve JSON ou CSV.

jest.mock('next/server', () => {
  class MockNextResponse extends Response {
    static json(
      data: unknown,
      init?: { status?: number; headers?: HeadersInit }
    ) {
      return new Response(JSON.stringify(data), {
        status: init?.status ?? 200,
        headers: init?.headers,
      });
    }
  }
  return { NextResponse: MockNextResponse };
});

const mockGuard = jest.fn(async () => ({ dbUserId: 'admin-1' }) as unknown);
jest.mock('@/lib/activities/approval', () => ({
  guardAdminActor: () => mockGuard(),
}));

const mockAudit = jest.fn(async (_input: unknown) => true);
jest.mock('@/lib/audit/audit', () => ({
  AuditAction: { LEADS_READ: 'admin.leads.read' },
  recordAudit: (input: unknown) => mockAudit(input),
}));

const mockGetLeads = jest.fn(
  async (_date: string): Promise<Record<string, string>[]> => []
);
jest.mock('@/lib/leads/leadStore', () => ({
  getLeadsForDate: (date: string) => mockGetLeads(date),
  leadsToCsv: () =>
    'email,source,phoneme,date\nana@example.com,roleta,s,2026-12-23\n',
}));

const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: {
    error: (...args: unknown[]) => mockLogError(...args),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const get = async (query = '') => {
  const { GET } = await import('@/app/api/admin/leads/route');
  return GET(new Request(`http://localhost/api/admin/leads${query}`) as never);
};

describe('GET /api/admin/leads', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGuard.mockResolvedValue({ dbUserId: 'admin-1' });
    mockAudit.mockResolvedValue(true);
    mockGetLeads.mockResolvedValue([
      {
        email: 'ana@example.com',
        source: 'roleta',
        phoneme: 's',
        date: '2026-12-23T10:00:00.000Z',
      },
    ]);
  });

  it('returns the leads for a date as JSON for admins', async () => {
    const res = await get('?date=2026-12-23');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      success: boolean;
      data: { date: string; total: number; leads: unknown[] };
    };
    expect(body.success).toBe(true);
    expect(body.data.date).toBe('2026-12-23');
    expect(body.data.total).toBe(1);
    expect(mockGetLeads).toHaveBeenCalledWith('2026-12-23');
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'admin.leads.read' })
    );
  });

  it('returns CSV when format=csv', async () => {
    const res = await get('?date=2026-12-23&format=csv');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/csv');
    expect(await res.text()).toContain('ana@example.com,roleta,s');
  });

  it('rejects an invalid date with 400', async () => {
    const res = await get('?date=23-12-2026');
    expect(res.status).toBe(400);
    expect(mockGetLeads).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('returns the guard response when the caller is not an admin', async () => {
    mockGuard.mockResolvedValue({
      response: new Response(JSON.stringify({ success: false }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }),
    });
    const res = await get();
    expect(res.status).toBe(403);
    expect(mockGetLeads).not.toHaveBeenCalled();
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('answers 503 when the audit trail is unavailable', async () => {
    mockAudit.mockResolvedValue(false);
    const res = await get('?date=2026-12-23');
    expect(res.status).toBe(503);
    expect(mockGetLeads).not.toHaveBeenCalled();
  });
});
