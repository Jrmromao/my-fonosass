import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import EmailCaptureForm from '@/components/leads/EmailCaptureForm';
import {
  getRoletaConfig,
  ROLETA_OPTIONS,
  ROLETA_PHONEME_KEYS,
} from '@/lib/games/roletaWords';
import { SHARE_IMAGES } from '@/lib/shareImage';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import PhonemeSelect from './PhonemeSelect';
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
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: 'website',
      images: SHARE_IMAGES,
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
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <SharedNavbar tone="lavender" />

      <main id="main-content" className="pb-16 pt-28 md:pb-20 md:pt-32">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <div className="text-center">
            <span className="inline-flex items-center rounded bg-coral-700 px-2.5 py-0.5 text-xs font-semibold text-white">
              Grátis
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-violet-950 md:text-4xl">
              Roleta do fonema <span className="font-mono">{config.label}</span>
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-base text-neutral-600">
              Escolha um fonema, gire a roleta, leia a palavra em voz alta e
              peça para a criança repetir. Funciona no celular, no tablet ou no
              computador.
            </p>
          </div>

          <div className="mt-6 flex justify-center">
            <PhonemeSelect current={config.phoneme} options={ROLETA_OPTIONS} />
          </div>

          <div className="mt-4">
            <RoletaGame
              key={config.phoneme}
              phonemeLabel={config.label}
              phoneme={config.phoneme}
              words={config.words}
            />
          </div>

          <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
            <h2 className="font-display text-2xl font-bold text-violet-950">
              Como brincar
            </h2>
            <ol className="mt-5 space-y-4">
              {steps.map((step, stepIndex) => (
                <li key={step.title} className="flex gap-4">
                  <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-coral-50 font-display text-xs font-bold text-coral-800">
                    {stepIndex + 1}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-neutral-900">
                      {step.title}
                    </h3>
                    <p className="mt-0.5 text-sm leading-relaxed text-neutral-600">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 text-center sm:p-8">
            <h2 className="font-display text-2xl font-bold text-violet-950">
              Quer as atividades impressas do fonema{' '}
              <span className="font-mono">{config.label}</span>?
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-neutral-600">
              Crie sua conta grátis para começar ou veja os planos para
              desbloquear a biblioteca completa de atividades ilustradas,
              organizadas por fonema e por tema.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/sign-up"
                className="inline-flex items-center rounded-md bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-neutral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
              >
                Criar conta grátis
              </Link>
              <Link
                href="/#planos"
                className="inline-flex items-center rounded-md border border-neutral-200 px-5 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
              >
                Ver planos
              </Link>
            </div>
          </section>

          <section className="mt-6 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8">
            <div className="mx-auto max-w-md">
              <EmailCaptureForm source="roleta" phoneme={config.phoneme} />
            </div>
          </section>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
