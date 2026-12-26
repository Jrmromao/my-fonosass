import { WhatsAppIcon } from '@/components/public-profile/WhatsAppIcon';
import { isPublicProfileEnabled } from '@/lib/features';
import { CITY_PAGES_PATH } from '@/lib/public-profile/options';
import { shortDomain } from '@/lib/public-profile/shortLink';
import { ArrowRight, MapPin, Search } from 'lucide-react';
import Link from 'next/link';

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

/** The example link: the short one when configured (encurtador-perfil, R8). */
function exampleLink(): string {
  return `${shortDomain() ?? 'almanaquedafala.com.br'}/@seu.nome`;
}

function benefits(): string[] {
  return [
    `Seu link próprio, ${exampleLink()}, para a bio do Instagram`,
    'Pais da sua cidade encontram você na busca por cidade',
    'Botão para falar direto no seu WhatsApp',
    'Folha "Para a família" com QR code para entregar junto com as atividades',
  ];
}

/**
 * Landing section for the public profile (docs/specs/perfil-publico): sells
 * it to professionals and points parents to the city search. Hidden while
 * the feature flag is off.
 */
export default function PublicProfileTeaser() {
  if (!isPublicProfileEnabled()) return null;

  return (
    <section
      id="perfil-publico"
      aria-labelledby="perfil-publico-titulo"
      className="border-t border-violet-200 py-16 md:py-20"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="text-sm font-semibold uppercase tracking-wide text-coral-800">
            Novo para assinantes
          </p>
          <h2
            id="perfil-publico-titulo"
            className="mt-2 font-display text-3xl font-bold text-violet-950"
          >
            Seu perfil público, para pais encontrarem você
          </h2>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-neutral-600">
            Além das atividades, a assinatura inclui uma página profissional com
            sua foto, suas áreas de atuação e um botão para falar no WhatsApp.
            Você decide quando publicar e pode tirar do ar quando quiser.
          </p>
          <ul className="mt-6 space-y-3">
            {benefits().map((b) => (
              <li
                key={b}
                className="flex items-start gap-3 text-base text-neutral-800"
              >
                <span
                  aria-hidden
                  className="mt-2 h-2 w-2 shrink-0 rounded-full bg-coral-500"
                />
                {b}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link
              href="#planos"
              className={`inline-flex items-center gap-2 rounded-md bg-coral-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-coral-800 ${focusRing}`}
            >
              Ver planos
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href={CITY_PAGES_PATH}
              className={`inline-flex items-center gap-2 rounded-sm text-sm font-medium text-neutral-700 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900 ${focusRing}`}
            >
              <Search className="h-4 w-4" aria-hidden />
              Procura fonoaudiologia? Busque por cidade
            </Link>
          </div>
        </div>

        {/* Illustrative card (not a real profile, not a link). */}
        <div className="lg:col-span-5" aria-hidden>
          <div className="mx-auto max-w-sm overflow-hidden rounded-3xl border border-neutral-200 bg-white shadow-sm">
            <div className="relative bg-sun-300 px-6 pb-6 pt-8 text-center">
              <span className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/35" />
              <span className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-violet-100 font-display text-3xl font-bold text-violet-950 ring-4 ring-white">
                S
              </span>
              <p className="relative mt-3 font-display text-xl font-bold text-violet-950">
                Seu nome
              </p>
              <p className="relative text-sm font-semibold text-violet-950/80">
                @seu.nome
              </p>
              <p className="relative mt-1 inline-flex items-center gap-1 text-sm text-violet-950">
                <MapPin className="h-3.5 w-3.5" />
                Sua cidade
              </p>
            </div>
            <div className="space-y-4 p-6">
              <div className="flex flex-wrap gap-2">
                {['Linguagem', 'Fala', 'TEA'].map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-coral-50 px-3 py-1 text-xs font-semibold text-coral-800"
                  >
                    {t}
                  </span>
                ))}
                {['Crianças', 'Online'].map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold text-neutral-800"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <span className="flex h-11 items-center justify-center gap-2 rounded-md bg-whatsapp-700 text-sm font-semibold text-white">
                <WhatsAppIcon />
                Falar no WhatsApp
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
