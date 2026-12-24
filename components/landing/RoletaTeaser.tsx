import RoletaWheelSvg from '@/components/games/RoletaWheelSvg';
import EmailCaptureForm from '@/components/leads/EmailCaptureForm';
import { ROLETA_CONFIGS } from '@/lib/games/roletaWords';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

const CTA_CLASS =
  'inline-flex items-center gap-2 rounded-md bg-coral-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

export default function RoletaTeaser() {
  const words = ROLETA_CONFIGS.s.words;

  return (
    <section
      aria-labelledby="roleta-titulo"
      className="border-t border-violet-200 bg-violet-50 py-16 md:py-20"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2
            id="roleta-titulo"
            className="font-display text-3xl font-bold text-violet-950"
          >
            Roleta dos Fonemas
          </h2>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-neutral-600">
            Um jogo gratuito para abrir a sessão: gire a roleta, leia a palavra
            em voz alta e convide a criança a repetir. São dez fonemas
            disponíveis, e o jogo funciona no celular, no tablet ou no
            computador, sem cadastro.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link href="/jogos/roleta/s" className={CTA_CLASS}>
              Jogar a roleta do /s/
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/blog/roleta-dos-fonemas-na-sessao"
              className="text-sm font-medium text-neutral-700 underline decoration-neutral-300 underline-offset-4 transition-colors hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
            >
              Como usar na sessão
            </Link>
          </div>
          <div className="mt-8 max-w-lg">
            <EmailCaptureForm source="landing" />
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="relative mx-auto aspect-square w-full max-w-[300px]">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1 left-1/2 h-5 w-[82%] -translate-x-1/2 rounded-full bg-violet-950/15 blur-md"
            />
            <div className="absolute inset-0 overflow-hidden rounded-full shadow-sm">
              <RoletaWheelSvg words={words} />
            </div>
            <div className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 drop-shadow-md">
              <svg
                width="34"
                height="40"
                viewBox="0 0 40 48"
                aria-hidden="true"
              >
                <path
                  d="M20 44 L5 12 Q2 5 9 5 H31 Q38 5 35 12 Z"
                  className="fill-coral-700 stroke-white"
                  strokeWidth="3.5"
                  strokeLinejoin="round"
                />
                <circle cx="20" cy="15" r="4.2" className="fill-white" />
              </svg>
            </div>
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div className="relative flex h-[56px] w-[56px] items-center justify-center rounded-full border-[3px] border-white bg-coral-700 shadow-sm">
                <span className="font-mono text-sm font-semibold text-white">
                  /s/
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
