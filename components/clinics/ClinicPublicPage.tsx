import { ProfileAvatar } from '@/components/public-profile/ProfileAvatar';
import { ShareProfileButton } from '@/components/public-profile/ShareProfileButton';
import { WhatsAppIcon } from '@/components/public-profile/WhatsAppIcon';
import { WHATSAPP_GREETING } from '@/lib/public-profile/options';
import { whatsappLink } from '@/lib/public-profile/whatsapp';
import { SocialLinks } from '@/components/public-profile/SocialLinks';
import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { formatAddress, mapsUrl } from '@/lib/clinics/address';
import { formatCnpj } from '@/lib/clinics/cnpj';
import { amenityLabel } from '@/lib/clinics/amenities';
import { serviceLabel } from '@/lib/clinics/services';
import { themeStyle } from '@/lib/clinics/themes';
import type { PublicClinicView } from '@/lib/clinics/service';
import { cityPath, profilePath } from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { OUTBOUND_REL } from '@/lib/public-profile/social';
import { formatWhatsapp } from '@/lib/public-profile/whatsapp';
import { generateBreadcrumbStructuredData } from '@/lib/seo-utils';
import { safeJsonLd } from '@/lib/security/jsonLd';
import { Check, Clock, MapPin, Navigation, Phone } from 'lucide-react';
import Link from 'next/link';
import { ClinicSectionNav, type ClinicSection } from './ClinicSectionNav';

// Colors come from the clinic theme (CSS variables set on the page wrapper,
// lib/clinics/themes.ts). The WhatsApp button keeps the WhatsApp green.
const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--clinic-ring)] focus-visible:ring-offset-2';

const SECONDARY = `inline-flex h-12 items-center justify-center gap-2 rounded-md border-2 border-[color:var(--clinic-primary)] bg-white px-6 text-base font-semibold text-[color:var(--clinic-primary)] transition-colors hover:bg-[color:var(--clinic-soft)] ${focusRing}`;

const SECTION_TITLE =
  'font-display text-2xl font-bold text-[color:var(--clinic-primary)]';

/** Every section leaves room for the sticky clinic header when jumped to. */
const SECTION = 'scroll-mt-32 py-10 sm:py-14';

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

