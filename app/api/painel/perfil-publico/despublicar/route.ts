import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import {
  revalidateProfilePages,
  toOwnerView,
} from '@/lib/public-profile/ownerView';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import { unpublishProfile } from '@/lib/public-profile/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Unpublish: the page leaves the site at once (R2). */
export async function POST(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: true });
  if ('response' in guard) return guard.response;

  try {
    const profile = await unpublishProfile(guard.user.id);
    if (!profile) {
      return apiError('Perfil não encontrado.', 404, { noStore: true });
    }
    revalidateProfilePages(profile);
    return apiOk(toOwnerView(profile, false), { noStore: true });
  } catch (error) {
    logger.error('public-profile', 'Failed to unpublish profile', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível despublicar o perfil.', 500, {
      noStore: true,
    });
  }
}
