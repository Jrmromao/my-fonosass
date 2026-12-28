import 'server-only';
import { prisma } from '@/app/db';
import { toOwnerView } from './ownerView';
import type { PublicProfileView } from './service';
import { getOwnProfile } from './service';

/**
 * The signed-in owner's profile as the public page would show it, whatever
 * its status. `clerkUserId` must come from auth(), never from the request.
 */
export async function getOwnProfilePreview(
  clerkUserId: string
): Promise<PublicProfileView | null> {
  const user = await prisma.user.findUnique({
    where: { clerkUserId },
    select: { id: true },
  });
  const profile = user ? await getOwnProfile(user.id) : null;
  if (!profile?.slug) return null;
  return {
    slug: profile.slug,
    displayName: profile.displayName,
    crfa: profile.crfa,
    uf: profile.uf,
    cityIbgeCode: profile.cityIbgeCode,
    neighborhood: profile.neighborhood,
    specialties: profile.specialties,
    ageGroups: profile.ageGroups,
    modalities: profile.modalities,
    bio: profile.bio,
    whatsapp: profile.whatsapp,
    instagram: profile.instagram,
    website: profile.website,
    publishedAt: profile.publishedAt,
    updatedAt: profile.updatedAt,
    // The owner's own photo route: the public one 404s before publishing.
    photoUrl: toOwnerView(profile, false).photoUrl,
  };
}
