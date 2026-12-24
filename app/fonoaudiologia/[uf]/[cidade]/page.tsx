import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { CitySearch } from '@/components/public-profile/CitySearch';
import { ProfileAvatar } from '@/components/public-profile/ProfileAvatar';
import { ProfileChips } from '@/components/public-profile/ProfileChips';
import { WhatsAppButton } from '@/components/public-profile/WhatsAppButton';
import { listCityClinics } from '@/lib/clinics/service';
import { isClinicsEnabled, isPublicProfileEnabled } from '@/lib/features';
import { findCityBySlug, type City } from '@/lib/geo/municipios';
import { isUfCode, type UfCode } from '@/lib/geo/ufs';
import {
  CITY_INDEX_MIN_PROFILES,
  MODALITIES,
  SPECIALTIES,
  cityPath,
  profilePath,
} from '@/lib/public-profile/options';
import { SITE_URL } from '@/lib/public-profile/ownerView';
import { cityFiltersSchema } from '@/lib/public-profile/schema';
import { listCityProfiles } from '@/lib/public-profile/service';
import { generateBreadcrumbStructuredData } from '@/lib/seo-utils';
import { safeJsonLd } from '@/lib/security/jsonLd';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

interface PageProps {
  params: Promise<{ uf: string; cidade: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function resolveCity(
  ufParam: string,
  citySlug: string
): { uf: UfCode; city: City } | null {
  if (!isPublicProfileEnabled()) return null;
  const uf = ufParam.toUpperCase();
  if (ufParam !== ufParam.toLowerCase() || !isUfCode(uf)) return null;
  const city = findCityBySlug(uf, citySlug);
  return city ? { uf, city } : null;
}

const first = (v: string | string[] | undefined) =>
  Array.isArray(v) ? v[0] : v;

const load = cache(async (ufParam: string, citySlug: string, query: string) => {
  const place = resolveCity(ufParam, citySlug);
  if (!place) return null;
  const params = new URLSearchParams(query);
  const filters = cityFiltersSchema.parse({
    especialidade: params.get('especialidade') ?? undefined,
    modalidade: params.get('modalidade') ?? undefined,
    pagina: params.get('pagina') ?? undefined,
  });
  const listing = await listCityProfiles({
    uf: place.uf,
    cityIbgeCode: place.city.code,
    specialty: filters.especialidade,
    modality: filters.modalidade,
    page: filters.pagina,
  });
  // Clinics of the city (docs/specs/clinicas, R8): first page only.
  const clinics =
    isClinicsEnabled() && filters.pagina === 1
      ? await listCityClinics(place.uf, place.city.code)
      : [];
  return { ...place, filters, listing, clinics };
});

function queryOf(sp: Record<string, string | string[] | undefined>): string {
  const q = new URLSearchParams();
  for (const key of ['especialidade', 'modalidade', 'pagina']) {
    const v = first(sp[key]);
    if (v) q.set(key, v);
  }
  return q.toString();
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const { uf, cidade } = await params;
  const data = await load(uf, cidade, queryOf(await searchParams));
  if (!data) return { title: 'Página não encontrada' };
  const place = `${data.city.name}/${data.uf}`;
  const path = cityPath(data.uf, data.city.slug);
  const filtered = !!(
    data.filters.especialidade ||
    data.filters.modalidade ||
    data.filters.pagina > 1
  );
  const indexable =
    data.listing.cityTotal >= CITY_INDEX_MIN_PROFILES && !filtered;
  return {
    title: `Fonoaudiologia em ${place}`,
    description: `Fonoaudiólogos que atendem em ${place}. Veja especialidades, faixas etárias e formas de atendimento, e fale direto pelo WhatsApp.`,
    alternates: { canonical: path },
    robots: indexable ? undefined : { index: false, follow: true },
  };
}

export default async function CityPage({ params, searchParams }: PageProps) {
  const { uf, cidade } = await params;
  const sp = await searchParams;
  const data = await load(uf, cidade, queryOf(sp));
  if (!data) notFound();

  const { city, listing, filters } = data;
  const place = `${city.name}/${data.uf}`;
  const base = cityPath(data.uf, city.slug);
  const href = (next: {
    especialidade?: string;
    modalidade?: string;
    pagina?: number;
  }) => {
    const q = new URLSearchParams();
    const especialidade =
      'especialidade' in next ? next.especialidade : filters.especialidade;
    const modalidade =
      'modalidade' in next ? next.modalidade : filters.modalidade;
    if (especialidade) q.set('especialidade', especialidade);
    if (modalidade) q.set('modalidade', modalidade);
    if (next.pagina && next.pagina > 1) q.set('pagina', String(next.pagina));
    const s = q.toString();
    return s ? `${base}?${s}` : base;
  };

  const pill = (active: boolean) =>
    `inline-flex items-center rounded-full border px-3 py-1.5 text-sm ${focusRing} ${
      active
        ? 'border-coral-500 bg-coral-50 text-coral-800'
        : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
    }`;

  const breadcrumb = generateBreadcrumbStructuredData([
    { name: 'Início', url: SITE_URL },
    { name: `Fonoaudiologia em ${place}`, url: `${SITE_URL}${base}` },
  ]);

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumb) }}
      />
      <SharedNavbar />

      <main id="main-content" className="pb-16 pt-28 md:pb-20 md:pt-32">
        <div className="mx-auto max-w-5xl px-6">
          <header className="relative overflow-hidden rounded-3xl bg-sun-300 px-6 py-8 sm:px-10 sm:py-10">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/35"
            />
            <div className="relative">
              <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
                Fonoaudiologia em {place}
              </h1>
              <p className="mt-2 max-w-2xl text-base text-violet-950">
                Profissionais que atendem em {city.name}. Escolha pela
                especialidade ou forma de atendimento e fale direto pelo
                WhatsApp.
              </p>
              <div className="mt-6">
                <CitySearch initialUf={data.uf} initialCityCode={city.code} />
              </div>
            </div>
          </header>

          <div className="mt-8 space-y-3">
            <div
              className="flex flex-wrap gap-2"
              aria-label="Filtrar por especialidade"
            >
              <Link
                href={href({ especialidade: undefined })}
                className={pill(!filters.especialidade)}
              >
                Todas
              </Link>
              {SPECIALTIES.map((s) => (
                <Link
                  key={s.value}
                  href={href({ especialidade: s.value })}
                  className={pill(filters.especialidade === s.value)}
                >
                  {s.label}
                </Link>
              ))}
            </div>
            <div
              className="flex flex-wrap gap-2"
              aria-label="Filtrar por forma de atendimento"
            >
              <Link
                href={href({ modalidade: undefined })}
                className={pill(!filters.modalidade)}
              >
                Todas as formas
              </Link>
              {MODALITIES.map((m) => (
                <Link
                  key={m.value}
                  href={href({ modalidade: m.value })}
                  className={pill(filters.modalidade === m.value)}
                >
                  {m.label}
                </Link>
              ))}
            </div>
          </div>

          {data.clinics.length > 0 && (
            <section aria-labelledby="clinicas" className="mt-10">
              <h2 id="clinicas" className="font-display text-2xl font-bold">
                Clínicas
              </h2>
              <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                {data.clinics.map((c) => (
                  <li key={c.handle}>
                    <Link
                      href={profilePath(c.handle)}
                      className={`flex items-center gap-4 rounded-3xl border border-neutral-200 p-5 transition-colors hover:bg-neutral-50 ${focusRing}`}
                    >
                      <ProfileAvatar
                        name={c.name}
                        photoUrl={c.logoUrl}
                        size="md"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-display text-lg font-bold text-neutral-900">
                          {c.name}
                        </span>
                        <span className="block text-sm text-neutral-600">
                          {c.neighborhood}
                          {c.teamSize > 0
                            ? ` · ${c.teamSize} ${c.teamSize === 1 ? 'profissional' : 'profissionais'}`
                            : ''}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {listing.profiles.length === 0 ? (
            <p className="mt-10 rounded-3xl border border-neutral-200 p-8 text-base text-neutral-600">
              Ainda não há profissionais com perfil publicado
              {filters.especialidade || filters.modalidade
                ? ' com esses filtros'
                : ''}{' '}
              em {city.name}. Volte em breve.
            </p>
          ) : (
            <ul className="mt-10 grid gap-4 sm:grid-cols-2">
              {listing.profiles.map((p) => (
                <li
                  key={p.slug}
                  className="flex flex-col rounded-3xl border border-neutral-200 p-6"
                >
                  <div className="flex items-center gap-4">
                    <ProfileAvatar
                      name={p.displayName}
                      photoUrl={p.photoUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-xl font-bold">
                        <Link
                          href={profilePath(p.slug)}
                          className={`rounded-sm hover:underline ${focusRing}`}
                        >
                          {p.displayName}
                        </Link>
                      </h2>
                      <p className="text-sm text-neutral-600">
                        @{p.slug} ·{' '}
                        <span className="whitespace-nowrap">CRFa {p.crfa}</span>
                      </p>
                      {p.neighborhood && (
                        <p className="text-sm text-neutral-600">
                          {p.neighborhood}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex-1">
                    <ProfileChips
                      specialties={p.specialties}
                      modalities={p.modalities}
                    />
                  </div>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <WhatsAppButton whatsapp={p.whatsapp} />
                    <Link
                      href={profilePath(p.slug)}
                      className={`inline-flex h-11 items-center justify-center rounded-md border border-neutral-300 px-5 text-sm font-semibold hover:bg-neutral-50 ${focusRing}`}
                    >
                      Ver perfil
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {listing.totalPages > 1 && (
            <nav
              aria-label="Paginação"
              className="mt-10 flex items-center justify-between text-sm"
            >
              {listing.page > 1 ? (
                <Link
                  href={href({ pagina: listing.page - 1 })}
                  className={`rounded-sm hover:underline ${focusRing}`}
                >
                  Anterior
                </Link>
              ) : (
                <span />
              )}
              <span className="text-neutral-600">
                Página {listing.page} de {listing.totalPages}
              </span>
              {listing.page < listing.totalPages ? (
                <Link
                  href={href({ pagina: listing.page + 1 })}
                  className={`rounded-sm hover:underline ${focusRing}`}
                >
                  Próxima
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
