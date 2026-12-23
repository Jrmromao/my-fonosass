/**
 * @jest-environment node
 */

// lib/security/securityMiddleware.ts: SecurityMiddleware.apply() is the gate
// most mutating API routes call first (method, size, rate limit, CSRF, auth,
// input sanitizing). Collaborators are mocked so each check is driven alone.

jest.mock('next/server', () => {
  class NextResponse extends Response {
    static json(data: unknown, init?: ResponseInit) {
      return new NextResponse(JSON.stringify(data), {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers as object),
        },
      });
    }
  }
  return { NextResponse, NextRequest: Request };
});

const mockAuth = jest.fn();
jest.mock('@clerk/nextjs/server', () => ({ auth: () => mockAuth() }));

const mockCsrf = jest.fn();
jest.mock('@/lib/security/csrf', () => ({
  validateCSRF: (req: unknown) => mockCsrf(req),
}));

const mockRate = jest.fn();
jest.mock('@/lib/security/rateLimiter', () => ({
  rateLimiters: new Proxy(
    {},
    {
      get: () => ({
        checkAsync: (req: unknown) => mockRate(req),
        config: { maxRequests: 100 },
      }),
    }
  ),
}));

const mockLogError = jest.fn();
jest.mock('@/lib/monitoring/errorTracker', () => ({
  ErrorTracker: {
    logError: (...a: unknown[]) => mockLogError(...a),
    logAPIError: (...a: unknown[]) => mockLogError(...a),
  },
  AuthenticationError: class AuthenticationError extends Error {},
}));
jest.mock('@/lib/monitoring/performanceMonitor', () => ({
  PerformanceMonitor: { startRequest: () => 'req-1' },
}));

import {
  SecurityMiddleware,
  withSecurity,
} from '@/lib/security/securityMiddleware';
import { NextResponse } from 'next/server';

const BROWSER_HEADERS = {
  'user-agent': 'jest',
  accept: '*/*',
  'accept-language': 'pt-BR',
};

const request = (
  method = 'POST',
  body?: unknown,
  headers: Record<string, string> = {}
) =>
  new Request('http://localhost/api/x', {
    method,
    headers: {
      'content-type': 'application/json',
      ...BROWSER_HEADERS,
      ...headers,
    },
    body:
      body === undefined
        ? undefined
        : typeof body === 'string'
          ? body
          : JSON.stringify(body),
  }) as never;

const bodyOf = async (res: Response | undefined) =>
  res ? ((await res.json()) as Record<string, unknown>) : null;

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.mockResolvedValue({ userId: 'user_1' });
  mockCsrf.mockReturnValue(true);
  mockRate.mockResolvedValue({
    success: true,
    remaining: 99,
    resetTime: Date.now() + 60_000,
    totalHits: 1,
  });
});

