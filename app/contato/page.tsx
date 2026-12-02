import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { COMPANY } from '@/lib/legal/company';
import { Metadata } from 'next';
import Link from 'next/link';
import ContatoClient from './ContatoClient';

export const metadata: Metadata = {
  title: 'Contato | Almanaque da Fala',
  description:
    'Fale com a equipe do Almanaque da Fala: dúvidas sobre a plataforma, assinatura, suporte e parcerias.',
  alternates: { canonical: `${COMPANY.site}/contato` },
};

const linkClass =
  'font-medium text-neutral-900 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2 rounded-sm';

export default function ContatoPage() {
  return (
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <SharedNavbar tone="lavender" />
      <main id="main-content" className="pb-16 pt-28 md:pb-20 md:pt-32">
        <div className="mx-auto max-w-6xl px-6">
          <header className="mb-8 max-w-2xl">
            <h1 className="font-display text-3xl font-bold text-violet-950 md:text-4xl">
              Fale com a gente
            </h1>
            <p className="mt-3 text-base leading-relaxed text-neutral-600">
              Dúvidas sobre a plataforma, a assinatura ou os materiais? Envie
              uma mensagem e respondemos em até 24 horas úteis.
            </p>
          </header>

          <div className="grid gap-6 lg:grid-cols-5 lg:gap-8">
            <div className="lg:col-span-3">
              <ContatoClient />
            </div>

            <aside className="space-y-4 lg:col-span-2">
              <section className="rounded-2xl border border-neutral-200 bg-white p-6">
                <h2 className="text-base font-semibold text-neutral-900">
                  Outros canais
                </h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-neutral-600">E-mail</dt>
                    <dd className="mt-0.5">
                      <a
                        href={`mailto:${COMPANY.contactEmail}`}
                        className={linkClass}
                      >
                        {COMPANY.contactEmail}
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-neutral-600">Instagram</dt>
                    <dd className="mt-0.5">
                      <a
                        href="https://www.instagram.com/fonoeliane"
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        className={linkClass}
                      >
                        @fonoeliane
                      </a>
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 border-t border-neutral-100 pt-4 text-sm text-neutral-600">
                  Antes de escrever, confira as{' '}
                  <Link href="/faq" className={linkClass}>
                    perguntas frequentes
                  </Link>
                  . Sua dúvida pode já estar respondida.
                </p>
              </section>

              <section className="rounded-2xl border border-neutral-200 bg-white p-6">
                <h2 className="text-base font-semibold text-neutral-900">
                  Privacidade e dados pessoais
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                  Pedidos sobre seus dados (acesso, correção, exclusão) seguem
                  um canal próprio, previsto na LGPD.
                </p>
                <p className="mt-3 text-sm">
                  <a
                    href={`mailto:${COMPANY.privacyEmail}`}
                    className={linkClass}
                  >
                    {COMPANY.privacyEmail}
                  </a>
                </p>
                <p className="mt-2 text-sm">
                  <Link href="/dpo" className={linkClass}>
                    Saiba mais sobre o encarregado de dados
                  </Link>
                </p>
              </section>

              {(COMPANY.legalName || COMPANY.cnpj) && (
                <section className="rounded-2xl border border-neutral-200 bg-white p-6">
                  <h2 className="text-base font-semibold text-neutral-900">
                    Empresa
                  </h2>
                  <div className="mt-3 space-y-1 text-sm text-neutral-600">
                    {COMPANY.legalName && <p>{COMPANY.legalName}</p>}
                    {COMPANY.cnpj && <p>CNPJ {COMPANY.cnpj}</p>}
                    {COMPANY.address && <p>{COMPANY.address}</p>}
                  </div>
                </section>
              )}
            </aside>
          </div>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
}
