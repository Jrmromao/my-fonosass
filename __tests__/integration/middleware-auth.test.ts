/**
 * @jest-environment node
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

// Regression: /painel/exercises/review/[id] used to be public, guarded
// only by an approvalToken in the query string (Telegram review links).
// That flow was removed; every /painel route must require sign-in.
// Runs the real middleware with Clerk's wrapper stubbed.

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
const mockProtect: AsyncMock = jest.fn();
const mockAuth = Object.assign(
  jest.fn(async () => ({ userId: null })),
  { protect: mockProtect }
);

jest.mock('@clerk/nextjs/server', () => ({
  // Same semantics as Clerk's: patterns are path regexes.
  createRouteMatcher:
    (patterns: string[]) => (req: { nextUrl: { pathname: string } }) =>
      patterns.some((p) => new RegExp(`^${p}$`).test(req.nextUrl.pathname)),
  clerkMiddleware:
    (handler: (auth: unknown, req: unknown) => unknown) => (req: unknown) =>
      handler(mockAuth, req),
}));

// The jest.config.js next/server stub has no NextResponse.next(); the
// middleware only sets headers on what it returns.
jest.mock('next/server', () => {
  const response = (status = 200) => ({ status, headers: new Headers() });
  return {
    NextResponse: {
      next: () => response(),
      json: (_body: unknown, init?: { status?: number }) =>
        response(init?.status),
      redirect: () => response(307),
    },
  };
});

// next/server is a stub in jest.config.js: a plain object with the fields
// the middleware reads stands in for NextRequest.
const visit = (path: string) => {
  const url = new URL(path, 'http://localhost:3000');
  const req = {
    url: url.toString(),
    method: 'GET',
    nextUrl: url,
    headers: new Headers({ host: url.host }),
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- after jest.mock
  const middleware = require('@/middleware').default as (
    r: typeof req
  ) => Promise<unknown>;
  return middleware(req);
};

beforeEach(() => {
  jest.clearAllMocks();
  mockProtect.mockResolvedValue(undefined);
});

describe('middleware sign-in protection', () => {
  it('should require sign-in for the former token review page, even with a token', async () => {
    await visit('/painel/exercises/review/act-1?token=leaked-token');

    expect(mockProtect).toHaveBeenCalledTimes(1);
  });

  it.each([
    '/painel',
    '/painel/biblioteca',
    '/painel/administracao',
    '/painel/resources',
    '/painel/ai',
    // Old English path: redirected by next.config.js, still protected.
    '/dashboard',
    '/dashboard/perfil',
  ])('should require sign-in for %s', async (path) => {
    await visit(path);

    expect(mockProtect).toHaveBeenCalled();
  });

  it('should leave public pages open', async () => {
    await visit('/termos');

    expect(mockProtect).not.toHaveBeenCalled();
  });

  it.each([
    '/api/painel/perfil-publico',
    '/api/painel/perfil-publico/folha-familia',
    '/api/admin/perfil-publico/pp1/moderar',
    '/painel/perfil-publico',
  ])('should require sign-in for %s (perfil público)', async (path) => {
    await visit(path);

    expect(mockProtect).toHaveBeenCalled();
  });

  it.each([
    '/fono/ana-souza',
    '/fonoaudiologia/sc/florianopolis',
    '/api/geo/municipios',
  ])('should leave the public profile page %s open', async (path) => {
    await visit(path);

    expect(mockProtect).not.toHaveBeenCalled();
  });
});
