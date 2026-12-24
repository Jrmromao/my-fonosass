import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import {
  revalidateProfilePages,
  toOwnerView,
} from '@/lib/public-profile/ownerView';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import { publishSchema } from '@/lib/public-profile/schema';
import {
  isProfileVisible,
  publishProfile,
  PublicProfileError,
} from '@/lib/public-profile/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** Publish the profile; requires explicit consent (R2). */
export async function POST(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: true });
  if ('response' in guard) return guard.response;

  const parsed = publishSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return apiError(
      'Confirme que concorda em deixar os dados do perfil públicos.',
      400,
      { noStore: true, fields: parsed.error.flatten().fieldErrors }
    );
  }

  try {
    const profile = await publishProfile(guard.user.id);
    revalidateProfilePages(profile);
    const visible = await isProfileVisible(guard.user.id);
    return apiOk(toOwnerView(profile, visible), { noStore: true });
  } catch (error) {
    if (error instanceof PublicProfileError) {
      return apiError(error.message, error.status, { noStore: true });
    }
    logger.error('public-profile', 'Failed to publish profile', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível publicar o perfil.', 500, {
      noStore: true,
    });
  }
}
