import type { NextRequest } from 'next/server';

/**
 * Best-effort client IP. On Vercel, `x-vercel-forwarded-for` / `x-real-ip` are
 * set by the platform edge and cannot be spoofed by the client, so they take
 * precedence over the client-appendable `x-forwarded-for`.
 * The value is length-capped and restricted to IP characters before use as a
 * rate-limit key or stored for audit.
 */
export function getClientIp(request: Pick<NextRequest, 'headers'>): string {
  const h = request.headers;
  const forwarded = h.get('x-forwarded-for');
  // Vercel edge headers are only trusted when actually running on Vercel
  // (OWASP 2026-12-25, L4). Elsewhere use x-real-ip (proxy-set) or the
  // rightmost XFF hop (appended by the nearest proxy), never the
  // client-supplied first hop or x-vercel-*.
  const raw = process.env.VERCEL
    ? h.get('x-vercel-forwarded-for') ||
      h.get('x-real-ip') ||
      forwarded?.split(',')[0] ||
      ''
    : h.get('x-real-ip') || forwarded?.split(',').pop() || '';
  const ip = raw.trim().slice(0, 45);
  return /^[0-9a-fA-F:.]+$/.test(ip) ? ip : 'unknown';
}
