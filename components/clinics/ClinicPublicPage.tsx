import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { ProfileAvatar } from '@/components/public-profile/ProfileAvatar';
import { ShareProfileButton } from '@/components/public-profile/ShareProfileButton';
import { SocialLinks } from '@/components/public-profile/SocialLinks';
import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { formatAddress, mapsUrl } from '@/lib/clinics/address';
import { formatCnpj } from '@/lib/clinics/cnpj';
import { serviceLabel } from '@/lib/clinics/services';
import { themeStyle } from '@/lib/clinics/themes';
import type { PublicClinicView } from '@/lib/clinics/service';
import { cityPath, profilePath } from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { OUTBOUND_REL } from '@/lib/public-profile/social';
import { formatWhatsapp } from '@/lib/public-profile/whatsapp';
import { generateBreadcrumbStructuredData } from '@/lib/seo-utils';
import { safeJsonLd } from '@/lib/security/jsonLd';
import { ArrowLeft, Clock, MapPin, Navigation, Phone } from 'lucide-react';
import Link from 'next/link';

// Colors come from the clinic theme (CSS variables set on the page wrapper,
// lib/clinics/themes.ts). The WhatsApp button keeps the WhatsApp green.
const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--clinic-ring)] focus-visible:ring-offset-2';

const SECONDARY = `inline-flex h-12 items-center justify-center gap-2 rounded-md border-2 border-[color:var(--clinic-primary)] bg-white px-6 text-base font-semibold text-[color:var(--clinic-primary)] transition-colors hover:bg-[color:var(--clinic-soft)] ${focusRing}`;

const SECTION_TITLE =
  'font-display text-xl font-bold text-[color:var(--clinic-primary)]';

/** Landline or mobile digits -> "(49) 3442-0000" / "(49) 99999-1234". */
function formatPhone(digits: string): string {
  return digits.length === 11
    ? formatWhatsapp(digits)
    : digits.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
}

