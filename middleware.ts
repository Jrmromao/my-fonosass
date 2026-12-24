import {
  buildContentSecurityPolicy,
  buildReportOnlyContentSecurityPolicy,
  generateNonce,
} from '@/lib/security/csp';
import { isCrossSiteMutation } from '@/lib/security/origin';
import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse, type NextRequest } from 'next/server';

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

export default clerkMiddleware(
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
    response.headers.set(
      'content-security-policy',
      buildContentSecurityPolicy()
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

export const config = {
  // Match all paths except static files
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)',
  ],
};
