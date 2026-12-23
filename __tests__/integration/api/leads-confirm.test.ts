import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Link do e-mail de confirmação (app/api/leads/confirm/route.ts): confirma o
// pendente e redireciona para a página de status em todos os cenários.

jest.mock('next/server', () => {
  class MockNextResponse extends Response {
    static redirect(url: URL | string, status = 307) {
      return new Response(null, {
        status,
        headers: { location: url.toString() },
      });
    }
  }
  return { NextResponse: MockNextResponse };
});

const TOKEN = 'b'.repeat(48);
const PENDING = {
  token: TOKEN,
  email: 'ana@example.com',
  source: 'roleta',
  phoneme: 's',
  createdAt: '2026-12-23T10:00:00.000Z',
};

const mockGetPending = jest.fn(
  async (_token: string): Promise<unknown> => PENDING
);
const mockConfirm = jest.fn(async (_pending: unknown) => ({ added: true }));
const mockDeletePending = jest.fn(async (_token: string) => undefined);
const mockExpired = jest.fn((_pending: unknown) => false);
jest.mock('@/lib/leads/leadStore', () => ({
  LEAD_TOKEN_PATTERN: /^[a-f0-9]{48}$/,
  getPendingLead: (token: string) => mockGetPending(token),
  confirmLead: (pending: unknown) => mockConfirm(pending),
  deletePendingLead: (token: string) => mockDeletePending(token),
  isPendingLeadExpired: (pending: unknown) => mockExpired(pending),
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

const get = async (query: string) => {
  const { GET } = await import('@/app/api/leads/confirm/route');
  return GET(
    new Request(`http://localhost/api/leads/confirm${query}`) as never
  );
};

const statusFrom = (res: Response) =>
  new URL(res.headers.get('location') ?? '').searchParams.get('status');

describe('GET /api/leads/confirm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPending.mockResolvedValue(PENDING);
    mockConfirm.mockResolvedValue({ added: true });
    mockDeletePending.mockResolvedValue(undefined);
    mockExpired.mockReturnValue(false);
  });

  it('confirms a valid pending lead and redirects to status=ok', async () => {
    const res = await get(`?token=${TOKEN}`);
    expect(res.status).toBe(303);
    expect(statusFrom(res)).toBe('ok');
    expect(mockConfirm).toHaveBeenCalledWith(PENDING);
    expect(mockDeletePending).not.toHaveBeenCalled();
  });

  it('rejects a malformed token without touching the store', async () => {
    const res = await get('?token=short');
    expect(res.status).toBe(303);
    expect(statusFrom(res)).toBe('invalido');
    expect(mockGetPending).not.toHaveBeenCalled();
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it('redirects to status=invalido when the token is unknown or already used', async () => {
    mockGetPending.mockResolvedValue(null);
    const res = await get(`?token=${TOKEN}`);
    expect(statusFrom(res)).toBe('invalido');
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it('deletes an expired pending lead and redirects to status=expirado', async () => {
    mockExpired.mockReturnValue(true);
    const res = await get(`?token=${TOKEN}`);
    expect(statusFrom(res)).toBe('expirado');
    expect(mockDeletePending).toHaveBeenCalledWith(TOKEN);
    expect(mockConfirm).not.toHaveBeenCalled();
  });

  it('redirects to status=erro and logs without personal data on failure', async () => {
    mockConfirm.mockRejectedValue(new Error('S3 down'));
    const res = await get(`?token=${TOKEN}`);
    expect(statusFrom(res)).toBe('erro');
    expect(mockLogError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(mockLogError.mock.calls[0]);
    expect(logged).not.toMatch(/ana@example\.com/);
  });
});
