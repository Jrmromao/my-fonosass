import FamilySearchStrip from '@/components/landing/FamilySearchStrip';
import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { freeOfferText } from '@/lib/freeOffer';
import { FOUNDER, founderBio } from '@/lib/founder';
import { LIBRARY_PATH } from '@/lib/libraryUrl';
import { YEARLY_DISCOUNT, formatBRL } from '@/lib/pricing';
import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import AuthAwareLink from './AuthAwareLink';
import { FreeSamplesButton, type FreePreviewActivity } from './FreePhonemeTile';
import HeroSheetStack from './HeroSheetStack';
import PhonemeLibrary, {
  type PhonemeCount,
  type TopicCount,
} from './PhonemeLibrary';
import PricingSection from './PricingSection';
import PublicProfileTeaser from '@/components/landing/PublicProfileTeaser';
import RoletaTeaser from './RoletaTeaser';
import { isChristmasSeason } from '@/lib/seasonal';
import { SeasonalOrnaments, SeasonalSnow } from './SeasonalDecor';

export type { PhonemeCount, TopicCount };

export interface SampleActivity {
  id: string;
  title: string;
  phoneme: string;
}

interface HomeLandingProps {
  phonemes: PhonemeCount[];
  languageTopic: TopicCount;
  otherTopics: TopicCount[];
  samples: SampleActivity[];
  freePreview: FreePreviewActivity[];
  totalActivities: number;
}

// Headings inherit the logo's dark purple (violet-950).
const INK_CLASS = 'text-violet-950';

const PRIMARY_CTA_CLASS =
  'inline-flex items-center gap-2 rounded-md bg-coral-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2';

const STEPS = [
  {
    title: 'Escolha o fonema ou tema',
    detail: 'Biblioteca organizada pela taxonomia clínica.',
  },
  {
    title: 'Baixe e imprima',
    detail: 'PDF pronto para imprimir, sem limite de downloads.',
  },
  {
    title: 'Use na sessão',
    detail: 'Atividades pensadas para crianças em atendimento.',
  },
] as const;