/**
 * Public page of a clinic at /@handle (docs/specs/clinicas R5, R6, R9;
 * docs/specs/clinica-site). Laid out as the clinic's own site: its header
 * with logo and tabs (anchors on one URL), a hero on the cover, then fixed
 * sections. The Almanaque da Fala brand moves to a small footer line.
 */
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
  const cityHref = clinic.citySlug
    ? cityPath(clinic.uf, clinic.citySlug)
    : null;
  const breadcrumb = generateBreadcrumbStructuredData([
    { name: 'Início', url: SITE_URL },
    ...(cityHref
      ? [{ name: `Fonoaudiologia em ${place}`, url: `${SITE_URL}${cityHref}` }]
      : []),
    { name: clinic.name, url },
  ]);

  // Tabs only for sections that have content.
  const amenities = clinic.amenities
    .map(amenityLabel)
    .filter((l): l is string => !!l);
  const hasAbout =
    !!clinic.story ||
    !!clinic.foundedYear ||
    !!clinic.techLead ||
    amenities.length > 0 ||
    clinic.photos.length > 0;
  const sections: ClinicSection[] = [
    { id: 'inicio', label: 'Início' },
    ...(hasAbout ? [{ id: 'sobre', label: 'Sobre' }] : []),
    ...(services.length ? [{ id: 'atendimentos', label: 'Atendimentos' }] : []),
    ...(clinic.team.length ? [{ id: 'equipe', label: 'Equipe' }] : []),
    { id: 'contato', label: 'Contato' },
  ];
  const whatsappHref = whatsappLink(clinic.whatsapp, WHATSAPP_GREETING);
  const hasCover = !!clinic.coverUrl;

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

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2"
      >
        Ir para o conteúdo
      </a>

      {/* The clinic's own header: logo, name, tabs, WhatsApp. */}
      <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
          <a
            href="#inicio"
            className={`flex min-w-0 items-center gap-3 rounded-md ${focusRing}`}
          >
            {clinic.logoUrl ? (
              <img
                src={clinic.logoUrl}
                alt=""
                width={40}
                height={40}
                className="h-10 w-10 shrink-0 rounded-full object-cover"
              />
            ) : (
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--clinic-primary)] font-display text-lg font-bold text-[color:var(--clinic-on-primary)]"
              >
                {clinic.name.trim().charAt(0).toUpperCase()}
              </span>
            )}
            <span className="truncate font-display text-lg font-bold text-neutral-900">
              {clinic.name}
            </span>
          </a>
          <ClinicSectionNav
            sections={sections}
            className="ml-auto hidden md:block"
          />
          <a
            href={whatsappHref}
            target="_blank"
            rel={OUTBOUND_REL}
            className="ml-auto inline-flex h-10 shrink-0 items-center gap-2 rounded-md bg-whatsapp-700 px-4 text-sm font-semibold text-white hover:bg-whatsapp-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-whatsapp-700 focus-visible:ring-offset-2 md:ml-0"
          >
            <WhatsAppIcon className="h-5 w-5" />
            <span className="hidden sm:inline">WhatsApp</span>
            <span className="sr-only sm:hidden">Falar no WhatsApp</span>
          </a>
        </div>
        <ClinicSectionNav
          sections={sections}
          className="border-t border-neutral-100 px-2 py-1.5 md:hidden"
        />
      </header>

      <main id="main-content">
        {previewBanner && (
          <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
            {previewBanner}
          </div>
        )}

        {/* Início: hero on the cover (or the theme color) */}
        <section
          id="inicio"
          aria-labelledby="clinic-name"
          className="scroll-mt-32"
        >
          <div
            className={`relative overflow-hidden ${
              hasCover
                ? 'text-white'
                : 'bg-[color:var(--clinic-soft)] text-[color:var(--clinic-on-soft)]'
            }`}
          >
            {hasCover && (
              <>
                <img
                  src={clinic.coverUrl!}
                  alt=""
                  width={1600}
                  height={600}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                {/* Single-color scrim so white text stays readable (AA). */}
                <span
                  aria-hidden
                  className="absolute inset-0 bg-neutral-950/60"
                />
              </>
            )}
            <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-4 py-14 sm:px-6 md:flex-row md:items-end md:py-24">
              <ProfileAvatar name={clinic.name} photoUrl={clinic.logoUrl} />
              <div className="min-w-0">
                <h1
                  id="clinic-name"
                  className="font-display text-4xl font-bold leading-tight md:text-5xl"
                >
                  {clinic.name}
                </h1>
                <p className="mt-2 text-lg">
                  Clínica de fonoaudiologia em {place}
                </p>
                <p className="mt-1 inline-flex items-center gap-1.5 text-base opacity-90">
                  <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                  {clinic.neighborhood}
                  {clinic.cnpj ? (
                    <span className="whitespace-nowrap">
                      {' · '}CNPJ {formatCnpj(clinic.cnpj)}
                    </span>
                  ) : null}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <WhatsAppButton whatsapp={clinic.whatsapp} size="lg" />
                  <a
                    href={mapsUrl(address)}
                    target="_blank"
                    rel={OUTBOUND_REL}
                    className={`inline-flex h-12 items-center justify-center gap-2 rounded-md border-2 px-6 text-base font-semibold transition-colors ${focusRing} ${
                      hasCover
                        ? 'border-white bg-transparent text-white hover:bg-white/10'
                        : 'border-[color:var(--clinic-primary)] bg-white text-[color:var(--clinic-primary)] hover:bg-white/80'
                    }`}
                  >
                    <Navigation className="h-5 w-5" aria-hidden />
                    Como chegar
                  </a>
                </div>
              </div>
            </div>
          </div>

          {clinic.bio && (
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className={SECTION}>
                <h2 className="sr-only">Apresentação</h2>
                <p className="max-w-3xl whitespace-pre-line text-xl leading-relaxed text-neutral-800">
                  {clinic.bio}
                </p>
              </div>
            </div>
          )}
        </section>

        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {hasAbout && (
            <section
              id="sobre"
              aria-labelledby="t-sobre"
              className={`${SECTION} border-t border-neutral-200`}
            >
              <h2 id="t-sobre" className={SECTION_TITLE}>
                Sobre a clínica
              </h2>
              <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="space-y-6">
                  {clinic.story && (
                    <div>
                      <h3 className="text-lg font-semibold text-neutral-900">
                        Nossa história
                      </h3>
                      <p className="mt-2 whitespace-pre-line text-base leading-relaxed text-neutral-800">
                        {clinic.story}
                      </p>
                    </div>
                  )}
                  {clinic.photos.length > 0 && (
                    <div>
                      <h3 className="text-lg font-semibold text-neutral-900">
                        Nosso espaço
                      </h3>
                      <ul className="mt-3 grid grid-cols-2 gap-3">
                        {clinic.photos.map((photo, i) => (
                          <li key={photo.id}>
                            <img
                              src={photo.url}
                              alt={`Foto ${i + 1} do espaço da ${clinic.name}`}
                              width={600}
                              height={450}
                              loading="lazy"
                              className="aspect-[4/3] w-full rounded-2xl object-cover"
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                {(clinic.foundedYear ||
                  clinic.techLead ||
                  amenities.length > 0) && (
                  <dl className="space-y-5 self-start rounded-3xl bg-[color:var(--clinic-soft)] p-6 text-[color:var(--clinic-on-soft)]">
                    {clinic.foundedYear && (
                      <div>
                        <dt className="text-sm font-semibold opacity-80">
                          Atendendo desde
                        </dt>
                        <dd className="font-display text-3xl font-bold">
                          {clinic.foundedYear}
                        </dd>
                      </div>
                    )}
                    {clinic.techLead && (
                      <div>
                        <dt className="text-sm font-semibold opacity-80">
                          Responsável técnica
                        </dt>
                        <dd className="text-base font-semibold">
                          {clinic.techLead.name}
                          <span className="block text-sm font-normal">
                            CRFa {clinic.techLead.crfa}
                          </span>
                        </dd>
                      </div>
                    )}
                    {amenities.length > 0 && (
                      <div>
                        <dt className="text-sm font-semibold opacity-80">
                          Estrutura
                        </dt>
                        <dd>
                          <ul className="mt-2 space-y-1.5">
                            {amenities.map((label) => (
                              <li
                                key={label}
                                className="flex items-start gap-2 text-base"
                              >
                                <Check
                                  className="mt-1 h-4 w-4 shrink-0"
                                  aria-hidden
                                />
                                {label}
                              </li>
                            ))}
                          </ul>
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </div>
            </section>
          )}

          {services.length > 0 && (
            <section
              id="atendimentos"
              aria-labelledby="t-atendimentos"
              className={`${SECTION} border-t border-neutral-200`}
            >
              <h2 id="t-atendimentos" className={SECTION_TITLE}>
                Atendimentos
              </h2>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((label) => (
                  <li
                    key={label}
                    className="rounded-2xl bg-[color:var(--clinic-soft)] px-5 py-4 text-base font-semibold text-[color:var(--clinic-on-soft)]"
                  >
                    {label}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {clinic.team.length > 0 && (
            <section
              id="equipe"
              aria-labelledby="t-equipe"
              className={`${SECTION} border-t border-neutral-200`}
            >
              <h2 id="t-equipe" className={SECTION_TITLE}>
                Equipe
              </h2>
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {clinic.team.map((member) => (
                  <li key={member.slug}>
                    <Link
                      href={profilePath(member.slug)}
                      className={`flex h-full flex-col items-center gap-3 rounded-3xl border border-neutral-200 p-6 text-center transition-colors hover:border-[color:var(--clinic-primary)] ${focusRing}`}
                    >
                      <ProfileAvatar
                        name={member.displayName}
                        photoUrl={member.photoUrl}
                      />
                      <span>
                        <span className="block font-display text-lg font-bold text-neutral-900">
                          {member.displayName}
                        </span>
                        <span className="block text-sm text-neutral-600">
                          Fonoaudiologia · CRFa {member.crfa}
                        </span>
                      </span>
                      {member.specialties.length > 0 && (
                        <span className="text-sm text-neutral-700">
                          {member.specialties.join(' · ')}
                        </span>
                      )}
                      <span className="mt-auto text-sm font-semibold text-[color:var(--clinic-primary)]">
                        Ver perfil
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section
            id="contato"
            aria-labelledby="t-contato"
            className={`${SECTION} border-t border-neutral-200`}
          >
            <h2 id="t-contato" className={SECTION_TITLE}>
              Contato e endereço
            </h2>
            <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
              <div className="space-y-4 text-base text-neutral-800">
                {/* Address as text too, not only in the map link (accessibility). */}
                <p className="flex items-start gap-2">
                  <MapPin className="mt-1 h-5 w-5 shrink-0" aria-hidden />
                  {formatAddress(address)}
                </p>
                {clinic.hours && (
                  <p className="flex items-start gap-2">
                    <Clock className="mt-1 h-5 w-5 shrink-0" aria-hidden />
                    {clinic.hours}
                  </p>
                )}
                {clinic.phone && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-5 w-5 shrink-0" aria-hidden />
                    <a
                      href={`tel:+55${clinic.phone}`}
                      className={`rounded-sm underline underline-offset-2 ${focusRing}`}
                    >
                      {formatPhone(clinic.phone)}
                    </a>
                  </p>
                )}
                <SocialLinks
                  instagram={clinic.instagram}
                  website={clinic.website}
                />
              </div>
              <div className="rounded-3xl border border-neutral-200 p-6">
                <p className="font-display text-lg font-bold">
                  Fale com a clínica
                </p>
                <p className="mt-1 text-sm text-neutral-600">
                  A conversa é direto no WhatsApp da clínica.
                </p>
                <WhatsAppButton
                  whatsapp={clinic.whatsapp}
                  size="lg"
                  className="mt-5 w-full"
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
            </div>
          </section>
        </div>
      </main>

      {/* Small footer: the page is the clinic's; Almanaque only signs it. */}
      <footer className="border-t border-neutral-200 bg-neutral-50">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-neutral-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {new Date().getFullYear()} {clinic.name}. As informações desta
            página são publicadas e mantidas pela própria clínica.
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {cityHref && (
              <Link
                href={cityHref}
                className={`rounded-sm hover:text-neutral-900 ${focusRing}`}
              >
                Fonoaudiologia em {place}
              </Link>
            )}
            <Link
              href="/privacidade"
              className={`rounded-sm hover:text-neutral-900 ${focusRing}`}
            >
              Privacidade
            </Link>
            <Link
              href="/"
              className={`rounded-sm hover:text-neutral-900 ${focusRing}`}
            >
              Página criada com{' '}
              <strong className="font-semibold">Almanaque da Fala</strong>
            </Link>
          </p>
        </div>
      </footer>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden">
        <a
          href={whatsappHref}
          target="_blank"
          rel={OUTBOUND_REL}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-whatsapp-700 text-base font-semibold text-white hover:bg-whatsapp-800"
        >
          <WhatsAppIcon className="h-6 w-6" />
          Falar no WhatsApp
        </a>
      </div>
    </div>
  );
}
