import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { ProfileAvatar } from '@/components/public-profile/ProfileAvatar';
import { ProfileChips } from '@/components/public-profile/ProfileChips';
import { ShareProfileButton } from '@/components/public-profile/ShareProfileButton';
import { clinicPageTitle } from '@/lib/clinics/options';
import { ageGroupsPhrase } from '@/lib/clinics/services';
import { shortHandleUrl } from '@/lib/public-profile/shortLink';
import { SocialLinks } from '@/components/public-profile/SocialLinks';
import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { ClinicPublicPage } from '@/components/clinics/ClinicPublicPage';
import {
  getVisibleClinicByHandle,
  listClinicsOfProfileSlug,
} from '@/lib/clinics/service';
import { isClinicsEnabled, isPublicProfileEnabled } from '@/lib/features';
import { isValidHandle } from '@/lib/public-profile/handle';
import { findCityByCode } from '@/lib/geo/municipios';
import {
  cityPath,
  profilePath,
  specialtyLabel,
} from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { getVisibleProfileBySlug } from '@/lib/public-profile/service';
import { generateBreadcrumbStructuredData } from '@/lib/seo-utils';
import { safeJsonLd } from '@/lib/security/jsonLd';
import type { Metadata } from 'next';
import { ArrowLeft, MapPin } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';

// Published, edited and unpublished profiles also revalidate this path.
export const revalidate = 300;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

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

  const city = findCityByCode(profile.uf, profile.cityIbgeCode);
  const place = city ? `${city.name}/${profile.uf}` : profile.uf;
  const url = `${SITE_URL}${profilePath(profile.slug)}`;

  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.displayName,
    alternateName: `@${profile.slug}`,
    identifier: `CRFa ${profile.crfa}`,
    knowsAbout: profile.specialties.map(specialtyLabel),
    url,
    address: {
      '@type': 'PostalAddress',
      addressLocality: city?.name,
      addressRegion: profile.uf,
      addressCountry: 'BR',
    },
  };
  const breadcrumb = generateBreadcrumbStructuredData([
    { name: 'Início', url: SITE_URL },
    ...(city
      ? [
          {
            name: `Fonoaudiologia em ${place}`,
            url: `${SITE_URL}${cityPath(profile.uf, city.slug)}`,
          },
        ]
      : []),
    { name: profile.displayName, url },
  ]);

  const firstName = profile.displayName.trim().split(/\s+/)[0];
  const backHref = city ? cityPath(profile.uf, city.slug) : null;

  return (
    // Bottom padding on mobile: room for the fixed WhatsApp bar.
    <div className="min-h-screen bg-white pb-20 text-neutral-900 md:pb-0">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(person) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumb) }}
      />
      <SharedNavbar />

      <main id="main-content" className="pb-12 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          {backHref && (
            <Link
              href={backHref}
              className={`mb-4 inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-neutral-700 hover:text-neutral-900 ${focusRing}`}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Fonoaudiologia em {place}
            </Link>
          )}

          <header className="relative overflow-hidden rounded-3xl bg-sun-300 px-6 py-8 sm:px-10 sm:py-10">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/35"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -bottom-16 right-40 h-32 w-32 rounded-full bg-coral-300/50"
            />
            <div className="relative flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
              <ProfileAvatar
                name={profile.displayName}
                photoUrl={profile.photoUrl}
              />
              <div className="min-w-0">
                <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
                  {profile.displayName}
                </h1>
                <p className="mt-1 text-base font-semibold text-violet-950/80">
                  @{profile.slug}
                </p>
                <p className="mt-2 text-base text-violet-950">
                  Fonoaudiologia ·{' '}
                  <span className="whitespace-nowrap">CRFa {profile.crfa}</span>
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-base text-violet-950">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                  {profile.neighborhood
                    ? `${profile.neighborhood}, ${place}`
                    : place}
                </p>
                {clinics.length > 0 && (
                  <p className="mt-1 text-base text-violet-950">
                    Atende em{' '}
                    {clinics.map((c, i) => (
                      <span key={c.handle}>
                        {i > 0 ? ', ' : ''}
                        <Link
                          href={profilePath(c.handle)}
                          className={`rounded-sm font-semibold underline underline-offset-2 ${focusRing}`}
                        >
                          {c.name}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}
                <SocialLinks
                  instagram={profile.instagram}
                  website={profile.website}
                  className="mt-3 justify-center sm:justify-start"
                />
              </div>
            </div>
          </header>

          <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
            <section className="space-y-8 rounded-3xl border border-neutral-200 p-6 sm:p-8">
              {profile.bio && (
                <div>
                  <h2 className="font-display text-xl font-bold">Sobre</h2>
                  <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-neutral-800">
                    {profile.bio}
                  </p>
                </div>
              )}
              <ProfileChips
                grouped
                specialties={profile.specialties}
                ageGroups={profile.ageGroups}
                modalities={profile.modalities}
              />
            </section>

            <aside className="md:sticky md:top-28 md:self-start">
              <div className="rounded-3xl border border-neutral-200 p-6">
                <h2 className="font-display text-xl font-bold">
                  Fale com {firstName}
                </h2>
                <p className="mt-2 text-sm text-neutral-600">
                  A conversa é direto no WhatsApp da profissional.
                </p>
                <WhatsAppButton
                  whatsapp={profile.whatsapp}
                  size="lg"
                  className="mt-5 hidden w-full md:inline-flex"
                />
                <ShareProfileButton
                  url={shortHandleUrl(profile.slug) ?? url}
                  title={`${profile.displayName} · Fonoaudiologia`}
                  className="mt-3 w-full"
                />
              </div>
            </aside>
          </div>

          <section className="mt-10 rounded-3xl bg-violet-100 p-6 text-violet-950 sm:p-8">
            <h2 className="font-display text-xl font-bold">
              É fonoaudióloga ou fonoaudiólogo?
            </h2>
            <p className="mt-2 max-w-2xl text-base">
              Tenha um perfil como este, com link para o WhatsApp, e materiais
              prontos para suas sessões no Almanaque da Fala.
            </p>
            <Link
              href="/"
              className={`mt-4 inline-flex h-11 items-center justify-center rounded-md bg-neutral-900 px-5 text-sm font-semibold text-white hover:bg-neutral-800 ${focusRing}`}
            >
              Conhecer o Almanaque da Fala
            </Link>
          </section>

          <p className="mt-6 text-xs text-neutral-500">
            As informações deste perfil são publicadas e mantidas pela própria
            profissional.
          </p>
        </div>
      </main>

      <div
        data-bottom-bar
        className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden"
      >
        <WhatsAppButton
          whatsapp={profile.whatsapp}
          size="lg"
          className="w-full"
        />
      </div>

      <LandingFooter />
    </div>
  );
}