export default function HomeLanding({
  phonemes,
  languageTopic,
  otherTopics,
  samples,
  freePreview,
  totalActivities,
}: HomeLandingProps) {
  // "2 atividades do fonema /s/ grátis" (default) or "2 atividades grátis"
  // when an admin chose other activities for the month.
  const freeText = freeOfferText(freePreview);
  // Free offer: this month's free activities, after creating an account.
  const freeAvailable = freePreview.length > 0;
  const faqs = buildFaqs(freeAvailable, freeText);
  const festive = isChristmasSeason();
  // The Christmas details frame the hero sheets, so they need sheets to frame.
  const hasSheets =
    freePreview.some((a) => a.imageFileId) || samples.length > 0;

  return (
    <div className={`min-h-screen bg-violet-100 ${INK_CLASS}`}>
      <SharedNavbar tone="lavender" festive={festive} />

      <main id="main-content">
        {/* Hero */}
        <section className="relative overflow-hidden pt-28 pb-16 md:pt-36 md:pb-20">
          <SeasonalSnow />
          <div className="relative max-w-6xl mx-auto px-6 grid lg:grid-cols-12 gap-14 items-center">
            <div className="lg:col-span-7">
              <h1 className="font-display text-[2.1rem] md:text-[3.25rem] font-bold leading-[1.08]">
                Atividades prontas para imprimir, por fonema e por tema.
              </h1>
              <p className="mt-6 text-lg text-neutral-600 leading-relaxed max-w-[34rem]">
                Materiais imprimíveis para fonoaudiólogos que atendem crianças.
              </p>
              <p className="mt-5 text-sm text-neutral-600">
                <span className="font-semibold text-neutral-900">
                  {FOUNDER.name}
                </span>{' '}
                · Fonoaudióloga clínica · {FOUNDER.crfa}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <PrimaryCta
                  freeAvailable={freeAvailable}
                  freePreview={freePreview}
                />
                <VerPlanosLink />
              </div>
              <p className="mt-5 text-sm text-neutral-600">
                {freeAvailable
                  ? `${freeText} ao criar sua conta, sem cartão de crédito. `
                  : 'Crie a conta e explore a biblioteca. '}
                Assinatura a partir de {formatBRL(YEARLY_DISCOUNT.perMonth)} por
                mês no plano anual.
              </p>
            </div>

            <div className="relative lg:col-span-5">
              {hasSheets && <SeasonalOrnaments />}
              {freePreview.some((a) => a.imageFileId) ? (
                <HeroSheetStack activities={freePreview} festive={festive} />
              ) : (
                <SheetStack samples={samples} />
              )}
            </div>
          </div>
        </section>

        <FamilySearchStrip />

        {/* Who makes it */}
        <section
          id="quem-cria"
          aria-labelledby="quem-cria-titulo"
          className="pb-12 pt-4 md:pt-6"
        >
          <div className="mx-auto max-w-6xl px-6">
            <figure className="grid gap-8 border-t border-violet-200 pt-10 md:grid-cols-[11rem_1fr] md:gap-12">
              <div className="flex items-center gap-4 md:block">
                <Image
                  src={FOUNDER.photo}
                  alt={`Foto de ${FOUNDER.name}`}
                  width={320}
                  height={320}
                  className="h-20 w-20 shrink-0 rounded-full object-cover object-[50%_30%] md:h-40 md:w-40"
                />
                <figcaption className="md:mt-4">
                  <p className="text-base font-semibold text-neutral-900">
                    {FOUNDER.name}
                  </p>
                  <p className="text-sm text-neutral-600">{FOUNDER.role}</p>
                  <p className="text-sm text-neutral-600">{FOUNDER.crfa}</p>
                </figcaption>
              </div>
              <div>
                <h2
                  id="quem-cria-titulo"
                  className="font-display text-2xl font-bold"
                >
                  Quem cria os materiais
                </h2>
                <blockquote className="mt-4 font-display text-xl md:text-2xl font-semibold leading-snug text-neutral-800">
                  <p>
                    &ldquo;Cada atividade é pensada para a sessão: o fonema na
                    posição certa, palavras do universo da criança e uma folha
                    colorida que ela tem vontade de recortar, colar e
                    falar.&rdquo;
                  </p>
                </blockquote>
                <p className="mt-4 text-sm md:text-base leading-relaxed text-neutral-600">
                  {founderBio(FOUNDER.name, FOUNDER.crfa)}
                </p>
              </div>
            </figure>
          </div>
        </section>

        {/* How it works */}
        <section aria-labelledby="como-funciona" className="pb-20">
          <div className="mx-auto max-w-6xl px-6">
            <h2 id="como-funciona" className="sr-only">
              Como funciona
            </h2>
            <ol className="grid gap-6 border-t border-violet-200 pt-8 sm:grid-cols-3 sm:gap-10">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span
                    className="font-display text-base font-bold text-coral-800"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-neutral-900">
                      {step.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-neutral-600">
                      {step.detail}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <RoletaTeaser />

        <PublicProfileTeaser />

        <PricingSection />

        {/* Library */}
        <PhonemeLibrary
          phonemes={phonemes}
          languageTopic={languageTopic}
          otherTopics={otherTopics}
          freePreview={freePreview}
          totalActivities={totalActivities}
        />

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-violet-200 bg-violet-50 py-20"
        >
          <div className="max-w-3xl mx-auto px-6">
            <h2 className="font-display text-3xl font-bold mb-8">
              Perguntas frequentes
            </h2>
            <div className="divide-y divide-neutral-200 border-y border-neutral-200">
              {faqs.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-medium text-neutral-900 [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <span
                      className="text-xl leading-none text-neutral-600 transition-transform group-open:rotate-45"
                      aria-hidden
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-neutral-600 leading-relaxed">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section
          aria-labelledby="comecar-titulo"
          className="border-t border-violet-200 bg-violet-100 py-20"
        >
          <div className="mx-auto max-w-3xl px-6 text-center">
            <h2 id="comecar-titulo" className="font-display text-3xl font-bold">
              Comece pelas atividades grátis.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-neutral-600">
              {freeAvailable
                ? `Baixe ${freeText} ao criar sua conta, sem cartão de crédito. Para ter acesso a tudo, assine por ${formatBRL(YEARLY_DISCOUNT.perMonth)} por mês no plano anual.`
                : `Crie sua conta e explore a biblioteca. Assinatura a partir de ${formatBRL(YEARLY_DISCOUNT.perMonth)} por mês no plano anual.`}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
              <PrimaryCta
                freeAvailable={freeAvailable}
                freePreview={freePreview}
              />
              <VerPlanosLink />
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  );
}

// Primary landing action: open the free preview when there is an offer,
// otherwise create an account.
function PrimaryCta({
  freeAvailable,
  freePreview,
}: {
  freeAvailable: boolean;
  freePreview: FreePreviewActivity[];
}) {
  if (freeAvailable) {
    return (
      <FreeSamplesButton activities={freePreview} className={PRIMARY_CTA_CLASS}>
        Ver as atividades grátis
        <ArrowRight size={16} aria-hidden />
      </FreeSamplesButton>
    );
  }
  return (
    <AuthAwareLink to="/painel" className={PRIMARY_CTA_CLASS}>
      Criar conta
      <ArrowRight size={16} aria-hidden />
    </AuthAwareLink>
  );
}

function VerPlanosLink() {
  return (
    <Link
      href="#planos"
      className="text-sm font-medium text-neutral-700 underline decoration-neutral-300 underline-offset-4 hover:decoration-neutral-700"
    >
      Ver planos
    </Link>
  );
}

// Typographic stand-in for printed activity sheets, built from real catalog
// entries. Used only while there are no free activities with an image.
function SheetStack({ samples }: { samples: SampleActivity[] }) {
  if (samples.length === 0) return null;

  const placements = [
    'left-0 top-10 rotate-[-5deg]',
    'left-[30%] top-0 rotate-[2deg]',
    'left-[15%] top-[11rem] rotate-[-1.5deg] hidden sm:block',
  ];

  return (
    <div
      className="relative mx-auto h-[22rem] sm:h-[30rem] max-w-lg"
      aria-hidden
    >
      {samples.slice(0, 3).map((sample, i) => (
        <div
          key={sample.id}
          className={`absolute w-56 sm:w-60 rounded-sm border border-neutral-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_12px_32px_-12px_rgba(15,23,42,0.18)] ${placements[i]}`}
          style={{ zIndex: i + 1 }}
        >
          <div className="flex items-center justify-between text-[11px] text-neutral-600">
            <span className="font-mono text-sm font-semibold text-neutral-900">
              /{sample.phoneme.toLowerCase()}/
            </span>
          </div>
          <p className="mt-4 font-display text-xl font-bold leading-tight">
            {sample.title}
          </p>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {Array.from({ length: 6 }).map((_, j) => (
              <div
                key={j}
                className="aspect-square rounded border border-dashed border-neutral-300"
              />
            ))}
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-px bg-neutral-200" />
            <div className="h-px bg-neutral-200" />
          </div>
          <p className="mt-4 text-[10px] text-neutral-400">
            almanaquedafala.com.br
          </p>
        </div>
      ))}
    </div>
  );
}

function buildFaqs(freeAvailable: boolean, freeText: string) {
  return [
    {
      question: 'Quem cria os materiais?',
      answer:
        'Cada atividade é criada por fonoaudióloga que atende crianças e só é publicada depois de revisada.',
    },
    ...(freeAvailable
      ? [
          {
            question: 'Posso experimentar antes de assinar?',
            answer: `Sim. Com uma conta grátis você baixa ${freeText}, sem cartão de crédito. As demais atividades fazem parte da assinatura.`,
          },
        ]
      : []),
    {
      question: 'O que está incluído na assinatura?',
      answer:
        'Acesso a todas as atividades da biblioteca, com downloads ilimitados prontos para impressão. Todo mês entram atividades novas no seu plano, sem custo extra.',
    },
    ...(process.env.NEXT_PUBLIC_PUBLIC_PROFILE_ENABLED === 'true'
      ? [
          {
            question: 'O que é o perfil público?',
            answer:
              'Uma página profissional incluída na assinatura, com seu nome de usuário (@seu.nome), foto, áreas de atuação e um botão para falar no WhatsApp. Pais e responsáveis encontram você pela busca por cidade. Você decide quando publicar e pode tirar do ar a qualquer momento.',
          },
        ]
      : []),
    {
      question: 'Posso cancelar a assinatura?',
      answer:
        'Sim, a qualquer momento e sem multa. O acesso continua ativo até o fim do período já pago.',
    },
  ];
}
