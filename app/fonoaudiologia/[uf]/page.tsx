import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { CityList } from '@/components/public-profile/CityList';
import { CitySearch } from '@/components/public-profile/CitySearch';
import { isPublicProfileEnabled } from '@/lib/features';
import { UFS, isUfCode } from '@/lib/geo/ufs';
import { CITY_PAGES_PATH } from '@/lib/public-profile/options';
import { listCitiesWithProfiles } from '@/lib/public-profile/service';
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const revalidate = 300;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

interface PageProps {
  params: Promise<{ uf: string }>;
}

function resolveUf(param: string) {
  if (!isPublicProfileEnabled() || param !== param.toLowerCase()) return null;
  const code = param.toUpperCase();
  return isUfCode(code) ? UFS.find((u) => u.code === code)! : null;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const uf = resolveUf((await params).uf);
  if (!uf) return { title: 'Página não encontrada' };
  return {
    title: `Fonoaudiologia em ${uf.name}`,
    description: `Cidades de ${uf.name} com fonoaudiólogas e fonoaudiólogos no Almanaque da Fala. Fale direto pelo WhatsApp.`,
    alternates: { canonical: `${CITY_PAGES_PATH}/${uf.code.toLowerCase()}` },
  };
}

/** One state: search preselected and the cities that have profiles. */
export default async function StatePage({ params }: PageProps) {
  const uf = resolveUf((await params).uf);
  if (!uf) notFound();
  const cities = await listCitiesWithProfiles(uf.code);

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <SharedNavbar />
      <main id="main-content" className="pb-16 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <Link
            href={CITY_PAGES_PATH}
            className={`mb-4 inline-flex items-center gap-1.5 rounded-sm text-sm font-semibold text-neutral-700 hover:text-neutral-900 ${focusRing}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Todos os estados
          </Link>
          <header className="relative overflow-hidden rounded-3xl bg-sun-300 px-6 py-8 sm:px-10 sm:py-10">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/35"
            />
            <div className="relative">
              <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
                Fonoaudiologia em {uf.name}
              </h1>
              <div className="mt-6">
                <CitySearch initialUf={uf.code} />
              </div>
            </div>
          </header>

          <section className="mt-10">
            <h2 className="mb-6 font-display text-2xl font-bold">
              Cidades com profissionais
            </h2>
            {cities.length > 0 ? (
              <CityList cities={cities} showState={false} />
            ) : (
              <p className="rounded-3xl border border-neutral-200 p-8 text-base text-neutral-600">
                Ainda não há perfis publicados em {uf.name}. Volte em breve.
              </p>
            )}
          </section>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
