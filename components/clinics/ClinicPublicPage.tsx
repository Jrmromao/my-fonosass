import { ShareProfileButton } from '@/components/public-profile/ShareProfileButton';
import { WhatsAppIcon } from '@/components/public-profile/WhatsAppIcon';
import { CLINIC_WHATSAPP_GREETING } from '@/lib/clinics/options';
import { whatsappLink } from '@/lib/public-profile/whatsapp';
import { Logo } from '@/components/brand/Logo';
import { SocialLinks } from '@/components/public-profile/SocialLinks';
import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { formatAddress, mapsUrl } from '@/lib/clinics/address';
import { formatCnpj } from '@/lib/clinics/cnpj';
import { amenityLabel } from '@/lib/clinics/amenities';
import { ageGroupsPhrase, serviceInfo } from '@/lib/clinics/services';
import { themeStyle } from '@/lib/clinics/themes';
import type { PublicClinicView } from '@/lib/clinics/service';
import { cityPath, profilePath } from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { OUTBOUND_REL } from '@/lib/public-profile/social';
import { shortHandleUrl } from '@/lib/public-profile/shortLink';
import { formatWhatsapp } from '@/lib/public-profile/whatsapp';
import { generateBreadcrumbStructuredData } from '@/lib/seo-utils';
import { safeJsonLd } from '@/lib/security/jsonLd';
import { Check, Clock, MapPin, Navigation, Phone } from 'lucide-react';
import Link from 'next/link';
import { ClinicPhotoCarousel } from './ClinicPhotoCarousel';
import { ClinicSectionNav, type ClinicSection } from './ClinicSectionNav';
import { ClinicTeamGrid } from './ClinicTeamGrid';
import { ExpandableText } from './ExpandableText';

// Colors come from the clinic theme (CSS variables set on the page wrapper,
// lib/clinics/themes.ts). The WhatsApp button keeps the WhatsApp green.
const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--clinic-ring)] focus-visible:ring-offset-2';

const SECONDARY = `inline-flex h-12 items-center justify-center gap-2 rounded-md border-2 border-[color:var(--clinic-primary)] bg-white px-6 text-base font-semibold text-[color:var(--clinic-primary)] transition-colors hover:bg-[color:var(--clinic-soft)] ${focusRing}`;

const SECTION_TITLE =
  'font-display text-2xl font-bold text-[color:var(--clinic-primary)]';

