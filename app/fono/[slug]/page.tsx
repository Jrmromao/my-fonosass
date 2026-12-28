import { clinicPageTitle } from '@/lib/clinics/options';
import { ageGroupsPhrase } from '@/lib/clinics/services';
import { ClinicPublicPage } from '@/components/clinics/ClinicPublicPage';
import {
  getVisibleClinicByHandle,
  listClinicsOfProfileSlug,
} from '@/lib/clinics/service';
import { isClinicsEnabled, isPublicProfileEnabled } from '@/lib/features';
import { isValidHandle } from '@/lib/public-profile/handle';
import { ProfilePublicPage } from '@/components/public-profile/ProfilePublicPage';
import { findCityByCode } from '@/lib/geo/municipios';
import { profilePath, specialtyLabel } from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { getVisibleProfileBySlug } from '@/lib/public-profile/service';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';

// Published, edited and unpublished profiles also revalidate this path.
export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }>;
}

// Served at /@usuario (rewrite in next.config.js); `slug` is the username.
const loadProfile = cache(async (slug: string) => {
  let handle: string;
  try {
    handle = decodeURIComponent(slug);
  } catch {
    return null; // malformed %-encoding
  }
  if (!isPublicProfileEnabled() || !isValidHandle(handle)) return null;
  return getVisibleProfileBySlug(handle);
});

// Same /@ namespace for clinics (docs/specs/clinicas, D2): a handle belongs
// to a profile or to a clinic, never both.
const loadClinic = cache(async (slug: string) => {
  let handle: string;
  try {
    handle = decodeURIComponent(slug);
  } catch {
    return null;
  }
  if (!isClinicsEnabled() || !isValidHandle(handle)) return null;
  return getVisibleClinicByHandle(handle);
});

const loadProfileClinics = cache(async (slug: string) =>
  isClinicsEnabled() ? listClinicsOfProfileSlug(slug) : []
);

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const clinic = await loadClinic(slug);
  if (clinic) {
    const place = `${clinic.cityName}/${clinic.uf}`;
    const title = clinicPageTitle(clinic.name, place);
    const whoFor = ageGroupsPhrase(clinic.ageGroups);
    const description = `${clinic.name}: fonoaudiologia${
      whoFor ? ` para ${whoFor}` : ''
    } em ${clinic.neighborhood}, ${place}. Veja a equipe e fale pelo WhatsApp.`;
    // Link previews (WhatsApp, Instagram): the cover sells the clinic better
    // than a small round logo; the logo when there is no cover.
    const previewImage = clinic.coverUrl
      ? { url: `${SITE_URL}${clinic.coverUrl}`, width: 1600, height: 600 }
      : clinic.logoUrl
        ? { url: `${SITE_URL}${clinic.logoUrl}`, width: 512, height: 512 }
        : null;
    const path = profilePath(clinic.handle);
    return {
      // Absolute: the clinic's own site, without "| Almanaque da Fala".
      title: { absolute: title },
      description,
      // The clinic's own site: not Almanaque's keywords or author (layout).
      keywords: [
        'fonoaudiologia',
        `fonoaudiologia em ${clinic.cityName}`,
        'fonoaudiólogo',
        clinic.name,
      ],
      authors: [{ name: clinic.name }],
      creator: clinic.name,
      publisher: clinic.name,
      alternates: { canonical: path },
      openGraph: {
        title,
        description,
        url: `${SITE_URL}${path}`,
        type: 'website',
        ...(previewImage
          ? { images: [{ ...previewImage, alt: clinic.name }] }
          : {}),
      },
    };
  }
  const profile = await loadProfile(slug);
  if (!profile) return { title: 'Perfil não encontrado' };
  const city = findCityByCode(profile.uf, profile.cityIbgeCode);
  const place = city ? `${city.name}/${profile.uf}` : profile.uf;
  const areas = profile.specialties.map(specialtyLabel).slice(0, 3).join(', ');
  const title = `${profile.displayName}, fonoaudiologia em ${place}`;
  const description = `${profile.displayName} (CRFa ${profile.crfa}) atende em ${place}${
    areas ? `: ${areas}` : ''
  }. Fale pelo WhatsApp.`;
  const path = profilePath(profile.slug);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: `${SITE_URL}${path}`,
      type: 'profile',
      ...(profile.photoUrl
        ? {
            images: [
              {
                url: `${SITE_URL}${profile.photoUrl}`,
                width: 512,
                height: 512,
              },
            ],
          }
        : {}),
    },
  };
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const clinic = await loadClinic(slug);
  if (clinic) return <ClinicPublicPage clinic={clinic} />;
  const profile = await loadProfile(slug);
  if (!profile) notFound();
  const clinics = await loadProfileClinics(profile.slug);
  return <ProfilePublicPage profile={profile} clinics={clinics} />;
}
