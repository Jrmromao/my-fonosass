import {
  buildContentSecurityPolicy,
  buildReportOnlyContentSecurityPolicy,
  generateNonce,
} from '@/lib/security/csp';
import { isCrossSiteMutation } from '@/lib/security/origin';
import { isShortDomainHost } from '@/lib/public-profile/shortLink';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from 'next/server';

// Auth pages (Portuguese URLs; /sign-in and /sign-up redirect here).
const SIGN_IN_URL = '/entrar';
const SIGN_UP_URL = '/cadastro';

const isAuthPage = createRouteMatcher(['/entrar(.*)', '/cadastro(.*)']);

// Where a signed-in user lands when they open an auth page. Honors Clerk's
// redirect_url only when it points at this site (no open redirect).
function signedInDestination(req: NextRequest): URL {
  const fallback = new URL('/painel', req.url);
  const raw = req.nextUrl.searchParams.get('redirect_url');
  if (!raw) return fallback;
  try {
    const target = new URL(raw, req.url);
    if (target.origin !== req.nextUrl.origin) return fallback;
    if (/^\/(entrar|cadastro|sign-in|sign-up)(\/|$)/.test(target.pathname))
      return fallback;
    return target;
  } catch {
    return fallback;
  }
}

const isProtectedRoute = createRouteMatcher([
  '/painel(.*)',
  // Old path: next.config.js redirects it to /painel first; still protected
  // here in case a redirect is ever missing.
  '/dashboard(.*)',
  '/data-rights(.*)',
  '/consent-dashboard(.*)',
]);

// Rendered per request, with a CSP nonce (see lib/security/csp.ts).
const isNonceArea = createRouteMatcher([
  '/painel(.*)',
  '/data-rights(.*)',
  '/consent-dashboard(.*)',
]);

const isProtectedAPIRoute = createRouteMatcher([
  '/api/ai(.*)',
  '/api/user(.*)',
  '/api/user-data(.*)',
  '/api/cache(.*)',
  '/api/activities/generate',
  // Subscriber panel API (perfil público). Each handler also checks the
  // subscription; this is a second layer.
  '/api/painel(.*)',
  // Admin API. Each handler also enforces role === ADMIN; this is a second
  // layer.
  '/api/admin(.*)',
]);

/** Keep in step with the X-Frame-Options rule in next.config.js. */
const FRAMED_PREVIEW = /^\/previa\/(perfil|(clinica|kit)\/[a-z0-9]+)$/i;

const clerk = clerkMiddleware(
  async (auth, req) => {
    if (
      isCrossSiteMutation({
        method: req.method,
        pathname: req.nextUrl.pathname,
        origin: req.headers.get('origin'),
        host: req.headers.get('host'),
      })
    ) {
      return NextResponse.json(
        { error: 'Cross-site request refused' },
        { status: 403 }
      );
    }

    // Signed-in users never see the auth pages.
    if (isAuthPage(req)) {
      const { userId } = await auth();
      if (userId) return NextResponse.redirect(signedInDestination(req));
    }

    // Protect dashboard and profile routes. (The token-based public review
    // page is gone: every /painel route requires sign-in.)
    if (isProtectedRoute(req)) {
      await auth.protect();
    }

    // Protect specific API routes
    if (isProtectedAPIRoute(req)) {
      await auth.protect();
    }

    // Signed-in areas get a per-request nonce (the routes render per request);
    // public pages stay prerendered and cached, so they get the static policy.
    if (isNonceArea(req)) {
      const nonce = generateNonce();
      const csp = buildContentSecurityPolicy(nonce);

      // On the REQUEST headers so Next.js stamps the nonce on its own scripts;
      // on the RESPONSE so the browser enforces it.
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set('x-nonce', nonce);
      requestHeaders.set('content-security-policy', csp);

      const response = NextResponse.next({
        request: { headers: requestHeaders },
      });
      response.headers.set('content-security-policy', csp);
      response.headers.set(
        'content-security-policy-report-only',
        buildReportOnlyContentSecurityPolicy(nonce)
      );
      return response;
    }

    const response = NextResponse.next();
    const policy = buildContentSecurityPolicy();
    response.headers.set(
      'content-security-policy',
      // The panel frames the owner's own preview; nothing else may be framed.
      FRAMED_PREVIEW.test(req.nextUrl.pathname)
        ? policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'")
        : policy
    );
    response.headers.set(
      'content-security-policy-report-only',
      buildReportOnlyContentSecurityPolicy()
    );
    return response;
  },
  // auth.protect() sends signed-out users here (instead of the env vars).
  { signInUrl: SIGN_IN_URL, signUpUrl: SIGN_UP_URL }
);

const SHORT_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

/**
 * The short domain (docs/specs/encurtador-perfil, D2, D8) only knows
 * /@<handle> (rewritten to the Node route /s/<handle>, which resolves and
 * counts) and /robots.txt. Everything else is 404: no site pages, API,
 * sitemap or Clerk session there.
 */
function shortDomainResponse(req: NextRequest): Response {
  const { pathname, search } = req.nextUrl;
  const readOnly = req.method === 'GET' || req.method === 'HEAD';
  if (pathname === '/robots.txt') {
    if (!readOnly)
      return new Response(null, {
        status: 405,
        headers: { ...SHORT_HEADERS, Allow: 'GET, HEAD' },
      });
    return new Response('User-agent: *\nDisallow: /\n', {
      headers: {
        ...SHORT_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  }
  // One segment after "@" (browsers may send it as %40).
  const match = /^\/(?:@|%40)([^/]+)$/i.exec(pathname);
  if (!match) {
    return new Response('Não encontrado.', {
      status: 404,
      headers: {
        ...SHORT_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  }
  if (!readOnly) {
    return new Response(null, {
      status: 405,
      headers: { ...SHORT_HEADERS, Allow: 'GET, HEAD' },
    });
  }
  return NextResponse.rewrite(new URL(`/s/${match[1]}${search}`, req.url));
}

// Checked before Clerk runs: inside clerkMiddleware the session work would
// already have happened (D2).
export default function middleware(req: NextRequest, event: NextFetchEvent) {
  if (isShortDomainHost(req.headers.get('host'))) {
    return shortDomainResponse(req);
  }
  // Excluded from the matcher before the short domain existed: keep them
  // exactly as they were on the main domain (no Clerk, no CSP headers).
  if (CONTROL_FILES.has(req.nextUrl.pathname)) return NextResponse.next();
  return clerk(req, event);
}

const CONTROL_FILES = new Set(['/robots.txt', '/sitemap.xml']);

export const config = {
  // All paths except Next.js static files. robots.txt and sitemap.xml go
  // through too, so the short domain can answer them; on the main domain the
  // middleware lets them pass unchanged.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
