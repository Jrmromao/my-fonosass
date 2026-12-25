/**
 * @jest-environment node
 */
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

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
      // Records where the short domain rewrites to.
      rewrite: (url: URL) => ({
        status: 200,
        headers: new Headers({ 'x-middleware-rewrite': url.toString() }),
      }),
    },
  };
});

// next/server is a stub in jest.config.js: a plain object with the fields
// the middleware reads stands in for NextRequest.
const visit = (
  path: string,
  { host, method = 'GET' }: { host?: string; method?: string } = {}
) => {
  const url = new URL(path, `http://${host ?? 'localhost:3000'}`);
  const req = {
    url: url.toString(),
    method,
    nextUrl: url,
    headers: new Headers({ host: url.host }),
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- after jest.mock
  const middleware = require('@/middleware').default as (
    r: typeof req
  ) => Promise<unknown> | Response;
  return middleware(req) as Promise<MiddlewareResult> | MiddlewareResult;
};

type MiddlewareResult = {
  status: number;
  headers: Headers;
  text?: () => Promise<string>;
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

describe('short domain (docs/specs/encurtador-perfil, R2, D2, D8)', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_SHORT_DOMAIN = 'almq.link';
  });
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
  });

  it('should rewrite /@<handle> to the Node route, with the query, without Clerk', async () => {
    const res = await visit('/@ana.souza?utm_source=instagram', {
      host: 'almq.link',
    });
    expect(res.headers.get('x-middleware-rewrite')).toBe(
      'http://almq.link/s/ana.souza?utm_source=instagram'
    );
    expect(mockAuth).not.toHaveBeenCalled();
    expect(mockProtect).not.toHaveBeenCalled();
  });

  it('should recognise the host in any case and with a port', async () => {
    const res = await visit('/@talkfono', { host: 'ALMQ.link:443' });
    expect(res.headers.get('x-middleware-rewrite')).toContain('/s/talkfono');
  });

  it.each([
    '/',
    '/ana.souza', // no "@"
    '/@ana.souza/extra',
    '/@',
    '/api/painel/perfil-publico',
    '/painel',
    '/s/ana.souza',
    '/sitemap.xml',
    '/entrar',
  ])('should answer 404 for %s, noindex and no-store', async (path) => {
    const res = await visit(path, { host: 'almq.link' });
    expect(res.status).toBe(404);
    expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(mockProtect).not.toHaveBeenCalled();
  });

  it('should serve a robots.txt that disallows everything', async () => {
    const res = (await visit('/robots.txt', { host: 'almq.link' })) as Response;
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('User-agent: *\nDisallow: /\n');
  });

  it('should refuse other methods with 405', async () => {
    const res = await visit('/@ana.souza', {
      host: 'almq.link',
      method: 'POST',
    });
    expect(res.status).toBe(405);
  });

  it('should leave the main domain unchanged: /@ goes through Clerk, robots and sitemap skip it', async () => {
    const page = await visit('/@ana.souza');
    expect(page.headers.get('x-middleware-rewrite')).toBeNull();
    expect(page.headers.get('content-security-policy')).toBeTruthy();
    for (const path of ['/robots.txt', '/sitemap.xml']) {
      const res = await visit(path);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-security-policy')).toBeNull();
    }
    expect(mockProtect).not.toHaveBeenCalled();
  });

  it('should treat the short host as an ordinary host when no short domain is configured', async () => {
    delete process.env.NEXT_PUBLIC_SHORT_DOMAIN;
    const res = await visit('/@ana.souza', { host: 'almq.link' });
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
  });
});
