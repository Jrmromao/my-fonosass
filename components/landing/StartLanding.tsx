import { Logo } from '@/components/brand/Logo';
import { freeOfferText } from '@/lib/freeOffer';
import { FOUNDER, founderBio } from '@/lib/founder';
import { LIBRARY_PATH } from '@/lib/libraryUrl';
import { PRO_PLAN, formatBRL, planFeatures } from '@/lib/pricing';
import { ArrowRight, Check } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { FreePreviewActivity } from './FreePhonemeTile';

// Signed-in visitors are sent on from /cadastro by the middleware.
const SIGN_UP = `/cadastro?redirect_url=${encodeURIComponent(LIBRARY_PATH)}`;

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

function Cta() {
  return (
    <Link
      href={SIGN_UP}
      className={`flex w-full items-center justify-center gap-2 rounded-md bg-coral-700 px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-coral-800 sm:w-auto sm:inline-flex ${focusRing}`}
    >
      Criar conta grátis
      <ArrowRight className="h-5 w-5" aria-hidden />
    </Link>
  );
}

/**
 * Landing page for Instagram: mostly phones, one action (create a free
 * account), no menu or other links to leave by.
 */
export default function StartLanding({
  freePreview,
}: {
  freePreview: FreePreviewActivity[];
}) {
  const freeText = freePreview.length ? freeOfferText(freePreview) : null;
  const sheets = freePreview.filter((a) => a.imageFileId).slice(0, 2);

  return (
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <main id="main-content" className="mx-auto max-w-xl px-5 pb-16 pt-6">
        <div className="flex justify-center">
          <Logo size="nav" href={null} priority />
        </div>

        <header className="mt-6 text-center">
          <h1 className="font-display text-[2rem] font-bold leading-tight sm:text-4xl">
            Sua próxima sessão, pronta para imprimir.
          </h1>
          <p className="mt-3 text-base text-neutral-700">
            Atividades de fonoaudiologia infantil, por fonema e por tema,
            criadas por {FOUNDER.name}, fonoaudióloga clínica.
          </p>
          <div className="mt-6">
            <Cta />
          </div>
          <p className="mt-3 text-sm text-neutral-600">
            {freeText
              ? `Inclui ${freeText}. Sem cartão de crédito.`
              : 'Sem cartão de crédito.'}
          </p>
        </header>

        {sheets.length > 0 && (
          <ul
            aria-label="Atividades liberadas com a conta grátis"
            className={`mt-8 grid gap-4 ${sheets.length > 1 ? 'grid-cols-2' : 'mx-auto max-w-xs'}`}
          >
            {sheets.map((a) => (
              <li
                key={a.id}
                className="overflow-hidden rounded-md border border-neutral-200 bg-white shadow-sm"
              >
                <img
                  src={`/api/free-preview/${a.imageFileId}?w=512`}
                  alt={`Atividade ${a.title}, ${a.subject}`}
                  className="block w-full"
                />
              </li>
            ))}
          </ul>
        )}

        <figure className="mt-10 rounded-3xl bg-white p-6">
          <div className="flex items-center gap-4">
            <Image
              src={FOUNDER.photo}
              alt={`Foto de ${FOUNDER.name}`}
              width={160}
              height={160}
              className="h-20 w-20 shrink-0 rounded-full object-cover object-[50%_30%]"
            />
            <figcaption>
              <p className="font-semibold text-neutral-900">{FOUNDER.name}</p>
              <p className="text-sm text-neutral-600">{FOUNDER.crfa}</p>
            </figcaption>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-neutral-700">
            {founderBio(FOUNDER.name, FOUNDER.crfa)}
          </p>
        </figure>

        <section aria-labelledby="assinatura" className="mt-10">
          <h2 id="assinatura" className="font-display text-2xl font-bold">
            Se quiser tudo, assine depois
          </h2>
          <p className="mt-2 text-base text-neutral-700">
            {formatBRL(PRO_PLAN.monthlyPrice)} por mês ou{' '}
            {formatBRL(PRO_PLAN.yearlyPrice)} por ano. Cancele quando quiser.
          </p>
          <ul className="mt-4 space-y-3">
            {planFeatures().map((feature) => (
              <li key={feature} className="flex gap-3 text-base">
                <Check
                  className="mt-1 h-4 w-4 shrink-0 text-coral-800"
                  aria-hidden
                />
                {feature}
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-10 text-center">
          <Cta />
        </div>
      </main>

      <footer className="border-t border-violet-200 px-5 py-6 text-center text-sm text-neutral-600">
        <Link href="/termos" className={`underline ${focusRing}`}>
          Termos de Uso
        </Link>
        {' · '}
        <Link href="/privacidade" className={`underline ${focusRing}`}>
          Privacidade
        </Link>
      </footer>
    </div>
  );
}
