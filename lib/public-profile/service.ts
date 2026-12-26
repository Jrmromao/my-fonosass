import 'server-only';
import { prisma } from '@/app/db';
import { findCityByCode } from '@/lib/geo/municipios';
import { logger } from '@/lib/logger';
import {
  claimHandle,
  HandleTakenError,
  isHandleFree,
} from '@/lib/public-handle';
import { ConsentService } from '@/lib/services/consentService';
import S3Service from '@/services/S3Service';
import { Prisma, type PublicProfile } from '@prisma/client';
import {
  CITY_INDEX_MIN_PROFILES,
  CITY_PAGE_SIZE,
  type ModalityValue,
  type SpecialtyValue,
} from './options';
import { newPhotoKey, photoPath, processPhoto } from './photo';
import type { PublicProfileInput } from './schema';
import { visibleProfileWhere } from './visibility';

/** Thrown for expected refusals; routes map `status` to the response. */
export class PublicProfileError extends Error {
  constructor(
    public status: 403 | 404 | 409,
    message: string
  ) {
    super(message);
    this.name = 'PublicProfileError';
  }
}

/** Fields shown on public pages (never the user id or moderation flags). */
export const PUBLIC_SELECT = {
  slug: true,
  displayName: true,
  crfa: true,
  uf: true,
  cityIbgeCode: true,
  neighborhood: true,
  specialties: true,
  ageGroups: true,
  modalities: true,
  bio: true,
  whatsapp: true,
  instagram: true,
  website: true,
  photoKey: true,
  publishedAt: true,
  updatedAt: true,
} satisfies Prisma.PublicProfileSelect;

type PublicRow = Prisma.PublicProfileGetPayload<{
  select: typeof PUBLIC_SELECT;
}>;

/** What public pages get: no user id, no S3 key (it contains the user id). */
export type PublicProfileView = Omit<PublicRow, 'photoKey' | 'slug'> & {
  slug: string;
  /** /api/perfil-publico/foto/<slug>?v=..., or null without a photo. */
  photoUrl: string | null;
};

function toPublicView(row: PublicRow): PublicProfileView {
  const { photoKey, slug, ...rest } = row;
  return {
    ...rest,
    slug: slug!,
    photoUrl: photoKey && slug ? photoPath(slug, photoKey) : null,
  };
}

export async function getOwnProfile(
  userId: string
): Promise<PublicProfile | null> {
  return prisma.publicProfile.findUnique({ where: { userId } });
}

/** Thrown by saveProfile when another profile already uses the username. */
export const USERNAME_TAKEN = 'Este nome de usuário já está em uso.';

/**
 * Create or update the owner's profile (R1), including the username (D6).
 * Returns the saved profile and the previous username, so the old public
 * page can be refreshed when it changes. Never changes the published status.
 */
export async function saveProfile(
  userId: string,
  input: PublicProfileInput
): Promise<{ profile: PublicProfile; previousSlug: string | null }> {
  const data = {
    slug: input.username,
    displayName: input.displayName,
    crfa: input.crfa,
    uf: input.uf,
    cityIbgeCode: input.cityIbgeCode,
    neighborhood: input.neighborhood ?? null,
    specialties: input.specialties,
    ageGroups: input.ageGroups,
    modalities: input.modalities,
    bio: input.bio ?? null,
    whatsapp: input.whatsapp,
    instagram: input.instagram ?? null,
    website: input.website ?? null,
    includeFamilyPage: input.includeFamilyPage,
  };
  const before = await prisma.publicProfile.findUnique({
    where: { userId },
    select: { slug: true },
  });
  try {
    const profile = await prisma.$transaction(async (tx) => {
      const saved = await tx.publicProfile.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      });
      // Shared /@ namespace with clinics (docs/specs/clinicas, D2).
      await claimHandle(tx, input.username, {
        kind: 'PROFILE',
        profileId: saved.id,
      });
      return saved;
    });
    return { profile, previousSlug: before?.slug ?? null };
  } catch (error) {
    if (isUniqueViolation(error) || error instanceof HandleTakenError) {
      throw new PublicProfileError(409, USERNAME_TAKEN);
    }
    throw error;
  }
}