describe('SecurityMiddleware.apply', () => {
  it('passes with no config and returns a start time', async () => {
    const result = await SecurityMiddleware.apply(request('GET'));
    expect(result.success).toBe(true);
    expect(typeof result.startTime).toBe('number');
  });

  it('405 for a method that is not allowed', async () => {
    const result = await SecurityMiddleware.apply(request('DELETE'), {
      allowedMethods: ['GET', 'POST'],
    });
    expect(result.success).toBe(false);
    expect(result.response?.status).toBe(405);
  });

  it('413 when content-length is over the limit', async () => {
    const result = await SecurityMiddleware.apply(
      request('POST', { a: 1 }, { 'content-length': '5000' }),
      { maxBodySize: 1000 }
    );
    expect(result.response?.status).toBe(413);
  });

  it('429 with Retry-After when rate limited', async () => {
    mockRate.mockResolvedValue({
      success: false,
      remaining: 0,
      resetTime: Date.now() + 30_000,
      totalHits: 101,
    });
    const result = await SecurityMiddleware.apply(request(), {
      rateLimitType: 'general',
    });
    expect(result.response?.status).toBe(429);
    expect(Number(result.response?.headers.get('Retry-After'))).toBeGreaterThan(
      0
    );
    expect(result.response?.headers.get('X-RateLimit-Limit')).toBe('100');
  });

  it('403 for a mutating request without a valid CSRF token', async () => {
    mockCsrf.mockReturnValue(false);
    const result = await SecurityMiddleware.apply(request('POST', {}), {
      requireCSRF: true,
    });
    expect(result.response?.status).toBe(403);
    expect(await bodyOf(result.response)).toMatchObject({
      error: 'CSRF token validation failed',
    });
  });

  it('does not ask GET requests for a CSRF token', async () => {
    mockCsrf.mockReturnValue(false);
    const result = await SecurityMiddleware.apply(request('GET'), {
      requireCSRF: true,
    });
    expect(result.success).toBe(true);
    expect(mockCsrf).not.toHaveBeenCalled();
  });

  it('401 when auth is required and there is no user', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const result = await SecurityMiddleware.apply(request(), {
      requireAuth: true,
    });
    expect(result.response?.status).toBe(401);
    expect(mockLogError).toHaveBeenCalled();
  });

  it('401 when the auth provider throws', async () => {
    mockAuth.mockRejectedValue(new Error('clerk down'));
    const result = await SecurityMiddleware.apply(request(), {
      requireAuth: true,
    });
    expect(result.response?.status).toBe(401);
  });

  it('returns the userId when authenticated', async () => {
    const result = await SecurityMiddleware.apply(request(), {
      requireAuth: true,
    });
    expect(result).toMatchObject({ success: true, userId: 'user_1' });
  });

  it('runs checks in order: rate limit before CSRF before auth', async () => {
    mockRate.mockResolvedValue({
      success: false,
      remaining: 0,
      resetTime: Date.now(),
      totalHits: 1,
    });
    mockCsrf.mockReturnValue(false);
    mockAuth.mockResolvedValue({ userId: null });
    const result = await SecurityMiddleware.apply(request(), {
      rateLimitType: 'general',
      requireCSRF: true,
      requireAuth: true,
    });
    expect(result.response?.status).toBe(429);
    expect(mockCsrf).not.toHaveBeenCalled();
    expect(mockAuth).not.toHaveBeenCalled();
  });

  describe('validateInput', () => {
    it('sanitizes the body and the route can still read it', async () => {
      const req = request('POST', {
        fullName: 'Ana-Maria <b>Souza</b>',
        tags: ['fonema-r'],
      });
      const result = await SecurityMiddleware.apply(req, {
        validateInput: true,
      });
      expect(result.success).toBe(true);
      // Routes call request.json() after apply(): it must be readable, and
      // hyphens and arrays must survive (regressions in InputValidator).
      expect(await (req as Request).json()).toEqual({
        fullName: 'Ana-Maria bSouza/b',
        tags: ['fonema-r'],
      });
    });

    it('400 for a body that is not JSON', async () => {
      const result = await SecurityMiddleware.apply(
        request('POST', 'not json'),
        {
          validateInput: true,
        }
      );
      expect(result.response?.status).toBe(400);
    });

    it('skips GET requests', async () => {
      const result = await SecurityMiddleware.apply(request('GET'), {
        validateInput: true,
      });
      expect(result.success).toBe(true);
    });
  });

  it('500 (and logs) when a check throws unexpectedly', async () => {
    mockRate.mockRejectedValue(new Error('boom'));
    const result = await SecurityMiddleware.apply(request(), {
      rateLimitType: 'general',
    });
    expect(result.response?.status).toBe(500);
    expect(mockLogError).toHaveBeenCalled();
  });
});

describe('SecurityMiddleware.validateSecurityHeaders', () => {
  it('reports missing browser headers', () => {
    const bare = new Request('http://localhost/api/x') as never;
    expect(SecurityMiddleware.validateSecurityHeaders(bare)).toEqual({
      valid: false,
      missing: ['user-agent', 'accept', 'accept-language'],
    });
  });

  it('logs spoofing headers but not the proxy x-forwarded-host', () => {
    SecurityMiddleware.validateSecurityHeaders(
      request('GET', undefined, {
        'x-forwarded-host': 'www.almanaquedafala.com.br',
      })
    );
    expect(mockLogError).not.toHaveBeenCalled();

    SecurityMiddleware.validateSecurityHeaders(
      request('GET', undefined, { 'x-originating-ip': '1.2.3.4' })
    );
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });
});

describe('SecurityMiddleware responses', () => {
  it('createSecureResponse adds the security headers', async () => {
    const res = SecurityMiddleware.createSecureResponse({ ok: 1 }, 201, {
      'X-Extra': 'y',
    });
    expect(res.status).toBe(201);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('X-Extra')).toBe('y');
    expect(await res.json()).toEqual({ ok: 1 });
  });

  it('createErrorResponse wraps the message with a timestamp', async () => {
    const res = SecurityMiddleware.createErrorResponse('Nope', 404);
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string; timestamp: string };
    expect(body.error).toBe('Nope');
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });
});

describe('withSecurity', () => {
  it('returns the guard response without calling the handler', async () => {
    mockAuth.mockResolvedValue({ userId: null });
    const handler = jest.fn();
    const res = await withSecurity({ requireAuth: true })(handler as never)(
      request()
    );
    expect(res.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it('calls the handler and adds X-Response-Time', async () => {
    const res = await withSecurity()(async () => new NextResponse('ok'))(
      request()
    );
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('X-Response-Time')).toMatch(/^\d+ms$/);
  });

  it('turns a handler crash into a 500 without leaking the error', async () => {
    const res = await withSecurity()(async () => {
      throw new Error('database password is hunter2');
    })(request());
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toMatch(/hunter2/);
  });
});
