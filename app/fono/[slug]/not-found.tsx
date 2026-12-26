import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { CitySearch } from '@/components/public-profile/CitySearch';
import { MissingHandleTitle } from '@/components/public-profile/MissingHandleTitle';
import { isPublicProfileEnabled } from '@/lib/features';
import Link from 'next/link';

const linkClass =
  'rounded-sm font-semibold underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/**
 * A /@handle with no published page. The text is the same for a handle that
 * never existed and for an unpublished profile.
 */
export default function ProfileNotFound() {
  const searchOn = isPublicProfileEnabled();

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <SharedNavbar />
      <main id="main-content" className="pb-16 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-sun-300 px-6 py-8 sm:px-10 sm:py-12">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/35"
            />
            <div className="relative">
              <MissingHandleTitle />
              <p className="mt-3 max-w-xl text-base text-violet-950">
                Este perfil não existe ou não está publicado. Confira se o
                endereço foi digitado corretamente.
              </p>
              {searchOn && (
                <div className="mt-8">
                  <h2 className="mb-3 text-base font-bold text-violet-950">
                    Procure por cidade
                  </h2>
                  <CitySearch />
                </div>
              )}
            </div>
          </div>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-neutral-700">
            <Link href="/" className={linkClass}>
              Ir para a página inicial
            </Link>
            {searchOn && (
              <Link href="/#perfil-publico" className={linkClass}>
                É da área? Conheça o perfil público
              </Link>
            )}
          </p>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
