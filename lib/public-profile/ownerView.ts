import 'server-only';
import { findCityByCode } from '@/lib/geo/municipios';
import { logger } from '@/lib/logger';
import type { PublicProfile } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { cityPath, profilePath } from './options';
import { photoVersion } from './photo';
import { shortHandleUrl } from './shortLink';

/**
 * Base URL of the environment the code runs in (NEXT_PUBLIC_APP_URL is set
 * per Vercel environment, e.g. the UAT domain), so profile links and the QR
 * code on the family sheet point to the same site. Falls back to production.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || 'https://www.almanaquedafala.com.br'
).replace(/\/+$/, '');

/** What the panel receives about the owner's own profile. */
export function toOwnerView(profile: PublicProfile, visible: boolean) {
  return {
    username: profile.slug ?? '',
    displayName: profile.displayName,
    crfa: profile.crfa,
    uf: profile.uf,
    cityIbgeCode: profile.cityIbgeCode,
    neighborhood: profile.neighborhood ?? '',
    specialties: profile.specialties,
    ageGroups: profile.ageGroups,
    modalities: profile.modalities,
    bio: profile.bio ?? '',
    whatsapp: profile.whatsapp,
    instagram: profile.instagram ?? '',
    website: profile.website ?? '',
    includeFamilyPage: profile.includeFamilyPage,
    slug: profile.slug,
    published: profile.published,
    moderationBlocked: profile.moderationBlocked,
    /** Published, not blocked and the subscription is active. */
    visible,
    profileUrl: profile.slug ? `${SITE_URL}${profilePath(profile.slug)}` : null,
    /** almq.link/@handle when the short domain is configured (encurtador). */
    shortUrl: profile.slug ? shortHandleUrl(profile.slug) : null,
    /** Panel preview of the own photo (works before publishing too). */
    photoUrl: profile.photoKey
      ? `/api/painel/perfil-publico/foto?v=${photoVersion(profile.photoKey)}`
      : null,
  };
}

export type OwnerProfileView = ReturnType<typeof toOwnerView>;

/**
 * Refresh the cached public pages that show this profile, so publishing,
 * unpublishing, editing or moderating shows up at once (not after revalidate).
 */
export function revalidateProfilePages(
  profile: PublicProfile,
  previousSlug?: string | null
): void {
  try {
    // The page is rendered by app/fono/[slug]; /@usuario is a rewrite.
    if (profile.slug) revalidatePath(`/fono/${profile.slug}`);
    if (previousSlug && previousSlug !== profile.slug) {
      revalidatePath(`/fono/${previousSlug}`);
    }
    const city = findCityByCode(profile.uf, profile.cityIbgeCode);
    if (city) revalidatePath(cityPath(profile.uf, city.slug));
  } catch (error) {
    // Outside a request (tests, scripts) revalidatePath throws; pages still
    // refresh on their revalidate interval.
    logger.warn('public-profile', 'revalidatePath failed', {
      error: error instanceof Error ? error.name : 'unknown',
    });
  }
}
