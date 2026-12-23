import LandingFooter from '@/components/layout/LandingFooter';
import SharedNavbar from '@/components/layout/SharedNavbar';
import { CheckCircle2, CircleAlert, Clock } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Confirmação de e-mail',
  robots: { index: false, follow: false },
};

interface ConfirmacaoPageProps {
  searchParams: Promise<{ status?: string }>;
}

const STATUS_CONTENT: Record<
  string,
  { icon: typeof CheckCircle2; title: string; message: string }
> = {
  ok: {
    icon: CheckCircle2,
    title: 'E-mail confirmado',
    message:
      'Sua inscrição está confirmada. Você vai receber nossas atividades e novidades por e-mail.',
  },
  invalido: {
    icon: CircleAlert,
    title: 'Link inválido',
    message:
      'Este link de confirmação não existe ou já foi usado. Se quiser receber nossos e-mails, faça a inscrição novamente.',
  },
  expirado: {
    icon: Clock,
    title: 'Link expirado',
    message:
      'Este link de confirmação passou de 48 horas. Volte à roleta e peça um novo e-mail de confirmação.',
  },
  erro: {
    icon: CircleAlert,
    title: 'Não foi possível confirmar',
    message: 'Tente novamente em alguns instantes.',
  },
};

export default async function ConfirmacaoPage({
  searchParams,
}: ConfirmacaoPageProps) {
  const { status } = await searchParams;
  const content = STATUS_CONTENT[status ?? ''] ?? STATUS_CONTENT.erro;
  const Icon = content.icon;
  const isOk = status === 'ok';

  return (
    <div className="min-h-screen bg-violet-100 text-violet-950">
      <SharedNavbar tone="lavender" />

      <main id="main-content" className="pb-20 pt-28 md:pt-32">
        <div className="mx-auto max-w-xl px-6">
          <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center sm:p-10">
            <Icon
              className={`mx-auto h-10 w-10 ${isOk ? 'text-emerald-600' : 'text-coral-700'}`}
              aria-hidden="true"
            />
            <h1 className="mt-4 font-display text-3xl font-bold text-violet-950">
              {content.title}
            </h1>
            <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-neutral-600">
              {content.message}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
              <Link
                href="/jogos/roleta/s"
                className="inline-flex items-center rounded-md bg-coral-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-coral-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
              >
                Jogar a roleta
              </Link>
              <Link
                href="/"
                className="text-sm font-medium text-neutral-700 underline decoration-neutral-300 underline-offset-4 transition-colors hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-700 focus-visible:ring-offset-2"
              >
                Voltar para o início
              </Link>
            </div>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  );
}
