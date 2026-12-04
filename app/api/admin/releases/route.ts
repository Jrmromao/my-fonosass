import { guardAdminActor } from '@/lib/activities/approval';
import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import { loadReleases } from '@/lib/release/load';

export const dynamic = 'force-dynamic';

/** Release notes (docs/releases/*.md), newest first. Admin only. */
export async function GET() {
  const admin = await guardAdminActor();
  if ('response' in admin) return admin.response;

  try {
    return apiOk({ releases: await loadReleases() }, { noStore: true });
  } catch (error) {
    logger.error('admin-releases', 'Failed to load release notes', error);
    return apiError('Não foi possível carregar as novidades.', 500, {
      noStore: true,
    });
  }
}
