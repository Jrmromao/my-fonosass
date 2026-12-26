import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import { getOwnProfile } from '@/lib/public-profile/service';
import { getHandleClickStats } from '@/lib/public-profile/shortLinkService';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Short link clicks of the signed-in subscriber's own profile, last 30 days
 * (docs/specs/encurtador-perfil, R5). The handle comes from her profile,
 * never from the request.
 */
export async function GET(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: false });
  if ('response' in guard) return guard.response;
  try {
    const profile = await getOwnProfile(guard.user.id);
    if (!profile?.slug) {
      return apiError('Salve o perfil primeiro.', 404, { noStore: true });
    }
    return apiOk(await getHandleClickStats(profile.slug), { noStore: true });
  } catch (error) {
    logger.error('short-link', 'Failed to load profile clicks', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível carregar os cliques.', 500, {
      noStore: true,
    });
  }
}
