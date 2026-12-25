import { profilePath } from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import {
  clickSource,
  isLikelyBot,
  isShortDomainHost,
} from '@/lib/public-profile/shortLink';
import {
  isHandleLinkLive,
  recordHandleClick,
} from '@/lib/public-profile/shortLinkService';
import { logger } from '@/lib/logger';
import { rateLimiters } from '@/lib/security/rateLimiter';
import { after, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Params = { params: Promise<{ slug: string }> };

const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

function notFound(): Response {
  return new Response('Não encontrado.', {
    status: 404,
    headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

function decodeSlug(raw: string): string | null {
  try {
    return decodeURIComponent(raw).toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Short link (docs/specs/encurtador-perfil, R1-R3): the middleware rewrites
 * https://<short domain>/@<handle> here. 302 to the page on the main site
 * (query kept, destination built only from the handle), uniform 404 for
 * anything not public. The click is counted after the response went out.
 */
async function redirect(
  request: NextRequest,
  { params }: Params,
  count: boolean
): Promise<Response> {
  // The rewrite only happens on the short domain; any other host is a 404.
  if (!isShortDomainHost(request.headers.get('host'))) return notFound();
  const handle = decodeSlug((await params).slug);
  if (!handle) return notFound();

  let live: boolean;
  try {
    live = await isHandleLinkLive(handle);
  } catch (error) {
    logger.error('short-link', 'Failed to resolve a short link', error, {
      handle,
    });
    return new Response(null, { status: 503, headers: HEADERS });
  }
  if (!live) return notFound();

  const url = new URL(request.url);
  if (count && !isLikelyBot(request.headers.get('user-agent'))) {
    const source = clickSource(
      url.searchParams.get('utm_source'),
      request.headers.get('referer')
    );
    after(async () => {
      try {
        const limit = await rateLimiters.shortLinkClick.checkAsync(request);
        if (limit.success) await recordHandleClick(handle, source);
      } catch (error) {
        logger.warn('short-link', 'Click not counted', {
          handle,
          reason: error instanceof Error ? error.name : 'unknown',
        });
      }
    });
  }

  return new Response(null, {
    status: 302,
    headers: {
      ...HEADERS,
      Location: `${SITE_URL}${profilePath(handle)}${url.search}`,
    },
  });
}

export function GET(request: NextRequest, context: Params) {
  return redirect(request, context, true);
}

/** Same answer as GET, never counted (R3). */
export function HEAD(request: NextRequest, context: Params) {
  return redirect(request, context, false);
}

function methodNotAllowed(): Response {
  return new Response(null, {
    status: 405,
    headers: { ...HEADERS, Allow: 'GET, HEAD' },
  });
}

export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
