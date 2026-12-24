/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// POST /api/admin/perfil-publico/[id]/moderar (R9) and GET /api/geo/municipios.

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers as Record<string, string>),
        },
      });
    }
  }
  return { NextResponse, NextRequest: Request };
});

const mockAuth = jest.fn(async () => ({
  userId: 'user_admin' as string | null,
}));
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));
jest.mock('@/lib/security/csrf', () => ({ validateCSRF: () => true }));
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: {
    general: {
      checkAsync: async () => ({
        success: true,
        remaining: 1,
        resetTime: 0,
        totalHits: 1,
      }),
      config: { maxRequests: 100 },
    },
  },
}));
jest.mock('@/lib/monitoring/errorTracker', () => ({
  ErrorTracker: { logError: jest.fn(), logAPIError: jest.fn() },
  AuthenticationError: class extends Error {},
}));
jest.mock('@/lib/monitoring/performanceMonitor', () => ({
  PerformanceMonitor: { startRequest: () => 'r' },
}));
jest.mock('@/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}));
jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

class MockAuthzError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
const mockRequireAdmin = jest.fn(async () => ({
  userId: 'user_admin',
  dbUserId: 'db-admin',
}));
jest.mock('@/lib/activities/approval', () => ({
  AuthzError: MockAuthzError,
  requireAdmin: () => mockRequireAdmin(),
}));
const mockAudit = jest.fn(async (_input: unknown) => true);
jest.mock('@/lib/audit/audit', () => ({
  AuditAction: { PUBLIC_PROFILE_MODERATE: 'admin.public_profile.moderate' },
  recordAudit: (input: unknown) => mockAudit(input),
}));

class MockPublicProfileError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}
const mockSetModeration = jest.fn(async (id: string, blocked: boolean) => ({
  id,
  slug: 'ana-souza',
  uf: 'SC',
  cityIbgeCode: 4205407,
  moderationBlocked: blocked,
  published: false,
}));
jest.mock('@/lib/public-profile/service', () => ({
  PublicProfileError: MockPublicProfileError,
  setModeration: (id: string, blocked: boolean) =>
    mockSetModeration(id, blocked),
}));

const moderate = async (id: string, body: unknown) => {
  const { POST } =
    await import('@/app/api/admin/perfil-publico/[id]/moderar/route');
  return POST(
    new Request(`http://localhost/api/admin/perfil-publico/${id}/moderar`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'jest',
        accept: '*/*',
        'accept-language': 'pt-BR',
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as never,
    { params: Promise.resolve({ id }) }
  );
};

describe('POST /api/admin/perfil-publico/[id]/moderar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED = 'true';
    mockAuth.mockResolvedValue({ userId: 'user_admin' });
    mockRequireAdmin.mockResolvedValue({
      userId: 'user_admin',
      dbUserId: 'db-admin',
    });
  });

  it('should block a profile and record an audit event', async () => {
    const res = await moderate('pp1', { blocked: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      data: { id: 'pp1', moderationBlocked: true, published: false },
    });
    expect(mockSetModeration).toHaveBeenCalledWith('pp1', true);
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.public_profile.moderate',
        actorId: 'db-admin',
        targetId: 'pp1',
        metadata: { blocked: true },
      })
    );
  });

  it('should return 401 when the user is not authenticated', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    expect((await moderate('pp1', { blocked: true })).status).toBe(401);
    expect(mockSetModeration).not.toHaveBeenCalled();
  });

  it('should return 403 for a non-admin', async () => {
    mockRequireAdmin.mockRejectedValueOnce(
      new MockAuthzError(403, 'Insufficient permissions')
    );
    expect((await moderate('pp1', { blocked: true })).status).toBe(403);
    expect(mockSetModeration).not.toHaveBeenCalled();
  });

  it('should return 400 for an invalid body', async () => {
    expect((await moderate('pp1', { blocked: 'sim' })).status).toBe(400);
    expect((await moderate('pp1', 'not json')).status).toBe(400);
    expect(mockSetModeration).not.toHaveBeenCalled();
  });

  it('should return 404 for an unknown profile', async () => {
    mockSetModeration.mockRejectedValueOnce(
      new MockPublicProfileError(404, 'Perfil não encontrado.')
    );
    expect((await moderate('nope', { blocked: false })).status).toBe(404);
  });
});

describe('GET /api/geo/municipios', () => {
  const get = async (query: string) => {
    const { GET } = await import('@/app/api/geo/municipios/route');
    const url = new URL(`http://localhost/api/geo/municipios${query}`);
    return GET(Object.assign(new Request(url), { nextUrl: url }) as never);
  };

  it('should list the cities of a UF and be cacheable', async () => {
    const res = await get('?uf=sc');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('public');
    const body = await res.json();
    expect(body.data).toEqual(
      expect.arrayContaining([{ code: 4205407, name: 'Florianópolis' }])
    );
  });

  it('should return 400 for a missing or unknown UF', async () => {
    expect((await get('')).status).toBe(400);
    expect((await get('?uf=XX')).status).toBe(400);
  });
});
