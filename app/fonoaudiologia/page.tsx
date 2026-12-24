import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { CityList } from '@/components/public-profile/CityList';
import { CitySearch } from '@/components/public-profile/CitySearch';
import { isPublicProfileEnabled } from '@/lib/features';
import { CITY_PAGES_PATH } from '@/lib/public-profile/options';
import { listCitiesWithProfiles } from '@/lib/public-profile/service';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const revalidate = 300;

export const metadata: Metadata = {
  title: 'Encontre fonoaudiologia perto de você',
  description:
    'Busque fonoaudiólogas e fonoaudiólogos por estado e cidade, veja especialidades e formas de atendimento e fale direto pelo WhatsApp.',
  alternates: { canonical: CITY_PAGES_PATH },
};

/** Search by state and city (entry point for parents). */
export default async function FonoaudiologiaSearchPage() {
  if (!isPublicProfileEnabled()) notFound();
  const cities = await listCitiesWithProfiles();

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <SharedNavbar />
      <main id="main-content" className="pb-16 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <header className="relative overflow-hidden rounded-3xl bg-sun-300 px-6 py-8 sm:px-10 sm:py-12">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/35"
            />
            <div className="relative">
              <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
                Encontre fonoaudiologia perto de você
              </h1>
              <p className="mt-2 max-w-2xl text-base text-violet-950">
                Escolha o estado e a cidade para ver profissionais, suas
                especialidades e formas de atendimento.
              </p>
              <div className="mt-6">
                <CitySearch />
              </div>
            </div>
          </header>

          <section className="mt-10">
            <h2 className="mb-6 font-display text-2xl font-bold">
              Cidades com profissionais
            </h2>
            {cities.length > 0 ? (
              <CityList cities={cities} />
            ) : (
              <p className="rounded-3xl border border-neutral-200 p-8 text-base text-neutral-600">
                Ainda não há perfis publicados. Volte em breve.
              </p>
            )}
          </section>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
