import { apiError } from '@/lib/api/response';
import { rateLimiters } from '@/lib/security/rateLimiter';
import type { NextRequest, NextResponse } from 'next/server';

/**
 * Rate limit for the public resource endpoints (view / download / file).
 * They accept anonymous callers, write a row per call and, for /file, render
 * a PDF, so an unlimited client could fill the tables and burn CPU.
 *
 * Returns the 429 response to send, or null when the call may proceed.
 */
export async function limitResourceRequest(
  request: NextRequest,
  kind: 'view' | 'download'
): Promise<NextResponse | null> {
  const limiter =
    kind === 'download' ? rateLimiters.resourceDownload : rateLimiters.general;
  const result = await limiter.checkAsync(request);
  if (result.success) return null;

  const retryAfter = Math.max(
    1,
    Math.ceil((result.resetTime - Date.now()) / 1000)
  );
  return apiError('Muitas tentativas. Tente novamente mais tarde.', 429, {
    noStore: true,
    headers: { 'Retry-After': String(retryAfter) },
  });
}
