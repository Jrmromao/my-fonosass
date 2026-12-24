import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { ProfileChips } from '@/components/public-profile/ProfileChips';
import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { isPublicProfileEnabled } from '@/lib/features';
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

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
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
    },
  };
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const profile = await loadProfile(slug);
  if (!profile) notFound();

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

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(person) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumb) }}
      />
      <SharedNavbar />

      <main id="main-content" className="pb-16 pt-28 md:pb-20 md:pt-32">
        <div className="mx-auto max-w-3xl px-6">
          {city && (
            <nav
              aria-label="Navegação"
              className="mb-6 text-sm text-neutral-600"
            >
              <Link
                href={cityPath(profile.uf, city.slug)}
                className={`rounded-sm hover:text-neutral-900 ${focusRing}`}
              >
                Fonoaudiologia em {place}
              </Link>
            </nav>
          )}

          <article className="rounded-3xl border border-neutral-200 p-6 sm:p-10">
            <div className="flex items-start gap-5">
              <span
                aria-hidden
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-violet-100 font-display text-2xl font-bold text-violet-950"
              >
                {profile.displayName.trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <h1 className="font-display text-3xl font-bold md:text-4xl">
                  {profile.displayName}
                </h1>
                <p className="mt-1 text-base font-semibold text-neutral-700">
                  @{profile.slug}
                </p>
                <p className="mt-1 text-base text-neutral-600">
                  Fonoaudiologia · CRFa {profile.crfa}
                </p>
                <p className="mt-1 text-base text-neutral-600">
                  {profile.neighborhood
                    ? `${profile.neighborhood}, ${place}`
                    : place}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <ProfileChips
                specialties={profile.specialties}
                ageGroups={profile.ageGroups}
                modalities={profile.modalities}
              />
            </div>

            {profile.bio && (
              <p className="mt-6 whitespace-pre-line text-base leading-relaxed text-neutral-800">
                {profile.bio}
              </p>
            )}

            <WhatsAppButton
              whatsapp={profile.whatsapp}
              className="mt-8 w-full sm:w-auto"
            />
          </article>

          <p className="mt-6 text-sm text-neutral-600">
            Perfil no Almanaque da Fala. As informações são publicadas e
            mantidas pela própria profissional.
          </p>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
