/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// POST /api/consent/withdraw through the REAL SecurityMiddleware: the body
// must reach the service unchanged (no stripping of quotes or hyphens since
// validateInput was removed) and invalid input must be refused by Zod.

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

const mockAuth = jest.fn(async () => ({ userId: 'user_1' as string | null }));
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

jest.mock('@/lib/auth/dbUser', () => ({
  getDbUserId: async () => 'db-user-1',
}));

const mockWithdraw = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/lib/services/consentService', () => ({
  ConsentService: {
    withdrawConsent: (...args: unknown[]) => mockWithdraw(...args),
  },
}));

const post = async (body: unknown) => {
  const { POST } = await import('@/app/api/consent/withdraw/route');
  return POST(
    new Request('http://localhost/api/consent/withdraw', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'jest',
        accept: '*/*',
        'accept-language': 'pt-BR',
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }) as never
  );
};

describe('POST /api/consent/withdraw', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockResolvedValue({ userId: 'user_1' });
  });

  it('withdraws and keeps the reason exactly as typed', async () => {
    const reason = `Não quero e-mails da "D'Ávila" -- obrigado; descrição ok`;
    const res = await post({ consentType: 'MARKETING_COMMUNICATIONS', reason });
    expect(res.status).toBe(200);
    expect(mockWithdraw).toHaveBeenCalledWith(
      'db-user-1',
      'MARKETING_COMMUNICATIONS',
      reason
    );
  });

  it('uses the default reason when none is sent', async () => {
    await post({ consentType: 'ANALYTICS_TRACKING' });
    expect(mockWithdraw).toHaveBeenCalledWith(
      'db-user-1',
      'ANALYTICS_TRACKING',
      'Usuário retirou consentimento via painel'
    );
  });

  it('400 for an unknown consent type (was passed straight to Prisma)', async () => {
    const res = await post({ consentType: 'EVERYTHING' });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ success: false });
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('400 for PUBLIC_PROFILE: that consent is withdrawn by unpublishing the profile', async () => {
    const res = await post({ consentType: 'PUBLIC_PROFILE' });
    expect(res.status).toBe(400);
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('400 for extra fields and for a body that is not JSON', async () => {
    expect(
      (await post({ consentType: 'PROFILING', userId: 'someone-else' })).status
    ).toBe(400);
    expect((await post('not json')).status).toBe(400);
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('401 when not signed in', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const res = await post({ consentType: 'PROFILING' });
    expect(res.status).toBe(401);
    expect(mockWithdraw).not.toHaveBeenCalled();
  });
});
