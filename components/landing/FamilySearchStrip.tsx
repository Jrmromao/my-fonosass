import { CitySearch } from '@/components/public-profile/CitySearch';
import { isPublicProfileEnabled } from '@/lib/features';

/**
 * City search for families, right below the hero: the rest of the landing
 * speaks to professionals. Hidden while the public profile is off.
 */
export default function FamilySearchStrip() {
  if (!isPublicProfileEnabled()) return null;

  return (
    <section
      id="encontrar"
      aria-labelledby="encontrar-titulo"
      className="scroll-mt-24 pb-12"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="rounded-3xl bg-sun-300 px-5 py-6 sm:px-8">
          <h2
            id="encontrar-titulo"
            className="font-display text-xl font-bold text-violet-950 md:text-2xl"
          >
            Procura fonoaudiologia para uma criança?
          </h2>
          <p className="mb-4 mt-1 text-sm text-violet-950">
            Busque profissionais por estado e cidade e fale direto pelo
            WhatsApp.
          </p>
          <CitySearch />
        </div>
      </div>
    </section>
  );
}