/** Every section leaves room for the sticky clinic header when jumped to. */
const SECTION = 'scroll-mt-32 py-8 sm:py-10';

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
    .map(serviceInfo)
    .filter((x): x is { label: string; description: string } => !!x);
  const whoFor = ageGroupsPhrase(clinic.ageGroups);
  // Online / at home from the "Estrutura" list, shown next to the hours.
  const alsoOffers = [
    clinic.amenities.includes('ONLINE') ? 'Atendimento online' : null,
    clinic.amenities.includes('DOMICILIAR') ? 'Atendimento domiciliar' : null,
  ].filter((x): x is string => !!x);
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
  const whatsappHref = whatsappLink(clinic.whatsapp, CLINIC_WHATSAPP_GREETING);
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
              {clinic.logoUrl ? (
                <img
                  src={clinic.logoUrl}
                  alt={`Logo da ${clinic.name}`}
                  width={128}
                  height={128}
                  className="h-24 w-24 shrink-0 rounded-2xl bg-white object-cover shadow-md sm:h-28 sm:w-28"
                />
              ) : null}
              <div className="min-w-0">
                <h1
                  id="clinic-name"
                  className="font-display text-4xl font-bold leading-tight md:text-5xl"
                >
                  {clinic.name}
                </h1>
                <p className="mt-2 text-lg md:text-xl">
                  {whoFor
                    ? `Fonoaudiologia para ${whoFor} em ${place}`
                    : `Clínica de fonoaudiologia em ${place}`}
                </p>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-base opacity-90">
                  <li className="inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                    {clinic.neighborhood}
                  </li>
                  {clinic.hours && (
                    <li className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4 shrink-0" aria-hidden />
                      {clinic.hours}
                    </li>
                  )}
                  {alsoOffers.map((item) => (
                    <li key={item} className="inline-flex items-center gap-1.5">
                      <Check className="h-4 w-4 shrink-0" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex flex-wrap gap-3">
                  <WhatsAppButton
                    whatsapp={clinic.whatsapp}
                    greeting={CLINIC_WHATSAPP_GREETING}
                    size="lg"
                  />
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
              <div className="py-6 sm:py-8">
                <h2 className="sr-only">Apresentação</h2>
                <div className="max-w-3xl">
                  <ExpandableText
                    text={clinic.bio}
                    lines={3}
                    className="text-lg leading-relaxed text-neutral-800"
                  />
                </div>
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
              <AboutBody clinic={clinic} amenities={amenities} />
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
              {whoFor && (
                <p className="mt-2 text-base text-neutral-700">
                  Para {whoFor}.
                </p>
              )}
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((svc) => (
                  <li
                    key={svc.label}
                    className="rounded-2xl bg-[color:var(--clinic-soft)] px-5 py-4 text-[color:var(--clinic-on-soft)]"
                  >
                    <p className="font-display text-lg font-bold">
                      {svc.label}
                    </p>
                    {svc.description && (
                      <p className="mt-1 text-sm leading-relaxed">
                        {svc.description}
                      </p>
                    )}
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
              <ClinicTeamGrid
                team={clinic.team}
                clinicWhatsapp={clinic.whatsapp}
                theme={clinic.theme}
              />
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
            <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,1fr)_340px]">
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
                  greeting={CLINIC_WHATSAPP_GREETING}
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
                  url={shortHandleUrl(clinic.handle) ?? url}
                  title={`${clinic.name} · Fonoaudiologia`}
                  label="Compartilhar página"
                  className="mt-3 w-full"
                />
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Footer: the clinic first; Almanaque only signs the page. */}
      <footer className="border-t-4 border-[color:var(--clinic-primary)] bg-neutral-50">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-6 py-8 md:flex-row md:items-start md:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              {clinic.logoUrl && (
                <img
                  src={clinic.logoUrl}
                  alt=""
                  width={56}
                  height={56}
                  loading="lazy"
                  className="h-14 w-14 shrink-0 rounded-xl bg-white object-cover"
                />
              )}
              <div className="min-w-0 text-sm text-neutral-600">
                <p className="font-display text-lg font-bold text-neutral-900">
                  {clinic.name}
                </p>
                <p className="mt-1 max-w-xl text-pretty">
                  {formatAddress(address)}
                </p>
                {clinic.hours && <p>{clinic.hours}</p>}
              </div>
            </div>
            <nav
              aria-label="Links do rodapé"
              className="flex flex-col gap-2 text-sm text-neutral-700 md:items-end"
            >
              {cityHref && (
                <Link
                  href={cityHref}
                  className={`rounded-sm hover:text-neutral-900 hover:underline ${focusRing}`}
                >
                  Fonoaudiologia em {place}
                </Link>
              )}
              <Link
                href="/privacidade"
                className={`rounded-sm hover:text-neutral-900 hover:underline ${focusRing}`}
              >
                Privacidade
              </Link>
              <Link
                href="/termos"
                className={`rounded-sm hover:text-neutral-900 hover:underline ${focusRing}`}
              >
                Termos de uso
              </Link>
            </nav>
          </div>
          <div className="flex flex-col gap-4 border-t border-neutral-200 py-5 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} {clinic.name}
              {clinic.cnpj ? ` · CNPJ ${formatCnpj(clinic.cnpj)}` : ''}
              <span className="block">
                Conteúdo publicado e mantido pela clínica.
              </span>
            </p>
            <p className="flex items-center gap-2">
              Desenvolvido por
              <Logo size="sm" />
            </p>
          </div>
        </div>
      </footer>

      <div
        data-bottom-bar
        className="fixed inset-x-0 bottom-0 z-30 border-t border-neutral-200 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden"
      >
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

/**
 * Body of "Sobre a clínica". Row 1: photos and the short facts side by side
 * (similar heights, so no empty column). Row 2: the story across the width,
 * clamped to a few lines with "Ler mais" (a long story used to stretch the
 * row and leave white space under the photos).
 */
function AboutBody({
  clinic,
  amenities,
}: {
  clinic: PublicClinicView;
  amenities: string[];
}) {
  const hasFacts =
    !!clinic.foundedYear || !!clinic.techLead || amenities.length > 0;
  const withPhotos = clinic.photos.length > 0;
  const besidePhotos = withPhotos && hasFacts;
  const facts = hasFacts && (
    <dl
      className={`grid content-center gap-x-8 gap-y-5 rounded-3xl bg-[color:var(--clinic-soft)] p-5 text-[color:var(--clinic-on-soft)] sm:p-6 ${besidePhotos ? 'h-full sm:grid-cols-2' : 'sm:grid-cols-[auto_auto_minmax(0,1fr)]'}`}
    >
      {clinic.foundedYear && (
        <div>
          <dt className="text-sm font-semibold opacity-80">Atendendo desde</dt>
          <dd className="font-display text-2xl font-bold">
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
        <div className={besidePhotos ? 'sm:col-span-2' : ''}>
          <dt className="text-sm font-semibold opacity-80">Estrutura</dt>
          <dd>
            <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {amenities.map((label) => (
                <li key={label} className="flex items-center gap-1.5 text-sm">
                  <Check className="h-4 w-4 shrink-0" aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      )}
    </dl>
  );
  const photos = withPhotos && (
    <div className={besidePhotos ? '' : 'max-w-3xl'}>
      <h3 className="sr-only">Nosso espaço</h3>
      <ClinicPhotoCarousel photos={clinic.photos} clinicName={clinic.name} />
    </div>
  );
  return (
    <div className="mt-5 space-y-8">
      {besidePhotos ? (
        <div className="grid items-stretch gap-6 lg:grid-cols-2">
          {photos}
          {facts}
        </div>
      ) : (
        <>
          {facts}
          {photos}
        </>
      )}
      {clinic.story && (
        <div className="max-w-3xl">
          <h3 className="text-lg font-semibold text-neutral-900">
            Nossa história
          </h3>
          <ExpandableText
            text={clinic.story}
            lines={4}
            moreLabel="Ler a história completa"
            className="mt-2 text-base leading-relaxed text-neutral-800"
          />
        </div>
      )}
    </div>
  );
}
