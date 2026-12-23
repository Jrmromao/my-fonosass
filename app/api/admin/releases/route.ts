import { guardAdminActor } from '@/lib/activities/approval';
import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import {
  commitsAheadOfTag,
  currentCommit,
  currentCommitFull,
} from '@/lib/release/buildInfo';
import { loadReleases } from '@/lib/release/load';
import { latestVersion } from '@/lib/release/notes';

export const dynamic = 'force-dynamic';

/**
 * Release notes (docs/releases/*.md), newest first, plus what is running:
 * the newest release version, the commit, and how many commits the commit is
 * ahead of that release's tag. Admin only.
 */
export async function GET() {
  const admin = await guardAdminActor();
  if ('response' in admin) return admin.response;

  try {
    const releases = await loadReleases();
    const version = latestVersion(releases);
    const full = currentCommitFull();
    const ahead =
      version && full ? await commitsAheadOfTag(`v${version}`, full) : null;
    return apiOk(
      { releases, build: { version, commit: currentCommit(), ahead } },
      { noStore: true }
    );
  } catch (error) {
    logger.error('admin-releases', 'Failed to load release notes', error);
    return apiError('Não foi possível carregar as novidades.', 500, {
      noStore: true,
    });
  }
}
