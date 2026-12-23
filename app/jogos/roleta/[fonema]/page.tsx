import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { getRoletaConfig, ROLETA_PHONEME_KEYS } from '@/lib/games/roletaWords';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import RoletaGame from './RoletaGame';

interface RoletaPageProps {
  params: Promise<{ fonema: string }>;
}

export const dynamicParams = false;

export function generateStaticParams() {
  return ROLETA_PHONEME_KEYS.map((fonema) => ({ fonema }));
}

export async function generateMetadata({
  params,
}: RoletaPageProps): Promise<Metadata> {
  const { fonema } = await params;
  const config = getRoletaConfig(fonema);

  if (!config) {
    return { title: 'Jogo não encontrado' };
  }

  const title = `Roleta do fonema ${config.label} — jogo de palavras para fonoaudiologia`;
  const description = `Jogo gratuito para praticar o fonema ${config.label} em sessões de fonoaudiologia infantil. Gire a roleta, leia a palavra em voz alta e peça para a criança repetir.`;
  const url = `https://www.almanaquedafala.com.br/jogos/roleta/${config.phoneme}`;

  return {
    title,
    description,
    alternates: { canonical: `/jogos/roleta/${config.phoneme}` },
    openGraph: {
      title,
      description,
      url,
      type: 'website',
    },
  };
}

const steps = [
  {
    title: 'Gire a roleta',
    description:
      'Toque em “Girar a roleta” para sortear uma palavra com o fonema alvo.',
  },
  {
    title: 'Leia em voz alta',
    description:
      'Diga a palavra junto com a criança, devagar e com o som bem marcado.',
  },
  {
    title: 'Repita e brinque',
    description:
      'Peça para a criança repetir, formar uma frase ou apontar o que é. Depois, gire de novo e continue.',
  },
];

export default async function RoletaPage({ params }: RoletaPageProps) {
  const { fonema } = await params;
  const config = getRoletaConfig(fonema);

  if (!config) notFound();

  return (
    <div className="min-h-screen bg-white">
      <SharedNavbar />

      <main className="pb-16 pt-24 md:pt-28">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <div className="text-center">
            <span className="inline-flex items-center rounded bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-orange-700">
              Jogo gratuito
            </span>
            <h1 className="mt-4 font-display text-3xl font-extrabold leading-tight text-gray-900 md:text-4xl">
              Roleta do fonema {config.label}
            </h1>
            <p className="mt-3 text-base text-gray-500">
              Gire a roleta, leia a palavra em voz alta e peça para a criança
              repetir. Funciona no celular, no tablet ou no computador.
            </p>
          </div>

          <div className="mt-8">
            <RoletaGame phonemeLabel={config.label} words={config.words} />
          </div>

          <section className="mt-12 border-t border-gray-100 pt-8">
            <h2 className="font-display text-xl font-bold text-gray-900">
              Como brincar
            </h2>
            <ol className="mt-5 space-y-4">
              {steps.map((step, stepIndex) => (
                <li key={step.title} className="flex gap-4">
                  <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-orange-100 text-xs font-bold text-orange-600">
                    {stepIndex + 1}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">
                      {step.title}
                    </h3>
                    <p className="mt-0.5 text-sm leading-relaxed text-gray-500">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-10 rounded-xl border border-gray-200 bg-gray-50 p-6 text-center sm:p-8">
            <h2 className="font-display text-xl font-bold text-gray-900">
              Quer as atividades impressas do fonema {config.label}?
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-500">
              Crie sua conta grátis para começar ou veja os planos para
              desbloquear a biblioteca completa de atividades ilustradas,
              organizadas por fonema e por tema.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/sign-up"
                className="inline-flex items-center rounded-full bg-orange-500 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-orange-600"
              >
                Criar conta grátis
              </Link>
              <Link
                href="/#assinatura"
                className="inline-flex items-center rounded-full border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-white"
              >
                Ver planos
              </Link>
            </div>
          </section>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
