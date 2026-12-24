import { apiError, apiOk } from '@/lib/api/response';
import { logger } from '@/lib/logger';
import {
  revalidateProfilePages,
  toOwnerView,
} from '@/lib/public-profile/ownerView';
import { guardProfileOwner } from '@/lib/public-profile/routeGuard';
import { publicProfileInputSchema } from '@/lib/public-profile/schema';
import {
  getOwnProfile,
  isProfileVisible,
  PublicProfileError,
  saveProfile,
} from '@/lib/public-profile/service';
import type { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/** The signed-in subscriber's profile, or null when not created yet (R1). */
export async function GET(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: false });
  if ('response' in guard) return guard.response;
  try {
    const profile = await getOwnProfile(guard.user.id);
    if (!profile) return apiOk(null, { noStore: true });
    const visible = await isProfileVisible(guard.user.id);
    return apiOk(toOwnerView(profile, visible), { noStore: true });
  } catch (error) {
    logger.error('public-profile', 'Failed to load own profile', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível carregar o perfil.', 500, {
      noStore: true,
    });
  }
}

/** Create or update the profile (R1). Publishing is a separate action (R2). */
export async function PUT(request: NextRequest) {
  const guard = await guardProfileOwner(request, { mutation: true });
  if ('response' in guard) return guard.response;

  const parsed = publicProfileInputSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return apiError('Revise os campos destacados.', 400, {
      noStore: true,
      fields: parsed.error.flatten().fieldErrors,
    });
  }

  try {
    const { profile, previousSlug } = await saveProfile(
      guard.user.id,
      parsed.data
    );
    if (profile.published) revalidateProfilePages(profile, previousSlug);
    const visible = await isProfileVisible(guard.user.id);
    return apiOk(toOwnerView(profile, visible), { noStore: true });
  } catch (error) {
    if (error instanceof PublicProfileError) {
      return apiError(error.message, error.status, {
        noStore: true,
        fields:
          error.status === 409 ? { username: [error.message] } : undefined,
      });
    }
    logger.error('public-profile', 'Failed to save profile', error, {
      userId: guard.user.id,
    });
    return apiError('Não foi possível salvar o perfil.', 500, {
      noStore: true,
    });
  }
}
