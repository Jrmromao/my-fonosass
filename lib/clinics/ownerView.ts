import 'server-only';
import { findCityByCode } from '@/lib/geo/municipios';
import { logger } from '@/lib/logger';
import { cityPath, profilePath } from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { shortHandleUrl } from '@/lib/public-profile/shortLink';
import type { Clinic } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { knownAmenities } from './amenities';
import { coverVersion, spacePhotoId } from './cover';
import { knownAgeGroups, knownServices } from './services';

/** What the owner's panel receives about her clinic. */
export function toClinicOwnerView(clinic: Clinic, visible: boolean) {
  return {
    id: clinic.id,
    handle: clinic.handle,
    name: clinic.name,
    cnpj: clinic.cnpj,
    showCnpj: clinic.showCnpj,
    cep: clinic.cep,
    street: clinic.street,
    number: clinic.number,
    complement: clinic.complement ?? '',
    neighborhood: clinic.neighborhood,
    uf: clinic.uf,
    cityIbgeCode: clinic.cityIbgeCode,
    whatsapp: clinic.whatsapp,
    phone: clinic.phone ?? '',
    hours: clinic.hours ?? '',
    instagram: clinic.instagram ?? '',
    website: clinic.website ?? '',
    bio: clinic.bio ?? '',
    theme: clinic.theme,
    services: knownServices(clinic.services),
    ageGroups: knownAgeGroups(clinic.ageGroups),
    story: clinic.story ?? '',
    foundedYear: clinic.foundedYear ? String(clinic.foundedYear) : '',
    techLeadName: clinic.techLeadName ?? '',
    techLeadCrfa: clinic.techLeadCrfa ?? '',
    techLeadAuthorized: !!clinic.techLeadDeclaredAt,
    amenities: knownAmenities(clinic.amenities),
    photos: clinic.photoKeys.map((key) => ({
      id: spacePhotoId(key),
      url: `/api/painel/clinica/fotos/${spacePhotoId(key)}`,
    })),
    status: clinic.status,
    rejectionReason: clinic.rejectionReason,
    needsReview: clinic.needsReview,
    suspended: clinic.suspended,
    published: clinic.published,
    seatLimit: clinic.seatLimit,
    /** Approved, not suspended, published and the owner is subscribed. */
    visible,
    clinicUrl: `${SITE_URL}${profilePath(clinic.handle)}`,
    /** almq.link/@handle when the short domain is configured (encurtador). */
    shortUrl: shortHandleUrl(clinic.handle),
    logoUrl: clinic.logoKey
      ? `/api/painel/clinica/logo?v=${clinic.logoKey.split('/').pop()!.slice(0, 12)}`
      : null,
    /** Panel preview of the cover (works before publishing too). */
    coverUrl: clinic.coverKey
      ? `/api/painel/clinica/capa?v=${coverVersion(clinic.coverKey)}`
      : null,
  };
}

export type ClinicOwnerView = ReturnType<typeof toClinicOwnerView>;

/** Refresh the clinic page, the old handle's page and the city page. */
export function revalidateClinicPages(
  clinic: Pick<Clinic, 'handle' | 'uf' | 'cityIbgeCode'>,
  previousHandle?: string | null
): void {
  try {
    revalidatePath(`/fono/${clinic.handle}`);
    if (previousHandle && previousHandle !== clinic.handle) {
      revalidatePath(`/fono/${previousHandle}`);
    }
    const city = findCityByCode(clinic.uf, clinic.cityIbgeCode);
    if (city) revalidatePath(cityPath(clinic.uf, city.slug));
  } catch (error) {
    logger.warn('clinics', 'revalidatePath failed', {
      error: error instanceof Error ? error.name : 'unknown',
    });
  }
}
