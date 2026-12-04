import { guardAdminActor } from '@/lib/activities/approval';
import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import { currentCommit } from '@/lib/release/buildInfo';
import { loadReleases } from '@/lib/release/load';
import { latestVersion } from '@/lib/release/notes';

export const dynamic = 'force-dynamic';

/**
 * Release notes (docs/releases/*.md), newest first, plus what is running:
 * the newest release version and the commit. Admin only.
 */
export async function GET() {
  const admin = await guardAdminActor();
  if ('response' in admin) return admin.response;

  try {
    const releases = await loadReleases();
    return apiOk(
      {
        releases,
        build: { version: latestVersion(releases), commit: currentCommit() },
      },
      { noStore: true }
    );
  } catch (error) {
    logger.error('admin-releases', 'Failed to load release notes', error);
    return apiError('Não foi possível carregar as novidades.', 500, {
      noStore: true,
    });
  }
}
