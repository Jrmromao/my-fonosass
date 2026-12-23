/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// GET /api/health: public callers get only the status. Server internals
// (memory, uptime, version, configured providers, raw DB errors) are for
// admins only.

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), {
        ...init,
        headers: { 'content-type': 'application/json', ...init?.headers },
      });
    }
  }
  return { NextResponse, NextRequest: Request };
});

const mockLimit = jest.fn<() => Promise<{ success: boolean }>>();
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: { general: { checkAsync: () => mockLimit() } },
}));

const mockQuery = jest.fn<() => Promise<unknown>>();
jest.mock('@/app/db', () => ({
  prisma: { $queryRaw: () => mockQuery() },
}));

const mockGuard = jest.fn<() => Promise<unknown>>();
jest.mock('@/lib/activities/approval', () => ({
  guardAdmin: () => mockGuard(),
}));

jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));

const get = async () => {
  const { GET } = await import('@/app/api/health/route');
  return GET(new Request('http://localhost/api/health') as never);
};

const SECRET_RE = /memory|uptime|version|environment|checks|Clerk|Stripe|S3/i;

describe('GET /api/health', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLimit.mockResolvedValue({ success: true });
    mockQuery.mockResolvedValue([{ '?column?': 1 }]);
    mockGuard.mockResolvedValue(new Response(null, { status: 401 })); // not admin
  });

  it('should return only status and timestamp to anonymous callers', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['status', 'timestamp']);
    expect(body.status).toBe('healthy');
    expect(JSON.stringify(body)).not.toMatch(SECRET_RE);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('should answer 503 without error details when the database is down', async () => {
    mockQuery.mockRejectedValue(
      new Error('connect ECONNREFUSED db.internal:5432 password=hunter2')
    );
    const res = await get();
    expect(res.status).toBe(503);
    const text = JSON.stringify(await res.json());
    expect(text).toContain('unhealthy');
    expect(text).not.toMatch(/ECONNREFUSED|hunter2|db\.internal/);
  });

  it('should answer 429 when rate limited and not touch the database', async () => {
    mockLimit.mockResolvedValue({ success: false });
    const res = await get();
    expect(res.status).toBe(429);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('should return the full report to an admin', async () => {
    mockGuard.mockResolvedValue(null);
    const res = await get();
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual(
      expect.objectContaining({
        status: expect.any(String),
        memory: expect.any(Object),
        uptime: expect.any(Number),
        checks: expect.objectContaining({ database: expect.any(Object) }),
      })
    );
  });

  it('should keep raw errors out of the admin report too', async () => {
    mockGuard.mockResolvedValue(null);
    mockQuery.mockRejectedValue(new Error('password=hunter2'));
    const res = await get();
    expect(res.status).toBe(503);
    expect(JSON.stringify(await res.json())).not.toContain('hunter2');
  });
});
