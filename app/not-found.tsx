import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { LIBRARY_PATH } from '@/lib/libraryUrl';
import Link from 'next/link';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <SharedNavbar />
      <main id="main-content" className="pb-16 pt-24 md:pb-20 md:pt-28">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-3xl bg-sun-300 px-6 py-10 sm:px-10 sm:py-14">
            <span
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-16 h-56 w-56 rounded-full bg-white/35"
            />
            <div className="relative">
              <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
                Página não encontrada
              </h1>
              <p className="mt-3 max-w-xl text-base text-violet-950">
                O endereço pode ter mudado ou ter sido digitado com algum erro.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/"
                  className={`inline-flex h-11 items-center rounded-md bg-coral-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-coral-800 ${focusRing}`}
                >
                  Ir para a página inicial
                </Link>
                <Link
                  href={LIBRARY_PATH}
                  className={`inline-flex h-11 items-center rounded-md bg-white px-5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-neutral-50 ${focusRing}`}
                >
                  Ver atividades
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