/** JSON-LD for the clinic (D7): no sameAs, no outbound links. */
export function clinicJsonLd(clinic: PublicClinicView) {
  const url = `${SITE_URL}${profilePath(clinic.handle)}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'MedicalClinic',
    name: clinic.name,
    alternateName: `@${clinic.handle}`,
    medicalSpecialty: 'SpeechPathology',
    url,
    telephone: `+55${clinic.phone ?? clinic.whatsapp}`,
    address: {
      '@type': 'PostalAddress',
      streetAddress: [clinic.street, clinic.number, clinic.complement]
        .filter(Boolean)
        .join(', '),
      addressLocality: clinic.cityName,
      addressRegion: clinic.uf,
      postalCode: clinic.cep,
      addressCountry: 'BR',
    },
    ...(clinic.logoUrl ? { logo: `${SITE_URL}${clinic.logoUrl}` } : {}),
  };
}

/** Public page of a clinic at /@handle (docs/specs/clinicas, R5, R6, R9). */
export function ClinicPublicPage({
  clinic,
  previewBanner,
}: {
  clinic: PublicClinicView;
  /** Preview for the owner or an admin: banner on top, no structured data. */
  previewBanner?: React.ReactNode;
}) {
  const place = `${clinic.cityName}/${clinic.uf}`;
  const services = clinic.services
    .map(serviceLabel)
    .filter((l): l is string => !!l);
  const url = `${SITE_URL}${profilePath(clinic.handle)}`;
  const address = {
    street: clinic.street,
    number: clinic.number,
    complement: clinic.complement,
    neighborhood: clinic.neighborhood,
    cityName: clinic.cityName,
    uf: clinic.uf,
    cep: clinic.cep,
  };
  const backHref = clinic.citySlug
    ? cityPath(clinic.uf, clinic.citySlug)
    : null;
  const breadcrumb = generateBreadcrumbStructuredData([
    { name: 'Início', url: SITE_URL },
    ...(backHref
      ? [{ name: `Fonoaudiologia em ${place}`, url: `${SITE_URL}${backHref}` }]
      : []),
    { name: clinic.name, url },
  ]);

  return (
    <div
      className="min-h-screen bg-white pb-20 text-neutral-900 md:pb-0"
      style={themeStyle(clinic.theme) as React.CSSProperties}
    >
      {!previewBanner && (
        <>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: safeJsonLd(clinicJsonLd(clinic)),
            }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumb) }}
          />
        </>
      )}
      <SharedNavbar />

      <main id="main-content" className="pb-12 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          {previewBanner}
          {backHref && !previewBanner && (
            <Link
              href={backHref}
              className={`mb-4 inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-neutral-700 hover:text-neutral-900 ${focusRing}`}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Fonoaudiologia em {place}
            </Link>
          )}

          {clinic.coverUrl && (
            // Decorative: the clinic name is in the header right below.
            <div className="mb-4 aspect-[8/3] overflow-hidden rounded-3xl bg-[color:var(--clinic-soft)]">
              <img
                src={clinic.coverUrl}
                alt=""
                width={1600}
                height={600}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <header className="relative overflow-hidden rounded-3xl bg-[color:var(--clinic-soft)] px-6 py-8 text-[color:var(--clinic-on-soft)] sm:px-10 sm:py-10">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/35"
            />
            <div className="relative flex flex-col items-center gap-5 text-center sm:flex-row sm:items-center sm:text-left">
              <ProfileAvatar name={clinic.name} photoUrl={clinic.logoUrl} />
              <div className="min-w-0">
                <h1 className="font-display text-3xl font-bold md:text-4xl">
                  {clinic.name}
                </h1>
                <p className="mt-1 text-base font-semibold opacity-80">
                  @{clinic.handle}
                </p>
                <p className="mt-2 text-base">
                  Clínica de fonoaudiologia
                  {clinic.cnpj ? (
                    <>
                      {' · '}
                      <span className="whitespace-nowrap">
                        CNPJ {formatCnpj(clinic.cnpj)}
                      </span>
                    </>
                  ) : null}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-base">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                  {clinic.neighborhood}, {place}
                </p>
                <SocialLinks
                  instagram={clinic.instagram}
                  website={clinic.website}
                  className="mt-3 justify-center sm:justify-start"
                />
              </div>
            </div>
          </header>

          <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
            <section className="space-y-8 rounded-3xl border border-neutral-200 p-6 sm:p-8">
              {clinic.bio && (
                <div>
                  <h2 className={SECTION_TITLE}>Sobre</h2>
                  <p className="mt-3 whitespace-pre-line text-base leading-relaxed text-neutral-800">
                    {clinic.bio}
                  </p>
                </div>
              )}

              {services.length > 0 && (
                <div>
                  <h2 className={SECTION_TITLE}>Atendimentos</h2>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {services.map((label) => (
                      <li
                        key={label}
                        className="rounded-full bg-[color:var(--clinic-soft)] px-3 py-1 text-sm font-semibold text-[color:var(--clinic-on-soft)]"
                      >
                        {label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h2 className={SECTION_TITLE}>Onde fica</h2>
                {/* Address as text too, not only in the map link (accessibility). */}
                <p className="mt-3 text-base text-neutral-800">
                  {formatAddress(address)}
                </p>
                {clinic.hours && (
                  <p className="mt-2 inline-flex items-start gap-2 text-base text-neutral-800">
                    <Clock className="mt-1 h-4 w-4 shrink-0" aria-hidden />
                    {clinic.hours}
                  </p>
                )}
                {clinic.phone && (
                  <p className="mt-2 flex items-center gap-2 text-base text-neutral-800">
                    <Phone className="h-4 w-4 shrink-0" aria-hidden />
                    <a
                      href={`tel:+55${clinic.phone}`}
                      className={`rounded-sm underline underline-offset-2 ${focusRing}`}
                    >
                      {formatPhone(clinic.phone)}
                    </a>
                  </p>
                )}
              </div>

              {clinic.team.length > 0 && (
                <div>
                  <h2 className={SECTION_TITLE}>Equipe</h2>
                  <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                    {clinic.team.map((member) => (
                      <li key={member.slug}>
                        <Link
                          href={profilePath(member.slug)}
                          className={`flex items-center gap-3 rounded-2xl border border-neutral-200 p-3 transition-colors hover:bg-neutral-50 ${focusRing}`}
                        >
                          <ProfileAvatar
                            name={member.displayName}
                            photoUrl={member.photoUrl}
                            size="md"
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-neutral-900">
                              {member.displayName}
                            </span>
                            <span className="block text-sm text-neutral-600">
                              CRFa {member.crfa}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <aside className="md:sticky md:top-28 md:self-start">
              <div className="rounded-3xl border border-neutral-200 p-6">
                <h2 className="font-display text-xl font-bold">
                  Fale com a clínica
                </h2>
                <p className="mt-2 text-sm text-neutral-600">
                  A conversa é direto no WhatsApp da clínica.
                </p>
                <WhatsAppButton
                  whatsapp={clinic.whatsapp}
                  size="lg"
                  className="mt-5 hidden w-full md:inline-flex"
                />
                <a
                  href={mapsUrl(address)}
                  target="_blank"
                  rel={OUTBOUND_REL}
                  className={`${SECONDARY} mt-3 w-full`}
                >
                  <Navigation className="h-5 w-5" aria-hidden />
                  Como chegar
                </a>
                <ShareProfileButton
                  url={url}
                  title={`${clinic.name} · Fonoaudiologia`}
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
            As informações desta página são publicadas e mantidas pela própria
            clínica.
          </p>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden">
        <WhatsAppButton
          whatsapp={clinic.whatsapp}
          size="lg"
          className="w-full"
        />
      </div>

      <LandingFooter />
    </div>
  );
}
