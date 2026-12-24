import 'server-only';
import { execFileSync } from 'node:child_process';

function git(...args: string[]): string | null {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Full hash of the code that is running. Vercel sets VERCEL_GIT_COMMIT_SHA
 * for every deployment; locally we ask git. Never shown outside the admin
 * area: it is only returned by /api/admin/releases.
 */
export function currentCommitFull(): string | null {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (sha) return sha;
  if (process.env.NODE_ENV === 'production') return null;
  return git('rev-parse', 'HEAD');
}

/** Short (7 characters) form of currentCommitFull(). */
export function currentCommit(): string | null {
  return currentCommitFull()?.slice(0, 7) ?? null;
}

/**
 * How many commits the running code is ahead of a release tag, like the
 * middle part of `git describe` (v0.1-3-gabc1234). null when unknown.
 *
 * Vercel does not keep tags, so production asks GitHub's compare API (the
 * repo is public; cached for an hour, 3 s timeout, any failure gives null).
 * Locally it asks git.
 */
export async function commitsAheadOfTag(
  tag: string,
  sha: string
): Promise<number | null> {
  const owner = process.env.VERCEL_GIT_REPO_OWNER;
  const slug = process.env.VERCEL_GIT_REPO_SLUG;

  if (!owner || !slug) {
    if (process.env.NODE_ENV === 'production') return null;
    const count = git('rev-list', '--count', `${tag}..${sha}`);
    return count !== null && /^\d+$/.test(count) ? Number(count) : null;
  }

  try {
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(slug)}/compare/${encodeURIComponent(tag)}...${encodeURIComponent(sha)}`,
      {
        headers: { Accept: 'application/vnd.github+json' },
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { status?: string; ahead_by?: number };
    if (body.status === 'identical') return 0;
    if (body.status === 'ahead' && typeof body.ahead_by === 'number') {
      return body.ahead_by;
    }
    return null;
  } catch {
    return null;
  }
}
