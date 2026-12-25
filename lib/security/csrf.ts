import { createHash, randomBytes } from 'crypto';
import { NextRequest } from 'next/server';
import { safeEqual } from './safeCompare';
import { logger } from '@/lib/logger';

const DEV_FALLBACK_SECRET = 'dev-only-csrf-secret-not-for-deployments';
const TOKEN_MAX_AGE_MS = 60 * 60 * 1000;
// Clock skew between serverless instances.
const MAX_FUTURE_SKEW_MS = 60 * 1000;

/**
 * Signing secret. Deployed environments (VERCEL_ENV production or preview)
 * must set CSRF_SECRET_KEY: without it the code would sign with a secret
 * anyone can read in this file, so tokens could be forged. Read lazily, not
 * at module load, so `next build` (which runs without secrets in CI) works.
 */
export function getCsrfSecret(): string {
  const secret = process.env.CSRF_SECRET_KEY;
  if (secret && secret.length >= 32) return secret;

  const env = process.env.VERCEL_ENV;
  // Fail closed in any production runtime, not only on Vercel (OWASP
  // 2026-12-25, L3).
  if (
    process.env.NODE_ENV === 'production' ||
    env === 'production' ||
    env === 'preview'
  ) {
    throw new Error(
      secret
        ? 'CSRF_SECRET_KEY is too short (min 32 characters)'
        : 'CSRF_SECRET_KEY is not set'
    );
  }
  return DEV_FALLBACK_SECRET;
}

function sign(data: string): string {
  return createHash('sha256')
    .update(data + getCsrfSecret())
    .digest('hex');
}

// CSRF token generation and validation
export class CSRFProtection {
  private static readonly TOKEN_LENGTH = 32;

  /**
   * Signed token: base64("random:timestamp:signature"). Throws when the
   * secret is missing in a deployed environment; there is no unsigned
   * fallback (it would never validate anyway, and hid the problem).
   */
  static generateToken(): string {
    const randomValue = randomBytes(this.TOKEN_LENGTH);
    const timestamp = Date.now().toString();
    const data = `${randomValue.toString('hex')}:${timestamp}`;
    return Buffer.from(`${data}:${sign(data)}`).toString('base64');
  }

  static validateToken(token: string): boolean {
    try {
      const decoded = Buffer.from(token, 'base64').toString('utf-8');
      const parts = decoded.split(':');

      if (parts.length !== 3) {
        return false;
      }

      const [randomValue, timestamp, signature] = parts;

      // Not older than an hour, not from the future. A non-numeric timestamp
      // used to give NaN, which passed the age check.
      const issuedAt = Number(timestamp);
      if (!/^\d+$/.test(timestamp) || !Number.isFinite(issuedAt)) return false;
      const tokenAge = Date.now() - issuedAt;
      if (tokenAge > TOKEN_MAX_AGE_MS || tokenAge < -MAX_FUTURE_SKEW_MS) {
        return false;
      }

      // Constant-time: a plain === leaks how many leading characters match.
      return safeEqual(signature, sign(`${randomValue}:${timestamp}`));
    } catch (error) {
      // Fail closed (also when the secret is missing in a deployment).
      logger.error('csrf', 'CSRF token validation error', error);
      return false;
    }
  }

  static getTokenFromRequest(request: NextRequest): string | null {
    // Try to get token from header first
    const headerToken = request.headers.get('x-csrf-token');
    if (headerToken) {
      return headerToken;
    }

    // Try to get token from form data
    const contentType = request.headers.get('content-type');
    if (contentType?.includes('application/x-www-form-urlencoded')) {
      // This would need to be handled in the route handler
      return null;
    }

    return null;
  }
}

// Middleware helper for CSRF protection
export const validateCSRF = (request: NextRequest): boolean => {
  const token = CSRFProtection.getTokenFromRequest(request);
  if (!token) {
    return false;
  }

  return CSRFProtection.validateToken(token);
};
