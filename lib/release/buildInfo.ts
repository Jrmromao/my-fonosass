import 'server-only';
import { execFileSync } from 'node:child_process';

/**
 * Short hash of the code that is running. Vercel sets VERCEL_GIT_COMMIT_SHA
 * for every deployment; locally we ask git. Never shown outside the admin
 * area: it is only returned by /api/admin/releases.
 */
export function currentCommit(): string | null {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (sha) return sha.slice(0, 7);
  if (process.env.NODE_ENV === 'production') return null;
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}
