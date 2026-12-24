import { logger } from '@/lib/logger';
import { createHmac } from 'node:crypto';

/**
 * Pseudonymize a client IP before storing it (LGPD: an IP is personal data).
 *
 * Used only for anonymous analytics rows that need "same visitor?" but not
 * "which address?": blog likes (one per visitor), blog views, resource
 * views and downloads. NOT for consent records or audit events: there the
 * raw IP is evidence (proof of consent, security investigations).
 *
 * HMAC-SHA256 with a server secret (IP_HASH_SECRET). A bare hash of an IPv4
 * address can be reversed in seconds by trying all 2^32 values; the secret
 * prevents that. Same IP + same secret = same value, so uniqueness checks
 * (blog likes) still work. Rotating the secret makes old values unmatchable.
 *
 * Stored as "h1:" + 32 hex chars. A raw IP can never start with "h", so
 * `isHashedIp` tells the two apart (used by scripts/hash-stored-ips.ts).
 *
 * Fail closed: with no secret in production this returns null (the row is
 * stored without an IP) instead of falling back to the raw address.
 */
const PREFIX = 'h1:';
const DEV_SECRET = 'dev-only-ip-hash-secret-not-for-production';

let warned = false;

export const isHashedIp = (value: string | null | undefined): boolean =>
  !!value && value.startsWith(PREFIX);

export function hashIp(ip: string | null | undefined): string | null {
  if (!ip || ip === 'unknown') return null;

  const secret =
    process.env.IP_HASH_SECRET ||
    (process.env.NODE_ENV === 'production' ? '' : DEV_SECRET);
  if (!secret) {
    if (!warned) {
      warned = true;
      logger.error('hash-ip', 'IP_HASH_SECRET is not set: IPs are not stored');
    }
    return null;
  }

  return (
    PREFIX + createHmac('sha256', secret).update(ip).digest('hex').slice(0, 32)
  );
}