/** Whether a username is free (or already the owner's), across profiles and clinics. */
export async function isUsernameAvailable(
  userId: string,
  username: string
): Promise<boolean> {
  const owner = await prisma.publicProfile.findUnique({
    where: { slug: username },
    select: { userId: true },
  });
  if (owner && owner.userId !== userId) return false;
  const mine = await prisma.publicProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  return isHandleFree(
    prisma,
    username,
    mine ? { kind: 'PROFILE', profileId: mine.id } : null
  );
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/**
 * Publish (R2). The username was chosen when saving. Consent is recorded
 * every time. Refused while blocked (R9).
 */
export async function publishProfile(userId: string): Promise<PublicProfile> {
  const profile = await getOwnProfile(userId);
  if (!profile) {
    throw new PublicProfileError(404, 'Salve o perfil antes de publicar.');
  }
  if (profile.moderationBlocked) {
    throw new PublicProfileError(
      403,
      'Este perfil foi suspenso pela equipe. Fale com o suporte para liberar.'
    );
  }
  if (!profile.slug) {
    throw new PublicProfileError(
      409,
      'Escolha um nome de usuário e salve o perfil antes de publicar.'
    );
  }

  const updated = await prisma.publicProfile.update({
    where: { id: profile.id },
    data: { published: true, publishedAt: profile.publishedAt ?? new Date() },
  });
  await ConsentService.recordPublicProfileConsent(userId);
  return updated;
}

/** Unpublish (R2): off the site at once; also withdraws the consent. */
export async function unpublishProfile(
  userId: string
): Promise<PublicProfile | null> {
  const profile = await getOwnProfile(userId);
  if (!profile) return null;
  const updated = await prisma.publicProfile.update({
    where: { id: profile.id },
    data: { published: false },
  });
  await ConsentService.withdrawConsent(
    userId,
    'PUBLIC_PROFILE',
    'Perfil público despublicado pela usuária'
  );
  return updated;
}

/** Admin moderation (R9). Blocking also unpublishes. */
export async function setModeration(
  profileId: string,
  blocked: boolean
): Promise<PublicProfile> {
  try {
    return await prisma.publicProfile.update({
      where: { id: profileId },
      data: blocked
        ? { moderationBlocked: true, published: false }
        : { moderationBlocked: false },
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2025'
    ) {
      throw new PublicProfileError(404, 'Perfil não encontrado.');
    }
    throw error;
  }
}

/** Whether the owner's profile is live right now (for the panel). */
export async function isProfileVisible(userId: string): Promise<boolean> {
  return (
    (await prisma.publicProfile.count({
      where: { userId, ...visibleProfileWhere() },
    })) > 0
  );
}

export async function getVisibleProfileBySlug(
  slug: string
): Promise<PublicProfileView | null> {
  const profile = await prisma.publicProfile.findFirst({
    // Spread first: visibleProfileWhere() has its own `slug` condition,
    // which must not replace the slug being looked up.
    where: { ...visibleProfileWhere(), slug },
    select: PUBLIC_SELECT,
  });
  return profile ? toPublicView(profile) : null;
}

export interface CityListing {
  profiles: PublicProfileView[];
  total: number;
  page: number;
  totalPages: number;
  /** Profiles in the city ignoring filters (decides indexing, R5). */
  cityTotal: number;
}

/** Visible profiles of a city, filtered and paginated in the database (R5). */
export async function listCityProfiles(params: {
  uf: string;
  cityIbgeCode: number;
  specialty?: SpecialtyValue;
  modality?: ModalityValue;
  page?: number;
  pageSize?: number;
}): Promise<CityListing> {
  const pageSize = params.pageSize ?? CITY_PAGE_SIZE;
  const page = Math.max(1, params.page ?? 1);
  const city: Prisma.PublicProfileWhereInput = {
    ...visibleProfileWhere(),
    uf: params.uf,
    cityIbgeCode: params.cityIbgeCode,
  };
  const where: Prisma.PublicProfileWhereInput = {
    ...city,
    ...(params.specialty ? { specialties: { has: params.specialty } } : {}),
    ...(params.modality ? { modalities: { has: params.modality } } : {}),
  };

  const [profiles, total, cityTotal] = await Promise.all([
    prisma.publicProfile.findMany({
      where,
      select: PUBLIC_SELECT,
      orderBy: [{ publishedAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.publicProfile.count({ where }),
    params.specialty || params.modality
      ? prisma.publicProfile.count({ where: city })
      : Promise.resolve(-1),
  ]);

  return {
    profiles: profiles.map(toPublicView),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    cityTotal: cityTotal === -1 ? total : cityTotal,
  };
}

const PHOTO_BUCKET_SCOPE = 'public-profile';

async function deletePhotoObject(key: string): Promise<void> {
  try {
    await S3Service.getInstance().deleteFile(PHOTO_BUCKET_SCOPE, key);
  } catch (error) {
    // The row no longer points at it; a leftover object is never served.
    logger.error('public-profile', 'Failed to delete old photo object', error);
  }
}

/** Replace the owner's photo. Requires a saved profile. */
export async function setPhoto(
  userId: string,
  bytes: Buffer
): Promise<PublicProfile> {
  const profile = await getOwnProfile(userId);
  if (!profile) {
    throw new PublicProfileError(404, 'Salve o perfil antes de enviar a foto.');
  }
  const image = await processPhoto(bytes);
  const key = newPhotoKey(userId);
  await S3Service.getInstance().uploadFile(key, image, 'image/webp');
  const updated = await prisma.publicProfile.update({
    where: { id: profile.id },
    data: { photoKey: key },
  });
  if (profile.photoKey) await deletePhotoObject(profile.photoKey);
  return updated;
}

/** Remove the owner's photo (initials are shown instead). */
export async function removePhoto(
  userId: string
): Promise<PublicProfile | null> {
  const profile = await getOwnProfile(userId);
  if (!profile) return null;
  if (!profile.photoKey) return profile;
  const updated = await prisma.publicProfile.update({
    where: { id: profile.id },
    data: { photoKey: null },
  });
  await deletePhotoObject(profile.photoKey);
  return updated;
}

/** S3 key of a public profile's photo, only while the profile is visible. */
export async function getVisiblePhotoKey(slug: string): Promise<string | null> {
  const row = await prisma.publicProfile.findFirst({
    where: { ...visibleProfileWhere(), slug },
    select: { photoKey: true },
  });
  return row?.photoKey ?? null;
}

/** Delete a photo object during account erasure (after the rows are gone). */
export async function deletePhotoForErasure(key: string): Promise<void> {
  await deletePhotoObject(key);
}

export interface CityWithProfiles {
  uf: string;
  code: number;
  name: string;
  slug: string;
  count: number;
}

/**
 * Cities that have visible profiles, with counts, sorted by state and name.
 * Optionally only one state. Grouped in the database.
 */
export async function listCitiesWithProfiles(
  uf?: string
): Promise<CityWithProfiles[]> {
  const rows = await prisma.publicProfile.groupBy({
    by: ['uf', 'cityIbgeCode'],
    where: { ...visibleProfileWhere(), ...(uf ? { uf } : {}) },
    _count: { _all: true },
  });
  const collator = new Intl.Collator('pt-BR');
  return rows
    .map((r) => {
      const city = findCityByCode(r.uf, r.cityIbgeCode);
      return city
        ? {
            uf: r.uf,
            code: city.code,
            name: city.name,
            slug: city.slug,
            count: r._count._all,
          }
        : null;
    })
    .filter((c): c is CityWithProfiles => c !== null)
    .sort(
      (a, b) => a.uf.localeCompare(b.uf) || collator.compare(a.name, b.name)
    );
}

export interface SitemapProfile {
  slug: string;
  updatedAt: Date;
}

export interface SitemapCity {
  uf: string;
  citySlug: string;
  lastModified: Date;
}

/** Sitemap entries (R8): visible profiles and cities with enough of them. */
export async function sitemapEntries(): Promise<{
  profiles: SitemapProfile[];
  cities: SitemapCity[];
}> {
  const rows = await prisma.publicProfile.findMany({
    where: visibleProfileWhere(),
    select: { slug: true, uf: true, cityIbgeCode: true, updatedAt: true },
  });

  const profiles = rows
    .filter((r): r is typeof r & { slug: string } => !!r.slug)
    .map((r) => ({ slug: r.slug, updatedAt: r.updatedAt }));

  const byCity = new Map<
    string,
    { count: number; last: Date; uf: string; code: number }
  >();
  for (const r of rows) {
    const key = `${r.uf}:${r.cityIbgeCode}`;
    const entry = byCity.get(key) ?? {
      count: 0,
      last: r.updatedAt,
      uf: r.uf,
      code: r.cityIbgeCode,
    };
    entry.count += 1;
    if (r.updatedAt > entry.last) entry.last = r.updatedAt;
    byCity.set(key, entry);
  }
  const cities: SitemapCity[] = [];
  for (const { count, last, uf, code } of byCity.values()) {
    const city = findCityByCode(uf, code);
    if (city && count >= CITY_INDEX_MIN_PROFILES) {
      cities.push({ uf, citySlug: city.slug, lastModified: last });
    }
  }
  return { profiles, cities };
}
